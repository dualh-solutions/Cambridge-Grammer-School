import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '../../lib/toast';
import * as api from './peopleApi';
import type {
  CreateStudentInput,
  CreateTeacherInput,
  EnrollStudentInput,
  ImportBatchInput,
  UpdateStudentInput,
  UpdateTeacherInput,
  WithdrawStudentInput,
} from '@shared/schemas/people';
import type { StudentDocType } from '@shared/types';

export const peopleKeys = {
  teachers: ['people', 'teachers'] as const,
  teacher: (id: string) => ['people', 'teacher', id] as const,
  students: (filters?: api.StudentFilters) => ['people', 'students', filters] as const,
  student: (id: string) => ['people', 'student', id] as const,
  studentEnrollments: (studentId: string) => ['people', 'studentEnrollments', studentId] as const,
  studentDocuments: (studentId: string) => ['people', 'studentDocuments', studentId] as const,
};

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Operation failed';
}

export function useTeachers() {
  return useQuery({ queryKey: peopleKeys.teachers, queryFn: api.listTeachers });
}

export function useTeacher(id: string) {
  return useQuery({
    queryKey: peopleKeys.teacher(id),
    queryFn: () => api.getTeacher(id),
    enabled: Boolean(id),
  });
}

export function useCreateTeacher() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTeacherInput) => api.createTeacher(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: peopleKeys.teachers });
      toast('success', 'Teacher account created');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useUpdateTeacher() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateTeacherInput) => api.updateTeacher(input),
    onSuccess: (_, variables) => {
      void qc.invalidateQueries({ queryKey: peopleKeys.teachers });
      void qc.invalidateQueries({ queryKey: peopleKeys.teacher(variables.teacherId) });
      toast('success', 'Teacher profile updated');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (uid: string) => api.resetUserPassword(uid),
    onSuccess: () => {
      toast('success', 'Password reset successful');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useSetUserActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uid, active }: { uid: string; active: boolean }) =>
      api.setUserActive(uid, active),
    onSuccess: (_, variables) => {
      void qc.invalidateQueries({ queryKey: peopleKeys.teachers });
      void qc.invalidateQueries({ queryKey: ['people', 'students'] });
      toast('success', variables.active ? 'Account activated' : 'Account deactivated');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useStudents(filters?: api.StudentFilters) {
  return useQuery({
    queryKey: peopleKeys.students(filters),
    queryFn: () => api.listStudents(filters),
  });
}

export function useStudent(id: string) {
  return useQuery({
    queryKey: peopleKeys.student(id),
    queryFn: () => api.getStudent(id),
    enabled: Boolean(id),
  });
}

export function useCreateStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateStudentInput) => api.createStudent(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['people', 'students'] });
      toast('success', 'Student account created');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useUpdateStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateStudentInput) => api.updateStudent(input),
    onSuccess: (_, variables) => {
      void qc.invalidateQueries({ queryKey: ['people', 'students'] });
      void qc.invalidateQueries({ queryKey: peopleKeys.student(variables.studentId) });
      toast('success', 'Student profile updated');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useEnrollStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: EnrollStudentInput) => api.enrollStudent(input),
    onSuccess: (_, variables) => {
      void qc.invalidateQueries({ queryKey: ['people', 'students'] });
      void qc.invalidateQueries({ queryKey: peopleKeys.student(variables.studentId) });
      void qc.invalidateQueries({
        queryKey: peopleKeys.studentEnrollments(variables.studentId),
      });
      toast('success', 'Student enrollment updated');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useWithdrawStudent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: WithdrawStudentInput) => api.withdrawStudent(input),
    onSuccess: (_, variables) => {
      void qc.invalidateQueries({ queryKey: ['people', 'students'] });
      void qc.invalidateQueries({ queryKey: peopleKeys.student(variables.studentId) });
      void qc.invalidateQueries({
        queryKey: peopleKeys.studentEnrollments(variables.studentId),
      });
      toast('success', 'Student marked as withdrawn');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useStudentEnrollments(studentId: string) {
  return useQuery({
    queryKey: peopleKeys.studentEnrollments(studentId),
    queryFn: () => api.listStudentEnrollments(studentId),
    enabled: Boolean(studentId),
  });
}

export function useStudentDocuments(studentId: string) {
  return useQuery({
    queryKey: peopleKeys.studentDocuments(studentId),
    queryFn: () => api.listStudentDocuments(studentId),
    enabled: Boolean(studentId),
  });
}

export function useUploadStudentPhoto(studentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => api.uploadStudentPhoto(studentId, file),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: peopleKeys.student(studentId) });
      void qc.invalidateQueries({ queryKey: ['people', 'students'] });
      toast('success', 'Photo uploaded');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useUploadStudentDocument(studentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ file, documentType }: { file: File; documentType: StudentDocType }) =>
      api.uploadStudentDocument(studentId, file, documentType),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: peopleKeys.studentDocuments(studentId) });
      toast('success', 'Document uploaded');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useDeleteR2File(studentId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ r2Key, documentId }: { r2Key: string; documentId?: string }) =>
      api.deleteR2File(r2Key, studentId, documentId),
    onSuccess: () => {
      if (studentId) {
        void qc.invalidateQueries({ queryKey: peopleKeys.student(studentId) });
        void qc.invalidateQueries({ queryKey: peopleKeys.studentDocuments(studentId) });
      }
      toast('success', 'File deleted');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useUploadSchoolLogo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => api.uploadSchoolLogo(file),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['setup', 'schoolSettings'] });
      toast('success', 'School logo uploaded');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useImportStudentsBatch() {
  return useMutation({
    mutationFn: (input: ImportBatchInput) => api.importStudentsBatch(input),
  });
}
