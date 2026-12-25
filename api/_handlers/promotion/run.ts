/**
 * POST /api/promotion/run
 * Processes end-of-session student promotions in chunks (<= 50 students/request):
 * - promote / hold-back: marks old enrollment promoted/held-back, creates new session enrollment + feeProfile, updates students.current*
 * - withdraw / graduate: marks old enrollment, updates student status, disables Firebase Auth login
 */
import { FieldValue } from 'firebase-admin/firestore';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { runPromotionSchema } from '../../../shared/schemas/promotion.js';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminAuth, getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendJson } from '../../_lib/http.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, runPromotionSchema);
  if (!body) return;

  const db = getAdminDb();
  const auth = getAdminAuth();

  // Pre-load target sections map for display names
  const targetSectionsSnap = await db
    .collection('sections')
    .where('sessionId', '==', body.toSessionId)
    .get();
  const sectionNameMap = new Map<string, string>();
  for (const d of targetSectionsSnap.docs) {
    sectionNameMap.set(d.id, (d.data().displayName as string) || d.id);
  }

  const batch = db.batch();
  let promotedCount = 0;
  let heldBackCount = 0;
  let graduatedCount = 0;
  let withdrawnCount = 0;
  const authDisablePromises: Array<Promise<void>> = [];

  for (const item of body.items) {
    const studentRef = db.collection('students').doc(item.studentId);
    const studentSnap = await studentRef.get();
    if (!studentSnap.exists) continue;
    const student = studentSnap.data()!;

    const oldEnrollRef = db
      .collection('enrollments')
      .doc(`${body.fromSessionId}_${item.studentId}`);

    if (item.action === 'promote' || item.action === 'hold-back') {
      const targetSectionId = item.targetSectionId!;
      const targetClassId = item.targetClassId!;
      const sectionName = sectionNameMap.get(targetSectionId) || targetSectionId;

      batch.set(
        oldEnrollRef,
        {
          status: item.action === 'promote' ? 'promoted' : 'held-back',
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      const newEnrollId = `${body.toSessionId}_${item.studentId}`;
      batch.set(
        db.collection('enrollments').doc(newEnrollId),
        {
          sessionId: body.toSessionId,
          studentId: item.studentId,
          admissionNo: student.admissionNo,
          studentName: student.fullName,
          classId: targetClassId,
          sectionId: targetSectionId,
          sectionName,
          rollNo: item.rollNo ?? null,
          electiveSubjectIds: [],
          status: 'active',
          createdAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      batch.set(
        db.collection('feeProfiles').doc(newEnrollId),
        {
          sessionId: body.toSessionId,
          studentId: item.studentId,
          familyId: student.familyId || `fam-${item.studentId}`,
          discounts: [],
        },
        { merge: true },
      );

      batch.update(studentRef, {
        currentSessionId: body.toSessionId,
        currentClassId: targetClassId,
        currentSectionId: targetSectionId,
      });

      if (item.action === 'promote') promotedCount++;
      else heldBackCount++;
    } else if (item.action === 'graduate' || item.action === 'withdraw') {
      const isGrad = item.action === 'graduate';
      batch.set(
        oldEnrollRef,
        {
          status: isGrad ? 'promoted' : 'withdrawn',
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      batch.update(studentRef, {
        status: isGrad ? 'graduated' : 'withdrawn',
      });

      if (student.uid) {
        batch.set(db.collection('users').doc(student.uid), { active: false }, { merge: true });
        authDisablePromises.push(
          Promise.all([
            auth.updateUser(student.uid, { disabled: true }),
            auth.revokeRefreshTokens(student.uid),
          ])
            .then(() => undefined)
            .catch(() => undefined),
        );
      }

      if (isGrad) graduatedCount++;
      else withdrawnCount++;
    }
  }

  await batch.commit();
  await Promise.all(authDisablePromises);

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'promotion.run',
    entityType: 'session',
    entityId: `${body.fromSessionId}_to_${body.toSessionId}`,
    summary: `Promotion ${body.fromSessionId} → ${body.toSessionId}: promoted=${promotedCount}, heldBack=${heldBackCount}, graduated=${graduatedCount}, withdrawn=${withdrawnCount}`,
    meta: {
      fromSessionId: body.fromSessionId,
      toSessionId: body.toSessionId,
      promotedCount,
      heldBackCount,
      graduatedCount,
      withdrawnCount,
    },
  });

  sendJson(res, 200, {
    ok: true,
    promotedCount,
    heldBackCount,
    graduatedCount,
    withdrawnCount,
  });
}
