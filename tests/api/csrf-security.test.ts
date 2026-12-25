import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/_lib/admin', () => ({
  getAdminAuth: () => ({ verifyIdToken: vi.fn() }),
  getAdminDb: () => ({}),
}));

import { resetRateLimits } from '../../api/_lib/rateLimit.js';
import routerHandler, { ROUTES } from '../../api/index.js';

function createMockReq(
  method: string,
  url: string,
  headers: Record<string, string> = {},
) {
  return {
    method,
    url,
    headers,
    socket: { remoteAddress: '127.0.0.1' },
  } as unknown as IncomingMessage;
}

function createMockRes() {
  let body = '';
  const res = {
    statusCode: 200,
    writableEnded: false,
    setHeader() {},
    end(chunk?: string) {
      if (chunk) body += chunk;
      res.writableEnded = true;
    },
  };
  return {
    res: res as unknown as ServerResponse,
    getStatus: () => res.statusCode,
    getJson: () => JSON.parse(body),
  };
}

const MUTATING_ROUTES = Object.keys(ROUTES).filter((r) => r !== 'health');

describe('CSRF, Origin Validation & Method Enforcement', () => {
  const origAllowed = process.env.ALLOWED_ORIGIN;

  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimits();
    process.env.ALLOWED_ORIGIN = 'https://portal.cambridge-school.com';
  });

  afterEach(() => {
    process.env.ALLOWED_ORIGIN = origAllowed;
  });

  it.each(MUTATING_ROUTES)(
    'GET /api/%s is rejected with 405 (no state-changing GET endpoints)',
    async (route) => {
      const mock = createMockRes();
      await routerHandler(createMockReq('GET', `/api/${route}`), mock.res);
      expect(mock.getStatus()).toBe(405);
      expect(mock.getJson().code).toBe('VALIDATION');
    },
  );

  it('blocks cross-origin POST requests with disallowed Origin header (403)', async () => {
    const mock = createMockRes();
    await routerHandler(
      createMockReq('POST', '/api/fees/record-payment', {
        origin: 'https://evil-attacker.example',
        'content-type': 'application/json',
        authorization: 'Bearer some-token',
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(403);
    expect(mock.getJson().code).toBe('FORBIDDEN');
  });

  it('blocks null Origin header (403)', async () => {
    const mock = createMockRes();
    await routerHandler(
      createMockReq('POST', '/api/users/reset-password', {
        origin: 'null',
        'content-type': 'application/json',
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(403);
    expect(mock.getJson().code).toBe('FORBIDDEN');
  });

  it('blocks disallowed Referer when Origin is absent (403)', async () => {
    const mock = createMockRes();
    await routerHandler(
      createMockReq('POST', '/api/students/withdraw', {
        referer: 'https://evil-attacker.example/csrf.html',
        'content-type': 'application/json',
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(403);
    expect(mock.getJson().code).toBe('FORBIDDEN');
  });

  it.each(['application/x-www-form-urlencoded', 'text/plain', 'multipart/form-data'])(
    'blocks simple-CSRF Content-Type "%s" with 415',
    async (contentType) => {
      const mock = createMockRes();
      await routerHandler(
        createMockReq('POST', '/api/exams/publish', {
          origin: 'https://portal.cambridge-school.com',
          'content-type': contentType,
        }),
        mock.res,
      );

      expect(mock.getStatus()).toBe(415);
      expect(mock.getJson().code).toBe('VALIDATION');
    },
  );

  it('allows matching ALLOWED_ORIGIN + application/json through to auth check (401 without token)', async () => {
    const mock = createMockRes();
    await routerHandler(
      createMockReq('POST', '/api/exams/publish', {
        origin: 'https://portal.cambridge-school.com',
        'content-type': 'application/json; charset=utf-8',
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(401);
    expect(mock.getJson().code).toBe('UNAUTHENTICATED');
  });
});
