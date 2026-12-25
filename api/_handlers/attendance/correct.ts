/**
 * POST /api/attendance/correct
 * Admin corrects one or more student statuses in a previously submitted attendance sheet.
 *
 * Rules:
 * - Admin role only.
 * - The attendance doc must already exist (must have been submitted first).
 * - `changes` is a partial map of studentId -> newStatus; unchanged students are left alone.
 * - `reason` is mandatory and audited.
 * - Re-writes the attendance doc and patches the affected studentAttendance monthly docs.
 */
import { FieldValue } from 'firebase-admin/firestore';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AttendanceStatus } from '../../../shared/schemas/attendance.js';
import {
  ATTENDANCE_STATUSES,
  correctAttendanceSchema,
} from '../../../shared/schemas/attendance.js';
import { ADMIN_ROLES } from '../../../shared/types.js';
import { getAdminDb } from '../../_lib/admin.js';
import { writeAuditLog } from '../../_lib/audit.js';
import { verifyCaller } from '../../_lib/auth.js';
import { parseBody, requirePost, sendError, sendJson } from '../../_lib/http.js';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ADMIN_ROLES });
  if (!caller) return;

  const body = await parseBody(req, res, correctAttendanceSchema);
  if (!body) return;

  const db = getAdminDb();

  // 1. Fetch existing attendance doc
  const attendanceId = `${body.sectionId}_${body.date}`;
  const attendanceRef = db.collection('attendance').doc(attendanceId);
  const attendanceDoc = await attendanceRef.get();

  if (!attendanceDoc.exists) {
    sendError(
      res,
      404,
      'NOT_FOUND',
      `No attendance sheet found for section ${body.sectionId} on ${body.date}. Submit attendance first.`,
    );
    return;
  }

  const existing = attendanceDoc.data()!;
  const sessionId: string = existing.sessionId;
  const month = body.date.slice(0, 7);
  const dayOfMonth = body.date.slice(8, 10);

  // 2. Build updated records & compute delta counts
  const oldRecords: Record<string, AttendanceStatus> = { ...(existing.records ?? {}) };
  const newRecords: Record<string, AttendanceStatus> = { ...oldRecords };
  const deltaIncrements: Record<string, Record<AttendanceStatus, number>> = {};

  for (const [studentId, newStatus] of Object.entries(body.changes)) {
    const oldStatus = Object.hasOwn(oldRecords, studentId) ? oldRecords[studentId] : undefined;
    if (!oldStatus) {
      sendError(res, 400, 'VALIDATION', `Student ${studentId} is not in the original sheet`);
      return;
    }
    if (oldStatus === newStatus) continue; // no change needed
    newRecords[studentId] = newStatus as AttendanceStatus;

    // compute increment deltas for the student's monthly doc
    deltaIncrements[studentId] = {} as Record<AttendanceStatus, number>;
    for (const s of ATTENDANCE_STATUSES) {
      let delta = 0;
      if (s === oldStatus) delta = -1;
      if (s === (newStatus as AttendanceStatus)) delta += 1;
      deltaIncrements[studentId][s] = delta;
    }
  }

  // 3. Recompute counts
  const counts: Record<AttendanceStatus, number> = { P: 0, A: 0, L: 0, LV: 0 };
  for (const status of Object.values(newRecords)) {
    counts[status]++;
  }

  // 4. Write batch
  const batch = db.batch();

  // 4a. Update the attendance sheet
  batch.update(attendanceRef, {
    records: newRecords,
    counts,
    corrected: true,
    correctionReason: body.reason,
    correctedBy: caller.uid,
    correctedAt: FieldValue.serverTimestamp(),
  });

  // 4b. Patch studentAttendance monthly docs for changed students
  for (const [studentId, deltas] of Object.entries(deltaIncrements)) {
    const studentAttId = `${sessionId}_${studentId}_${month}`;
    const studentAttRef = db.collection('studentAttendance').doc(studentAttId);

    batch.set(
      studentAttRef,
      {
        days: { [dayOfMonth]: newRecords[studentId] },
        present: FieldValue.increment(deltas['P']),
        absent: FieldValue.increment(deltas['A']),
        late: FieldValue.increment(deltas['L']),
        leave: FieldValue.increment(deltas['LV']),
      },
      { merge: true },
    );
  }

  await batch.commit();

  const changesCount = Object.keys(deltaIncrements).length;

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'attendance.correct',
    entityType: 'attendance',
    entityId: attendanceId,
    summary: `Admin corrected attendance for ${body.sectionId} on ${body.date}: ${changesCount} student(s) changed. Reason: ${body.reason}`,
    meta: { changes: body.changes, reason: body.reason },
  });

  sendJson(res, 200, { ok: true, attendanceId, changesCount, counts });
}
