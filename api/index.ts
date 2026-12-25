import type { IncomingMessage, ServerResponse } from 'node:http';
import { applyCors, sendError } from './_lib/http.js';
import { checkDistributedRateLimit, getClientIp } from './_lib/rateLimit.js';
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

export const MAX_URL_LENGTH = 2048;
export const MAX_CONCURRENT_REQUESTS = 50;
export const REQUEST_TIMEOUT_MS = 25_000;
const GLOBAL_RATE_LIMIT_MAX = 120;
const GLOBAL_RATE_LIMIT_WINDOW_MS = 60_000;

let activeRequests = 0;

export class RequestTimeoutError extends Error {
  constructor() {
    super('Request timed out');
    this.name = 'RequestTimeoutError';
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const rawUrl = req.url ?? '/';
  if (rawUrl.length > MAX_URL_LENGTH) {
    sendError(res, 414, 'VALIDATION', 'Request URL too long');
    return;
  }

  if (activeRequests >= MAX_CONCURRENT_REQUESTS) {
    res.setHeader('Retry-After', '5');
    sendError(res, 503, 'SERVER', 'Server is busy; please retry shortly');
    return;
  }

  const parsed = new URL(rawUrl, 'http://localhost');
  const route = (
    parsed.searchParams.get('__route') ?? parsed.pathname.replace(/^\/api\/?/, '')
  ).replace(/^\/+|\/+$/g, '');

  const target = Object.hasOwn(ROUTES, route) ? ROUTES[route] : undefined;
  if (!target) {
    sendError(res, 404, 'NOT_FOUND', `Unknown API route: /api/${route}`);
    return;
  }

  activeRequests += 1;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const clientIp = getClientIp(req);
    const allowed = await checkDistributedRateLimit(
      res,
      `ip:${clientIp}`,
      GLOBAL_RATE_LIMIT_MAX,
      GLOBAL_RATE_LIMIT_WINDOW_MS,
    );
    if (!allowed) return;

    if (!applyCors(req, res, route)) return;

    await Promise.race([
      Promise.resolve(target(req, res)),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new RequestTimeoutError()), REQUEST_TIMEOUT_MS);
      }),
    ]);
  } catch (err) {
    if (err instanceof RequestTimeoutError) {
      if (!res.writableEnded) {
        sendError(res, 504, 'SERVER', 'Request timed out');
      }
      return;
    }
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error(`[api/${route}] unhandled error:`, message);
    if (!res.writableEnded) {
      sendError(res, 500, 'SERVER', 'Internal server error');
    }
  } finally {
    if (timer) clearTimeout(timer);
    activeRequests = Math.max(0, activeRequests - 1);
  }
}
