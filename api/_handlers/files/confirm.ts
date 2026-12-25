import { FieldValue } from 'firebase-admin/firestore';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';
import { normalizeId } from '../../_lib/ids.js';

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
    await db.collection('students').doc(body.studentId).update({
      photoKey: body.r2Key,
    });
  } else if (body.target === 'school-logo') {
    if (body.r2Key !== 'school/logo.png') {
      sendError(res, 400, 'VALIDATION', 'r2Key does not match school logo path');
      return;
    }
    await db.collection('settings').doc('school').set(
      {
        logoKey: body.r2Key,
      },
      { merge: true },
    );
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
    const docRef = db.collection('studentDocuments').doc();
    await docRef.set({
      studentId: body.studentId,
      type: body.documentType,
      name: body.fileName || 'Document',
      r2Key: body.r2Key,
      contentType: body.contentType || 'application/octet-stream',
      size: body.size || 0,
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
