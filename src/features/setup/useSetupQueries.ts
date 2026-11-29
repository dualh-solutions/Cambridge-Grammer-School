import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '../../lib/toast';
import * as api from './setupApi';
import type { GradingBand, Section, Subject } from '@shared/types';
import type {
  ClassFormValues,
  FeeTypeFormValues,
  SchoolSettingsFormValues,
  SectionFormValues,
  SectionSubjectFormValues,
  SessionFormValues,
  SubjectFormValues,
} from '@shared/schemas/setup';

export const setupKeys = {
  sessions: ['setup', 'sessions'] as const,
  classes: ['setup', 'classes'] as const,
  sections: (sessionId: string) => ['setup', 'sections', sessionId] as const,
  subjects: ['setup', 'subjects'] as const,
  sectionSubjects: (sessionId: string) => ['setup', 'sectionSubjects', sessionId] as const,
  schoolSettings: ['setup', 'schoolSettings'] as const,
  gradingSettings: ['setup', 'gradingSettings'] as const,
  feeTypes: ['setup', 'feeTypes'] as const,
};

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Operation failed';
}

export function useSessions() {
  return useQuery({ queryKey: setupKeys.sessions, queryFn: api.listSessions });
}

export function useClasses() {
  return useQuery({ queryKey: setupKeys.classes, queryFn: api.listClasses });
}

export function useSections(sessionId: string) {
  return useQuery({
    queryKey: setupKeys.sections(sessionId),
    queryFn: () => api.listSections(sessionId),
    enabled: Boolean(sessionId),
  });
}

export function useSubjects() {
  return useQuery({ queryKey: setupKeys.subjects, queryFn: api.listSubjects });
}

export function useSectionSubjects(sessionId: string) {
  return useQuery({
    queryKey: setupKeys.sectionSubjects(sessionId),
    queryFn: () => api.listSectionSubjects(sessionId),
    enabled: Boolean(sessionId),
  });
}

export function useSchoolSettings() {
  return useQuery({ queryKey: setupKeys.schoolSettings, queryFn: api.getSchoolSettings });
}

export function useGradingSettings() {
  return useQuery({ queryKey: setupKeys.gradingSettings, queryFn: api.getGradingSettings });
}

export function useFeeTypes() {
  return useQuery({ queryKey: setupKeys.feeTypes, queryFn: api.listFeeTypes });
}

export function useSaveSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ values, existingId }: { values: SessionFormValues; existingId?: string }) =>
      api.saveSession(values, existingId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.sessions });
      void qc.invalidateQueries({ queryKey: setupKeys.schoolSettings });
      toast('success', 'Session saved');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useSetCurrentSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => api.setCurrentSession(sessionId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.sessions });
      void qc.invalidateQueries({ queryKey: setupKeys.schoolSettings });
      toast('success', 'Current session updated');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useDeleteSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => api.deleteSession(sessionId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.sessions });
      toast('success', 'Session deleted');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useSaveClass() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ values, existingId }: { values: ClassFormValues; existingId?: string }) =>
      api.saveClass(values, existingId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.classes });
      toast('success', 'Class saved');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useSeedDefaultClasses() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.seedDefaultClasses(),
    onSuccess: (added) => {
      void qc.invalidateQueries({ queryKey: setupKeys.classes });
      toast(
        'success',
        added > 0
          ? `Added ${added} default classes (Playgroup–Grade 10)`
          : 'All default classes already exist',
      );
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useDeleteClass() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (classId: string) => api.deleteClass(classId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.classes });
      toast('success', 'Class deleted');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useSaveSection(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      className,
      values,
      existingId,
    }: {
      className: string;
      values: SectionFormValues;
      existingId?: string;
    }) => api.saveSection(sessionId, className, values, existingId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.sections(sessionId) });
      toast('success', 'Section saved');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useDeleteSection(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sectionId: string) => api.deleteSection(sectionId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.sections(sessionId) });
      toast('success', 'Section deleted');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useSaveSubject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ values, existingId }: { values: SubjectFormValues; existingId?: string }) =>
      api.saveSubject(values, existingId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.subjects });
      toast('success', 'Subject saved');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useDeleteSubject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (subjectId: string) => api.deleteSubject(subjectId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.subjects });
      toast('success', 'Subject deleted');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useAssignSectionSubject(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      section,
      subject,
      values,
    }: {
      section: Section;
      subject: Subject;
      values: SectionSubjectFormValues;
    }) => api.assignSectionSubject(section, subject, values),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.sectionSubjects(sessionId) });
      toast('success', 'Subject assignment saved');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useRemoveSectionSubject(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.removeSectionSubject(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.sectionSubjects(sessionId) });
      toast('success', 'Subject removed from section');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useSaveSchoolSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: SchoolSettingsFormValues) => api.saveSchoolSettings(values),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.schoolSettings });
      toast('success', 'School profile saved');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useSaveGradingSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (bands: GradingBand[]) => api.saveGradingSettings(bands),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.gradingSettings });
      toast('success', 'Grading bands saved');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useSaveFeeType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ values, existingId }: { values: FeeTypeFormValues; existingId?: string }) =>
      api.saveFeeType(values, existingId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.feeTypes });
      toast('success', 'Fee type saved');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}

export function useDeleteFeeType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteFeeType(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: setupKeys.feeTypes });
      toast('success', 'Fee type deleted');
    },
    onError: (err) => toast('error', getErrorMessage(err)),
  });
}
