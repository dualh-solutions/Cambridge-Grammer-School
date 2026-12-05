import { describe, expect, it } from 'vitest';
import {
  buildInitialInvoiceLines,
  computeDiscountAmount,
  formatReceiptNo,
  formatVoucherNo,
  recomputeInvoiceTotals,
} from './fees.js';
import type { FeeDiscount, FeeStructure } from '../../shared/types.js';

describe('fee calculation helpers', () => {
  const structure: FeeStructure = {
    id: '2026-27_grade-5',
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
      { feeTypeId: 'lab', name: 'Computer Lab', amount: 500, frequency: 'monthly' },
    ],
  };

  it('computes percent and fixed discounts in integer PKR', () => {
    const pct: FeeDiscount = {
      id: 'd1',
      kind: 'sibling',
      mode: 'percent',
      value: 10,
      appliesTo: 'tuition',
      reason: 'Sibling',
    };
    const fixed: FeeDiscount = {
      id: 'd2',
      kind: 'custom',
      mode: 'fixed',
      value: 1000,
      appliesTo: 'tuition',
      reason: 'Merit',
    };
    expect(computeDiscountAmount(pct, 4500)).toBe(450);
    expect(computeDiscountAmount(fixed, 4500)).toBe(1000);
    expect(computeDiscountAmount(fixed, 600)).toBe(600);
  });

  it('builds monthly lines including matching billMonth items and discounts', () => {
    const discounts: FeeDiscount[] = [
      {
        id: 'd1',
        kind: 'sibling',
        mode: 'percent',
        value: 10,
        appliesTo: 'tuition',
        reason: 'Sibling',
      },
    ];

    const octLines = buildInitialInvoiceLines('2026-10', structure, discounts);
    // Tuition 4500 + Lab 500 - 450 = 4550 (Annual fund excluded since billMonth is 2026-08)
    expect(recomputeInvoiceTotals(octLines, 0)).toEqual({
      total: 4550,
      balance: 4550,
      status: 'unpaid',
    });

    const augLines = buildInitialInvoiceLines('2026-08', structure, discounts);
    // Tuition 4500 + Annual 3000 + Lab 500 - 450 = 7550
    expect(recomputeInvoiceTotals(augLines, 0).total).toBe(7550);
  });

  it('tracks partial, paid, and waived fines accurately', () => {
    const lines = [
      { id: 't', kind: 'tuition' as const, label: 'Tuition Oct 2026', amount: 4500 },
      { id: 'd', kind: 'discount' as const, label: 'Sibling 10%', amount: -450 },
      { id: 'f', kind: 'fine' as const, label: 'Late fee', amount: 200, waived: false },
    ];
    // Total = 4250; payment 3000 -> partial, balance 1250
    expect(recomputeInvoiceTotals(lines, 3000)).toEqual({
      total: 4250,
      balance: 1250,
      status: 'partial',
    });
    // Pay remaining 1250 -> paid, balance 0 (3000 + 1250 on 4250 -> paid)
    expect(recomputeInvoiceTotals(lines, 4250)).toEqual({
      total: 4250,
      balance: 0,
      status: 'paid',
    });

    // Waive fine -> total drops to 4050
    const waivedLines = lines.map((l) => (l.id === 'f' ? { ...l, waived: true } : l));
    expect(recomputeInvoiceTotals(waivedLines, 3000)).toEqual({
      total: 4050,
      balance: 1050,
      status: 'partial',
    });
  });

  it('formats sequential voucher and receipt numbers', () => {
    expect(formatVoucherNo(482)).toBe('V-000482');
    expect(formatReceiptNo(931)).toBe('R-000931');
  });
});
