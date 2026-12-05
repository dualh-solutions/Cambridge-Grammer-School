/**
 * POST /api/fees/reverse-payment
 * Appends a negative reversal entry in `payments` (ledger is append-only; original never deleted)
 * and restores the invoice balance and status inside a transaction.
 */
import { FieldValue } from 'firebase-admin/firestore';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { reversePaymentSchema } from '../../../shared/schemas/fees.js';
import { ADMIN_ROLES, type Invoice, type PaymentRecord } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { recomputeInvoiceTotals } from '../../_lib/fees.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, reversePaymentSchema);
  if (!body) return;

  const db = getAdminDb();
  const originalRef = db.collection('payments').doc(body.paymentId);
  const reversalRef = db.collection('payments').doc(`rev_${body.paymentId}`);

  let result: {
    reversalId: string;
    receiptNo: string;
    reversedAmount: number;
    invoiceId: string;
    paidTotal: number;
    balance: number;
    status: Invoice['status'];
  };

  try {
    result = await db.runTransaction(async (tx) => {
      const [originalSnap, existingReversalSnap] = await Promise.all([
        tx.get(originalRef),
        tx.get(reversalRef),
      ]);

      if (!originalSnap.exists) {
        throw new Error('NOT_FOUND:Payment record not found');
      }

      const original = originalSnap.data() as Omit<PaymentRecord, 'id'>;
      if (original.type !== 'payment' || original.amount <= 0) {
        throw new Error('VALIDATION:Only positive payment entries can be reversed');
      }

      if (existingReversalSnap.exists) {
        throw new Error('CONFLICT:This payment has already been reversed');
      }

      const invoiceRef = db.collection('invoices').doc(original.invoiceId);
      const invoiceSnap = await tx.get(invoiceRef);
      if (!invoiceSnap.exists) {
        throw new Error('NOT_FOUND:Associated invoice not found');
      }

      const invoice = invoiceSnap.data() as Omit<Invoice, 'id'>;
      const nextPaidTotal = Math.max(
        0,
        Math.round(invoice.paidTotal) - Math.round(original.amount),
      );
      const next = recomputeInvoiceTotals(invoice.lines ?? [], nextPaidTotal, invoice.status);

      tx.create(reversalRef, {
        invoiceId: original.invoiceId,
        studentId: original.studentId,
        sessionId: original.sessionId,
        type: 'reversal',
        amount: -Math.round(original.amount),
        method: original.method,
        receiptNo: original.receiptNo,
        receivedAt: FieldValue.serverTimestamp(),
        receivedBy: caller.uid,
        note: body.note.trim(),
        reversalOf: body.paymentId,
      });

      tx.update(invoiceRef, {
        paidTotal: nextPaidTotal,
        balance: next.balance,
        status: next.status,
      });

      return {
        reversalId: reversalRef.id,
        receiptNo: original.receiptNo,
        reversedAmount: original.amount,
        invoiceId: original.invoiceId,
        paidTotal: nextPaidTotal,
        balance: next.balance,
        status: next.status,
      };
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to reverse payment';
    if (msg.startsWith('NOT_FOUND:')) {
      sendError(res, 404, 'NOT_FOUND', msg.slice('NOT_FOUND:'.length));
      return;
    }
    if (msg.startsWith('CONFLICT:')) {
      sendError(res, 409, 'CONFLICT', msg.slice('CONFLICT:'.length));
      return;
    }
    if (msg.startsWith('VALIDATION:')) {
      sendError(res, 400, 'VALIDATION', msg.slice('VALIDATION:'.length));
      return;
    }
    throw err;
  }

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'fees.reverse_payment',
    entityType: 'payment',
    entityId: result.reversalId,
    summary: `Reversed payment ${result.receiptNo} (Rs ${result.reversedAmount.toLocaleString()}). Reason: ${body.note}`,
    meta: {
      originalPaymentId: body.paymentId,
      invoiceId: result.invoiceId,
      amount: result.reversedAmount,
      note: body.note,
    },
  });

  sendJson(res, 200, { ok: true, ...result });
}
