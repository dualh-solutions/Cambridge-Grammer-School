/**
 * Student Attendance Page
 * Shows a monthly calendar view with coloured dots and a summary.
 * Reads from `studentAttendance` documents (student can only read their own).
 */
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../auth/useAuth';
import { useSchoolSettings } from '../setup/useSetupQueries';
import { useStudentAllAttendance } from './useAttendanceQueries';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, PageHeader } from '../../components/ui/Card';
import { CalendarSkeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import type { AttendanceStatus } from '@shared/types';

const STATUS_CELL: Record<AttendanceStatus, string> = {
  P: 'bg-status-success-soft text-status-success border-status-success/20',
  A: 'bg-status-danger-soft text-status-danger border-status-danger/20',
  L: 'bg-status-warning-soft text-status-warning border-status-warning/20',
  LV: 'bg-status-info-soft text-status-info border-status-info/20',
};

const STATUS_DOT: Record<AttendanceStatus, string> = {
  P: 'bg-status-success',
  A: 'bg-status-danger',
  L: 'bg-status-warning',
  LV: 'bg-status-info',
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
    return <CalendarSkeleton />;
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

  const todayYear = now.getFullYear();
  const todayMonth = now.getMonth() + 1;
  const todayDay = now.getDate();

  return (
    <div className="space-y-6">
      <PageHeader
        title="My attendance"
        description="Monthly attendance calendar and summary"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={prevMonth} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
              Prev
            </Button>
            <span className="min-w-[140px] text-center text-sm font-semibold text-ink">
              {MONTH_NAMES[month - 1]} {year}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={nextMonth}
              disabled={isCurrentOrFuture}
              aria-label="Next month"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        }
      />

      {/* Summary strip */}
      {doc ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: 'Present', value: doc.present, color: 'text-status-success' },
            { label: 'Absent', value: doc.absent, color: 'text-status-danger' },
            { label: 'Late', value: doc.late, color: 'text-status-warning' },
            { label: 'Leave', value: doc.leave, color: 'text-status-info' },
            {
              label: 'Attendance %',
              value: percentage !== null ? `${percentage}%` : '—',
              color:
                percentage !== null && percentage >= 75
                  ? 'text-status-success'
                  : 'text-status-danger',
            },
          ].map((item) => (
            <Card key={item.label}>
              <CardBody className="px-3 py-3 text-center">
                <p className={`text-xl font-bold tabular-nums ${item.color}`}>{item.value}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{item.label}</p>
              </CardBody>
            </Card>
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
        <Card>
          <CardBody className="p-4">
            {/* Day names */}
            <div className="mb-2 grid grid-cols-7 gap-1.5 text-center">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="text-xs font-medium text-ink-muted">
                  {d}
                </div>
              ))}
            </div>

            {/* Day cells */}
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: startDay }).map((_, i) => (
                <div key={`empty-${i}`} />
              ))}

              {Array.from({ length: totalDays }).map((_, i) => {
                const day = i + 1;
                const dayKey = String(day).padStart(2, '0');
                const status = doc.days[dayKey] as AttendanceStatus | undefined;
                const isToday = year === todayYear && month === todayMonth && day === todayDay;
                return (
                  <div
                    key={day}
                    title={status ? STATUS_LABELS[status] : undefined}
                    className={[
                      'flex aspect-square flex-col items-center justify-center rounded-lg border text-xs transition-colors',
                      status
                        ? STATUS_CELL[status]
                        : 'border-transparent bg-surface-page/50 text-ink-muted',
                      isToday ? 'ring-2 ring-primary ring-offset-1' : '',
                    ].join(' ')}
                  >
                    <span className="font-medium tabular-nums">{day}</span>
                    <span className="text-[10px] font-bold leading-none mt-0.5">
                      {status ?? ''}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Legend */}
            <div className="mt-4 flex flex-wrap gap-4 border-t border-border pt-3">
              {(['P', 'A', 'L', 'LV'] as AttendanceStatus[]).map((s) => (
                <div key={s} className="flex items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[s]}`} />
                  <span className="text-xs text-ink-muted">
                    {s} · {STATUS_LABELS[s]}
                  </span>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
