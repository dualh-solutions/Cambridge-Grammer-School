import type { FeeDiscount, FeeStructure, InvoiceLine, InvoiceStatus } from '../../shared/types.js';

const MONTH_ABBR = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatMonthLabel(month: string): string {
  const [y, m] = month.split('-');
  const idx = Number(m) - 1;
  if (idx >= 0 && idx < 12) {
    return `${MONTH_ABBR[idx]} ${y}`;
  }
  return month;
}

export function formatVoucherNo(seq: number): string {
  return `V-${String(seq).padStart(6, '0')}`;
}

export function formatReceiptNo(seq: number): string {
  return `R-${String(seq).padStart(6, '0')}`;
}

export function computeDueDate(month: string, dueDay: number): string {
  const clamped = Math.max(1, Math.min(28, Math.round(dueDay || 10)));
  return `${month}-${String(clamped).padStart(2, '0')}`;
}

export function computeDiscountAmount(discount: FeeDiscount, baseAmount: number): number {
  if (baseAmount <= 0 || discount.value <= 0) return 0;
  if (discount.mode === 'percent') {
    const pct = Math.min(100, Math.max(0, discount.value));
    return Math.round((baseAmount * pct) / 100);
  }
  return Math.min(baseAmount, Math.round(discount.value));
}

export function buildInitialInvoiceLines(
  month: string,
  structure: FeeStructure,
  discounts: FeeDiscount[],
): InvoiceLine[] {
  const lines: InvoiceLine[] = [];
  const monthLabel = formatMonthLabel(month);

  if (structure.tuitionMonthly > 0) {
    lines.push({
      id: 'tuition',
      kind: 'tuition',
      label: `Tuition ${monthLabel}`,
      amount: Math.round(structure.tuitionMonthly),
    });
  }

  let extraTotal = 0;
  for (const item of structure.items) {
    const shouldBill =
      item.frequency === 'monthly' || (Boolean(item.billMonth) && item.billMonth === month);
    if (!shouldBill || item.amount <= 0) continue;
    const amt = Math.round(item.amount);
    extraTotal += amt;
    lines.push({
      id: `item-${item.feeTypeId}`,
      kind: 'charge',
      label: item.name,
      amount: amt,
    });
  }

  // Apply discounts cleanly, capping total discounts so invoice total stays >= 0
  let remainingTuition = Math.round(structure.tuitionMonthly);
  let remainingAll = remainingTuition + extraTotal;

  discounts.forEach((d, idx) => {
    const base = d.appliesTo === 'all' ? remainingAll : remainingTuition;
    const rawDeduction = computeDiscountAmount(d, base);
    const deduction = Math.min(rawDeduction, remainingAll);
    if (deduction <= 0) return;

    remainingAll -= deduction;
    if (d.appliesTo === 'tuition') {
      remainingTuition = Math.max(0, remainingTuition - deduction);
    }

    const suffix = d.mode === 'percent' ? `${d.value}%` : `Rs ${d.value.toLocaleString()}`;
    lines.push({
      id: `disc-${d.id || idx + 1}`,
      kind: 'discount',
      label: `${d.reason} (${suffix})`,
      amount: -deduction,
    });
  });

  return lines;
}

export function recomputeInvoiceTotals(
  lines: InvoiceLine[],
  paidTotal: number,
  currentStatus?: InvoiceStatus,
): { total: number; balance: number; status: InvoiceStatus } {
  const total = lines.reduce((sum, line) => {
    if (line.waived) return sum;
    return sum + Math.round(line.amount);
  }, 0);

  const safePaid = Math.round(paidTotal);
  const balance = total - safePaid;

  if (currentStatus === 'void') {
    return { total, balance, status: 'void' };
  }

  let status: InvoiceStatus = 'unpaid';
  if (balance <= 0 && total >= 0) {
    status = 'paid';
  } else if (safePaid > 0) {
    status = 'partial';
  }

  return { total, balance, status };
}
