import { FieldValue } from 'firebase-admin/firestore';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createStudentSchema } from '../../../shared/schemas/people.js';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminAuth, getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';
import { buildLoginEmail, normalizeId } from '../../_lib/ids.js';
import { generateTempPassword } from '../../_lib/passwords.js';

const LOGIN_DOMAIN = process.env.LOGIN_EMAIL_DOMAIN || 'cambridge-school.com';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, createStudentSchema);
  if (!body) return;

  const studentId = normalizeId(body.admissionNo);
  const db = getAdminDb();
  const auth = getAdminAuth();

  // Check duplicate student record
  const studentRef = db.collection('students').doc(studentId);
  const studentDoc = await studentRef.get();
  if (studentDoc.exists) {
    sendError(
      res,
      409,
      'CONFLICT',
      `Student with admission number "${body.admissionNo}" already exists`,
    );
    return;
  }

  const loginEmail = buildLoginEmail(studentId, LOGIN_DOMAIN);
  const temporaryPassword = generateTempPassword();

  // Create Firebase Auth user
  let createdAuthUser;
  try {
    createdAuthUser = await auth.createUser({
      email: loginEmail,
      password: temporaryPassword,
      displayName: body.fullName,
      disabled: false,
    });
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === 'auth/email-already-exists') {
      sendError(res, 409, 'CONFLICT', `Auth account with email ${loginEmail} already exists`);
      return;
    }
    throw err;
  }

  // Set custom claims: role=student, entityId=studentId, mustChange=true
  await auth.setCustomUserClaims(createdAuthUser.uid, {
    role: 'student',
    entityId: studentId,
    mustChange: true,
  });

  const batch = db.batch();

  // 1. users doc
  const userRef = db.collection('users').doc(createdAuthUser.uid);
  batch.set(userRef, {
    role: 'student',
    entityId: studentId,
    displayName: body.fullName,
    loginEmail,
    active: true,
    mustChange: true,
    createdAt: FieldValue.serverTimestamp(),
    createdBy: caller.uid,
  });

  // 2. students doc
  const familyId = body.familyId?.trim() ? normalizeId(body.familyId) : `fam-${studentId}`;
  batch.set(studentRef, {
    admissionNo: body.admissionNo.trim(),
    uid: createdAuthUser.uid,
    loginEmail,
    fullName: body.fullName.trim(),
    gender: body.gender,
    dob: body.dob || '',
    guardianName: body.guardianName.trim(),
    guardianPhone: body.guardianPhone.trim(),
    address: body.address?.trim() || '',
    familyId,
    photoKey: null,
    admissionDate: body.admissionDate || new Date().toISOString().slice(0, 10),
    status: 'active',
    currentSessionId: body.sessionId || null,
    currentSectionId: body.sectionId || null,
    currentClassId: body.classId || null,
    createdAt: FieldValue.serverTimestamp(),
    createdBy: caller.uid,
  });

  // 3. Optional initial enrollment & feeProfile
  if (body.sessionId && body.sectionId && body.classId) {
    let sectionName = body.sectionId;
    const secDoc = await db.collection('sections').doc(body.sectionId).get();
    if (secDoc.exists) {
      sectionName = secDoc.data()?.displayName || body.sectionId;
    }

    const enrollmentId = `${body.sessionId}_${studentId}`;
    batch.set(db.collection('enrollments').doc(enrollmentId), {
      sessionId: body.sessionId,
      studentId,
      admissionNo: body.admissionNo.trim(),
      studentName: body.fullName.trim(),
      classId: body.classId,
      sectionId: body.sectionId,
      sectionName,
      rollNo: body.rollNo ?? null,
      electiveSubjectIds: body.electiveSubjectIds || [],
      status: 'active',
      createdAt: FieldValue.serverTimestamp(),
    });

    const feeProfileId = `${body.sessionId}_${studentId}`;
    batch.set(
      db.collection('feeProfiles').doc(feeProfileId),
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

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'user.create_student',
    entityType: 'student',
    entityId: studentId,
    summary: `Created student ${body.fullName} (${body.admissionNo})`,
  });

  sendJson(res, 201, {
    ok: true,
    studentId,
    uid: createdAuthUser.uid,
    loginEmail,
    temporaryPassword,
  });
}
