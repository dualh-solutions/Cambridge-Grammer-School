import type { IncomingMessage, ServerResponse } from 'node:http';
import { ADMIN_ROLES } from '../../shared/types';
import { verifyCaller } from '../_lib/auth';
import { requirePost, sendError } from '../_lib/http';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  sendError(res, 501, 'SERVER', 'Student creation endpoint will be implemented in Phase 3');
}
