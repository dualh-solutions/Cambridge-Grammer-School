import { doc, getDoc } from 'firebase/firestore';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CalendarCheck, Megaphone, NotebookPen, Pin } from 'lucide-react';
import { db } from '../../lib/firebase';
import type { Teacher } from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { Card, CardBody, CardHeader, PageHeader } from '../../components/ui/Card';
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

  const sectionLabel = sectionMap.get(classTeacherSectionId)?.displayName ?? classTeacherSectionId;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${teacherQuery.data?.fullName || 'Teacher'}`}
        description={`Session ${sessionId || '—'}`}
      />

      {/* Daily attendance prompt for class teacher */}
      {classTeacherSectionId && (
        <Card variant="tinted">
          <CardBody className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-white text-primary shadow-xs">
                <CalendarCheck size={20} strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div>
                <p className="text-small font-semibold text-primary-800">
                  Class teacher · {sectionLabel}
                </p>
                <p className="mt-0.5 text-body text-ink">
                  {todaySheetQuery.data
                    ? `Today's attendance (${today}) is submitted — Present ${todaySheetQuery.data.counts.P}, Absent ${todaySheetQuery.data.counts.A}.`
                    : `Mark today's attendance for ${sectionLabel} (${today}).`}
                </p>
              </div>
            </div>
            <Link
              to="/teacher/attendance"
              className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-body font-semibold text-white shadow-xs transition-colors hover:bg-primary-800"
            >
              {todaySheetQuery.data ? 'View attendance' : 'Mark attendance'}
            </Link>
          </CardBody>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Exams open for marking"
            actions={
              <Link
                to="/teacher/marks"
                className="text-small font-semibold text-primary hover:underline"
              >
                Enter marks
              </Link>
            }
          />
          <CardBody>
            {openExams.length === 0 ? (
              <div className="flex items-center gap-3 text-small text-ink-muted">
                <NotebookPen size={18} className="shrink-0 text-ink-subtle" aria-hidden="true" />
                <span>No exams are currently open for marking.</span>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {openExams.map((ex) => (
                  <li key={ex.id} className="flex items-center justify-between py-2.5">
                    <span className="font-semibold text-ink">{ex.name}</span>
                    <Badge variant="info">Marking open</Badge>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 border-t border-border pt-3 text-small text-ink-muted">
              Assigned subjects:{' '}
              <strong className="tabular-nums text-ink">
                {(assignmentsQuery.data ?? []).length}
              </strong>
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Recent notices"
            actions={
              <Link
                to="/teacher/notices"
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
    </div>
  );
}
