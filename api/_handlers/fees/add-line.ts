/**
 * POST /api/fees/add-line
 * Adds a one-off charge, fine, discount, or adjustment line to an existing invoice.
 */
import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { addInvoiceLineSchema } from '../../../shared/schemas/fees.js';
import { ADMIN_ROLES, type Invoice, type InvoiceLine } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { recomputeInvoiceTotals } from '../../_lib/fees.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, addInvoiceLineSchema);
  if (!body) return;

  // Discounts must be negative amounts; charges and fines must be positive.
  if (body.kind === 'discount' && body.amount > 0) {
    sendError(res, 400, 'VALIDATION', 'Discount line amount must be negative');
    return;
  }
  if ((body.kind === 'charge' || body.kind === 'fine') && body.amount <= 0) {
    sendError(res, 400, 'VALIDATION', 'Charge or fine amount must be positive');
    return;
  }

  const db = getAdminDb();
  const invoiceRef = db.collection('invoices').doc(body.invoiceId);

  let updatedTotals: { total: number; balance: number; status: Invoice['status'] };
  let studentName = '';
  let voucherNo = '';

  try {
    updatedTotals = await db.runTransaction(async (tx) => {
      const snap = await tx.get(invoiceRef);
      if (!snap.exists) {
        throw new Error('NOT_FOUND:Invoice not found');
      }

      const invoice = snap.data() as Omit<Invoice, 'id'>;
      if (invoice.status === 'void') {
        throw new Error('VALIDATION:Cannot modify a void invoice');
      }

      studentName = invoice.studentName;
      voucherNo = invoice.voucherNo;

      const newLine: InvoiceLine = {
        id: `${body.kind}-${crypto.randomUUID().slice(0, 8)}`,
        kind: body.kind,
        label: body.label.trim(),
        amount: Math.round(body.amount),
        ...(body.kind === 'fine' ? { waived: false } : {}),
      };

      const nextLines = [...(invoice.lines ?? []), newLine];
      const next = recomputeInvoiceTotals(nextLines, invoice.paidTotal, invoice.status);

      if (next.total < 0) {
        throw new Error('VALIDATION:Invoice total cannot be negative');
      }
      if (next.balance < 0) {
        throw new Error(
          `VALIDATION:Line reduction exceeds unpaid balance (paid Rs ${invoice.paidTotal.toLocaleString()})`,
        );
      }

      tx.update(invoiceRef, {
        lines: nextLines,
        total: next.total,
        balance: next.balance,
        status: next.status,
      });

      return next;
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to update invoice';
    if (msg.startsWith('NOT_FOUND:')) {
      sendError(res, 404, 'NOT_FOUND', msg.slice('NOT_FOUND:'.length));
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
    action: 'fees.add_line',
    entityType: 'invoice',
    entityId: body.invoiceId,
    summary: `Added ${body.kind} "${body.label}" (Rs ${body.amount}) to ${voucherNo} (${studentName})`,
    meta: { kind: body.kind, label: body.label, amount: body.amount },
  });

  sendJson(res, 200, { ok: true, invoiceId: body.invoiceId, ...updatedTotals });
}
