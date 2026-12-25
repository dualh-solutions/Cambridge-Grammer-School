import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

vi.mock('../../api/_lib/admin', () => ({
  getAdminAuth: () => ({ verifyIdToken: vi.fn() }),
  getAdminDb: () => ({}),
}));

import { parseBody } from '../../api/_lib/http.js';
import { resetRateLimits } from '../../api/_lib/rateLimit.js';
import routerHandler, { ROUTES } from '../../api/index.js';

describe('Production Configuration & Error Handling', () => {
  it('enforces all required HTTP security headers in vercel.json', () => {
    const vercel = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8'),
    ) as { headers?: Array<{ headers?: Array<{ key: string; value: string }> }> };

    const map = new Map(
      (vercel.headers ?? []).flatMap((h) => h.headers ?? []).map((h) => [h.key, h.value]),
    );

    expect(map.get('Strict-Transport-Security')).toContain('max-age=63072000');
    expect(map.get('X-Frame-Options')).toBe('DENY');
    expect(map.get('X-Content-Type-Options')).toBe('nosniff');
    expect(map.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(map.get('Permissions-Policy')).toContain('camera=()');
    expect(map.get('Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(map.get('X-Permitted-Cross-Domain-Policies')).toBe('none');
  });

  it('disables source maps in vite.config.ts for production builds', () => {
    const viteCfg = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
    expect(viteCfg).toContain('sourcemap: false');
  });

  it('does not leak internal JSON parser details on malformed JSON bodies', async () => {
    const req = {
      method: 'POST',
      url: '/api/test',
      headers: { 'content-type': 'application/json' },
      body: '{invalid-json',
    } as unknown as IncomingMessage;

    let body = '';
    const res = {
      statusCode: 200,
      setHeader() {},
      end(chunk?: string) {
        if (chunk) body += chunk;
      },
    } as unknown as ServerResponse;

    const parsed = await parseBody(req, res, z.object({}));
    expect(parsed).toBeNull();
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(body)).toEqual({
      ok: false,
      code: 'VALIDATION',
      message: 'Invalid JSON body',
    });
  });

  it('does not leak stack traces when a route handler throws an unexpected error', async () => {
    resetRateLimits();
    const originalHealth = ROUTES.health;
    ROUTES.health = () => {
      throw new Error('SECRET_INTERNAL_DB_FAILURE at /app/secret.ts:42');
    };

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const req = {
        method: 'GET',
        url: '/api/health',
        headers: {},
        socket: { remoteAddress: '127.0.0.1' },
      } as unknown as IncomingMessage;

      let body = '';
      const mockRes = {
        statusCode: 200,
        writableEnded: false,
        setHeader() {},
        end(chunk?: string) {
          if (chunk) body += chunk;
          mockRes.writableEnded = true;
        },
      };

      await routerHandler(req, mockRes as unknown as ServerResponse);
      expect(mockRes.statusCode).toBe(500);
      expect(body).not.toContain('SECRET_INTERNAL_DB_FAILURE');
      expect(JSON.parse(body)).toEqual({
        ok: false,
        code: 'SERVER',
        message: 'Internal server error',
      });
    } finally {
      ROUTES.health = originalHealth;
      consoleSpy.mockRestore();
    }
  });
});
