import { useEffect, useMemo, useRef, useState } from 'react';
import type { MarkEntry } from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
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
} from './useExamsQueries';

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

  // Default to first marking exam (or first available exam)
  const selectedExam = useMemo(() => {
    if (selectedExamId) return exams.find((e) => e.id === selectedExamId) ?? null;
    return exams.find((e) => e.status === 'marking') ?? exams[0] ?? null;
  }, [exams, selectedExamId]);

  // Filter teacher assignments to classes included in the chosen exam
  const examAssignments = useMemo(() => {
    if (!selectedExam) return [];
    const allowedClasses = new Set(selectedExam.classIds);
    return assignments.filter((a) => allowedClasses.has(a.classId));
  }, [assignments, selectedExam]);

  const selectedAssignment = useMemo(() => {
    return examAssignments.find((a) => a.id === selectedAssignmentId) ?? examAssignments[0] ?? null;
  }, [examAssignments, selectedAssignmentId]);

  const rosterQuery = useExamSectionRoster(selectedAssignment?.sectionId ?? '', sessionId);
  const sheetQuery = useMarksSheet(
    selectedExam?.id ?? '',
    selectedAssignment?.sectionId ?? '',
    selectedAssignment?.subjectId ?? '',
  );
  const saveMut = useSaveMarksSheet();

  // Elective-aware roster filtering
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

  // Validation: all eligible students must have either absent=true or 0 <= marks <= maxMarks before final Submit
  const invalidStudents = roster.filter((e) => {
    const rec = records[e.studentId];
    if (!rec) return false;
    if (rec.absent) return false;
    return typeof rec.marks === 'number' && (rec.marks < 0 || rec.marks > maxMarks);
  });

  const missingStudents = roster.filter((e) => {
    const rec = records[e.studentId];
    return !rec || (!rec.absent && typeof rec.marks !== 'number');
  });

  async function save(status: 'draft' | 'submitted') {
    if (!selectedExam || !selectedAssignment || !teacherId) return;
    // Strip empty entries when saving draft; require complete sheet on submit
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
    <div className="space-y-5 pb-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Enter Marks</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Enter subject marks for your assigned sections. Press Enter to jump down rows.
        </p>
      </div>

      {/* Exam & Subject pickers */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="marks-exam" className="mb-1 block text-xs font-medium text-ink-muted">
            Exam
          </label>
          <select
            id="marks-exam"
            value={selectedExam?.id ?? ''}
            onChange={(e) => {
              setSelectedExamId(e.target.value);
              setSelectedAssignmentId('');
            }}
            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
          >
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name} ({ex.status})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="marks-subject" className="mb-1 block text-xs font-medium text-ink-muted">
            Section & Subject
          </label>
          <select
            id="marks-subject"
            value={selectedAssignment?.id ?? ''}
            onChange={(e) => setSelectedAssignmentId(e.target.value)}
            className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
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
          </select>
        </div>

        <div>
          <label htmlFor="marks-max" className="mb-1 block text-xs font-medium text-ink-muted">
            Max Marks
          </label>
          <input
            id="marks-max"
            type="number"
            min={1}
            max={1000}
            disabled={!canEdit}
            value={maxMarks}
            onChange={(e) => setMaxMarks(Math.max(1, Math.round(Number(e.target.value) || 100)))}
            className="w-full rounded-md border border-border bg-surface px-3 py-2 font-mono text-sm text-ink disabled:bg-surface-page"
          />
        </div>
      </div>

      {selectedExam && !canEdit && (
        <div className="rounded-lg border border-yellow-300 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
          Marks entry is read-only because exam status is <strong>{selectedExam.status}</strong>{' '}
          (must be <strong>marking</strong>).
        </div>
      )}

      {sheetQuery.data && (
        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <span>Sheet status:</span>
          <Badge variant={sheetQuery.data.status === 'submitted' ? 'success' : 'warning'}>
            {sheetQuery.data.status}
          </Badge>
        </div>
      )}

      {/* Roster marks sheet */}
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
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
                <tr>
                  <th className="px-4 py-3 w-14">Roll #</th>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3 text-center w-24">Absent</th>
                  <th className="px-4 py-3 text-right w-36">Marks (/ {maxMarks})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {roster.map((enrollment, idx) => {
                  const entry = records[enrollment.studentId] ?? {};
                  const outOfRange =
                    !entry.absent &&
                    typeof entry.marks === 'number' &&
                    (entry.marks < 0 || entry.marks > maxMarks);

                  return (
                    <tr key={enrollment.studentId} className="hover:bg-surface-page/40">
                      <td className="px-4 py-2.5 text-xs text-ink-muted">
                        {enrollment.rollNo ?? idx + 1}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-ink">{enrollment.studentName}</td>
                      <td className="px-4 py-2.5 text-center">
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={Boolean(entry.absent)}
                          aria-label={`Mark ${enrollment.studentName} absent`}
                          onChange={(e) => {
                            const isAbs = e.target.checked;
                            setRecords((prev) => ({
                              ...prev,
                              [enrollment.studentId]: isAbs ? { absent: true } : {},
                            }));
                          }}
                          className="h-4 w-4 rounded border-border"
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <input
                          ref={(el) => {
                            inputRefs.current[idx] = el;
                          }}
                          type="number"
                          min={0}
                          max={maxMarks}
                          disabled={!canEdit || Boolean(entry.absent)}
                          placeholder={entry.absent ? 'AB' : '0'}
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
                          className={`w-24 rounded border px-2.5 py-1.5 text-right font-mono text-sm text-ink disabled:bg-surface-page ${
                            outOfRange ? 'border-status-danger' : 'border-border'
                          }`}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {invalidStudents.length > 0 && (
            <p className="text-xs text-status-danger">
              {invalidStudents.length} student(s) have marks outside 0–{maxMarks}.
            </p>
          )}

          {canEdit && (
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="secondary"
                disabled={invalidStudents.length > 0 || saveMut.isPending}
                onClick={() => void save('draft')}
              >
                Save Draft
              </Button>
              <Button
                disabled={
                  invalidStudents.length > 0 || missingStudents.length > 0 || saveMut.isPending
                }
                loading={saveMut.isPending}
                onClick={() => void save('submitted')}
              >
                Submit Sheet ({roster.length - missingStudents.length}/{roster.length})
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
