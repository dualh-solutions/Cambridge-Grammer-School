import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { isNoticeExpired } from '@shared/schemas/notices';
import { Badge } from '../../components/ui/Badge';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { useSessionAttendance } from '../attendance/useAttendanceQueries';
import { useExams } from '../exams/useExamsQueries';
import { formatPKR } from '../fees/feesApi';
import { useSessionInvoices } from '../fees/useFeesQueries';
import { useAllAnnouncements } from '../notices/useNoticesQueries';
import { useStudents, useTeachers } from '../people/usePeopleQueries';
import { useSchoolSettings } from '../setup/useSetupQueries';

export function AdminDashboard() {
  const schoolQuery = useSchoolSettings();
  const sessionId = schoolQuery.data?.currentSessionId ?? '';

  const studentsQuery = useStudents({ status: 'active' });
  const teachersQuery = useTeachers();
  const attendanceQuery = useSessionAttendance(sessionId);
  const invoicesQuery = useSessionInvoices(sessionId);
  const examsQuery = useExams(sessionId);
  const noticesQuery = useAllAnnouncements();

  const today = new Date().toISOString().slice(0, 10);

  const todayAttendancePct = useMemo(() => {
    const sheets = (attendanceQuery.data ?? []).filter((a) => a.date === today);
    if (sheets.length === 0) return null;
    let present = 0;
    let total = 0;
    for (const s of sheets) {
      present += s.counts.P ?? 0;
      total += (s.counts.P ?? 0) + (s.counts.A ?? 0) + (s.counts.L ?? 0) + (s.counts.LV ?? 0);
    }
    return total > 0 ? Math.round((present / total) * 100) : null;
  }, [attendanceQuery.data, today]);

  const feeStats = useMemo(() => {
    const invs = (invoicesQuery.data ?? []).filter((i) => i.status !== 'void');
    return {
      collected: invs.reduce((s, i) => s + i.paidTotal, 0),
      outstanding: invs.reduce((s, i) => s + i.balance, 0),
    };
  }, [invoicesQuery.data]);

  const activeExams = useMemo(
    () => (examsQuery.data ?? []).filter((e) => e.status === 'marking' || e.status === 'locked'),
    [examsQuery.data],
  );

  const recentNotices = useMemo(
    () => (noticesQuery.data ?? []).filter((n) => !isNoticeExpired(n, today)).slice(0, 4),
    [noticesQuery.data, today],
  );

  if (schoolQuery.isLoading || studentsQuery.isLoading) {
    return <SkeletonRows rows={6} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-ink">
            {schoolQuery.data?.name || 'School Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Current Session: <strong>{sessionId || 'Not set'}</strong>
          </p>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          to="/admin/students"
          className="rounded-lg border border-border bg-surface p-4 hover:border-primary/50"
        >
          <p className="text-xs text-ink-muted">Active Students</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
            {(studentsQuery.data ?? []).length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {(teachersQuery.data ?? []).filter((t) => t.status === 'active').length} active teachers
          </p>
        </Link>

        <Link
          to="/admin/attendance"
          className="rounded-lg border border-border bg-surface p-4 hover:border-primary/50"
        >
          <p className="text-xs text-ink-muted">Today&apos;s Attendance</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
            {todayAttendancePct !== null ? `${todayAttendancePct}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {todayAttendancePct !== null ? `Submitted for ${today}` : 'No sheets submitted today'}
          </p>
        </Link>

        <Link
          to="/admin/fees"
          className="rounded-lg border border-border bg-surface p-4 hover:border-primary/50"
        >
          <p className="text-xs text-ink-muted">Fees Collected</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-status-success">
            {formatPKR(feeStats.collected)}
          </p>
          <p className="mt-1 text-xs text-status-danger">
            Outstanding: {formatPKR(feeStats.outstanding)}
          </p>
        </Link>

        <Link
          to="/admin/exams"
          className="rounded-lg border border-border bg-surface p-4 hover:border-primary/50"
        >
          <p className="text-xs text-ink-muted">Exams in Progress</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-ink">{activeExams.length}</p>
          <p className="mt-1 text-xs text-ink-muted">
            {activeExams.length > 0 ? activeExams.map((e) => e.name).join(', ') : 'None active'}
          </p>
        </Link>
      </div>

      {/* Quick actions + Recent notices */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-surface p-4">
          <h2 className="text-sm font-semibold text-ink">Quick Actions</h2>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <Link
              to="/admin/students"
              className="rounded-md border border-border bg-surface-page px-3 py-2.5 text-sm font-medium text-ink hover:border-primary"
            >
              + Add / Import Students
            </Link>
            <Link
              to="/admin/fees"
              className="rounded-md border border-border bg-surface-page px-3 py-2.5 text-sm font-medium text-ink hover:border-primary"
            >
              Generate Vouchers / Collect
            </Link>
            <Link
              to="/admin/exams"
              className="rounded-md border border-border bg-surface-page px-3 py-2.5 text-sm font-medium text-ink hover:border-primary"
            >
              Manage Exams & Results
            </Link>
            <Link
              to="/admin/notices"
              className="rounded-md border border-border bg-surface-page px-3 py-2.5 text-sm font-medium text-ink hover:border-primary"
            >
              Post a Notice
            </Link>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Active Notices</h2>
            <Link to="/admin/notices" className="text-xs font-medium text-primary hover:underline">
              View all
            </Link>
          </div>
          {recentNotices.length === 0 ? (
            <p className="mt-3 text-xs text-ink-muted">No active notices posted.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border text-sm">
              {recentNotices.map((n) => (
                <li key={n.id} className="flex items-center justify-between py-2">
                  <span className="truncate font-medium text-ink">{n.title}</span>
                  {n.pinned && <Badge variant="info">Pinned</Badge>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
