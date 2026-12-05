import { getAdminDb } from './admin.js';

/**
 * Recomputes and updates a teacher's `sectionIds` and `classTeacherOf` fields
 * based on current session sections and sectionSubject assignments.
 * These are used by Firestore Security Rules to enforce least privilege.
 */
export async function syncTeacherAssignments(
  teacherId: string,
  sessionId?: string,
): Promise<{ sectionIds: string[]; classTeacherOf: string | null }> {
  const db = getAdminDb();

  // If no session passed, find the current session
  let targetSessionId = sessionId;
  if (!targetSessionId) {
    const schoolDoc = await db.collection('settings').doc('school').get();
    targetSessionId = schoolDoc.data()?.currentSessionId;
  }

  if (!targetSessionId) {
    return { sectionIds: [], classTeacherOf: null };
  }

  // 1. Sections where teacher is class teacher
  const classTeacherSnap = await db
    .collection('sections')
    .where('sessionId', '==', targetSessionId)
    .where('classTeacherId', '==', teacherId)
    .get();

  const classTeacherSections = classTeacherSnap.docs.map((d) => d.id);
  const classTeacherOf = classTeacherSections[0] ?? null;

  // 2. Sections where teacher teaches a subject
  const subjectSnap = await db
    .collection('sectionSubjects')
    .where('sessionId', '==', targetSessionId)
    .where('teacherId', '==', teacherId)
    .get();

  const subjectSections = subjectSnap.docs.map((d) => d.data().sectionId as string);

  // Combine unique section IDs
  const sectionIdsSet = new Set<string>([...classTeacherSections, ...subjectSections]);
  const sectionIds = Array.from(sectionIdsSet);

  await db.collection('teachers').doc(teacherId).set(
    {
      sectionIds,
      classTeacherOf,
    },
    { merge: true },
  );

  return { sectionIds, classTeacherOf };
}
