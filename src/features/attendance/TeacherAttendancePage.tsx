/**
 * Teacher Attendance Page
 * Mobile-first attendance marking sheet for class teachers.
 * - Shows today's date by default
 * - Lists enrolled students sorted by roll number
 * - Large P / A / L / LV buttons per student
 * - "Mark all present" default applied on load
 * - Counts bar updates live as teacher toggles
 * - Submit button with confirmation dialog
 * - If already submitted: shows read-only view with option for admin to correct
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../auth/useAuth';
import { useSchoolSettings } from '../setup/useSetupQueries';
import { useAttendanceSheet, useSectionRoster, useSubmitAttendance } from './useAttendanceQueries';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { Badge } from '../../components/ui/Badge';
import type { AttendanceStatus, Teacher } from '@shared/types';

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  P: 'Present',
  A: 'Absent',
  L: 'Late',
  LV: 'Leave',
};

const STATUS_STYLES: Record<AttendanceStatus, string> = {
  P: 'bg-green-600 text-white',
  A: 'bg-red-600 text-white',
  L: 'bg-yellow-500 text-white',
  LV: 'bg-blue-500 text-white',
};

const STATUS_INACTIVE = 'bg-surface-page text-ink-muted border border-border hover:bg-border/40';

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function TeacherAttendancePage() {
  const { state } = useAuth();
  const user = state.status === 'authenticated' ? state.user : null;

  // We get classTeacherOf from the teacher's Firestore doc.
  // For the teacher portal we re-use the teacher record from peopleApi.
  // But simpler: teacher's classTeacherOf is in their custom claims via entityId.
  // We'll fetch the teacher doc to get classTeacherOf and sectionIds.
  const [sectionId, setSectionId] = useState<string>('');
  const [date, setDate] = useState<string>(todayISO());
  const [records, setRecords] = useState<Record<string, AttendanceStatus>>({});
  const [submitted, setSubmitted] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const schoolQuery = useSchoolSettings();
  const sessionId = schoolQuery.data?.currentSessionId ?? '';

  // Fetch the teacher's own document to get their classTeacherOf section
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

  // Reset local records whenever date or loaded sheet/roster changes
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

  // Loading & error states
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
    <div className="space-y-4 pb-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold text-ink">Attendance</h1>
          <p className="text-sm text-ink-muted">{teacherDoc.classTeacherOf}</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={date}
            max={todayISO()}
            onChange={(e) => setDate(e.target.value)}
            className="rounded border border-border bg-surface px-2.5 py-1.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
      </div>

      {/* Counts bar */}
      <div className="flex flex-wrap gap-2 rounded-lg border border-border bg-surface px-4 py-3">
        {(['P', 'A', 'L', 'LV'] as AttendanceStatus[]).map((s) => (
          <div key={s} className="flex items-center gap-1.5">
            <span
              className={`inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-xs font-bold ${STATUS_STYLES[s]}`}
            >
              {s}
            </span>
            <span className="text-sm font-medium text-ink">{counts[s]}</span>
            <span className="text-xs text-ink-muted">{STATUS_LABELS[s]}</span>
          </div>
        ))}
        <div className="ml-auto text-xs text-ink-muted">Total: {roster.length}</div>
      </div>

      {/* Already submitted banner */}
      {isAlreadySubmitted && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          ✓ Attendance has already been submitted for this date.
          {sheetQuery.data?.corrected && (
            <span className="ml-2 font-medium">
              (Corrected by admin: {sheetQuery.data.correctionReason})
            </span>
          )}
        </div>
      )}

      {/* Not today warning */}
      {!isToday && !isAlreadySubmitted && (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
          ⚠ You can only submit attendance for today. Contact admin for past-date corrections.
        </div>
      )}

      {/* Empty roster */}
      {roster.length === 0 && (
        <EmptyState
          title="No students enrolled"
          description="No active students are enrolled in this section for the current session."
        />
      )}

      {/* Roster */}
      {roster.length > 0 && (
        <div className="space-y-2">
          {roster.map((enrollment, idx) => {
            const current = records[enrollment.studentId] ?? 'P';
            return (
              <div
                key={enrollment.studentId}
                className="flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-3 sm:px-4"
              >
                {/* Roll no + name */}
                <div className="w-6 shrink-0 text-center text-xs font-medium text-ink-muted">
                  {enrollment.rollNo ?? idx + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{enrollment.studentName}</p>
                </div>

                {/* Status buttons */}
                <div className="flex shrink-0 gap-1">
                  {(['P', 'A', 'L', 'LV'] as AttendanceStatus[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => setStatus(enrollment.studentId, s)}
                      className={`min-w-[2.75rem] rounded px-2 py-1.5 text-xs font-bold transition-colors ${
                        current === s ? STATUS_STYLES[s] : STATUS_INACTIVE
                      } ${isReadOnly ? 'cursor-default opacity-80' : ''}`}
                      title={STATUS_LABELS[s]}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Action buttons */}
      {!isReadOnly && roster.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={markAllPresent}
            className="rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-medium text-ink hover:bg-surface-page"
          >
            Mark all Present
          </button>
          <button
            type="button"
            disabled={!isToday || submitMut.isPending}
            onClick={() => setShowConfirm(true)}
            className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary/90 disabled:opacity-50"
          >
            {submitMut.isPending ? 'Submitting…' : 'Submit Attendance'}
          </button>
        </div>
      )}

      {/* Confirmation dialog */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center">
          <div className="w-full max-w-sm rounded-t-2xl bg-surface p-6 shadow-xl sm:rounded-2xl">
            <h3 className="text-base font-semibold text-ink">Submit Attendance?</h3>
            <p className="mt-2 text-sm text-ink-muted">
              You are submitting attendance for <span className="font-medium">{date}</span>.
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              <Badge variant="success">Present: {counts.P}</Badge>
              <Badge variant="danger">Absent: {counts.A}</Badge>
              <Badge variant="warning">Late: {counts.L}</Badge>
              <Badge variant="info">Leave: {counts.LV}</Badge>
            </div>
            <p className="mt-3 text-xs text-ink-muted">
              Once submitted, only the admin can make corrections.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                className="flex-1 rounded-lg border border-border px-4 py-2 text-sm font-medium text-ink hover:bg-surface-page"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                className="flex-1 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90"
              >
                Confirm & Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Helper hook: fetch the teacher's own Firestore doc ───────────────────────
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
