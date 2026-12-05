import { describe, expect, it } from 'vitest';
import {
  addInvoiceLineSchema,
  feeStructureSchema,
  generateInvoicesSchema,
  recordPaymentSchema,
  reversePaymentSchema,
  updateDiscountsSchema,
  waiveInvoiceLineSchema,
} from './fees.js';

describe('fees schemas', () => {
  it('validates fee structure with non-negative integer tuition', () => {
    expect(
      feeStructureSchema.safeParse({
        sessionId: '2026-27',
        classId: 'grade-5',
        tuitionMonthly: 4500,
        items: [
          {
            feeTypeId: 'annual',
            name: 'Annual Fund',
            amount: 3000,
            frequency: 'yearly',
            billMonth: '2026-08',
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      feeStructureSchema.safeParse({
        sessionId: '2026-27',
        classId: 'grade-5',
        tuitionMonthly: 4500.5,
        items: [],
      }).success,
    ).toBe(false);
  });

  it('rejects percent discount above 100%', () => {
    expect(
      updateDiscountsSchema.safeParse({
        sessionId: '2026-27',
        studentId: 'p-14',
        discounts: [
          {
            id: 'd1',
            kind: 'sibling',
            mode: 'percent',
            value: 120,
            appliesTo: 'tuition',
            reason: '2nd child',
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('validates generateInvoices month format', () => {
    expect(
      generateInvoicesSchema.safeParse({ sessionId: '2026-27', month: '2026-10' }).success,
    ).toBe(true);
    expect(
      generateInvoicesSchema.safeParse({ sessionId: '2026-27', month: '2026-13' }).success,
    ).toBe(false);
  });

  it('requires non-zero integer on addInvoiceLine and >=5 char reason on waive', () => {
    expect(
      addInvoiceLineSchema.safeParse({
        invoiceId: 'inv-1',
        kind: 'fine',
        label: 'Late fee',
        amount: 200,
      }).success,
    ).toBe(true);
    expect(
      addInvoiceLineSchema.safeParse({
        invoiceId: 'inv-1',
        kind: 'fine',
        label: 'Late fee',
        amount: 0,
      }).success,
    ).toBe(false);
    expect(
      waiveInvoiceLineSchema.safeParse({ invoiceId: 'inv-1', lineId: 'f1', reason: 'ok' }).success,
    ).toBe(false);
    expect(
      waiveInvoiceLineSchema.safeParse({
        invoiceId: 'inv-1',
        lineId: 'f1',
        reason: 'Parent informed early',
      }).success,
    ).toBe(true);
  });

  it('validates recordPayment and reversePayment', () => {
    expect(
      recordPaymentSchema.safeParse({
        invoiceId: '2026-27_p-14_2026-10',
        amount: 3000,
        method: 'cash',
        idempotencyKey: 'pay-key-123456',
      }).success,
    ).toBe(true);

    expect(
      recordPaymentSchema.safeParse({
        invoiceId: '2026-27_p-14_2026-10',
        amount: -100,
        method: 'cash',
        idempotencyKey: 'pay-key-123456',
      }).success,
    ).toBe(false);

    expect(reversePaymentSchema.safeParse({ paymentId: 'pay-1', note: 'bad' }).success).toBe(false);
    expect(
      reversePaymentSchema.safeParse({ paymentId: 'pay-1', note: 'Entered wrong receipt amount' })
        .success,
    ).toBe(true);
  });
});
