import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileDeleteSchema } from '../../../shared/schemas/people.js';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';
import { getR2Bucket, getR2Client } from '../../_lib/r2.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, fileDeleteSchema);
  if (!body) return;

  if (
    body.r2Key.includes('..') ||
    body.r2Key.includes('\\') ||
    body.r2Key.startsWith('/') ||
    (!body.r2Key.startsWith('students/') && body.r2Key !== 'school/logo.png')
  ) {
    sendError(res, 400, 'VALIDATION', 'Invalid r2Key');
    return;
  }

  const s3 = getR2Client();
  const bucket = getR2Bucket();

  // Delete object from Cloudflare R2
  await s3.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: body.r2Key,
    }),
  );

  const db = getAdminDb();

  // If documentId passed, delete studentDocuments doc
  if (body.documentId) {
    await db.collection('studentDocuments').doc(body.documentId).delete();
  }

  // If studentId and photo was deleted, clear photoKey on student doc
  if (body.studentId && body.r2Key.endsWith('/photo.jpg')) {
    await db.collection('students').doc(body.studentId).update({ photoKey: null });
  }

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'file.delete',
    entityType: 'file',
    entityId: body.r2Key,
    summary: `Deleted R2 file ${body.r2Key}`,
  });

  sendJson(res, 200, { ok: true });
}
