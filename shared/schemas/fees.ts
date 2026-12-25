import { z } from 'zod';

const monthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;

export const feeStructureItemSchema = z.object({
  feeTypeId: z.string().trim().min(1, 'Fee type is required'),
  name: z.string().trim().min(1, 'Name is required').max(80),
  amount: z.number().int('Amount must be a whole number').min(0),
  frequency: z.enum(['monthly', 'yearly', 'one-time']),
  billMonth: z
    .string()
    .trim()
    .regex(monthRegex, 'Bill month must be YYYY-MM')
    .optional()
    .or(z.literal('')),
});

export const feeStructureSchema = z.object({
  sessionId: z.string().trim().min(1),
  classId: z.string().trim().min(1),
  tuitionMonthly: z.number().int('Tuition must be a whole number (PKR)').min(0),
  items: z.array(feeStructureItemSchema),
});
export type FeeStructureInput = z.infer<typeof feeStructureSchema>;

export const feeDiscountSchema = z
  .object({
    id: z.string().trim().min(1),
    kind: z.enum(['sibling', 'staff-child', 'custom']),
    mode: z.enum(['percent', 'fixed']),
    value: z.number().int('Discount value must be a whole number').min(1),
    appliesTo: z.enum(['tuition', 'all']).default('tuition'),
    reason: z.string().trim().min(2, 'Reason is required').max(120),
  })
  .refine((d) => (d.mode === 'percent' ? d.value <= 100 : true), {
    message: 'Percentage discount cannot exceed 100%',
    path: ['value'],
  });

export const updateDiscountsSchema = z.object({
  sessionId: z.string().trim().min(1),
  studentId: z.string().trim().min(1),
  discounts: z.array(feeDiscountSchema),
});
export type UpdateDiscountsInput = z.infer<typeof updateDiscountsSchema>;

export const generateInvoicesSchema = z.object({
  sessionId: z.string().trim().min(1, 'Session is required'),
  month: z.string().trim().regex(monthRegex, 'Month must be YYYY-MM'),
  classId: z.string().trim().optional(),
  sectionId: z.string().trim().optional(),
  dueDay: z.number().int().min(1).max(28).optional(),
});
export type GenerateInvoicesInput = z.infer<typeof generateInvoicesSchema>;

export const addInvoiceLineSchema = z
  .object({
    invoiceId: z.string().trim().min(1, 'Invoice ID is required'),
    kind: z.enum(['charge', 'fine', 'discount', 'adjustment']),
    label: z.string().trim().min(2, 'Label is required').max(100),
    amount: z
      .number()
      .int('Amount must be a whole number (PKR)')
      .refine((v) => v !== 0, {
        message: 'Amount cannot be zero',
      }),
  })
  .strict();
export type AddInvoiceLineInput = z.infer<typeof addInvoiceLineSchema>;

export const waiveInvoiceLineSchema = z
  .object({
    invoiceId: z.string().trim().min(1, 'Invoice ID is required'),
    lineId: z.string().trim().min(1, 'Line ID is required'),
    reason: z.string().trim().min(5, 'Waive reason must be at least 5 characters').max(200),
  })
  .strict();
export type WaiveInvoiceLineInput = z.infer<typeof waiveInvoiceLineSchema>;

export const recordPaymentSchema = z
  .object({
    invoiceId: z.string().trim().min(1, 'Invoice ID is required'),
    amount: z.number().int('Amount must be a whole number (PKR)').positive('Amount must be positive'),
    method: z.enum(['cash', 'bank']),
    note: z.string().trim().max(200).optional().default(''),
    idempotencyKey: z.string().trim().min(8).max(80),
  })
  .strict();
export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;

export const reversePaymentSchema = z
  .object({
    paymentId: z.string().trim().min(1, 'Payment ID is required'),
    note: z.string().trim().min(5, 'Reversal reason must be at least 5 characters').max(200),
  })
  .strict();
export type ReversePaymentInput = z.infer<typeof reversePaymentSchema>;
