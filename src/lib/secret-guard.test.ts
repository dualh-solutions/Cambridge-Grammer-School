import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_DIR = path.resolve(process.cwd(), 'src');

const FORBIDDEN_CLIENT_TOKENS = [
  'FIREBASE_SERVICE_ACCOUNT_B64',
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET',
  'HEALTHCHECK_SECRET',
  'firebase-admin',
  '@aws-sdk',
  'BEGIN PRIVATE KEY',
];

function collectSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

describe('Client bundle secret-leakage guard', () => {
  const files = collectSourceFiles(SRC_DIR);

  it('finds frontend source files to scan', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it('never references server-only secrets, SDKs, or process.env in src/', () => {
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(process.cwd(), file);

      for (const token of FORBIDDEN_CLIENT_TOKENS) {
        expect(content, `${rel} must not reference ${token}`).not.toContain(token);
      }

      expect(content, `${rel} must not access process.env`).not.toMatch(/\bprocess\.env\b/);
    }
  });
});
