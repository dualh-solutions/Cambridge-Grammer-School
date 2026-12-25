import type { IncomingMessage, ServerResponse } from 'node:http';
import { setActiveBodySchema } from '../../../shared/schemas/auth.js';
import { ADMIN_ROLES, type UserRole } from '../../../shared/types.js';
import { getAdminAuth, getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';
import { checkRateLimit } from '../../_lib/rateLimit.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  if (!checkRateLimit(res, `set-active:${caller.uid}`, 20, 10 * 60 * 1000)) {
    return;
  }

  const body = await parseBody(req, res, setActiveBodySchema);
  if (!body) return;

  if (body.uid === caller.uid && !body.active) {
    sendError(res, 400, 'VALIDATION', 'You cannot deactivate your own active account');
    return;
  }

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

  const targetRole = target.customClaims?.role as UserRole | undefined;
  if (targetRole === 'superadmin' && caller.role !== 'superadmin') {
    sendError(res, 403, 'FORBIDDEN', 'Only Super Admin can modify a Super Admin account');
    return;
  }

  await auth.updateUser(body.uid, { disabled: !body.active });
  if (!body.active) {
    await auth.revokeRefreshTokens(body.uid);
  }

  await getAdminDb().collection('users').doc(body.uid).set(
    {
      active: body.active,
    },
    { merge: true },
  );

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: body.active ? 'user.activate' : 'user.deactivate',
    entityType: 'user',
    entityId: body.uid,
    summary: `${body.active ? 'Activated' : 'Deactivated'} account ${target.email ?? body.uid}`,
  });

  sendJson(res, 200, {
    ok: true,
    uid: body.uid,
    active: body.active,
  });
}
