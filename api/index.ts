import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendError } from './_lib/http.js';
import attendanceCorrect from './_handlers/attendance/correct.js';
import attendanceSubmit from './_handlers/attendance/submit.js';
import backupExport from './_handlers/backup/export.js';
import backupRestore from './_handlers/backup/restore.js';
import examsPublish from './_handlers/exams/publish.js';
import examsUnpublish from './_handlers/exams/unpublish.js';
import feesAddLine from './_handlers/fees/add-line.js';
import feesGenerateInvoices from './_handlers/fees/generate-invoices.js';
import feesRecordPayment from './_handlers/fees/record-payment.js';
import feesReversePayment from './_handlers/fees/reverse-payment.js';
import feesUpdateDiscounts from './_handlers/fees/update-discounts.js';
import feesWaiveLine from './_handlers/fees/waive-line.js';
import filesConfirm from './_handlers/files/confirm.js';
import filesDelete from './_handlers/files/delete.js';
import filesDownloadUrl from './_handlers/files/download-url.js';
import filesUploadUrl from './_handlers/files/upload-url.js';
import health from './_handlers/health.js';
import importStudents from './_handlers/import/students.js';
import promotionRun from './_handlers/promotion/run.js';
import studentsEnroll from './_handlers/students/enroll.js';
import studentsUpdate from './_handlers/students/update.js';
import studentsWithdraw from './_handlers/students/withdraw.js';
import teachersSync from './_handlers/teachers/sync.js';
import teachersUpdate from './_handlers/teachers/update.js';
import usersClearMustChange from './_handlers/users/clear-must-change.js';
import usersCreateStudent from './_handlers/users/create-student.js';
import usersCreateTeacher from './_handlers/users/create-teacher.js';
import usersResetPassword from './_handlers/users/reset-password.js';
import usersSetActive from './_handlers/users/set-active.js';

type RouteHandler = (req: IncomingMessage, res: ServerResponse) => Promise<void> | void;

export const ROUTES: Record<string, RouteHandler> = {
  health,
  'attendance/correct': attendanceCorrect,
  'attendance/submit': attendanceSubmit,
  'backup/export': backupExport,
  'backup/restore': backupRestore,
  'exams/publish': examsPublish,
  'exams/unpublish': examsUnpublish,
  'fees/add-line': feesAddLine,
  'fees/generate-invoices': feesGenerateInvoices,
  'fees/record-payment': feesRecordPayment,
  'fees/reverse-payment': feesReversePayment,
  'fees/update-discounts': feesUpdateDiscounts,
  'fees/waive-line': feesWaiveLine,
  'files/confirm': filesConfirm,
  'files/delete': filesDelete,
  'files/download-url': filesDownloadUrl,
  'files/upload-url': filesUploadUrl,
  'import/students': importStudents,
  'promotion/run': promotionRun,
  'students/enroll': studentsEnroll,
  'students/update': studentsUpdate,
  'students/withdraw': studentsWithdraw,
  'teachers/sync': teachersSync,
  'teachers/update': teachersUpdate,
  'users/clear-must-change': usersClearMustChange,
  'users/create-student': usersCreateStudent,
  'users/create-teacher': usersCreateTeacher,
  'users/reset-password': usersResetPassword,
  'users/set-active': usersSetActive,
};

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const parsed = new URL(req.url ?? '/', 'http://localhost');
  const route = (
    parsed.searchParams.get('__route') ?? parsed.pathname.replace(/^\/api\/?/, '')
  ).replace(/^\/+|\/+$/g, '');

  const target = Object.hasOwn(ROUTES, route) ? ROUTES[route] : undefined;
  if (!target) {
    sendError(res, 404, 'NOT_FOUND', `Unknown API route: /api/${route}`);
    return;
  }

  try {
    await target(req, res);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error(`[api/${route}] unhandled error:`, message);
    if (!res.writableEnded) {
      sendError(res, 500, 'SERVER', 'Internal server error');
    }
  }
}
