import { z } from 'zod';
import { isSafeFirestoreId } from '../ids.js';

export const BACKUP_COLLECTIONS = [
  'settings',
  'sessions',
  'classes',
  'sections',
  'subjects',
  'sectionSubjects',
  'students',
  'teachers',
  'enrollments',
  'attendance',
  'studentAttendance',
  'feeTypes',
  'feeStructures',
  'feeProfiles',
  'invoices',
  'payments',
  'exams',
  'marks',
  'publishedResults',
  'studentDocuments',
  'announcements',
  'auditLogs',
] as const;

export type BackupCollection = (typeof BACKUP_COLLECTIONS)[number];

export const promotionActionSchema = z.enum(['promote', 'hold-back', 'withdraw', 'graduate']);
export type PromotionAction = z.infer<typeof promotionActionSchema>;

export const promotionItemSchema = z
  .object({
    studentId: z.string().trim().min(1),
    action: promotionActionSchema,
    targetClassId: z.string().trim().optional(),
    targetSectionId: z.string().trim().optional(),
    rollNo: z.number().int().min(1).nullable().optional(),
  })
  .refine(
    (item) => {
      if (item.action === 'promote' || item.action === 'hold-back') {
        return Boolean(item.targetClassId && item.targetSectionId);
      }
      return true;
    },
    { message: 'Target class and section are required for promote/hold-back' },
  );

export const runPromotionSchema = z
  .object({
    fromSessionId: z.string().trim().min(1),
    toSessionId: z.string().trim().min(1),
    items: z.array(promotionItemSchema).min(1).max(50),
  })
  .refine((v) => v.fromSessionId !== v.toSessionId, {
    message: 'Target session must be different from source session',
    path: ['toSessionId'],
  });

export type RunPromotionInput = z.infer<typeof runPromotionSchema>;

export const restoreBackupSchema = z.object({
  collection: z.enum(BACKUP_COLLECTIONS),
  dryRun: z.boolean().default(true),
  docs: z
    .array(
      z.object({
        id: z
          .string()
          .min(1)
          .refine(isSafeFirestoreId, {
            message: 'Invalid document ID',
          }),
        data: z.record(
          z
            .string()
            .refine(
              (k) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype',
              { message: 'Reserved prototype keys are not allowed in document data' },
            ),
          z.unknown(),
        ),
      }),
    )
    .max(200),
});

export type RestoreBackupInput = z.infer<typeof restoreBackupSchema>;
