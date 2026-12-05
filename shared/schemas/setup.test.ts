import { describe, expect, it } from 'vitest';
import { buildSectionId, buildSectionSubjectId, normalizeId } from '../ids.js';
import {
  classSchema,
  feeTypeSchema,
  gradingSettingsSchema,
  schoolSettingsSchema,
  sectionSchema,
  sessionSchema,
  subjectSchema,
} from './setup.js';

describe('Phase 2 ID builders', () => {
  it('builds deterministic section IDs', () => {
    expect(buildSectionId('2026-27', 'grade-5', 'A')).toBe('2026-27_grade-5_a');
    expect(buildSectionId('2026-27', 'Playgroup', 'Blue Bell')).toBe('2026-27_playgroup_blue-bell');
  });

  it('builds deterministic sectionSubject IDs', () => {
    expect(buildSectionSubjectId('2026-27_grade-5_a', 'Mathematics')).toBe(
      '2026-27_grade-5_a_mathematics',
    );
  });

  it('normalizes class and subject slugs consistently', () => {
    expect(normalizeId('Grade 10')).toBe('grade-10');
    expect(normalizeId('Annual Fund')).toBe('annual-fund');
  });
});

describe('Phase 2 Zod schemas', () => {
  it('validates academic session dates', () => {
    const valid = sessionSchema.safeParse({
      name: '2026-27',
      startDate: '2026-08-01',
      endDate: '2027-07-31',
      status: 'active',
    });
    expect(valid.success).toBe(true);

    const badDates = sessionSchema.safeParse({
      name: '2026-27',
      startDate: '2027-08-01',
      endDate: '2026-07-31',
      status: 'active',
    });
    expect(badDates.success).toBe(false);
  });

  it('validates class, section, subject, feeType, schoolSettings', () => {
    expect(classSchema.safeParse({ name: 'Grade 5', order: 8, hasElectives: false }).success).toBe(
      true,
    );
    expect(sectionSchema.safeParse({ classId: 'grade-5', name: 'A', capacity: 30 }).success).toBe(
      true,
    );
    const subj = subjectSchema.parse({ name: 'Mathematics', code: 'math', isElective: false });
    expect(subj.code).toBe('MATH');
    expect(
      feeTypeSchema.safeParse({
        name: 'Annual Fund',
        frequency: 'yearly',
        defaultAmount: 3000,
        active: true,
      }).success,
    ).toBe(true);
    expect(
      schoolSettingsSchema.safeParse({
        name: 'Cambridge School',
        address: 'Main Campus',
        phone: '0300-1234567',
        currency: 'PKR',
        dueDay: 10,
      }).success,
    ).toBe(true);
  });

  it('requires a 0% band and unique minimums in grading settings', () => {
    const missingZero = gradingSettingsSchema.safeParse({
      bands: [{ min: 50, grade: 'D' }],
    });
    expect(missingZero.success).toBe(false);

    const duplicateMin = gradingSettingsSchema.safeParse({
      bands: [
        { min: 80, grade: 'A' },
        { min: 80, grade: 'B' },
        { min: 0, grade: 'U' },
      ],
    });
    expect(duplicateMin.success).toBe(false);

    const valid = gradingSettingsSchema.safeParse({
      bands: [
        { min: 90, grade: 'A*' },
        { min: 0, grade: 'U' },
      ],
    });
    expect(valid.success).toBe(true);
  });
});
