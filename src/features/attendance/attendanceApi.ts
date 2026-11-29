import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { apiPost } from '../../lib/apiClient';
import { db } from '../../lib/firebase';
import type { AttendanceDoc, Enrollment, StudentAttendanceDoc } from '@shared/types';
import type { CorrectAttendanceInput, SubmitAttendanceInput } from '@shared/schemas/attendance';

function requireDb() {
  if (!db) throw new Error('Firestore is not initialized');
  return db;
}

// ─── Attendance sheet queries ──────────────────────────────────────────────────

/** Fetch the attendance doc for a given section + date (may be null if not submitted yet). */
export async function getAttendanceSheet(
  sectionId: string,
  date: string,
): Promise<AttendanceDoc | null> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'attendance', `${sectionId}_${date}`));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<AttendanceDoc, 'id'>) };
}

/** List attendance sheets for a section (most recent first). */
export async function listAttendanceSheets(sectionId: string): Promise<AttendanceDoc[]> {
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'attendance'), where('sectionId', '==', sectionId)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceDoc, 'id'>) }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** List attendance sheets for all sections in a session (admin view). */
export async function listSessionAttendance(sessionId: string): Promise<AttendanceDoc[]> {
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'attendance'), where('sessionId', '==', sessionId)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceDoc, 'id'>) }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** List enrollments for a section (used to build the attendance roster). */
export async function getSectionRoster(
  sectionId: string,
  sessionId: string,
): Promise<Enrollment[]> {
  const firestore = requireDb();
  const snap = await getDocs(
    query(
      collection(firestore, 'enrollments'),
      where('sectionId', '==', sectionId),
      where('sessionId', '==', sessionId),
      where('status', '==', 'active'),
    ),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Enrollment, 'id'>) }))
    .sort(
      (a, b) => (a.rollNo ?? 999) - (b.rollNo ?? 999) || a.studentName.localeCompare(b.studentName),
    );
}

// ─── Student attendance ────────────────────────────────────────────────────────

/** Get a student's monthly attendance doc. */
export async function getStudentAttendance(
  sessionId: string,
  studentId: string,
  month: string,
): Promise<StudentAttendanceDoc | null> {
  const firestore = requireDb();
  const snap = await getDoc(
    doc(firestore, 'studentAttendance', `${sessionId}_${studentId}_${month}`),
  );
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<StudentAttendanceDoc, 'id'>) };
}

/** List all monthly attendance docs for a student. */
export async function listStudentAttendance(
  sessionId: string,
  studentId: string,
): Promise<StudentAttendanceDoc[]> {
  const firestore = requireDb();
  const snap = await getDocs(
    query(
      collection(firestore, 'studentAttendance'),
      where('sessionId', '==', sessionId),
      where('studentId', '==', studentId),
    ),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<StudentAttendanceDoc, 'id'>) }))
    .sort((a, b) => b.month.localeCompare(a.month));
}

// ─── Mutations via API ─────────────────────────────────────────────────────────

export async function submitAttendance(
  input: SubmitAttendanceInput,
): Promise<{ attendanceId: string; counts: { P: number; A: number; L: number; LV: number } }> {
  return apiPost('/api/attendance/submit', input as unknown as Record<string, unknown>);
}

export async function correctAttendance(input: CorrectAttendanceInput): Promise<{
  attendanceId: string;
  changesCount: number;
  counts: { P: number; A: number; L: number; LV: number };
}> {
  return apiPost('/api/attendance/correct', input as unknown as Record<string, unknown>);
}
