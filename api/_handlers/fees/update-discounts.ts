/**
 * POST /api/fees/update-discounts
 * Updates a student's fee discounts (`feeProfiles/{sessionId}_{studentId}`) with audit trail.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { updateDiscountsSchema } from '../../../shared/schemas/fees.js';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, updateDiscountsSchema);
  if (!body) return;

  const db = getAdminDb();
  const studentSnap = await db.collection('students').doc(body.studentId).get();
  if (!studentSnap.exists) {
    sendError(res, 404, 'NOT_FOUND', 'Student not found');
    return;
  }
  const student = studentSnap.data()!;

  const profileId = `${body.sessionId}_${body.studentId}`;
  await db
    .collection('feeProfiles')
    .doc(profileId)
    .set(
      {
        sessionId: body.sessionId,
        studentId: body.studentId,
        familyId: student.familyId || `fam-${body.studentId}`,
        discounts: body.discounts,
      },
      { merge: true },
    );

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'fees.update_discounts',
    entityType: 'feeProfile',
    entityId: profileId,
    summary: `Updated discounts (${body.discounts.length}) for ${student.fullName} (${student.admissionNo})`,
    meta: { discounts: body.discounts },
  });

  sendJson(res, 200, { ok: true, profileId, count: body.discounts.length });
}
