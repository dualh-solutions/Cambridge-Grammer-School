import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function collectFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const out: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('Session Storage, Logout & Invalidation Guard', () => {
  it('never stores tokens or session data in localStorage, sessionStorage, or cookies', () => {
    const srcFiles = collectFiles(path.resolve(process.cwd(), 'src'));
    const apiFiles = collectFiles(path.resolve(process.cwd(), 'api'));

    for (const file of srcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(process.cwd(), file);
      expect(content, `${rel} must not use localStorage`).not.toMatch(/\blocalStorage\b/);
      expect(content, `${rel} must not use sessionStorage`).not.toMatch(/\bsessionStorage\b/);
      expect(content, `${rel} must not use document.cookie`).not.toMatch(/\bdocument\.cookie\b/);
    }

    for (const file of apiFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(process.cwd(), file);
      expect(content, `${rel} must not set insecure cookies`).not.toMatch(/set-cookie/i);
    }
  });

  it('clears React Query cache on sign-out and deactivation in AuthProvider', () => {
    const authProvider = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/auth/AuthProvider.tsx'),
      'utf8',
    );
    expect(authProvider).toContain('queryClient.clear()');
    expect(authProvider).toContain('onIdTokenChanged');
  });

  it('revokes refresh tokens on all account deactivation and password reset paths', () => {
    const filesRequiringRevocation = [
      'api/_handlers/users/reset-password.ts',
      'api/_handlers/users/set-active.ts',
      'api/_handlers/students/withdraw.ts',
      'api/_handlers/promotion/run.ts',
    ];

    for (const rel of filesRequiringRevocation) {
      const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      expect(content, `${rel} must call revokeRefreshTokens`).toContain('revokeRefreshTokens');
    }
  });
});
