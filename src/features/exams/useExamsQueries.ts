import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '../../lib/toast';
import * as api from './examsApi';
import type { ExamFormValues, MarksSheetInput } from '@shared/schemas/exams';
import type { ExamStatus } from '@shared/types';

export const examKeys = {
  list: (sessionId: string) => ['exams', 'list', sessionId] as const,
  marksByExam: (examId: string) => ['exams', 'marks-all', examId] as const,
  sheet: (examId: string, sectionId: string, subjectId: string) =>
    ['exams', 'sheet', examId, sectionId, subjectId] as const,
  teacherSubjects: (sessionId: string, teacherId: string) =>
    ['exams', 'teacher-subjects', sessionId, teacherId] as const,
  sectionRoster: (sectionId: string, sessionId: string) =>
    ['exams', 'roster', sectionId, sessionId] as const,
  publishedByExam: (examId: string) => ['exams', 'published-exam', examId] as const,
  publishedByStudent: (studentId: string) => ['exams', 'published-student', studentId] as const,
};

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : 'Operation failed';
}

export function useExams(sessionId: string) {
  return useQuery({
    queryKey: examKeys.list(sessionId),
    queryFn: () => api.listExams(sessionId),
    enabled: Boolean(sessionId),
  });
}

export function useSaveExam(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ values, existingId }: { values: ExamFormValues; existingId?: string }) =>
      api.saveExam(values, existingId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: examKeys.list(sessionId) });
      toast('success', 'Exam saved');
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}

export function useSetExamStatus(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      examId,
      status,
    }: {
      examId: string;
      status: Extract<ExamStatus, 'draft' | 'marking' | 'locked'>;
    }) => api.setExamStatus(examId, status),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: examKeys.list(sessionId) });
      toast('success', `Exam moved to ${vars.status}`);
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}

export function useDeleteExam(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (examId: string) => api.deleteExam(examId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: examKeys.list(sessionId) });
      toast('success', 'Exam deleted');
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}

export function useExamMarks(examId: string) {
  return useQuery({
    queryKey: examKeys.marksByExam(examId),
    queryFn: () => api.listExamMarks(examId),
    enabled: Boolean(examId),
  });
}

export function useMarksSheet(examId: string, sectionId: string, subjectId: string) {
  return useQuery({
    queryKey: examKeys.sheet(examId, sectionId, subjectId),
    queryFn: () => api.getMarksSheet(examId, sectionId, subjectId),
    enabled: Boolean(examId && sectionId && subjectId),
  });
}

export function useSaveMarksSheet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ input, enteredBy }: { input: MarksSheetInput; enteredBy: string }) =>
      api.saveMarksSheet(input, enteredBy),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({
        queryKey: examKeys.sheet(vars.input.examId, vars.input.sectionId, vars.input.subjectId),
      });
      void qc.invalidateQueries({ queryKey: examKeys.marksByExam(vars.input.examId) });
      toast(
        'success',
        vars.input.status === 'submitted' ? 'Marks sheet submitted' : 'Draft marks saved',
      );
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}

export function useTeacherSectionSubjects(sessionId: string, teacherId: string) {
  return useQuery({
    queryKey: examKeys.teacherSubjects(sessionId, teacherId),
    queryFn: () => api.listTeacherSectionSubjects(sessionId, teacherId),
    enabled: Boolean(sessionId && teacherId),
  });
}

export function useExamSectionRoster(sectionId: string, sessionId: string) {
  return useQuery({
    queryKey: examKeys.sectionRoster(sectionId, sessionId),
    queryFn: () => api.listSectionEnrollments(sectionId, sessionId),
    enabled: Boolean(sectionId && sessionId),
  });
}

export function useExamPublishedResults(examId: string, enabled = true) {
  return useQuery({
    queryKey: examKeys.publishedByExam(examId),
    queryFn: () => api.listExamPublishedResults(examId),
    enabled: Boolean(examId) && enabled,
  });
}

export function useStudentPublishedResults(studentId: string) {
  return useQuery({
    queryKey: examKeys.publishedByStudent(studentId),
    queryFn: () => api.listStudentPublishedResults(studentId),
    enabled: Boolean(studentId),
  });
}

export function usePublishExam(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (examId: string) => api.publishExam(examId),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: examKeys.list(sessionId) });
      void qc.invalidateQueries({ queryKey: examKeys.publishedByExam(res.examId) });
      toast('success', `Published results for ${res.publishedCount} student(s)`);
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}

export function useUnpublishExam(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (examId: string) => api.unpublishExam(examId),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: examKeys.list(sessionId) });
      void qc.invalidateQueries({ queryKey: examKeys.publishedByExam(res.examId) });
      toast('info', 'Exam unpublished and returned to locked');
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}
