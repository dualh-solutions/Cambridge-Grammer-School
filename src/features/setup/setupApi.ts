import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { apiPost } from '../../lib/apiClient';
import { buildSectionId, buildSectionSubjectId, normalizeId } from '@shared/ids';
import type {
  AcademicSession,
  FeeType,
  GradingBand,
  GradingSettings,
  SchoolClass,
  SchoolSettings,
  Section,
  SectionSubject,
  Subject,
} from '@shared/types';
import type {
  ClassFormValues,
  FeeTypeFormValues,
  SchoolSettingsFormValues,
  SectionFormValues,
  SectionSubjectFormValues,
  SessionFormValues,
  SubjectFormValues,
} from '@shared/schemas/setup';

function requireDb() {
  if (!db) throw new Error('Firestore is not initialized');
  return db;
}

export const DEFAULT_GRADING_BANDS: GradingBand[] = [
  { min: 90, grade: 'A*' },
  { min: 80, grade: 'A' },
  { min: 70, grade: 'B' },
  { min: 60, grade: 'C' },
  { min: 50, grade: 'D' },
  { min: 40, grade: 'E' },
  { min: 0, grade: 'U' },
];

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  name: 'Cambridge School',
  address: '',
  phone: '',
  logoKey: null,
  currency: 'PKR',
  dueDay: 10,
  currentSessionId: null,
};

export const DEFAULT_CLASSES: Array<{
  id: string;
  name: string;
  order: number;
  hasElectives: boolean;
}> = [
  { id: 'playgroup', name: 'Playgroup', order: 1, hasElectives: false },
  { id: 'nursery', name: 'Nursery', order: 2, hasElectives: false },
  { id: 'prep', name: 'Prep', order: 3, hasElectives: false },
  ...Array.from({ length: 10 }, (_, idx) => {
    const grade = idx + 1;
    return {
      id: `grade-${grade}`,
      name: `Grade ${grade}`,
      order: grade + 3,
      hasElectives: grade >= 9,
    };
  }),
];

// ─── Sessions ─────────────────────────────────────────────────────────────────

export async function listSessions(): Promise<AcademicSession[]> {
  const firestore = requireDb();
  const snap = await getDocs(collection(firestore, 'sessions'));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicSession, 'id'>) }))
    .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
}

export async function saveSession(values: SessionFormValues, existingId?: string): Promise<string> {
  const firestore = requireDb();
  const id = existingId ?? normalizeId(values.name);
  const ref = doc(firestore, 'sessions', id);

  if (!existingId) {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      throw new Error(`Session "${values.name}" already exists`);
    }
  }

  const allSnap = await getDocs(collection(firestore, 'sessions'));
  const hasCurrent = allSnap.docs.some((d) => d.data().isCurrent === true);
  const currentDoc = existingId ? allSnap.docs.find((d) => d.id === existingId) : undefined;
  const isCurrent = existingId ? currentDoc?.data().isCurrent === true : !hasCurrent;

  await setDoc(
    ref,
    {
      name: values.name.trim(),
      startDate: values.startDate,
      endDate: values.endDate,
      status: values.status,
      isCurrent,
    },
    { merge: true },
  );

  if (isCurrent && !existingId) {
    await setDoc(doc(firestore, 'settings', 'school'), { currentSessionId: id }, { merge: true });
  }

  return id;
}

export async function setCurrentSession(sessionId: string): Promise<void> {
  const firestore = requireDb();
  const snap = await getDocs(collection(firestore, 'sessions'));
  const target = snap.docs.find((d) => d.id === sessionId);
  if (!target) {
    throw new Error('Selected session does not exist');
  }

  const batch = writeBatch(firestore);
  for (const d of snap.docs) {
    batch.update(d.ref, { isCurrent: d.id === sessionId });
  }
  batch.set(doc(firestore, 'settings', 'school'), { currentSessionId: sessionId }, { merge: true });
  await batch.commit();
}

export async function deleteSession(sessionId: string): Promise<void> {
  const firestore = requireDb();
  const sessionDoc = await getDoc(doc(firestore, 'sessions', sessionId));
  if (sessionDoc.exists() && sessionDoc.data().isCurrent === true) {
    throw new Error('Cannot delete the current active session. Switch current session first.');
  }
  const secSnap = await getDocs(
    query(collection(firestore, 'sections'), where('sessionId', '==', sessionId), limit(1)),
  );
  if (!secSnap.empty) {
    throw new Error('Cannot delete a session that has sections. Delete its sections first.');
  }
  await deleteDoc(doc(firestore, 'sessions', sessionId));
}

// ─── Classes ──────────────────────────────────────────────────────────────────

