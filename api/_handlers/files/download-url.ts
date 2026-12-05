import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileDownloadUrlSchema } from '../../../shared/schemas/people.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';
import { getR2Bucket, getR2Client } from '../../_lib/r2.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res);
  if (!caller) return;

  const body = await parseBody(req, res, fileDownloadUrlSchema);
  if (!body) return;

  // Authorization check: Admin reads everything; Student reads only their own files
  const isAdmin = caller.role === 'admin' || caller.role === 'superadmin';
  const isTeacher = caller.role === 'teacher';

  if (!isAdmin) {
    if (caller.role === 'student') {
      const allowedPrefix = `students/${caller.entityId}/`;
      if (!body.r2Key.startsWith(allowedPrefix) && body.r2Key !== 'school/logo.png') {
        sendError(res, 403, 'FORBIDDEN', 'You can only access your own files');
        return;
      }
    } else if (isTeacher) {
      if (!body.r2Key.startsWith('students/') && body.r2Key !== 'school/logo.png') {
        sendError(res, 403, 'FORBIDDEN', 'Access denied');
        return;
      }
    } else {
      sendError(res, 403, 'FORBIDDEN', 'Access denied');
      return;
    }
  }

  const s3 = getR2Client();
  const bucket = getR2Bucket();

  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: body.r2Key,
  });

  // Signed download URL valid for 5 minutes (300 seconds)
  const downloadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });

  sendJson(res, 200, {
    ok: true,
    downloadUrl,
  });
}
