import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileDownloadUrlSchema } from '../../../shared/schemas/people.js';
import { ALL_ROLES, verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';
import { getR2Bucket, getR2Client } from '../../_lib/r2.js';

function isSafeR2Key(key: string): boolean {
  if (!key || key.startsWith('/') || key.includes('\\') || key.includes('..')) {
    return false;
  }
  return key === 'school/logo.png' || /^students\/[^/]+\/(photo\.jpg|docs\/[^/]+)$/.test(key);
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ALL_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, fileDownloadUrlSchema);
  if (!body) return;

  if (!isSafeR2Key(body.r2Key)) {
    sendError(res, 403, 'FORBIDDEN', 'Invalid or unauthorized file key');
    return;
  }

  // Deny-by-default authorization:
  // - Admin/Superadmin: all valid school/student keys
  // - Teacher: school logo only (studentDocuments are admin/student-only per Firestore rules)
  // - Student: school logo and their own students/{entityId}/... files only
  const isAdmin = caller.role === 'admin' || caller.role === 'superadmin';

  if (!isAdmin) {
    if (caller.role === 'student') {
      if (!caller.entityId) {
        sendError(res, 403, 'FORBIDDEN', 'Student profile not linked');
        return;
      }
      const allowedPrefix = `students/${caller.entityId}/`;
      if (!body.r2Key.startsWith(allowedPrefix) && body.r2Key !== 'school/logo.png') {
        sendError(res, 403, 'FORBIDDEN', 'You can only access your own files');
        return;
      }
    } else if (caller.role === 'teacher') {
      if (body.r2Key !== 'school/logo.png') {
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
