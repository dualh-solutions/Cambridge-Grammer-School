import { useEffect, useMemo, useState } from 'react';
import type {
  DiscountKind,
  DiscountMode,
  FeeDiscount,
  FeeStructure,
  FeeStructureItem,
  FeeType,
  Invoice,
  InvoiceStatus,
  PaymentMethod,
  PaymentRecord,
  SchoolClass,
  Student,
} from '@shared/types';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  FileBarChart2,
  Layers,
  Percent,
  Printer,
  Receipt,
  RotateCcw,
  Search,
} from 'lucide-react';
import { toast } from '../../lib/toast';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import {
  Avatar,
  Card,
  CardBody,
  CardHeader,
  Money,
  PageHeader,
  ProgressBar,
  StatCard,
} from '../../components/ui/Card';
import {
  Pagination,
  TableWrapper,
  Tabs,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from '../../components/ui/DataTable';
import { Select } from '../../components/ui/FormControls';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { SkeletonRows, TableSkeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useStudents } from '../people/usePeopleQueries';
import {
  useClasses,
  useFeeTypes,
  useSchoolSettings,
  useSections,
  useSessions,
} from '../setup/useSetupQueries';
import { formatFeeDate, formatPKR } from './feesApi';
import {
  PrintBulkVouchersModal,
  PrintFeeVoucherModal,
  PrintPaymentReceiptModal,
} from './PrintLayouts';
import {
  useAddInvoiceLine,
  useFeeStructures,
  useGenerateInvoices,
  useRecordPayment,
  useReversePayment,
  useSaveFeeStructure,
  useSessionFeeProfiles,
  useSessionInvoices,
  useSessionPayments,
  useUpdateStudentDiscounts,
  useWaiveInvoiceLine,
} from './useFeesQueries';

type FeeTab = 'vouchers' | 'collect' | 'structures' | 'discounts' | 'reports';

function currentMonthISO(): string {
  return new Date().toISOString().slice(0, 7);
}

function statusBadgeVariant(status: InvoiceStatus): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'paid') return 'success';
  if (status === 'partial') return 'warning';
  if (status === 'unpaid') return 'danger';
  return 'neutral';
}

function computePreviousDues(allInvoices: Invoice[], target: Invoice): number {
  return allInvoices
    .filter(
      (inv) =>
        inv.studentId === target.studentId &&
        inv.month < target.month &&
        inv.status !== 'void' &&
        inv.balance > 0,
    )
    .reduce((sum, inv) => sum + inv.balance, 0);
}

