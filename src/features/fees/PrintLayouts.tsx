import { useEffect, useState } from 'react';
import type { Invoice, PaymentRecord, SchoolSettings } from '@shared/types';
import { Button } from '../../components/ui/Button';
import { getDownloadUrl } from '../people/peopleApi';
import { formatFeeDate, formatPKR } from './feesApi';

function triggerPrint() {
  document.body.classList.add('printing-fee-doc');
  const cleanup = () => {
    document.body.classList.remove('printing-fee-doc');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
  // Fallback cleanup if afterprint doesn't fire in some browsers
  setTimeout(cleanup, 1500);
}

function useSchoolLogoUrl(logoKey: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!logoKey) {
      setUrl(null);
      return;
    }
    let active = true;
    getDownloadUrl(logoKey)
      .then((res) => {
        if (active) setUrl(res);
      })
      .catch(() => {
        if (active) setUrl(null);
      });
    return () => {
      active = false;
    };
  }, [logoKey]);
  return url;
}

function VoucherCopy({
  copyLabel,
  invoice,
  previousDues,
  school,
  logoUrl,
}: {
  copyLabel: string;
  invoice: Invoice;
  previousDues: number;
  school: SchoolSettings;
  logoUrl: string | null;
}) {
  const totalPayable = invoice.balance + previousDues;

  return (
    <div className="rounded border border-slate-300 bg-white p-4 text-slate-900">
      <div className="flex items-start justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-3">
          {logoUrl && <img src={logoUrl} alt={school.name} className="h-10 w-10 object-contain" />}
          <div>
            <h3 className="text-base font-bold leading-tight">{school.name}</h3>
            {school.address && <p className="text-xs text-slate-600">{school.address}</p>}
            {school.phone && <p className="text-xs text-slate-600">Tel: {school.phone}</p>}
          </div>
        </div>
        <div className="text-right">
          <span className="inline-block rounded border border-slate-300 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
            {copyLabel}
          </span>
          <p className="mt-1 font-mono text-xs font-semibold">{invoice.voucherNo}</p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <div>
          <span className="text-slate-500">Student:</span>{' '}
          <strong className="text-slate-900">{invoice.studentName}</strong>
        </div>
        <div>
          <span className="text-slate-500">Admission No.:</span>{' '}
          <span className="font-mono">{invoice.admissionNo || invoice.studentId}</span>
        </div>
        <div>
          <span className="text-slate-500">Class / Section:</span> {invoice.sectionName}
        </div>
        <div>
          <span className="text-slate-500">Billing Month:</span> <strong>{invoice.month}</strong>
        </div>
        <div>
          <span className="text-slate-500">Due Date:</span>{' '}
          <strong className="text-slate-900">{invoice.dueDate}</strong>
        </div>
        <div>
          <span className="text-slate-500">Status:</span>{' '}
          <span className="uppercase font-semibold">{invoice.status}</span>
        </div>
      </div>

      <table className="mt-3 w-full border-collapse text-xs">
        <thead>
          <tr className="border-y border-slate-300 bg-slate-50 text-left">
            <th className="py-1.5 pr-2 font-semibold">Description</th>
            <th className="py-1.5 text-right font-semibold">Amount (PKR)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {invoice.lines.map((line) => (
            <tr key={line.id} className={line.waived ? 'text-slate-400 line-through' : ''}>
              <td className="py-1 pr-2">
                {line.label}
                {line.waived && (
                  <span className="ml-1 text-[10px] font-medium no-underline text-slate-600">
                    (Waived{line.waiveReason ? `: ${line.waiveReason}` : ''})
                  </span>
                )}
              </td>
              <td className="py-1 text-right font-mono tabular-nums">{formatPKR(line.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-slate-300 text-xs">
          <tr>
            <td className="pt-1.5 font-medium">Current Month Total</td>
            <td className="pt-1.5 text-right font-mono font-medium tabular-nums">
              {formatPKR(invoice.total)}
            </td>
          </tr>
          {invoice.paidTotal > 0 && (
            <tr>
              <td className="py-0.5 text-slate-600">Already Paid</td>
              <td className="py-0.5 text-right font-mono tabular-nums text-slate-600">
                -{formatPKR(invoice.paidTotal)}
              </td>
            </tr>
          )}
          <tr>
            <td className="py-0.5">Current Voucher Balance</td>
            <td className="py-0.5 text-right font-mono tabular-nums">
              {formatPKR(invoice.balance)}
            </td>
          </tr>
          {previousDues > 0 && (
            <tr>
              <td className="py-0.5 font-medium text-red-700">Previous Unpaid Dues</td>
              <td className="py-0.5 text-right font-mono font-medium tabular-nums text-red-700">
                {formatPKR(previousDues)}
              </td>
            </tr>
          )}
          <tr className="border-t border-slate-300 text-sm font-bold">
            <td className="pt-1.5">Total Payable</td>
            <td className="pt-1.5 text-right font-mono tabular-nums">{formatPKR(totalPayable)}</td>
          </tr>
        </tfoot>
      </table>

      <div className="mt-4 flex items-center justify-between border-t border-dashed border-slate-300 pt-2 text-[11px] text-slate-500">
        <span>Payable in Cash / Bank at school office</span>
        <span>Receiver Signature: _______________</span>
      </div>
    </div>
  );
}

export function PrintFeeVoucherModal({
  invoice,
  previousDues,
  school,
  onClose,
}: {
  invoice: Invoice;
  previousDues: number;
  school: SchoolSettings;
  onClose: () => void;
}) {
  const logoUrl = useSchoolLogoUrl(school.logoKey);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4">
      <div
        id="fee-print-area"
        className="w-full max-w-3xl rounded-lg border border-border bg-white p-6 shadow-xl"
      >
        <div className="no-print mb-4 flex items-center justify-between border-b border-border pb-3">
          <h2 className="text-base font-semibold text-ink">
            Fee Voucher Preview · {invoice.voucherNo}
          </h2>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
            <Button size="sm" onClick={triggerPrint}>
              Print Voucher
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 print:grid-cols-2 print:gap-4">
          <VoucherCopy
            copyLabel="School Office Copy"
            invoice={invoice}
            previousDues={previousDues}
            school={school}
            logoUrl={logoUrl}
          />
          <VoucherCopy
            copyLabel="Parent / Student Copy"
            invoice={invoice}
            previousDues={previousDues}
            school={school}
            logoUrl={logoUrl}
          />
        </div>
      </div>
    </div>
  );
}

export function PrintBulkVouchersModal({
  items,
  school,
  onClose,
}: {
  items: Array<{ invoice: Invoice; previousDues: number }>;
  school: SchoolSettings;
  onClose: () => void;
}) {
  const logoUrl = useSchoolLogoUrl(school.logoKey);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4">
      <div
        id="fee-print-area"
        className="w-full max-w-4xl rounded-lg border border-border bg-white p-6 shadow-xl"
      >
        <div className="no-print mb-4 flex items-center justify-between border-b border-border pb-3">
          <div>
            <h2 className="text-base font-semibold text-ink">
              Bulk Print Vouchers ({items.length})
            </h2>
            <p className="text-xs text-ink-muted">
              Each student voucher prints on its own page (Office + Parent copy).
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
            <Button size="sm" onClick={triggerPrint} disabled={items.length === 0}>
              Print All ({items.length})
            </Button>
          </div>
        </div>

        <div className="space-y-8 print:space-y-0">
          {items.map(({ invoice, previousDues }) => (
            <div
              key={invoice.id}
              className="grid grid-cols-1 gap-6 border-b border-dashed border-slate-300 pb-6 last:border-b-0 last:pb-0 md:grid-cols-2 print:grid-cols-2 print:gap-4 print:border-b-0 print:pb-0 print:break-after-page last:print:break-after-auto"
            >
              <VoucherCopy
                copyLabel="School Office Copy"
                invoice={invoice}
                previousDues={previousDues}
                school={school}
                logoUrl={logoUrl}
              />
              <VoucherCopy
                copyLabel="Parent / Student Copy"
                invoice={invoice}
                previousDues={previousDues}
                school={school}
                logoUrl={logoUrl}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PrintPaymentReceiptModal({
  payment,
  invoice,
  school,
  isReversed,
  onClose,
}: {
  payment: PaymentRecord;
  invoice?: Invoice;
  school: SchoolSettings;
  isReversed?: boolean;
  onClose: () => void;
}) {
  const logoUrl = useSchoolLogoUrl(school.logoKey);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4">
      <div
        id="fee-print-area"
        className="w-full max-w-md rounded-lg border border-border bg-white p-6 shadow-xl"
      >
        <div className="no-print mb-4 flex items-center justify-between border-b border-border pb-3">
          <h2 className="text-base font-semibold text-ink">
            Payment Receipt · {payment.receiptNo}
          </h2>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
            <Button size="sm" onClick={triggerPrint}>
              Print Receipt
            </Button>
          </div>
        </div>

        <div className="rounded border border-slate-300 bg-white p-4 text-slate-900">
          <div className="flex items-start justify-between border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2.5">
              {logoUrl && (
                <img src={logoUrl} alt={school.name} className="h-9 w-9 object-contain" />
              )}
              <div>
                <h3 className="text-sm font-bold">{school.name}</h3>
                {school.phone && <p className="text-[11px] text-slate-600">Tel: {school.phone}</p>}
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {payment.type === 'reversal' ? 'Reversal' : 'Fee Receipt'}
              </p>
              <p className="font-mono text-xs font-bold">{payment.receiptNo}</p>
            </div>
          </div>

          {isReversed && (
            <div className="mt-2 rounded border border-red-300 bg-red-50 px-2 py-1 text-center text-xs font-semibold text-red-700">
              REVERSED ENTRY
            </div>
          )}

          <dl className="mt-3 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <dt className="text-slate-500">Date:</dt>
              <dd className="font-medium">{formatFeeDate(payment.receivedAt)}</dd>
            </div>
            {invoice && (
              <>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Student:</dt>
                  <dd className="font-medium">{invoice.studentName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Voucher:</dt>
                  <dd className="font-mono">
                    {invoice.voucherNo} ({invoice.month})
                  </dd>
                </div>
              </>
            )}
            <div className="flex justify-between">
              <dt className="text-slate-500">Method:</dt>
              <dd className="uppercase font-medium">{payment.method}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
              <dt>Amount {payment.type === 'reversal' ? 'Reversed' : 'Received'}:</dt>
              <dd className="font-mono tabular-nums">{formatPKR(payment.amount)}</dd>
            </div>
            {invoice && (
              <div className="flex justify-between text-xs text-slate-600">
                <dt>Remaining Voucher Balance:</dt>
                <dd className="font-mono tabular-nums">{formatPKR(invoice.balance)}</dd>
              </div>
            )}
            {payment.note && (
              <div className="pt-1 text-[11px] text-slate-600">
                <span className="font-medium">Note:</span> {payment.note}
              </div>
            )}
          </dl>

          <p className="mt-5 border-t border-dashed border-slate-300 pt-2 text-right text-[11px] text-slate-500">
            Authorized Signature: _______________
          </p>
        </div>
      </div>
    </div>
  );
}
