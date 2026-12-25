import type { IncomingMessage, ServerResponse } from 'node:http';
import { resetPasswordBodySchema } from '../../../shared/schemas/auth.js';
import { ADMIN_ROLES, type UserRole } from '../../../shared/types.js';
import { getAdminAuth, getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { VALID_ROLES, verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';
import { generateTempPassword } from '../../_lib/passwords.js';
import { checkRateLimit } from '../../_lib/rateLimit.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  if (!checkRateLimit(res, `reset-password:${caller.uid}`, 10, 10 * 60 * 1000)) {
    return;
  }

  const body = await parseBody(req, res, resetPasswordBodySchema);
  if (!body) return;

  const auth = getAdminAuth();
  let target;
  try {
    target = await auth.getUser(body.uid);
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === 'auth/user-not-found') {
      sendError(res, 404, 'NOT_FOUND', 'User account not found');
      return;
    }
    throw err;
  }

  const rawTargetRole = target.customClaims?.role as unknown;
  if (typeof rawTargetRole !== 'string' || !VALID_ROLES.has(rawTargetRole as UserRole)) {
    sendError(res, 403, 'FORBIDDEN', 'Target account has no valid role assigned');
    return;
  }
  const targetRole = rawTargetRole as UserRole;

  if (targetRole === 'superadmin' && caller.role !== 'superadmin') {
    sendError(res, 403, 'FORBIDDEN', 'Only Super Admin can reset a Super Admin password');
    return;
  }

  const temporaryPassword = generateTempPassword();
  const targetEntityId =
    typeof target.customClaims?.entityId === 'string' ? target.customClaims.entityId : null;

  await auth.updateUser(body.uid, { password: temporaryPassword });
  await auth.setCustomUserClaims(body.uid, {
    role: targetRole,
    entityId: targetEntityId,
    mustChange: true,
  });
  await auth.revokeRefreshTokens(body.uid);

  await getAdminDb().collection('users').doc(body.uid).set(
    {
      mustChange: true,
    },
    { merge: true },
  );

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'user.reset_password',
    entityType: 'user',
    entityId: body.uid,
    summary: `Reset password for ${target.email ?? body.uid}`,
  });

  sendJson(res, 200, {
    ok: true,
    uid: body.uid,
    temporaryPassword,
  });
}
