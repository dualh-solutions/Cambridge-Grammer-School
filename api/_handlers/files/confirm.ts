import { DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { FieldValue } from 'firebase-admin/firestore';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { MAX_DOC_SIZE, MAX_PHOTO_SIZE } from '../../../shared/schemas/people.js';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import {
  detectFileSignature,
  isAllowedSignatureForTarget,
  sanitizeFileName,
} from '../../_lib/fileValidation.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';
import { normalizeId } from '../../_lib/ids.js';
import { getR2Bucket, getR2Client } from '../../_lib/r2.js';

const confirmUploadSchema = z.object({
  target: z.enum(['student-photo', 'student-document', 'school-logo']),
  r2Key: z.string().trim().min(1),
  studentId: z.string().trim().optional(),
  documentType: z.enum(['birth-certificate', 'previous-result', 'other']).optional(),
  fileName: z.string().trim().optional(),
  contentType: z.string().trim().optional(),
  size: z.number().int().optional(),
});

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, confirmUploadSchema);
  if (!body) return;

  const db = getAdminDb();

  if (body.r2Key.includes('..') || body.r2Key.includes('\\') || body.r2Key.startsWith('/')) {
    sendError(res, 400, 'VALIDATION', 'Invalid r2Key');
    return;
  }

  // Validate key format before touching R2
  if (body.target === 'student-photo') {
    if (!body.studentId) {
      sendError(res, 400, 'VALIDATION', 'studentId is required');
      return;
    }
    const cleanStudentId = normalizeId(body.studentId);
    if (body.r2Key !== `students/${cleanStudentId}/photo.jpg`) {
      sendError(res, 400, 'VALIDATION', 'r2Key does not match student photo path');
      return;
    }
  } else if (body.target === 'school-logo') {
    if (body.r2Key !== 'school/logo.png') {
      sendError(res, 400, 'VALIDATION', 'r2Key does not match school logo path');
      return;
    }
  } else if (body.target === 'student-document') {
    if (!body.studentId || !body.documentType) {
      sendError(res, 400, 'VALIDATION', 'studentId and documentType are required');
      return;
    }
    const cleanStudentId = normalizeId(body.studentId);
    if (!body.r2Key.startsWith(`students/${cleanStudentId}/docs/`)) {
      sendError(res, 400, 'VALIDATION', 'r2Key does not match student document path');
      return;
    }
  }

  // Verify the uploaded object in R2: size limit + magic-byte file signature.
  const s3 = getR2Client();
  const bucket = getR2Bucket();
  let actualSize = 0;
  let detectedMime: ReturnType<typeof detectFileSignature> = null;

  try {
    const obj = await s3.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: body.r2Key,
        Range: 'bytes=0-15',
      }),
    );

    const contentRange = obj.ContentRange;
    if (contentRange) {
      const match = /\/(\d+)$/.exec(contentRange);
      if (match) actualSize = Number(match[1]);
    } else if (typeof obj.ContentLength === 'number') {
      actualSize = obj.ContentLength;
    }

    const bytes = obj.Body ? await obj.Body.transformToByteArray() : new Uint8Array(0);
    detectedMime = detectFileSignature(bytes);
  } catch {
    sendError(res, 404, 'NOT_FOUND', 'Uploaded file not found in storage');
    return;
  }

  const maxSize = body.target === 'student-document' ? MAX_DOC_SIZE : MAX_PHOTO_SIZE;
  if (actualSize <= 0 || actualSize > maxSize || !isAllowedSignatureForTarget(body.target, detectedMime)) {
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: body.r2Key })).catch(() => undefined);
    sendError(
      res,
      400,
      'VALIDATION',
      'Uploaded file failed server-side type or size verification and was removed',
    );
    return;
  }

  if (body.target === 'student-photo') {
    const cleanStudentId = normalizeId(body.studentId!);
    const studentRef = db.collection('students').doc(cleanStudentId);
    const studentSnap = await studentRef.get();
    if (!studentSnap.exists) {
      sendError(res, 404, 'NOT_FOUND', 'Student not found');
      return;
    }
    await studentRef.update({
      photoKey: body.r2Key,
    });
  } else if (body.target === 'school-logo') {
    await db.collection('settings').doc('school').set(
      {
        logoKey: body.r2Key,
      },
      { merge: true },
    );
  } else if (body.target === 'student-document') {
    const cleanStudentId = normalizeId(body.studentId!);
    const studentSnap = await db.collection('students').doc(cleanStudentId).get();
    if (!studentSnap.exists) {
      sendError(res, 404, 'NOT_FOUND', 'Student not found');
      return;
    }
    const docRef = db.collection('studentDocuments').doc();
    await docRef.set({
      studentId: cleanStudentId,
      type: body.documentType!,
      name: sanitizeFileName(body.fileName || 'Document'),
      r2Key: body.r2Key,
      contentType: detectedMime,
      size: actualSize,
      uploadedBy: caller.uid,
      uploadedAt: FieldValue.serverTimestamp(),
    });
  }

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'file.confirm_upload',
    entityType: 'file',
    entityId: body.r2Key,
    summary: `Confirmed upload for ${body.r2Key}`,
  });

  sendJson(res, 200, { ok: true, r2Key: body.r2Key });
}
