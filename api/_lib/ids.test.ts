import { describe, expect, it } from 'vitest';
import { buildLoginEmail, normalizeId } from './ids.js';

describe('normalizeId', () => {
  it('trims and lowercases standard IDs', () => {
    expect(normalizeId('  P-14  ')).toBe('p-14');
    expect(normalizeId('T-007')).toBe('t-007');
  });

  it('replaces spaces and slashes with hyphens', () => {
    expect(normalizeId('P 14')).toBe('p-14');
    expect(normalizeId('P/14')).toBe('p-14');
    expect(normalizeId('P / 14')).toBe('p-14');
    expect(normalizeId('Grade 5')).toBe('grade-5');
  });

  it('preserves allowed characters (a-z, 0-9, -, _, .)', () => {
    expect(normalizeId('2026-27_grade-5.a')).toBe('2026-27_grade-5.a');
  });

  it('strips disallowed characters and trims edge hyphens', () => {
    expect(normalizeId('/ P#14 /')).toBe('p14');
    expect(normalizeId('stu@2026!')).toBe('stu2026');
  });

  it('throws when the result is empty', () => {
    expect(() => normalizeId('')).toThrow();
    expect(() => normalizeId('   ')).toThrow();
    expect(() => normalizeId('///###')).toThrow();
  });
});

describe('buildLoginEmail', () => {
  it('builds a normalized identifier email', () => {
    expect(buildLoginEmail('P-14', 'cambridge-school.com')).toBe('p-14@cambridge-school.com');
    expect(buildLoginEmail(' T / 007 ', 'Cambridge-School.COM')).toBe('t-007@cambridge-school.com');
  });

  it('rejects invalid domains', () => {
    expect(() => buildLoginEmail('P-14', '')).toThrow();
    expect(() => buildLoginEmail('P-14', 'bad@domain.com')).toThrow();
    expect(() => buildLoginEmail('P-14', 'bad domain.com')).toThrow();
  });
});
