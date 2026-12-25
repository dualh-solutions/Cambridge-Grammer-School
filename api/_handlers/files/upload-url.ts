import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  ALLOWED_DOC_TYPES,
  ALLOWED_PHOTO_TYPES,
  MAX_DOC_SIZE,
  MAX_PHOTO_SIZE,
  fileUploadUrlSchema,
} from '../../../shared/schemas/people.js';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { sanitizeFileName } from '../../_lib/fileValidation.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';
import { normalizeId } from '../../_lib/ids.js';
import { getR2Bucket, getR2Client } from '../../_lib/r2.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, fileUploadUrlSchema);
  if (!body) return;

  const db = getAdminDb();
  let r2Key: string;

  if (body.target === 'student-photo') {
    if (!body.studentId) {
      sendError(res, 400, 'VALIDATION', 'studentId is required for student photos');
      return;
    }
    if (!ALLOWED_PHOTO_TYPES.includes(body.contentType as (typeof ALLOWED_PHOTO_TYPES)[number])) {
      sendError(res, 400, 'VALIDATION', 'Invalid photo type. Allowed: JPEG, PNG, WebP');
      return;
    }
    if (body.size > MAX_PHOTO_SIZE) {
      sendError(res, 400, 'VALIDATION', 'Photo size must be ≤ 500 KB');
      return;
    }
    const cleanStudentId = normalizeId(body.studentId);
    const studentSnap = await db.collection('students').doc(cleanStudentId).get();
    if (!studentSnap.exists) {
      sendError(res, 404, 'NOT_FOUND', 'Student not found');
      return;
    }
    r2Key = `students/${cleanStudentId}/photo.jpg`;
  } else if (body.target === 'student-document') {
    if (!body.studentId) {
      sendError(res, 400, 'VALIDATION', 'studentId is required for student documents');
      return;
    }
    if (!ALLOWED_DOC_TYPES.includes(body.contentType as (typeof ALLOWED_DOC_TYPES)[number])) {
      sendError(res, 400, 'VALIDATION', 'Invalid document type. Allowed: JPEG, PNG, WebP, PDF');
      return;
    }
    if (body.size > MAX_DOC_SIZE) {
      sendError(res, 400, 'VALIDATION', 'Document size must be ≤ 5 MB');
      return;
    }
    const cleanStudentId = normalizeId(body.studentId);
    const studentSnap = await db.collection('students').doc(cleanStudentId).get();
    if (!studentSnap.exists) {
      sendError(res, 404, 'NOT_FOUND', 'Student not found');
      return;
    }
    const safeName = sanitizeFileName(body.fileName);
    r2Key = `students/${cleanStudentId}/docs/${crypto.randomUUID()}-${safeName}`;
  } else if (body.target === 'school-logo') {
    if (!ALLOWED_PHOTO_TYPES.includes(body.contentType as (typeof ALLOWED_PHOTO_TYPES)[number])) {
      sendError(res, 400, 'VALIDATION', 'Invalid logo type. Allowed: JPEG, PNG, WebP');
      return;
    }
    if (body.size > MAX_PHOTO_SIZE) {
      sendError(res, 400, 'VALIDATION', 'Logo size must be ≤ 500 KB');
      return;
    }
    r2Key = `school/logo.png`;
  } else {
    sendError(res, 400, 'VALIDATION', 'Invalid upload target');
    return;
  }

  const s3 = getR2Client();
  const bucket = getR2Bucket();

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: r2Key,
    ContentType: body.contentType,
    ContentLength: body.size,
  });

  // Signed URL valid for 5 minutes (300 seconds)
  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'file.presigned_upload',
    entityType: 'file',
    entityId: r2Key,
    summary: `Requested signed upload URL for ${r2Key}`,
  });

  sendJson(res, 200, {
    ok: true,
    uploadUrl,
    r2Key,
  });
}
