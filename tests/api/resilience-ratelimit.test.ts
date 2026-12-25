import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

const mockRunTransaction = vi.fn();

vi.mock('../../api/_lib/admin', () => ({
  getAdminDb: () => ({
    collection: () => ({
      doc: () => ({}),
    }),
    runTransaction: mockRunTransaction,
  }),
  getAdminAuth: () => ({
    verifyIdToken: vi.fn(),
  }),
}));

import { MAX_BODY_BYTES, parseBody } from '../../api/_lib/http.js';
import {
  checkDistributedRateLimit,
  getClientIp,
  resetRateLimits,
} from '../../api/_lib/rateLimit.js';
import routerHandler, { MAX_URL_LENGTH } from '../../api/index.js';

function createMockReq(
  method: string,
  url: string,
  headers: Record<string, string> = {},
  body?: unknown,
  remoteAddress = '10.0.0.5',
) {
  return {
    method,
    url,
    headers,
    socket: { remoteAddress },
    ...(body !== undefined ? { body } : {}),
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
    getJson: () => JSON.parse(body),
    getHeader: (name: string) => headers.get(name.toLowerCase()),
  };
}

describe('Rate Limiting, Proxy Trust & Resource Limits', () => {
  const origVercel = process.env.VERCEL;
  const origTrustProxy = process.env.TRUST_PROXY;
  const origVitest = process.env.VITEST;

  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimits();
    delete process.env.VERCEL;
    delete process.env.TRUST_PROXY;
  });

  afterEach(() => {
    process.env.VERCEL = origVercel;
    process.env.TRUST_PROXY = origTrustProxy;
    process.env.VITEST = origVitest;
  });

  describe('Trusted proxy IP extraction (getClientIp)', () => {
    it('ignores spoofed X-Forwarded-For when not behind a trusted proxy', () => {
      const req = createMockReq(
        'GET',
        '/api/health',
        { 'x-forwarded-for': '1.2.3.4', 'x-vercel-forwarded-for': '5.6.7.8' },
        undefined,
        '192.168.1.50',
      );
      expect(getClientIp(req)).toBe('192.168.1.50');
    });

    it('uses x-vercel-forwarded-for / first x-forwarded-for IP when VERCEL=1', () => {
      process.env.VERCEL = '1';
      const r1 = createMockReq(
        'GET',
        '/api/health',
        { 'x-vercel-forwarded-for': '203.0.113.10', 'x-forwarded-for': '198.51.100.1' },
        undefined,
        '127.0.0.1',
      );
      expect(getClientIp(r1)).toBe('203.0.113.10');

      const r2 = createMockReq(
        'GET',
        '/api/health',
        { 'x-forwarded-for': '198.51.100.9, 10.0.0.1' },
        undefined,
        '127.0.0.1',
      );
      expect(getClientIp(r2)).toBe('198.51.100.9');
    });
  });

  describe('Request size & URL length limits', () => {
    it('rejects Content-Length exceeding MAX_BODY_BYTES with 413', async () => {
      const req = createMockReq(
        'POST',
        '/api/test',
        { 'content-length': String(MAX_BODY_BYTES + 1) },
        '{}',
      );
      const mock = createMockRes();
      const parsed = await parseBody(req, mock.res, z.object({}));

      expect(parsed).toBeNull();
      expect(mock.getStatus()).toBe(413);
      expect(mock.getJson().code).toBe('VALIDATION');
    });

    it('rejects oversized string body exceeding MAX_BODY_BYTES with 413', async () => {
      const huge = JSON.stringify({ data: 'x'.repeat(MAX_BODY_BYTES + 100) });
      const req = createMockReq('POST', '/api/test', {}, huge);
      const mock = createMockRes();
      const parsed = await parseBody(req, mock.res, z.object({ data: z.string() }));

      expect(parsed).toBeNull();
      expect(mock.getStatus()).toBe(413);
    });

    it('rejects URLs exceeding MAX_URL_LENGTH with 414', async () => {
      const longUrl = `/api/health?q=${'a'.repeat(MAX_URL_LENGTH)}`;
      const mock = createMockRes();

      await routerHandler(createMockReq('GET', longUrl), mock.res);

      expect(mock.getStatus()).toBe(414);
      expect(mock.getJson().code).toBe('VALIDATION');
    });
  });

  describe('Distributed rate limiting', () => {
    it('enforces Firestore transactional rate limit when not in memory-only mode', async () => {
      delete process.env.VITEST;
      const now = 1_700_000_000_000;
      mockRunTransaction.mockImplementation(
        async (fn: (tx: { get: () => Promise<unknown>; set: () => void }) => Promise<unknown>) =>
          fn({
            get: async () => ({
              exists: true,
              data: () => ({ timestamps: [now - 1000, now - 500] }),
            }),
            set: vi.fn(),
          }),
      );

      const mock = createMockRes();
      const allowed = await checkDistributedRateLimit(mock.res, 'ip:1.2.3.4', 2, 60_000, now);

      expect(allowed).toBe(false);
      expect(mock.getStatus()).toBe(429);
      expect(mock.getJson().code).toBe('RATE_LIMITED');
      expect(mock.getHeader('retry-after')).toBeDefined();
    });

    it('blocks burst traffic on routerHandler after 120 requests from same IP', async () => {
      for (let i = 0; i < 120; i++) {
        const okMock = createMockRes();
        await routerHandler(createMockReq('GET', '/api/health', {}, undefined, '203.0.113.77'), okMock.res);
        expect(okMock.getStatus()).toBe(200);
      }

      const blocked = createMockRes();
      await routerHandler(createMockReq('GET', '/api/health', {}, undefined, '203.0.113.77'), blocked.res);
      expect(blocked.getStatus()).toBe(429);
      expect(blocked.getJson().code).toBe('RATE_LIMITED');
    });
  });
});
