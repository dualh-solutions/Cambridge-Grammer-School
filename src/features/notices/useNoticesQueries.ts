import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '../../lib/toast';
import * as api from './noticesApi';
import type { AnnouncementInput } from '@shared/schemas/notices';

export const noticeKeys = {
  all: ['notices', 'all'] as const,
  teacher: ['notices', 'teacher'] as const,
  student: (classId: string | null) => ['notices', 'student', classId] as const,
};

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : 'Operation failed';
}

export function useAllAnnouncements() {
  return useQuery({
    queryKey: noticeKeys.all,
    queryFn: api.listAllAnnouncements,
  });
}

export function useTeacherAnnouncements() {
  return useQuery({
    queryKey: noticeKeys.teacher,
    queryFn: api.listTeacherAnnouncements,
  });
}

export function useStudentAnnouncements(classId: string | null, enabled = true) {
  return useQuery({
    queryKey: noticeKeys.student(classId),
    queryFn: () => api.listStudentAnnouncements(classId),
    enabled,
  });
}

export function useSaveAnnouncement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      values,
      createdBy,
      existingId,
    }: {
      values: AnnouncementInput;
      createdBy: string;
      existingId?: string;
    }) => api.saveAnnouncement(values, createdBy, existingId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notices'] });
      toast('success', 'Notice saved');
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}

export function useToggleAnnouncementPin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) =>
      api.toggleAnnouncementPin(id, pinned),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notices'] });
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}

export function useDeleteAnnouncement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteAnnouncement(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notices'] });
      toast('success', 'Notice deleted');
    },
    onError: (err) => toast('error', errMsg(err)),
  });
}
