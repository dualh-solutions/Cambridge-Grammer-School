import { describe, expect, it } from 'vitest';
import { examFormSchema, marksSheetSchema, publishExamSchema } from './exams.js';

describe('exams schemas', () => {
  it('validates exam creation form and enforces endDate >= startDate', () => {
    expect(
      examFormSchema.safeParse({
        sessionId: '2026-27',
        name: 'Term 1',
        classIds: ['grade-5', 'grade-6'],
        startDate: '2026-10-01',
        endDate: '2026-10-15',
        defaultMaxMarks: 100,
      }).success,
    ).toBe(true);

    expect(
      examFormSchema.safeParse({
        sessionId: '2026-27',
        name: 'Term 1',
        classIds: ['grade-5'],
        startDate: '2026-10-15',
        endDate: '2026-10-01',
        defaultMaxMarks: 100,
      }).success,
    ).toBe(false);
  });

  it('rejects marks exceeding maxMarks and accepts absent entries', () => {
    expect(
      marksSheetSchema.safeParse({
        examId: '2026-27_term-1',
        sectionId: '2026-27_grade-5_a',
        subjectId: 'math',
        sessionId: '2026-27',
        maxMarks: 100,
        status: 'submitted',
        records: {
          'p-01': { marks: 87 },
          'p-02': { absent: true },
          'p-03': { marks: 0 },
        },
      }).success,
    ).toBe(true);

    expect(
      marksSheetSchema.safeParse({
        examId: '2026-27_term-1',
        sectionId: '2026-27_grade-5_a',
        subjectId: 'math',
        sessionId: '2026-27',
        maxMarks: 100,
        status: 'submitted',
        records: { 'p-01': { marks: 105 } },
      }).success,
    ).toBe(false);
  });

  it('requires examId on publish', () => {
    expect(publishExamSchema.safeParse({ examId: '2026-27_term-1' }).success).toBe(true);
    expect(publishExamSchema.safeParse({ examId: '' }).success).toBe(false);
  });
});
