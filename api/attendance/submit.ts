/**
 * POST /api/attendance/submit
 * Class teacher submits the attendance sheet for their section for a given day.
 *
 * Rules:
 * - Caller must be teacher role with the section in their classTeacherOf field.
 * - Date must be today (server enforces; admin correction via /correct).
 * - Already-submitted sheets return CONFLICT (idempotency: same body is a no-op after checking).
 * - Writes: `attendance/{sectionId}_{date}` (staff sheet) and
 *           `studentAttendance/{sessionId}_{studentId}_{YYYY-MM}` for every enrolled student
 *   in a single batch.
 */
import { FieldValue } from 'firebase-admin/firestore';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AttendanceStatus } from '../../shared/schemas/attendance';
import { ATTENDANCE_STATUSES, submitAttendanceSchema } from '../../shared/schemas/attendance';
import { getAdminDb } from '../_lib/admin';
import { writeAuditLog } from '../_lib/audit';
import { verifyCaller } from '../_lib/auth';
import { parseBody, requirePost, sendError, sendJson } from '../_lib/http';

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!requirePost(req, res)) return;

  const caller = await verifyCaller(req, res, { allowedRoles: ['teacher'] });
  if (!caller) return;

  const body = await parseBody(req, res, submitAttendanceSchema);
  if (!body) return;

  const db = getAdminDb();

  // 1. Verify the teacher is the class teacher of the section
  const teacherDoc = await db.collection('teachers').doc(caller.entityId!).get();
  if (!teacherDoc.exists) {
    sendError(res, 403, 'FORBIDDEN', 'Teacher record not found');
    return;
  }
  const teacher = teacherDoc.data()!;
  if (teacher.classTeacherOf !== body.sectionId) {
    sendError(
      res,
      403,
      'FORBIDDEN',
      'You are not the class teacher of this section. Only the class teacher may submit attendance.',
    );
    return;
  }

  // 2. Date must be today (teachers cannot back-date; admin uses /correct)
  const today = todayISO();
  if (body.date !== today) {
    sendError(
      res,
      400,
      'VALIDATION',
      `Attendance can only be submitted for today (${today}). Use admin correction for past dates.`,
    );
    return;
  }

  // 3. Fetch section details to get sessionId
  const sectionDoc = await db.collection('sections').doc(body.sectionId).get();
  if (!sectionDoc.exists) {
    sendError(res, 404, 'NOT_FOUND', 'Section not found');
    return;
  }
  const section = sectionDoc.data()!;
  const sessionId: string = section.sessionId;

  // 4. Check for existing submission (CONFLICT guard)
  const attendanceId = `${body.sectionId}_${body.date}`;
  const existingDoc = await db.collection('attendance').doc(attendanceId).get();
  if (existingDoc.exists && !existingDoc.data()?.corrected) {
    // Allow idempotent re-submit only if it was already corrected by admin
    // Otherwise, it is a conflict.
    const existing = existingDoc.data()!;
    if (!existing.corrected) {
      sendError(
        res,
        409,
        'CONFLICT',
        `Attendance for ${body.date} has already been submitted for this section. Contact admin for corrections.`,
      );
      return;
    }
  }

  // 5. Validate that all students in `records` are enrolled in this section
  const enrollmentsSnap = await db
    .collection('enrollments')
    .where('sectionId', '==', body.sectionId)
    .where('sessionId', '==', sessionId)
    .where('status', '==', 'active')
    .get();

  const enrolledStudentIds = new Set(enrollmentsSnap.docs.map((d) => d.data().studentId as string));

  // Check no extra students
  for (const studentId of Object.keys(body.records)) {
    if (!enrolledStudentIds.has(studentId)) {
      sendError(
        res,
        400,
        'VALIDATION',
        `Student ${studentId} is not actively enrolled in this section`,
      );
      return;
    }
  }

  // Auto-mark any enrolled students not in body.records as Present
  const finalRecords: Record<string, AttendanceStatus> = {};
  for (const studentId of enrolledStudentIds) {
    finalRecords[studentId] = body.records[studentId] ?? 'P';
  }

  // 6. Compute counts
  const counts: Record<AttendanceStatus, number> = { P: 0, A: 0, L: 0, LV: 0 };
  for (const status of Object.values(finalRecords)) {
    counts[status as AttendanceStatus]++;
  }

  // 7. Build the batch
  const batch = db.batch();
  const month = body.date.slice(0, 7); // YYYY-MM
  const dayOfMonth = body.date.slice(8, 10); // DD

  // 7a. Write the section-day sheet (staff-only)
  const attendanceRef = db.collection('attendance').doc(attendanceId);
  batch.set(attendanceRef, {
    sessionId,
    sectionId: body.sectionId,
    date: body.date,
    markedBy: caller.entityId,
    submittedAt: FieldValue.serverTimestamp(),
    records: finalRecords,
    counts,
    corrected: false,
  });

  // 7b. Update each student's monthly attendance doc
  for (const [studentId, status] of Object.entries(finalRecords)) {
    const studentAttId = `${sessionId}_${studentId}_${month}`;
    const studentAttRef = db.collection('studentAttendance').doc(studentAttId);

    // We merge so previous days in the same month are preserved
    // The increment fields are computed from the full month on read (or we maintain deltas)
    // Strategy: store the per-day map, recompute totals from it on set.
    // But with batch.set + merge we can't conditionally recompute, so we use a known workaround:
    // We read the existing doc and merge manually, then set.
    // For simplicity and correctness, we'll use FieldValue.increment for the status counts.
    // However, that only works for new submissions (not re-submits). Since we block re-submits
    // at step 4, increments are safe here.

    const daysUpdate: Record<string, AttendanceStatus> = { [dayOfMonth]: status };
    const statusIncrements: Partial<Record<string, number>> = {};
    for (const s of ATTENDANCE_STATUSES) {
      statusIncrements[s.toLowerCase() === 'lv' ? 'leave' : s.toLowerCase()] = status === s ? 1 : 0;
    }

    // present, absent, late, leave, workingDays
    batch.set(
      studentAttRef,
      {
        sessionId,
        studentId,
        month,
        days: daysUpdate,
        present: status === 'P' ? FieldValue.increment(1) : FieldValue.increment(0),
        absent: status === 'A' ? FieldValue.increment(1) : FieldValue.increment(0),
        late: status === 'L' ? FieldValue.increment(1) : FieldValue.increment(0),
        leave: status === 'LV' ? FieldValue.increment(1) : FieldValue.increment(0),
        workingDays: FieldValue.increment(1),
      },
      { merge: true },
    );
  }

  await batch.commit();

  await writeAuditLog({
    actorUid: caller.uid,
    actorRole: caller.role,
    action: 'attendance.submit',
    entityType: 'attendance',
    entityId: attendanceId,
    summary: `${teacher.fullName} submitted attendance for ${section.displayName} on ${body.date}: P=${counts.P} A=${counts.A} L=${counts.L} LV=${counts.LV}`,
  });

  sendJson(res, 200, { ok: true, attendanceId, counts });
}
