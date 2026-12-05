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
import { Check, ClipboardList, Lock, Plus, Printer, Send } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Avatar, Card, CardBody, PageHeader, ProgressBar } from '../../components/ui/Card';
import { TableWrapper, Tabs, TBody, TD, TH, THead, TR } from '../../components/ui/DataTable';
import { Select } from '../../components/ui/FormControls';
import { Input } from '../../components/ui/Input';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { SkeletonRows, TableSkeleton } from '../../components/ui/Skeleton';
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
        <TableSkeleton rows={6} />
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
  const completionPct =
    trackerRows.length > 0 ? Math.round((submittedCount / trackerRows.length) * 100) : 0;
  const lifecycleSteps: Array<{ key: ExamStatus; label: string }> = [
    { key: 'draft', label: 'Draft' },
    { key: 'marking', label: 'Marking' },
    { key: 'locked', label: 'Locked' },
    { key: 'published', label: 'Published' },
  ];
  const currentStepIdx = selectedExam
    ? lifecycleSteps.findIndex((s) => s.key === selectedExam.status)
    : -1;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Exams & results"
        description="Create exams, open marks entry, review completion, and publish report cards."
        actions={
          <>
            <div className="w-48">
              <Select
                aria-label="Academic session"
                compact
                value={effectiveSessionId}
                onChange={(e) => {
                  setSelectedSessionId(e.target.value);
                  setSelectedExamId('');
                }}
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.isCurrent ? '(Current)' : ''}
                  </option>
                ))}
              </Select>
            </div>

            <Button
              size="sm"
              disabled={!effectiveSessionId}
              onClick={() => setExamModal({ open: true })}
            >
              <Plus className="h-4 w-4" />
              Add exam
            </Button>
          </>
        }
      />

      {/* Exams list */}
      {examsQuery.isLoading ? (
        <TableSkeleton rows={4} />
      ) : exams.length === 0 ? (
        <EmptyState
          title="No exams created yet"
          description="Create your first exam (e.g. Term 1) and select the classes taking it."
          action={{ label: 'Add exam', onClick: () => setExamModal({ open: true }) }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {exams.map((exam) => {
            const active = selectedExam?.id === exam.id;
            return (
              <button
                key={exam.id}
                type="button"
                onClick={() => setSelectedExamId(exam.id)}
                className="w-full text-left"
              >
                <Card
                  variant="interactive"
                  className={
                    active ? 'border-primary bg-primary-50/40 ring-1 ring-primary' : undefined
                  }
                >
                  <CardBody className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold text-ink">{exam.name}</h2>
                      <Badge variant={examStatusBadge(exam.status)} dot>
                        {exam.status}
                      </Badge>
                    </div>
                    <p className="text-xs tabular-nums text-ink-muted">
                      {exam.startDate} → {exam.endDate} · Max {exam.defaultMaxMarks}
                    </p>
                    <p className="text-xs text-ink-muted">
                      Classes:{' '}
                      {exam.classIds.map((cid) => classMap.get(cid)?.name ?? cid).join(', ')}
                    </p>
                  </CardBody>
                </Card>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected exam workspace */}
      {selectedExam && (
        <Card>
          <CardBody className="space-y-5">
            {/* 4-step lifecycle stepper */}
            <ol className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-surface-page p-3 sm:grid-cols-4">
              {lifecycleSteps.map((step, idx) => {
                const done =
                  currentStepIdx > idx || (step.key === 'published' && currentStepIdx === 3);
                const current = currentStepIdx === idx && step.key !== 'published';
                return (
                  <li key={step.key} className="flex items-center gap-2">
                    <span
                      className={[
                        'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums',
                        done
                          ? 'bg-status-success text-white'
                          : current
                            ? 'bg-primary text-white ring-2 ring-accent-500 ring-offset-2 ring-offset-surface-page'
                            : 'border border-border bg-surface text-ink-muted',
                      ].join(' ')}
                    >
                      {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        done || current ? 'text-ink' : 'text-ink-muted'
                      }`}
                    >
                      {step.label}
                    </span>
                  </li>
                );
              })}
            </ol>

            {/* Workflow header */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
              <div className="min-w-[220px] flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold text-ink">{selectedExam.name}</h2>
                  <Badge variant={examStatusBadge(selectedExam.status)} dot>
                    {selectedExam.status}
                  </Badge>
                </div>
                <div className="max-w-sm space-y-1">
                  <div className="flex justify-between text-xs text-ink-muted tabular-nums">
                    <span>
                      Marks completion: <strong className="text-ink">{submittedCount}</strong> /{' '}
                      {trackerRows.length} sheet(s) submitted
                    </span>
                    <span>{completionPct}%</span>
                  </div>
                  <ProgressBar
                    value={completionPct}
                    tone={completionPct === 100 ? 'success' : 'brand'}
                  />
                </div>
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
                      <ClipboardList className="h-4 w-4" />
                      Open marking
                    </Button>
                    <Button
                      size="sm"
                      variant="danger-outline"
                      onClick={() => setConfirmDelete(selectedExam)}
                    >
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
                      Back to draft
                    </Button>
                    <Button
                      size="sm"
                      loading={setStatusMut.isPending}
                      onClick={() =>
                        setStatusMut.mutate({ examId: selectedExam.id, status: 'locked' })
                      }
                    >
                      <Lock className="h-4 w-4" />
                      Lock exam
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
                      Reopen marking
                    </Button>
                    <Button
                      size="sm"
                      loading={publishMut.isPending}
                      onClick={() => publishMut.mutate(selectedExam.id)}
                    >
                      <Send className="h-4 w-4" />
                      Publish results
                    </Button>
                  </>
                )}

                {selectedExam.status === 'published' && (
                  <Button
                    size="sm"
                    variant="danger-outline"
                    loading={unpublishMut.isPending}
                    onClick={() => setConfirmUnpublish(selectedExam)}
                  >
                    Unpublish results
                  </Button>
                )}
              </div>
            </div>

            <Tabs
              tabs={[
                { id: 'tracker', label: 'Marks completion', count: trackerRows.length },
                { id: 'results', label: 'Published results' },
              ]}
              active={viewTab}
              onChange={setViewTab}
              aria-label="Exam views"
            />

            {viewTab === 'tracker' && (
              <>
                {trackerRows.length === 0 ? (
                  <EmptyState
                    title="No section subjects assigned"
                    description="Assign subjects to sections of the selected classes in Classes & Sessions."
                  />
                ) : (
                  <TableWrapper>
                    <THead>
                      <tr>
                        <TH>Section</TH>
                        <TH>Subject</TH>
                        <TH>Teacher</TH>
                        <TH>Status</TH>
                        <TH align="right">Action</TH>
                      </tr>
                    </THead>
                    <TBody>
                      {trackerRows.map((row) => (
                        <TR key={`${row.section.id}_${row.subject.subjectId}`}>
                          <TD className="font-medium text-ink">{row.section.displayName}</TD>
                          <TD className="text-ink">
                            {row.subject.subjectName}
                            {row.subject.isElective && (
                              <span className="ml-1.5 text-xs text-status-warning">(Elective)</span>
                            )}
                          </TD>
                          <TD className="text-xs text-ink-muted">
                            {row.teacher
                              ? `${row.teacher.fullName} (${row.teacher.employeeId})`
                              : row.subject.teacherId || 'Unassigned'}
                          </TD>
                          <TD>
                            {row.sheet ? (
                              <Badge
                                variant={row.sheet.status === 'submitted' ? 'success' : 'warning'}
                                dot
                              >
                                {row.sheet.status} ({Object.keys(row.sheet.records).length})
                              </Badge>
                            ) : (
                              <Badge variant="neutral">Not started</Badge>
                            )}
                          </TD>
                          <TD align="right">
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
                          </TD>
                        </TR>
                      ))}
                    </TBody>
                  </TableWrapper>
                )}
              </>
            )}

            {viewTab === 'results' && (
              <>
                {selectedExam.status !== 'published' ? (
                  <EmptyState
                    title="Results not published yet"
                    description='Lock the exam after reviewing marks, then click "Publish results" to compute grades and positions.'
                  />
                ) : publishedQuery.isLoading ? (
                  <TableSkeleton rows={6} />
                ) : (publishedQuery.data ?? []).length === 0 ? (
                  <EmptyState
                    title="No published results"
                    description="No active enrolled students were found for this exam's classes."
                  />
                ) : (
                  <TableWrapper>
                    <THead>
                      <tr>
                        <TH>Pos</TH>
                        <TH>Student</TH>
                        <TH>Section</TH>
                        <TH align="right">Marks</TH>
                        <TH align="right">%</TH>
                        <TH>Grade</TH>
                        <TH align="right">Report card</TH>
                      </tr>
                    </THead>
                    <TBody>
                      {(publishedQuery.data ?? []).map((res) => (
                        <TR key={res.id}>
                          <TD className="font-mono font-bold tabular-nums text-primary">
                            #{res.position}
                          </TD>
                          <TD>
                            <div className="flex items-center gap-2.5">
                              <Avatar name={res.studentName} size={28} />
                              <div>
                                <div className="font-medium text-ink">{res.studentName}</div>
                                <div className="font-mono text-xs text-ink-muted">
                                  {res.admissionNo}
                                </div>
                              </div>
                            </div>
                          </TD>
                          <TD className="text-ink-muted">{res.sectionName}</TD>
                          <TD align="right" numeric>
                            {res.obtainedTotal} / {res.maxTotal}
                          </TD>
                          <TD align="right" numeric>
                            {res.percentage}%
                          </TD>
                          <TD>
                            <Badge variant="brand">{res.grade}</Badge>
                          </TD>
                          <TD align="right">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setPrintingResult(res)}
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Print card
                            </Button>
                          </TD>
                        </TR>
                      ))}
                    </TBody>
                  </TableWrapper>
                )}
              </>
            )}
          </CardBody>
        </Card>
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
