import type { IncomingMessage, ServerResponse } from 'node:http';
import { withdrawStudentSchema } from '../../../shared/schemas/people.js';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminAuth, getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, withdrawStudentSchema);
  if (!body) return;

  const db = getAdminDb();
  const auth = getAdminAuth();

  const studentRef = db.collection('students').doc(body.studentId);
  const studentDoc = await studentRef.get();
  if (!studentDoc.exists) {
    sendError(res, 404, 'NOT_FOUND', 'Student record not found');
    return;
  }
  const student = studentDoc.data();

  const batch = db.batch();

  // 1. Mark student status withdrawn
  batch.update(studentRef, { status: 'withdrawn' });

  // 2. Mark current enrollment withdrawn if exists
  if (student?.currentSessionId) {
    const enrollmentRef = db
      .collection('enrollments')
      .doc(`${student.currentSessionId}_${body.studentId}`);
    batch.set(enrollmentRef, { status: 'withdrawn' }, { merge: true });
  }

  // 3. Mark user doc inactive
  if (student?.uid) {
    batch.update(db.collection('users').doc(student.uid), { active: false });
  }

  await batch.commit();

  // 4. Disable Firebase Auth account and revoke tokens
  if (student?.uid) {
    try {
      await auth.updateUser(student.uid, { disabled: true });
      await auth.revokeRefreshTokens(student.uid);
    } catch (err) {
      console.error(`Failed to disable Auth for student ${student.admissionNo}:`, err);
    }
  }

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'student.withdraw',
    entityType: 'student',
    entityId: body.studentId,
    summary: `Withdrew student ${student?.fullName} (${student?.admissionNo}). Reason: ${body.reason || 'Not specified'}`,
  });

  sendJson(res, 200, { ok: true, studentId: body.studentId });
}
