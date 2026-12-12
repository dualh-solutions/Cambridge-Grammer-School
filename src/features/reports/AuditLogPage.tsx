import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { useQuery } from '@tanstack/react-query';
import { db } from '../../lib/firebase';
import type { AuditLogEntry } from '@shared/types';
import { Search } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Card, CardBody, PageHeader } from '../../components/ui/Card';
import { Pagination, TableWrapper, TBody, TD, TH, THead, TR } from '../../components/ui/DataTable';
import { Select } from '../../components/ui/FormControls';
import { Input } from '../../components/ui/Input';
import { TableSkeleton } from '../../components/ui/Skeleton';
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
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;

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

  useEffect(() => {
    setPage(1);
  }, [actionFilter, search]);

  const paged = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page],
  );

  if (logsQuery.isLoading) return <TableSkeleton rows={8} />;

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
      <PageHeader
        title="Audit log"
        description="Immutable log of sensitive actions across accounts, attendance, fees, and exams."
      />

      <Card>
        <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Search summary or entity"
            placeholder="Search student, receipt, exam..."
            leadingIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            id="audit-category"
            label="Category"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
          >
            <option value="all">All categories</option>
            {actionPrefixes.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>
        </CardBody>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState title="No audit entries" description="No matching audit events found." />
      ) : (
        <TableWrapper>
          <THead>
            <tr>
              <TH>Time</TH>
              <TH>Action</TH>
              <TH>Role</TH>
              <TH>Summary</TH>
            </tr>
          </THead>
          <TBody>
            {paged.map((l) => (
              <TR key={l.id}>
                <TD className="whitespace-nowrap text-xs tabular-nums text-ink-muted">
                  {formatAuditTime(l.at)}
                </TD>
                <TD className="font-mono text-xs text-ink">{l.action}</TD>
                <TD>
                  <Badge variant="neutral">{l.actorRole}</Badge>
                </TD>
                <TD className="text-sm text-ink">{l.summary}</TD>
              </TR>
            ))}
          </TBody>
        </TableWrapper>
      )}

      <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={setPage} />
    </div>
  );
}
