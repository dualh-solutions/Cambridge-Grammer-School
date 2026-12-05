import type { IncomingMessage, ServerResponse } from 'node:http';
import { updateTeacherSchema } from '../../../shared/schemas/people.js';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, updateTeacherSchema);
  if (!body) return;

  const db = getAdminDb();
  const teacherRef = db.collection('teachers').doc(body.teacherId);
  const snap = await teacherRef.get();
  if (!snap.exists) {
    sendError(res, 404, 'NOT_FOUND', 'Teacher record not found');
    return;
  }

  const existing = snap.data();
  const batch = db.batch();

  batch.update(teacherRef, {
    fullName: body.fullName.trim(),
    phone: body.phone.trim(),
    qualification: body.qualification?.trim() || '',
    joiningDate: body.joiningDate || existing?.joiningDate,
    ...(body.status ? { status: body.status } : {}),
  });

  if (existing?.uid) {
    batch.update(db.collection('users').doc(existing.uid), {
      displayName: body.fullName.trim(),
    });
  }

  await batch.commit();

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'teacher.update',
    entityType: 'teacher',
    entityId: body.teacherId,
    summary: `Updated profile for teacher ${body.fullName} (${existing?.employeeId})`,
  });

  sendJson(res, 200, { ok: true, teacherId: body.teacherId });
}