export function AdminFeesPage() {
  const [tab, setTab] = useState<FeeTab>('vouchers');
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [selectedStudentForCollect, setSelectedStudentForCollect] = useState<string>('');
  const [selectedInvoiceForCollect, setSelectedInvoiceForCollect] = useState<string>('');

  const schoolQuery = useSchoolSettings();
  const sessionsQuery = useSessions();
  const classesQuery = useClasses();
  const feeTypesQuery = useFeeTypes();
  const studentsQuery = useStudents();

  const sessions = useMemo(() => sessionsQuery.data ?? [], [sessionsQuery.data]);
  const currentSession = sessions.find((s) => s.isCurrent) ?? sessions[0];
  const effectiveSessionId =
    selectedSessionId || schoolQuery.data?.currentSessionId || currentSession?.id || '';

  const sectionsQuery = useSections(effectiveSessionId);
  const structuresQuery = useFeeStructures(effectiveSessionId);
  const profilesQuery = useSessionFeeProfiles(effectiveSessionId);
  const invoicesQuery = useSessionInvoices(effectiveSessionId);
  const paymentsQuery = useSessionPayments(effectiveSessionId);

  const [printingInvoice, setPrintingInvoice] = useState<Invoice | null>(null);
  const [bulkPrintInvoices, setBulkPrintInvoices] = useState<Invoice[] | null>(null);
  const [printingReceipt, setPrintingReceipt] = useState<PaymentRecord | null>(null);

  if (
    schoolQuery.isLoading ||
    sessionsQuery.isLoading ||
    classesQuery.isLoading ||
    feeTypesQuery.isLoading
  ) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 rounded bg-border/60" />
        <SkeletonRows rows={6} />
      </div>
    );
  }

  if (
    schoolQuery.isError ||
    sessionsQuery.isError ||
    classesQuery.isError ||
    feeTypesQuery.isError
  ) {
    const err =
      schoolQuery.error ?? sessionsQuery.error ?? classesQuery.error ?? feeTypesQuery.error;
    return (
      <ErrorState
        message="Could not load fee configuration."
        code={err instanceof Error ? err.message : undefined}
        onRetry={() => {
          void schoolQuery.refetch();
          void sessionsQuery.refetch();
          void classesQuery.refetch();
          void feeTypesQuery.refetch();
        }}
      />
    );
  }

  const classes = classesQuery.data ?? [];
  const sections = sectionsQuery.data ?? [];
  const feeTypes = (feeTypesQuery.data ?? []).filter((f) => f.active);
  const structures = structuresQuery.data ?? [];
  const profiles = profilesQuery.data ?? [];
  const invoices = invoicesQuery.data ?? [];
  const payments = paymentsQuery.data ?? [];
  const students = studentsQuery.data ?? [];
  const school = schoolQuery.data!;

  const reversedIds = new Set(
    payments.filter((p) => p.type === 'reversal' && p.reversalOf).map((p) => p.reversalOf!),
  );

  function jumpToCollect(invoice: Invoice) {
    setSelectedStudentForCollect(invoice.studentId);
    setSelectedInvoiceForCollect(invoice.id);
    setTab('collect');
  }

  const tabs: Array<{ id: FeeTab; label: string; icon: React.ReactNode }> = [
    { id: 'vouchers', label: 'Vouchers', icon: <Receipt className="h-4 w-4" /> },
    { id: 'collect', label: 'Collect payment', icon: <CreditCard className="h-4 w-4" /> },
    { id: 'structures', label: 'Fee structures', icon: <Layers className="h-4 w-4" /> },
    { id: 'discounts', label: 'Discounts', icon: <Percent className="h-4 w-4" /> },
    { id: 'reports', label: 'Defaulters & reports', icon: <FileBarChart2 className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fees & vouchers"
        description="Configure class fee structures, generate monthly vouchers, collect payments, and track dues."
        actions={
          <div className="w-full sm:w-56">
            <Select
              aria-label="Academic session"
              compact
              value={effectiveSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.isCurrent ? '(Current)' : ''}
                </option>
              ))}
            </Select>
          </div>
        }
      />

      <Tabs tabs={tabs} active={tab} onChange={setTab} aria-label="Fee management tabs" />

      {!effectiveSessionId ? (
        <EmptyState
          title="No academic session"
          description="Create an academic session in Classes & Sessions first."
        />
      ) : (
        <>
          {tab === 'vouchers' && (
            <VouchersTab
              sessionId={effectiveSessionId}
              classes={classes}
              sections={sections}
              invoices={invoices}
              isLoading={invoicesQuery.isLoading}
              isError={invoicesQuery.isError}
              error={invoicesQuery.error}
              onRetry={() => void invoicesQuery.refetch()}
              onCollect={jumpToCollect}
              onPrint={setPrintingInvoice}
              onBulkPrint={setBulkPrintInvoices}
            />
          )}

          {tab === 'collect' && (
            <CollectPaymentTab
              sessionId={effectiveSessionId}
              students={students}
              invoices={invoices}
              payments={payments}
              reversedIds={reversedIds}
              selectedStudentId={selectedStudentForCollect}
              onSelectStudent={(id) => {
                setSelectedStudentForCollect(id);
                setSelectedInvoiceForCollect('');
              }}
              selectedInvoiceId={selectedInvoiceForCollect}
              onSelectInvoice={setSelectedInvoiceForCollect}
              onPrintReceipt={setPrintingReceipt}
              onPrintVoucher={setPrintingInvoice}
            />
          )}

          {tab === 'structures' && (
            <StructuresTab
              sessionId={effectiveSessionId}
              classes={classes}
              feeTypes={feeTypes}
              structures={structures}
              isLoading={structuresQuery.isLoading}
            />
          )}

          {tab === 'discounts' && (
            <DiscountsTab
              sessionId={effectiveSessionId}
              students={students}
              profiles={profiles}
              isLoading={profilesQuery.isLoading || studentsQuery.isLoading}
            />
          )}

          {tab === 'reports' && (
            <ReportsTab
              invoices={invoices}
              payments={payments}
              onCollect={jumpToCollect}
              onPrintVoucher={setPrintingInvoice}
            />
          )}
        </>
      )}

      {printingInvoice && (
        <PrintFeeVoucherModal
          invoice={printingInvoice}
          previousDues={computePreviousDues(invoices, printingInvoice)}
          school={school}
          onClose={() => setPrintingInvoice(null)}
        />
      )}

      {bulkPrintInvoices && (
        <PrintBulkVouchersModal
          items={bulkPrintInvoices.map((inv) => ({
            invoice: inv,
            previousDues: computePreviousDues(invoices, inv),
          }))}
          school={school}
          onClose={() => setBulkPrintInvoices(null)}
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

// ─── Tab 1: Vouchers ──────────────────────────────────────────────────────────

function VouchersTab({
  sessionId,
  classes,
  sections,
  invoices,
  isLoading,
  isError,
  error,
  onRetry,
  onCollect,
  onPrint,
  onBulkPrint,
}: {
  sessionId: string;
  classes: SchoolClass[];
  sections: Array<{ id: string; classId: string; displayName: string }>;
  invoices: Invoice[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  onCollect: (inv: Invoice) => void;
  onPrint: (inv: Invoice) => void;
  onBulkPrint: (invs: Invoice[]) => void;
}) {
  const [genMonth, setGenMonth] = useState(currentMonthISO());
  const [genClassId, setGenClassId] = useState('');
  const [genSectionId, setGenSectionId] = useState('');
  const [missingClassesWarn, setMissingClassesWarn] = useState<string[]>([]);

  const [filterMonth, setFilterMonth] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | InvoiceStatus>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;
  const [detailInvoiceId, setDetailInvoiceId] = useState<string | null>(null);

  const genMut = useGenerateInvoices(sessionId);

  async function handleGenerate() {
    setMissingClassesWarn([]);
    const res = await genMut.mutateAsync({
      sessionId,
      month: genMonth,
      ...(genClassId ? { classId: genClassId } : {}),
      ...(genSectionId ? { sectionId: genSectionId } : {}),
    });
    if (res.missingStructureClasses.length > 0) {
      setMissingClassesWarn(res.missingStructureClasses);
    }
  }

  const months = useMemo(
    () => Array.from(new Set(invoices.map((i) => i.month))).sort((a, b) => b.localeCompare(a)),
    [invoices],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (filterMonth && inv.month !== filterMonth) return false;
      if (filterStatus !== 'all' && inv.status !== filterStatus) return false;
      if (q) {
        const hit =
          inv.studentName.toLowerCase().includes(q) ||
          (inv.admissionNo ?? inv.studentId).toLowerCase().includes(q) ||
          inv.voucherNo.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [invoices, filterMonth, filterStatus, search]);

  useEffect(() => {
    setPage(1);
  }, [filterMonth, filterStatus, search]);

  const paged = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page],
  );

  const detailInvoice = invoices.find((i) => i.id === detailInvoiceId) ?? null;

  return (
    <div className="space-y-5">
      {/* Generate Monthly Vouchers bar */}
      <Card>
        <CardHeader
          title="Generate monthly vouchers"
          description="Safe to re-run — students who already have a voucher for the selected month are skipped."
        />
        <CardBody>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Input
              id="gen-month"
              label="Month"
              type="month"
              value={genMonth}
              onChange={(e) => setGenMonth(e.target.value)}
            />

            <Select
              id="gen-class"
              label="Class (optional)"
              value={genClassId}
              onChange={(e) => {
                setGenClassId(e.target.value);
                setGenSectionId('');
              }}
            >
              <option value="">All classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>

            <Select
              id="gen-section"
              label="Section (optional)"
              value={genSectionId}
              onChange={(e) => setGenSectionId(e.target.value)}
            >
              <option value="">All sections</option>
              {sections
                .filter((s) => !genClassId || s.classId === genClassId)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.displayName}
                  </option>
                ))}
            </Select>

            <div className="flex items-end">
              <Button
                className="w-full"
                loading={genMut.isPending}
                disabled={!genMonth}
                onClick={() => void handleGenerate()}
              >
                <Receipt className="h-4 w-4" />
                Generate vouchers
              </Button>
            </div>
          </div>

          {missingClassesWarn.length > 0 && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-status-warning/30 bg-status-warning-soft px-3 py-2 text-xs text-status-warning">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Skipped students in class(es) without a configured fee structure:{' '}
                <strong>{missingClassesWarn.join(', ')}</strong>. Set tuition in the{' '}
                <strong>Fee structures</strong> tab first.
              </span>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Filters */}
      <Card>
        <CardBody className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input
            label="Search student or voucher #"
            placeholder="Name, admission no., V-000001..."
            leadingIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            id="filter-month"
            label="Month"
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
          >
            <option value="">All months</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Select>
          <Select
            id="filter-status"
            label="Status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'all' | InvoiceStatus)}
          >
            <option value="all">All statuses</option>
            <option value="unpaid">Unpaid</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
          </Select>
        </CardBody>
      </Card>

      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-ink-muted tabular-nums">
            {filtered.length} voucher(s) matching filters
          </p>
          <Button size="sm" variant="secondary" onClick={() => onBulkPrint(filtered)}>
            <Printer className="h-4 w-4" />
            Bulk print ({filtered.length})
          </Button>
        </div>
      )}

      {/* Vouchers table */}
      {isLoading ? (
        <TableSkeleton rows={6} />
      ) : isError ? (
        <ErrorState
          message="Could not load vouchers."
          code={error instanceof Error ? error.message : undefined}
          onRetry={onRetry}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No vouchers found"
          description="Configure fee structures for your classes and click Generate vouchers above."
        />
      ) : (
        <>
          <TableWrapper>
            <THead>
              <tr>
                <TH>Voucher #</TH>
                <TH>Student</TH>
                <TH>Section</TH>
                <TH>Month</TH>
                <TH align="right">Total</TH>
                <TH align="right">Paid</TH>
                <TH align="right">Balance</TH>
                <TH>Status</TH>
                <TH align="right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {paged.map((inv) => (
                <TR key={inv.id}>
                  <TD className="font-mono text-xs text-ink">{inv.voucherNo}</TD>
                  <TD>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={inv.studentName} size={28} />
                      <div>
                        <div className="font-medium text-ink">{inv.studentName}</div>
                        <div className="font-mono text-xs text-ink-muted">
                          {inv.admissionNo || inv.studentId}
                        </div>
                      </div>
                    </div>
                  </TD>
                  <TD className="text-ink-muted">{inv.sectionName}</TD>
                  <TD className="tabular-nums text-ink-muted">{inv.month}</TD>
                  <TD align="right" numeric>
                    <Money value={inv.total} />
                  </TD>
                  <TD align="right" numeric className="text-ink-muted">
                    <Money value={inv.paidTotal} />
                  </TD>
                  <TD align="right" numeric className="font-semibold text-ink">
                    <Money value={inv.balance} />
                  </TD>
                  <TD>
                    <Badge variant={statusBadgeVariant(inv.status)} dot>
                      {inv.status}
                    </Badge>
                  </TD>
                  <TD align="right">
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setDetailInvoiceId(inv.id)}
                      >
                        Lines / Fine
                      </Button>
                      {inv.balance > 0 && (
                        <Button size="sm" onClick={() => onCollect(inv)}>
                          Collect
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => onPrint(inv)}>
                        <Printer className="h-3.5 w-3.5" />
                        Print
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </TableWrapper>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={filtered.length}
            onPageChange={setPage}
          />
        </>
      )}

      {detailInvoice && (
        <InvoiceDetailModal
          sessionId={sessionId}
          invoice={detailInvoice}
          onClose={() => setDetailInvoiceId(null)}
        />
      )}
    </div>
  );
}

