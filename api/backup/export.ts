import type { IncomingMessage, ServerResponse } from 'node:http';
import { ADMIN_ROLES } from '../../shared/types';
import { getAdminDb } from '../_lib/admin';
import { verifyCaller } from '../_lib/auth';
import { requirePost, sendError, sendJson } from '../_lib/http';

const ALLOWED_COLLECTIONS = [
  'settings',
  'sessions',
  'classes',
  'sections',
  'subjects',
  'sectionSubjects',
  'students',
  'teachers',
  'enrollments',
  'feeTypes',
  'feeStructures',
  'feeProfiles',
  'invoices',
  'payments',
  'exams',
  'marks',
  'publishedResults',
  'studentDocuments',
  'announcements',
  'auditLogs',
] as const;

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const url = new URL(req.url ?? '/', 'http://localhost');
  const collectionName = url.searchParams.get('collection');
  const limitParam = Math.min(Number(url.searchParams.get('limit') || 100), 200);
  const startAfterId = url.searchParams.get('cursor');

  if (
    !collectionName ||
    !ALLOWED_COLLECTIONS.includes(collectionName as (typeof ALLOWED_COLLECTIONS)[number])
  ) {
    sendError(
      res,
      400,
      'VALIDATION',
      `Invalid collection name. Allowed: ${ALLOWED_COLLECTIONS.join(', ')}`,
    );
    return;
  }

  const db = getAdminDb();
  let q = db.collection(collectionName).orderBy('__name__').limit(limitParam);

  if (startAfterId) {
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

  sendJson(res, 200, {
    ok: true,
    collection: collectionName,
    count: items.length,
    nextCursor,
    items,
  });
}
