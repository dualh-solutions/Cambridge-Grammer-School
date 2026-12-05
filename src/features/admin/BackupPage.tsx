import { useState } from 'react';
import { BACKUP_COLLECTIONS } from '@shared/schemas/promotion';
import { apiPost } from '../../lib/apiClient';
import { toast } from '../../lib/toast';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/Modal';

type ExportPageResponse = {
  collection: string;
  count: number;
  nextCursor: string | null;
  items: Array<{ id: string } & Record<string, unknown>>;
};

interface BackupBundle {
  exportedAt: string;
  version: string;
  collections: Record<string, Array<{ id: string } & Record<string, unknown>>>;
  r2Keys: string[];
}

type DryRunRow = {
  collection: string;
  total: number;
  existingCount: number;
  newCount: number;
};

export function BackupPage() {
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState('');
  const [lastExportCount, setLastExportCount] = useState<number | null>(null);

  const [bundle, setBundle] = useState<BackupBundle | null>(null);
  const [dryRunRows, setDryRunRows] = useState<DryRunRow[] | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState('');
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);

  async function handleExportBackup() {
    setExporting(true);
    setExportStatus('Starting backup export...');
    try {
      const collections: BackupBundle['collections'] = {};
      const r2Keys: string[] = [];
      let totalDocs = 0;

      for (let i = 0; i < BACKUP_COLLECTIONS.length; i++) {
        const coll = BACKUP_COLLECTIONS[i];
        const isLast = i === BACKUP_COLLECTIONS.length - 1;
        setExportStatus(`Exporting ${coll} (${i + 1}/${BACKUP_COLLECTIONS.length})...`);

        const items: Array<{ id: string } & Record<string, unknown>> = [];
        let cursor: string | null = null;

        do {
          const qs = new URLSearchParams({ collection: coll, limit: '100' });
          if (cursor) qs.set('cursor', cursor);
          if (isLast) qs.set('recordAudit', '1');

          const res = await apiPost<ExportPageResponse>(`/api/backup/export?${qs.toString()}`, {});
          items.push(...res.items);
          cursor = res.nextCursor;
        } while (cursor);

        collections[coll] = items;
        totalDocs += items.length;

        // Collect R2 file keys manifest
        for (const doc of items) {
          if (typeof doc.photoKey === 'string' && doc.photoKey) r2Keys.push(doc.photoKey);
          if (typeof doc.r2Key === 'string' && doc.r2Key) r2Keys.push(doc.r2Key);
          if (typeof doc.logoKey === 'string' && doc.logoKey) r2Keys.push(doc.logoKey);
        }
      }

      const payload: BackupBundle = {
        exportedAt: new Date().toISOString(),
        version: '1.0',
        collections,
        r2Keys: Array.from(new Set(r2Keys)),
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cambridge-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);

      setLastExportCount(totalDocs);
      toast(
        'success',
        `Backup exported (${totalDocs} documents across ${BACKUP_COLLECTIONS.length} collections)`,
      );
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Backup export failed');
    } finally {
      setExporting(false);
      setExportStatus('');
    }
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupBundle;
      if (!parsed.collections || typeof parsed.collections !== 'object') {
        throw new Error('Invalid backup file format');
      }
      setBundle(parsed);
      setDryRunRows(null);
      toast('info', `Loaded backup exported at ${parsed.exportedAt}`);
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not read backup JSON');
    } finally {
      e.target.value = '';
    }
  }

  async function runDryRun() {
    if (!bundle) return;
    setRestoring(true);
    setRestoreProgress('Running dry-run preview...');
    try {
      const results: DryRunRow[] = [];
      for (const coll of BACKUP_COLLECTIONS) {
        const docs = bundle.collections[coll] ?? [];
        if (docs.length === 0) continue;

        let existingCount = 0;
        let newCount = 0;
        const CHUNK = 200;
        for (let i = 0; i < docs.length; i += CHUNK) {
          const slice = docs.slice(i, i + CHUNK).map(({ id, ...data }) => ({ id, data }));
          const res = await apiPost<DryRunRow>('/api/backup/restore', {
            collection: coll,
            dryRun: true,
            docs: slice,
          });
          existingCount += res.existingCount;
          newCount += res.newCount;
        }
        results.push({ collection: coll, total: docs.length, existingCount, newCount });
      }
      setDryRunRows(results);
      toast('success', 'Dry-run check complete — review counts before restoring');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Dry-run failed');
    } finally {
      setRestoring(false);
      setRestoreProgress('');
    }
  }

  async function runRestore() {
    setConfirmRestoreOpen(false);
    if (!bundle) return;
    setRestoring(true);
    try {
      let restored = 0;
      for (const coll of BACKUP_COLLECTIONS) {
        const docs = bundle.collections[coll] ?? [];
        if (docs.length === 0) continue;
        setRestoreProgress(`Restoring ${coll} (${docs.length} docs)...`);
        const CHUNK = 200;
        for (let i = 0; i < docs.length; i += CHUNK) {
          const slice = docs.slice(i, i + CHUNK).map(({ id, ...data }) => ({ id, data }));
          await apiPost('/api/backup/restore', {
            collection: coll,
            dryRun: false,
            docs: slice,
          });
          restored += slice.length;
        }
      }
      toast('success', `Restore finished (${restored} documents merged)`);
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setRestoring(false);
      setRestoreProgress('');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Backup, Restore & Hardening</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Export full Firestore snapshots with an R2 key manifest, or dry-run and restore from a
          backup file.
        </p>
      </div>

      {/* Export card */}
      <div className="rounded-lg border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-ink">Export Full Backup</h2>
            <p className="mt-1 text-xs text-ink-muted">
              Pages through all {BACKUP_COLLECTIONS.length} collections and includes the R2 object
              key manifest.
            </p>
            {exportStatus && (
              <p className="mt-2 text-xs font-medium text-primary">{exportStatus}</p>
            )}
            {lastExportCount !== null && !exporting && (
              <p className="mt-2 text-xs text-status-success">
                Last export completed: {lastExportCount} total documents.
              </p>
            )}
          </div>
          <Button loading={exporting} onClick={() => void handleExportBackup()}>
            Export Backup JSON
          </Button>
        </div>
      </div>

      {/* Restore card */}
      <div className="space-y-4 rounded-lg border border-border bg-surface p-5">
        <div>
          <h2 className="text-base font-semibold text-ink">Restore from Backup (Guarded)</h2>
          <p className="mt-1 text-xs text-ink-muted">
            Always run a dry-run preview first. Test restores in the <strong>dev</strong> Firebase
            project before touching production.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleFileSelected(e)}
            className="text-sm text-ink"
          />
          {bundle && (
            <>
              <Button
                size="sm"
                variant="secondary"
                disabled={restoring}
                onClick={() => void runDryRun()}
              >
                1. Run Dry-Run Preview
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={!dryRunRows || restoring}
                loading={restoring}
                onClick={() => setConfirmRestoreOpen(true)}
              >
                2. Restore Now
              </Button>
            </>
          )}
        </div>

        {restoreProgress && <p className="text-xs font-medium text-primary">{restoreProgress}</p>}

        {dryRunRows && (
          <div className="overflow-x-auto rounded border border-border">
            <table className="min-w-full divide-y divide-border text-xs">
              <thead className="bg-surface-page text-left uppercase text-ink-muted">
                <tr>
                  <th className="px-3 py-2">Collection</th>
                  <th className="px-3 py-2 text-right">Backup Docs</th>
                  <th className="px-3 py-2 text-right">New</th>
                  <th className="px-3 py-2 text-right">Existing (Merge)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {dryRunRows.map((r) => (
                  <tr key={r.collection}>
                    <td className="px-3 py-1.5 font-mono text-ink">{r.collection}</td>
                    <td className="px-3 py-1.5 text-right font-mono">{r.total}</td>
                    <td className="px-3 py-1.5 text-right font-mono text-status-success">
                      {r.newCount}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono text-ink-muted">
                      {r.existingCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Hardening checklist */}
      <div className="rounded-lg border border-border bg-surface p-5">
        <h2 className="text-base font-semibold text-ink">Production Hardening Checklist</h2>
        <ul className="mt-3 space-y-2 text-sm text-ink">
          <li className="flex items-center gap-2">
            <Badge variant="success">OK</Badge>
            Security headers (`CSP`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`) active
            in `vercel.json`.
          </li>
          <li className="flex items-center gap-2">
            <Badge variant="success">OK</Badge>
            All privileged writes (users, attendance, fees, publishedResults, promotion, restore)
            routed via `/api/*`.
          </li>
          <li className="flex items-center gap-2">
            <Badge variant="info">Check</Badge>
            Deploy updated `firestore.rules` to Firebase Console for both `dev` and `prod` projects.
          </li>
          <li className="flex items-center gap-2">
            <Badge variant="info">Check</Badge>
            Add production & preview Vercel domains to Firebase Auth → Authorized domains and R2
            CORS.
          </li>
        </ul>
      </div>

      <ConfirmDialog
        open={confirmRestoreOpen}
        title="Restore backup into active Firestore?"
        message="Documents in the selected backup file will be merged into Firestore and logged to auditLogs. Ensure you ran a dry-run first."
        confirmLabel="Restore Backup"
        onConfirm={() => void runRestore()}
        onCancel={() => setConfirmRestoreOpen(false)}
      />
    </div>
  );
}
