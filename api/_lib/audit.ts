import { FieldValue } from 'firebase-admin/firestore';
import type { UserRole } from '../../shared/types.js';
import { getAdminDb } from './admin.js';

export interface AuditEntryInput {
  actorUid: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  meta?: Record<string, unknown>;
}

/**
 * Writes an audit entry to `auditLogs`. Never pass passwords or tokens in `meta` or `summary`.
 */
export async function writeAuditLog(entry: AuditEntryInput): Promise<void> {
  await getAdminDb()
    .collection('auditLogs')
    .add({
      at: FieldValue.serverTimestamp(),
      actorUid: entry.actorUid,
      actorRole: entry.actorRole,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      summary: entry.summary,
      meta: entry.meta ?? {},
    });
}
