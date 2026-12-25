import { z } from 'zod';
import { isSafeFirestoreId } from '../ids.js';

// Attendance statuses per student
export const ATTENDANCE_STATUSES = ['P', 'A', 'L', 'LV'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

// ─── submit ───────────────────────────────────────────────────────────────────
// Teacher submits a full section-day sheet.
// `records` is a map of studentId -> status covering ALL enrolled students.
export const submitAttendanceSchema = z.object({
  sectionId: z.string().min(1, 'sectionId is required').refine(isSafeFirestoreId, 'Invalid sectionId'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD format')
    .min(1, 'date is required'),
  records: z
    .record(z.string().min(1), z.enum(ATTENDANCE_STATUSES))
    .refine((r) => Object.keys(r).length > 0, 'records must not be empty'),
});
export type SubmitAttendanceInput = z.infer<typeof submitAttendanceSchema>;

// ─── correct (admin only) ─────────────────────────────────────────────────────
// Admin corrects one or more student statuses in an already-submitted sheet.
export const correctAttendanceSchema = z.object({
  sectionId: z.string().min(1, 'sectionId is required').refine(isSafeFirestoreId, 'Invalid sectionId'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD format'),
  changes: z
    .record(z.string().min(1), z.enum(ATTENDANCE_STATUSES))
    .refine((r) => Object.keys(r).length > 0, 'changes must not be empty'),
  reason: z.string().min(5, 'A reason of at least 5 characters is required'),
});
export type CorrectAttendanceInput = z.infer<typeof correctAttendanceSchema>;

// ─── Firestore document shapes ────────────────────────────────────────────────
export interface AttendanceDoc {
  id: string; // {sectionId}_{date}
  sessionId: string;
  sectionId: string;
  date: string; // YYYY-MM-DD
  markedBy: string; // teacherId
  submittedAt: unknown; // Firestore Timestamp
  records: Record<string, AttendanceStatus>;
  counts: Record<AttendanceStatus, number>;
  corrected: boolean;
  correctionReason?: string;
  correctedBy?: string;
  correctedAt?: unknown;
}

export interface StudentAttendanceDoc {
  id: string; // {sessionId}_{studentId}_{YYYY-MM}
  sessionId: string;
  studentId: string;
  month: string; // YYYY-MM
  days: Record<string, AttendanceStatus>; // day-of-month -> status e.g. {"12": "P"}
  present: number;
  absent: number;
  late: number;
  leave: number;
  workingDays: number;
}
