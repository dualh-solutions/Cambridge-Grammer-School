import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockGet = vi.fn();
const mockR2Send = vi.fn();

vi.mock('../_lib/admin', () => ({
  getAdminDb: () => ({
    collection: () => ({
      doc: () => ({
        get: mockGet,
      }),
    }),
  }),
}));

vi.mock('../_lib/r2', () => ({
  getR2Client: () => ({
    send: mockR2Send,
  }),
  getR2Bucket: () => 'test-bucket',
}));

import handler from './health.js';

function createMockReq(method: string, url: string, headers: Record<string, string> = {}) {
  return {
    method,
    url,
    headers,
  } as unknown as IncomingMessage;
}

function createMockRes() {
  let body = '';
  const headers = new Map<string, string>();
  const res = {
    statusCode: 200,
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
    },
    end(chunk?: string) {
      if (chunk) body += chunk;
    },
  };
  return {
    res: res as unknown as ServerResponse,
    getStatus: () => res.statusCode,
    getJson: () => JSON.parse(body),
    getHeader: (name: string) => headers.get(name.toLowerCase()),
  };
}

describe('GET /api/health', () => {
  const originalSecret = process.env.HEALTHCHECK_SECRET;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.HEALTHCHECK_SECRET = 'super-secret-health-token';
  });

  afterEach(() => {
    process.env.HEALTHCHECK_SECRET = originalSecret;
  });

  it('returns { ok: true } without touching Firestore or R2 on basic check', async () => {
    const req = createMockReq('GET', '/api/health');
    const mock = createMockRes();

    await handler(req, mock.res);

    expect(mock.getStatus()).toBe(200);
    expect(mock.getJson()).toEqual({ ok: true });
    expect(mock.getHeader('cache-control')).toBe('no-store');
    expect(mockGet).not.toHaveBeenCalled();
    expect(mockR2Send).not.toHaveBeenCalled();
  });

  it('rejects non-GET requests with 405', async () => {
    const req = createMockReq('POST', '/api/health');
    const mock = createMockRes();

    await handler(req, mock.res);

    expect(mock.getStatus()).toBe(405);
    expect(mock.getJson().ok).toBe(false);
  });

  it('rejects deep services check without valid secret header', async () => {
    const req = createMockReq('GET', '/api/health?check=services');
    const mock = createMockRes();

    await handler(req, mock.res);

    expect(mock.getStatus()).toBe(401);
    expect(mock.getJson()).toEqual({
      ok: false,
      code: 'UNAUTHENTICATED',
      message: 'Unauthorized health check',
    });
    expect(mockGet).not.toHaveBeenCalled();
    expect(mockR2Send).not.toHaveBeenCalled();
  });

  it('rejects deep services check when secret header is wrong', async () => {
    const req = createMockReq('GET', '/api/health?check=services', {
      'x-health-secret': 'wrong-secret',
    });
    const mock = createMockRes();

    await handler(req, mock.res);

    expect(mock.getStatus()).toBe(401);
    expect(mockGet).not.toHaveBeenCalled();
    expect(mockR2Send).not.toHaveBeenCalled();
  });

  it('checks Firestore and R2 when authorized', async () => {
    mockGet.mockResolvedValue({ exists: true });
    mockR2Send
      .mockResolvedValueOnce({}) // PutObjectCommand
      .mockResolvedValueOnce({
        Body: { transformToString: async () => 'ok' },
      }); // GetObjectCommand

    const req = createMockReq('GET', '/api/health?check=services', {
      'x-health-secret': 'super-secret-health-token',
    });
    const mock = createMockRes();

    await handler(req, mock.res);

    expect(mock.getStatus()).toBe(200);
    expect(mock.getJson()).toEqual({
      ok: true,
      firestore: { reachable: true, docExists: true },
      r2: { reachable: true, roundTripOk: true },
    });
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockR2Send).toHaveBeenCalledTimes(2);
  });
});
