import { describe, expect, it } from 'vitest';
import { restoreBackupSchema, runPromotionSchema } from './promotion.js';

describe('promotion and backup schemas', () => {
  it('validates promotion payload and rejects same-session promotion', () => {
    expect(
      runPromotionSchema.safeParse({
        fromSessionId: '2026-27',
        toSessionId: '2027-28',
        items: [
          {
            studentId: 'p-01',
            action: 'promote',
            targetClassId: 'grade-6',
            targetSectionId: '2027-28_grade-6_a',
            rollNo: 1,
          },
          { studentId: 'p-02', action: 'graduate' },
        ],
      }).success,
    ).toBe(true);

    expect(
      runPromotionSchema.safeParse({
        fromSessionId: '2026-27',
        toSessionId: '2026-27',
        items: [{ studentId: 'p-01', action: 'graduate' }],
      }).success,
    ).toBe(false);

    expect(
      runPromotionSchema.safeParse({
        fromSessionId: '2026-27',
        toSessionId: '2027-28',
        items: [{ studentId: 'p-01', action: 'promote' }],
      }).success,
    ).toBe(false);
  });

  it('validates restore payload with collection whitelist', () => {
    expect(
      restoreBackupSchema.safeParse({
        collection: 'students',
        dryRun: true,
        docs: [{ id: 'p-01', data: { fullName: 'Ayesha Khan' } }],
      }).success,
    ).toBe(true);

    expect(
      restoreBackupSchema.safeParse({
        collection: 'invalid_collection',
        dryRun: true,
        docs: [],
      }).success,
    ).toBe(false);
  });
});