export async function listClasses(): Promise<SchoolClass[]> {
  const firestore = requireDb();
  const snap = await getDocs(collection(firestore, 'classes'));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<SchoolClass, 'id'>) }))
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
}

export async function saveClass(values: ClassFormValues, existingId?: string): Promise<string> {
  const firestore = requireDb();
  const id = existingId ?? normalizeId(values.name);
  const ref = doc(firestore, 'classes', id);

  if (!existingId) {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      throw new Error(`Class "${values.name}" already exists`);
    }
  }

  await setDoc(
    ref,
    {
      name: values.name.trim(),
      order: values.order,
      hasElectives: values.hasElectives,
    },
    { merge: true },
  );
  return id;
}

export async function seedDefaultClasses(): Promise<number> {
  const firestore = requireDb();
  const existingSnap = await getDocs(collection(firestore, 'classes'));
  const existingIds = new Set(existingSnap.docs.map((d) => d.id));

  const batch = writeBatch(firestore);
  let added = 0;
  for (const cls of DEFAULT_CLASSES) {
    if (!existingIds.has(cls.id)) {
      batch.set(doc(firestore, 'classes', cls.id), {
        name: cls.name,
        order: cls.order,
        hasElectives: cls.hasElectives,
      });
      added++;
    }
  }
  if (added > 0) {
    await batch.commit();
  }
  return added;
}

export async function deleteClass(classId: string): Promise<void> {
  const firestore = requireDb();
  const secSnap = await getDocs(
    query(collection(firestore, 'sections'), where('classId', '==', classId), limit(1)),
  );
  if (!secSnap.empty) {
    throw new Error('Cannot delete a class that has sections. Remove its sections first.');
  }
  await deleteDoc(doc(firestore, 'classes', classId));
}

// ─── Sections ─────────────────────────────────────────────────────────────────

export async function listSections(sessionId: string): Promise<Section[]> {
  if (!sessionId) return [];
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'sections'), where('sessionId', '==', sessionId)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Section, 'id'>) }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export async function saveSection(
  sessionId: string,
  className: string,
  values: SectionFormValues,
  existingId?: string,
): Promise<string> {
  const firestore = requireDb();
  const id = existingId ?? buildSectionId(sessionId, values.classId, values.name);
  const ref = doc(firestore, 'sections', id);

  const existingSnap = await getDoc(ref);
  if (!existingId && existingSnap.exists()) {
    throw new Error(`Section "${className}-${values.name}" already exists in this session`);
  }

  const prevTeacherId = existingSnap.exists()
    ? ((existingSnap.data().classTeacherId as string | null) ?? null)
    : null;

  const trimmedName = values.name.trim();
  const rawTeacherId = values.classTeacherId?.trim() || '';
  const teacherId = rawTeacherId ? normalizeId(rawTeacherId) : null;

  await setDoc(
    ref,
    {
      sessionId,
      classId: values.classId,
      name: trimmedName,
      displayName: `${className}-${trimmedName}`,
      classTeacherId: teacherId,
      capacity: values.capacity,
    },
    { merge: true },
  );

  const toSync = new Set<string>();
  if (teacherId) toSync.add(teacherId);
  if (prevTeacherId) toSync.add(normalizeId(prevTeacherId));

  for (const tid of toSync) {
    try {
      await apiPost('/api/teachers/sync', { teacherId: tid, sessionId });
    } catch {
      // Non-blocking sync
    }
  }

  return id;
}

export async function deleteSection(sectionId: string): Promise<void> {
  const firestore = requireDb();
  const ssSnap = await getDocs(
    query(collection(firestore, 'sectionSubjects'), where('sectionId', '==', sectionId), limit(1)),
  );
  if (!ssSnap.empty) {
    throw new Error(
      'Cannot delete a section that has assigned subjects. Remove its subject assignments first.',
    );
  }
  await deleteDoc(doc(firestore, 'sections', sectionId));
}

// ─── Subjects ─────────────────────────────────────────────────────────────────

export async function listSubjects(): Promise<Subject[]> {
  const firestore = requireDb();
  const snap = await getDocs(collection(firestore, 'subjects'));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveSubject(values: SubjectFormValues, existingId?: string): Promise<string> {
  const firestore = requireDb();
  const id = existingId ?? normalizeId(values.name);
  const ref = doc(firestore, 'subjects', id);

  if (!existingId) {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      throw new Error(`Subject "${values.name}" already exists`);
    }
  }

  await setDoc(
    ref,
    {
      name: values.name.trim(),
      code: values.code.trim().toUpperCase(),
      isElective: values.isElective,
    },
    { merge: true },
  );
  return id;
}

