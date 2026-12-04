/**
 * Student Attendance Page
 * Shows a monthly calendar view with coloured dots and a summary.
 * Reads from `studentAttendance` documents (student can only read their own).
 */
import { useMemo, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { useSchoolSettings } from '../setup/useSetupQueries';
import { useStudentAllAttendance } from './useAttendanceQueries';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import type { AttendanceStatus } from '@shared/types';

const STATUS_DOT: Record<AttendanceStatus, string> = {
  P: 'bg-green-500',
  A: 'bg-red-500',
  L: 'bg-yellow-500',
  LV: 'bg-blue-500',
};

const STATUS_LABELS: Record<AttendanceStatus, string> = {
  P: 'Present',
  A: 'Absent',
  L: 'Late',
  LV: 'Leave',
};

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

function firstWeekday(year: number, month: number) {
  return new Date(year, month - 1, 1).getDay(); // 0=Sun
}

export function StudentAttendancePage() {
  const { state } = useAuth();
  const user = state.status === 'authenticated' ? state.user : null;

  const schoolQuery = useSchoolSettings();
  const sessionId = schoolQuery.data?.currentSessionId ?? '';
  const studentId = user?.entityId ?? '';

  // Month navigator
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 1-indexed

  const attendanceQuery = useStudentAllAttendance(sessionId, studentId);
  const allDocs = useMemo(() => attendanceQuery.data ?? [], [attendanceQuery.data]);

  // Find the doc for the currently selected month
  const monthKey = `${year}-${String(month).padStart(2, '0')}`;
  const doc = useMemo(() => allDocs.find((d) => d.month === monthKey) ?? null, [allDocs, monthKey]);

  function prevMonth() {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  }

  const isCurrentOrFuture =
    year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);

  if (schoolQuery.isLoading || attendanceQuery.isLoading) {
    return <SkeletonRows rows={8} />;
  }

  if (schoolQuery.isError || attendanceQuery.isError) {
    const err = schoolQuery.error ?? attendanceQuery.error;
    return (
      <ErrorState
        message="Could not load attendance records."
        code={err instanceof Error ? err.message : undefined}
        onRetry={() => {
          void schoolQuery.refetch();
          void attendanceQuery.refetch();
        }}
      />
    );
  }

  const totalDays = daysInMonth(year, month);
  const startDay = firstWeekday(year, month);

  const percentage =
    doc && doc.workingDays > 0 ? Math.round((doc.present / doc.workingDays) * 100) : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold text-ink">My Attendance</h1>
        <p className="mt-1 text-sm text-ink-muted">Monthly attendance calendar</p>
      </div>

      {/* Month navigator */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={prevMonth}
          className="rounded border border-border bg-surface px-3 py-1.5 text-sm text-ink hover:bg-surface-page"
        >
          ← Prev
        </button>
        <h2 className="text-base font-semibold text-ink">
          {MONTH_NAMES[month - 1]} {year}
        </h2>
        <button
          type="button"
          onClick={nextMonth}
          disabled={isCurrentOrFuture}
          className="rounded border border-border bg-surface px-3 py-1.5 text-sm text-ink hover:bg-surface-page disabled:opacity-50"
        >
          Next →
        </button>
      </div>

      {/* Summary strip */}
      {doc ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: 'Present', value: doc.present, color: 'text-green-600' },
            { label: 'Absent', value: doc.absent, color: 'text-red-600' },
            { label: 'Late', value: doc.late, color: 'text-yellow-600' },
            { label: 'Leave', value: doc.leave, color: 'text-blue-600' },
            {
              label: 'Attendance %',
              value: percentage !== null ? `${percentage}%` : '—',
              color: percentage !== null && percentage >= 75 ? 'text-green-600' : 'text-red-600',
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-border bg-surface px-3 py-3 text-center"
            >
              <p className={`text-xl font-bold ${item.color}`}>{item.value}</p>
              <p className="mt-0.5 text-xs text-ink-muted">{item.label}</p>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          title="No records for this month"
          description="Attendance has not been submitted for this month yet."
        />
      )}

      {/* Calendar grid */}
      {doc && (
        <div className="rounded-lg border border-border bg-surface p-3">
          {/* Day names */}
          <div className="mb-1 grid grid-cols-7 gap-1 text-center">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="text-xs font-medium text-ink-muted">
                {d}
              </div>
            ))}
          </div>

          {/* Day cells */}
          <div className="grid grid-cols-7 gap-1">
            {/* Empty cells before first day */}
            {Array.from({ length: startDay }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}

            {Array.from({ length: totalDays }).map((_, i) => {
              const day = i + 1;
              const dayKey = String(day).padStart(2, '0');
              const status = doc.days[dayKey] as AttendanceStatus | undefined;
              return (
                <div key={day} className="flex flex-col items-center rounded-md py-1.5">
                  <span className="text-xs text-ink">{day}</span>
                  {status ? (
                    <span
                      className={`mt-0.5 h-2.5 w-2.5 rounded-full ${STATUS_DOT[status]}`}
                      title={STATUS_LABELS[status]}
                    />
                  ) : (
                    <span className="mt-0.5 h-2.5 w-2.5 rounded-full bg-transparent" />
                  )}
                </div>
              );
            })}
          </div>

          {/* Legend */}
          <div className="mt-3 flex flex-wrap gap-3 border-t border-border pt-3">
            {(['P', 'A', 'L', 'LV'] as AttendanceStatus[]).map((s) => (
              <div key={s} className="flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[s]}`} />
                <span className="text-xs text-ink-muted">{STATUS_LABELS[s]}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
