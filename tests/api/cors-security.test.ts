import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../api/_lib/admin', () => ({
  getAdminAuth: () => ({ verifyIdToken: vi.fn() }),
  getAdminDb: () => ({}),
}));

import { resetRateLimits } from '../../api/_lib/rateLimit.js';
import routerHandler from '../../api/index.js';

function createMockReq(method: string, url: string, headers: Record<string, string> = {}) {
  return {
    method,
    url,
    headers,
    socket: { remoteAddress: '127.0.0.1' },
  } as unknown as IncomingMessage;
}

function createMockRes() {
  let body = '';
  const headers = new Map<string, string>();
  const res = {
    statusCode: 200,
    writableEnded: false,
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
    },
    end(chunk?: string) {
      if (chunk) body += chunk;
      res.writableEnded = true;
    },
  };
  return {
    res: res as unknown as ServerResponse,
    getStatus: () => res.statusCode,
    getJson: () => (body ? JSON.parse(body) : null),
    getHeader: (name: string) => headers.get(name.toLowerCase()),
  };
}

describe('CORS Allowlist & Preflight Security', () => {
  const origAllowed = process.env.ALLOWED_ORIGIN;

  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimits();
    process.env.ALLOWED_ORIGIN = 'https://portal.cambridge-school.com';
  });

  afterEach(() => {
    process.env.ALLOWED_ORIGIN = origAllowed;
  });

  it('rejects OPTIONS preflight from untrusted origin without CORS allow headers', async () => {
    const mock = createMockRes();
    await routerHandler(
      createMockReq('OPTIONS', '/api/fees/record-payment', {
        origin: 'https://evil.example',
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(403);
    expect(mock.getHeader('access-control-allow-origin')).toBeUndefined();
    expect(mock.getHeader('access-control-allow-credentials')).toBeUndefined();
  });

  it('rejects GET /api/health from untrusted origin with 403', async () => {
    const mock = createMockRes();
    await routerHandler(
      createMockReq('GET', '/api/health', {
        origin: 'https://evil.example',
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(403);
    expect(mock.getHeader('access-control-allow-origin')).toBeUndefined();
  });

  it('responds 204 to OPTIONS preflight from trusted origin with strict methods/headers and no credentials', async () => {
    const mock = createMockRes();
    await routerHandler(
      createMockReq('OPTIONS', '/api/exams/publish', {
        origin: 'https://portal.cambridge-school.com',
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(204);
    expect(mock.getHeader('access-control-allow-origin')).toBe(
      'https://portal.cambridge-school.com',
    );
    expect(mock.getHeader('access-control-allow-methods')).toBe('POST');
    expect(mock.getHeader('access-control-allow-headers')).toBe('Content-Type, Authorization');
    expect(mock.getHeader('access-control-allow-credentials')).toBeUndefined();
    expect(mock.getHeader('vary')).toBe('Origin');
  });

  it('restricts OPTIONS /api/health to GET only', async () => {
    const mock = createMockRes();
    await routerHandler(
      createMockReq('OPTIONS', '/api/health', {
        origin: 'https://portal.cambridge-school.com',
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(204);
    expect(mock.getHeader('access-control-allow-methods')).toBe('GET');
  });

  it('rejects OPTIONS without Origin header with 405', async () => {
    const mock = createMockRes();
    await routerHandler(createMockReq('OPTIONS', '/api/exams/publish'), mock.res);

    expect(mock.getStatus()).toBe(405);
  });
});
