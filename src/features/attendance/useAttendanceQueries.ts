import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '../../lib/toast';
import * as api from './attendanceApi';
import type { CorrectAttendanceInput, SubmitAttendanceInput } from '@shared/schemas/attendance';

export const attendanceKeys = {
  sheet: (sectionId: string, date: string) => ['attendance', 'sheet', sectionId, date] as const,
  sheets: (sectionId: string) => ['attendance', 'sheets', sectionId] as const,
  sessionSheets: (sessionId: string) => ['attendance', 'session', sessionId] as const,
  roster: (sectionId: string, sessionId: string) =>
    ['attendance', 'roster', sectionId, sessionId] as const,
  studentMonthly: (sessionId: string, studentId: string, month: string) =>
    ['attendance', 'student', sessionId, studentId, month] as const,
  studentAll: (sessionId: string, studentId: string) =>
    ['attendance', 'student-all', sessionId, studentId] as const,
};

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Operation failed';
}

export function useAttendanceSheet(sectionId: string, date: string) {
  return useQuery({
    queryKey: attendanceKeys.sheet(sectionId, date),
    queryFn: () => api.getAttendanceSheet(sectionId, date),
    enabled: Boolean(sectionId && date),
  });
}

export function useAttendanceSheets(sectionId: string) {
  return useQuery({
    queryKey: attendanceKeys.sheets(sectionId),
    queryFn: () => api.listAttendanceSheets(sectionId),
    enabled: Boolean(sectionId),
  });
}

export function useSessionAttendance(sessionId: string) {
  return useQuery({
    queryKey: attendanceKeys.sessionSheets(sessionId),
    queryFn: () => api.listSessionAttendance(sessionId),
    enabled: Boolean(sessionId),
  });
}

export function useSectionRoster(sectionId: string, sessionId: string) {
  return useQuery({
    queryKey: attendanceKeys.roster(sectionId, sessionId),
    queryFn: () => api.getSectionRoster(sectionId, sessionId),
    enabled: Boolean(sectionId && sessionId),
  });
}

export function useStudentAttendance(sessionId: string, studentId: string, month: string) {
  return useQuery({
    queryKey: attendanceKeys.studentMonthly(sessionId, studentId, month),
    queryFn: () => api.getStudentAttendance(sessionId, studentId, month),
    enabled: Boolean(sessionId && studentId && month),
  });
}

export function useStudentAllAttendance(sessionId: string, studentId: string) {
  return useQuery({
    queryKey: attendanceKeys.studentAll(sessionId, studentId),
    queryFn: () => api.listStudentAttendance(sessionId, studentId),
    enabled: Boolean(sessionId && studentId),
  });
}

export function useSubmitAttendance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SubmitAttendanceInput) => api.submitAttendance(input),
    onSuccess: (_, variables) => {
      void qc.invalidateQueries({
        queryKey: attendanceKeys.sheet(variables.sectionId, variables.date),
      });
      void qc.invalidateQueries({ queryKey: ['attendance', 'sheets', variables.sectionId] });
      toast('success', 'Attendance submitted successfully');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useCorrectAttendance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CorrectAttendanceInput) => api.correctAttendance(input),
    onSuccess: (_, variables) => {
      void qc.invalidateQueries({
        queryKey: attendanceKeys.sheet(variables.sectionId, variables.date),
      });
      void qc.invalidateQueries({ queryKey: ['attendance', 'sheets', variables.sectionId] });
      void qc.invalidateQueries({ queryKey: ['attendance', 'session'] });
      toast('success', 'Attendance corrected');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}
