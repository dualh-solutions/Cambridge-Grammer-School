import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateTempPassword, MIN_TEMP_PASSWORD_LENGTH } from './passwords.js';

function collectCodeFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const out: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectCodeFiles(full));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('Cryptographic Randomness & Password Entropy', () => {
  it('never uses non-cryptographic Math.random() anywhere in src/, api/, shared/, or scripts/', () => {
    const dirs = ['src', 'api', 'shared', 'scripts'].map((d) => path.resolve(process.cwd(), d));
    const files = dirs.flatMap(collectCodeFiles);
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(process.cwd(), file);
      expect(content, `${rel} must not use Math.random()`).not.toMatch(/\bMath\.random\s*\(/);
    }
  });

  it('rejects temporary password lengths below MIN_TEMP_PASSWORD_LENGTH', () => {
    expect(() => generateTempPassword(MIN_TEMP_PASSWORD_LENGTH - 1)).toThrow();
    expect(() => generateTempPassword(0)).toThrow();
  });

  it('generates unique 14-char passwords containing upper, lower, digit, and symbol', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const pwd = generateTempPassword();
      expect(pwd).toHaveLength(14);
      expect(pwd).toMatch(/[A-Z]/);
      expect(pwd).toMatch(/[a-z]/);
      expect(pwd).toMatch(/[0-9]/);
      expect(pwd).toMatch(/[!@#$%]/);
      seen.add(pwd);
    }
    expect(seen.size).toBe(100);
  });
});
