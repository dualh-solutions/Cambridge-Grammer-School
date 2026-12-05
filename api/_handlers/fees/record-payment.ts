/**
 * POST /api/fees/record-payment
 * Records a cash/bank payment inside a Firestore transaction:
 * 1. Checks idempotencyKey to prevent duplicate double-clicks.
 * 2. Validates amount <= invoice.balance.
 * 3. Atomically increments settings/counters.receiptSeq and creates append-only payment record.
 * 4. Updates invoice paidTotal, balance, and status.
 */
import { FieldValue } from 'firebase-admin/firestore';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { recordPaymentSchema } from '../../../shared/schemas/fees.js';
import { ADMIN_ROLES, type Invoice, type PaymentRecord } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { formatReceiptNo, recomputeInvoiceTotals } from '../../_lib/fees.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, recordPaymentSchema);
  if (!body) return;

  const db = getAdminDb();
  const invoiceRef = db.collection('invoices').doc(body.invoiceId);
  const countersRef = db.collection('settings').doc('counters');
  const idempotentDocRef = db.collection('payments').doc(`pay_${body.idempotencyKey}`);

  let result: {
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

  try {
    result = await db.runTransaction(async (tx) => {
      const [existingPaymentSnap, invoiceSnap, countersSnap] = await Promise.all([
        tx.get(idempotentDocRef),
        tx.get(invoiceRef),
        tx.get(countersRef),
      ]);

      if (!invoiceSnap.exists) {
        throw new Error('NOT_FOUND:Invoice not found');
      }

      const invoice = invoiceSnap.data() as Omit<Invoice, 'id'>;

      if (existingPaymentSnap.exists) {
        const existingPay = existingPaymentSnap.data() as Omit<PaymentRecord, 'id'>;
        return {
          idempotent: true,
          paymentId: existingPaymentSnap.id,
          receiptNo: existingPay.receiptNo,
          amount: existingPay.amount,
          balance: invoice.balance,
          paidTotal: invoice.paidTotal,
          status: invoice.status,
          voucherNo: invoice.voucherNo,
          studentName: invoice.studentName,
        };
      }

      if (invoice.status === 'void') {
        throw new Error('VALIDATION:Cannot record payment on a void invoice');
      }

      if (invoice.balance <= 0) {
        throw new Error('CONFLICT:This invoice is already fully paid');
      }

      if (body.amount > invoice.balance) {
        throw new Error(
          `VALIDATION:Payment Rs ${body.amount.toLocaleString()} exceeds remaining balance Rs ${invoice.balance.toLocaleString()}`,
        );
      }

      const nextReceiptSeq = ((countersSnap.data()?.receiptSeq as number | undefined) ?? 0) + 1;
      const receiptNo = formatReceiptNo(nextReceiptSeq);

      const nextPaidTotal = Math.round(invoice.paidTotal) + Math.round(body.amount);
      const next = recomputeInvoiceTotals(invoice.lines ?? [], nextPaidTotal, invoice.status);

      tx.set(idempotentDocRef, {
        invoiceId: body.invoiceId,
        studentId: invoice.studentId,
        sessionId: invoice.sessionId,
        type: 'payment',
        amount: Math.round(body.amount),
        method: body.method,
        receiptNo,
        idempotencyKey: body.idempotencyKey,
        receivedAt: FieldValue.serverTimestamp(),
        receivedBy: caller.uid,
        note: body.note?.trim() || '',
        reversalOf: null,
      });

      tx.update(invoiceRef, {
        paidTotal: nextPaidTotal,
        balance: next.balance,
        status: next.status,
      });

      tx.set(countersRef, { receiptSeq: nextReceiptSeq }, { merge: true });

      return {
        idempotent: false,
        paymentId: idempotentDocRef.id,
        receiptNo,
        amount: Math.round(body.amount),
        balance: next.balance,
        paidTotal: nextPaidTotal,
        status: next.status,
        voucherNo: invoice.voucherNo,
        studentName: invoice.studentName,
      };
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to record payment';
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

  if (!result.idempotent) {
    await writeAuditLog({
      actorUid: caller.uid,
      actorRole: caller.role,
      action: 'fees.record_payment',
      entityType: 'payment',
      entityId: result.paymentId,
      summary: `Rs ${result.amount.toLocaleString()} ${body.method} on ${result.voucherNo} (${result.studentName}) — Receipt ${result.receiptNo}`,
      meta: {
        invoiceId: body.invoiceId,
        amount: result.amount,
        method: body.method,
        receiptNo: result.receiptNo,
      },
    });
  }

  sendJson(res, 200, { ok: true, ...result });
}
