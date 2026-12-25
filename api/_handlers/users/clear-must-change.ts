import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAdminAuth, getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { ALL_ROLES, verifyCaller } from '../../_lib/auth.js';
import { requirePost, sendError, sendJson } from '../../_lib/http.js';
import { checkRateLimit } from '../../_lib/rateLimit.js';

const MAX_AUTH_AGE_SECONDS = 300;
const MAX_CLOCK_SKEW_SECONDS = 60;

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, {
    allowedRoles: ALL_ROLES,
    allowMustChange: true,
  });
  if (!caller) return;

  if (!checkRateLimit(res, `clear-must-change:${caller.uid}`, 5, 10 * 60 * 1000)) {
    return;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (
    typeof caller.authTime !== 'number' ||
    nowSeconds - caller.authTime > MAX_AUTH_AGE_SECONDS ||
    nowSeconds - caller.authTime < -MAX_CLOCK_SKEW_SECONDS
  ) {
    sendError(
      res,
      403,
      'FORBIDDEN',
      'Recent authentication required. Please re-enter your current password.',
    );
    return;
  }

  // Voluntary password change when mustChange is already false: no-op without mutating claims.
  if (!caller.mustChange) {
    sendJson(res, 200, { ok: true, alreadyCleared: true });
    return;
  }

  const db = getAdminDb();
  const userRef = db.collection('users').doc(caller.uid);
  const userSnap = await userRef.get();
  const userData = userSnap.data();

  if (userData?.mustChange === false || userData?.lastClearedAuthTime === caller.authTime) {
    sendError(res, 409, 'CONFLICT', 'Password change token has already been used');
    return;
  }

  await getAdminAuth().setCustomUserClaims(caller.uid, {
    role: caller.role,
    entityId: caller.entityId,
    mustChange: false,
  });

  await userRef.set(
    {
      mustChange: false,
      lastClearedAuthTime: caller.authTime,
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
