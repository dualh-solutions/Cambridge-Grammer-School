import { doc, getDoc } from 'firebase/firestore';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Award, CalendarCheck, Megaphone, Pin, Wallet } from 'lucide-react';
import { db } from '../../lib/firebase';
import type { Student } from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { Card, CardBody, CardHeader, Money, ProgressBar } from '../../components/ui/Card';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { useStudentAttendance } from '../attendance/useAttendanceQueries';
import { useAuth } from '../auth/useAuth';
import { useStudentPublishedResults } from '../exams/useExamsQueries';
import { useStudentInvoices } from '../fees/useFeesQueries';
import { useStudentAnnouncements } from '../notices/useNoticesQueries';
import { useSchoolSettings } from '../setup/useSetupQueries';

export function StudentDashboard() {
  const { state } = useAuth();
  const studentId = state.status === 'authenticated' ? (state.user.entityId ?? '') : '';

  const schoolQuery = useSchoolSettings();
  const sessionId = schoolQuery.data?.currentSessionId ?? '';

  const studentQuery = useQuery({
    queryKey: ['student', 'self', studentId],
    queryFn: async (): Promise<Student | null> => {
      if (!studentId || !db) return null;
      const snap = await getDoc(doc(db, 'students', studentId));
      return snap.exists() ? { id: snap.id, ...(snap.data() as Omit<Student, 'id'>) } : null;
    },
    enabled: Boolean(studentId),
  });

  const currentMonth = new Date().toISOString().slice(0, 7);
  const attendanceQuery = useStudentAttendance(sessionId, studentId, currentMonth);
  const invoicesQuery = useStudentInvoices(studentId);
  const resultsQuery = useStudentPublishedResults(studentId);
  const noticesQuery = useStudentAnnouncements(
    studentQuery.data?.currentClassId ?? null,
    !studentQuery.isLoading,
  );

  if (schoolQuery.isLoading || studentQuery.isLoading) {
    return <SkeletonRows rows={5} />;
  }

  const student = studentQuery.data;
  const openInvoices = (invoicesQuery.data ?? []).filter(
    (i) => i.status !== 'void' && i.balance > 0,
  );
  const totalDue = openInvoices.reduce((sum, i) => sum + i.balance, 0);

  const att = attendanceQuery.data;
  const attPct =
    att && att.workingDays > 0 ? Math.round((att.present / att.workingDays) * 100) : null;
  const attTone =
    attPct === null ? 'brand' : attPct >= 90 ? 'success' : attPct >= 75 ? 'warning' : 'danger';

  const publishedResults = resultsQuery.data ?? [];
  const latestNotices = (noticesQuery.data ?? []).slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Navy hero banner */}
      <div className="relative overflow-hidden rounded-xl bg-brand-gradient p-6 text-white shadow-lift sm:p-8">
        <svg
          aria-hidden="true"
          viewBox="0 0 240 240"
          className="pointer-events-none absolute -right-10 -top-10 h-56 w-56 opacity-10"
        >
          <circle cx="120" cy="120" r="105" fill="none" stroke="currentColor" strokeWidth="2" />
          <circle cx="120" cy="120" r="72" fill="none" stroke="currentColor" strokeWidth="2" />
          <circle cx="120" cy="120" r="40" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>

        <p className="text-small font-medium text-primary-200">Welcome,</p>
        <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight text-white">
          {student?.fullName || 'Student Portal'}
        </h1>
        <div className="mt-4 flex flex-wrap gap-2 text-caption font-semibold">
          <span className="rounded-full bg-white/15 px-3 py-1 text-white">
            Adm. No. {student?.admissionNo ?? studentId}
          </span>
          <span className="rounded-full bg-white/15 px-3 py-1 text-white">
            Session {sessionId || '—'}
          </span>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link to="/student/fees" className="block focus:outline-none">
          <Card variant="interactive" className="p-5">
            <div className="flex items-center justify-between">
              <span
                className={`grid h-10 w-10 place-items-center rounded-md ${
                  totalDue > 0
                    ? 'bg-status-warning-soft text-status-warning'
                    : 'bg-status-success-soft text-status-success'
                }`}
              >
                <Wallet size={20} strokeWidth={1.75} aria-hidden="true" />
              </span>
              <Badge variant={totalDue > 0 ? 'warning' : 'success'}>
                {totalDue > 0 ? `${openInvoices.length} unpaid` : 'All paid'}
              </Badge>
            </div>
            <p className="mt-3 text-small font-medium text-ink-muted">Fees due</p>
            <p className="mt-1 text-[26px] font-bold tabular-nums leading-tight text-ink">
              <Money value={totalDue} />
            </p>
            <p className="mt-2 text-small font-semibold text-primary">View vouchers →</p>
          </Card>
        </Link>

        <Link to="/student/attendance" className="block focus:outline-none">
          <Card variant="interactive" className="p-5">
            <div className="flex items-center justify-between">
              <span className="grid h-10 w-10 place-items-center rounded-md bg-primary-50 text-primary">
                <CalendarCheck size={20} strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="text-caption font-semibold text-ink-muted">{currentMonth}</span>
            </div>
            <p className="mt-3 text-small font-medium text-ink-muted">Attendance this month</p>
            <p className="mt-1 text-[26px] font-bold tabular-nums leading-tight text-ink">
              {attPct !== null ? `${attPct}%` : '—'}
            </p>
            {attPct !== null && <ProgressBar value={attPct} tone={attTone} className="mt-3" />}
            <p className="mt-2 text-small font-semibold text-primary">View calendar →</p>
          </Card>
        </Link>
      </div>

      {/* Results published banner */}
      {publishedResults.length > 0 && (
        <Link
          to="/student/results"
          className="flex items-center justify-between gap-3 rounded-lg border border-status-success-line bg-status-success-soft px-4 py-3.5 text-body text-status-success transition hover:opacity-95"
        >
          <div className="flex items-center gap-3">
            <Award size={20} className="shrink-0" aria-hidden="true" />
            <span>
              <strong>{publishedResults[0].examName}</strong> results are published (Grade{' '}
              {publishedResults[0].grade} · {publishedResults[0].percentage}%)
            </span>
          </div>
          <span className="shrink-0 font-semibold">View results →</span>
        </Link>
      )}

      {/* Latest notices */}
      <Card>
        <CardHeader
          title="Notices"
          actions={
            <Link
              to="/student/notices"
              className="text-small font-semibold text-primary hover:underline"
            >
              All notices
            </Link>
          }
        />
        <CardBody>
          {latestNotices.length === 0 ? (
            <div className="flex items-center gap-3 text-small text-ink-muted">
              <Megaphone size={18} className="shrink-0 text-ink-subtle" aria-hidden="true" />
              <span>No active notices right now.</span>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {latestNotices.map((n) => (
                <li
                  key={n.id}
                  className={`py-2.5 first:pt-0 last:pb-0 ${
                    n.pinned ? 'border-l-2 border-accent-400 pl-3' : ''
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {n.pinned && <Pin size={14} className="text-accent-600" aria-hidden="true" />}
                    <span className="font-semibold text-ink">{n.title}</span>
                    {n.pinned && <Badge variant="brand">Pinned</Badge>}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-small text-ink-muted">{n.body}</p>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
