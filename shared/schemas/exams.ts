import { z } from 'zod';
import { isSafeFirestoreId } from '../ids.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format');

export const examFormSchema = z
  .object({
    sessionId: z.string().trim().min(1, 'Session is required'),
    name: z.string().trim().min(2, 'Exam name is required').max(60),
    classIds: z.array(z.string().trim().min(1)).min(1, 'Select at least one class'),
    startDate: isoDate,
    endDate: isoDate,
    defaultMaxMarks: z
      .number()
      .int('Max marks must be a whole number')
      .min(1, 'Max marks must be at least 1')
      .max(1000, 'Max marks cannot exceed 1000'),
  })
  .refine((v) => v.endDate >= v.startDate, {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  });

export type ExamFormValues = z.infer<typeof examFormSchema>;

export const markEntrySchema = z
  .object({
    marks: z.number().min(0, 'Marks cannot be negative').optional(),
    absent: z.boolean().optional(),
  })
  .refine((entry) => entry.absent === true || typeof entry.marks === 'number', {
    message: 'Enter marks or mark absent',
  });

export const marksSheetSchema = z
  .object({
    examId: z.string().trim().min(1),
    sectionId: z.string().trim().min(1),
    subjectId: z.string().trim().min(1),
    sessionId: z.string().trim().min(1),
    maxMarks: z.number().int().min(1).max(1000),
    status: z.enum(['draft', 'submitted']),
    records: z.record(z.string().min(1), markEntrySchema),
  })
  .refine(
    (sheet) =>
      Object.values(sheet.records).every(
        (entry) =>
          entry.absent === true ||
          (typeof entry.marks === 'number' && entry.marks <= sheet.maxMarks),
      ),
    {
      message: 'Entered marks cannot exceed max marks',
      path: ['records'],
    },
  );

export type MarksSheetInput = z.infer<typeof marksSheetSchema>;

export const publishExamSchema = z.object({
  examId: z.string().trim().min(1, 'Exam ID is required').refine(isSafeFirestoreId, 'Invalid Exam ID'),
});
export type PublishExamInput = z.infer<typeof publishExamSchema>;
