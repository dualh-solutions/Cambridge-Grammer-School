/**
 * POST /api/backup/restore
 * Guarded chunked restore endpoint (<= 200 docs/request).
 * Supports `dryRun: true` (counts existing vs new doc IDs without writing).
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { restoreBackupSchema } from '../../../shared/schemas/promotion.js';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, restoreBackupSchema);
  if (!body) return;

  if (body.collection === 'settings' && body.docs.some((d) => d.id === 'counters')) {
    sendError(res, 403, 'FORBIDDEN', 'System counters cannot be overwritten via restore');
    return;
  }

  const db = getAdminDb();
  const collRef = db.collection(body.collection);

  if (body.dryRun) {
    let existingCount = 0;
    if (body.docs.length > 0) {
      const refs = body.docs.map((d) => collRef.doc(d.id));
      const snaps = await db.getAll(...refs);
      existingCount = snaps.filter((s) => s.exists).length;
    }
    sendJson(res, 200, {
      ok: true,
      dryRun: true,
      collection: body.collection,
      total: body.docs.length,
      existingCount,
      newCount: body.docs.length - existingCount,
    });
    return;
  }

  if (body.docs.length > 0) {
    const batch = db.batch();
    for (const item of body.docs) {
      batch.set(collRef.doc(item.id), item.data, { merge: true });
    }
    await batch.commit();
  }

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'backup.restore',
    entityType: 'backup',
    entityId: body.collection,
    summary: `Restored ${body.docs.length} document(s) into "${body.collection}"`,
    meta: { collection: body.collection, count: body.docs.length },
  });

  sendJson(res, 200, {
    ok: true,
    dryRun: false,
    collection: body.collection,
    restoredCount: body.docs.length,
  });
}
