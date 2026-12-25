import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { apiPost } from '../../lib/apiClient';
import { db } from '../../lib/firebase';
import { resizeImageToBlob } from '../../lib/imageResize';
import type {
  CreateStudentInput,
  CreateTeacherInput,
  EnrollStudentInput,
  ImportBatchInput,
  UpdateStudentInput,
  UpdateTeacherInput,
  WithdrawStudentInput,
} from '@shared/schemas/people';
import type {
  Enrollment,
  ImportResultRow,
  Student,
  StudentDocType,
  StudentDocument,
  Teacher,
} from '@shared/types';

function requireDb() {
  if (!db) throw new Error('Firestore is not initialized');
  return db;
}

// ─── Teachers ─────────────────────────────────────────────────────────────────

export async function listTeachers(): Promise<Teacher[]> {
  const firestore = requireDb();
  const snap = await getDocs(collection(firestore, 'teachers'));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Teacher, 'id'>) }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
}

export async function getTeacher(id: string): Promise<Teacher | null> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'teachers', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<Teacher, 'id'>) };
}

export async function createTeacher(
  input: CreateTeacherInput,
): Promise<{ teacherId: string; uid: string; loginEmail: string; temporaryPassword?: string }> {
  return apiPost('/api/users/create-teacher', input);
}

export async function updateTeacher(input: UpdateTeacherInput): Promise<{ teacherId: string }> {
  return apiPost('/api/teachers/update', input);
}

export async function resetUserPassword(
  uid: string,
): Promise<{ uid: string; temporaryPassword?: string }> {
  return apiPost('/api/users/reset-password', { uid });
}

export async function setUserActive(
  uid: string,
  active: boolean,
): Promise<{ uid: string; active: boolean }> {
  return apiPost('/api/users/set-active', { uid, active });
}

// ─── Students ─────────────────────────────────────────────────────────────────

export interface StudentFilters {
  classId?: string;
  sectionId?: string;
  status?: string;
  search?: string;
}

export async function listStudents(filters?: StudentFilters): Promise<Student[]> {
  const firestore = requireDb();
  const snap = await getDocs(collection(firestore, 'students'));
  let students = snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Student, 'id'>) }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  if (filters?.status && filters.status !== 'all') {
    students = students.filter((s) => s.status === filters.status);
  }
  if (filters?.classId && filters.classId !== 'all') {
    students = students.filter((s) => s.currentClassId === filters.classId);
  }
  if (filters?.sectionId && filters.sectionId !== 'all') {
    students = students.filter((s) => s.currentSectionId === filters.sectionId);
  }

  if (filters?.search) {
    const term = filters.search.trim().toLowerCase();
    students = students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(term) ||
        s.admissionNo.toLowerCase().includes(term) ||
        s.guardianName.toLowerCase().includes(term) ||
        s.guardianPhone.includes(term),
    );
  }

  return students;
}

export async function getStudent(id: string): Promise<Student | null> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'students', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<Student, 'id'>) };
}

export async function createStudent(
  input: CreateStudentInput,
): Promise<{ studentId: string; uid: string; loginEmail: string; temporaryPassword?: string }> {
  return apiPost('/api/users/create-student', input);
}

export async function updateStudent(input: UpdateStudentInput): Promise<{ studentId: string }> {
  return apiPost('/api/students/update', input);
}

export async function enrollStudent(input: EnrollStudentInput): Promise<{ enrollmentId: string }> {
  return apiPost('/api/students/enroll', input);
}

export async function withdrawStudent(input: WithdrawStudentInput): Promise<{ studentId: string }> {
  return apiPost('/api/students/withdraw', input);
}

export async function listStudentEnrollments(studentId: string): Promise<Enrollment[]> {
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'enrollments'), where('studentId', '==', studentId)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Enrollment, 'id'>) }))
    .sort((a, b) => b.sessionId.localeCompare(a.sessionId));
}

export async function listStudentDocuments(studentId: string): Promise<StudentDocument[]> {
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'studentDocuments'), where('studentId', '==', studentId)),
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudentDocument, 'id'>) }));
}

export async function importStudentsBatch(
  input: ImportBatchInput,
): Promise<{ results: ImportResultRow[] }> {
  return apiPost('/api/import/students', input);
}

// ─── File Storage (Cloudflare R2 via signed URLs) ─────────────────────────────

function assertTrustedR2Url(rawUrl: string): string {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.r2.cloudflarestorage.com')) {
    throw new Error('Blocked untrusted storage URL');
  }
  return parsed.toString();
}

export async function getDownloadUrl(r2Key: string): Promise<string> {
  const res = await apiPost<{ downloadUrl: string }>('/api/files/download-url', { r2Key });
  return assertTrustedR2Url(res.downloadUrl);
}

export async function deleteR2File(
  r2Key: string,
  studentId?: string,
  documentId?: string,
): Promise<void> {
  await apiPost('/api/files/delete', { r2Key, studentId, documentId });
}

export async function uploadStudentPhoto(studentId: string, file: File): Promise<string> {
  const { blob } = await resizeImageToBlob(file, 400, 0.85);

  const { uploadUrl, r2Key } = await apiPost<{ uploadUrl: string; r2Key: string }>(
    '/api/files/upload-url',
    {
      target: 'student-photo',
      studentId,
      fileName: 'photo.jpg',
      contentType: 'image/jpeg',
      size: blob.size,
    },
  );

  const res = await fetch(assertTrustedR2Url(uploadUrl), {
    method: 'PUT',
    headers: { 'Content-Type': 'image/jpeg' },
    body: blob,
  });

  if (!res.ok) {
    throw new Error(`Direct R2 upload failed with status ${res.status}`);
  }

  await apiPost('/api/files/confirm', {
    target: 'student-photo',
    r2Key,
    studentId,
  });

  return r2Key;
}

export async function uploadStudentDocument(
  studentId: string,
  file: File,
  documentType: StudentDocType,
): Promise<string> {
  const { uploadUrl, r2Key } = await apiPost<{ uploadUrl: string; r2Key: string }>(
    '/api/files/upload-url',
    {
      target: 'student-document',
      studentId,
      documentType,
      fileName: file.name,
      contentType: file.type || 'application/pdf',
      size: file.size,
    },
  );

  const res = await fetch(assertTrustedR2Url(uploadUrl), {
    method: 'PUT',
    headers: { 'Content-Type': file.type || 'application/pdf' },
    body: file,
  });

  if (!res.ok) {
    throw new Error(`Direct R2 upload failed with status ${res.status}`);
  }

  await apiPost('/api/files/confirm', {
    target: 'student-document',
    r2Key,
    studentId,
    documentType,
    fileName: file.name,
    contentType: file.type || 'application/pdf',
    size: file.size,
  });

  return r2Key;
}

export async function uploadSchoolLogo(file: File): Promise<string> {
  const { blob } = await resizeImageToBlob(file, 400, 0.85);

  const { uploadUrl, r2Key } = await apiPost<{ uploadUrl: string; r2Key: string }>(
    '/api/files/upload-url',
    {
      target: 'school-logo',
      fileName: 'logo.png',
      contentType: 'image/jpeg',
      size: blob.size,
    },
  );

  const res = await fetch(assertTrustedR2Url(uploadUrl), {
    method: 'PUT',
    headers: { 'Content-Type': 'image/jpeg' },
    body: blob,
  });

  if (!res.ok) {
    throw new Error(`Logo upload failed with status ${res.status}`);
  }

  await apiPost('/api/files/confirm', {
    target: 'school-logo',
    r2Key,
  });

  return r2Key;
}
