import type { IncomingMessage, ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockVerifyIdToken = vi.fn();

vi.mock('../../api/_lib/admin', () => ({
  getAdminAuth: () => ({ verifyIdToken: mockVerifyIdToken }),
  getAdminDb: () => ({}),
}));

import backupRestoreHandler from '../../api/_handlers/backup/restore.js';
import recordPaymentHandler from '../../api/_handlers/fees/record-payment.js';
import updateStudentHandler from '../../api/_handlers/students/update.js';
import resetPasswordHandler from '../../api/_handlers/users/reset-password.js';

function createMockReq(body: unknown) {
  return {
    method: 'POST',
    url: '/api/test',
    headers: {
      authorization: 'Bearer admin-token',
      'content-type': 'application/json',
    },
    body,
  } as unknown as IncomingMessage;
}

function createMockRes() {
  let body = '';
  const res = {
    statusCode: 200,
    setHeader() {},
    end(chunk?: string) {
      if (chunk) body += chunk;
    },
  };
  return {
    res: res as unknown as ServerResponse,
    getStatus: () => res.statusCode,
    getJson: () => JSON.parse(body),
  };
}

describe('Mass Assignment & Sensitive Field Protection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockVerifyIdToken.mockResolvedValue({
      uid: 'u-admin',
      role: 'admin',
      entityId: null,
      mustChange: false,
      auth_time: Math.floor(Date.now() / 1000),
      iat: Math.floor(Date.now() / 1000),
    });
  });

  it('rejects extra role/uid/privilege fields in students/update (400 VALIDATION)', async () => {
    const mock = createMockRes();
    await updateStudentHandler(
      createMockReq({
        studentId: 'p-14',
        fullName: 'Ayesha Khan',
        gender: 'F',
        guardianName: 'Tariq Khan',
        guardianPhone: '03001234567',
        role: 'superadmin',
        uid: 'hijacked-uid',
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(400);
    expect(mock.getJson().code).toBe('VALIDATION');
  });

  it('rejects extra balance/status/paidTotal fields in fees/record-payment (400 VALIDATION)', async () => {
    const mock = createMockRes();
    await recordPaymentHandler(
      createMockReq({
        invoiceId: 'inv-1',
        amount: 5000,
        method: 'cash',
        idempotencyKey: 'idem-12345678',
        balance: 0,
        status: 'paid',
        paidTotal: 999999,
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(400);
    expect(mock.getJson().code).toBe('VALIDATION');
  });

  it('rejects extra role/mustChange fields in users/reset-password (400 VALIDATION)', async () => {
    const mock = createMockRes();
    await resetPasswordHandler(
      createMockReq({
        uid: 'u-stu-1',
        role: 'superadmin',
        mustChange: false,
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(400);
    expect(mock.getJson().code).toBe('VALIDATION');
  });

  it('blocks backup/restore from overwriting settings/counters (403 FORBIDDEN)', async () => {
    const mock = createMockRes();
    await backupRestoreHandler(
      createMockReq({
        collection: 'settings',
        dryRun: false,
        docs: [{ id: 'counters', data: { receiptSeq: 999999 } }],
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(403);
    expect(mock.getJson().code).toBe('FORBIDDEN');
  });
});
