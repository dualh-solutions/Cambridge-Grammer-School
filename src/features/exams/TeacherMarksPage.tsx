import { useEffect, useMemo, useRef, useState } from 'react';
import type { MarkEntry } from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, PageHeader, ProgressBar } from '../../components/ui/Card';
import { TD, TH, THead, TR, TBody, TableWrapper } from '../../components/ui/DataTable';
import { Select, Switch } from '../../components/ui/FormControls';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../auth/useAuth';
import { useSchoolSettings, useSections } from '../setup/useSetupQueries';
import {
  useExamSectionRoster,
  useExams,
  useMarksSheet,
  useSaveMarksSheet,
  useTeacherSectionSubjects,
} from '../exams/useExamsQueries';

export function TeacherMarksPage() {
  const { state } = useAuth();
  const teacherId = state.status === 'authenticated' ? (state.user.entityId ?? '') : '';

  const schoolQuery = useSchoolSettings();
  const sessionId = schoolQuery.data?.currentSessionId ?? '';

  const examsQuery = useExams(sessionId);
  const sectionsQuery = useSections(sessionId);
  const assignedQuery = useTeacherSectionSubjects(sessionId, teacherId);

  const [selectedExamId, setSelectedExamId] = useState('');
  const [selectedAssignmentId, setSelectedAssignmentId] = useState('');

  const exams = useMemo(() => examsQuery.data ?? [], [examsQuery.data]);
  const sections = useMemo(() => sectionsQuery.data ?? [], [sectionsQuery.data]);
  const assignments = useMemo(() => assignedQuery.data ?? [], [assignedQuery.data]);

  const sectionMap = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);

  const selectedExam = useMemo(() => {
    if (selectedExamId) return exams.find((e) => e.id === selectedExamId) ?? null;
    return exams.find((e) => e.status === 'marking') ?? exams[0] ?? null;
  }, [exams, selectedExamId]);

  const examAssignments = useMemo(() => {
    if (!selectedExam) return [];
    const allowedClasses = new Set(selectedExam.classIds);
    return assignments.filter((a) => allowedClasses.has(a.classId));
  }, [assignments, selectedExam]);

  const selectedAssignment = useMemo(
    () => examAssignments.find((a) => a.id === selectedAssignmentId) ?? examAssignments[0] ?? null,
    [examAssignments, selectedAssignmentId],
  );

  const rosterQuery = useExamSectionRoster(selectedAssignment?.sectionId ?? '', sessionId);
  const sheetQuery = useMarksSheet(
    selectedExam?.id ?? '',
    selectedAssignment?.sectionId ?? '',
    selectedAssignment?.subjectId ?? '',
  );
  const saveMut = useSaveMarksSheet();

  const roster = useMemo(() => {
    const raw = rosterQuery.data ?? [];
    if (!selectedAssignment?.isElective) return raw;
    return raw.filter((e) => e.electiveSubjectIds.includes(selectedAssignment.subjectId));
  }, [rosterQuery.data, selectedAssignment]);

  const [maxMarks, setMaxMarks] = useState(100);
  const [records, setRecords] = useState<Record<string, MarkEntry>>({});
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (sheetQuery.data) {
      setMaxMarks(sheetQuery.data.maxMarks);
      setRecords(sheetQuery.data.records ?? {});
    } else if (selectedExam) {
      setMaxMarks(selectedExam.defaultMaxMarks);
      setRecords({});
    }
  }, [sheetQuery.data, selectedExam, selectedAssignment?.id]);

  if (schoolQuery.isLoading || examsQuery.isLoading || assignedQuery.isLoading) {
    return <SkeletonRows rows={6} />;
  }

  if (schoolQuery.isError || examsQuery.isError || assignedQuery.isError) {
    const err = schoolQuery.error ?? examsQuery.error ?? assignedQuery.error;
    return (
      <ErrorState
        message="Could not load exams or subject assignments."
        code={err instanceof Error ? err.message : undefined}
        onRetry={() => {
          void schoolQuery.refetch();
          void examsQuery.refetch();
          void assignedQuery.refetch();
        }}
      />
    );
  }

  if (assignments.length === 0) {
    return (
      <EmptyState
        title="No subjects assigned"
        description="You are not assigned to teach any subjects in the current session."
      />
    );
  }

  if (exams.length === 0) {
    return (
      <EmptyState
        title="No exams available"
        description="No exams have been created for this session yet."
      />
    );
  }

  const canEdit = selectedExam?.status === 'marking';

  const invalidStudents = roster.filter((e) => {
    const rec = records[e.studentId];
    if (!rec || rec.absent) return false;
    return typeof rec.marks === 'number' && (rec.marks < 0 || rec.marks > maxMarks);
  });

  const missingStudents = roster.filter((e) => {
    const rec = records[e.studentId];
    return !rec || (!rec.absent && typeof rec.marks !== 'number');
  });

  const enteredCount = roster.length - missingStudents.length;
  const progressPct = roster.length > 0 ? Math.round((enteredCount / roster.length) * 100) : 0;

  async function save(status: 'draft' | 'submitted') {
    if (!selectedExam || !selectedAssignment || !teacherId) return;
    const cleanRecords: Record<string, MarkEntry> = {};
    for (const e of roster) {
      const rec = records[e.studentId];
      if (!rec) continue;
      if (rec.absent) {
        cleanRecords[e.studentId] = { absent: true };
      } else if (typeof rec.marks === 'number' && !Number.isNaN(rec.marks)) {
        cleanRecords[e.studentId] = { marks: rec.marks };
      }
    }

    await saveMut.mutateAsync({
      input: {
        examId: selectedExam.id,
        sectionId: selectedAssignment.sectionId,
        subjectId: selectedAssignment.subjectId,
        sessionId,
        maxMarks,
        status,
        records: cleanRecords,
      },
      enteredBy: teacherId,
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Enter marks"
        description="Enter subject marks for your assigned sections. Press Enter to jump down rows."
        actions={
          sheetQuery.data && (
            <Badge variant={sheetQuery.data.status === 'submitted' ? 'success' : 'warning'}>
              Sheet: {sheetQuery.data.status}
            </Badge>
          )
        }
      />

      {/* Pickers + progress */}
      <Card variant="flat">
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              label="Exam"
              value={selectedExam?.id ?? ''}
              onChange={(e) => {
                setSelectedExamId(e.target.value);
                setSelectedAssignmentId('');
              }}
            >
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name} ({ex.status})
                </option>
              ))}
            </Select>

            <Select
              label="Section & subject"
              value={selectedAssignment?.id ?? ''}
              onChange={(e) => setSelectedAssignmentId(e.target.value)}
            >
              {examAssignments.length === 0 ? (
                <option value="">No assigned subjects in this exam</option>
              ) : (
                examAssignments.map((a) => {
                  const sec = sectionMap.get(a.sectionId);
                  return (
                    <option key={a.id} value={a.id}>
                      {sec ? sec.displayName : a.sectionId} — {a.subjectName}
                      {a.isElective ? ' (Elective)' : ''}
                    </option>
                  );
                })
              )}
            </Select>

            <div>
              <label htmlFor="marks-max" className="mb-1.5 block text-small font-semibold text-ink">
                Max marks
              </label>
              <input
                id="marks-max"
                type="number"
                min={1}
                max={1000}
                disabled={!canEdit}
                value={maxMarks}
                onChange={(e) =>
                  setMaxMarks(Math.max(1, Math.round(Number(e.target.value) || 100)))
                }
                className="h-10 w-full rounded-md border border-border-strong bg-white px-3 text-body tabular-nums text-ink shadow-xs focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-100 disabled:bg-surface-sunken disabled:text-ink-subtle"
              />
            </div>
          </div>

          {roster.length > 0 && (
            <div className="space-y-1.5 border-t border-border pt-3">
              <div className="flex justify-between text-small font-medium text-ink-muted">
                <span>Completion</span>
                <span className="tabular-nums text-ink">
                  {enteredCount} / {roster.length} entered
                </span>
              </div>
              <ProgressBar value={progressPct} tone={progressPct === 100 ? 'success' : 'brand'} />
            </div>
          )}
        </CardBody>
      </Card>

      {selectedExam && !canEdit && (
        <div className="rounded-lg border border-status-warning-line bg-status-warning-soft px-4 py-3 text-body text-status-warning">
          Marks entry is read-only because exam status is <strong>{selectedExam.status}</strong>{' '}
          (must be <strong>marking</strong>).
        </div>
      )}

      {!selectedAssignment ? (
        <EmptyState
          title="No subjects for this exam"
          description="Your assigned subjects do not belong to the classes selected for this exam."
        />
      ) : rosterQuery.isLoading || sheetQuery.isLoading ? (
        <SkeletonRows rows={6} />
      ) : rosterQuery.isError || sheetQuery.isError ? (
        <ErrorState
          message="Could not load student roster or marks sheet."
          code={
            (rosterQuery.error ?? sheetQuery.error) instanceof Error
              ? (rosterQuery.error ?? sheetQuery.error)!.message
              : undefined
          }
          onRetry={() => {
            void rosterQuery.refetch();
            void sheetQuery.refetch();
          }}
        />
      ) : roster.length === 0 ? (
        <EmptyState
          title="No eligible students"
          description={
            selectedAssignment.isElective
              ? 'No active students in this section selected this elective.'
              : 'No active students are enrolled in this section.'
          }
        />
      ) : (
        <>
          <TableWrapper maxHeight>
            <THead>
              <tr>
                <TH className="w-14">#</TH>
                <TH>Student</TH>
                <TH align="center">Absent</TH>
                <TH align="right">Marks (out of {maxMarks})</TH>
                <TH>Status</TH>
              </tr>
            </THead>
            <TBody>
              {roster.map((enrollment, idx) => {
                const entry = records[enrollment.studentId] ?? {};
                const outOfRange =
                  !entry.absent &&
                  typeof entry.marks === 'number' &&
                  (entry.marks < 0 || entry.marks > maxMarks);
                const isEntered = !entry.absent && typeof entry.marks === 'number' && !outOfRange;

                return (
                  <TR key={enrollment.studentId} tone={entry.absent ? 'warning' : 'default'}>
                    <TD numeric className="text-small text-ink-muted">
                      {enrollment.rollNo ?? idx + 1}
                    </TD>
                    <TD className="font-semibold text-ink">{enrollment.studentName}</TD>
                    <TD align="center">
                      <div className="flex justify-center">
                        <Switch
                          checked={Boolean(entry.absent)}
                          disabled={!canEdit}
                          aria-label={`Mark ${enrollment.studentName} absent`}
                          onChange={(isAbs) => {
                            setRecords((prev) => ({
                              ...prev,
                              [enrollment.studentId]: isAbs ? { absent: true } : {},
                            }));
                          }}
                        />
                      </div>
                    </TD>
                    <TD align="right">
                      <input
                        ref={(el) => {
                          inputRefs.current[idx] = el;
                        }}
                        type="number"
                        inputMode="decimal"
                        enterKeyHint="next"
                        min={0}
                        max={maxMarks}
                        disabled={!canEdit || Boolean(entry.absent)}
                        placeholder={entry.absent ? '—' : '0'}
                        value={entry.absent ? '' : (entry.marks ?? '')}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setRecords((prev) => ({
                            ...prev,
                            [enrollment.studentId]:
                              raw === '' ? {} : { marks: Math.round(Number(raw) * 10) / 10 },
                          }));
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            inputRefs.current[idx + 1]?.focus();
                          }
                        }}
                        className={[
                          'h-10 w-24 rounded-md border bg-white px-2.5 text-center text-body tabular-nums text-ink shadow-xs transition',
                          'focus:outline-none focus:ring-4 disabled:bg-surface-sunken disabled:text-ink-subtle',
                          outOfRange
                            ? 'border-status-danger focus:border-status-danger focus:ring-status-danger-soft'
                            : 'border-border-strong focus:border-primary-500 focus:ring-primary-100',
                        ].join(' ')}
                      />
                    </TD>
                    <TD>
                      {entry.absent ? (
                        <Badge variant="warning">Absent</Badge>
                      ) : outOfRange ? (
                        <Badge variant="danger">Invalid</Badge>
                      ) : isEntered ? (
                        <Badge variant="success">Entered</Badge>
                      ) : (
                        <Badge variant="neutral">Pending</Badge>
                      )}
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </TableWrapper>

          {invalidStudents.length > 0 && (
            <p className="text-small text-status-danger">
              {invalidStudents.length} student(s) have marks outside 0–{maxMarks}.
            </p>
          )}

          {canEdit && (
            <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-white/95 p-3 shadow-pop backdrop-blur md:bottom-4">
              <span className="text-small font-semibold tabular-nums text-ink-muted">
                {enteredCount} of {roster.length} completed
              </span>
              <div className="flex w-full gap-2 sm:w-auto">
                <Button
                  variant="secondary"
                  className="flex-1 sm:flex-none"
                  disabled={invalidStudents.length > 0 || saveMut.isPending}
                  onClick={() => void save('draft')}
                >
                  Save draft
                </Button>
                <Button
                  size="lg"
                  className="flex-1 sm:flex-none"
                  disabled={
                    invalidStudents.length > 0 || missingStudents.length > 0 || saveMut.isPending
                  }
                  loading={saveMut.isPending}
                  onClick={() => void save('submitted')}
                >
                  Submit sheet
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
