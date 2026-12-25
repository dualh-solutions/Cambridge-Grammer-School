import type { IncomingMessage, ServerResponse } from 'node:http';
import { isSafeFirestoreId } from '../../../shared/ids.js';
import { BACKUP_COLLECTIONS } from '../../../shared/schemas/promotion.js';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { requirePost, sendError, sendJson } from '../../_lib/http.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const url = new URL(req.url ?? '/', 'http://localhost');
  const collectionName = url.searchParams.get('collection');
  const rawLimit = Number(url.searchParams.get('limit') || 100);
  const limitParam = Math.max(1, Math.min(Number.isFinite(rawLimit) ? Math.floor(rawLimit) : 100, 200));
  const startAfterId = url.searchParams.get('cursor');
  const recordAudit = url.searchParams.get('recordAudit') === '1';

  if (
    !collectionName ||
    !BACKUP_COLLECTIONS.includes(collectionName as (typeof BACKUP_COLLECTIONS)[number])
  ) {
    sendError(
      res,
      400,
      'VALIDATION',
      `Invalid collection name. Allowed: ${BACKUP_COLLECTIONS.join(', ')}`,
    );
    return;
  }

  const db = getAdminDb();
  let q = db.collection(collectionName).orderBy('__name__').limit(limitParam);

  if (startAfterId) {
    if (!isSafeFirestoreId(startAfterId)) {
      sendError(res, 400, 'VALIDATION', 'Invalid cursor document ID');
      return;
    }
    const cursorDoc = await db.collection(collectionName).doc(startAfterId).get();
    if (cursorDoc.exists) {
      q = q.startAfter(cursorDoc);
    }
  }

  const snapshot = await q.get();
  const items = snapshot.docs.map((d) => ({
    id: d.id,
    ...d.data(),
  }));

  const nextCursor =
    snapshot.docs.length === limitParam ? snapshot.docs[snapshot.docs.length - 1].id : null;

  if (recordAudit && nextCursor === null) {
    await writeAuditLog({
      actorUid: caller.uid,
      actorRole: caller.role,
      action: 'backup.export',
      entityType: 'backup',
      entityId: new Date().toISOString().slice(0, 10),
      summary: `Exported backup (finalized at collection ${collectionName})`,
    });
  }

  sendJson(res, 200, {
    ok: true,
    collection: collectionName,
    count: items.length,
    nextCursor,
    items,
  });
}
