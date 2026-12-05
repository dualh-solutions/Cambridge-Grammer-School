import { doc, getDoc } from 'firebase/firestore';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { db } from '../../lib/firebase';
import type { Teacher } from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { useAttendanceSheet } from '../attendance/useAttendanceQueries';
import { useAuth } from '../auth/useAuth';
import { useExams, useTeacherSectionSubjects } from '../exams/useExamsQueries';
import { useTeacherAnnouncements } from '../notices/useNoticesQueries';
import { useSchoolSettings, useSections } from '../setup/useSetupQueries';

export function TeacherDashboard() {
  const { state } = useAuth();
  const teacherId = state.status === 'authenticated' ? (state.user.entityId ?? '') : '';

  const schoolQuery = useSchoolSettings();
  const sessionId = schoolQuery.data?.currentSessionId ?? '';

  const teacherQuery = useQuery({
    queryKey: ['teacher', 'self', teacherId],
    queryFn: async (): Promise<Teacher | null> => {
      if (!teacherId || !db) return null;
      const snap = await getDoc(doc(db, 'teachers', teacherId));
      return snap.exists() ? { id: snap.id, ...(snap.data() as Omit<Teacher, 'id'>) } : null;
    },
    enabled: Boolean(teacherId),
  });

  const today = new Date().toISOString().slice(0, 10);
  const classTeacherSectionId = teacherQuery.data?.classTeacherOf ?? '';
  const todaySheetQuery = useAttendanceSheet(classTeacherSectionId, today);
  const assignmentsQuery = useTeacherSectionSubjects(sessionId, teacherId);
  const sectionsQuery = useSections(sessionId);
  const examsQuery = useExams(sessionId);
  const noticesQuery = useTeacherAnnouncements();

  const sectionMap = new Map((sectionsQuery.data ?? []).map((s) => [s.id, s]));
  const openExams = (examsQuery.data ?? []).filter((e) => e.status === 'marking');
  const latestNotices = (noticesQuery.data ?? []).slice(0, 3);

  if (schoolQuery.isLoading || teacherQuery.isLoading) {
    return <SkeletonRows rows={5} />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">
          Welcome, {teacherQuery.data?.fullName || 'Teacher'}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">Session {sessionId || '—'}</p>
      </div>

      {/* Daily attendance prompt for class teacher */}
      {classTeacherSectionId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4">
          <div>
            <p className="text-xs font-medium uppercase text-ink-muted">
              Class Teacher ·{' '}
              {sectionMap.get(classTeacherSectionId)?.displayName ?? classTeacherSectionId}
            </p>
            <p className="mt-1 text-sm font-medium text-ink">
              {todaySheetQuery.data
                ? `Today's attendance (${today}) is submitted.`
                : `Today's attendance (${today}) has not been marked yet.`}
            </p>
          </div>
          <Link
            to="/teacher/attendance"
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            {todaySheetQuery.data ? 'View Attendance' : 'Mark Attendance'}
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Open marks entry */}
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Exams Open for Marks Entry</h2>
            <Link to="/teacher/marks" className="text-xs font-medium text-primary hover:underline">
              Enter Marks
            </Link>
          </div>
          {openExams.length === 0 ? (
            <p className="mt-3 text-xs text-ink-muted">No exams are currently open for marking.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border text-sm">
              {openExams.map((ex) => (
                <li key={ex.id} className="flex items-center justify-between py-2">
                  <span className="font-medium text-ink">{ex.name}</span>
                  <Badge variant="info">Marking Open</Badge>
                </li>
              ))}
            </ul>
          )}

          <p className="mt-4 text-xs text-ink-muted">
            Assigned subjects: <strong>{(assignmentsQuery.data ?? []).length}</strong>
          </p>
        </div>

        {/* Latest notices */}
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Recent Notices</h2>
            <Link
              to="/teacher/notices"
              className="text-xs font-medium text-primary hover:underline"
            >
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
    </div>
  );
}
