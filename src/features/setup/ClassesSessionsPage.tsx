import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  classSchema,
  sectionSchema,
  sectionSubjectSchema,
  sessionSchema,
  subjectSchema,
  type ClassFormValues,
  type SectionFormValues,
  type SectionSubjectFormValues,
  type SessionFormValues,
  type SubjectFormValues,
} from '@shared/schemas/setup';
import type { AcademicSession, SchoolClass, Section, Subject, Teacher } from '@shared/types';
import { normalizeId } from '@shared/ids';
import { useTeachers } from '../people/usePeopleQueries';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import {
  useAssignSectionSubject,
  useClasses,
  useDeleteClass,
  useDeleteSection,
  useDeleteSession,
  useDeleteSubject,
  useRemoveSectionSubject,
  useSaveClass,
  useSaveSection,
  useSaveSession,
  useSaveSubject,
  useSectionSubjects,
  useSections,
  useSeedDefaultClasses,
  useSessions,
  useSetCurrentSession,
  useSubjects,
} from './useSetupQueries';

type TabId = 'sections' | 'sessions' | 'classes' | 'subjects';

export function ClassesSessionsPage() {
  const [tab, setTab] = useState<TabId>('sections');
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');

  const sessionsQuery = useSessions();
  const classesQuery = useClasses();
  const subjectsQuery = useSubjects();
  const teachersQuery = useTeachers();

  const sessions = useMemo(() => sessionsQuery.data ?? [], [sessionsQuery.data]);
  const classes = useMemo(() => classesQuery.data ?? [], [classesQuery.data]);
  const subjects = useMemo(() => subjectsQuery.data ?? [], [subjectsQuery.data]);
  const teachers = useMemo(() => teachersQuery.data ?? [], [teachersQuery.data]);
  const activeTeachers = useMemo(() => teachers.filter((t) => t.status === 'active'), [teachers]);
  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);

  // Default selectedSessionId to the current session (or first available)
  useEffect(() => {
    if (!selectedSessionId && sessions.length > 0) {
      const current = sessions.find((s) => s.isCurrent) ?? sessions[0];
      if (current) setSelectedSessionId(current.id);
    } else if (
      selectedSessionId &&
      sessions.length > 0 &&
      !sessions.some((s) => s.id === selectedSessionId)
    ) {
      const current = sessions.find((s) => s.isCurrent) ?? sessions[0];
      setSelectedSessionId(current?.id ?? '');
    }
  }, [sessions, selectedSessionId]);

  const sectionsQuery = useSections(selectedSessionId);
  const sectionSubjectsQuery = useSectionSubjects(selectedSessionId);

  const sections = useMemo(() => sectionsQuery.data ?? [], [sectionsQuery.data]);
  const sectionSubjects = useMemo(
    () => sectionSubjectsQuery.data ?? [],
    [sectionSubjectsQuery.data],
  );

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  const subjectsBySection = useMemo(() => {
    const map = new Map<string, typeof sectionSubjects>();
    for (const ss of sectionSubjects) {
      const list = map.get(ss.sectionId) ?? [];
      list.push(ss);
      map.set(ss.sectionId, list);
    }
    return map;
  }, [sectionSubjects]);

  // Sort sections by class order then section name
  const sortedSections = useMemo(() => {
    return [...sections].sort((a, b) => {
      const orderA = classMap.get(a.classId)?.order ?? 999;
      const orderB = classMap.get(b.classId)?.order ?? 999;
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name);
    });
  }, [sections, classMap]);

  // Modals state
  const [sessionModal, setSessionModal] = useState<{ open: boolean; editing?: AcademicSession }>({
    open: false,
  });
  const [classModal, setClassModal] = useState<{ open: boolean; editing?: SchoolClass }>({
    open: false,
  });
  const [sectionModal, setSectionModal] = useState<{ open: boolean; editing?: Section }>({
    open: false,
  });
  const [subjectModal, setSubjectModal] = useState<{ open: boolean; editing?: Subject }>({
    open: false,
  });
  const [assignModalSection, setAssignModalSection] = useState<Section | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const setCurrentSessionMut = useSetCurrentSession();
  const deleteSessionMut = useDeleteSession();
  const seedClassesMut = useSeedDefaultClasses();
  const deleteClassMut = useDeleteClass();
  const deleteSectionMut = useDeleteSection(selectedSessionId);
  const deleteSubjectMut = useDeleteSubject();

  const currentSession = sessions.find((s) => s.id === selectedSessionId);

  if (sessionsQuery.isLoading || classesQuery.isLoading || subjectsQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 rounded bg-border/60" />
        <SkeletonRows rows={6} />
      </div>
    );
  }

  if (sessionsQuery.isError || classesQuery.isError || subjectsQuery.isError) {
    const error = sessionsQuery.error ?? classesQuery.error ?? subjectsQuery.error;
    console.error('Failed to load academic structure:', {
      sessions: sessionsQuery.error,
      classes: classesQuery.error,
      subjects: subjectsQuery.error,
    });
    return (
      <ErrorState
        message="Could not load school academic structure."
        code={error instanceof Error ? error.message : String(error ?? '')}
        onRetry={() => {
          void sessionsQuery.refetch();
          void classesQuery.refetch();
          void subjectsQuery.refetch();
        }}
      />
    );
  }

  const tabs: Array<{ id: TabId; label: string; count?: number }> = [
    { id: 'sections', label: 'Sections & Subjects', count: sections.length },
    { id: 'sessions', label: 'Sessions', count: sessions.length },
    { id: 'classes', label: 'Classes', count: classes.length },
    { id: 'subjects', label: 'Subject Catalogue', count: subjects.length },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Session switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink">Classes & Sessions</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Configure academic sessions, class levels, sections, and subject assignments.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="session-switcher" className="text-xs font-medium text-ink-muted">
            Session:
          </label>
          <select
            id="session-switcher"
            value={selectedSessionId}
            onChange={(e) => setSelectedSessionId(e.target.value)}
            className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-ink focus:outline focus:outline-2 focus:outline-primary"
          >
            {sessions.length === 0 ? (
              <option value="">No sessions yet</option>
            ) : (
              sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.isCurrent ? '(Current)' : ''}
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-border">
        <nav className="-mb-px flex gap-4 overflow-x-auto" aria-label="Setup sections">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={[
                  'whitespace-nowrap border-b-2 px-1 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'border-primary text-primary'
                    : 'border-transparent text-ink-muted hover:border-border hover:text-ink',
                ].join(' ')}
              >
                {t.label}
                {typeof t.count === 'number' && (
                  <span className="ml-1.5 rounded-full bg-surface-page px-2 py-0.5 text-xs text-ink-muted">
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tab 1: Sections & Assignments */}
      {tab === 'sections' && (
        <div className="space-y-4">
          {!currentSession ? (
            <EmptyState
              title="Create an academic session first"
              description="Sections belong to an academic session (e.g. 2026-27)."
              action={{ label: 'Create Session', onClick: () => setSessionModal({ open: true }) }}
            />
          ) : classes.length === 0 ? (
            <EmptyState
              title="No classes defined yet"
              description="Seed the default Playgroup–Grade 10 classes or add classes first."
              action={{
                label: 'Seed Playgroup–Grade 10',
                onClick: () => seedClassesMut.mutate(),
              }}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label htmlFor="sections-session" className="text-sm text-ink-muted">
                    Sections for session:
                  </label>
                  <select
                    id="sections-session"
                    value={selectedSessionId}
                    onChange={(e) => setSelectedSessionId(e.target.value)}
                    className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-ink"
                  >
                    {sessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.isCurrent ? '(Current)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <Button size="sm" onClick={() => setSectionModal({ open: true })}>
                  + Add Section
                </Button>
              </div>

              {sectionsQuery.isLoading ? (
                <SkeletonRows rows={5} />
              ) : sortedSections.length === 0 ? (
                <EmptyState
                  title="No sections in this session yet"
                  description="Add sections (e.g. Grade 5-A, Grade 5-B) and assign subjects."
                  action={{
                    label: '+ Add Section',
                    onClick: () => setSectionModal({ open: true }),
                  }}
                />
              ) : (
                <div className="overflow-x-auto rounded-lg border border-border bg-surface">
                  <table className="min-w-full divide-y divide-border text-sm">
                    <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
                      <tr>
                        <th className="px-4 py-3">Section</th>
                        <th className="px-4 py-3">Class</th>
                        <th className="px-4 py-3">Class Teacher</th>
                        <th className="px-4 py-3">Capacity</th>
                        <th className="px-4 py-3">Subjects</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {sortedSections.map((sec) => {
                        const assigned = subjectsBySection.get(sec.id) ?? [];
                        return (
                          <tr key={sec.id} className="hover:bg-surface-page/50">
                            <td className="px-4 py-3 font-medium text-ink">{sec.displayName}</td>
                            <td className="px-4 py-3 text-ink-muted">
                              {classMap.get(sec.classId)?.name ?? sec.classId}
                            </td>
                            <td className="px-4 py-3 text-ink">
                              {sec.classTeacherId
                                ? (() => {
                                    const t = teacherMap.get(normalizeId(sec.classTeacherId));
                                    return t
                                      ? `${t.fullName} (${t.employeeId})`
                                      : sec.classTeacherId;
                                  })()
                                : '—'}
                            </td>
                            <td className="px-4 py-3 text-ink">{sec.capacity}</td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => setAssignModalSection(sec)}
                                className="inline-flex items-center gap-1 rounded-md bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary hover:opacity-80"
                              >
                                {assigned.length} {assigned.length === 1 ? 'subject' : 'subjects'} ·
                                Manage
                              </button>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => setSectionModal({ open: true, editing: sec })}
                                >
                                  Edit
                                </Button>
                                <Button
                                  variant="danger"
                                  size="sm"
                                  onClick={() =>
                                    setConfirmDelete({
                                      title: `Delete ${sec.displayName}?`,
                                      message:
                                        'This removes the section. Blocked if subjects are still assigned.',
                                      onConfirm: () => {
                                        deleteSectionMut.mutate(sec.id);
                                        setConfirmDelete(null);
                                      },
                                    })
                                  }
                                >
                                  Delete
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Tab 2: Sessions */}
      {tab === 'sessions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-ink-muted">
              Only one session can be marked current at a time.
            </p>
            <div className="flex items-center gap-2">
              <Link
                to="/admin/promotion"
                className="rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-page"
              >
                End-of-Session Promotion →
              </Link>
              <Button size="sm" onClick={() => setSessionModal({ open: true })}>
                + Add Session
              </Button>
            </div>
          </div>

          {sessions.length === 0 ? (
            <EmptyState
              title="No academic sessions"
              description="Create your first academic session (e.g. 2026-27)."
              action={{ label: '+ Add Session', onClick: () => setSessionModal({ open: true }) }}
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Session</th>
                    <th className="px-4 py-3">Dates</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-surface-page/50">
                      <td className="px-4 py-3 font-medium text-ink">
                        {s.name} {s.isCurrent && <Badge variant="success">Current</Badge>}
                      </td>
                      <td className="px-4 py-3 text-ink-muted">
                        {s.startDate} → {s.endDate}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={s.status === 'active' ? 'info' : 'neutral'}>
                          {s.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {!s.isCurrent && (
                            <Button
                              variant="secondary"
                              size="sm"
                              loading={setCurrentSessionMut.isPending}
                              onClick={() => setCurrentSessionMut.mutate(s.id)}
                            >
                              Set current
                            </Button>
                          )}
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSessionModal({ open: true, editing: s })}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={s.isCurrent}
                            onClick={() =>
                              setConfirmDelete({
                                title: `Delete session ${s.name}?`,
                                message:
                                  'Sessions with existing sections or marked as current cannot be deleted.',
                                onConfirm: () => {
                                  deleteSessionMut.mutate(s.id);
                                  setConfirmDelete(null);
                                },
                              })
                            }
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Classes */}
      {tab === 'classes' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-ink-muted">
              Permanent class levels. Deleting a class that has sections is blocked.
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                loading={seedClassesMut.isPending}
                onClick={() => seedClassesMut.mutate()}
              >
                Seed Playgroup–Grade 10
              </Button>
              <Button size="sm" onClick={() => setClassModal({ open: true })}>
                + Add Class
              </Button>
            </div>
          </div>

          {classes.length === 0 ? (
            <EmptyState
              title="No classes yet"
              description="Seed the standard Playgroup–Grade 10 classes or add custom classes."
              action={{
                label: 'Seed Playgroup–Grade 10',
                onClick: () => seedClassesMut.mutate(),
              }}
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Slug ID</th>
                    <th className="px-4 py-3">Electives</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {classes.map((c) => (
                    <tr key={c.id} className="hover:bg-surface-page/50">
                      <td className="px-4 py-3 text-ink-muted">{c.order}</td>
                      <td className="px-4 py-3 font-medium text-ink">{c.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-muted">{c.id}</td>
                      <td className="px-4 py-3">
                        {c.hasElectives ? (
                          <Badge variant="info">Has electives</Badge>
                        ) : (
                          <span className="text-xs text-ink-muted">Core only</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setClassModal({ open: true, editing: c })}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() =>
                              setConfirmDelete({
                                title: `Delete ${c.name}?`,
                                message:
                                  'Blocked automatically if any section exists for this class.',
                                onConfirm: () => {
                                  deleteClassMut.mutate(c.id);
                                  setConfirmDelete(null);
                                },
                              })
                            }
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Subject Catalogue */}
      {tab === 'subjects' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-ink-muted">
              Define subjects once, then assign them to sections.
            </p>
            <Button size="sm" onClick={() => setSubjectModal({ open: true })}>
              + Add Subject
            </Button>
          </div>

          {subjects.length === 0 ? (
            <EmptyState
              title="No subjects yet"
              description="Add subjects like Mathematics, English, Urdu, Physics, etc."
              action={{ label: '+ Add Subject', onClick: () => setSubjectModal({ open: true }) }}
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <table className="min-w-full divide-y divide-border text-sm">
                <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {subjects.map((subj) => (
                    <tr key={subj.id} className="hover:bg-surface-page/50">
                      <td className="px-4 py-3 font-mono text-xs font-medium text-ink">
                        {subj.code}
                      </td>
                      <td className="px-4 py-3 font-medium text-ink">{subj.name}</td>
                      <td className="px-4 py-3">
                        <Badge variant={subj.isElective ? 'warning' : 'neutral'}>
                          {subj.isElective ? 'Elective' : 'Core'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setSubjectModal({ open: true, editing: subj })}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() =>
                              setConfirmDelete({
                                title: `Delete ${subj.name}?`,
                                message: 'Blocked automatically if assigned to any section.',
                                onConfirm: () => {
                                  deleteSubjectMut.mutate(subj.id);
                                  setConfirmDelete(null);
                                },
                              })
                            }
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      <SessionModal
        open={sessionModal.open}
        editing={sessionModal.editing}
        onClose={() => setSessionModal({ open: false })}
      />

      <ClassModal
        open={classModal.open}
        editing={classModal.editing}
        nextOrder={classes.length + 1}
        onClose={() => setClassModal({ open: false })}
      />

      {currentSession && (
        <SectionModal
          open={sectionModal.open}
          editing={sectionModal.editing}
          sessionId={currentSession.id}
          classes={classes}
          teachers={activeTeachers}
          onClose={() => setSectionModal({ open: false })}
        />
      )}

      <SubjectModal
        open={subjectModal.open}
        editing={subjectModal.editing}
        onClose={() => setSubjectModal({ open: false })}
      />

      {assignModalSection && (
        <SectionSubjectsModal
          section={assignModalSection}
          subjects={subjects}
          teachers={activeTeachers}
          teacherMap={teacherMap}
          assigned={subjectsBySection.get(assignModalSection.id) ?? []}
          onClose={() => setAssignModalSection(null)}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          open
          title={confirmDelete.title}
          message={confirmDelete.message}
          confirmLabel="Delete"
          confirmVariant="danger"
          onConfirm={confirmDelete.onConfirm}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}

// ─── Sub-modals ───────────────────────────────────────────────────────────────

function SessionModal({
  open,
  editing,
  onClose,
}: {
  open: boolean;
  editing?: AcademicSession;
  onClose: () => void;
}) {
  const saveMut = useSaveSession();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SessionFormValues>({
    resolver: zodResolver(sessionSchema),
    defaultValues: {
      name: '2026-27',
      startDate: '2026-08-01',
      endDate: '2027-07-31',
      status: 'active',
    },
  });

  useEffect(() => {
    if (open) {
      reset(
        editing
          ? {
              name: editing.name,
              startDate: editing.startDate,
              endDate: editing.endDate,
              status: editing.status,
            }
          : { name: '2026-27', startDate: '2026-08-01', endDate: '2027-07-31', status: 'active' },
      );
    }
  }, [open, editing, reset]);

  function onSubmit(values: SessionFormValues) {
    saveMut.mutate({ values, existingId: editing?.id }, { onSuccess: () => onClose() });
  }

  return (
    <Modal open={open} title={editing ? 'Edit Session' : 'Add Session'} onClose={onClose}>
      <form id="session-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          label="Session Name"
          placeholder="2026-27"
          required
          error={errors.name?.message}
          {...register('name')}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Start Date"
            type="date"
            required
            error={errors.startDate?.message}
            {...register('startDate')}
          />
          <Input
            label="End Date"
            type="date"
            required
            error={errors.endDate?.message}
            {...register('endDate')}
          />
        </div>
        <div>
          <label htmlFor="session-status" className="mb-1 block text-sm font-medium text-ink">
            Status
          </label>
          <select
            id="session-status"
            className="block w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
            {...register('status')}
          >
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saveMut.isPending}>
            Save Session
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ClassModal({
  open,
  editing,
  nextOrder,
  onClose,
}: {
  open: boolean;
  editing?: SchoolClass;
  nextOrder: number;
  onClose: () => void;
}) {
  const saveMut = useSaveClass();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ClassFormValues>({
    resolver: zodResolver(classSchema),
    defaultValues: { name: '', order: nextOrder, hasElectives: false },
  });

  useEffect(() => {
    if (open) {
      reset(
        editing
          ? { name: editing.name, order: editing.order, hasElectives: editing.hasElectives }
          : { name: '', order: nextOrder, hasElectives: false },
      );
    }
  }, [open, editing, nextOrder, reset]);

  function onSubmit(values: ClassFormValues) {
    saveMut.mutate({ values, existingId: editing?.id }, { onSuccess: () => onClose() });
  }

  return (
    <Modal open={open} title={editing ? 'Edit Class' : 'Add Class'} onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          label="Class Name"
          placeholder="Grade 5"
          required
          error={errors.name?.message}
          {...register('name')}
        />
        <Input
          label="Display Order"
          type="number"
          required
          error={errors.order?.message}
          {...register('order', { valueAsNumber: true })}
        />
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" className="rounded border-border" {...register('hasElectives')} />
          Students choose elective subjects in this class
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saveMut.isPending}>
            Save Class
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function SectionModal({
  open,
  editing,
  sessionId,
  classes,
  teachers,
  onClose,
}: {
  open: boolean;
  editing?: Section;
  sessionId: string;
  classes: SchoolClass[];
  teachers: Teacher[];
  onClose: () => void;
}) {
  const saveMut = useSaveSection(sessionId);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SectionFormValues>({
    resolver: zodResolver(sectionSchema),
    defaultValues: {
      classId: classes[0]?.id ?? '',
      name: 'A',
      classTeacherId: '',
      capacity: 30,
    },
  });

  useEffect(() => {
    if (open) {
      reset(
        editing
          ? {
              classId: editing.classId,
              name: editing.name,
              classTeacherId: editing.classTeacherId ? normalizeId(editing.classTeacherId) : '',
              capacity: editing.capacity,
            }
          : {
              classId: classes[0]?.id ?? '',
              name: 'A',
              classTeacherId: '',
              capacity: 30,
            },
      );
    }
  }, [open, editing, classes, reset]);

  function onSubmit(values: SectionFormValues) {
    const cls = classes.find((c) => c.id === values.classId);
    saveMut.mutate(
      {
        className: cls?.name ?? values.classId,
        values,
        existingId: editing?.id,
      },
      { onSuccess: () => onClose() },
    );
  }

  return (
    <Modal open={open} title={editing ? 'Edit Section' : 'Add Section'} onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label htmlFor="section-class" className="mb-1 block text-sm font-medium text-ink">
            Class <span className="text-status-danger">*</span>
          </label>
          <select
            id="section-class"
            disabled={Boolean(editing)}
            className="block w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink disabled:bg-surface-page"
            {...register('classId')}
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {errors.classId && (
            <p className="mt-1 text-xs text-status-danger">{errors.classId.message}</p>
          )}
        </div>

        <Input
          label="Section Name"
          placeholder="A"
          required
          disabled={Boolean(editing)}
          error={errors.name?.message}
          {...register('name')}
        />

        <div>
          <label
            htmlFor="section-class-teacher"
            className="mb-1 block text-sm font-medium text-ink"
          >
            Class Teacher (optional)
          </label>
          <select
            id="section-class-teacher"
            className="block w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
            {...register('classTeacherId')}
          >
            <option value="">— No class teacher —</option>
            {editing?.classTeacherId &&
              !teachers.some((t) => t.id === normalizeId(editing.classTeacherId!)) && (
                <option value={normalizeId(editing.classTeacherId)}>
                  {editing.classTeacherId} (unmatched ID)
                </option>
              )}
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.fullName} ({t.employeeId})
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-ink-muted">
            The selected teacher can mark daily attendance for this section.
          </p>
          {errors.classTeacherId && (
            <p className="mt-1 text-xs text-status-danger">{errors.classTeacherId.message}</p>
          )}
        </div>

        <Input
          label="Capacity"
          type="number"
          required
          error={errors.capacity?.message}
          {...register('capacity', { valueAsNumber: true })}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saveMut.isPending}>
            Save Section
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function SubjectModal({
  open,
  editing,
  onClose,
}: {
  open: boolean;
  editing?: Subject;
  onClose: () => void;
}) {
  const saveMut = useSaveSubject();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SubjectFormValues>({
    resolver: zodResolver(subjectSchema),
    defaultValues: { name: '', code: '', isElective: false },
  });

  useEffect(() => {
    if (open) {
      reset(
        editing
          ? { name: editing.name, code: editing.code, isElective: editing.isElective }
          : { name: '', code: '', isElective: false },
      );
    }
  }, [open, editing, reset]);

  function onSubmit(values: SubjectFormValues) {
    saveMut.mutate({ values, existingId: editing?.id }, { onSuccess: () => onClose() });
  }

  return (
    <Modal open={open} title={editing ? 'Edit Subject' : 'Add Subject'} onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          label="Subject Name"
          placeholder="Mathematics"
          required
          error={errors.name?.message}
          {...register('name')}
        />
        <Input
          label="Subject Code"
          placeholder="MATH"
          required
          error={errors.code?.message}
          {...register('code')}
        />
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" className="rounded border-border" {...register('isElective')} />
          Elective subject (students opt in via enrollment)
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saveMut.isPending}>
            Save Subject
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function SectionSubjectsModal({
  section,
  subjects,
  teachers,
  teacherMap,
  assigned,
  onClose,
}: {
  section: Section;
  subjects: Subject[];
  teachers: Teacher[];
  teacherMap: Map<string, Teacher>;
  assigned: Array<{
    id: string;
    subjectId: string;
    subjectName: string;
    teacherId: string | null;
    isElective: boolean;
  }>;
  onClose: () => void;
}) {
  const assignMut = useAssignSectionSubject(section.sessionId);
  const removeMut = useRemoveSectionSubject(section.sessionId);

  const assignedIds = new Set(assigned.map((a) => a.subjectId));
  const availableSubjects = subjects.filter((s) => !assignedIds.has(s.id));

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SectionSubjectFormValues>({
    resolver: zodResolver(sectionSubjectSchema),
    defaultValues: { subjectId: availableSubjects[0]?.id ?? '', teacherId: '' },
  });

  useEffect(() => {
    reset({ subjectId: availableSubjects[0]?.id ?? '', teacherId: '' });
  }, [assigned.length]); // eslint-disable-line react-hooks/exhaustive-deps

  function onSubmit(values: SectionSubjectFormValues) {
    const subj = subjects.find((s) => s.id === values.subjectId);
    if (!subj) return;
    assignMut.mutate({ section, subject: subj, values });
  }

  return (
    <Modal open title={`Subjects · ${section.displayName}`} onClose={onClose}>
      <div className="space-y-4">
        {assigned.length === 0 ? (
          <p className="text-sm text-ink-muted">No subjects assigned to this section yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {assigned.map((item) => (
              <li key={item.id} className="flex items-center justify-between px-3 py-2 text-sm">
                <div>
                  <span className="font-medium text-ink">{item.subjectName}</span>
                  {item.isElective && (
                    <span className="ml-2 text-xs text-status-warning">(Elective)</span>
                  )}
                  {item.teacherId && (
                    <span className="ml-2 text-xs text-ink-muted">
                      ·{' '}
                      {(() => {
                        const t = teacherMap.get(normalizeId(item.teacherId));
                        return t ? `${t.fullName} (${t.employeeId})` : item.teacherId;
                      })()}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeMut.mutate(item.id)}
                  disabled={removeMut.isPending}
                  className="text-xs text-status-danger hover:underline"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}

        {availableSubjects.length > 0 ? (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 border-t border-border pt-3">
            <p className="text-xs font-medium uppercase text-ink-muted">Assign Subject</p>
            <div>
              <select
                className="block w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
                {...register('subjectId')}
              >
                {availableSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
              {errors.subjectId && (
                <p className="mt-1 text-xs text-status-danger">{errors.subjectId.message}</p>
              )}
            </div>
            <div>
              <label
                htmlFor="assign-subject-teacher"
                className="mb-1 block text-xs font-medium text-ink-muted"
              >
                Subject Teacher (optional)
              </label>
              <select
                id="assign-subject-teacher"
                className="block w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
                {...register('teacherId')}
              >
                <option value="">— Unassigned —</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName} ({t.employeeId})
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" size="sm" loading={assignMut.isPending} className="w-full">
              Assign to Section
            </Button>
          </form>
        ) : (
          <p className="border-t border-border pt-3 text-xs text-ink-muted">
            All subjects from the catalogue are assigned to this section.
          </p>
        )}
      </div>
    </Modal>
  );
}
