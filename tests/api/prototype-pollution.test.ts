import type { IncomingMessage, ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const mockVerifyIdToken = vi.fn();
const mockAttendanceGet = vi.fn();

vi.mock('../../api/_lib/admin', () => ({
  getAdminAuth: () => ({ verifyIdToken: mockVerifyIdToken }),
  getAdminDb: () => ({
    collection: () => ({
      doc: () => ({
        get: mockAttendanceGet,
      }),
    }),
  }),
}));

import attendanceCorrectHandler from '../../api/_handlers/attendance/correct.js';
import { parseBody, safeJsonParse } from '../../api/_lib/http.js';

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

describe('Prototype Pollution & Strict Object Parsing', () => {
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

  it('strips __proto__, constructor, and prototype keys in safeJsonParse', () => {
    const payload =
      '{"name":"Alice","__proto__":{"polluted":true},"nested":{"constructor":{"prototype":{"pwned":true}},"ok":1}}';
    const parsed = safeJsonParse(payload) as Record<string, unknown>;

    expect(parsed.name).toBe('Alice');
    expect(Object.hasOwn(parsed, '__proto__')).toBe(false);
    expect(Object.hasOwn(parsed.nested as object, 'constructor')).toBe(false);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
    expect(({} as { pwned?: boolean }).pwned).toBeUndefined();
  });

  it('strips unknown properties and prototype keys in parseBody', async () => {
    const rawJson =
      '{"name":"Bob","isAdmin":true,"__proto__":{"isAdmin":true},"constructor":{"prototype":{"hacked":true}}}';
    const mock = createMockRes();
    const parsed = await parseBody(
      createMockReq(rawJson),
      mock.res,
      z.object({ name: z.string() }),
    );

    expect(parsed).toEqual({ name: 'Bob' });
    expect((parsed as Record<string, unknown>).isAdmin).toBeUndefined();
    expect(({} as { hacked?: boolean }).hacked).toBeUndefined();
  });

  it('rejects Object.prototype property names like "toString" in attendance/correct changes', async () => {
    mockAttendanceGet.mockResolvedValue({
      exists: true,
      data: () => ({
        sessionId: '2026-27',
        records: { 'p-01': 'P' },
      }),
    });

    const mock = createMockRes();
    await attendanceCorrectHandler(
      createMockReq({
        sectionId: 'sec-7a',
        date: '2026-12-25',
        changes: { toString: 'A' },
        reason: 'Testing prototype key lookup',
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(400);
    expect(mock.getJson().code).toBe('VALIDATION');
  });
});
