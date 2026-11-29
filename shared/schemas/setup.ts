import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const sessionSchema = z
  .object({
    name: z.string().trim().min(2, 'Session name is required (e.g. 2026-27)').max(40),
    startDate: z.string().regex(isoDateRegex, 'Use YYYY-MM-DD format'),
    endDate: z.string().regex(isoDateRegex, 'Use YYYY-MM-DD format'),
    status: z.enum(['active', 'archived']),
  })
  .refine((v) => v.endDate > v.startDate, {
    message: 'End date must be after start date',
    path: ['endDate'],
  });
export type SessionFormValues = z.infer<typeof sessionSchema>;

export const classSchema = z.object({
  name: z.string().trim().min(1, 'Class name is required (e.g. Grade 5)').max(40),
  order: z
    .number({ message: 'Enter a valid number' })
    .int()
    .min(1, 'Order must be at least 1')
    .max(100),
  hasElectives: z.boolean(),
});
export type ClassFormValues = z.infer<typeof classSchema>;

export const sectionSchema = z.object({
  classId: z.string().trim().min(1, 'Select a class'),
  name: z.string().trim().min(1, 'Section name is required (e.g. A)').max(20),
  classTeacherId: z.string().trim().max(40).optional(),
  capacity: z
    .number({ message: 'Enter a valid number' })
    .int()
    .min(1, 'Capacity must be at least 1')
    .max(200),
});
export type SectionFormValues = z.infer<typeof sectionSchema>;

export const subjectSchema = z.object({
  name: z.string().trim().min(1, 'Subject name is required').max(60),
  code: z
    .string()
    .trim()
    .min(1, 'Subject code is required')
    .max(16)
    .transform((v) => v.toUpperCase()),
  isElective: z.boolean(),
});
export type SubjectFormValues = z.infer<typeof subjectSchema>;

export const sectionSubjectSchema = z.object({
  subjectId: z.string().trim().min(1, 'Select a subject'),
  teacherId: z.string().trim().max(40).optional(),
});
export type SectionSubjectFormValues = z.infer<typeof sectionSubjectSchema>;

export const schoolSettingsSchema = z.object({
  name: z.string().trim().min(2, 'School name is required').max(120),
  address: z.string().trim().max(240),
  phone: z.string().trim().max(40),
  currency: z.string().trim().min(1, 'Currency is required').max(10),
  dueDay: z
    .number({ message: 'Enter a valid day' })
    .int()
    .min(1, 'Day must be 1–28')
    .max(28, 'Day must be 1–28'),
});
export type SchoolSettingsFormValues = z.infer<typeof schoolSettingsSchema>;

export const gradingBandSchema = z.object({
  min: z
    .number({ message: 'Enter a number' })
    .min(0, 'Min must be 0–100')
    .max(100, 'Min must be 0–100'),
  grade: z.string().trim().min(1, 'Grade label is required').max(10),
});

export const gradingSettingsSchema = z.object({
  bands: z
    .array(gradingBandSchema)
    .min(1, 'At least one grading band is required')
    .refine((bands) => bands.some((b) => b.min === 0), {
      message: 'One band must have minimum 0% (e.g. U)',
    })
    .refine(
      (bands) => {
        const mins = bands.map((b) => b.min);
        return new Set(mins).size === mins.length;
      },
      { message: 'Minimum percentages must be unique' },
    ),
});
export type GradingSettingsFormValues = z.infer<typeof gradingSettingsSchema>;

export const feeTypeSchema = z.object({
  name: z.string().trim().min(2, 'Fee type name is required').max(60),
  frequency: z.enum(['monthly', 'yearly', 'one-time']),
  defaultAmount: z
    .number({ message: 'Enter a valid amount' })
    .min(0, 'Amount cannot be negative')
    .max(1_000_000),
  active: z.boolean(),
});
export type FeeTypeFormValues = z.infer<typeof feeTypeSchema>;
