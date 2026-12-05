import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendJson } from '../../_lib/http.js';
import { syncTeacherAssignments } from '../../_lib/teachers.js';

const syncTeacherSchema = z.object({
  teacherId: z.string().trim().min(1),
  sessionId: z.string().trim().optional(),
});

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, syncTeacherSchema);
  if (!body) return;

  const result = await syncTeacherAssignments(body.teacherId, body.sessionId);
  sendJson(res, 200, { ok: true, teacherId: body.teacherId, ...result });
}
