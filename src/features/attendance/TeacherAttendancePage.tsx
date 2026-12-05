import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { doc, getDoc } from 'firebase/firestore';
import { CheckCheck, CircleCheck } from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../auth/useAuth';
import { useSchoolSettings } from '../setup/useSetupQueries';
import { useAttendanceSheet, useSectionRoster, useSubmitAttendance } from './useAttendanceQueries';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, PageHeader } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/Modal';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import type { AttendanceStatus, Teacher } from '@shared/types';

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  P: 'Present',
  A: 'Absent',
  L: 'Late',
  LV: 'Leave',
};

const STATUS_ACTIVE: Record<AttendanceStatus, string> = {
  P: 'border-status-success bg-status-success text-white',
  A: 'border-status-danger bg-status-danger text-white',
  L: 'border-status-warning bg-status-warning text-white',
  LV: 'border-status-info bg-status-info text-white',
};

const STATUS_BADGE_TONE: Record<AttendanceStatus, 'success' | 'danger' | 'warning' | 'info'> = {
  P: 'success',
  A: 'danger',
  L: 'warning',
  LV: 'info',
};

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function TeacherAttendancePage() {
  const { state } = useAuth();
  const user = state.status === 'authenticated' ? state.user : null;

  const [sectionId, setSectionId] = useState<string>('');
  const [date, setDate] = useState<string>(todayISO());
  const [records, setRecords] = useState<Record<string, AttendanceStatus>>({});
  const [submitted, setSubmitted] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const schoolQuery = useSchoolSettings();
  const sessionId = schoolQuery.data?.currentSessionId ?? '';

  const teacherQuery = useTeacherSelf(user?.entityId ?? '');
  const teacherDoc = teacherQuery.data;
  const teacherLoading = teacherQuery.isLoading;

  useEffect(() => {
    if (teacherDoc?.classTeacherOf) {
      setSectionId(teacherDoc.classTeacherOf);
    }
  }, [teacherDoc]);

  const rosterQuery = useSectionRoster(sectionId, sessionId);
  const sheetQuery = useAttendanceSheet(sectionId, date);
  const submitMut = useSubmitAttendance();

  const roster = useMemo(() => rosterQuery.data ?? [], [rosterQuery.data]);

  useEffect(() => {
    setSubmitted(false);
    if (sheetQuery.data) {
      setRecords(sheetQuery.data.records);
      return;
    }
    if (roster.length > 0) {
      const next: Record<string, AttendanceStatus> = {};
      for (const e of roster) {
        next[e.studentId] = 'P';
      }
      setRecords(next);
    } else {
      setRecords({});
    }
  }, [date, roster, sheetQuery.data]);

  const isAlreadySubmitted = Boolean(sheetQuery.data);
  const isToday = date === todayISO();

  const counts = useMemo(() => {
    const c = { P: 0, A: 0, L: 0, LV: 0 };
    for (const s of Object.values(records)) {
      c[s as AttendanceStatus]++;
    }
    return c;
  }, [records]);

  const setStatus = useCallback((studentId: string, status: AttendanceStatus) => {
    setRecords((prev) => ({ ...prev, [studentId]: status }));
  }, []);

  function markAllPresent() {
    const next: Record<string, AttendanceStatus> = {};
    for (const e of roster) {
      next[e.studentId] = 'P';
    }
    setRecords(next);
  }

  async function handleSubmit() {
    setShowConfirm(false);
    await submitMut.mutateAsync({ sectionId, date, records });
    setSubmitted(true);
  }

  if (teacherLoading || schoolQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 rounded bg-border/60" />
        <SkeletonRows rows={6} />
      </div>
    );
  }

  if (teacherQuery.isError || schoolQuery.isError) {
    const err = teacherQuery.error ?? schoolQuery.error;
    return (
      <ErrorState
        message="Could not load teacher profile or school session."
        code={err instanceof Error ? err.message : undefined}
        onRetry={() => {
          void teacherQuery.refetch();
          void schoolQuery.refetch();
        }}
      />
    );
  }

  if (!teacherDoc) {
    return (
      <ErrorState
        title="Teacher record not found"
        message="Your teacher profile could not be loaded. Please contact the administrator."
      />
    );
  }

  if (!teacherDoc.classTeacherOf) {
    return (
      <EmptyState
        title="No class assigned"
        description="You have not been assigned as the class teacher of any section. Contact admin to set up your assignment."
      />
    );
  }

  if (rosterQuery.isLoading || sheetQuery.isLoading) {
    return <SkeletonRows rows={8} />;
  }

  if (rosterQuery.isError || sheetQuery.isError) {
    const err = rosterQuery.error ?? sheetQuery.error;
    return (
      <ErrorState
        message="Could not load class attendance data."
        code={err instanceof Error ? err.message : undefined}
        onRetry={() => {
          void rosterQuery.refetch();
          void sheetQuery.refetch();
        }}
      />
    );
  }

  const isReadOnly = isAlreadySubmitted && !submitted;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Attendance"
        description={`Section ${teacherDoc.classTeacherOf}`}
        actions={
          <input
            type="date"
            value={date}
            max={todayISO()}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Attendance date"
            className="h-10 rounded-md border border-border-strong bg-white px-3 text-body text-ink shadow-xs focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-100"
          />
        }
      />

      {/* Sticky summary header */}
      <Card variant="flat" className="sticky top-14 z-20 bg-white/95 backdrop-blur md:top-16">
        <CardBody className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex flex-wrap items-center gap-2">
            {(['P', 'A', 'L', 'LV'] as AttendanceStatus[]).map((s) => (
              <Badge key={s} variant={STATUS_BADGE_TONE[s]}>
                <span className="font-bold">{s}</span>
                <span className="tabular-nums">{counts[s]}</span>
                <span className="hidden sm:inline">{STATUS_LABELS[s]}</span>
              </Badge>
            ))}
          </div>
          {!isReadOnly && roster.length > 0 && (
            <Button variant="ghost" size="sm" onClick={markAllPresent}>
              <CheckCheck size={16} aria-hidden="true" />
              Mark all present
            </Button>
          )}
        </CardBody>
      </Card>

      {isAlreadySubmitted && (
        <div className="flex items-center gap-2.5 rounded-lg border border-status-success-line bg-status-success-soft px-4 py-3 text-body text-status-success">
          <CircleCheck size={18} className="shrink-0" aria-hidden="true" />
          <span>
            Attendance has already been submitted for this date.
            {sheetQuery.data?.corrected && (
              <span className="ml-2 font-semibold">
                (Corrected by admin: {sheetQuery.data.correctionReason})
              </span>
            )}
          </span>
        </div>
      )}

      {!isToday && !isAlreadySubmitted && (
        <div className="rounded-lg border border-status-warning-line bg-status-warning-soft px-4 py-3 text-body text-status-warning">
          You can only submit attendance for today. Contact admin for past-date corrections.
        </div>
      )}

      {roster.length === 0 ? (
        <EmptyState
          title="No students enrolled"
          description="No active students are enrolled in this section for the current session."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {roster.map((enrollment, idx) => {
            const current = records[enrollment.studentId] ?? 'P';
            return (
              <div
                key={enrollment.studentId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-white px-4 py-3 shadow-card"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-7 shrink-0 text-center text-small font-semibold tabular-nums text-ink-muted">
                    {String(enrollment.rollNo ?? idx + 1).padStart(2, '0')}
                  </span>
                  <p className="truncate text-body font-semibold text-ink">
                    {enrollment.studentName}
                  </p>
                </div>

                <div className="inline-flex shrink-0 gap-1.5">
                  {(['P', 'A', 'L', 'LV'] as AttendanceStatus[]).map((s) => {
                    const selected = current === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        disabled={isReadOnly}
                        aria-pressed={selected}
                        onClick={() => setStatus(enrollment.studentId, s)}
                        title={STATUS_LABELS[s]}
                        className={[
                          'h-11 min-w-11 rounded-md border px-3 text-body font-bold transition active:scale-95',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                          selected
                            ? STATUS_ACTIVE[s]
                            : 'border-border-strong bg-white text-ink-muted hover:bg-surface-sunken',
                          isReadOnly ? 'cursor-default opacity-80' : '',
                        ].join(' ')}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Sticky save bar */}
      {!isReadOnly && roster.length > 0 && (
        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-white/95 p-3 shadow-pop backdrop-blur md:bottom-4">
          <span className="text-small font-semibold tabular-nums text-ink-muted">
            {Object.keys(records).length} of {roster.length} marked
          </span>
          <Button
            size="lg"
            disabled={!isToday || submitMut.isPending}
            loading={submitMut.isPending}
            onClick={() => setShowConfirm(true)}
            className="w-full sm:w-auto"
          >
            Save attendance
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={showConfirm}
        title="Submit attendance?"
        message={`Submit attendance for ${date} (Present ${counts.P}, Absent ${counts.A}, Late ${counts.L}, Leave ${counts.LV})? Only an admin can make corrections after submission.`}
        confirmLabel="Confirm & submit"
        confirmVariant="primary"
        loading={submitMut.isPending}
        onConfirm={() => void handleSubmit()}
        onCancel={() => setShowConfirm(false)}
      />
    </div>
  );
}

function useTeacherSelf(teacherId: string) {
  return useQuery({
    queryKey: ['teacher', 'self', teacherId],
    queryFn: async (): Promise<Teacher | null> => {
      if (!teacherId || !db) return null;
      const snap = await getDoc(doc(db, 'teachers', teacherId));
      if (!snap.exists()) return null;
      return { id: snap.id, ...(snap.data() as Omit<Teacher, 'id'>) };
    },
    enabled: Boolean(teacherId),
    staleTime: 2 * 60_000,
  });
}
