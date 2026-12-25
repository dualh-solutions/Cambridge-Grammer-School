import { useState } from 'react';
import { BACKUP_COLLECTIONS } from '@shared/schemas/promotion';
import { CheckCircle2, Database, Download, RotateCcw, ShieldCheck } from 'lucide-react';
import { apiPost } from '../../lib/apiClient';
import { toast } from '../../lib/toast';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader, PageHeader } from '../../components/ui/Card';
import { TableWrapper, TBody, TD, TH, THead, TR } from '../../components/ui/DataTable';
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
      const parsed = JSON.parse(text, (key, value) =>
        key === '__proto__' || key === 'constructor' || key === 'prototype' ? undefined : value,
      ) as BackupBundle;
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
      <PageHeader
        title="Backup, restore & hardening"
        description="Export full Firestore snapshots with an R2 key manifest, or dry-run and restore from a backup file."
      />

      {/* Export card */}
      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-ink">Export full backup</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Pages through all {BACKUP_COLLECTIONS.length} collections and includes the R2 object
                key manifest.
              </p>
              {exportStatus && (
                <p className="mt-2 text-xs font-medium text-primary">{exportStatus}</p>
              )}
              {lastExportCount !== null && !exporting && (
                <p className="mt-2 text-xs font-medium text-status-success">
                  Last export completed: {lastExportCount} total documents.
                </p>
              )}
            </div>
          </div>
          <Button loading={exporting} onClick={() => void handleExportBackup()}>
            <Download className="h-4 w-4" />
            Export backup JSON
          </Button>
        </CardBody>
      </Card>

      {/* Restore card */}
      <Card variant="danger-zone">
        <CardHeader
          title="Restore from backup (guarded)"
          description="Always run a dry-run preview first. Test restores in the dev Firebase project before touching production."
        />
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleFileSelected(e)}
              className="text-sm text-ink file:mr-3 file:rounded-lg file:border file:border-border file:bg-surface file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-ink hover:file:bg-surface-page"
            />
            {bundle && (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={restoring}
                  onClick={() => void runDryRun()}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  1. Run dry-run preview
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={!dryRunRows || restoring}
                  loading={restoring}
                  onClick={() => setConfirmRestoreOpen(true)}
                >
                  2. Restore now
                </Button>
              </>
            )}
          </div>

          {restoreProgress && <p className="text-xs font-medium text-primary">{restoreProgress}</p>}

          {dryRunRows && (
            <div className="space-y-2 rounded-xl border border-status-info/30 bg-status-info-soft p-3">
              <p className="text-xs font-semibold text-status-info">
                Dry-run preview — review document counts before restoring:
              </p>
              <TableWrapper>
                <THead>
                  <tr>
                    <TH>Collection</TH>
                    <TH align="right">Backup docs</TH>
                    <TH align="right">New</TH>
                    <TH align="right">Existing (merge)</TH>
                  </tr>
                </THead>
                <TBody>
                  {dryRunRows.map((r) => (
                    <TR key={r.collection}>
                      <TD className="font-mono text-xs text-ink">{r.collection}</TD>
                      <TD align="right" numeric>
                        {r.total}
                      </TD>
                      <TD align="right" numeric className="text-status-success">
                        {r.newCount}
                      </TD>
                      <TD align="right" numeric className="text-ink-muted">
                        {r.existingCount}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </TableWrapper>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Hardening checklist */}
      <Card>
        <CardHeader
          title="Production hardening checklist"
          actions={
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-status-success-soft text-status-success">
              <ShieldCheck className="h-4 w-4" />
            </div>
          }
        />
        <CardBody>
          <ul className="space-y-2.5 text-sm text-ink">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-success" />
              <span>
                Security headers (<code>CSP</code>, <code>X-Frame-Options: DENY</code>,{' '}
                <code>nosniff</code>, <code>Referrer-Policy</code>) active in{' '}
                <code>vercel.json</code>.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-status-success" />
              <span>
                All privileged writes (users, attendance, fees, publishedResults, promotion,
                restore) routed via <code>/api/*</code>.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Badge variant="info">Check</Badge>
              <span>
                Deploy updated <code>firestore.rules</code> to Firebase Console for both{' '}
                <code>dev</code> and <code>prod</code> projects.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <Badge variant="info">Check</Badge>
              <span>
                Add production &amp; preview Vercel domains to Firebase Auth → Authorized domains
                and R2 CORS.
              </span>
            </li>
          </ul>
        </CardBody>
      </Card>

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
