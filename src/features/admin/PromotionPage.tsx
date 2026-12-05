import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowUpRight, GraduationCap, PauseCircle, UserMinus } from 'lucide-react';
import { apiPost } from '../../lib/apiClient';
import { db } from '../../lib/firebase';
import { toast } from '../../lib/toast';
import type { PromotionAction } from '@shared/schemas/promotion';
import type { Enrollment } from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import {
  Avatar,
  Card,
  CardBody,
  PageHeader,
  ProgressBar,
  StatCard,
} from '../../components/ui/Card';
import { TableWrapper, TBody, TD, TH, THead, TR } from '../../components/ui/DataTable';
import { Select } from '../../components/ui/FormControls';
import { ConfirmDialog } from '../../components/ui/Modal';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useClasses, useSections, useSessions } from '../setup/useSetupQueries';

interface RowPlan {
  enrollment: Enrollment;
  action: PromotionAction;
  targetClassId: string;
  targetSectionId: string;
}

export function PromotionPage() {
  const qc = useQueryClient();
  const sessionsQuery = useSessions();
  const classesQuery = useClasses();

  const sessions = useMemo(() => sessionsQuery.data ?? [], [sessionsQuery.data]);
  const classes = useMemo(() => classesQuery.data ?? [], [classesQuery.data]);

  const [fromSessionId, setFromSessionId] = useState('');
  const [toSessionId, setToSessionId] = useState('');
  const [overrides, setOverrides] = useState<
    Record<string, { action: PromotionAction; targetClassId: string; targetSectionId: string }>
  >({});
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!fromSessionId && sessions.length > 0) {
      const cur = sessions.find((s) => s.isCurrent) ?? sessions[0];
      if (cur) setFromSessionId(cur.id);
    }
    if (!toSessionId && sessions.length > 1) {
      const other = sessions.find((s) => s.id !== (fromSessionId || sessions[0]?.id));
      if (other) setToSessionId(other.id);
    }
  }, [sessions, fromSessionId, toSessionId]);

  const fromEnrollmentsQuery = useQuery({
    queryKey: ['promotion', 'enrollments', fromSessionId],
    queryFn: async (): Promise<Enrollment[]> => {
      if (!fromSessionId || !db) return [];
      const snap = await getDocs(
        query(
          collection(db, 'enrollments'),
          where('sessionId', '==', fromSessionId),
          where('status', '==', 'active'),
        ),
      );
      return snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Enrollment, 'id'>) }))
        .sort(
          (a, b) =>
            a.sectionName.localeCompare(b.sectionName) ||
            a.studentName.localeCompare(b.studentName),
        );
    },
    enabled: Boolean(fromSessionId),
  });

  const toSectionsQuery = useSections(toSessionId);
  const toSections = useMemo(() => toSectionsQuery.data ?? [], [toSectionsQuery.data]);

  const sortedClasses = useMemo(() => [...classes].sort((a, b) => a.order - b.order), [classes]);
  const maxClassOrder = sortedClasses[sortedClasses.length - 1]?.order ?? 999;
  const classById = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  const rows: RowPlan[] = useMemo(() => {
    const enrs = fromEnrollmentsQuery.data ?? [];
    return enrs.map((e) => {
      const override = overrides[e.studentId];
      if (override) {
        return { enrollment: e, ...override };
      }

      const curClass = classById.get(e.classId);
      const isGraduating = curClass ? curClass.order >= maxClassOrder : false;

      if (isGraduating) {
        return {
          enrollment: e,
          action: 'graduate',
          targetClassId: '',
          targetSectionId: '',
        };
      }

      const nextClass = curClass ? sortedClasses.find((c) => c.order > curClass.order) : undefined;
      const targetClassId = nextClass?.id ?? e.classId;
      const matchingSection =
        toSections.find(
          (s) =>
            s.classId === targetClassId &&
            e.sectionName.toLowerCase().endsWith(`-${s.name.toLowerCase()}`),
        ) ?? toSections.find((s) => s.classId === targetClassId);

      return {
        enrollment: e,
        action: 'promote',
        targetClassId,
        targetSectionId: matchingSection?.id ?? '',
      };
    });
  }, [fromEnrollmentsQuery.data, overrides, classById, maxClassOrder, sortedClasses, toSections]);

  function updateRow(
    studentId: string,
    patch: Partial<{ action: PromotionAction; targetClassId: string; targetSectionId: string }>,
  ) {
    const current = rows.find((r) => r.enrollment.studentId === studentId);
    if (!current) return;
    setOverrides((prev) => ({
      ...prev,
      [studentId]: {
        action: patch.action ?? current.action,
        targetClassId: patch.targetClassId ?? current.targetClassId,
        targetSectionId: patch.targetSectionId ?? current.targetSectionId,
      },
    }));
  }

  const invalidRows = rows.filter(
    (r) => (r.action === 'promote' || r.action === 'hold-back') && !r.targetSectionId,
  );

  async function executePromotion() {
    setConfirmOpen(false);
    if (!fromSessionId || !toSessionId || fromSessionId === toSessionId) return;
    setRunning(true);
    setProgress({ done: 0, total: rows.length });

    try {
      const CHUNK = 50;
      for (let i = 0; i < rows.length; i += CHUNK) {
        const chunk = rows.slice(i, i + CHUNK);
        await apiPost('/api/promotion/run', {
          fromSessionId,
          toSessionId,
          items: chunk.map((r) => ({
            studentId: r.enrollment.studentId,
            action: r.action,
            ...(r.action === 'promote' || r.action === 'hold-back'
              ? { targetClassId: r.targetClassId, targetSectionId: r.targetSectionId }
              : {}),
          })),
        });
        setProgress({ done: Math.min(i + chunk.length, rows.length), total: rows.length });
      }
      toast('success', `Completed promotion for ${rows.length} student(s)`);
      void qc.invalidateQueries({ queryKey: ['promotion'] });
      void qc.invalidateQueries({ queryKey: ['people', 'students'] });
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Promotion failed');
    } finally {
      setRunning(false);
    }
  }

  if (sessionsQuery.isLoading || classesQuery.isLoading) return <TableSkeleton rows={6} />;
  if (fromEnrollmentsQuery.isError) {
    return (
      <ErrorState
        message="Could not load enrollments."
        code={
          fromEnrollmentsQuery.error instanceof Error
            ? fromEnrollmentsQuery.error.message
            : undefined
        }
        onRetry={() => void fromEnrollmentsQuery.refetch()}
      />
    );
  }

  const promoteCount = rows.filter((r) => r.action === 'promote').length;
  const holdCount = rows.filter((r) => r.action === 'hold-back').length;
  const graduateCount = rows.filter((r) => r.action === 'graduate').length;
  const withdrawCount = rows.filter((r) => r.action === 'withdraw').length;

  return (
    <div className="space-y-6 pb-20">
      <PageHeader
        title="End-of-session promotion"
        description="Preview next-session placements, mark exceptions (hold back, withdraw, graduate), and promote in chunks."
      />

      {/* Session selectors */}
      <Card>
        <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            id="prom-from"
            label="From session"
            value={fromSessionId}
            onChange={(e) => {
              setFromSessionId(e.target.value);
              setOverrides({});
            }}
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.isCurrent ? '(Current)' : ''}
              </option>
            ))}
          </Select>

          <Select
            id="prom-to"
            label="To target session"
            value={toSessionId}
            onChange={(e) => {
              setToSessionId(e.target.value);
              setOverrides({});
            }}
          >
            <option value="">— Select target session —</option>
            {sessions
              .filter((s) => s.id !== fromSessionId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </Select>
        </CardBody>
      </Card>

      {!toSessionId ? (
        <EmptyState
          title="Select or create target session"
          description="Create the next academic session and its sections in Classes & Sessions before running promotion."
        />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No active enrollments"
          description={`No active students found in session ${fromSessionId}.`}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Promote"
              value={promoteCount}
              icon={<ArrowUpRight className="h-5 w-5" />}
              tone="success"
            />
            <StatCard
              label="Hold back"
              value={holdCount}
              icon={<PauseCircle className="h-5 w-5" />}
              tone="warning"
            />
            <StatCard
              label="Graduate"
              value={graduateCount}
              icon={<GraduationCap className="h-5 w-5" />}
              tone="brand"
            />
            <StatCard
              label="Withdraw"
              value={withdrawCount}
              icon={<UserMinus className="h-5 w-5" />}
              tone="danger"
            />
          </div>

          {invalidRows.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-status-warning/30 bg-status-warning-soft px-4 py-3 text-xs text-status-warning">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {invalidRows.length} student(s) have no target section selected in{' '}
                <strong>{toSessionId}</strong>. Create sections in the target session or choose
                target sections below before running promotion.
              </span>
            </div>
          )}

          <TableWrapper>
            <THead>
              <tr>
                <TH>Student</TH>
                <TH>Current section</TH>
                <TH>Action</TH>
                <TH>Target section ({toSessionId})</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((r) => (
                <TR key={r.enrollment.studentId}>
                  <TD>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={r.enrollment.studentName} size={28} />
                      <div>
                        <div className="font-medium text-ink">{r.enrollment.studentName}</div>
                        <div className="font-mono text-xs text-ink-muted">
                          {r.enrollment.admissionNo}
                        </div>
                      </div>
                    </div>
                  </TD>
                  <TD className="text-ink-muted">{r.enrollment.sectionName}</TD>
                  <TD>
                    <Select
                      aria-label={`Action for ${r.enrollment.studentName}`}
                      compact
                      value={r.action}
                      onChange={(e) => {
                        const nextAction = e.target.value as PromotionAction;
                        const nextClassId =
                          nextAction === 'hold-back'
                            ? r.enrollment.classId
                            : r.targetClassId || r.enrollment.classId;
                        const sec = toSections.find((s) => s.classId === nextClassId);
                        updateRow(r.enrollment.studentId, {
                          action: nextAction,
                          targetClassId: nextClassId,
                          targetSectionId: sec?.id ?? '',
                        });
                      }}
                    >
                      <option value="promote">Promote</option>
                      <option value="hold-back">Hold Back</option>
                      <option value="graduate">Graduate (Disable Login)</option>
                      <option value="withdraw">Left School / Withdraw</option>
                    </Select>
                  </TD>
                  <TD>
                    {r.action === 'graduate' || r.action === 'withdraw' ? (
                      <Badge variant="neutral">Account closed</Badge>
                    ) : (
                      <Select
                        aria-label={`Target section for ${r.enrollment.studentName}`}
                        compact
                        value={r.targetSectionId}
                        onChange={(e) => {
                          const sec = toSections.find((s) => s.id === e.target.value);
                          updateRow(r.enrollment.studentId, {
                            targetSectionId: e.target.value,
                            targetClassId: sec?.classId ?? r.targetClassId,
                          });
                        }}
                      >
                        <option value="">— Select section —</option>
                        {toSections.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.displayName}
                          </option>
                        ))}
                      </Select>
                    )}
                  </TD>
                </TR>
              ))}
            </TBody>
          </TableWrapper>

          {/* Sticky bottom action bar */}
          <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface/95 px-4 py-3 shadow-md backdrop-blur-sm">
            <div className="min-w-[200px] flex-1">
              {running ? (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-primary tabular-nums">
                    Processing promotion: {progress.done} / {progress.total} students...
                  </p>
                  <ProgressBar
                    value={
                      progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0
                    }
                    tone="brand"
                  />
                </div>
              ) : (
                <p className="text-xs text-ink-muted tabular-nums">
                  {rows.length} student(s) queued · {invalidRows.length} missing target section
                </p>
              )}
            </div>
            <Button
              disabled={rows.length === 0 || invalidRows.length > 0 || running}
              loading={running}
              onClick={() => setConfirmOpen(true)}
            >
              Run promotion ({rows.length} students)
            </Button>
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={`Run promotion from ${fromSessionId} to ${toSessionId}?`}
        message={`This updates ${rows.length} active enrollment(s). Graduated and withdrawn accounts will be disabled.`}
        confirmLabel="Confirm & Promote"
        confirmVariant="primary"
        onConfirm={() => void executePromotion()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
