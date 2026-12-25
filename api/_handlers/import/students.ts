import { FieldValue } from 'firebase-admin/firestore';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { importBatchSchema } from '../../../shared/schemas/people.js';
import { ADMIN_ROLES, type ImportResultRow } from '../../../shared/types.js';
import { getAdminAuth, getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendJson } from '../../_lib/http.js';
import { buildLoginEmail, normalizeId } from '../../_lib/ids.js';
import { generateTempPassword } from '../../_lib/passwords.js';

const LOGIN_DOMAIN = process.env.LOGIN_EMAIL_DOMAIN || 'cambridge-school.com';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, importBatchSchema);
  if (!body) return;

  const db = getAdminDb();
  const auth = getAdminAuth();
  const results: ImportResultRow[] = [];

  // Cache sections for this session if provided
  const sectionCache = new Map<string, { id: string; displayName: string; classId: string }>();
  if (body.sessionId) {
    const secSnap = await db.collection('sections').where('sessionId', '==', body.sessionId).get();
    for (const d of secSnap.docs) {
      const data = d.data();
      sectionCache.set(`${data.classId}_${data.name.toLowerCase()}`, {
        id: d.id,
        displayName: data.displayName,
        classId: data.classId,
      });
      sectionCache.set(d.id, {
        id: d.id,
        displayName: data.displayName,
        classId: data.classId,
      });
    }
  }

  for (let i = 0; i < body.rows.length; i++) {
    const row = body.rows[i];
    const rowNumber = i + 1;

    try {
      const studentId = normalizeId(row.admissionNo);
      const studentRef = db.collection('students').doc(studentId);
      const studentDoc = await studentRef.get();
      if (studentDoc.exists) {
        results.push({
          rowNumber,
          admissionNo: row.admissionNo,
          fullName: row.fullName,
          ok: false,
          error: `Admission number ${row.admissionNo} already exists`,
        });
        continue;
      }

      const loginEmail = buildLoginEmail(studentId, LOGIN_DOMAIN);
      const temporaryPassword = generateTempPassword();

      let createdAuthUser;
      try {
        createdAuthUser = await auth.createUser({
          email: loginEmail,
          password: temporaryPassword,
          displayName: row.fullName,
          disabled: false,
        });
      } catch (err) {
        const code = (err as { code?: string }).code;
        results.push({
          rowNumber,
          admissionNo: row.admissionNo,
          fullName: row.fullName,
          ok: false,
          error:
            code === 'auth/email-already-exists'
              ? `Account with email ${loginEmail} already exists`
              : 'Failed to create login account',
        });
        continue;
      }

      await auth.setCustomUserClaims(createdAuthUser.uid, {
        role: 'student',
        entityId: studentId,
        mustChange: true,
      });

      const batch = db.batch();

      // 1. users
      batch.set(db.collection('users').doc(createdAuthUser.uid), {
        role: 'student',
        entityId: studentId,
        displayName: row.fullName,
        loginEmail,
        active: true,
        mustChange: true,
        createdAt: FieldValue.serverTimestamp(),
        createdBy: caller.uid,
      });

      // Match section if class and section provided
      let targetSectionId: string | null = null;
      let targetClassId: string | null = row.classId || null;
      let targetSectionName: string | null = null;

      if (body.sessionId && row.classId && row.sectionName) {
        const key = `${row.classId}_${row.sectionName.toLowerCase()}`;
        const matched = sectionCache.get(key);
        if (matched) {
          targetSectionId = matched.id;
          targetClassId = matched.classId;
          targetSectionName = matched.displayName;
        }
      }

      const familyId = row.familyId?.trim() ? normalizeId(row.familyId) : `fam-${studentId}`;

      // 2. students
      batch.set(studentRef, {
        admissionNo: row.admissionNo.trim(),
        uid: createdAuthUser.uid,
        loginEmail,
        fullName: row.fullName.trim(),
        gender: row.gender,
        dob: row.dob || '',
        guardianName: row.guardianName.trim(),
        guardianPhone: row.guardianPhone.trim(),
        address: row.address?.trim() || '',
        familyId,
        photoKey: null,
        admissionDate: row.admissionDate || new Date().toISOString().slice(0, 10),
        status: 'active',
        currentSessionId: body.sessionId || null,
        currentSectionId: targetSectionId,
        currentClassId: targetClassId,
        createdAt: FieldValue.serverTimestamp(),
        createdBy: caller.uid,
      });

      // 3. Optional enrollment
      if (body.sessionId && targetSectionId && targetClassId) {
        const enrollmentId = `${body.sessionId}_${studentId}`;
        batch.set(db.collection('enrollments').doc(enrollmentId), {
          sessionId: body.sessionId,
          studentId,
          admissionNo: row.admissionNo.trim(),
          studentName: row.fullName.trim(),
          classId: targetClassId,
          sectionId: targetSectionId,
          sectionName: targetSectionName || targetSectionId,
          rollNo: row.rollNo ?? null,
          electiveSubjectIds: [],
          status: 'active',
          createdAt: FieldValue.serverTimestamp(),
        });

        batch.set(
          db.collection('feeProfiles').doc(enrollmentId),
          {
            sessionId: body.sessionId,
            studentId,
            familyId,
            discounts: [],
          },
          { merge: true },
        );
      }

      await batch.commit();

      results.push({
        rowNumber,
        admissionNo: row.admissionNo,
        fullName: row.fullName,
        ok: true,
        uid: createdAuthUser.uid,
        studentId,
        loginEmail,
        temporaryPassword,
      });
    } catch (err) {
      console.error(
        `[api/import/students] row ${rowNumber} failed:`,
        err instanceof Error ? err.message : 'Unknown error',
      );
      results.push({
        rowNumber,
        admissionNo: row.admissionNo,
        fullName: row.fullName,
        ok: false,
        error: 'Failed to import student record',
      });
    }
  }

  const successCount = results.filter((r) => r.ok).length;
  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'student.import_batch',
    entityType: 'student',
    entityId: caller.uid,
    summary: `Imported batch: ${successCount}/${body.rows.length} students succeeded`,
  });

  sendJson(res, 200, { ok: true, results });
}
