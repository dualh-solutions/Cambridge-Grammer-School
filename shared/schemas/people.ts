import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

// ─── Student Schemas ──────────────────────────────────────────────────────────

export const createStudentSchema = z.object({
  admissionNo: z
    .string()
    .trim()
    .min(1, 'Admission number is required')
    .max(30, 'Admission number too long'),
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  gender: z.enum(['M', 'F', 'O'], { message: 'Gender must be M, F, or O' }),
  dob: z.string().regex(isoDateRegex, 'DOB must be YYYY-MM-DD').optional().or(z.literal('')),
  guardianName: z.string().trim().min(2, 'Guardian name is required').max(100),
  guardianPhone: z.string().trim().min(5, 'Guardian phone is required').max(30),
  address: z.string().trim().max(250).optional(),
  familyId: z.string().trim().max(50).optional(),
  admissionDate: z
    .string()
    .regex(isoDateRegex, 'Admission date must be YYYY-MM-DD')
    .optional()
    .or(z.literal('')),
  // Optional initial enrollment
  sessionId: z.string().trim().optional(),
  classId: z.string().trim().optional(),
  sectionId: z.string().trim().optional(),
  rollNo: z.number().int().min(1).max(999).optional().nullable(),
  electiveSubjectIds: z.array(z.string()).optional(),
});
export type CreateStudentInput = z.infer<typeof createStudentSchema>;

export const updateStudentSchema = z.object({
  studentId: z.string().trim().min(1, 'Student ID is required'),
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  gender: z.enum(['M', 'F', 'O']),
  dob: z.string().regex(isoDateRegex, 'DOB must be YYYY-MM-DD').optional().or(z.literal('')),
  guardianName: z.string().trim().min(2, 'Guardian name is required').max(100),
  guardianPhone: z.string().trim().min(5, 'Guardian phone is required').max(30),
  address: z.string().trim().max(250).optional(),
  familyId: z.string().trim().max(50).optional(),
  admissionDate: z
    .string()
    .regex(isoDateRegex, 'Admission date must be YYYY-MM-DD')
    .optional()
    .or(z.literal('')),
  status: z.enum(['active', 'withdrawn', 'graduated']).optional(),
}).strict();
export type UpdateStudentInput = z.infer<typeof updateStudentSchema>;

export const enrollStudentSchema = z.object({
  studentId: z.string().trim().min(1, 'Student ID is required'),
  sessionId: z.string().trim().min(1, 'Session ID is required'),
  classId: z.string().trim().min(1, 'Class ID is required'),
  sectionId: z.string().trim().min(1, 'Section ID is required'),
  rollNo: z.number().int().min(1).max(999).optional().nullable(),
  electiveSubjectIds: z.array(z.string()).optional(),
});
export type EnrollStudentInput = z.infer<typeof enrollStudentSchema>;

export const withdrawStudentSchema = z.object({
  studentId: z.string().trim().min(1, 'Student ID is required'),
  reason: z.string().trim().max(200).optional(),
});
export type WithdrawStudentInput = z.infer<typeof withdrawStudentSchema>;

// ─── Teacher Schemas ──────────────────────────────────────────────────────────

export const createTeacherSchema = z.object({
  employeeId: z.string().trim().min(1, 'Employee ID is required').max(30, 'Employee ID too long'),
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  phone: z.string().trim().min(5, 'Phone number is required').max(30),
  qualification: z.string().trim().max(100).optional(),
  joiningDate: z
    .string()
    .regex(isoDateRegex, 'Joining date must be YYYY-MM-DD')
    .optional()
    .or(z.literal('')),
});
export type CreateTeacherInput = z.infer<typeof createTeacherSchema>;

export const updateTeacherSchema = z.object({
  teacherId: z.string().trim().min(1, 'Teacher ID is required'),
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  phone: z.string().trim().min(5, 'Phone number is required').max(30),
  qualification: z.string().trim().max(100).optional(),
  joiningDate: z
    .string()
    .regex(isoDateRegex, 'Joining date must be YYYY-MM-DD')
    .optional()
    .or(z.literal('')),
  status: z.enum(['active', 'inactive']).optional(),
}).strict();
export type UpdateTeacherInput = z.infer<typeof updateTeacherSchema>;

// ─── File Upload & Storage Schemas ────────────────────────────────────────────

export const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const ALLOWED_DOC_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export const MAX_PHOTO_SIZE = 500 * 1024; // 500 KB (after client-side resize)
export const MAX_DOC_SIZE = 5 * 1024 * 1024; // 5 MB

export const fileUploadUrlSchema = z.object({
  target: z.enum(['student-photo', 'student-document', 'school-logo']),
  studentId: z.string().trim().optional(),
  documentType: z.enum(['birth-certificate', 'previous-result', 'other']).optional(),
  fileName: z.string().trim().min(1).max(120),
  contentType: z.string().trim(),
  size: z.number().int().min(1),
});
export type FileUploadUrlInput = z.infer<typeof fileUploadUrlSchema>;

export const fileDownloadUrlSchema = z.object({
  r2Key: z.string().trim().min(1).max(256),
});
export type FileDownloadUrlInput = z.infer<typeof fileDownloadUrlSchema>;

export const fileDeleteSchema = z.object({
  r2Key: z.string().trim().min(1).max(256),
  studentId: z.string().trim().max(128).optional(),
  documentId: z.string().trim().max(128).optional(),
});
export type FileDeleteInput = z.infer<typeof fileDeleteSchema>;

// ─── Batch Import Schemas ─────────────────────────────────────────────────────

export const importBatchSchema = z.object({
  sessionId: z.string().trim().optional(),
  rows: z
    .array(
      z.object({
        admissionNo: z.string().trim().min(1),
        fullName: z.string().trim().min(1),
        gender: z
          .string()
          .trim()
          .transform((v) => {
            const upper = v.toUpperCase();
            if (upper === 'M' || upper === 'MALE') return 'M' as const;
            if (upper === 'F' || upper === 'FEMALE') return 'F' as const;
            return 'O' as const;
          }),
        dob: z.string().trim().optional(),
        guardianName: z.string().trim().optional().default('Guardian'),
        guardianPhone: z.string().trim().optional().default('—'),
        address: z.string().trim().optional().default(''),
        familyId: z.string().trim().optional().default(''),
        admissionDate: z.string().trim().optional(),
        classId: z.string().trim().optional(),
        sectionName: z.string().trim().optional(),
        rollNo: z.coerce.number().optional().nullable(),
      }),
    )
    .min(1, 'Batch must contain at least 1 row')
    .max(25, 'Batch must not exceed 25 rows'),
});
export type ImportBatchInput = z.infer<typeof importBatchSchema>;
