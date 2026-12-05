import { useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { useQuery } from '@tanstack/react-query';
import { Pin } from 'lucide-react';
import { db } from '../../lib/firebase';
import type { Announcement, Student } from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { Card, CardBody, PageHeader } from '../../components/ui/Card';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../auth/useAuth';
import { useStudentAnnouncements, useTeacherAnnouncements } from './useNoticesQueries';

function NoticeList({ notices }: { notices: Announcement[] }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  return (
    <div className="space-y-3">
      {notices.map((n) => {
        const isLong = n.body.length > 260;
        const isExpanded = Boolean(expanded[n.id]);
        const displayBody = isLong && !isExpanded ? `${n.body.slice(0, 260)}...` : n.body;
        return (
          <Card key={n.id} className={n.pinned ? 'border-l-4 border-l-accent-500' : undefined}>
            <CardBody>
              <div className="flex items-center gap-2">
                {n.pinned && <Pin className="h-4 w-4 text-accent-600" />}
                <h2 className="text-base font-semibold text-ink">{n.title}</h2>
                {n.pinned && <Badge variant="brand">Pinned</Badge>}
              </div>
              <p className="mt-2 max-w-prose whitespace-pre-line text-sm leading-relaxed text-ink">
                {displayBody}
              </p>
              {isLong && (
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => ({ ...prev, [n.id]: !isExpanded }))}
                  className="mt-2 text-xs font-medium text-primary hover:underline"
                >
                  {isExpanded ? 'Show less' : 'Read more'}
                </button>
              )}
            </CardBody>
          </Card>
        );
      })}
    </div>
  );
}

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
    <div className="space-y-6">
      <PageHeader title="Notices" description="School announcements for staff." />

      {notices.length === 0 ? (
        <EmptyState title="No notices" description="There are no active announcements right now." />
      ) : (
        <NoticeList notices={notices} />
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
    <div className="space-y-6">
      <PageHeader title="Notices" description="School & class announcements." />

      {notices.length === 0 ? (
        <EmptyState title="No notices" description="There are no active announcements right now." />
      ) : (
        <NoticeList notices={notices} />
      )}
    </div>
  );
}
