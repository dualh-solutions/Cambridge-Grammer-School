/**
 * POST /api/fees/generate-invoices
 * Generates monthly fee vouchers for active enrollments in a session.
 * Deterministic doc ID `{sessionId}_{studentId}_{YYYY-MM}` guarantees re-runs never duplicate.
 */
import { FieldValue } from 'firebase-admin/firestore';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { generateInvoicesSchema } from '../../../shared/schemas/fees.js';
import {
  ADMIN_ROLES,
  type Enrollment,
  type FeeProfile,
  type FeeStructure,
} from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import {
  buildInitialInvoiceLines,
  computeDueDate,
  formatVoucherNo,
  recomputeInvoiceTotals,
} from '../../_lib/fees.js';
import { parseBody, requirePost, sendJson } from '../../_lib/http.js';

const MAX_PER_CALL = 200;

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, generateInvoicesSchema);
  if (!body) return;

  const db = getAdminDb();

  // 1. Load school settings (default dueDay), fee structures, fee profiles, and enrollments
  const [schoolSnap, structuresSnap, profilesSnap, enrollmentsSnap] = await Promise.all([
    db.collection('settings').doc('school').get(),
    db.collection('feeStructures').where('sessionId', '==', body.sessionId).get(),
    db.collection('feeProfiles').where('sessionId', '==', body.sessionId).get(),
    db
      .collection('enrollments')
      .where('sessionId', '==', body.sessionId)
      .where('status', '==', 'active')
      .get(),
  ]);

  const defaultDueDay = (schoolSnap.data()?.dueDay as number | undefined) ?? 10;
  const dueDate = computeDueDate(body.month, body.dueDay ?? defaultDueDay);

  const structureByClass = new Map<string, FeeStructure>();
  for (const d of structuresSnap.docs) {
    const s = { id: d.id, ...(d.data() as Omit<FeeStructure, 'id'>) };
    structureByClass.set(s.classId, s);
  }

  const profileByStudent = new Map<string, FeeProfile>();
  for (const d of profilesSnap.docs) {
    const p = { id: d.id, ...(d.data() as Omit<FeeProfile, 'id'>) };
    profileByStudent.set(p.studentId, p);
  }

  let enrollments: Enrollment[] = enrollmentsSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<Enrollment, 'id'>),
  }));

  if (body.sectionId) {
    enrollments = enrollments.filter((e) => e.sectionId === body.sectionId);
  } else if (body.classId) {
    enrollments = enrollments.filter((e) => e.classId === body.classId);
  }

  const missingStructureClasses = new Set<string>();
  const eligible: Array<{ enrollment: Enrollment; structure: FeeStructure }> = [];

  for (const e of enrollments) {
    const structure = structureByClass.get(e.classId);
    if (!structure) {
      missingStructureClasses.add(e.classId);
      continue;
    }
    eligible.push({ enrollment: e, structure });
  }

  if (eligible.length === 0) {
    sendJson(res, 200, {
      ok: true,
      created: 0,
      skipped: 0,
      remaining: 0,
      missingStructureClasses: Array.from(missingStructureClasses),
    });
    return;
  }

  // Transactionally check existing docs in batches up to MAX_PER_CALL and assign sequential voucher numbers
  const countersRef = db.collection('settings').doc('counters');
  let created = 0;
  let skipped = 0;
  let totalRemaining = 0;

  const { toCreate, alreadyPresent } = await db.runTransaction(async (tx) => {
    const candidateRefs = eligible.map((item) =>
      db.collection('invoices').doc(`${body.sessionId}_${item.enrollment.studentId}_${body.month}`),
    );
    const existingSnaps = await tx.getAll(...candidateRefs);

    const pending: Array<{
      ref: FirebaseFirestore.DocumentReference;
      enrollment: Enrollment;
      structure: FeeStructure;
    }> = [];
    let existingCount = 0;

    for (let i = 0; i < eligible.length; i++) {
      if (existingSnaps[i].exists) {
        existingCount++;
      } else {
        pending.push({
          ref: candidateRefs[i],
          enrollment: eligible[i].enrollment,
          structure: eligible[i].structure,
        });
      }
    }

    const slice = pending.slice(0, MAX_PER_CALL);
    totalRemaining = Math.max(0, pending.length - slice.length);

    if (slice.length === 0) {
      return { toCreate: 0, alreadyPresent: existingCount };
    }

    const counterSnap = await tx.get(countersRef);
    const prevSeq = (counterSnap.data()?.voucherSeq as number | undefined) ?? 0;

    slice.forEach((item, idx) => {
      const seq = prevSeq + idx + 1;
      const profile = profileByStudent.get(item.enrollment.studentId);
      const discounts = profile?.discounts ?? [];
      const lines = buildInitialInvoiceLines(body.month, item.structure, discounts);
      const { total, balance, status } = recomputeInvoiceTotals(lines, 0);

      tx.create(item.ref, {
        sessionId: body.sessionId,
        studentId: item.enrollment.studentId,
        studentName: item.enrollment.studentName,
        admissionNo: item.enrollment.admissionNo,
        classId: item.enrollment.classId,
        sectionId: item.enrollment.sectionId,
        sectionName: item.enrollment.sectionName,
        familyId: profile?.familyId ?? `fam-${item.enrollment.studentId}`,
        month: body.month,
        type: 'monthly',
        voucherNo: formatVoucherNo(seq),
        dueDate,
        lines,
        total,
        paidTotal: 0,
        balance,
        status,
        createdAt: FieldValue.serverTimestamp(),
        createdBy: caller.uid,
      });
    });

    tx.set(countersRef, { voucherSeq: prevSeq + slice.length }, { merge: true });
    return { toCreate: slice.length, alreadyPresent: existingCount };
  });

  created = toCreate;
  skipped = alreadyPresent;

  if (created > 0) {
    await writeAuditLog({
      actorUid: caller.uid,
      actorRole: caller.role,
      action: 'fees.generate_invoices',
      entityType: 'invoice',
      entityId: `${body.sessionId}_${body.month}`,
      summary: `Generated ${created} monthly voucher(s) for ${body.month} (skipped ${skipped} existing)`,
      meta: {
        sessionId: body.sessionId,
        month: body.month,
        classId: body.classId ?? null,
        sectionId: body.sectionId ?? null,
        created,
        skipped,
      },
    });
  }

  sendJson(res, 200, {
    ok: true,
    created,
    skipped,
    remaining: totalRemaining,
    missingStructureClasses: Array.from(missingStructureClasses),
  });
}
