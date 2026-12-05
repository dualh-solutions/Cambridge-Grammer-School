import { FieldValue } from 'firebase-admin/firestore';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createTeacherSchema } from '../../../shared/schemas/people.js';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminAuth, getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';
import { buildLoginEmail, normalizeId } from '../../_lib/ids.js';
import { generateTempPassword } from '../../_lib/passwords.js';
import { syncTeacherAssignments } from '../../_lib/teachers.js';

const LOGIN_DOMAIN = process.env.LOGIN_EMAIL_DOMAIN || 'cambridge-school.com';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, createTeacherSchema);
  if (!body) return;

  const teacherId = normalizeId(body.employeeId);
  const db = getAdminDb();
  const auth = getAdminAuth();

  // Check duplicate teacher record
  const teacherRef = db.collection('teachers').doc(teacherId);
  const teacherDoc = await teacherRef.get();
  if (teacherDoc.exists) {
    sendError(res, 409, 'CONFLICT', `Teacher with employee ID "${body.employeeId}" already exists`);
    return;
  }

  const loginEmail = buildLoginEmail(teacherId, LOGIN_DOMAIN);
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

  // Set custom claims: role=teacher, entityId=teacherId, mustChange=true
  await auth.setCustomUserClaims(createdAuthUser.uid, {
    role: 'teacher',
    entityId: teacherId,
    mustChange: true,
  });

  const batch = db.batch();

  // 1. users doc
  const userRef = db.collection('users').doc(createdAuthUser.uid);
  batch.set(userRef, {
    role: 'teacher',
    entityId: teacherId,
    displayName: body.fullName,
    loginEmail,
    active: true,
    mustChange: true,
    createdAt: FieldValue.serverTimestamp(),
    createdBy: caller.uid,
  });

  // 2. teachers doc
  batch.set(teacherRef, {
    employeeId: body.employeeId.trim(),
    uid: createdAuthUser.uid,
    loginEmail,
    fullName: body.fullName.trim(),
    phone: body.phone.trim(),
    qualification: body.qualification?.trim() || '',
    joiningDate: body.joiningDate || new Date().toISOString().slice(0, 10),
    status: 'active',
    sectionIds: [],
    classTeacherOf: null,
    createdAt: FieldValue.serverTimestamp(),
    createdBy: caller.uid,
  });

  await batch.commit();

  // Sync any sections or sectionSubjects that already referenced this teacherId
  await syncTeacherAssignments(teacherId);

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'user.create_teacher',
    entityType: 'teacher',
    entityId: teacherId,
    summary: `Created teacher ${body.fullName} (${body.employeeId})`,
  });

  sendJson(res, 201, {
    ok: true,
    teacherId,
    uid: createdAuthUser.uid,
    loginEmail,
    temporaryPassword,
  });
}
