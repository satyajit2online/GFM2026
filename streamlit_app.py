import streamlit as st
import pandas as pd
import json
from datetime import datetime
from google.cloud import firestore
from fpdf import FPDF
import io

# Set page config
st.set_page_config(
    page_title="Civil Engineering Student Database",
    page_icon="🎓",
    layout="wide"
)

# --- Firebase Initialization ---
# To run this, you need to add your Firebase Service Account JSON to Streamlit Secrets
# or have it as a local file (for local dev)
def get_db():
    if "db" not in st.session_state:
        try:
            if "firebase_service_account" in st.secrets:
                # Use secrets from Streamlit Cloud
                secret_data = st.secrets["firebase_service_account"]
                
                # Handle if secret is stored as a JSON string or a TOML dict
                if isinstance(secret_data, str):
                    sa_info = json.loads(secret_data)
                else:
                    sa_info = dict(secret_data)
                
                st.session_state.db = firestore.Client.from_service_account_info(
                    sa_info,
                    database="ai-studio-edc5de0c-e636-49c2-bd3d-fb07e0e76adb"
                )
            else:
                # Fallback to default credentials
                st.session_state.db = firestore.Client(database="ai-studio-edc5de0c-e636-49c2-bd3d-fb07e0e76adb")
        except Exception as e:
            st.error(f"Firestore Connection Error: {e}")
            st.info("Check your Streamlit Secrets formatting. It should be a TOML table or a valid JSON string under 'firebase_service_account'.")
            return None
    return st.session_state.db

db = get_db()

# --- Helpers ---
def fetch_students():
    if not db: return []
    docs = db.collection("students").order_by("createdAt", direction=firestore.Query.DESCENDING).stream()
    students = []
    for doc in docs:
        d = doc.to_dict()
        d['id'] = doc.id
        students.append(d)
    return students

def generate_pdf(student):
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Arial", 'B', 16)
    pdf.cell(0, 10, "TSSM's Bhivarabai Sawant College of Engineering & Research", ln=True, align='C')
    pdf.set_font("Arial", '', 12)
    pdf.cell(0, 10, "Narhe, Pune - 411041", ln=True, align='C')
    pdf.line(10, 30, 200, 30)
    pdf.ln(10)

    pdf.set_font("Arial", 'B', 12)
    pdf.cell(0, 10, f"Student Name: {student.get('firstName', '')} {student.get('middleName', '')} {student.get('lastName', '')}", ln=True)
    pdf.cell(0, 10, f"Roll Number: {student.get('rollNumber', 'N/A')}", ln=True)
    pdf.ln(5)

    # Basic Details
    pdf.set_font("Arial", 'B', 10)
    pdf.cell(40, 7, "Email:", 1)
    pdf.set_font("Arial", '', 10)
    pdf.cell(150, 7, student.get('email', 'N/A'), 1, ln=True)
    
    pdf.set_font("Arial", 'B', 10)
    pdf.cell(40, 7, "Mobile:", 1)
    pdf.set_font("Arial", '', 10)
    pdf.cell(150, 7, student.get('mobileNo', 'N/A'), 1, ln=True)

    # Engineering Progress
    pdf.ln(10)
    pdf.set_font("Arial", 'B', 12)
    pdf.cell(0, 10, "Engineering Academic Progress (CGPA):-", ln=True)
    pdf.set_font("Arial", 'B', 10)
    pdf.cell(40, 7, "Year", 1)
    pdf.cell(75, 7, "Semester I CGPA", 1)
    pdf.cell(75, 7, "Semester II CGPA", 1, ln=True)
    
    prog = student.get('engineeringProgress', {})
    for year in ['fe', 'se', 'te', 'be']:
        year_data = prog.get(year, {})
        pdf.set_font("Arial", '', 10)
        pdf.cell(40, 7, year.upper(), 1)
        pdf.cell(75, 7, str(year_data.get('sem1', '-')), 1)
        pdf.cell(75, 7, str(year_data.get('sem2', '-')), 1, ln=True)

    return pdf.output(dest='S').encode('latin-1')

# --- Main App ---
st.title("🎓 Student Data Management")
st.markdown("### Civil Engineering Department Database")

if not db:
    st.stop()

# Load Data
students = fetch_students()

# Sidebar
st.sidebar.header("Navigation & Filters")
active_tab = st.sidebar.selectbox("Select Class", ["SE", "TE", "BE"])
search_query = st.sidebar.text_input("🔍 Search Name or Roll No")
gfm_filter = st.sidebar.text_input("👤 GFM Filter")

