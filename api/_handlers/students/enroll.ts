import { FieldValue } from 'firebase-admin/firestore';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { enrollStudentSchema } from '../../../shared/schemas/people.js';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, enrollStudentSchema);
  if (!body) return;

  const db = getAdminDb();
  const studentRef = db.collection('students').doc(body.studentId);
  const studentDoc = await studentRef.get();
  if (!studentDoc.exists) {
    sendError(res, 404, 'NOT_FOUND', 'Student record not found');
    return;
  }
  const student = studentDoc.data();

  // Get section details
  const sectionDoc = await db.collection('sections').doc(body.sectionId).get();
  if (!sectionDoc.exists) {
    sendError(res, 404, 'NOT_FOUND', 'Target section not found');
    return;
  }
  const section = sectionDoc.data();

  const enrollmentId = `${body.sessionId}_${body.studentId}`;
  const enrollmentRef = db.collection('enrollments').doc(enrollmentId);

  const batch = db.batch();

  // 1. Create / update enrollment doc
  batch.set(
    enrollmentRef,
    {
      sessionId: body.sessionId,
      studentId: body.studentId,
      admissionNo: student?.admissionNo,
      studentName: student?.fullName,
      classId: body.classId,
      sectionId: body.sectionId,
      sectionName: section?.displayName || body.sectionId,
      rollNo: body.rollNo ?? null,
      electiveSubjectIds: body.electiveSubjectIds || [],
      status: 'active',
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  // 2. Update current* pointers on students doc
  batch.update(studentRef, {
    currentSessionId: body.sessionId,
    currentClassId: body.classId,
    currentSectionId: body.sectionId,
  });

  // 3. Ensure feeProfile exists
  const feeProfileRef = db.collection('feeProfiles').doc(enrollmentId);
  batch.set(
    feeProfileRef,
    {
      sessionId: body.sessionId,
      studentId: body.studentId,
      familyId: student?.familyId || `fam-${body.studentId}`,
      discounts: [],
    },
    { merge: true },
  );

  await batch.commit();

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'student.enroll',
    entityType: 'enrollment',
    entityId: enrollmentId,
    summary: `Enrolled student ${student?.fullName} into ${section?.displayName} for session ${body.sessionId}`,
  });

  sendJson(res, 200, { ok: true, enrollmentId });
}
