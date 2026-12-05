/**
 * POST /api/fees/waive-line
 * Waives a fine or charge line on an invoice with a mandatory audited reason.
 * The waived line stays on the voucher (`waived: true`) for audit transparency, excluded from `total`.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { waiveInvoiceLineSchema } from '../../../shared/schemas/fees.js';
import { ADMIN_ROLES, type Invoice } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { recomputeInvoiceTotals } from '../../_lib/fees.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, waiveInvoiceLineSchema);
  if (!body) return;

  const db = getAdminDb();
  const invoiceRef = db.collection('invoices').doc(body.invoiceId);

  let updatedTotals: { total: number; balance: number; status: Invoice['status'] };
  let waivedLabel = '';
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
      voucherNo = invoice.voucherNo;

      const lines = invoice.lines ?? [];
      const target = lines.find((l) => l.id === body.lineId);
      if (!target) {
        throw new Error('NOT_FOUND:Invoice line not found');
      }
      if (target.kind !== 'fine' && target.kind !== 'charge') {
        throw new Error('VALIDATION:Only fine or charge lines can be waived');
      }
      if (target.waived) {
        throw new Error('CONFLICT:This line is already waived');
      }

      waivedLabel = `${target.label} (Rs ${target.amount})`;

      const nextLines = lines.map((l) =>
        l.id === body.lineId
          ? {
              ...l,
              waived: true,
              waiveReason: body.reason.trim(),
              waivedBy: caller.uid,
            }
          : l,
      );

      const next = recomputeInvoiceTotals(nextLines, invoice.paidTotal, invoice.status);
      if (next.balance < 0) {
        throw new Error(
          'VALIDATION:Cannot waive this line because the amount has already been paid',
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
    const msg = err instanceof Error ? err.message : 'Failed to waive line';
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
    action: 'fees.waive_line',
    entityType: 'invoice',
    entityId: body.invoiceId,
    summary: `Waived ${waivedLabel} on ${voucherNo}. Reason: ${body.reason}`,
    meta: { lineId: body.lineId, reason: body.reason },
  });

  sendJson(res, 200, { ok: true, invoiceId: body.invoiceId, ...updatedTotals });
}