# Filtering
filtered = [
    s for s in students 
    if s.get('class') == active_tab and 
    (search_query.lower() in f"{s.get('firstName', '')} {s.get('middleName', '')} {s.get('lastName', '')}".lower() or 
     search_query.lower() in s.get('rollNumber', '').lower()) and
    (gfm_filter.lower() in s.get('gfmName', '').lower() if gfm_filter else True)
]

# Stats
col1, col2, col3 = st.columns(3)
with col1:
    st.metric("Total Students", len(students))
with col2:
    st.metric(f"Students in {active_tab}", len(filtered))
with col3:
    backlog_count = sum(1 for s in filtered if any(b.get('status') in ['Pending', 'Failed'] for b in s.get('backlogs', [])))
    st.metric("Students with Backlogs", backlog_count)

# Actions
st.divider()
action_col1, action_col2, action_col3 = st.columns(3)

with action_col1:
    if st.button("➕ Add New Student", use_container_width=True):
        st.session_state.show_form = True
        st.session_state.edit_id = None

with action_col2:
    # CSV Export
    if filtered:
        # Flattening logic similar to React
        flat_list = []
        for s in filtered:
            row = s.copy()
            # Engineering Progress
            if 'engineeringProgress' in row:
                for year, p in row['engineeringProgress'].items():
                    row[f'eng_{year}_sem1'] = p.get('sem1', '')
                    row[f'eng_{year}_sem2'] = p.get('sem2', '')
                del row['engineeringProgress']
            # SSC/HSC
            for exam in ['ssc', 'hsc']:
                if exam in row:
                    for k, v in row[exam].items():
                        row[f'{exam}_{k}'] = v
                    del row[exam]
            flat_list.append(row)
        
        df = pd.DataFrame(flat_list)
        csv = df.to_csv(index=False).encode('utf-8')
        st.download_button(
            label="📥 Export to CSV",
            data=csv,
            file_name=f"students_{active_tab}_{datetime.now().strftime('%Y%m%d')}.csv",
            mime='text/csv',
            use_container_width=True
        )

with action_col3:
    uploaded_file = st.file_uploader("📤 Import Data (CSV)", type="csv")
    if uploaded_file is not None:
        new_df = pd.read_csv(uploaded_file)
        # Import logic would go here, converting rows to Firestore docs
        st.success(f"File uploaded. Ready to import {len(new_df)} records.")

# --- Student List ---
st.subheader(f"Results for {active_tab}")
if not filtered:
    st.info("No students found matching current filters.")
else:
    for s in filtered:
        with st.expander(f"**{s.get('firstName', '')} {s.get('lastName', '')}** ({s.get('rollNumber', 'N/A')})"):
            c1, c2 = st.columns([2, 1])
            with c1:
                st.write(f"**Email:** {s.get('email', 'N/A')}")
                st.write(f"**Mobile:** {s.get('mobileNo', 'N/A')}")
                st.write(f"**GFM:** {s.get('gfmName', 'Not Assigned')}")
                
                # Backlogs
                backlogs = s.get('backlogs', [])
                pending = [b for b in backlogs if b.get('status') in ['Pending', 'Failed']]
                if pending:
                    st.error(f"⚠️ {len(pending)} Pending Backlogs")
                    for b in pending:
                        st.caption(f"- {b.get('subject')} ({b.get('year')})")
            
            with c2:
                # PDF Generation
                pdf_data = generate_pdf(s)
                st.download_button(
                    label="🖨️ Print Info (PDF)",
                    data=pdf_data,
                    file_name=f"{s.get('rollNumber', 'student')}_info.pdf",
                    mime="application/pdf"
                )
                if st.button("🗑️ Delete", key=f"del_{s['id']}"):
                    if st.checkbox("Confirm deletion?", key=f"conf_{s['id']}"):
                        db.collection("students").document(s['id']).delete()
                        st.rerun()

# Disclaimer
st.divider()
st.caption("© 2026 TSSM Student Management System - Powered by Streamlit & Firebase")

# Note on Service Account
if not st.secrets.get("firebase_service_account"):
    st.sidebar.warning("⚠️ Firebase Service Account not configured in Secrets.")
    st.sidebar.markdown("""
    **To fix this:**
    1. Go to Firebase Console > Project Settings > Service Accounts.
    2. Click 'Generate new private key'.
    3. Copy the content of the JSON file.
    4. In Streamlit Cloud, go to App Settings > Secrets.
    5. Add: `firebase_service_account = [PASTE JSON HERE]`
    """)
