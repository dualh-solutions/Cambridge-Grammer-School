import { z } from 'zod';
import { isSafeFirestoreId } from '../ids.js';

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your admission number, employee ID, or email'),
  password: z.string().min(1, 'Enter your password'),
});

export const changePasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128, 'Password must be at most 128 characters'),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const resetPasswordBodySchema = z
  .object({
    uid: z.string().trim().min(1, 'User ID is required').refine(isSafeFirestoreId, 'Invalid User ID'),
  })
  .strict();

export const setActiveBodySchema = z
  .object({
    uid: z.string().trim().min(1, 'User ID is required').refine(isSafeFirestoreId, 'Invalid User ID'),
    active: z.boolean(),
  })
  .strict();

export type LoginFormValues = z.infer<typeof loginSchema>;
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
export type ResetPasswordBody = z.infer<typeof resetPasswordBodySchema>;
export type SetActiveBody = z.infer<typeof setActiveBodySchema>;
