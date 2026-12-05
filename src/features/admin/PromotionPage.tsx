import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiPost } from '../../lib/apiClient';
import { db } from '../../lib/firebase';
import { toast } from '../../lib/toast';
import type { PromotionAction } from '@shared/schemas/promotion';
import type { Enrollment } from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/Modal';
import { SkeletonRows } from '../../components/ui/Skeleton';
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

  if (sessionsQuery.isLoading || classesQuery.isLoading) return <SkeletonRows rows={6} />;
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">End-of-Session Promotion</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Preview next-session placements, mark exceptions (hold back, withdraw, graduate), and
          promote in chunks.
        </p>
      </div>

      {/* Session selectors */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2">
        <div>
          <label htmlFor="prom-from" className="mb-1 block text-xs font-medium text-ink-muted">
            From Session
          </label>
          <select
            id="prom-from"
            value={fromSessionId}
            onChange={(e) => {
              setFromSessionId(e.target.value);
              setOverrides({});
            }}
            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.isCurrent ? '(Current)' : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="prom-to" className="mb-1 block text-xs font-medium text-ink-muted">
            To Target Session
          </label>
          <select
            id="prom-to"
            value={toSessionId}
            onChange={(e) => {
              setToSessionId(e.target.value);
              setOverrides({});
            }}
            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
          >
            <option value="">— Select target session —</option>
            {sessions
              .filter((s) => s.id !== fromSessionId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
        </div>
      </div>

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
          {invalidRows.length > 0 && (
            <div className="rounded-md border border-yellow-300 bg-yellow-50 px-4 py-3 text-xs text-yellow-900">
              {invalidRows.length} student(s) have no target section selected in{' '}
              <strong>{toSessionId}</strong>. Create sections in the target session or choose target
              sections below before running promotion.
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Current Section</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target Section ({toSessionId})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.enrollment.studentId}>
                    <td className="px-4 py-2.5">
                      <div className="font-medium text-ink">{r.enrollment.studentName}</div>
                      <div className="font-mono text-xs text-ink-muted">
                        {r.enrollment.admissionNo}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-ink-muted">{r.enrollment.sectionName}</td>
                    <td className="px-4 py-2.5">
                      <select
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
                        className="rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
                      >
                        <option value="promote">Promote</option>
                        <option value="hold-back">Hold Back</option>
                        <option value="graduate">Graduate (Disable Login)</option>
                        <option value="withdraw">Left School / Withdraw</option>
                      </select>
                    </td>
                    <td className="px-4 py-2.5">
                      {r.action === 'graduate' || r.action === 'withdraw' ? (
                        <Badge variant="neutral">Account closed</Badge>
                      ) : (
                        <select
                          value={r.targetSectionId}
                          onChange={(e) => {
                            const sec = toSections.find((s) => s.id === e.target.value);
                            updateRow(r.enrollment.studentId, {
                              targetSectionId: e.target.value,
                              targetClassId: sec?.classId ?? r.targetClassId,
                            });
                          }}
                          className="rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
                        >
                          <option value="">— Select section —</option>
                          {toSections.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.displayName}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {running && (
            <p className="text-xs font-medium text-primary">
              Processing promotion: {progress.done} / {progress.total} students...
            </p>
          )}

          <div className="flex justify-end">
            <Button
              disabled={rows.length === 0 || invalidRows.length > 0 || running}
              loading={running}
              onClick={() => setConfirmOpen(true)}
            >
              Run Promotion ({rows.length} students)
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