export async function deleteSubject(subjectId: string): Promise<void> {
  const firestore = requireDb();
  const ssSnap = await getDocs(
    query(collection(firestore, 'sectionSubjects'), where('subjectId', '==', subjectId), limit(1)),
  );
  if (!ssSnap.empty) {
    throw new Error('Cannot delete a subject that is assigned to a section. Unassign it first.');
  }
  await deleteDoc(doc(firestore, 'subjects', subjectId));
}

// ─── Section Subjects ─────────────────────────────────────────────────────────

export async function listSectionSubjects(sessionId: string): Promise<SectionSubject[]> {
  if (!sessionId) return [];
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'sectionSubjects'), where('sessionId', '==', sessionId)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<SectionSubject, 'id'>) }))
    .sort((a, b) => a.subjectName.localeCompare(b.subjectName));
}

export async function assignSectionSubject(
  section: Section,
  subject: Subject,
  values: SectionSubjectFormValues,
): Promise<string> {
  const firestore = requireDb();
  const id = buildSectionSubjectId(section.id, subject.id);
  const rawTeacherId = values.teacherId?.trim() || '';
  const teacherId = rawTeacherId ? normalizeId(rawTeacherId) : null;

  await setDoc(
    doc(firestore, 'sectionSubjects', id),
    {
      sessionId: section.sessionId,
      sectionId: section.id,
      classId: section.classId,
      subjectId: subject.id,
      subjectName: subject.name,
      teacherId,
      isElective: subject.isElective,
    },
    { merge: true },
  );

  if (teacherId) {
    try {
      await apiPost('/api/teachers/sync', {
        teacherId,
        sessionId: section.sessionId,
      });
    } catch {
      // Non-blocking sync
    }
  }

  return id;
}

export async function removeSectionSubject(id: string): Promise<void> {
  const firestore = requireDb();
  const ref = doc(firestore, 'sectionSubjects', id);
  const snap = await getDoc(ref);
  const data = snap.exists()
    ? (snap.data() as { teacherId?: string | null; sessionId?: string })
    : null;
  await deleteDoc(ref);
  if (data?.teacherId && data?.sessionId) {
    try {
      await apiPost('/api/teachers/sync', {
        teacherId: normalizeId(data.teacherId),
        sessionId: data.sessionId,
      });
    } catch {
      // Non-blocking sync
    }
  }
}

// ─── Settings: School & Grading ───────────────────────────────────────────────

export async function getSchoolSettings(): Promise<SchoolSettings> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'settings', 'school'));
  if (!snap.exists()) return DEFAULT_SCHOOL_SETTINGS;
  return { ...DEFAULT_SCHOOL_SETTINGS, ...(snap.data() as Partial<SchoolSettings>) };
}

export async function saveSchoolSettings(values: SchoolSettingsFormValues): Promise<void> {
  const firestore = requireDb();
  await setDoc(
    doc(firestore, 'settings', 'school'),
    {
      name: values.name.trim(),
      address: values.address.trim(),
      phone: values.phone.trim(),
      currency: values.currency.trim(),
      dueDay: values.dueDay,
    },
    { merge: true },
  );
}

export async function getGradingSettings(): Promise<GradingSettings> {
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'settings', 'grading'));
  if (!snap.exists()) return { bands: DEFAULT_GRADING_BANDS };
  const data = snap.data() as Partial<GradingSettings>;
  return {
    bands: Array.isArray(data.bands) && data.bands.length > 0 ? data.bands : DEFAULT_GRADING_BANDS,
  };
}

export async function saveGradingSettings(bands: GradingBand[]): Promise<void> {
  const firestore = requireDb();
  const sorted = [...bands].sort((a, b) => b.min - a.min);
  await setDoc(doc(firestore, 'settings', 'grading'), { bands: sorted });
}

// ─── Fee Types ────────────────────────────────────────────────────────────────

export async function listFeeTypes(): Promise<FeeType[]> {
  const firestore = requireDb();
  const snap = await getDocs(collection(firestore, 'feeTypes'));
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<FeeType, 'id'>) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveFeeType(values: FeeTypeFormValues, existingId?: string): Promise<string> {
  const firestore = requireDb();
  const id = existingId ?? normalizeId(values.name);
  const ref = doc(firestore, 'feeTypes', id);

  if (!existingId) {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      throw new Error(`Fee type "${values.name}" already exists`);
    }
  }

  await setDoc(
    ref,
    {
      name: values.name.trim(),
      frequency: values.frequency,
      defaultAmount: values.defaultAmount,
      active: values.active,
    },
    { merge: true },
  );
  return id;
}

export async function deleteFeeType(id: string): Promise<void> {
  const firestore = requireDb();
  await deleteDoc(doc(firestore, 'feeTypes', id));
}
