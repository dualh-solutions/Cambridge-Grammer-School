import { doc, getDoc } from 'firebase/firestore';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { db } from '../../lib/firebase';
import type { Student } from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { useStudentAttendance } from '../attendance/useAttendanceQueries';
import { useAuth } from '../auth/useAuth';
import { useStudentPublishedResults } from '../exams/useExamsQueries';
import { formatPKR } from '../fees/feesApi';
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
  const totalDue = (invoicesQuery.data ?? [])
    .filter((i) => i.status !== 'void' && i.balance > 0)
    .reduce((sum, i) => sum + i.balance, 0);

  const att = attendanceQuery.data;
  const attPct =
    att && att.workingDays > 0 ? Math.round((att.present / att.workingDays) * 100) : null;

  const publishedResults = resultsQuery.data ?? [];
  const latestNotices = (noticesQuery.data ?? []).slice(0, 3);

  return (
    <div className="space-y-5">
      {/* Student banner */}
      <div className="rounded-lg border border-border bg-surface p-4">
        <h1 className="text-lg font-semibold text-ink">{student?.fullName || 'Student Portal'}</h1>
        <p className="mt-0.5 font-mono text-xs text-ink-muted">
          Admission No: {student?.admissionNo ?? studentId} · Session {sessionId || '—'}
        </p>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          to="/student/fees"
          className="rounded-lg border border-border bg-surface p-4 hover:border-primary/50"
        >
          <p className="text-xs text-ink-muted">Fees Due</p>
          <p
            className={`mt-1 font-mono text-xl font-bold tabular-nums ${
              totalDue > 0 ? 'text-status-danger' : 'text-status-success'
            }`}
          >
            {formatPKR(totalDue)}
          </p>
          <p className="mt-1 text-xs text-primary">View vouchers →</p>
        </Link>

        <Link
          to="/student/attendance"
          className="rounded-lg border border-border bg-surface p-4 hover:border-primary/50"
        >
          <p className="text-xs text-ink-muted">Attendance ({currentMonth})</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-ink">
            {attPct !== null ? `${attPct}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-primary">View calendar →</p>
        </Link>
      </div>

      {/* Results available banner */}
      {publishedResults.length > 0 && (
        <Link
          to="/student/results"
          className="flex items-center justify-between rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-900 hover:bg-green-100"
        >
          <span>
            <strong>{publishedResults[0].examName}</strong> results are published (Grade{' '}
            {publishedResults[0].grade} · {publishedResults[0].percentage}%)
          </span>
          <span className="font-semibold">View →</span>
        </Link>
      )}

      {/* Latest notices */}
      <div className="rounded-lg border border-border bg-surface p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">Notices</h2>
          <Link to="/student/notices" className="text-xs font-medium text-primary hover:underline">
            All Notices
          </Link>
        </div>
        {latestNotices.length === 0 ? (
          <p className="mt-3 text-xs text-ink-muted">No active notices right now.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border text-sm">
            {latestNotices.map((n) => (
              <li key={n.id} className="py-2">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-ink">{n.title}</span>
                  {n.pinned && <Badge variant="info">Pinned</Badge>}
                </div>
                <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">{n.body}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
