import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../api/_lib/admin', () => ({
  getAdminAuth: () => ({ verifyIdToken: vi.fn() }),
  getAdminDb: () => ({}),
}));

import { normalizeId } from '../../shared/ids.js';
import { fileDownloadUrlSchema } from '../../shared/schemas/people.js';
import { ALL_ROLES, verifyCaller } from '../../api/_lib/auth.js';
import { applyCors } from '../../api/_lib/http.js';

function collectCodeFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const out: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectCodeFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('Regex Complexity (ReDoS) & Input Bounds', () => {
  it('never constructs dynamic new RegExp() from variables in src/, api/, shared/, or scripts/', () => {
    const dirs = ['src', 'api', 'shared', 'scripts'].map((d) => path.resolve(process.cwd(), d));
    const files = dirs.flatMap(collectCodeFiles);
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(process.cwd(), file);
      expect(content, `${rel} must not use dynamic new RegExp()`).not.toMatch(/\bnew\s+RegExp\s*\(/);
    }
  });

  it('rejects oversized Authorization headers without regex backtracking', async () => {
    const hugeHeader = `Bearer ${'a'.repeat(20_000)}`;
    const req = {
      method: 'POST',
      url: '/api/test',
      headers: { authorization: hugeHeader },
    } as unknown as IncomingMessage;

    let body = '';
    const res = {
      statusCode: 200,
      setHeader() {},
      end(chunk?: string) {
        if (chunk) body += chunk;
      },
    } as unknown as ServerResponse;

    const start = performance.now();
    const caller = await verifyCaller(req, res, { allowedRoles: ALL_ROLES });
    const elapsed = performance.now() - start;

    expect(caller).toBeNull();
    expect(res.statusCode).toBe(401);
    expect(JSON.parse(body).code).toBe('UNAUTHENTICATED');
    expect(elapsed).toBeLessThan(50);
  });

  it('rejects oversized Origin headers in applyCors', () => {
    const req = {
      method: 'OPTIONS',
      url: '/api/test',
      headers: { origin: `https://example.com/${'/'.repeat(1000)}` },
    } as unknown as IncomingMessage;
    const res = {
      statusCode: 200,
      setHeader() {},
      end() {},
    } as unknown as ServerResponse;

    expect(applyCors(req, res, 'exams/publish')).toBe(false);
    expect(res.statusCode).toBe(403);
  });

  it('enforces max length on normalizeId and fileDownloadUrlSchema.r2Key', () => {
    expect(() => normalizeId('-'.repeat(500))).toThrow();
    expect(
      fileDownloadUrlSchema.safeParse({ r2Key: `students/p-1/docs/${'a'.repeat(300)}.pdf` })
        .success,
    ).toBe(false);
  });
});
