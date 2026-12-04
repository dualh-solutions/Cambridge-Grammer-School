import { useMemo, useState } from 'react';
import type { Invoice, InvoiceStatus, PaymentRecord } from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../auth/useAuth';
import { useSchoolSettings } from '../setup/useSetupQueries';
import { formatFeeDate, formatPKR } from './feesApi';
import { PrintFeeVoucherModal, PrintPaymentReceiptModal } from './PrintLayouts';
import { useStudentInvoices, useStudentPayments } from './useFeesQueries';

function statusBadgeVariant(status: InvoiceStatus): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'paid') return 'success';
  if (status === 'partial') return 'warning';
  if (status === 'unpaid') return 'danger';
  return 'neutral';
}

export function StudentFeesPage() {
  const { state } = useAuth();
  const studentId = state.status === 'authenticated' ? (state.user.entityId ?? '') : '';

  const schoolQuery = useSchoolSettings();
  const invoicesQuery = useStudentInvoices(studentId);
  const paymentsQuery = useStudentPayments(studentId);

  const [printingInvoice, setPrintingInvoice] = useState<Invoice | null>(null);
  const [printingReceipt, setPrintingReceipt] = useState<PaymentRecord | null>(null);

  const invoices = useMemo(() => invoicesQuery.data ?? [], [invoicesQuery.data]);
  const payments = useMemo(() => paymentsQuery.data ?? [], [paymentsQuery.data]);

  const totalDue = useMemo(
    () =>
      invoices
        .filter((i) => i.status !== 'void' && i.balance > 0)
        .reduce((sum, i) => sum + i.balance, 0),
    [invoices],
  );

  const reversedIds = useMemo(
    () =>
      new Set(
        payments.filter((p) => p.type === 'reversal' && p.reversalOf).map((p) => p.reversalOf!),
      ),
    [payments],
  );

  if (schoolQuery.isLoading || invoicesQuery.isLoading || paymentsQuery.isLoading) {
    return <SkeletonRows rows={6} />;
  }

  if (schoolQuery.isError || invoicesQuery.isError || paymentsQuery.isError) {
    const err = schoolQuery.error ?? invoicesQuery.error ?? paymentsQuery.error;
    return (
      <ErrorState
        message="Could not load your fee records."
        code={err instanceof Error ? err.message : undefined}
        onRetry={() => {
          void schoolQuery.refetch();
          void invoicesQuery.refetch();
          void paymentsQuery.refetch();
        }}
      />
    );
  }

  const school = schoolQuery.data!;

  return (
    <div className="space-y-6">
      {/* Header + Balance card */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink">My Fees & Vouchers</h1>
          <p className="mt-1 text-sm text-ink-muted">
            View monthly fee vouchers, due dates, and payment receipts.
          </p>
        </div>
        <div className="rounded-md bg-surface-page px-4 py-2 text-right">
          <p className="text-xs text-ink-muted">Total Payable Balance</p>
          <p
            className={`font-mono text-2xl font-bold tabular-nums ${
              totalDue > 0 ? 'text-status-danger' : 'text-status-success'
            }`}
          >
            {formatPKR(totalDue)}
          </p>
        </div>
      </div>

      {/* Vouchers */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-ink">Fee Vouchers</h2>
        {invoices.length === 0 ? (
          <EmptyState
            title="No fee vouchers yet"
            description="Your monthly fee vouchers will appear here once issued by the school."
          />
        ) : (
          <div className="space-y-3">
            {invoices.map((inv) => (
              <div
                key={inv.id}
                className="rounded-lg border border-border bg-surface p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-ink">{inv.month}</h3>
                      <Badge variant={statusBadgeVariant(inv.status)}>{inv.status}</Badge>
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-ink-muted">
                      {inv.voucherNo} · {inv.sectionName} · Due {inv.dueDate}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-xs text-ink-muted">Balance</p>
                      <p
                        className={`font-mono text-base font-bold tabular-nums ${
                          inv.balance > 0 ? 'text-status-danger' : 'text-status-success'
                        }`}
                      >
                        {formatPKR(inv.balance)}
                      </p>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => setPrintingInvoice(inv)}>
                      Print
                    </Button>
                  </div>
                </div>

                <div className="mt-3 border-t border-border pt-2">
                  <ul className="space-y-1 text-xs">
                    {inv.lines.map((line) => (
                      <li
                        key={line.id}
                        className={`flex justify-between ${
                          line.waived ? 'text-ink-muted line-through' : 'text-ink'
                        }`}
                      >
                        <span>
                          {line.label}
                          {line.waived ? ' (Waived)' : ''}
                        </span>
                        <span className="font-mono tabular-nums">{formatPKR(line.amount)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2 flex justify-between border-t border-border pt-2 text-xs font-semibold text-ink">
                    <span>Total: {formatPKR(inv.total)}</span>
                    <span>Paid: {formatPKR(inv.paidTotal)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Payment History */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-ink">Payment History</h2>
        {payments.length === 0 ? (
          <EmptyState
            title="No payments recorded"
            description="Receipts will appear here after payments are recorded at the school office."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="min-w-full divide-y divide-border text-sm">
              <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Receipt #</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono text-xs">
                      {p.receiptNo}{' '}
                      {p.type === 'reversal' && <Badge variant="danger">Reversal</Badge>}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-muted">
                      {formatFeeDate(p.receivedAt)}
                    </td>
                    <td className="px-4 py-3 text-xs uppercase">{p.method}</td>
                    <td
                      className={`px-4 py-3 text-right font-mono tabular-nums font-medium ${
                        p.amount < 0 ? 'text-status-danger' : 'text-ink'
                      }`}
                    >
                      {formatPKR(p.amount)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setPrintingReceipt(p)}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        Print
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {printingInvoice && (
        <PrintFeeVoucherModal
          invoice={printingInvoice}
          previousDues={invoices
            .filter((i) => i.month < printingInvoice.month && i.status !== 'void' && i.balance > 0)
            .reduce((sum, i) => sum + i.balance, 0)}
          school={school}
          onClose={() => setPrintingInvoice(null)}
        />
      )}

      {printingReceipt && (
        <PrintPaymentReceiptModal
          payment={printingReceipt}
          invoice={invoices.find((i) => i.id === printingReceipt.invoiceId)}
          school={school}
          isReversed={reversedIds.has(printingReceipt.id)}
          onClose={() => setPrintingReceipt(null)}
        />
      )}
    </div>
  );
}
