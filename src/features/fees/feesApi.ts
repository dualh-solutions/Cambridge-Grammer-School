import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { apiPost } from '../../lib/apiClient';
import { db } from '../../lib/firebase';
import type {
  AddInvoiceLineInput,
  FeeStructureInput,
  GenerateInvoicesInput,
  RecordPaymentInput,
  ReversePaymentInput,
  UpdateDiscountsInput,
  WaiveInvoiceLineInput,
} from '@shared/schemas/fees';
import type { FeeProfile, FeeStructure, Invoice, PaymentRecord } from '@shared/types';

function requireDb() {
  if (!db) throw new Error('Firestore is not initialized');
  return db;
}

export function formatPKR(amount: number): string {
  const n = Math.round(amount);
  return n < 0 ? `-Rs ${Math.abs(n).toLocaleString()}` : `Rs ${n.toLocaleString()}`;
}

export function formatFeeDate(value: unknown): string {
  if (!value) return '—';
  if (typeof value === 'string') return value.slice(0, 10);
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    const d = (value as { toDate: () => Date }).toDate();
    return d.toISOString().slice(0, 10);
  }
  return '—';
}

// ─── Fee Structures (setup collection: signed-in read, admin write) ───────────

export async function listFeeStructures(sessionId: string): Promise<FeeStructure[]> {
  if (!sessionId) return [];
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'feeStructures'), where('sessionId', '==', sessionId)),
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FeeStructure, 'id'>) }));
}

export async function saveFeeStructure(input: FeeStructureInput): Promise<string> {
  const firestore = requireDb();
  const id = `${input.sessionId}_${input.classId}`;
  await setDoc(doc(firestore, 'feeStructures', id), {
    sessionId: input.sessionId,
    classId: input.classId,
    tuitionMonthly: Math.round(input.tuitionMonthly),
    items: input.items.map((item) => ({
      feeTypeId: item.feeTypeId,
      name: item.name.trim(),
      amount: Math.round(item.amount),
      frequency: item.frequency,
      ...(item.billMonth ? { billMonth: item.billMonth } : {}),
    })),
  });
  return id;
}

// ─── Fee Profiles (discounts) ──────────────────────────────────────────────────

export async function listSessionFeeProfiles(sessionId: string): Promise<FeeProfile[]> {
  if (!sessionId) return [];
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'feeProfiles'), where('sessionId', '==', sessionId)),
  );
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FeeProfile, 'id'>) }));
}

export async function getStudentFeeProfile(
  sessionId: string,
  studentId: string,
): Promise<FeeProfile | null> {
  if (!sessionId || !studentId) return null;
  const firestore = requireDb();
  const snap = await getDoc(doc(firestore, 'feeProfiles', `${sessionId}_${studentId}`));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<FeeProfile, 'id'>) };
}

export async function updateStudentDiscounts(
  input: UpdateDiscountsInput,
): Promise<{ profileId: string; count: number }> {
  return apiPost('/api/fees/update-discounts', input as unknown as Record<string, unknown>);
}

// ─── Invoices ──────────────────────────────────────────────────────────────────

export async function listSessionInvoices(sessionId: string): Promise<Invoice[]> {
  if (!sessionId) return [];
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'invoices'), where('sessionId', '==', sessionId)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Invoice, 'id'>) }))
    .sort((a, b) => b.month.localeCompare(a.month) || a.studentName.localeCompare(b.studentName));
}

export async function listStudentInvoices(studentId: string): Promise<Invoice[]> {
  if (!studentId) return [];
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'invoices'), where('studentId', '==', studentId)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Invoice, 'id'>) }))
    .sort((a, b) => b.month.localeCompare(a.month));
}

// ─── Payments ──────────────────────────────────────────────────────────────────

export async function listSessionPayments(sessionId: string): Promise<PaymentRecord[]> {
  if (!sessionId) return [];
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'payments'), where('sessionId', '==', sessionId)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }))
    .sort((a, b) => formatFeeDate(b.receivedAt).localeCompare(formatFeeDate(a.receivedAt)));
}

export async function listStudentPayments(studentId: string): Promise<PaymentRecord[]> {
  if (!studentId) return [];
  const firestore = requireDb();
  const snap = await getDocs(
    query(collection(firestore, 'payments'), where('studentId', '==', studentId)),
  );
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRecord, 'id'>) }))
    .sort((a, b) => formatFeeDate(b.receivedAt).localeCompare(formatFeeDate(a.receivedAt)));
}

// ─── API Mutations ─────────────────────────────────────────────────────────────

export type GenerateInvoicesResponse = {
  created: number;
  skipped: number;
  remaining: number;
  missingStructureClasses: string[];
};

export async function generateInvoices(
  input: GenerateInvoicesInput,
): Promise<GenerateInvoicesResponse> {
  let totalCreated = 0;
  let totalSkipped = 0;
  let remaining = 0;
  let missingStructureClasses: string[] = [];

  // Loop in chunks up to 10 iterations if a session has > 200 students
  for (let i = 0; i < 10; i++) {
    const res = await apiPost<GenerateInvoicesResponse>(
      '/api/fees/generate-invoices',
      input as unknown as Record<string, unknown>,
    );
    totalCreated += res.created;
    totalSkipped = res.skipped;
    remaining = res.remaining;
    missingStructureClasses = res.missingStructureClasses;
    if (res.remaining <= 0 || res.created === 0) break;
  }

  return {
    created: totalCreated,
    skipped: totalSkipped,
    remaining,
    missingStructureClasses,
  };
}

export async function addInvoiceLine(
  input: AddInvoiceLineInput,
): Promise<{ invoiceId: string; total: number; balance: number; status: Invoice['status'] }> {
  return apiPost('/api/fees/add-line', input as unknown as Record<string, unknown>);
}

export async function waiveInvoiceLine(
  input: WaiveInvoiceLineInput,
): Promise<{ invoiceId: string; total: number; balance: number; status: Invoice['status'] }> {
  return apiPost('/api/fees/waive-line', input as unknown as Record<string, unknown>);
}

export type RecordPaymentResponse = {
  idempotent: boolean;
  paymentId: string;
  receiptNo: string;
  amount: number;
  balance: number;
  paidTotal: number;
  status: Invoice['status'];
  voucherNo: string;
  studentName: string;
};

export async function recordPayment(input: RecordPaymentInput): Promise<RecordPaymentResponse> {
  return apiPost<RecordPaymentResponse>(
    '/api/fees/record-payment',
    input as unknown as Record<string, unknown>,
  );
}

export async function reversePayment(input: ReversePaymentInput): Promise<{
  reversalId: string;
  receiptNo: string;
  reversedAmount: number;
  invoiceId: string;
}> {
  return apiPost('/api/fees/reverse-payment', input as unknown as Record<string, unknown>);
}
