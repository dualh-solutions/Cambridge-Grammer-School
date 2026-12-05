import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { apiPost } from '../../lib/apiClient';
import { db } from '../../lib/firebase';
import { normalizeId } from '@shared/ids';
import { marksSheetSchema, type ExamFormValues, type MarksSheetInput } from '@shared/schemas/exams';
import type {
  Enrollment,
  Exam,
  ExamStatus,
  MarksSheet,
  PublishedResult,
  SectionSubject,
} from '@shared/types';

function requireDb() {
  if (!db) throw new Error('Firestore is not initialized');
  return db;
}

// ─── Exams ────────────────────────────────────────────────────────────────────

export async function listExams(sessionId: string): Promise<Exam[]> {
  if (!sessionId) return [];
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'exams'), where('sessionId', '==', sessionId)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Exam, 'id'>) }))
    .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
}

export async function saveExam(values: ExamFormValues, existingId?: string): Promise<string> {
  const firestore = requireDb();
  const slug = normalizeId(values.name);
  const id = existingId ?? `${values.sessionId}_${slug}`;
  const ref = doc(firestore, 'exams', id);

  if (!existingId) {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      throw new Error(`Exam "${values.name}" already exists in this session`);
    }
    await setDoc(ref, {
      sessionId: values.sessionId,
      name: values.name.trim(),
      slug,
      classIds: values.classIds,
      startDate: values.startDate,
      endDate: values.endDate,
      defaultMaxMarks: Math.round(values.defaultMaxMarks),
      status: 'draft',
      createdAt: serverTimestamp(),
    });
  } else {
    await updateDoc(ref, {
      name: values.name.trim(),
      classIds: values.classIds,
      startDate: values.startDate,
      endDate: values.endDate,
      defaultMaxMarks: Math.round(values.defaultMaxMarks),
    });
  }

  return id;
}

export async function setExamStatus(
  examId: string,
  status: Extract<ExamStatus, 'draft' | 'marking' | 'locked'>,
): Promise<void> {
  const firestore = requireDb();
  await updateDoc(doc(firestore, 'exams', examId), { status });
}

export async function deleteExam(examId: string): Promise<void> {
  const firestore = requireDb();
  const marksSnap = await getDocs(
    query(collection(firestore, 'marks'), where('examId', '==', examId)),
  );
  if (!marksSnap.empty) {
    throw new Error('Cannot delete an exam that already has marks sheets.');
  }
  await deleteDoc(doc(firestore, 'exams', examId));
}

// ─── Marks sheets ─────────────────────────────────────────────────────────────

export async function listExamMarks(examId: string): Promise<MarksSheet[]> {
  if (!examId) return [];
  const firestore = requireDb();
  const snap = await getDocs(query(collection(firestore, 'marks'), where('examId', '==', examId)));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MarksSheet, 'id'>) }));
}

export async function getMarksSheet(
  examId: string,
  sectionId: string,
  subjectId: string,
): Promise<MarksSheet | null> {
  if (!examId || !sectionId || !subjectId) return null;
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'marks', `${examId}_${sectionId}_${subjectId}`));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<MarksSheet, 'id'>) };
}

export async function saveMarksSheet(input: MarksSheetInput, enteredBy: string): Promise<string> {
  const parsed = marksSheetSchema.parse(input);
  const firestore = requireDb();
  const id = `${parsed.examId}_${parsed.sectionId}_${parsed.subjectId}`;

  await setDoc(doc(firestore, 'marks', id), {
    examId: parsed.examId,
    sectionId: parsed.sectionId,
    subjectId: parsed.subjectId,
    sessionId: parsed.sessionId,
    maxMarks: parsed.maxMarks,
    status: parsed.status,
    records: parsed.records,
    enteredBy,
    updatedAt: serverTimestamp(),
  });

  return id;
}

// ─── Teacher assignments & roster ─────────────────────────────────────────────

export async function listTeacherSectionSubjects(
  sessionId: string,
  teacherId: string,
): Promise<SectionSubject[]> {
  if (!sessionId || !teacherId) return [];
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'sectionSubjects'), where('teacherId', '==', teacherId)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<SectionSubject, 'id'>) }))
    .filter((ss) => ss.sessionId === sessionId)
    .sort(
      (a, b) =>
        a.sectionId.localeCompare(b.sectionId) || a.subjectName.localeCompare(b.subjectName),
    );
}

export async function listSectionEnrollments(
  sectionId: string,
  sessionId: string,
): Promise<Enrollment[]> {
  if (!sectionId || !sessionId) return [];
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'enrollments'), where('sectionId', '==', sectionId)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Enrollment, 'id'>) }))
    .filter((e) => e.sessionId === sessionId && e.status === 'active')
    .sort(
      (a, b) => (a.rollNo ?? 999) - (b.rollNo ?? 999) || a.studentName.localeCompare(b.studentName),
    );
}

// ─── Published Results & Server API ───────────────────────────────────────────

export async function listExamPublishedResults(examId: string): Promise<PublishedResult[]> {
  if (!examId) return [];
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'publishedResults'), where('examId', '==', examId)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<PublishedResult, 'id'>) }))
    .sort(
      (a, b) =>
        a.sectionName.localeCompare(b.sectionName) ||
        a.position - b.position ||
        a.studentName.localeCompare(b.studentName),
    );
}

export async function listStudentPublishedResults(studentId: string): Promise<PublishedResult[]> {
  if (!studentId) return [];
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'publishedResults'), where('studentId', '==', studentId)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<PublishedResult, 'id'>) }))
    .sort((a, b) => b.examName.localeCompare(a.examName));
}

export async function publishExam(
  examId: string,
): Promise<{ examId: string; publishedCount: number }> {
  return apiPost('/api/exams/publish', { examId });
}

export async function unpublishExam(
  examId: string,
): Promise<{ examId: string; removedCount: number }> {
  return apiPost('/api/exams/unpublish', { examId });
}
