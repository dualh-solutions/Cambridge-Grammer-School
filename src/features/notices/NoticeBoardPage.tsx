import { doc, getDoc } from 'firebase/firestore';
import { useQuery } from '@tanstack/react-query';
import { db } from '../../lib/firebase';
import type { Student } from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../auth/useAuth';
import { useStudentAnnouncements, useTeacherAnnouncements } from './useNoticesQueries';

export function TeacherNoticesPage() {
  const noticesQuery = useTeacherAnnouncements();

  if (noticesQuery.isLoading) return <SkeletonRows rows={5} />;
  if (noticesQuery.isError) {
    return (
      <ErrorState
        message="Could not load notices."
        code={noticesQuery.error instanceof Error ? noticesQuery.error.message : undefined}
        onRetry={() => void noticesQuery.refetch()}
      />
    );
  }

  const notices = noticesQuery.data ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-ink">Notices</h1>
        <p className="mt-1 text-sm text-ink-muted">School announcements for staff.</p>
      </div>

      {notices.length === 0 ? (
        <EmptyState title="No notices" description="There are no active announcements right now." />
      ) : (
        <div className="space-y-3">
          {notices.map((n) => (
            <div
              key={n.id}
              className={`rounded-lg border bg-surface p-4 shadow-sm ${
                n.pinned ? 'border-primary/50 bg-primary-soft/20' : 'border-border'
              }`}
            >
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-ink">{n.title}</h2>
                {n.pinned && <Badge variant="info">Pinned</Badge>}
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-ink">{n.body}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function StudentNoticesPage() {
  const { state } = useAuth();
  const studentId = state.status === 'authenticated' ? (state.user.entityId ?? '') : '';

  const studentQuery = useQuery({
    queryKey: ['student', 'self', studentId],
    queryFn: async (): Promise<Student | null> => {
      if (!studentId || !db) return null;
      const snap = await getDoc(doc(db, 'students', studentId));
      return snap.exists() ? { id: snap.id, ...(snap.data() as Omit<Student, 'id'>) } : null;
    },
    enabled: Boolean(studentId),
  });

  const classId = studentQuery.data?.currentClassId ?? null;
  const noticesQuery = useStudentAnnouncements(classId, !studentQuery.isLoading);

  if (studentQuery.isLoading || noticesQuery.isLoading) return <SkeletonRows rows={5} />;
  if (noticesQuery.isError) {
    return (
      <ErrorState
        message="Could not load notices."
        code={noticesQuery.error instanceof Error ? noticesQuery.error.message : undefined}
        onRetry={() => void noticesQuery.refetch()}
      />
    );
  }

  const notices = noticesQuery.data ?? [];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-ink">Notices</h1>
        <p className="mt-1 text-sm text-ink-muted">School & class announcements.</p>
      </div>

      {notices.length === 0 ? (
        <EmptyState title="No notices" description="There are no active announcements right now." />
      ) : (
        <div className="space-y-3">
          {notices.map((n) => (
            <div
              key={n.id}
              className={`rounded-lg border bg-surface p-4 shadow-sm ${
                n.pinned ? 'border-primary/50 bg-primary-soft/20' : 'border-border'
              }`}
            >
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-ink">{n.title}</h2>
                {n.pinned && <Badge variant="info">Pinned</Badge>}
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-ink">{n.body}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
