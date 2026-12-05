import { describe, expect, it } from 'vitest';
import { correctAttendanceSchema, submitAttendanceSchema } from './attendance.js';

describe('submitAttendanceSchema', () => {
  it('accepts a valid submission payload', () => {
    const res = submitAttendanceSchema.safeParse({
      sectionId: '2026-27_grade-5_a',
      date: '2026-11-29',
      records: { 'p-01': 'P', 'p-02': 'A', 'p-03': 'L', 'p-04': 'LV' },
    });
    expect(res.success).toBe(true);
  });

  it('rejects empty records map', () => {
    const res = submitAttendanceSchema.safeParse({
      sectionId: '2026-27_grade-5_a',
      date: '2026-11-29',
      records: {},
    });
    expect(res.success).toBe(false);
  });

  it('rejects invalid date format', () => {
    const res = submitAttendanceSchema.safeParse({
      sectionId: '2026-27_grade-5_a',
      date: '29-11-2026',
      records: { 'p-01': 'P' },
    });
    expect(res.success).toBe(false);
  });

  it('rejects unknown attendance status codes', () => {
    const res = submitAttendanceSchema.safeParse({
      sectionId: '2026-27_grade-5_a',
      date: '2026-11-29',
      records: { 'p-01': 'X' },
    });
    expect(res.success).toBe(false);
  });
});

describe('correctAttendanceSchema', () => {
  it('accepts valid changes with a reason of at least 5 characters', () => {
    const res = correctAttendanceSchema.safeParse({
      sectionId: '2026-27_grade-5_a',
      date: '2026-11-29',
      changes: { 'p-02': 'P' },
      reason: 'Medical note received',
    });
    expect(res.success).toBe(true);
  });

  it('rejects empty changes map', () => {
    const res = correctAttendanceSchema.safeParse({
      sectionId: '2026-27_grade-5_a',
      date: '2026-11-29',
      changes: {},
      reason: 'Medical note received',
    });
    expect(res.success).toBe(false);
  });

  it('rejects short reason under 5 characters', () => {
    const res = correctAttendanceSchema.safeParse({
      sectionId: '2026-27_grade-5_a',
      date: '2026-11-29',
      changes: { 'p-02': 'P' },
      reason: 'fix',
    });
    expect(res.success).toBe(false);
  });
});
