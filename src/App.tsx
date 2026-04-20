/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  collection, 
  addDoc, 
  onSnapshot, 
  query, 
  orderBy, 
  where, 
  deleteDoc, 
  doc, 
  updateDoc,
  serverTimestamp,
  getDocFromServer
} from 'firebase/firestore';
import { onAuthStateChanged, User } from 'firebase/auth';
import Papa from 'papaparse';
import { 
  Plus, 
  Search, 
  Download, 
  Upload,
  Trash2, 
  Edit2, 
  LogOut, 
  GraduationCap, 
  Users, 
  BookOpen, 
  Calendar, 
  Phone, 
  Mail, 
  MapPin, 
  FileText,
  X,
  ChevronRight,
  Printer
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { db, auth, signInWithGoogle, logout, storage } from './firebase';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Types
interface Qualification {
  degree: string;
  institution: string;
  year: string;
  percentage: number;
}

interface EngineeringYear {
  sem1: string;
  sem2: string;
}

interface Student {
  id: string;
  firstName: string;
  middleName: string;
  lastName: string;
  rollNumber: string;
  localAddress: string;
  localAddressType: 'Rural' | 'Urban';
  permanentAddress: string;
  permanentAddressType: 'Rural' | 'Urban';
  email: string;
  mobileNo: string;
  dob: string;
  gender: string;
  bloodGroup: string;
  physicalDisability: string;
  hobbies: string;
  class: 'SE' | 'TE' | 'BE';
  ssc: {
    schoolName: string;
    medium: string;
    monthYear: string;
    percentage: number;
  };
  hsc: {
    schoolName: string;
    medium: string;
    monthYear: string;
    percentage: number;
  };
  otherCourses: string;
  cetDiplomaScore: string;
  jeeScore: string;
  pcmTotal: string;
  parentsInfo: {
    father: { mobile: string; occupation: string; designation: string; email: string };
    mother: { mobile: string; occupation: string; designation: string; email: string };
    brother: { mobile: string; occupation: string; designation: string; email: string };
    sister: { mobile: string; occupation: string; designation: string; email: string };
  };
  futurePlan: string;
  extraCurricular: string;
  familyBackground: string;
  facultyObservation: string;
  busFacility: string;
  busDetails: string;
  uniform: string;
  iCard: string;
  libraryCardNo: string;
  category: string;
  scholarship: string;
  gfmName: string;
  photoUrl?: string;
  academicProgress: number;
  engineeringProgress: {
    fe: EngineeringYear;
    se: EngineeringYear;
    te: EngineeringYear;
    be: EngineeringYear;
  };
  backlogs: { subject: string; year: string; semester: string; status: 'Pending' | 'Cleared' | 'Failed' | 'Pass' }[];
  swoc: {
    strengths: { q1: string; q2: string; q3: string };
    weaknesses: { q1: string; q2: string; q3: string };
    opportunities: { q1: string; q2: string; q3: string };
    threats: { q1: string; q2: string; q3: string };
  };
  createdBy: string;
  createdAt: any;
}

// Error Handling Utility
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<Student[]>([]);
  const [activeTab, setActiveTab] = useState<'SE' | 'TE' | 'BE'>('SE');
  const [searchQuery, setSearchQuery] = useState('');
  const [gfmFilter, setGfmFilter] = useState('');
  const [backlogSubjectFilter, setBacklogSubjectFilter] = useState('');
  const [backlogYearFilter, setBacklogYearFilter] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  // Form State
  const initialFormData: Partial<Student> = {
    firstName: '',
    middleName: '',
    lastName: '',
    rollNumber: '',
    localAddress: '',
    localAddressType: 'Urban',
    permanentAddress: '',
    permanentAddressType: 'Urban',
    email: '',
    mobileNo: '',
    dob: '',
    gender: 'Female',
    bloodGroup: '',
    physicalDisability: '',
    hobbies: '',
    class: 'SE',
    ssc: { schoolName: '', medium: '', monthYear: '', percentage: 0 },
    hsc: { schoolName: '', medium: '', monthYear: '', percentage: 0 },
    otherCourses: '',
    cetDiplomaScore: '',
    jeeScore: '',
    pcmTotal: '',
    parentsInfo: {
      father: { mobile: '', occupation: '', designation: '', email: '' },
      mother: { mobile: '', occupation: '', designation: '', email: '' },
      brother: { mobile: '', occupation: '', designation: '', email: '' },
      sister: { mobile: '', occupation: '', designation: '', email: '' }
    },
    futurePlan: '',
    extraCurricular: '',
    familyBackground: '',
    facultyObservation: '',
    busFacility: '',
    busDetails: '',
    uniform: '',
    iCard: '',
    libraryCardNo: '',
    category: '',
    scholarship: '',
    gfmName: '',
    photoUrl: '',
    academicProgress: 0,
    engineeringProgress: {
      fe: { sem1: '', sem2: '' },
      se: { sem1: '', sem2: '' },
      te: { sem1: '', sem2: '' },
      be: { sem1: '', sem2: '' }
    },
    backlogs: [],
    swoc: {
      strengths: { q1: '', q2: '', q3: '' },
      weaknesses: { q1: '', q2: '', q3: '' },
      opportunities: { q1: '', q2: '', q3: '' },
      threats: { q1: '', q2: '', q3: '' }
    }
  };

  const [formData, setFormData] = useState<Partial<Student>>(initialFormData);

  // Auth Listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // Firestore Connection Test
  useEffect(() => {
    if (user) {
      const testConnection = async () => {
        try {
          await getDocFromServer(doc(db, 'test', 'connection'));
        } catch (error) {
          if (error instanceof Error && error.message.includes('the client is offline')) {
            console.error("Please check your Firebase configuration.");
          }
        }
      };
      testConnection();
    }
  }, [user]);

  // Students Listener
  useEffect(() => {
    if (!user) return;

    const q = query(collection(db, 'students'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const studentData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Student[];
      setStudents(studentData);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'students');
    });

    return unsubscribe;
  }, [user]);

  const filteredStudents = useMemo(() => {
    return students.filter(s => 
      s.class === activeTab && 
      (`${s.firstName} ${s.middleName} ${s.lastName}`.toLowerCase().includes(searchQuery.toLowerCase()) || 
       s.rollNumber.toLowerCase().includes(searchQuery.toLowerCase())) &&
      (gfmFilter === '' || s.gfmName?.toLowerCase().includes(gfmFilter.toLowerCase())) &&
      (backlogSubjectFilter === '' || s.backlogs?.some(b => b.subject.toLowerCase().includes(backlogSubjectFilter.toLowerCase()) && (b.status === 'Pending' || b.status === 'Failed'))) &&
      (backlogYearFilter === '' || s.backlogs?.some(b => b.year === backlogYearFilter && (b.status === 'Pending' || b.status === 'Failed')))
    );
  }, [students, activeTab, searchQuery, gfmFilter, backlogSubjectFilter, backlogYearFilter]);

  const handleFileUpload = async (file: File) => {
    if (!file) return;
    const storageRef = ref(storage, `student_photos/${Date.now()}_${file.name}`);
    const uploadTask = uploadBytesResumable(storageRef, file);

    uploadTask.on('state_changed', 
      (snapshot) => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        setUploadProgress(progress);
      }, 
      (error) => {
        console.error("Upload error:", error);
        setUploadProgress(null);
      }, 
      async () => {
        const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
        setFormData(prev => ({ ...prev, photoUrl: downloadURL }));
        setUploadProgress(null);
      }
    );
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    try {
      if (isEditing && formData.id) {
        const studentRef = doc(db, 'students', formData.id);
        await updateDoc(studentRef, {
          ...formData,
          updatedAt: serverTimestamp()
        });
      } else {
        await addDoc(collection(db, 'students'), {
          ...formData,
          createdBy: user.uid,
          createdAt: serverTimestamp()
        });
      }
      setIsAddModalOpen(false);
      setIsEditing(false);
      resetForm();
    } catch (error) {
      handleFirestoreError(error, isEditing ? OperationType.UPDATE : OperationType.CREATE, 'students');
    }
  };

  const handleDeleteStudent = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this student?')) return;
    try {
      await deleteDoc(doc(db, 'students', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `students/${id}`);
    }
  };

  const resetForm = () => {
    setFormData({
      ...initialFormData,
      class: activeTab
    });
  };

  const openEditModal = (student: Student, e: React.MouseEvent) => {
    e.stopPropagation();
    setFormData(student);
    setIsEditing(true);
    setIsAddModalOpen(true);
  };

  const exportToCSV = () => {
    const flattenedData = students.map(s => {
      const flat: any = { ...s };
      
      if (s.ssc) {
        flat.ssc_schoolName = s.ssc.schoolName;
        flat.ssc_medium = s.ssc.medium;
        flat.ssc_monthYear = s.ssc.monthYear;
        flat.ssc_percentage = s.ssc.percentage;
        delete flat.ssc;
      }
      if (s.hsc) {
        flat.hsc_schoolName = s.hsc.schoolName;
        flat.hsc_medium = s.hsc.medium;
        flat.hsc_monthYear = s.hsc.monthYear;
        flat.hsc_percentage = s.hsc.percentage;
        delete flat.hsc;
      }
      if (s.parentsInfo) {
        ['father', 'mother', 'brother', 'sister'].forEach(role => {
          const info = (s.parentsInfo as any)[role];
          if (info) {
            flat[`parentsInfo_${role}_mobile`] = info.mobile;
            flat[`parentsInfo_${role}_occupation`] = info.occupation;
            flat[`parentsInfo_${role}_designation`] = info.designation;
            flat[`parentsInfo_${role}_email`] = info.email;
          }
        });
        delete flat.parentsInfo;
      }
      if (s.swoc) {
        ['strengths', 'weaknesses', 'opportunities', 'threats'].forEach(type => {
          const info = (s.swoc as any)[type];
          if (info) {
            flat[`swoc_${type}_q1`] = info.q1;
            flat[`swoc_${type}_q2`] = info.q2;
            flat[`swoc_${type}_q3`] = info.q3;
          }
        });
        delete flat.swoc;
      }
      if (s.engineeringProgress) {
        (['fe', 'se', 'te', 'be'] as const).forEach(year => {
          const info = s.engineeringProgress[year];
          if (info) {
            flat[`eng_${year}_sem1`] = info.sem1;
            flat[`eng_${year}_sem2`] = info.sem2;
          }
        });
        delete flat.engineeringProgress;
      }
      if (s.backlogs) {
        flat.backlogs = JSON.stringify(s.backlogs);
      }
      
      delete flat.id;
      delete flat.createdAt;
      delete flat.updatedAt;
      delete flat.createdBy;
      
      return flat;
    });

    const csv = Papa.unparse(flattenedData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `students_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const importFromCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: async (results) => {
        const data = results.data as any[];
        let successCount = 0;
        let errorCount = 0;

        for (const row of data) {
          try {
            const student: any = {
              firstName: row.firstName || '',
              middleName: row.middleName || '',
              lastName: row.lastName || '',
              rollNumber: row.rollNumber || '',
              localAddress: row.localAddress || '',
              localAddressType: row.localAddressType || 'Rural',
              permanentAddress: row.permanentAddress || '',
              permanentAddressType: row.permanentAddressType || 'Rural',
              email: row.email || '',
              mobileNo: row.mobileNo || '',
              dob: row.dob || '',
              gender: row.gender || '',
              bloodGroup: row.bloodGroup || '',
              physicalDisability: row.physicalDisability || '',
              hobbies: row.hobbies || '',
              class: row.class || 'SE',
              otherCourses: row.otherCourses || '',
              cetDiplomaScore: row.cetDiplomaScore || '',
              jeeScore: row.jeeScore || '',
              pcmTotal: row.pcmTotal || '',
              futurePlan: row.futurePlan || '',
              extraCurricular: row.extraCurricular || '',
              familyBackground: row.familyBackground || '',
              facultyObservation: row.facultyObservation || '',
              busFacility: row.busFacility || '',
              busDetails: row.busDetails || '',
              uniform: row.uniform || '',
              iCard: row.iCard || '',
              libraryCardNo: row.libraryCardNo || '',
              category: row.category || '',
              scholarship: row.scholarship || '',
              gfmName: row.gfmName || '',
              photoUrl: row.photoUrl || '',
              academicProgress: parseFloat(row.academicProgress) || 0,
              ssc: {
                schoolName: row.ssc_schoolName || '',
                medium: row.ssc_medium || '',
                monthYear: row.ssc_monthYear || '',
                percentage: parseFloat(row.ssc_percentage) || 0
              },
              hsc: {
                schoolName: row.hsc_schoolName || '',
                medium: row.hsc_medium || '',
                monthYear: row.hsc_monthYear || '',
                percentage: parseFloat(row.hsc_percentage) || 0
              },
              parentsInfo: {
                father: { mobile: row.parentsInfo_father_mobile || '', occupation: row.parentsInfo_father_occupation || '', designation: row.parentsInfo_father_designation || '', email: row.parentsInfo_father_email || '' },
                mother: { mobile: row.parentsInfo_mother_mobile || '', occupation: row.parentsInfo_mother_occupation || '', designation: row.parentsInfo_mother_designation || '', email: row.parentsInfo_mother_email || '' },
                brother: { mobile: row.parentsInfo_brother_mobile || '', occupation: row.parentsInfo_brother_occupation || '', designation: row.parentsInfo_brother_designation || '', email: row.parentsInfo_brother_email || '' },
                sister: { mobile: row.parentsInfo_sister_mobile || '', occupation: row.parentsInfo_sister_occupation || '', designation: row.parentsInfo_sister_designation || '', email: row.parentsInfo_sister_email || '' }
              },
              swoc: {
                strengths: { q1: row.swoc_strengths_q1 || '', q2: row.swoc_strengths_q2 || '', q3: row.swoc_strengths_q3 || '' },
                weaknesses: { q1: row.swoc_weaknesses_q1 || '', q2: row.swoc_weaknesses_q2 || '', q3: row.swoc_weaknesses_q3 || '' },
                opportunities: { q1: row.swoc_opportunities_q1 || '', q2: row.swoc_opportunities_q2 || '', q3: row.swoc_opportunities_q3 || '' },
                threats: { q1: row.swoc_threats_q1 || '', q2: row.swoc_threats_q2 || '', q3: row.swoc_threats_q3 || '' }
              },
              engineeringProgress: {
                fe: { sem1: row.eng_fe_sem1 || '', sem2: row.eng_fe_sem2 || '' },
                se: { sem1: row.eng_se_sem1 || '', sem2: row.eng_se_sem2 || '' },
                te: { sem1: row.eng_te_sem1 || '', sem2: row.eng_te_sem2 || '' },
                be: { sem1: row.eng_be_sem1 || '', sem2: row.eng_be_sem2 || '' }
              },
              backlogs: row.backlogs ? JSON.parse(row.backlogs) : [],
              createdBy: user.uid,
              createdAt: serverTimestamp()
            };

            await addDoc(collection(db, 'students'), student);
            successCount++;
          } catch (err) {
            console.error("Error importing row:", err);
            errorCount++;
          }
        }
        alert(`Import complete! ${successCount} added, ${errorCount} failed.`);
      }
    });
    e.target.value = '';
  };

  const downloadCSVTemplate = () => {
    const templateData = [{
      firstName: 'John',
      middleName: 'Robert',
      lastName: 'Doe',
      rollNumber: '2024CIV001',
      localAddress: '123 Street, Narhe, Pune',
      localAddressType: 'Urban',
      permanentAddress: '456 Village, Satara',
      permanentAddressType: 'Rural',
      email: 'john.doe@example.com',
      mobileNo: '9876543210',
      dob: '2005-05-15',
      gender: 'Male',
      bloodGroup: 'O+',
      physicalDisability: 'None',
      hobbies: 'Reading, Cricket',
      class: 'SE',
      otherCourses: 'AutoCAD',
      cetDiplomaScore: '95.5',
      jeeScore: '88.2',
      pcmTotal: '285',
      futurePlan: 'M.Tech',
      extraCurricular: 'NSS Volunteer',
      familyBackground: 'Farmer',
      facultyObservation: 'Good academic record',
      busFacility: 'Yes',
      busDetails: 'Route 5',
      uniform: 'Yes',
      iCard: 'Yes',
      libraryCardNo: 'LIB123',
      category: 'OPEN',
      scholarship: 'EBC',
      gfmName: 'Prof. Patil',
      photoUrl: '',
      academicProgress: '85',
      ssc_schoolName: 'ABC High School',
      ssc_medium: 'English',
      ssc_monthYear: 'March 2021',
      ssc_percentage: '92.4',
      hsc_schoolName: 'XYZ Junior College',
      hsc_medium: 'English',
      hsc_monthYear: 'March 2023',
      hsc_percentage: '88.6',
      parentsInfo_father_mobile: '9988776655',
      parentsInfo_father_occupation: 'Business',
      parentsInfo_father_designation: 'Owner',
      parentsInfo_father_email: 'father@example.com',
      parentsInfo_mother_mobile: '9988776644',
      parentsInfo_mother_occupation: 'Housewife',
      parentsInfo_mother_designation: '-',
      parentsInfo_mother_email: '',
      parentsInfo_brother_mobile: '',
      parentsInfo_brother_occupation: '',
      parentsInfo_brother_designation: '',
      parentsInfo_brother_email: '',
      parentsInfo_sister_mobile: '',
      parentsInfo_sister_occupation: '',
      parentsInfo_sister_designation: '',
      parentsInfo_sister_email: '',
      swoc_strengths_q1: 'Hardworking',
      swoc_strengths_q2: 'Quick learner',
      swoc_strengths_q3: 'Team player',
      swoc_weaknesses_q1: 'Public speaking',
      swoc_weaknesses_q2: 'Time management',
      swoc_weaknesses_q3: '',
      swoc_opportunities_q1: 'Internships',
      swoc_opportunities_q2: 'Workshops',
      swoc_opportunities_q3: '',
      swoc_threats_q1: 'Competition',
      swoc_threats_q2: '',
      swoc_threats_q3: '',
      eng_fe_sem1: '8.5',
      eng_fe_sem2: '8.7',
      eng_se_sem1: '',
      eng_se_sem2: '',
      eng_te_sem1: '',
      eng_te_sem2: '',
      eng_be_sem1: '',
      eng_be_sem2: '',
      backlogs: '[]'
    }];

    const csv = Papa.unparse(templateData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', 'student_import_template.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportToPDF = (student: Student) => {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    
    // Header
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text("TSSM's Bhivarabai Sawant College of Engineering & Research,", pageWidth / 2, 15, { align: 'center' });
    doc.setFontSize(12);
    doc.text('Narhe, Pune - 411041', pageWidth / 2, 22, { align: 'center' });
    doc.line(20, 25, pageWidth - 20, 25);
    
    // Basic Info Table
    (doc as any).autoTable({
      startY: 30,
      body: [
        [
          { content: `Name:- ${student.firstName} ${student.middleName} ${student.lastName}`, styles: { fontStyle: 'bold' } },
          { content: `Roll No:${student.rollNumber}`, styles: { fontStyle: 'bold' } }
        ],
        [
          { content: `Local Address:- (${student.localAddressType})\n${student.localAddress}`, colSpan: 1 },
          { content: 'Photo', rowSpan: 4, styles: { halign: 'center', valign: 'middle', minCellHeight: 40 } }
        ],
        [`Permanent Address:- (${student.permanentAddressType})\n${student.permanentAddress}`],
        [`Email id:- ${student.email}`],
        [`Student Mobile No:- ${student.mobileNo}`]
      ],
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 2 },
      columnStyles: { 0: { width: pageWidth - 70 } }
    });

    // Academic Info Table
    const academicStartY = (doc as any).lastAutoTable.finalY + 5;
    doc.setFontSize(10);
    doc.text('Personal Information:-', 20, academicStartY);
    (doc as any).autoTable({
      startY: academicStartY + 2,
      head: [['', 'School Name', 'Medium', 'Month & Year', 'Percentage']],
      body: [
        ['S.S.C.', student.ssc.schoolName, student.ssc.medium, student.ssc.monthYear, student.ssc.percentage],
        ['H.S.C.', student.hsc.schoolName, student.hsc.medium, student.hsc.monthYear, student.hsc.percentage],
        ['Other Courses', student.otherCourses, '', '', '']
      ],
      theme: 'grid',
      styles: { fontSize: 9 }
    });

    // Scores Table
    const scoresStartY = (doc as any).lastAutoTable.finalY + 2;
    (doc as any).autoTable({
      startY: scoresStartY,
      body: [[
        `CET/Diploma Score:- ${student.cetDiplomaScore}`,
        `JEE Score:- ${student.jeeScore}`,
        `12th PCM Group total: ${student.pcmTotal}`
      ]],
      theme: 'grid',
      styles: { fontSize: 9 }
    });

    // Hobbies & DOB
    const hobbiesStartY = (doc as any).lastAutoTable.finalY + 2;
    (doc as any).autoTable({
      startY: hobbiesStartY,
      body: [
        [`Hobbies:- ${student.hobbies}`],
        [`Date of Birth: ${student.dob}`],
        [
          `Gender: ${student.gender}`,
          `Blood Group: ${student.bloodGroup}`,
          `Physical Disability: ${student.physicalDisability}`
        ]
      ],
      theme: 'grid',
      styles: { fontSize: 9 }
    });

    // Parents Info
    const parentsStartY = (doc as any).lastAutoTable.finalY + 5;
    doc.text('Parents Information:-', 20, parentsStartY);
    (doc as any).autoTable({
      startY: parentsStartY + 2,
      head: [['', 'Father', 'Mother', 'Brother', 'Sister']],
      body: [
        ['Mobile No.', student.parentsInfo.father.mobile, student.parentsInfo.mother.mobile, student.parentsInfo.brother.mobile, student.parentsInfo.sister.mobile],
        ['Occupation', student.parentsInfo.father.occupation, student.parentsInfo.mother.occupation, student.parentsInfo.brother.occupation, student.parentsInfo.sister.occupation],
        ['Designation', student.parentsInfo.father.designation, student.parentsInfo.mother.designation, student.parentsInfo.brother.designation, student.parentsInfo.sister.designation],
        ['Email Id', student.parentsInfo.father.email, student.parentsInfo.mother.email, student.parentsInfo.brother.email, student.parentsInfo.sister.email]
      ],
      theme: 'grid',
      styles: { fontSize: 9 }
    });

    // Future Plan
    const futureStartY = (doc as any).lastAutoTable.finalY + 2;
    (doc as any).autoTable({
      startY: futureStartY,
      head: [['What is your future plan after completion of graduation?']],
      body: [[student.futurePlan]],
      theme: 'grid',
      styles: { fontSize: 9 }
    });

    // Engineering Progress Table
    const engProgStartY = (doc as any).lastAutoTable.finalY + 5;
    doc.setFontSize(10);
    doc.text('Engineering Academic Progress (CGPA):-', 20, engProgStartY);
    (doc as any).autoTable({
      startY: engProgStartY + 2,
      head: [['Year', 'Semester I CGPA', 'Semester II CGPA']],
      body: [
        ['FE', student.engineeringProgress?.fe.sem1 || '-', student.engineeringProgress?.fe.sem2 || '-'],
        ['SE', student.engineeringProgress?.se.sem1 || '-', student.engineeringProgress?.se.sem2 || '-'],
        ['TE', student.engineeringProgress?.te.sem1 || '-', student.engineeringProgress?.te.sem2 || '-'],
        ['BE', student.engineeringProgress?.be.sem1 || '-', student.engineeringProgress?.be.sem2 || '-']
      ],
      theme: 'grid',
      styles: { fontSize: 9 }
    });

    // Backlogs Section
    if (student.backlogs && student.backlogs.length > 0) {
      const backlogStartY = (doc as any).lastAutoTable.finalY + 5;
      doc.setFontSize(10);
      doc.text('Backlog Records:-', 20, backlogStartY);
      (doc as any).autoTable({
        startY: backlogStartY + 2,
        head: [['Subject', 'Year', 'Status']],
        body: student.backlogs.map(b => [b.subject, b.year, b.status]),
        theme: 'grid',
        styles: { fontSize: 9 }
      });
    }

    // GFM Info
    const gfmStartY = (doc as any).lastAutoTable.finalY + 10;
    doc.setFont('helvetica', 'bold');
    doc.text('Guardian Faculty Member (GFM) Record Form', pageWidth / 2, gfmStartY, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.text(`Guardian Faculty Member (GFM): ${student.gfmName || 'Not Assigned'}`, 20, gfmStartY + 10);
    doc.text(`Extra Curricular Activity- Courses: ${student.extraCurricular}`, 20, gfmStartY + 20);
    doc.text(`Family Background: ${student.familyBackground}`, 20, gfmStartY + 30);
    doc.text(`Observation of Faculty about student: ${student.facultyObservation}`, 20, gfmStartY + 40);

    // New Page for SWOC
    doc.addPage();
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text("TSSM's Bhivarabai Sawant College of Engineering & Research,", pageWidth / 2, 15, { align: 'center' });
    doc.setFontSize(12);
    doc.text('Narhe, Pune - 411041', pageWidth / 2, 22, { align: 'center' });
    doc.line(20, 25, pageWidth - 20, 25);
    
    doc.setFontSize(14);
    doc.text('SWOC ANALYSIS', pageWidth / 2, 40, { align: 'center' });
    doc.line( pageWidth / 2 - 25, 42, pageWidth / 2 + 25, 42);

    let swocY = 55;
    const renderSwocSection = (title: string, data: {q1: string, q2: string, q3: string}, color: [number, number, number]) => {
      doc.setTextColor(...color);
      doc.setFontSize(14);
      doc.text(`● ${title}`, 20, swocY);
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      
      const questions = {
        'Strengths': ['1. What do you do well?', '2. What unique resources can you draw on?', '3. What do others see as your strengths?'],
        'Weaknesses': ['1. What could you improve in order to achieve your goal?', '2. Where do you have fewer resources than others?', '3. What are others likely to see as weaknesses'],
        'Opportunities': ['1. What opportunities are open to you?', '2. What trends could you take advantage of?', '3. How can you turn strengths info opportunities?'],
        'Threats': ['1. What threats could harm you?', '2. What is your competition doing?', '3. What threats do your weaknesses expose you to?']
      }[title] as string[];

      doc.text(questions[0], 30, swocY + 10);
      doc.setFont('helvetica', 'normal');
      doc.text(data.q1, 30, swocY + 17);
      
      doc.setFont('helvetica', 'bold');
      doc.text(questions[1], 30, swocY + 27);
      doc.setFont('helvetica', 'normal');
      doc.text(data.q2, 30, swocY + 34);
      
      doc.setFont('helvetica', 'bold');
      doc.text(questions[2], 30, swocY + 44);
      doc.setFont('helvetica', 'normal');
      doc.text(data.q3, 30, swocY + 51);
      
      swocY += 65;
    };

    renderSwocSection('Strengths', student.swoc.strengths, [255, 0, 0]);
    renderSwocSection('Weaknesses', student.swoc.weaknesses, [255, 0, 0]);
    renderSwocSection('Opportunities', student.swoc.opportunities, [255, 0, 0]);
    
    if (swocY > doc.internal.pageSize.getHeight() - 60) {
      doc.addPage();
      swocY = 40;
    }
    renderSwocSection('Threats', student.swoc.threats, [255, 0, 0]);

    doc.save(`${student.rollNumber}_${student.firstName}_${student.lastName}.pdf`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center"
        >
          <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <GraduationCap className="w-10 h-10 text-indigo-600" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Civil Dept. Database</h1>
          <p className="text-slate-600 mb-8">Manage student records for SE, TE, and BE classes efficiently.</p>
          <button
            onClick={signInWithGoogle}
            className="w-full flex items-center justify-center gap-3 bg-white border border-slate-300 text-slate-700 py-3 px-4 rounded-xl hover:bg-slate-50 transition-colors font-medium shadow-sm"
          >
            <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" className="w-5 h-5" />
            Sign in with Google
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-3">
              <div className="bg-indigo-600 p-2 rounded-lg">
                <GraduationCap className="w-6 h-6 text-white" />
              </div>
              <div className="hidden sm:block">
                <h1 className="text-lg font-bold leading-tight">Civil Engineering Database</h1>
                <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">TSSM's Bhivarabai Sawant College of Engineering & Research, Narhe, Pune - 411041</p>
              </div>
            </div>
            
            <div className="flex items-center gap-4">
              <div className="hidden md:flex flex-col items-end">
                <span className="text-sm font-medium">{user.displayName}</span>
                <span className="text-xs text-slate-500">{user.email}</span>
              </div>
              <button 
                onClick={logout}
                className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
                title="Logout"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats & Actions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex items-center gap-4">
            <div className="bg-blue-100 p-3 rounded-xl text-blue-600">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-slate-500 font-medium">Total Students</p>
              <p className="text-2xl font-bold">{students.length}</p>
            </div>
          </div>
          
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex items-center gap-4">
            <div className="bg-emerald-100 p-3 rounded-xl text-emerald-600">
              <BookOpen className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm text-slate-500 font-medium">Current Class</p>
              <p className="text-2xl font-bold">{activeTab}</p>
            </div>
          </div>

          <button 
            onClick={() => { resetForm(); setIsEditing(false); setIsAddModalOpen(true); }}
            className="bg-indigo-600 hover:bg-indigo-700 text-white p-6 rounded-2xl shadow-md transition-all flex items-center justify-center gap-3 font-bold text-lg group"
          >
            <Plus className="w-6 h-6 group-hover:rotate-90 transition-transform" />
            Add New Student
          </button>
        </div>

        <div className="flex flex-wrap gap-4 mb-8">
          <button 
            onClick={downloadCSVTemplate}
            className="flex items-center gap-2 px-6 py-3 bg-white border border-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-50 transition-all shadow-sm"
          >
            <Download className="w-5 h-5 text-indigo-600" />
            Download Import Template (CSV)
          </button>
          <button 
            onClick={exportToCSV}
            className="flex items-center gap-2 px-6 py-3 bg-white border border-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-50 transition-all shadow-sm"
          >
            <Download className="w-5 h-5 text-indigo-600" />
            Export Entire Data (CSV)
          </button>
          <label className="flex items-center gap-2 px-6 py-3 bg-white border border-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-50 transition-all shadow-sm cursor-pointer">
            <Upload className="w-5 h-5 text-indigo-600" />
            Import Data (CSV)
            <input 
              type="file" 
              accept=".csv" 
              onChange={importFromCSV} 
              className="hidden" 
            />
          </label>
        </div>

        {/* Backlog Analytics */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 mb-8">
          <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-600" />
            Backlog Analytics Summary
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {['FE', 'SE', 'TE', 'BE'].map(year => {
              const studentsInYear = students.filter(s => s.class === year);
              const backlogCount = studentsInYear.filter(s => s.backlogs?.some(b => b.status === 'Pending' || b.status === 'Failed')).length;
              return (
                <div key={year} className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                  <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">{year} Year</p>
                  <p className="text-xl font-bold text-slate-900">{backlogCount} <span className="text-sm font-normal text-slate-500">Students with Backlogs</span></p>
                </div>
              );
            })}
          </div>
          
          <div className="mt-6 pt-6 border-t border-slate-100">
            <p className="text-sm font-bold text-slate-700 mb-3">Top Backlog Subjects (Pending/Failed)</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(
                students.flatMap(s => s.backlogs || [])
                  .filter(b => b.status === 'Pending' || b.status === 'Failed')
                  .reduce((acc, b) => {
                    acc[b.subject] = (acc[b.subject] || 0) + 1;
                    return acc;
                  }, {} as Record<string, number>)
              )
              .sort((a, b) => (b[1] as number) - (a[1] as number))
              .slice(0, 10)
              .map(([subject, count]) => (
                <div key={subject} className="bg-red-50 text-red-700 px-3 py-1 rounded-full text-xs font-bold border border-red-100 flex items-center gap-2">
                  {subject} <span className="bg-red-200 px-1.5 rounded-full">{count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Filters & Search */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 mb-6">
          <div className="flex flex-col sm:flex-row gap-4 justify-between items-center">
            <div className="flex bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
              {(['SE', 'TE', 'BE'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    "flex-1 sm:flex-none px-6 py-2 rounded-lg text-sm font-semibold transition-all",
                    activeTab === tab 
                      ? "bg-white text-indigo-600 shadow-sm" 
                      : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>
            
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Search name or roll no..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
              />
            </div>

            <div className="relative w-full sm:w-64">
              <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Filter by GFM Name..."
                value={gfmFilter}
                onChange={(e) => setGfmFilter(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
              />
            </div>

            <div className="relative w-full sm:w-64">
              <BookOpen className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Filter by Backlog Subject..."
                value={backlogSubjectFilter}
                onChange={(e) => setBacklogSubjectFilter(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm"
              />
            </div>

            <div className="relative w-full sm:w-48">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <select 
                value={backlogYearFilter}
                onChange={(e) => setBacklogYearFilter(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all text-sm appearance-none"
              >
                <option value="">All Backlog Years</option>
                <option value="FE">FE</option>
                <option value="SE">SE</option>
                <option value="TE">TE</option>
                <option value="BE">BE</option>
              </select>
            </div>
          </div>
        </div>

        {/* Student List */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <AnimatePresence mode="popLayout">
            {filteredStudents.map((student) => (
              <motion.div
                layout
                key={student.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                onClick={() => setSelectedStudent(student)}
                className="bg-white rounded-2xl border border-slate-200 p-5 hover:shadow-lg transition-all cursor-pointer group relative"
              >
                <div className="flex justify-between items-start mb-4">
                  {student.photoUrl ? (
                    <img 
                      src={student.photoUrl} 
                      alt={`${student.firstName} ${student.lastName}`} 
                      className="w-12 h-12 rounded-xl object-cover border border-slate-200"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center text-indigo-600 font-bold text-lg">
                      {student.firstName.charAt(0)}
                    </div>
                  )}
                  <div className="flex gap-1">
                    <button 
                      onClick={(e) => { e.stopPropagation(); exportToPDF(student); }}
                      className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-slate-50 rounded-lg transition-colors"
                      title="Print Student Info"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={(e) => openEditModal(student, e)}
                      className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-slate-50 rounded-lg transition-colors"
                      title="Edit Student"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={(e) => handleDeleteStudent(student.id, e)}
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-slate-50 rounded-lg transition-colors"
                      title="Delete Student"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                
                <h3 className="font-bold text-lg text-slate-900 mb-1">{student.firstName} {student.middleName} {student.lastName}</h3>
                <p className="text-sm text-slate-500 mb-4 flex items-center gap-2">
                  <span className="bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded text-xs font-bold">
                    {student.rollNumber}
                  </span>
                  • {student.class} Class
                </p>
                
                <div className="space-y-2 text-sm text-slate-600">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-slate-400" />
                    <span className="truncate">{student.email || 'N/A'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-slate-400" />
                    <span>{student.mobileNo || 'N/A'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-slate-400" />
                    <span className="truncate">{student.localAddress || 'N/A'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-slate-400" />
                    <span className="truncate">GFM: {student.gfmName || 'Not Assigned'}</span>
                  </div>
                  {student.backlogs && student.backlogs.filter(b => b.status === 'Pending' || b.status === 'Failed').length > 0 && (
                    <div className="flex items-center gap-2 text-red-500 font-medium">
                      <X className="w-4 h-4" />
                      <span>{student.backlogs.filter(b => b.status === 'Pending' || b.status === 'Failed').length} Pending Backlogs</span>
                    </div>
                  )}
                </div>

                <div className="mt-4 space-y-1">
                  <div className="flex justify-between text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    <span>Academic Progress</span>
                    <span>{student.academicProgress || 0}%</span>
                  </div>
                  <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${student.academicProgress || 0}%` }}
                      className="bg-indigo-600 h-full"
                    />
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-100 flex justify-between items-center">
                  <span className="text-xs text-slate-400">
                    Added {student.createdAt?.seconds ? new Date(student.createdAt.seconds * 1000).toLocaleDateString() : 'Just now'}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-indigo-500 transition-colors" />
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          
          {filteredStudents.length === 0 && (
            <div className="col-span-full py-20 text-center">
              <div className="bg-slate-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                <Search className="w-8 h-8 text-slate-400" />
              </div>
              <h3 className="text-lg font-medium text-slate-900">No students found</h3>
              <p className="text-slate-500">Try adjusting your search or add a new student.</p>
            </div>
          )}
        </div>
      </main>

      {/* Add/Edit Modal */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-white sticky top-0">
                <h2 className="text-xl font-bold">{isEditing ? 'Edit Student' : 'Add New Student'}</h2>
                <button onClick={() => setIsAddModalOpen(false)} className="p-2 hover:bg-slate-100 rounded-full">
                  <X className="w-5 h-5" />
                </button>
              </div>
              
              <form onSubmit={handleAddStudent} className="p-6 space-y-8 overflow-y-auto">
                {/* Photo Upload Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">Profile Picture</h3>
                  <div className="flex items-center gap-6">
                    <div className="relative group">
                      {formData.photoUrl ? (
                        <img src={formData.photoUrl} alt="Preview" className="w-24 h-24 rounded-2xl object-cover border-2 border-indigo-100" referrerPolicy="no-referrer" />
                      ) : (
                        <div className="w-24 h-24 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-400 border-2 border-dashed border-slate-300">
                          <Plus className="w-8 h-8" />
                        </div>
                      )}
                      {uploadProgress !== null && (
                        <div className="absolute inset-0 bg-white/80 backdrop-blur-sm rounded-2xl flex items-center justify-center">
                          <div className="text-xs font-bold text-indigo-600">{Math.round(uploadProgress)}%</div>
                        </div>
                      )}
                    </div>
                    <div className="flex-1 space-y-2">
                      <p className="text-sm text-slate-500">Upload a professional profile picture (JPG, PNG). Max 5MB.</p>
                      <input 
                        type="file" 
                        accept="image/*"
                        onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
                        className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-bold file:bg-indigo-50 file:text-indigo-600 hover:file:bg-indigo-100 transition-all"
                      />
                    </div>
                  </div>
                </section>

                {/* Personal Information Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">Personal Information</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">First Name</label>
                      <input required value={formData.firstName} onChange={e => setFormData({...formData, firstName: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Middle Name</label>
                      <input required value={formData.middleName} onChange={e => setFormData({...formData, middleName: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Last Name</label>
                      <input required value={formData.lastName} onChange={e => setFormData({...formData, lastName: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Roll Number</label>
                      <input required value={formData.rollNumber} onChange={e => setFormData({...formData, rollNumber: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Email ID</label>
                      <input type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Mobile Number</label>
                      <input value={formData.mobileNo} onChange={e => setFormData({...formData, mobileNo: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Date of Birth</label>
                      <input type="date" value={formData.dob} onChange={e => setFormData({...formData, dob: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Gender</label>
                      <select value={formData.gender} onChange={e => setFormData({...formData, gender: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none">
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Blood Group</label>
                      <input value={formData.bloodGroup} onChange={e => setFormData({...formData, bloodGroup: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Physical Disability</label>
                      <input value={formData.physicalDisability} onChange={e => setFormData({...formData, physicalDisability: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Local Address Type</label>
                      <select value={formData.localAddressType} onChange={e => setFormData({...formData, localAddressType: e.target.value as any})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none">
                        <option value="Urban">Urban</option>
                        <option value="Rural">Rural</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Local Address</label>
                      <textarea value={formData.localAddress} onChange={e => setFormData({...formData, localAddress: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none h-20" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Permanent Address Type</label>
                      <select value={formData.permanentAddressType} onChange={e => setFormData({...formData, permanentAddressType: e.target.value as any})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none">
                        <option value="Urban">Urban</option>
                        <option value="Rural">Rural</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Permanent Address</label>
                      <textarea value={formData.permanentAddress} onChange={e => setFormData({...formData, permanentAddress: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none h-20" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-sm font-semibold text-slate-700">Hobbies</label>
                    <input value={formData.hobbies} onChange={e => setFormData({...formData, hobbies: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                  </div>
                </section>

                {/* Academic Information Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">Academic Information</h3>
                  <div className="space-y-4">
                    <div className="bg-slate-50 p-4 rounded-xl space-y-3">
                      <p className="font-bold text-sm text-slate-600">S.S.C.</p>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input placeholder="School Name" value={formData.ssc?.schoolName} onChange={e => setFormData({...formData, ssc: {...formData.ssc!, schoolName: e.target.value}})} className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                        <input placeholder="Medium" value={formData.ssc?.medium} onChange={e => setFormData({...formData, ssc: {...formData.ssc!, medium: e.target.value}})} className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                        <input placeholder="Month & Year" value={formData.ssc?.monthYear} onChange={e => setFormData({...formData, ssc: {...formData.ssc!, monthYear: e.target.value}})} className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                        <input type="number" placeholder="Percentage" value={formData.ssc?.percentage} onChange={e => setFormData({...formData, ssc: {...formData.ssc!, percentage: parseFloat(e.target.value)}})} className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                      </div>
                    </div>
                    <div className="bg-slate-50 p-4 rounded-xl space-y-3">
                      <p className="font-bold text-sm text-slate-600">H.S.C.</p>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input placeholder="School Name" value={formData.hsc?.schoolName} onChange={e => setFormData({...formData, hsc: {...formData.hsc!, schoolName: e.target.value}})} className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                        <input placeholder="Medium" value={formData.hsc?.medium} onChange={e => setFormData({...formData, hsc: {...formData.hsc!, medium: e.target.value}})} className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                        <input placeholder="Month & Year" value={formData.hsc?.monthYear} onChange={e => setFormData({...formData, hsc: {...formData.hsc!, monthYear: e.target.value}})} className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                        <input type="number" placeholder="Percentage" value={formData.hsc?.percentage} onChange={e => setFormData({...formData, hsc: {...formData.hsc!, percentage: parseFloat(e.target.value)}})} className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">Other Courses</label>
                        <input value={formData.otherCourses} onChange={e => setFormData({...formData, otherCourses: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">CET/Diploma Score</label>
                        <input value={formData.cetDiplomaScore} onChange={e => setFormData({...formData, cetDiplomaScore: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">JEE Score</label>
                        <input value={formData.jeeScore} onChange={e => setFormData({...formData, jeeScore: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">12th PCM Group Total</label>
                        <input value={formData.pcmTotal} onChange={e => setFormData({...formData, pcmTotal: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                      </div>
                    </div>
                  </div>
                </section>

                {/* Parents Information Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">Parents Information</h3>
                  {(['father', 'mother', 'brother', 'sister'] as const).map(role => (
                    <div key={role} className="bg-slate-50 p-4 rounded-xl space-y-3">
                      <p className="font-bold text-sm text-slate-600 capitalize">{role}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                        <input placeholder="Mobile" value={formData.parentsInfo?.[role].mobile} onChange={e => setFormData({...formData, parentsInfo: {...formData.parentsInfo!, [role]: {...formData.parentsInfo![role], mobile: e.target.value}}})} className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                        <input placeholder="Occupation" value={formData.parentsInfo?.[role].occupation} onChange={e => setFormData({...formData, parentsInfo: {...formData.parentsInfo!, [role]: {...formData.parentsInfo![role], occupation: e.target.value}}})} className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                        <input placeholder="Designation" value={formData.parentsInfo?.[role].designation} onChange={e => setFormData({...formData, parentsInfo: {...formData.parentsInfo!, [role]: {...formData.parentsInfo![role], designation: e.target.value}}})} className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                        <input placeholder="Email" value={formData.parentsInfo?.[role].email} onChange={e => setFormData({...formData, parentsInfo: {...formData.parentsInfo!, [role]: {...formData.parentsInfo![role], email: e.target.value}}})} className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                      </div>
                    </div>
                  ))}
                </section>

                {/* Future & GFM Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">Future Plans & GFM Info</h3>
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Future Plan (Job/Civil Services/Further Education/Entrepreneurship)</label>
                      <input value={formData.futurePlan} onChange={e => setFormData({...formData, futurePlan: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Extra Curricular Activity- Courses</label>
                      <input value={formData.extraCurricular} onChange={e => setFormData({...formData, extraCurricular: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Family Background</label>
                      <input value={formData.familyBackground} onChange={e => setFormData({...formData, familyBackground: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Observation of Faculty about student</label>
                      <textarea value={formData.facultyObservation} onChange={e => setFormData({...formData, facultyObservation: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none h-20" />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">Availing Bus Facility</label>
                        <input value={formData.busFacility} onChange={e => setFormData({...formData, busFacility: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">Bus No. & Stop Name</label>
                        <input value={formData.busDetails} onChange={e => setFormData({...formData, busDetails: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">Uniform</label>
                        <input value={formData.uniform} onChange={e => setFormData({...formData, uniform: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">I-Card</label>
                        <input value={formData.iCard} onChange={e => setFormData({...formData, iCard: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">Library Card No</label>
                        <input value={formData.libraryCardNo} onChange={e => setFormData({...formData, libraryCardNo: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">Category</label>
                        <input value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">Fee Concession/Scholarship</label>
                        <input value={formData.scholarship} onChange={e => setFormData({...formData, scholarship: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" />
                      </div>
                      <div className="space-y-1">
                        <label className="text-sm font-semibold text-slate-700">Guardian Faculty Member (GFM)</label>
                        <input value={formData.gfmName} onChange={e => setFormData({...formData, gfmName: e.target.value})} className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" placeholder="Enter GFM Name" />
                      </div>
                    </div>
                  </div>
                </section>

                {/* Engineering Academic Progress Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">Engineering Academic Progress (CGPA)</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {(['fe', 'se', 'te', 'be'] as const).map(year => (
                      <div key={year} className="bg-slate-50 p-4 rounded-xl space-y-3">
                        <p className="font-bold text-sm text-slate-600 uppercase">{year} Year</p>
                        <div className="space-y-2">
                          <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Sem I CGPA</label>
                            <input 
                              placeholder="e.g. 8.5" 
                              value={formData.engineeringProgress?.[year].sem1} 
                              onChange={e => setFormData({...formData, engineeringProgress: {...formData.engineeringProgress!, [year]: {...formData.engineeringProgress![year], sem1: e.target.value}}})} 
                              className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm" 
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-400 uppercase">Sem II CGPA</label>
                            <input 
                              placeholder="e.g. 8.7" 
                              value={formData.engineeringProgress?.[year].sem2} 
                              onChange={e => setFormData({...formData, engineeringProgress: {...formData.engineeringProgress!, [year]: {...formData.engineeringProgress![year], sem2: e.target.value}}})} 
                              className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm" 
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* SWOC Analysis Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">Academic Progress & Backlogs</h3>
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-sm font-semibold text-slate-700">Overall Academic Progress (%)</label>
                      <input 
                        type="number" 
                        min="0" 
                        max="100" 
                        value={formData.academicProgress} 
                        onChange={e => setFormData({...formData, academicProgress: parseFloat(e.target.value)})} 
                        className="w-full px-4 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none" 
                      />
                    </div>
                    
                    <div className="space-y-3">
                      <div className="flex justify-between items-center">
                        <label className="text-sm font-semibold text-slate-700">Backlog Records</label>
                        <button 
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, backlogs: [...(prev.backlogs || []), { subject: '', year: 'FE', semester: '1', status: 'Pending' }] }))}
                          className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" /> Add Backlog
                        </button>
                      </div>
                      
                      <div className="space-y-2">
                        {formData.backlogs?.map((backlog, index) => (
                          <div key={index} className="bg-slate-50 p-3 rounded-xl grid grid-cols-1 sm:grid-cols-5 gap-2 items-end">
                            <div className="sm:col-span-2">
                              <label className="text-[10px] font-bold text-slate-400 uppercase">Subject</label>
                              <input 
                                value={backlog.subject} 
                                onChange={e => {
                                  const newBacklogs = [...formData.backlogs!];
                                  newBacklogs[index].subject = e.target.value;
                                  setFormData({...formData, backlogs: newBacklogs});
                                }}
                                className="w-full px-2 py-1 text-sm border border-slate-200 rounded-lg"
                                placeholder="Subject Name"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold text-slate-400 uppercase">Year</label>
                              <select 
                                value={backlog.year} 
                                onChange={e => {
                                  const newBacklogs = [...formData.backlogs!];
                                  newBacklogs[index].year = e.target.value;
                                  setFormData({...formData, backlogs: newBacklogs});
                                }}
                                className="w-full px-2 py-1 text-sm border border-slate-200 rounded-lg"
                              >
                                <option value="FE">FE</option>
                                <option value="SE">SE</option>
                                <option value="TE">TE</option>
                                <option value="BE">BE</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-[10px] font-bold text-slate-400 uppercase">Status</label>
                              <select 
                                value={backlog.status} 
                                onChange={e => {
                                  const newBacklogs = [...formData.backlogs!];
                                  newBacklogs[index].status = e.target.value as any;
                                  setFormData({...formData, backlogs: newBacklogs});
                                }}
                                className="w-full px-2 py-1 text-sm border border-slate-200 rounded-lg"
                              >
                                <option value="Pending">Pending</option>
                                <option value="Cleared">Cleared</option>
                                <option value="Failed">Failed</option>
                                <option value="Pass">Pass</option>
                              </select>
                            </div>
                            <button 
                              type="button"
                              onClick={() => {
                                const newBacklogs = formData.backlogs!.filter((_, i) => i !== index);
                                setFormData({...formData, backlogs: newBacklogs});
                              }}
                              className="p-2 text-red-500 hover:bg-red-50 rounded-lg flex justify-center"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>

                {/* SWOC Analysis Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">SWOC Analysis</h3>
                  {(['strengths', 'weaknesses', 'opportunities', 'threats'] as const).map(type => (
                    <div key={type} className="bg-slate-50 p-4 rounded-xl space-y-3">
                      <p className="font-bold text-sm text-slate-600 capitalize">{type}</p>
                      <div className="space-y-2">
                        <input placeholder="Q1 Answer" value={formData.swoc?.[type].q1} onChange={e => setFormData({...formData, swoc: {...formData.swoc!, [type]: {...formData.swoc![type], q1: e.target.value}}})} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                        <input placeholder="Q2 Answer" value={formData.swoc?.[type].q2} onChange={e => setFormData({...formData, swoc: {...formData.swoc!, [type]: {...formData.swoc![type], q2: e.target.value}}})} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                        <input placeholder="Q3 Answer" value={formData.swoc?.[type].q3} onChange={e => setFormData({...formData, swoc: {...formData.swoc!, [type]: {...formData.swoc![type], q3: e.target.value}}})} className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm" />
                      </div>
                    </div>
                  ))}
                </section>

                <div className="pt-4 sticky bottom-0 bg-white">
                  <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-xl font-bold shadow-lg transition-all">
                    {isEditing ? 'Save Changes' : 'Add Student'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Detail Modal */}
      <AnimatePresence>
        {selectedStudent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedStudent(null)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-white sticky top-0">
                <div className="flex items-center gap-3">
                  {selectedStudent.photoUrl ? (
                    <img src={selectedStudent.photoUrl} alt={`${selectedStudent.firstName} ${selectedStudent.lastName}`} className="w-12 h-12 rounded-full object-cover border-2 border-indigo-100" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-10 h-10 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-600 font-bold">
                      {selectedStudent.firstName.charAt(0)}
                    </div>
                  )}
                  <div>
                    <h2 className="text-xl font-bold">{selectedStudent.firstName} {selectedStudent.middleName} {selectedStudent.lastName}</h2>
                    <p className="text-xs text-slate-500">Roll No: {selectedStudent.rollNumber}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button 
                    onClick={() => {
                      const studentToEdit = selectedStudent;
                      setSelectedStudent(null);
                      openEditModal(studentToEdit, { stopPropagation: () => {} } as any);
                    }}
                    className="flex items-center gap-2 px-4 py-2 bg-slate-100 text-slate-700 rounded-xl font-bold text-sm hover:bg-slate-200 transition-colors shadow-sm"
                  >
                    <Edit2 className="w-4 h-4" />
                    Edit
                  </button>
                  <button 
                    onClick={() => exportToPDF(selectedStudent)}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold text-sm hover:bg-indigo-700 transition-colors shadow-sm"
                  >
                    <Printer className="w-4 h-4" />
                    Print Info
                  </button>
                  <button onClick={() => setSelectedStudent(null)} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              
              <div className="p-6 space-y-8 overflow-y-auto max-h-[70vh]">
                {/* Personal Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">Personal Information</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-y-3 gap-x-8">
                    <DetailItem label="First Name" value={selectedStudent.firstName} />
                    <DetailItem label="Middle Name" value={selectedStudent.middleName} />
                    <DetailItem label="Last Name" value={selectedStudent.lastName} />
                    <DetailItem label="Roll Number" value={selectedStudent.rollNumber} />
                    <DetailItem label="Email" value={selectedStudent.email} />
                    <DetailItem label="Mobile" value={selectedStudent.mobileNo} />
                    <DetailItem label="DOB" value={selectedStudent.dob} />
                    <DetailItem label="Gender" value={selectedStudent.gender} />
                    <DetailItem label="Blood Group" value={selectedStudent.bloodGroup} />
                    <DetailItem label="Disability" value={selectedStudent.physicalDisability} />
                    <DetailItem label="Local Address" value={`${selectedStudent.localAddress} (${selectedStudent.localAddressType})`} />
                    <DetailItem label="Permanent Address" value={`${selectedStudent.permanentAddress} (${selectedStudent.permanentAddressType})`} />
                    <DetailItem label="Hobbies" value={selectedStudent.hobbies} className="md:col-span-2" />
                  </div>
                </section>

                {/* Academic Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">Academic Information</h3>
                  <div className="space-y-4">
                    <div className="bg-slate-50 p-4 rounded-xl">
                      <p className="font-bold text-sm text-slate-600 mb-2">S.S.C.</p>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <DetailItem label="School" value={selectedStudent.ssc?.schoolName} />
                        <DetailItem label="Medium" value={selectedStudent.ssc?.medium} />
                        <DetailItem label="Year" value={selectedStudent.ssc?.monthYear} />
                        <DetailItem label="%" value={selectedStudent.ssc?.percentage?.toString()} />
                      </div>
                    </div>
                    <div className="bg-slate-50 p-4 rounded-xl">
                      <p className="font-bold text-sm text-slate-600 mb-2">H.S.C.</p>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <DetailItem label="School" value={selectedStudent.hsc?.schoolName} />
                        <DetailItem label="Medium" value={selectedStudent.hsc?.medium} />
                        <DetailItem label="Year" value={selectedStudent.hsc?.monthYear} />
                        <DetailItem label="%" value={selectedStudent.hsc?.percentage?.toString()} />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <DetailItem label="Other Courses" value={selectedStudent.otherCourses} />
                      <DetailItem label="CET/Diploma" value={selectedStudent.cetDiplomaScore} />
                      <DetailItem label="JEE Score" value={selectedStudent.jeeScore} />
                      <DetailItem label="PCM Total" value={selectedStudent.pcmTotal} />
                    </div>
                  </div>
                </section>

                {/* Parents Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">Parents Information</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {(['father', 'mother', 'brother', 'sister'] as const).map(role => (
                      <div key={role} className="bg-slate-50 p-4 rounded-xl">
                        <p className="font-bold text-sm text-slate-600 mb-2 capitalize">{role}</p>
                        <div className="space-y-1">
                          <p className="text-sm"><span className="text-slate-500">Mobile:</span> {selectedStudent.parentsInfo?.[role].mobile || '-'}</p>
                          <p className="text-sm"><span className="text-slate-500">Occupation:</span> {selectedStudent.parentsInfo?.[role].occupation || '-'}</p>
                          <p className="text-sm"><span className="text-slate-500">Designation:</span> {selectedStudent.parentsInfo?.[role].designation || '-'}</p>
                          <p className="text-sm"><span className="text-slate-500">Email:</span> {selectedStudent.parentsInfo?.[role].email || '-'}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* GFM & Future Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">GFM & Future Plans</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-y-3 gap-x-8">
                    <DetailItem label="Future Plan" value={selectedStudent.futurePlan} className="md:col-span-2" />
                    <DetailItem label="Extra Curricular" value={selectedStudent.extraCurricular} className="md:col-span-2" />
                    <DetailItem label="Family Background" value={selectedStudent.familyBackground} className="md:col-span-2" />
                    <DetailItem label="Faculty Observation" value={selectedStudent.facultyObservation} className="md:col-span-2" />
                    <DetailItem label="Bus Facility" value={selectedStudent.busFacility} />
                    <DetailItem label="Bus Details" value={selectedStudent.busDetails} />
                    <DetailItem label="Uniform" value={selectedStudent.uniform} />
                    <DetailItem label="I-Card" value={selectedStudent.iCard} />
                    <DetailItem label="Library Card" value={selectedStudent.libraryCardNo} />
                    <DetailItem label="Category" value={selectedStudent.category} />
                    <DetailItem label="Scholarship" value={selectedStudent.scholarship} />
                    <DetailItem label="GFM Name" value={selectedStudent.gfmName} />
                  </div>
                </section>

                {/* Engineering Academic Progress Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">Engineering Academic Progress (CGPA)</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {(['fe', 'se', 'te', 'be'] as const).map(year => (
                      <div key={year} className="bg-slate-50 p-3 rounded-xl">
                        <p className="font-bold text-xs text-slate-500 uppercase mb-2">{year} Year</p>
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-400">Sem I:</span>
                            <span className="font-bold">{selectedStudent.engineeringProgress?.[year].sem1 || '-'}</span>
                          </div>
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-400">Sem II:</span>
                            <span className="font-bold">{selectedStudent.engineeringProgress?.[year].sem2 || '-'}</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* SWOC Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">Academic Progress & Backlogs</h3>
                  <div className="space-y-6">
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm font-bold text-slate-700">
                        <span>Overall Progress</span>
                        <span>{selectedStudent.academicProgress || 0}%</span>
                      </div>
                      <div className="w-full bg-slate-100 h-3 rounded-full overflow-hidden">
                        <motion.div 
                          initial={{ width: 0 }}
                          animate={{ width: `${selectedStudent.academicProgress || 0}%` }}
                          className="bg-indigo-600 h-full"
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <p className="font-bold text-sm text-slate-600">Backlog History</p>
                      {selectedStudent.backlogs && selectedStudent.backlogs.length > 0 ? (
                        <div className="grid grid-cols-1 gap-2">
                          {selectedStudent.backlogs.map((backlog, idx) => (
                            <div key={idx} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
                              <div>
                                <p className="font-bold text-sm">{backlog.subject}</p>
                                <p className="text-xs text-slate-500">{backlog.year} Year • Semester {backlog.semester}</p>
                              </div>
                              <span className={cn(
                                "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
                                (backlog.status === 'Cleared' || backlog.status === 'Pass') ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                              )}>
                                {backlog.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-slate-500 italic">No backlog records found.</p>
                      )}
                    </div>
                  </div>
                </section>

                {/* SWOC Section */}
                <section className="space-y-4">
                  <h3 className="text-lg font-bold text-indigo-600 border-b border-indigo-100 pb-2">SWOC Analysis</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(['strengths', 'weaknesses', 'opportunities', 'threats'] as const).map(type => (
                      <div key={type} className="bg-slate-50 p-4 rounded-xl">
                        <p className="font-bold text-sm text-slate-600 mb-2 capitalize">{type}</p>
                        <ul className="list-disc list-inside text-sm space-y-1 text-slate-700">
                          {selectedStudent.swoc?.[type].q1 && <li>{selectedStudent.swoc[type].q1}</li>}
                          {selectedStudent.swoc?.[type].q2 && <li>{selectedStudent.swoc[type].q2}</li>}
                          {selectedStudent.swoc?.[type].q3 && <li>{selectedStudent.swoc[type].q3}</li>}
                        </ul>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DetailItem({ label, value, className }: { label: string; value?: string; className?: string }) {
  return (
    <div className={cn("space-y-0.5", className)}>
      <p className="text-xs text-slate-500 font-medium">{label}</p>
      <p className="text-sm font-semibold text-slate-900">{value || 'N/A'}</p>
    </div>
  );
}

