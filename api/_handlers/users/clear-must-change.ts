import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAdminAuth, getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { ALL_ROLES, verifyCaller } from '../../_lib/auth.js';
import { requirePost, sendError, sendJson } from '../../_lib/http.js';

const MAX_AUTH_AGE_SECONDS = 300;

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, {
    allowedRoles: ALL_ROLES,
    allowMustChange: true,
  });
  if (!caller) return;

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (typeof caller.authTime !== 'number' || nowSeconds - caller.authTime > MAX_AUTH_AGE_SECONDS) {
    sendError(
      res,
      403,
      'FORBIDDEN',
      'Recent authentication required. Please re-enter your current password.',
    );
    return;
  }

  await getAdminAuth().setCustomUserClaims(caller.uid, {
    role: caller.role,
    entityId: caller.entityId,
    mustChange: false,
  });

  await getAdminDb().collection('users').doc(caller.uid).set(
    {
      mustChange: false,
    },
    { merge: true },
  );

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'user.clear_must_change',
    entityType: 'user',
    entityId: caller.uid,
    summary: 'Completed forced initial password change',
  });

  sendJson(res, 200, { ok: true });
}
