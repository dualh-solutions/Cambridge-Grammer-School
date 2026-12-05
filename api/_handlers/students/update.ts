import type { IncomingMessage, ServerResponse } from 'node:http';
import { updateStudentSchema } from '../../../shared/schemas/people.js';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';
import { normalizeId } from '../../_lib/ids.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, updateStudentSchema);
  if (!body) return;

  const db = getAdminDb();
  const studentRef = db.collection('students').doc(body.studentId);
  const snap = await studentRef.get();
  if (!snap.exists) {
    sendError(res, 404, 'NOT_FOUND', 'Student record not found');
    return;
  }

  const existing = snap.data();
  const familyId = body.familyId?.trim() ? normalizeId(body.familyId) : existing?.familyId;

  const batch = db.batch();

  // 1. Update students doc
  batch.update(studentRef, {
    fullName: body.fullName.trim(),
    gender: body.gender,
    dob: body.dob || '',
    guardianName: body.guardianName.trim(),
    guardianPhone: body.guardianPhone.trim(),
    address: body.address?.trim() || '',
    familyId,
    admissionDate: body.admissionDate || existing?.admissionDate,
    ...(body.status ? { status: body.status } : {}),
  });

  // 2. Sync displayName in users doc
  if (existing?.uid) {
    batch.update(db.collection('users').doc(existing.uid), {
      displayName: body.fullName.trim(),
    });
  }

  // 3. Sync studentName in current session enrollment if exists
  if (existing?.currentSessionId) {
    const enrollmentRef = db
      .collection('enrollments')
      .doc(`${existing.currentSessionId}_${body.studentId}`);
    batch.set(enrollmentRef, { studentName: body.fullName.trim() }, { merge: true });
  }

  await batch.commit();

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'student.update',
    entityType: 'student',
    entityId: body.studentId,
    summary: `Updated profile for student ${body.fullName} (${existing?.admissionNo})`,
  });

  sendJson(res, 200, { ok: true, studentId: body.studentId });
}
