import { useMemo, useState } from 'react';
import type { Invoice, InvoiceStatus, PaymentRecord } from '@shared/types';
import { Printer } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, Money, PageHeader } from '../../components/ui/Card';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useAuth } from '../auth/useAuth';
import { useSchoolSettings } from '../setup/useSetupQueries';
import { formatFeeDate } from './feesApi';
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
      <PageHeader
        title="My fees & vouchers"
        description="View monthly fee vouchers, due dates, and payment receipts."
      />

      {/* Balance hero card */}
      <Card
        className={`border-l-4 ${
          totalDue > 0 ? 'border-l-status-danger' : 'border-l-status-success'
        }`}
      >
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-ink-muted">Total payable balance</p>
            <p
              className={`mt-1 font-mono text-2xl font-bold tabular-nums ${
                totalDue > 0 ? 'text-status-danger' : 'text-status-success'
              }`}
            >
              <Money value={totalDue} />
            </p>
          </div>
          <Badge variant={totalDue > 0 ? 'danger' : 'success'} dot>
            {totalDue > 0 ? 'Dues pending' : 'All settled'}
          </Badge>
        </CardBody>
      </Card>

      {/* Vouchers */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-ink">Fee vouchers</h2>
        {invoices.length === 0 ? (
          <EmptyState
            title="No fee vouchers yet"
            description="Your monthly fee vouchers will appear here once issued by the school."
          />
        ) : (
          <div className="space-y-3">
            {invoices.map((inv) => (
              <Card key={inv.id}>
                <CardBody>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold tabular-nums text-ink">
                          {inv.month}
                        </h3>
                        <Badge variant={statusBadgeVariant(inv.status)} dot>
                          {inv.status}
                        </Badge>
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
                          <Money value={inv.balance} />
                        </p>
                      </div>
                      <Button size="sm" variant="secondary" onClick={() => setPrintingInvoice(inv)}>
                        <Printer className="h-3.5 w-3.5" />
                        Print
                      </Button>
                    </div>
                  </div>

                  <div className="mt-3 border-t border-border pt-2.5">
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
                          <span className="font-mono tabular-nums">
                            <Money value={line.amount} />
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-2 flex justify-between border-t border-border pt-2 text-xs font-semibold tabular-nums text-ink">
                      <span>
                        Total: <Money value={inv.total} />
                      </span>
                      <span>
                        Paid: <Money value={inv.paidTotal} />
                      </span>
                    </div>
                  </div>
                </CardBody>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Payment History Timeline */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-ink">Payment history</h2>
        {payments.length === 0 ? (
          <EmptyState
            title="No payments recorded"
            description="Receipts will appear here after payments are recorded at the school office."
          />
        ) : (
          <Card>
            <CardBody>
              <ol className="relative space-y-4 border-l-2 border-border pl-5">
                {payments.map((p) => (
                  <li key={p.id} className="relative">
                    <span
                      className={`absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface ${
                        p.type === 'reversal' ? 'bg-status-danger' : 'bg-status-success'
                      }`}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-ink">
                            {p.receiptNo}
                          </span>
                          {p.type === 'reversal' && <Badge variant="danger">Reversal</Badge>}
                          <Badge variant="neutral">{p.method.toUpperCase()}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs tabular-nums text-ink-muted">
                          {formatFeeDate(p.receivedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            p.amount < 0 ? 'text-status-danger' : 'text-ink'
                          }`}
                        >
                          {p.amount < 0 ? '-' : ''}
                          <Money value={p.amount} />
                        </span>
                        <Button size="sm" variant="ghost" onClick={() => setPrintingReceipt(p)}>
                          <Printer className="h-3.5 w-3.5" />
                          Receipt
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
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
