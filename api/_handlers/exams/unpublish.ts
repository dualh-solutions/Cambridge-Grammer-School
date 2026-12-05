/**
 * POST /api/exams/unpublish
 * Returns a published exam to `locked` and removes its `publishedResults` docs
 * so students immediately cease seeing results until re-published.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { publishExamSchema } from '../../../shared/schemas/exams.js';
import { ADMIN_ROLES, type Exam } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, publishExamSchema);
  if (!body) return;

  const db = getAdminDb();
  const examRef = db.collection('exams').doc(body.examId);
  const examSnap = await examRef.get();

  if (!examSnap.exists) {
    sendError(res, 404, 'NOT_FOUND', 'Exam not found');
    return;
  }

  const exam = examSnap.data() as Omit<Exam, 'id'>;
  if (exam.status !== 'published') {
    sendError(res, 409, 'CONFLICT', 'Only published exams can be unpublished');
    return;
  }

  // Flip status back to locked immediately, then delete publishedResults in chunks
  await examRef.update({ status: 'locked' });

  const publishedSnap = await db
    .collection('publishedResults')
    .where('examId', '==', body.examId)
    .get();

  const CHUNK_SIZE = 400;
  for (let i = 0; i < publishedSnap.docs.length; i += CHUNK_SIZE) {
    const batch = db.batch();
    for (const d of publishedSnap.docs.slice(i, i + CHUNK_SIZE)) {
      batch.delete(d.ref);
    }
    await batch.commit();
  }

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'exams.unpublish',
    entityType: 'exam',
    entityId: body.examId,
    summary: `Unpublished exam "${exam.name}" (removed ${publishedSnap.size} student result(s))`,
    meta: { removedCount: publishedSnap.size },
  });

  sendJson(res, 200, { ok: true, examId: body.examId, removedCount: publishedSnap.size });
}
