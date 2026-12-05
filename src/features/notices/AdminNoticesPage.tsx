import { useEffect, useMemo, useState } from 'react';
import { isNoticeExpired, type AnnouncementInput } from '@shared/schemas/notices';
import type { Announcement, SchoolClass } from '@shared/types';
import { Pin, Plus } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, PageHeader } from '../../components/ui/Card';
import { Select, Switch, Textarea } from '../../components/ui/FormControls';
import { Input } from '../../components/ui/Input';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../auth/useAuth';
import { useClasses } from '../setup/useSetupQueries';
import {
  useAllAnnouncements,
  useDeleteAnnouncement,
  useSaveAnnouncement,
  useToggleAnnouncementPin,
} from './useNoticesQueries';

function formatAudienceLabel(key: string, classMap: Map<string, SchoolClass>): string {
  if (key === 'all') return 'Everyone';
  if (key === 'teachers') return 'Teachers';
  if (key === 'students') return 'All Students';
  if (key.startsWith('class:')) {
    const cid = key.slice('class:'.length);
    return classMap.get(cid)?.name ?? cid;
  }
  return key;
}

export function AdminNoticesPage() {
  const { state } = useAuth();
  const actorUid = state.status === 'authenticated' ? state.user.uid : 'admin';

  const noticesQuery = useAllAnnouncements();
  const classesQuery = useClasses();
  const togglePinMut = useToggleAnnouncementPin();
  const deleteMut = useDeleteAnnouncement();

  const [modal, setModal] = useState<{ open: boolean; editing?: Announcement }>({ open: false });
  const [confirmDelete, setConfirmDelete] = useState<Announcement | null>(null);

  const classes = useMemo(() => classesQuery.data ?? [], [classesQuery.data]);
  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const notices = useMemo(() => noticesQuery.data ?? [], [noticesQuery.data]);
  const today = new Date().toISOString().slice(0, 10);

  if (noticesQuery.isLoading || classesQuery.isLoading) {
    return <SkeletonRows rows={6} />;
  }

  if (noticesQuery.isError) {
    return (
      <ErrorState
        message="Could not load notices."
        code={noticesQuery.error instanceof Error ? noticesQuery.error.message : undefined}
        onRetry={() => void noticesQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notice board"
        description="Post school announcements targeted to everyone, teachers, students, or specific classes."
        actions={
          <Button onClick={() => setModal({ open: true })}>
            <Plus className="h-4 w-4" />
            Post notice
          </Button>
        }
      />

      {notices.length === 0 ? (
        <EmptyState
          title="No notices posted"
          description="Post your first announcement for teachers or families."
          action={{ label: 'Post notice', onClick: () => setModal({ open: true }) }}
        />
      ) : (
        <div className="space-y-3">
          {notices.map((notice) => {
            const expired = isNoticeExpired(notice, today);
            return (
              <Card
                key={notice.id}
                className={notice.pinned ? 'border-l-4 border-l-accent-500' : undefined}
              >
                <CardBody>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {notice.pinned && <Pin className="h-4 w-4 text-accent-600" />}
                        <h2 className="text-base font-semibold text-ink">{notice.title}</h2>
                        {notice.pinned && <Badge variant="brand">Pinned</Badge>}
                        {expired && <Badge variant="danger">Expired ({notice.expiresAt})</Badge>}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {notice.audienceKeys.map((k) => (
                          <Badge key={k} variant="neutral">
                            {formatAudienceLabel(k, classMap)}
                          </Badge>
                        ))}
                        {notice.expiresAt && !expired && (
                          <span className="text-xs tabular-nums text-ink-muted">
                            · Expires {notice.expiresAt}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          togglePinMut.mutate({ id: notice.id, pinned: !notice.pinned })
                        }
                      >
                        <Pin className="h-3.5 w-3.5" />
                        {notice.pinned ? 'Unpin' : 'Pin'}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setModal({ open: true, editing: notice })}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="danger-outline"
                        onClick={() => setConfirmDelete(notice)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                  <p className="mt-3 max-w-prose whitespace-pre-line text-sm leading-relaxed text-ink">
                    {notice.body}
                  </p>
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}

      <NoticeFormModal
        open={modal.open}
        editing={modal.editing}
        classes={classes}
        actorUid={actorUid}
        onClose={() => setModal({ open: false })}
      />

      {confirmDelete && (
        <ConfirmDialog
          open
          title={`Delete "${confirmDelete.title}"?`}
          message="This notice will be permanently removed from all portals."
          confirmLabel="Delete"
          loading={deleteMut.isPending}
          onConfirm={() => {
            deleteMut.mutate(confirmDelete.id, { onSettled: () => setConfirmDelete(null) });
          }}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}

function NoticeFormModal({
  open,
  editing,
  classes,
  actorUid,
  onClose,
}: {
  open: boolean;
  editing?: Announcement;
  classes: SchoolClass[];
  actorUid: string;
  onClose: () => void;
}) {
  const saveMut = useSaveAnnouncement();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pinned, setPinned] = useState(false);
  const [expiresAt, setExpiresAt] = useState('');
  const [audienceMode, setAudienceMode] = useState<'all' | 'teachers' | 'students' | 'classes'>(
    'all',
  );
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setTitle(editing.title);
      setBody(editing.body);
      setPinned(editing.pinned);
      setExpiresAt(editing.expiresAt ?? '');
      if (editing.audienceKeys.includes('all')) setAudienceMode('all');
      else if (editing.audienceKeys.includes('teachers')) setAudienceMode('teachers');
      else if (editing.audienceKeys.includes('students')) setAudienceMode('students');
      else {
        setAudienceMode('classes');
        setSelectedClasses(
          editing.audienceKeys
            .filter((k) => k.startsWith('class:'))
            .map((k) => k.slice('class:'.length)),
        );
      }
    } else {
      setTitle('');
      setBody('');
      setPinned(false);
      setExpiresAt('');
      setAudienceMode('all');
      setSelectedClasses([]);
    }
  }, [open, editing]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const audienceKeys =
      audienceMode === 'classes' ? selectedClasses.map((c) => `class:${c}`) : [audienceMode];
    if (audienceKeys.length === 0) return;

    const values: AnnouncementInput = {
      title,
      body,
      audienceKeys,
      pinned,
      expiresAt: expiresAt || null,
    };

    await saveMut.mutateAsync({ values, createdBy: actorUid, existingId: editing?.id });
    onClose();
  }

  return (
    <Modal open={open} title={editing ? 'Edit Notice' : 'Post Notice'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Title"
          required
          placeholder="e.g. Winter Break Schedule"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />

        <Textarea
          id="notice-body"
          label="Message"
          required
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write announcement details..."
        />

        <Select
          id="notice-audience"
          label="Audience"
          value={audienceMode}
          onChange={(e) =>
            setAudienceMode(e.target.value as 'all' | 'teachers' | 'students' | 'classes')
          }
        >
          <option value="all">Everyone (Teachers + Students)</option>
          <option value="teachers">Teachers only</option>
          <option value="students">All students / parents</option>
          <option value="classes">Specific classes</option>
        </Select>

        {audienceMode === 'classes' && (
          <div className="grid max-h-36 grid-cols-2 gap-1.5 overflow-y-auto rounded border border-border p-2.5 text-xs">
            {classes.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-ink">
                <input
                  type="checkbox"
                  checked={selectedClasses.includes(c.id)}
                  onChange={() =>
                    setSelectedClasses((prev) =>
                      prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id],
                    )
                  }
                />
                {c.name}
              </label>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
          <Input
            label="Expires on (optional)"
            type="date"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
          />
          <div className="pb-1.5">
            <Switch checked={pinned} onChange={setPinned} label="Pin to top" />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            loading={saveMut.isPending}
            disabled={
              !title.trim() ||
              !body.trim() ||
              (audienceMode === 'classes' && selectedClasses.length === 0)
            }
          >
            {editing ? 'Update Notice' : 'Publish Notice'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
