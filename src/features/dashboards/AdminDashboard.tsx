import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck,
  GraduationCap,
  Megaphone,
  NotebookPen,
  Pin,
  Plus,
  Wallet,
} from 'lucide-react';
import { isNoticeExpired } from '@shared/schemas/notices';
import { Badge } from '../../components/ui/Badge';
import { Card, CardBody, CardHeader, Money, PageHeader, StatCard } from '../../components/ui/Card';
import { SkeletonRows, StatCardSkeleton } from '../../components/ui/Skeleton';
import { useSessionAttendance } from '../attendance/useAttendanceQueries';
import { useAuth } from '../auth/useAuth';
import { useExams } from '../exams/useExamsQueries';
import { useSessionInvoices } from '../fees/useFeesQueries';
import { useAllAnnouncements } from '../notices/useNoticesQueries';
import { useStudents, useTeachers } from '../people/usePeopleQueries';
import { useSchoolSettings } from '../setup/useSetupQueries';

function greetingPrefix(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function AdminDashboard() {
  const { state } = useAuth();
  const displayName = state.status === 'authenticated' ? state.user.displayName : '';
  const firstName = displayName ? displayName.split(' ')[0] : '';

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
    const collected = invs.reduce((s, i) => s + i.paidTotal, 0);
    const outstanding = invs.reduce((s, i) => s + i.balance, 0);
    const billed = collected + outstanding;
    const rate = billed > 0 ? Math.round((collected / billed) * 100) : 0;
    return { collected, outstanding, rate };
  }, [invoicesQuery.data]);

  const activeExams = useMemo(
    () => (examsQuery.data ?? []).filter((e) => e.status === 'marking' || e.status === 'locked'),
    [examsQuery.data],
  );

  const recentNotices = useMemo(
    () => (noticesQuery.data ?? []).filter((n) => !isNoticeExpired(n, today)).slice(0, 5),
    [noticesQuery.data, today],
  );

  if (schoolQuery.isLoading || studentsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <StatCardSkeleton count={4} />
        <SkeletonRows rows={4} />
      </div>
    );
  }

  const attTone =
    todayAttendancePct === null
      ? 'brand'
      : todayAttendancePct >= 90
        ? 'success'
        : todayAttendancePct >= 75
          ? 'warning'
          : 'danger';

  const activeTeachersCount = (teachersQuery.data ?? []).filter(
    (t) => t.status === 'active',
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={firstName ? `${greetingPrefix()}, ${firstName}` : 'Dashboard'}
        description={`${schoolQuery.data?.name || 'Cambridge School'} · Session ${sessionId || 'Not set'}`}
      />

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link to="/admin/students" className="block focus:outline-none">
          <StatCard
            label="Active students"
            value={(studentsQuery.data ?? []).length}
            subtitle={`${activeTeachersCount} active teacher(s)`}
            icon={<GraduationCap size={20} strokeWidth={1.75} aria-hidden="true" />}
            tone="brand"
          />
        </Link>

        <Link to="/admin/attendance" className="block focus:outline-none">
          <StatCard
            label="Today's attendance"
            value={todayAttendancePct !== null ? `${todayAttendancePct}%` : '—'}
            subtitle={
              todayAttendancePct !== null ? `Submitted for ${today}` : 'No sheets submitted today'
            }
            icon={<CalendarCheck size={20} strokeWidth={1.75} aria-hidden="true" />}
            tone={attTone}
            progress={todayAttendancePct ?? undefined}
            progressTone={attTone}
          />
        </Link>

        <Link to="/admin/fees" className="block focus:outline-none">
          <StatCard
            label="Fees collected"
            value={<Money value={feeStats.collected} />}
            subtitle={
              <span className="text-status-warning">
                Outstanding: <Money value={feeStats.outstanding} />
              </span>
            }
            icon={<Wallet size={20} strokeWidth={1.75} aria-hidden="true" />}
            tone="brand"
            progress={feeStats.rate}
            progressTone="success"
          />
        </Link>

        <Link to="/admin/exams" className="block focus:outline-none">
          <StatCard
            label="Exams in progress"
            value={activeExams.length}
            subtitle={
              activeExams.length > 0 ? activeExams.map((e) => e.name).join(', ') : 'None active'
            }
            icon={<NotebookPen size={20} strokeWidth={1.75} aria-hidden="true" />}
            tone="info"
          />
        </Link>
      </div>

      {/* Bottom Row */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Quick actions" />
          <CardBody>
            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  to: '/admin/students',
                  label: 'Add / import students',
                  icon: <Plus size={18} strokeWidth={1.75} />,
                },
                {
                  to: '/admin/fees',
                  label: 'Collect payment',
                  icon: <Wallet size={18} strokeWidth={1.75} />,
                },
                {
                  to: '/admin/attendance',
                  label: 'Correct attendance',
                  icon: <CalendarCheck size={18} strokeWidth={1.75} />,
                },
                {
                  to: '/admin/notices',
                  label: 'Post notice',
                  icon: <Megaphone size={18} strokeWidth={1.75} />,
                },
              ].map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex flex-col gap-2 rounded-md border border-border p-3 text-small font-semibold text-ink transition hover:border-primary-200 hover:bg-primary-50"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-md bg-primary-50 text-primary">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </Link>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Active notices"
            actions={
              <Link
                to="/admin/notices"
                className="text-small font-semibold text-primary hover:underline"
              >
                View all
              </Link>
            }
          />
          <CardBody>
            {recentNotices.length === 0 ? (
              <p className="text-small text-ink-muted">No active notices posted.</p>
            ) : (
              <ul className="divide-y divide-border">
                {recentNotices.map((n) => (
                  <li
                    key={n.id}
                    className={`py-3 first:pt-0 last:pb-0 ${
                      n.pinned ? 'border-l-2 border-accent-400 pl-3' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {n.pinned && (
                          <Pin size={14} className="text-accent-600" aria-hidden="true" />
                        )}
                        <span className="text-body font-semibold text-ink">{n.title}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {n.pinned && <Badge variant="brand">Pinned</Badge>}
                        {n.expiresAt && (
                          <span className="text-caption text-ink-muted">Exp {n.expiresAt}</span>
                        )}
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-2 max-w-prose text-small text-ink-muted">
                      {n.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
