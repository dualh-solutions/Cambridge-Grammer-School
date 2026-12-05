import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { examFormSchema, type ExamFormValues } from '@shared/schemas/exams';
import type {
  Exam,
  ExamStatus,
  MarkEntry,
  MarksSheet,
  PublishedResult,
  SchoolClass,
  Section,
  SectionSubject,
  Teacher,
} from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../auth/useAuth';
import { useTeachers } from '../people/usePeopleQueries';
import {
  useClasses,
  useSchoolSettings,
  useSectionSubjects,
  useSections,
  useSessions,
} from '../setup/useSetupQueries';
import { ReportCardPrintModal } from './ReportCardPrint';
import {
  useDeleteExam,
  useExamMarks,
  useExamPublishedResults,
  useExamSectionRoster,
  useExams,
  usePublishExam,
  useSaveExam,
  useSaveMarksSheet,
  useSetExamStatus,
  useUnpublishExam,
} from './useExamsQueries';

function examStatusBadge(status: ExamStatus): 'neutral' | 'info' | 'warning' | 'success' {
  if (status === 'marking') return 'info';
  if (status === 'locked') return 'warning';
  if (status === 'published') return 'success';
  return 'neutral';
}

export function AdminExamsPage() {
  const { state } = useAuth();
  const actorUid = state.status === 'authenticated' ? state.user.uid : 'admin';

  const schoolQuery = useSchoolSettings();
  const sessionsQuery = useSessions();
  const classesQuery = useClasses();
  const teachersQuery = useTeachers();

  const [selectedSessionId, setSelectedSessionId] = useState('');
  const sessions = useMemo(() => sessionsQuery.data ?? [], [sessionsQuery.data]);
  const currentSession = sessions.find((s) => s.isCurrent) ?? sessions[0];
  const effectiveSessionId =
    selectedSessionId || schoolQuery.data?.currentSessionId || currentSession?.id || '';

  const examsQuery = useExams(effectiveSessionId);
  const sectionsQuery = useSections(effectiveSessionId);
  const sectionSubjectsQuery = useSectionSubjects(effectiveSessionId);

  const [selectedExamId, setSelectedExamId] = useState('');
  const exams = useMemo(() => examsQuery.data ?? [], [examsQuery.data]);
  const selectedExam = exams.find((e) => e.id === selectedExamId) ?? exams[0] ?? null;

  const examMarksQuery = useExamMarks(selectedExam?.id ?? '');
  const publishedQuery = useExamPublishedResults(
    selectedExam?.id ?? '',
    selectedExam?.status === 'published',
  );

  const [viewTab, setViewTab] = useState<'tracker' | 'results'>('tracker');
  const [examModal, setExamModal] = useState<{ open: boolean; editing?: Exam }>({ open: false });
  const [confirmUnpublish, setConfirmUnpublish] = useState<Exam | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Exam | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    exam: Exam;
    section: Section;
    subject: SectionSubject;
    sheet?: MarksSheet;
  } | null>(null);
  const [printingResult, setPrintingResult] = useState<PublishedResult | null>(null);

  const setStatusMut = useSetExamStatus(effectiveSessionId);
  const publishMut = usePublishExam(effectiveSessionId);
  const unpublishMut = useUnpublishExam(effectiveSessionId);
  const deleteMut = useDeleteExam(effectiveSessionId);

  useEffect(() => {
    setViewTab(selectedExam?.status === 'published' ? 'results' : 'tracker');
  }, [selectedExam?.id, selectedExam?.status]);

  const classes = useMemo(() => classesQuery.data ?? [], [classesQuery.data]);
  const sections = useMemo(() => sectionsQuery.data ?? [], [sectionsQuery.data]);
  const sectionSubjects = useMemo(
    () => sectionSubjectsQuery.data ?? [],
    [sectionSubjectsQuery.data],
  );
  const teachers = useMemo(() => teachersQuery.data ?? [], [teachersQuery.data]);
  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);

  if (schoolQuery.isLoading || sessionsQuery.isLoading || classesQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 rounded bg-border/60" />
        <SkeletonRows rows={6} />
      </div>
    );
  }

  if (schoolQuery.isError || sessionsQuery.isError || classesQuery.isError || examsQuery.isError) {
    const err = schoolQuery.error ?? sessionsQuery.error ?? classesQuery.error ?? examsQuery.error;
    return (
      <ErrorState
        message="Could not load exams and grading configuration."
        code={err instanceof Error ? err.message : undefined}
        onRetry={() => {
          void schoolQuery.refetch();
          void sessionsQuery.refetch();
          void classesQuery.refetch();
          void examsQuery.refetch();
        }}
      />
    );
  }

  const school = schoolQuery.data!;
  const marksList = examMarksQuery.data ?? [];
  const marksMap = new Map(marksList.map((m) => [`${m.sectionId}_${m.subjectId}`, m]));

  // Completion tracker rows for the selected exam
  const trackerRows: Array<{
    section: Section;
    subject: SectionSubject;
    sheet?: MarksSheet;
    teacher?: Teacher;
  }> = [];

  if (selectedExam) {
    const examClassSet = new Set(selectedExam.classIds);
    const examSections = sections
      .filter((s) => examClassSet.has(s.classId))
      .sort((a, b) => {
        const ordA = classMap.get(a.classId)?.order ?? 999;
        const ordB = classMap.get(b.classId)?.order ?? 999;
        return ordA - ordB || a.name.localeCompare(b.name);
      });

    for (const sec of examSections) {
      const subs = sectionSubjects
        .filter((ss) => ss.sectionId === sec.id)
        .sort((a, b) => a.subjectName.localeCompare(b.subjectName));
      for (const ss of subs) {
        trackerRows.push({
          section: sec,
          subject: ss,
          sheet: marksMap.get(`${sec.id}_${ss.subjectId}`),
          teacher: ss.teacherId ? teacherMap.get(ss.teacherId) : undefined,
        });
      }
    }
  }

  const submittedCount = trackerRows.filter((r) => r.sheet?.status === 'submitted').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink">Exams & Results</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Create exams, open marks entry, review completion, and publish report cards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={effectiveSessionId}
            onChange={(e) => {
              setSelectedSessionId(e.target.value);
              setSelectedExamId('');
            }}
            className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-ink"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.isCurrent ? '(Current)' : ''}
              </option>
            ))}
          </select>

          <Button
            size="sm"
            disabled={!effectiveSessionId}
            onClick={() => setExamModal({ open: true })}
          >
            + Add Exam
          </Button>
        </div>
      </div>

      {/* Exams list */}
      {examsQuery.isLoading ? (
        <SkeletonRows rows={4} />
      ) : exams.length === 0 ? (
        <EmptyState
          title="No exams created yet"
          description="Create your first exam (e.g. Term 1) and select the classes taking it."
          action={{ label: '+ Add Exam', onClick: () => setExamModal({ open: true }) }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {exams.map((exam) => {
            const active = selectedExam?.id === exam.id;
            return (
              <div
                key={exam.id}
                onClick={() => setSelectedExamId(exam.id)}
                className={`cursor-pointer rounded-lg border p-4 transition-colors ${
                  active
                    ? 'border-primary bg-primary-soft/40'
                    : 'border-border bg-surface hover:bg-surface-page/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold text-ink">{exam.name}</h2>
                  <Badge variant={examStatusBadge(exam.status)}>{exam.status}</Badge>
                </div>
                <p className="mt-1 text-xs text-ink-muted">
                  {exam.startDate} → {exam.endDate} · Max {exam.defaultMaxMarks}
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Classes: {exam.classIds.map((cid) => classMap.get(cid)?.name ?? cid).join(', ')}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected exam workspace */}
      {selectedExam && (
        <div className="space-y-4 rounded-lg border border-border bg-surface p-4">
          {/* Workflow header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-ink">{selectedExam.name}</h2>
                <Badge variant={examStatusBadge(selectedExam.status)}>{selectedExam.status}</Badge>
              </div>
              <p className="text-xs text-ink-muted">
                Marks completion: <strong>{submittedCount}</strong> / {trackerRows.length} sheet(s)
                submitted
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {selectedExam.status === 'draft' && (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setExamModal({ open: true, editing: selectedExam })}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    loading={setStatusMut.isPending}
                    onClick={() =>
                      setStatusMut.mutate({ examId: selectedExam.id, status: 'marking' })
                    }
                  >
                    Open Marking
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setConfirmDelete(selectedExam)}>
                    Delete
                  </Button>
                </>
              )}

              {selectedExam.status === 'marking' && (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={setStatusMut.isPending}
                    onClick={() =>
                      setStatusMut.mutate({ examId: selectedExam.id, status: 'draft' })
                    }
                  >
                    Back to Draft
                  </Button>
                  <Button
                    size="sm"
                    loading={setStatusMut.isPending}
                    onClick={() =>
                      setStatusMut.mutate({ examId: selectedExam.id, status: 'locked' })
                    }
                  >
                    Lock Exam
                  </Button>
                </>
              )}

              {selectedExam.status === 'locked' && (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={setStatusMut.isPending}
                    onClick={() =>
                      setStatusMut.mutate({ examId: selectedExam.id, status: 'marking' })
                    }
                  >
                    Reopen Marking
                  </Button>
                  <Button
                    size="sm"
                    loading={publishMut.isPending}
                    onClick={() => publishMut.mutate(selectedExam.id)}
                  >
                    Publish Results
                  </Button>
                </>
              )}

              {selectedExam.status === 'published' && (
                <Button
                  size="sm"
                  variant="danger"
                  loading={unpublishMut.isPending}
                  onClick={() => setConfirmUnpublish(selectedExam)}
                >
                  Unpublish Results
                </Button>
              )}
            </div>
          </div>

          {/* Sub-tabs */}
          <div className="flex gap-3 border-b border-border">
            <button
              type="button"
              onClick={() => setViewTab('tracker')}
              className={`border-b-2 px-2 py-2 text-sm font-medium ${
                viewTab === 'tracker'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              Marks Completion ({submittedCount}/{trackerRows.length})
            </button>
            <button
              type="button"
              onClick={() => setViewTab('results')}
              className={`border-b-2 px-2 py-2 text-sm font-medium ${
                viewTab === 'results'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              Published Results
            </button>
          </div>

          {viewTab === 'tracker' && (
            <>
              {trackerRows.length === 0 ? (
                <EmptyState
                  title="No section subjects assigned"
                  description="Assign subjects to sections of the selected classes in Classes & Sessions."
                />
              ) : (
                <div className="overflow-x-auto rounded border border-border">
                  <table className="min-w-full divide-y divide-border text-sm">
                    <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
                      <tr>
                        <th className="px-4 py-2.5">Section</th>
                        <th className="px-4 py-2.5">Subject</th>
                        <th className="px-4 py-2.5">Teacher</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {trackerRows.map((row) => (
                        <tr key={`${row.section.id}_${row.subject.subjectId}`}>
                          <td className="px-4 py-2.5 font-medium text-ink">
                            {row.section.displayName}
                          </td>
                          <td className="px-4 py-2.5 text-ink">
                            {row.subject.subjectName}
                            {row.subject.isElective && (
                              <span className="ml-1.5 text-xs text-status-warning">(Elective)</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-ink-muted">
                            {row.teacher
                              ? `${row.teacher.fullName} (${row.teacher.employeeId})`
                              : row.subject.teacherId || 'Unassigned'}
                          </td>
                          <td className="px-4 py-2.5">
                            {row.sheet ? (
                              <Badge
                                variant={row.sheet.status === 'submitted' ? 'success' : 'warning'}
                              >
                                {row.sheet.status} ({Object.keys(row.sheet.records).length})
                              </Badge>
                            ) : (
                              <Badge variant="neutral">Not started</Badge>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                setReviewTarget({
                                  exam: selectedExam,
                                  section: row.section,
                                  subject: row.subject,
                                  sheet: row.sheet,
                                })
                              }
                            >
                              {selectedExam.status === 'published' ? 'View' : 'Review / Edit'}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {viewTab === 'results' && (
            <>
              {selectedExam.status !== 'published' ? (
                <EmptyState
                  title="Results not published yet"
                  description='Lock the exam after reviewing marks, then click "Publish Results" to compute grades and positions.'
                />
              ) : publishedQuery.isLoading ? (
                <SkeletonRows rows={6} />
              ) : (publishedQuery.data ?? []).length === 0 ? (
                <EmptyState
                  title="No published results"
                  description="No active enrolled students were found for this exam's classes."
                />
              ) : (
                <div className="overflow-x-auto rounded border border-border">
                  <table className="min-w-full divide-y divide-border text-sm">
                    <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
                      <tr>
                        <th className="px-4 py-2.5">Pos</th>
                        <th className="px-4 py-2.5">Student</th>
                        <th className="px-4 py-2.5">Section</th>
                        <th className="px-4 py-2.5 text-right">Marks</th>
                        <th className="px-4 py-2.5 text-right">%</th>
                        <th className="px-4 py-2.5">Grade</th>
                        <th className="px-4 py-2.5 text-right">Report Card</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {(publishedQuery.data ?? []).map((res) => (
                        <tr key={res.id}>
                          <td className="px-4 py-2.5 font-mono font-bold text-primary">
                            #{res.position}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-ink">{res.studentName}</div>
                            <div className="font-mono text-xs text-ink-muted">
                              {res.admissionNo}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-ink-muted">{res.sectionName}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {res.obtainedTotal} / {res.maxTotal}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            {res.percentage}%
                          </td>
                          <td className="px-4 py-2.5 font-semibold">{res.grade}</td>
                          <td className="px-4 py-2.5 text-right">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setPrintingResult(res)}
                            >
                              Print Card
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Create/Edit Exam Modal */}
      {effectiveSessionId && (
        <ExamFormModal
          open={examModal.open}
          sessionId={effectiveSessionId}
          classes={classes}
          editing={examModal.editing}
          onClose={() => setExamModal({ open: false })}
        />
      )}

      {/* Review / Edit Marks Sheet Modal */}
      {reviewTarget && (
        <AdminReviewMarksModal
          exam={reviewTarget.exam}
          section={reviewTarget.section}
          subject={reviewTarget.subject}
          sheet={reviewTarget.sheet}
          actorUid={actorUid}
          onClose={() => setReviewTarget(null)}
        />
      )}

      {printingResult && (
        <ReportCardPrintModal
          result={printingResult}
          school={school}
          onClose={() => setPrintingResult(null)}
        />
      )}

      {confirmUnpublish && (
        <ConfirmDialog
          open
          title={`Unpublish ${confirmUnpublish.name}?`}
          message="Published results will immediately disappear from student portals and the exam will return to locked status."
          confirmLabel="Unpublish"
          loading={unpublishMut.isPending}
          onConfirm={() => {
            unpublishMut.mutate(confirmUnpublish.id, {
              onSettled: () => setConfirmUnpublish(null),
            });
          }}
          onCancel={() => setConfirmUnpublish(null)}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          open
          title={`Delete ${confirmDelete.name}?`}
          message="This removes the exam definition. Blocked automatically if any marks have been entered."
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

function ExamFormModal({
  open,
  sessionId,
  classes,
  editing,
  onClose,
}: {
  open: boolean;
  sessionId: string;
  classes: SchoolClass[];
  editing?: Exam;
  onClose: () => void;
}) {
  const saveMut = useSaveExam(sessionId);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<ExamFormValues>({
    resolver: zodResolver(examFormSchema),
    defaultValues: {
      sessionId,
      name: '',
      classIds: [],
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date().toISOString().slice(0, 10),
      defaultMaxMarks: 100,
    },
  });

  useEffect(() => {
    if (open) {
      reset(
        editing
          ? {
              sessionId,
              name: editing.name,
              classIds: editing.classIds,
              startDate: editing.startDate,
              endDate: editing.endDate,
              defaultMaxMarks: editing.defaultMaxMarks,
            }
          : {
              sessionId,
              name: '',
              classIds: classes.map((c) => c.id),
              startDate: new Date().toISOString().slice(0, 10),
              endDate: new Date().toISOString().slice(0, 10),
              defaultMaxMarks: 100,
            },
      );
    }
  }, [open, editing, sessionId, classes, reset]);

  const selectedClassIds = watch('classIds');

  function toggleClass(id: string) {
    const set = new Set(selectedClassIds);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    setValue('classIds', Array.from(set), { shouldValidate: true });
  }

  function onSubmit(values: ExamFormValues) {
    saveMut.mutate({ values, existingId: editing?.id }, { onSuccess: () => onClose() });
  }

  return (
    <Modal open={open} title={editing ? 'Edit Exam' : 'Create Exam'} onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          label="Exam Name"
          placeholder="Term 1"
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

        <Input
          label="Default Max Marks"
          type="number"
          required
          error={errors.defaultMaxMarks?.message}
          {...register('defaultMaxMarks', { valueAsNumber: true })}
        />

        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">
            Classes Included <span className="text-status-danger">*</span>
          </label>
          <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto rounded border border-border p-2.5 text-xs">
            {classes.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-ink">
                <input
                  type="checkbox"
                  checked={selectedClassIds.includes(c.id)}
                  onChange={() => toggleClass(c.id)}
                />
                {c.name}
              </label>
            ))}
          </div>
          {errors.classIds && (
            <p className="mt-1 text-xs text-status-danger">{errors.classIds.message}</p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saveMut.isPending}>
            Save Exam
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function AdminReviewMarksModal({
  exam,
  section,
  subject,
  sheet,
  actorUid,
  onClose,
}: {
  exam: Exam;
  section: Section;
  subject: SectionSubject;
  sheet?: MarksSheet;
  actorUid: string;
  onClose: () => void;
}) {
  const rosterQuery = useExamSectionRoster(section.id, exam.sessionId);
  const saveMut = useSaveMarksSheet();

  const roster = useMemo(
    () =>
      (rosterQuery.data ?? []).filter(
        (e) => !subject.isElective || e.electiveSubjectIds.includes(subject.subjectId),
      ),
    [rosterQuery.data, subject],
  );

  const [maxMarks, setMaxMarks] = useState(sheet?.maxMarks ?? exam.defaultMaxMarks);
  const [records, setRecords] = useState<Record<string, MarkEntry>>(sheet?.records ?? {});

  const readOnly = exam.status === 'published';

  async function handleSave(status: 'draft' | 'submitted') {
    await saveMut.mutateAsync({
      input: {
        examId: exam.id,
        sectionId: section.id,
        subjectId: subject.subjectId,
        sessionId: exam.sessionId,
        maxMarks,
        status,
        records,
      },
      enteredBy: actorUid,
    });
    onClose();
  }

  return (
    <Modal open title={`${section.displayName} · ${subject.subjectName}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span>Exam: {exam.name}</span>
          <label className="flex items-center gap-2">
            Max Marks:
            <input
              type="number"
              min={1}
              max={1000}
              disabled={readOnly}
              value={maxMarks}
              onChange={(e) => setMaxMarks(Math.max(1, Math.round(Number(e.target.value) || 100)))}
              className="w-20 rounded border border-border px-2 py-1 text-right font-mono text-ink"
            />
          </label>
        </div>

        {rosterQuery.isLoading ? (
          <SkeletonRows rows={4} />
        ) : roster.length === 0 ? (
          <p className="text-xs text-ink-muted">No eligible students enrolled for this subject.</p>
        ) : (
          <div className="max-h-72 overflow-y-auto rounded border border-border">
            <table className="min-w-full divide-y divide-border text-xs">
              <thead className="bg-surface-page text-left uppercase text-ink-muted">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Student</th>
                  <th className="px-3 py-2 text-center">Absent</th>
                  <th className="px-3 py-2 text-right">Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {roster.map((e, idx) => {
                  const entry = records[e.studentId] ?? {};
                  return (
                    <tr key={e.studentId}>
                      <td className="px-3 py-1.5 text-ink-muted">{e.rollNo ?? idx + 1}</td>
                      <td className="px-3 py-1.5 font-medium text-ink">{e.studentName}</td>
                      <td className="px-3 py-1.5 text-center">
                        <input
                          type="checkbox"
                          disabled={readOnly}
                          checked={Boolean(entry.absent)}
                          onChange={(ev) =>
                            setRecords((prev) => ({
                              ...prev,
                              [e.studentId]: ev.target.checked ? { absent: true } : { marks: 0 },
                            }))
                          }
                        />
                      </td>
                      <td className="px-3 py-1.5 text-right">
                        <input
                          type="number"
                          min={0}
                          max={maxMarks}
                          disabled={readOnly || Boolean(entry.absent)}
                          value={entry.absent ? '' : (entry.marks ?? '')}
                          onChange={(ev) => {
                            const val =
                              ev.target.value === '' ? undefined : Number(ev.target.value);
                            setRecords((prev) => ({
                              ...prev,
                              [e.studentId]: val !== undefined ? { marks: val } : {},
                            }));
                          }}
                          className="w-20 rounded border border-border px-2 py-1 text-right font-mono disabled:bg-surface-page"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {!readOnly && roster.length > 0 && (
            <Button loading={saveMut.isPending} onClick={() => void handleSave('submitted')}>
              Save Changes
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
