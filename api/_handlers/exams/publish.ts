/**
 * POST /api/exams/publish
 * Computes totals, grades, and section positions for a locked exam,
 * writes `publishedResults/{examId}_{studentId}` in chunks, and sets exam.status = 'published'.
 */
import { FieldValue } from 'firebase-admin/firestore';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { publishExamSchema } from '../../../shared/schemas/exams.js';
import {
  ADMIN_ROLES,
  type Enrollment,
  type Exam,
  type GradingBand,
  type MarksSheet,
  type SectionSubject,
} from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { computeSectionPublishedResults } from '../../_lib/exams.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';

const DEFAULT_BANDS: GradingBand[] = [
  { min: 90, grade: 'A*' },
  { min: 80, grade: 'A' },
  { min: 70, grade: 'B' },
  { min: 60, grade: 'C' },
  { min: 50, grade: 'D' },
  { min: 40, grade: 'E' },
  { min: 0, grade: 'U' },
];

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, publishExamSchema);
  if (!body) return;

  const db = getAdminDb();
  const examRef = db.collection('exams').doc(body.examId);
  const examSnap = await examRef.get();

  if (!examSnap.exists) {
    sendError(res, 404, 'NOT_FOUND', 'Exam not found');
    return;
  }

  const exam: Exam = { id: examSnap.id, ...(examSnap.data() as Omit<Exam, 'id'>) };
  if (exam.status !== 'locked') {
    sendError(
      res,
      400,
      'VALIDATION',
      `Exam must be in "locked" status before publishing (current status: "${exam.status}").`,
    );
    return;
  }

  const [gradingSnap, sectionsSnap, sectionSubjectsSnap, enrollmentsSnap, marksSnap] =
    await Promise.all([
      db.collection('settings').doc('grading').get(),
      db.collection('sections').where('sessionId', '==', exam.sessionId).get(),
      db.collection('sectionSubjects').where('sessionId', '==', exam.sessionId).get(),
      db
        .collection('enrollments')
        .where('sessionId', '==', exam.sessionId)
        .where('status', '==', 'active')
        .get(),
      db.collection('marks').where('examId', '==', exam.id).get(),
    ]);

  const gradingData = gradingSnap.data() as { bands?: GradingBand[] } | undefined;
  const gradingBands =
    Array.isArray(gradingData?.bands) && gradingData.bands.length > 0
      ? gradingData.bands
      : DEFAULT_BANDS;

  const examClassSet = new Set(exam.classIds);
  const targetSectionIds = sectionsSnap.docs
    .filter((d) => examClassSet.has(d.data().classId as string))
    .map((d) => d.id);

  // Group sectionSubjects, enrollments, and marks by sectionId
  const subjectsBySection = new Map<string, SectionSubject[]>();
  for (const d of sectionSubjectsSnap.docs) {
    const ss = { id: d.id, ...(d.data() as Omit<SectionSubject, 'id'>) };
    const list = subjectsBySection.get(ss.sectionId) ?? [];
    list.push(ss);
    subjectsBySection.set(ss.sectionId, list);
  }

  const enrollmentsBySection = new Map<string, Enrollment[]>();
  for (const d of enrollmentsSnap.docs) {
    const enr = { id: d.id, ...(d.data() as Omit<Enrollment, 'id'>) };
    const list = enrollmentsBySection.get(enr.sectionId) ?? [];
    list.push(enr);
    enrollmentsBySection.set(enr.sectionId, list);
  }

  const marksBySectionAndSubject = new Map<string, Map<string, MarksSheet>>();
  for (const d of marksSnap.docs) {
    const m = { id: d.id, ...(d.data() as Omit<MarksSheet, 'id'>) };
    const map = marksBySectionAndSubject.get(m.sectionId) ?? new Map<string, MarksSheet>();
    map.set(m.subjectId, m);
    marksBySectionAndSubject.set(m.sectionId, map);
  }

  const allPublished = targetSectionIds.flatMap((sectionId) => {
    const enrs = enrollmentsBySection.get(sectionId) ?? [];
    if (enrs.length === 0) return [];
    const subjects = (subjectsBySection.get(sectionId) ?? []).sort((a, b) =>
      a.subjectName.localeCompare(b.subjectName),
    );
    const marksMap = marksBySectionAndSubject.get(sectionId) ?? new Map<string, MarksSheet>();

    return computeSectionPublishedResults({
      exam,
      enrollments: enrs,
      sectionSubjects: subjects,
      marksBySubjectId: marksMap,
      gradingBands,
    });
  });

  // Chunk writes (<= 400 per Firestore batch)
  const CHUNK_SIZE = 400;
  for (let i = 0; i < allPublished.length; i += CHUNK_SIZE) {
    const chunk = allPublished.slice(i, i + CHUNK_SIZE);
    const batch = db.batch();
    for (const resDoc of chunk) {
      batch.set(db.collection('publishedResults').doc(resDoc.id), {
        ...resDoc,
        publishedAt: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
  }

  await examRef.update({
    status: 'published',
    publishedAt: FieldValue.serverTimestamp(),
    publishedBy: caller.uid,
  });

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'exams.publish',
    entityType: 'exam',
    entityId: exam.id,
    summary: `Published exam "${exam.name}" results for ${allPublished.length} student(s)`,
    meta: { count: allPublished.length, classIds: exam.classIds },
  });

  sendJson(res, 200, { ok: true, examId: exam.id, publishedCount: allPublished.length });
}