function InvoiceDetailModal({
  sessionId,
  invoice,
  onClose,
}: {
  sessionId: string;
  invoice: Invoice;
  onClose: () => void;
}) {
  const addLineMut = useAddInvoiceLine(sessionId);
  const waiveMut = useWaiveInvoiceLine(sessionId);

  const [kind, setKind] = useState<'fine' | 'charge' | 'discount' | 'adjustment'>('fine');
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [waivingLineId, setWaivingLineId] = useState<string | null>(null);
  const [waiveReason, setWaiveReason] = useState('');

  async function handleAddLine(e: React.FormEvent) {
    e.preventDefault();
    const num = Math.round(Number(amount));
    if (!label.trim() || !num) return;
    const signedAmount = kind === 'discount' ? -Math.abs(num) : num;
    await addLineMut.mutateAsync({
      invoiceId: invoice.id,
      kind,
      label: label.trim(),
      amount: signedAmount,
    });
    setLabel('');
    setAmount('');
  }

  async function handleWaive() {
    if (!waivingLineId || waiveReason.trim().length < 5) return;
    await waiveMut.mutateAsync({
      invoiceId: invoice.id,
      lineId: waivingLineId,
      reason: waiveReason.trim(),
    });
    setWaivingLineId(null);
    setWaiveReason('');
  }

  return (
    <Modal open title={`Voucher ${invoice.voucherNo} · ${invoice.studentName}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex justify-between rounded-md bg-surface-page px-3 py-2 text-xs">
          <span>
            Total: <strong>{formatPKR(invoice.total)}</strong>
          </span>
          <span>
            Paid: <strong>{formatPKR(invoice.paidTotal)}</strong>
          </span>
          <span>
            Balance: <strong>{formatPKR(invoice.balance)}</strong>
          </span>
        </div>

        {/* Lines */}
        <ul className="max-h-60 divide-y divide-border overflow-y-auto rounded-md border border-border text-sm">
          {invoice.lines.map((line) => (
            <li key={line.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <div className={line.waived ? 'text-ink-muted line-through' : 'text-ink'}>
                <span className="font-medium">{line.label}</span>
                <span className="ml-2 text-xs uppercase text-ink-muted">[{line.kind}]</span>
                {line.waived && (
                  <p className="text-xs no-underline text-status-warning">
                    Waived: {line.waiveReason}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs tabular-nums">{formatPKR(line.amount)}</span>
                {(line.kind === 'fine' || line.kind === 'charge') &&
                  !line.waived &&
                  invoice.balance >= line.amount && (
                    <button
                      type="button"
                      onClick={() => {
                        setWaivingLineId(line.id);
                        setWaiveReason('');
                      }}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Waive
                    </button>
                  )}
              </div>
            </li>
          ))}
        </ul>

        {waivingLineId && (
          <div className="space-y-2 rounded-md border border-yellow-300 bg-yellow-50 p-3">
            <p className="text-xs font-medium text-yellow-900">Enter reason to waive line:</p>
            <Input
              label=""
              placeholder="e.g. Fee submitted before due date"
              value={waiveReason}
              onChange={(e) => setWaiveReason(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setWaivingLineId(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                loading={waiveMut.isPending}
                disabled={waiveReason.trim().length < 5}
                onClick={() => void handleWaive()}
              >
                Confirm Waive
              </Button>
            </div>
          </div>
        )}

        {/* Add line form */}
        <form onSubmit={handleAddLine} className="space-y-3 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase text-ink-muted">
            Add Fine / Charge / Adjustment
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="line-kind" className="mb-1 block text-xs font-medium text-ink-muted">
                Type
              </label>
              <select
                id="line-kind"
                value={kind}
                onChange={(e) =>
                  setKind(e.target.value as 'fine' | 'charge' | 'discount' | 'adjustment')
                }
                className="w-full rounded-md border border-border bg-surface px-2.5 py-2 text-sm text-ink"
              >
                <option value="fine">Fine (+)</option>
                <option value="charge">Extra Charge (+)</option>
                <option value="discount">Discount (-)</option>
                <option value="adjustment">Adjustment (+/-)</option>
              </select>
            </div>
            <Input
              label="Amount (PKR)"
              type="number"
              placeholder="200"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <Input
            label="Label"
            placeholder="e.g. Late fee, Sports day charge"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button
              type="submit"
              loading={addLineMut.isPending}
              disabled={!label.trim() || !Number(amount)}
            >
              Add Line
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

// ─── Tab 2: Collect Payment ───────────────────────────────────────────────────

function CollectPaymentTab({
  sessionId,
  students,
  invoices,
  payments,
  reversedIds,
  selectedStudentId,
  onSelectStudent,
  selectedInvoiceId,
  onSelectInvoice,
  onPrintReceipt,
  onPrintVoucher,
}: {
  sessionId: string;
  students: Student[];
  invoices: Invoice[];
  payments: PaymentRecord[];
  reversedIds: Set<string>;
  selectedStudentId: string;
  onSelectStudent: (id: string) => void;
  selectedInvoiceId: string;
  onSelectInvoice: (id: string) => void;
  onPrintReceipt: (p: PaymentRecord) => void;
  onPrintVoucher: (inv: Invoice) => void;
}) {
  const [search, setSearch] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [note, setNote] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  const [reverseTarget, setReverseTarget] = useState<PaymentRecord | null>(null);
  const [reverseNote, setReverseNote] = useState('');

  const recordMut = useRecordPayment(sessionId);
  const reverseMut = useReversePayment(sessionId);

  const matchingStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const active = students.filter((s) => s.status === 'active');
    if (!q) return active.slice(0, 10);
    return active
      .filter(
        (s) =>
          s.fullName.toLowerCase().includes(q) ||
          s.admissionNo.toLowerCase().includes(q) ||
          s.familyId.toLowerCase().includes(q),
      )
      .slice(0, 12);
  }, [students, search]);

  const student = students.find((s) => s.id === selectedStudentId) ?? null;
  const studentInvoices = useMemo(
    () =>
      invoices
        .filter((i) => i.studentId === selectedStudentId)
        .sort((a, b) => a.month.localeCompare(b.month)),
    [invoices, selectedStudentId],
  );
  const openInvoices = studentInvoices.filter((i) => i.balance > 0 && i.status !== 'void');
  const activeInvoice =
    openInvoices.find((i) => i.id === selectedInvoiceId) ?? openInvoices[0] ?? null;

  const studentPayments = useMemo(
    () => payments.filter((p) => p.studentId === selectedStudentId),
    [payments, selectedStudentId],
  );

  const totalDue = openInvoices.reduce((s, i) => s + i.balance, 0);

  function selectInvoice(inv: Invoice) {
    onSelectInvoice(inv.id);
    setAmountStr(String(inv.balance));
    setIdempotencyKey(crypto.randomUUID());
  }

  async function handleRecord(e: React.FormEvent) {
    e.preventDefault();
    if (!activeInvoice) return;
    const amt = Math.round(Number(amountStr || activeInvoice.balance));
    const res = await recordMut.mutateAsync({
      invoiceId: activeInvoice.id,
      amount: amt,
      method,
      note: note.trim(),
      idempotencyKey,
    });
    setNote('');
    setAmountStr('');
    setIdempotencyKey(crypto.randomUUID());
    onPrintReceipt({
      id: res.paymentId,
      invoiceId: activeInvoice.id,
      studentId: activeInvoice.studentId,
      sessionId,
      type: 'payment',
      amount: res.amount,
      method,
      receiptNo: res.receiptNo,
      receivedAt: new Date().toISOString(),
      receivedBy: 'admin',
      note: note.trim(),
      reversalOf: null,
    });
  }

  async function handleReverse() {
    if (!reverseTarget || reverseNote.trim().length < 5) return;
    await reverseMut.mutateAsync({
      paymentId: reverseTarget.id,
      note: reverseNote.trim(),
    });
    setReverseTarget(null);
    setReverseNote('');
  }

  const enteredAmount = activeInvoice
    ? Math.max(0, Math.round(Number(amountStr || activeInvoice.balance)))
    : 0;
  const remainingAfter = activeInvoice ? Math.max(0, activeInvoice.balance - enteredAmount) : 0;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
      {/* Left column (3/5): student finder + payment entry + ledger */}
      <div className="space-y-5 lg:col-span-3">
        <Card>
          <CardHeader
            title="Find student"
            description="Search by name, admission number, or family ID."
          />
          <CardBody className="space-y-3">
            <Input
              label="Search student"
              placeholder="Search name, admission no., family ID..."
              leadingIcon={<Search className="h-4 w-4" />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-lg border border-border">
              {matchingStudents.length === 0 ? (
                <li className="p-3 text-xs text-ink-muted">No matching students.</li>
              ) : (
                matchingStudents.map((s) => {
                  const due = invoices
                    .filter((i) => i.studentId === s.id && i.balance > 0)
                    .reduce((sum, i) => sum + i.balance, 0);
                  const selected = s.id === selectedStudentId;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectStudent(s.id);
                          setAmountStr('');
                          setIdempotencyKey(crypto.randomUUID());
                        }}
                        className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-sm transition-colors ${
                          selected
                            ? 'bg-primary-50 font-medium text-primary'
                            : 'hover:bg-surface-page'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <Avatar name={s.fullName} size={28} />
                          <div>
                            <div className="text-ink">{s.fullName}</div>
                            <div className="font-mono text-xs text-ink-muted">
                              {s.admissionNo} · {s.familyId}
                            </div>
                          </div>
                        </div>
                        {due > 0 && (
                          <span className="font-mono text-xs font-semibold tabular-nums text-status-danger">
                            <Money value={due} />
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </CardBody>
        </Card>

        {!student ? (
          <EmptyState
            title="Select a student"
            description="Choose a student above to view open vouchers and record a payment."
          />
        ) : (
          <>
            {/* Student banner */}
            <Card>
              <CardBody className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar name={student.fullName} size={40} />
                  <div>
                    <h2 className="text-base font-semibold text-ink">
                      {student.fullName}{' '}
                      <span className="font-mono text-xs font-normal text-ink-muted">
                        ({student.admissionNo})
                      </span>
                    </h2>
                    <p className="text-xs text-ink-muted">
                      Guardian: {student.guardianName} · {student.guardianPhone}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-ink-muted">Total outstanding</p>
                  <p
                    className={`font-mono text-lg font-bold tabular-nums ${
                      totalDue > 0 ? 'text-status-danger' : 'text-status-success'
                    }`}
                  >
                    <Money value={totalDue} />
                  </p>
                </div>
              </CardBody>
            </Card>

            {/* Record payment form */}
            {activeInvoice ? (
              <Card>
                <CardHeader
                  title="Payment details"
                  actions={
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => onPrintVoucher(activeInvoice)}
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print voucher ({activeInvoice.voucherNo})
                    </Button>
                  }
                />
                <CardBody>
                  <form id="collect-payment-form" onSubmit={handleRecord} className="space-y-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <Select
                        id="pay-invoice"
                        label="Voucher"
                        value={activeInvoice.id}
                        onChange={(e) => {
                          const inv = openInvoices.find((i) => i.id === e.target.value);
                          if (inv) selectInvoice(inv);
                        }}
                      >
                        {openInvoices.map((inv) => (
                          <option key={inv.id} value={inv.id}>
                            {inv.month} · {inv.voucherNo} (Bal {formatPKR(inv.balance)})
                          </option>
                        ))}
                      </Select>

                      <Input
                        label="Amount (PKR)"
                        type="number"
                        min={1}
                        max={activeInvoice.balance}
                        placeholder={String(activeInvoice.balance)}
                        value={amountStr || String(activeInvoice.balance)}
                        onChange={(e) => setAmountStr(e.target.value)}
                      />

                      <Select
                        id="pay-method"
                        label="Method"
                        value={method}
                        onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                      >
                        <option value="cash">Cash</option>
                        <option value="bank">Bank Transfer / Deposit</option>
                      </Select>
                    </div>

                    <Input
                      label="Note (optional)"
                      placeholder="Reference / bank slip no."
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </form>
                </CardBody>
              </Card>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-status-success/30 bg-status-success-soft px-4 py-3 text-sm text-status-success">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>No unpaid vouchers for this student in the selected session.</span>
              </div>
            )}

            {/* Payment history ledger */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-semibold text-ink">Payment ledger</h3>
              {studentPayments.length === 0 ? (
                <p className="text-xs text-ink-muted">No payments recorded yet.</p>
              ) : (
                <TableWrapper>
                  <THead>
                    <tr>
                      <TH>Receipt</TH>
                      <TH>Date</TH>
                      <TH>Type</TH>
                      <TH>Method</TH>
                      <TH align="right">Amount</TH>
                      <TH>Note</TH>
                      <TH align="right">Actions</TH>
                    </tr>
                  </THead>
                  <TBody>
                    {studentPayments.map((p) => {
                      const alreadyReversed = reversedIds.has(p.id);
                      return (
                        <TR key={p.id}>
                          <TD className="font-mono text-xs">{p.receiptNo}</TD>
                          <TD className="text-xs tabular-nums text-ink-muted">
                            {formatFeeDate(p.receivedAt)}
                          </TD>
                          <TD>
                            <Badge variant={p.type === 'reversal' ? 'danger' : 'success'} dot>
                              {p.type}
                            </Badge>
                          </TD>
                          <TD className="text-xs uppercase text-ink-muted">{p.method}</TD>
                          <TD
                            align="right"
                            numeric
                            className={`font-medium ${
                              p.amount < 0 ? 'text-status-danger' : 'text-ink'
                            }`}
                          >
                            {p.amount < 0 ? '-' : ''}
                            <Money value={p.amount} />
                          </TD>
                          <TD className="text-xs text-ink-muted">{p.note || '—'}</TD>
                          <TD align="right">
                            <div className="inline-flex items-center gap-2">
                              <Button size="sm" variant="ghost" onClick={() => onPrintReceipt(p)}>
                                <Printer className="h-3.5 w-3.5" />
                                Receipt
                              </Button>
                              {p.type === 'payment' && !alreadyReversed && (
                                <Button
                                  size="sm"
                                  variant="danger-outline"
                                  onClick={() => {
                                    setReverseTarget(p);
                                    setReverseNote('');
                                  }}
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  Reverse
                                </Button>
                              )}
                            </div>
                          </TD>
                        </TR>
                      );
                    })}
                  </TBody>
                </TableWrapper>
              )}
            </div>
          </>
        )}
      </div>

      {/* Right column (2/5): sticky Payment Summary */}
      <div className="lg:col-span-2">
        <div className="lg:sticky lg:top-24">
          <Card variant="tinted">
            <CardHeader
              title="Payment summary"
              description="Review the voucher balance before recording."
            />
            <CardBody className="space-y-4">
              {!student ? (
                <p className="text-sm text-ink-muted">
                  Select a student on the left to preview payment details.
                </p>
              ) : !activeInvoice ? (
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Student</span>
                    <span className="font-medium text-ink">{student.fullName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Status</span>
                    <Badge variant="success" dot>
                      All settled
                    </Badge>
                  </div>
                </div>
              ) : (
                <>
                  <dl className="space-y-2.5 text-sm">
                    <div className="flex justify-between gap-2">
                      <dt className="text-ink-muted">Student</dt>
                      <dd className="font-medium text-ink">{student.fullName}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-ink-muted">Voucher</dt>
                      <dd className="font-mono text-xs text-ink">
                        {activeInvoice.voucherNo} ({activeInvoice.month})
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-ink-muted">Voucher balance</dt>
                      <dd className="font-medium tabular-nums text-ink">
                        <Money value={activeInvoice.balance} />
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-ink-muted">Method</dt>
                      <dd className="capitalize text-ink">
                        {method === 'bank' ? 'Bank transfer' : 'Cash'}
                      </dd>
                    </div>
                    <div className="border-t border-border pt-2.5 flex justify-between gap-2">
                      <dt className="font-medium text-ink">Collecting now</dt>
                      <dd className="text-lg font-bold tabular-nums text-primary">
                        <Money value={enteredAmount} />
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2 text-xs">
                      <dt className="text-ink-muted">Remaining after payment</dt>
                      <dd className="tabular-nums text-ink-muted">
                        <Money value={remainingAfter} />
                      </dd>
                    </div>
                  </dl>

                  <Button
                    type="submit"
                    form="collect-payment-form"
                    className="w-full"
                    loading={recordMut.isPending}
                  >
                    <CreditCard className="h-4 w-4" />
                    Record payment & print receipt
                  </Button>
                </>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Mobile sticky collect bar */}
      {student && activeInvoice && (
        <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur-sm lg:hidden">
          <div>
            <p className="text-xs text-ink-muted">Collecting ({activeInvoice.voucherNo})</p>
            <p className="font-mono text-base font-bold tabular-nums text-primary">
              <Money value={enteredAmount} />
            </p>
          </div>
          <Button type="submit" form="collect-payment-form" loading={recordMut.isPending}>
            Record & print
          </Button>
        </div>
      )}

      {/* Reverse Payment Modal */}
      {reverseTarget && (
        <Modal
          open
          title={`Reverse payment ${reverseTarget.receiptNo} of ${formatPKR(reverseTarget.amount)}?`}
          onClose={() => setReverseTarget(null)}
        >
          <div className="space-y-4">
            <p className="text-sm text-ink-muted">
              Payments are never deleted. Reversing appends a negative entry and restores the
              student&apos;s voucher balance.
            </p>
            <Input
              label="Reason for reversal"
              required
              placeholder="e.g. Entered wrong cash amount"
              value={reverseNote}
              onChange={(e) => setReverseNote(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setReverseTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={reverseMut.isPending}
                disabled={reverseNote.trim().length < 5}
                onClick={() => void handleReverse()}
              >
                Confirm Reversal
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ─── Tab 3: Fee Structures ────────────────────────────────────────────────────

function StructuresTab({
  sessionId,
  classes,
  feeTypes,
  structures,
  isLoading,
}: {
  sessionId: string;
  classes: SchoolClass[];
  feeTypes: FeeType[];
  structures: FeeStructure[];
  isLoading: boolean;
}) {
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const structureMap = useMemo(() => new Map(structures.map((s) => [s.classId, s])), [structures]);

  if (isLoading) return <TableSkeleton rows={6} />;

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">
        Set monthly tuition and extra charges per class for session <strong>{sessionId}</strong>.
        Additional fee types can be configured in <strong>Settings → Fee types</strong>.
      </p>

      <TableWrapper>
        <THead>
          <tr>
            <TH>Class</TH>
            <TH align="right">Monthly tuition</TH>
            <TH>Extra fee items</TH>
            <TH align="right">Action</TH>
          </tr>
        </THead>
        <TBody>
          {classes.map((cls) => {
            const st = structureMap.get(cls.id);
            return (
              <TR key={cls.id}>
                <TD className="font-medium text-ink">{cls.name}</TD>
                <TD align="right" numeric className="text-ink">
                  {st ? (
                    <Money value={st.tuitionMonthly} />
                  ) : (
                    <span className="text-ink-muted">Not set</span>
                  )}
                </TD>
                <TD className="text-xs text-ink-muted">
                  {st && st.items.length > 0
                    ? st.items
                        .map(
                          (it) =>
                            `${it.name} (${formatPKR(it.amount)}${it.billMonth ? ` · ${it.billMonth}` : ` · ${it.frequency}`})`,
                        )
                        .join(', ')
                    : 'None'}
                </TD>
                <TD align="right">
                  <Button size="sm" variant="secondary" onClick={() => setEditingClass(cls)}>
                    {st ? 'Edit' : 'Configure'}
                  </Button>
                </TD>
              </TR>
            );
          })}
        </TBody>
      </TableWrapper>

      {editingClass && (
        <StructureModal
          sessionId={sessionId}
          schoolClass={editingClass}
          existing={structureMap.get(editingClass.id)}
          feeTypes={feeTypes}
          onClose={() => setEditingClass(null)}
        />
      )}
    </div>
  );
}

function StructureModal({
  sessionId,
  schoolClass,
  existing,
  feeTypes,
  onClose,
}: {
  sessionId: string;
  schoolClass: SchoolClass;
  existing?: FeeStructure;
  feeTypes: FeeType[];
  onClose: () => void;
}) {
  const saveMut = useSaveFeeStructure(sessionId);
  const [tuition, setTuition] = useState(String(existing?.tuitionMonthly ?? 4500));
  const [items, setItems] = useState<FeeStructureItem[]>(existing?.items ?? []);
  const [selectedFeeTypeId, setSelectedFeeTypeId] = useState(feeTypes[0]?.id ?? '');
  const [billMonth, setBillMonth] = useState(currentMonthISO());

  function addItem() {
    const ft = feeTypes.find((f) => f.id === selectedFeeTypeId);
    if (!ft) return;
    if (items.some((i) => i.feeTypeId === ft.id)) return;
    setItems((prev) => [
      ...prev,
      {
        feeTypeId: ft.id,
        name: ft.name,
        amount: ft.defaultAmount,
        frequency: ft.frequency,
        ...(ft.frequency !== 'monthly' ? { billMonth } : {}),
      },
    ]);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    await saveMut.mutateAsync({
      sessionId,
      classId: schoolClass.id,
      tuitionMonthly: Math.max(0, Math.round(Number(tuition) || 0)),
      items,
    });
    onClose();
  }

  return (
    <Modal open title={`Fee Structure · ${schoolClass.name}`} onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-4">
        <Input
          label="Monthly Tuition (PKR)"
          type="number"
          min={0}
          required
          value={tuition}
          onChange={(e) => setTuition(e.target.value)}
        />

        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase text-ink-muted">Extra Fee Items</p>
          {items.length > 0 && (
            <ul className="divide-y divide-border rounded-md border border-border text-xs">
              {items.map((it, idx) => (
                <li
                  key={it.feeTypeId}
                  className="flex items-center justify-between gap-2 px-3 py-2"
                >
                  <div>
                    <span className="font-medium text-ink">{it.name}</span>{' '}
                    <span className="text-ink-muted">
                      ({it.frequency}
                      {it.billMonth ? ` · ${it.billMonth}` : ''})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      value={it.amount}
                      onChange={(e) => {
                        const nextAmt = Math.max(0, Math.round(Number(e.target.value) || 0));
                        setItems((prev) =>
                          prev.map((row, rIdx) =>
                            rIdx === idx ? { ...row, amount: nextAmt } : row,
                          ),
                        );
                      }}
                      className="w-24 rounded border border-border px-2 py-1 text-right font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, rIdx) => rIdx !== idx))}
                      className="text-status-danger hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {feeTypes.length > 0 && (
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[140px] flex-1">
                <label htmlFor="add-ft" className="mb-1 block text-xs text-ink-muted">
                  Fee Type
                </label>
                <select
                  id="add-ft"
                  value={selectedFeeTypeId}
                  onChange={(e) => setSelectedFeeTypeId(e.target.value)}
                  className="w-full rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-ink"
                >
                  {feeTypes.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.frequency} · {formatPKR(f.defaultAmount)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-36">
                <label htmlFor="add-ft-month" className="mb-1 block text-xs text-ink-muted">
                  Bill Month (if non-monthly)
                </label>
                <input
                  id="add-ft-month"
                  type="month"
                  value={billMonth}
                  onChange={(e) => setBillMonth(e.target.value)}
                  className="w-full rounded border border-border bg-surface px-2 py-1.5 text-xs text-ink"
                />
              </div>
              <Button type="button" size="sm" variant="secondary" onClick={addItem}>
                + Add
              </Button>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saveMut.isPending}>
            Save Structure
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Tab 4: Discounts ─────────────────────────────────────────────────────────

function DiscountsTab({
  sessionId,
  students,
  profiles,
  isLoading,
}: {
  sessionId: string;
  students: Student[];
  profiles: Array<{ id: string; studentId: string; familyId: string; discounts: FeeDiscount[] }>;
  isLoading: boolean;
}) {
  const [search, setSearch] = useState('');
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.studentId, p])), [profiles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => s.status === 'active')
      .filter((s) =>
        q
          ? s.fullName.toLowerCase().includes(q) ||
            s.admissionNo.toLowerCase().includes(q) ||
            s.familyId.toLowerCase().includes(q)
          : true,
      );
  }, [students, search]);

  if (isLoading) return <TableSkeleton rows={6} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <p className="text-sm text-ink-muted">
          Configure per-student sibling, staff-child, or custom fee discounts for{' '}
          <strong>{sessionId}</strong>. Applied when generating monthly vouchers.
        </p>
        <div className="w-full sm:w-72">
          <Input
            label="Search student / family ID"
            placeholder="Name, admission no., fam-..."
            leadingIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <TableWrapper>
        <THead>
          <tr>
            <TH>Student</TH>
            <TH>Family ID</TH>
            <TH>Active discounts</TH>
            <TH align="right">Action</TH>
          </tr>
        </THead>
        <TBody>
          {filtered.map((st) => {
            const discounts = profileMap.get(st.id)?.discounts ?? [];
            return (
              <TR key={st.id}>
                <TD>
                  <div className="flex items-center gap-2.5">
                    <Avatar name={st.fullName} size={28} />
                    <div>
                      <div className="font-medium text-ink">{st.fullName}</div>
                      <div className="font-mono text-xs text-ink-muted">{st.admissionNo}</div>
                    </div>
                  </div>
                </TD>
                <TD className="font-mono text-xs text-ink-muted">{st.familyId}</TD>
                <TD className="text-xs">
                  {discounts.length === 0 ? (
                    <span className="text-ink-muted">None</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {discounts.map((d) => (
                        <Badge key={d.id} variant="info">
                          {d.reason}: {d.mode === 'percent' ? `${d.value}%` : formatPKR(d.value)} (
                          {d.appliesTo})
                        </Badge>
                      ))}
                    </div>
                  )}
                </TD>
                <TD align="right">
                  <Button size="sm" variant="secondary" onClick={() => setEditingStudent(st)}>
                    Edit discounts
                  </Button>
                </TD>
              </TR>
            );
          })}
        </TBody>
      </TableWrapper>

      {editingStudent && (
        <DiscountModal
          sessionId={sessionId}
          student={editingStudent}
          existing={profileMap.get(editingStudent.id)?.discounts ?? []}
          onClose={() => setEditingStudent(null)}
        />
      )}
    </div>
  );
}

function DiscountModal({
  sessionId,
  student,
  existing,
  onClose,
}: {
  sessionId: string;
  student: Student;
  existing: FeeDiscount[];
  onClose: () => void;
}) {
  const updateMut = useUpdateStudentDiscounts(sessionId);
  const [discounts, setDiscounts] = useState<FeeDiscount[]>(existing);

  const [kind, setKind] = useState<DiscountKind>('sibling');
  const [mode, setMode] = useState<DiscountMode>('percent');
  const [value, setValue] = useState('10');
  const [appliesTo, setAppliesTo] = useState<'tuition' | 'all'>('tuition');
  const [reason, setReason] = useState('');

  function addDiscount() {
    const val = Math.round(Number(value) || 0);
    if (val <= 0 || !reason.trim()) return;
    if (mode === 'percent' && val > 100) return;
    setDiscounts((prev) => [
      ...prev,
      {
        id: `d-${crypto.randomUUID().slice(0, 6)}`,
        kind,
        mode,
        value: val,
        appliesTo,
        reason: reason.trim(),
      },
    ]);
    setReason('');
  }

  async function handleSave() {
    await updateMut.mutateAsync({
      sessionId,
      studentId: student.id,
      discounts,
    });
    onClose();
  }

  return (
    <Modal
      open
      title={`Discounts · ${student.fullName} (${student.admissionNo})`}
      onClose={onClose}
    >
      <div className="space-y-4">
        {discounts.length === 0 ? (
          <p className="text-xs text-ink-muted">No discounts assigned.</p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border text-sm">
            {discounts.map((d) => (
              <li key={d.id} className="flex items-center justify-between px-3 py-2">
                <div>
                  <span className="font-medium text-ink">{d.reason}</span>
                  <span className="ml-2 text-xs text-ink-muted">
                    {d.kind} · {d.mode === 'percent' ? `${d.value}%` : formatPKR(d.value)} (
                    {d.appliesTo})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDiscounts((prev) => prev.filter((x) => x.id !== d.id))}
                  className="text-xs text-status-danger hover:underline"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-3 border-t border-border pt-3">
          <p className="text-xs font-semibold uppercase text-ink-muted">Add Discount</p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="disc-kind" className="mb-1 block text-xs text-ink-muted">
                Kind
              </label>
              <select
                id="disc-kind"
                value={kind}
                onChange={(e) => setKind(e.target.value as DiscountKind)}
                className="w-full rounded border border-border bg-surface px-2.5 py-1.5 text-sm"
              >
                <option value="sibling">Sibling</option>
                <option value="staff-child">Staff Child</option>
                <option value="custom">Custom</option>
              </select>
            </div>
            <div>
              <label htmlFor="disc-mode" className="mb-1 block text-xs text-ink-muted">
                Mode
              </label>
              <select
                id="disc-mode"
                value={mode}
                onChange={(e) => setMode(e.target.value as DiscountMode)}
                className="w-full rounded border border-border bg-surface px-2.5 py-1.5 text-sm"
              >
                <option value="percent">Percent (%)</option>
                <option value="fixed">Fixed (PKR)</option>
              </select>
            </div>
            <Input
              label={mode === 'percent' ? 'Percent (1–100)' : 'Amount (PKR)'}
              type="number"
              min={1}
              max={mode === 'percent' ? 100 : undefined}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
            <div>
              <label htmlFor="disc-applies" className="mb-1 block text-xs text-ink-muted">
                Applies To
              </label>
              <select
                id="disc-applies"
                value={appliesTo}
                onChange={(e) => setAppliesTo(e.target.value as 'tuition' | 'all')}
                className="w-full rounded border border-border bg-surface px-2.5 py-1.5 text-sm"
              >
                <option value="tuition">Tuition Only</option>
                <option value="all">All Fees</option>
              </select>
            </div>
          </div>
          <Input
            label="Reason"
            placeholder="e.g. 2nd child sibling discount"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={!reason.trim() || Number(value) <= 0}
            onClick={addDiscount}
          >
            + Add to List
          </Button>
        </div>

        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={updateMut.isPending} onClick={() => void handleSave()}>
            Save Discounts
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// ─── Tab 5: Defaulters & Reports ──────────────────────────────────────────────

function ReportsTab({
  invoices,
  payments,
  onCollect,
  onPrintVoucher,
}: {
  invoices: Invoice[];
  payments: PaymentRecord[];
  onCollect: (inv: Invoice) => void;
  onPrintVoucher: (inv: Invoice) => void;
}) {
  const summary = useMemo(() => {
    const active = invoices.filter((i) => i.status !== 'void');
    const totalBilled = active.reduce((s, i) => s + i.total, 0);
    const invoicePaidSum = active.reduce((s, i) => s + i.paidTotal, 0);
    const totalOutstanding = active.reduce((s, i) => s + i.balance, 0);
    const ledgerNetSum = payments.reduce((s, p) => s + p.amount, 0);
    const cashSum = payments.filter((p) => p.method === 'cash').reduce((s, p) => s + p.amount, 0);
    const bankSum = payments.filter((p) => p.method === 'bank').reduce((s, p) => s + p.amount, 0);
    const ledgerMatches = invoicePaidSum === ledgerNetSum;
    return {
      totalBilled,
      invoicePaidSum,
      totalOutstanding,
      ledgerNetSum,
      cashSum,
      bankSum,
      ledgerMatches,
    };
  }, [invoices, payments]);

  const defaulters = useMemo(
    () =>
      invoices
        .filter((i) => i.status !== 'void' && i.balance > 0)
        .sort((a, b) => b.balance - a.balance || a.month.localeCompare(b.month)),
    [invoices],
  );

  function exportDefaultersCsv() {
    const header = [
      'VoucherNo',
      'AdmissionNo',
      'StudentName',
      'Section',
      'Month',
      'DueDate',
      'Total',
      'Paid',
      'Balance',
      'Status',
    ];
    const rows = defaulters.map((d) => [
      d.voucherNo,
      d.admissionNo || d.studentId,
      `"${d.studentName.replace(/"/g, '""')}"`,
      `"${d.sectionName.replace(/"/g, '""')}"`,
      d.month,
      d.dueDate,
      d.total,
      d.paidTotal,
      d.balance,
      d.status,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fee-defaulters-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const collectionPct =
    summary.totalBilled > 0
      ? Math.min(100, Math.round((summary.ledgerNetSum / summary.totalBilled) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total billed"
          value={<Money value={summary.totalBilled} />}
          icon={<Receipt className="h-5 w-5" />}
          tone="brand"
        />
        <StatCard
          label="Collected (Cash / Bank)"
          value={<Money value={summary.ledgerNetSum} />}
          subtitle={`Cash ${formatPKR(summary.cashSum)} · Bank ${formatPKR(summary.bankSum)}`}
          icon={<CreditCard className="h-5 w-5" />}
          tone="success"
          progress={collectionPct}
          progressTone="success"
        />
        <StatCard
          label="Outstanding balance"
          value={<Money value={summary.totalOutstanding} />}
          subtitle={`${defaulters.length} unpaid/partial voucher(s)`}
          icon={<AlertTriangle className="h-5 w-5" />}
          tone={summary.totalOutstanding > 0 ? 'danger' : 'success'}
        />
        <Card>
          <CardBody className="flex h-full flex-col justify-between space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-ink-muted">Ledger reconciliation</p>
              <Badge variant={summary.ledgerMatches ? 'success' : 'danger'} dot>
                {summary.ledgerMatches ? 'Reconciled (0 drift)' : 'Drift detected'}
              </Badge>
            </div>
            <p className="text-xs text-ink-muted tabular-nums">
              Invoices <Money value={summary.invoicePaidSum} /> vs Ledger{' '}
              <Money value={summary.ledgerNetSum} />
            </p>
            <ProgressBar
              value={collectionPct}
              tone={summary.ledgerMatches ? 'success' : 'danger'}
            />
          </CardBody>
        </Card>
      </div>

      {/* Defaulters list */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-ink">Outstanding vouchers (Defaulters)</h2>
          <Button
            size="sm"
            variant="secondary"
            disabled={defaulters.length === 0}
            onClick={exportDefaultersCsv}
          >
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>

        {defaulters.length === 0 ? (
          <EmptyState
            title="No outstanding balances"
            description="All generated vouchers in this session are paid."
          />
        ) : (
          <TableWrapper>
            <THead>
              <tr>
                <TH>Student</TH>
                <TH>Section</TH>
                <TH>Month / Voucher</TH>
                <TH>Due date</TH>
                <TH align="right">Balance</TH>
                <TH align="right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {defaulters.map((inv) => (
                <TR key={inv.id}>
                  <TD>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={inv.studentName} size={28} />
                      <div>
                        <div className="font-medium text-ink">{inv.studentName}</div>
                        <div className="font-mono text-xs text-ink-muted">
                          {inv.admissionNo || inv.studentId}
                        </div>
                      </div>
                    </div>
                  </TD>
                  <TD className="text-ink-muted">{inv.sectionName}</TD>
                  <TD className="text-xs">
                    <span className="font-medium text-ink tabular-nums">{inv.month}</span>{' '}
                    <span className="font-mono text-ink-muted">({inv.voucherNo})</span>
                  </TD>
                  <TD className="text-xs tabular-nums text-ink-muted">{inv.dueDate}</TD>
                  <TD align="right" numeric className="font-semibold text-status-danger">
                    <Money value={inv.balance} />
                  </TD>
                  <TD align="right">
                    <div className="inline-flex gap-1.5">
                      <Button size="sm" onClick={() => onCollect(inv)}>
                        Collect
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const msg = `Assalam-o-Alaikum, fee reminder for ${inv.studentName} (${inv.admissionNo || inv.studentId}), Voucher ${inv.voucherNo} (${inv.month}): ${formatPKR(inv.balance)} due by ${inv.dueDate}. Please submit at the school office.`;
                          void navigator.clipboard?.writeText(msg).then(() => {
                            toast('success', `Copied reminder for ${inv.studentName}`);
                          });
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Reminder
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => onPrintVoucher(inv)}>
                        <Printer className="h-3.5 w-3.5" />
                        Print
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </TableWrapper>
        )}
      </div>
    </div>
  );
}
