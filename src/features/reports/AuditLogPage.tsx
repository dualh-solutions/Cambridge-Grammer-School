import { useMemo, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { useQuery } from '@tanstack/react-query';
import { db } from '../../lib/firebase';
import type { AuditLogEntry } from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';

function formatAuditTime(val: unknown): string {
  if (!val) return '—';
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    return (val as { toDate: () => Date }).toDate().toLocaleString();
  }
  if (typeof val === 'string') return val;
  return '—';
}

export function AuditLogPage() {
  const [actionFilter, setActionFilter] = useState('all');
  const [search, setSearch] = useState('');

  const logsQuery = useQuery({
    queryKey: ['auditLogs', 'recent'],
    queryFn: async (): Promise<AuditLogEntry[]> => {
      if (!db) throw new Error('Firestore is not initialized');
      // Single-field orderBy (no where clause -> uses built-in single-field index)
      const snap = await getDocs(
        query(collection(db, 'auditLogs'), orderBy('at', 'desc'), limit(150)),
      );
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLogEntry, 'id'>) }));
    },
  });

  const logs = useMemo(() => logsQuery.data ?? [], [logsQuery.data]);

  const actionPrefixes = useMemo(() => {
    const prefixes = new Set(logs.map((l) => l.action.split('.')[0]));
    return Array.from(prefixes).sort();
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (actionFilter !== 'all' && !l.action.startsWith(`${actionFilter}.`)) return false;
      if (q) {
        const hit =
          l.summary.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          l.entityId.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [logs, actionFilter, search]);

  if (logsQuery.isLoading) return <SkeletonRows rows={8} />;

  if (logsQuery.isError) {
    return (
      <ErrorState
        message="Could not load audit logs."
        code={logsQuery.error instanceof Error ? logsQuery.error.message : undefined}
        onRetry={() => void logsQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Audit Log</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Immutable log of sensitive actions across accounts, attendance, fees, and exams.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label="Search summary or entity"
          placeholder="Search student, receipt, exam..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div>
          <label htmlFor="audit-category" className="mb-1 block text-sm font-medium text-ink">
            Category
          </label>
          <select
            id="audit-category"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
          >
            <option value="all">All Categories</option>
            {actionPrefixes.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No audit entries" description="No matching audit events found." />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((l) => (
                <tr key={l.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 text-xs text-ink-muted">
                    {formatAuditTime(l.at)}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-ink">{l.action}</td>
                  <td className="px-4 py-2.5">
                    <Badge variant="neutral">{l.actorRole}</Badge>
                  </td>
                  <td className="px-4 py-2.5 text-sm text-ink">{l.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
