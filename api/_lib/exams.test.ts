import { describe, expect, it } from 'vitest';
import { computeSectionPublishedResults, resolveGrade, roundPercentage } from './exams.js';
import type {
  Enrollment,
  Exam,
  GradingBand,
  MarksSheet,
  SectionSubject,
} from '../../shared/types.js';

const BANDS: GradingBand[] = [
  { min: 90, grade: 'A*' },
  { min: 80, grade: 'A' },
  { min: 70, grade: 'B' },
  { min: 60, grade: 'C' },
  { min: 50, grade: 'D' },
  { min: 40, grade: 'E' },
  { min: 0, grade: 'U' },
];

describe('exam grading and result engine', () => {
  it('respects exact grade boundaries (89.5 vs 90)', () => {
    expect(resolveGrade(89.5, BANDS)).toBe('A');
    expect(resolveGrade(90, BANDS)).toBe('A*');
    expect(roundPercentage(179, 200)).toBe(89.5);
    expect(resolveGrade(roundPercentage(179, 200), BANDS)).toBe('A');
  });

  it('handles electives, absentees, and competition tie positions (1, 2, 2, 4)', () => {
    const exam: Exam = {
      id: '2026-27_term-1',
      sessionId: '2026-27',
      name: 'Term 1',
      slug: 'term-1',
      classIds: ['grade-9'],
      startDate: '2026-10-01',
      endDate: '2026-10-10',
      defaultMaxMarks: 100,
      status: 'locked',
    };

    const sectionSubjects: SectionSubject[] = [
      {
        id: 'sec_math',
        sessionId: '2026-27',
        sectionId: '2026-27_grade-9_a',
        classId: 'grade-9',
        subjectId: 'math',
        subjectName: 'Mathematics',
        teacherId: 't-001',
        isElective: false,
      },
      {
        id: 'sec_cs',
        sessionId: '2026-27',
        sectionId: '2026-27_grade-9_a',
        classId: 'grade-9',
        subjectId: 'cs',
        subjectName: 'Computer Science',
        teacherId: 't-002',
        isElective: true,
      },
      {
        id: 'sec_bio',
        sessionId: '2026-27',
        sectionId: '2026-27_grade-9_a',
        classId: 'grade-9',
        subjectId: 'bio',
        subjectName: 'Biology',
        teacherId: 't-003',
        isElective: true,
      },
    ];

    const enrollments: Enrollment[] = [
      {
        id: '2026-27_p-01',
        sessionId: '2026-27',
        studentId: 'p-01',
        admissionNo: 'P-01',
        studentName: 'Ayesha',
        classId: 'grade-9',
        sectionId: '2026-27_grade-9_a',
        sectionName: 'Grade 9-A',
        rollNo: 1,
        electiveSubjectIds: ['cs'],
        status: 'active',
      },
      {
        id: '2026-27_p-02',
        sessionId: '2026-27',
        studentId: 'p-02',
        admissionNo: 'P-02',
        studentName: 'Bilal',
        classId: 'grade-9',
        sectionId: '2026-27_grade-9_a',
        sectionName: 'Grade 9-A',
        rollNo: 2,
        electiveSubjectIds: ['cs'],
        status: 'active',
      },
      {
        id: '2026-27_p-03',
        sessionId: '2026-27',
        studentId: 'p-03',
        admissionNo: 'P-03',
        studentName: 'Clara',
        classId: 'grade-9',
        sectionId: '2026-27_grade-9_a',
        sectionName: 'Grade 9-A',
        rollNo: 3,
        electiveSubjectIds: ['bio'],
        status: 'active',
      },
      {
        id: '2026-27_p-04',
        sessionId: '2026-27',
        studentId: 'p-04',
        admissionNo: 'P-04',
        studentName: 'Danish',
        classId: 'grade-9',
        sectionId: '2026-27_grade-9_a',
        sectionName: 'Grade 9-A',
        rollNo: 4,
        electiveSubjectIds: ['bio'],
        status: 'active',
      },
    ];

    const marksBySubjectId = new Map<string, MarksSheet>([
      [
        'math',
        {
          id: 'm1',
          examId: exam.id,
          sectionId: '2026-27_grade-9_a',
          subjectId: 'math',
          sessionId: '2026-27',
          maxMarks: 100,
          enteredBy: 't-001',
          status: 'submitted',
          records: {
            'p-01': { marks: 95 },
            'p-02': { marks: 80 },
            'p-03': { marks: 80 },
            'p-04': { absent: true },
          },
        },
      ],
      [
        'cs',
        {
          id: 'm2',
          examId: exam.id,
          sectionId: '2026-27_grade-9_a',
          subjectId: 'cs',
          sessionId: '2026-27',
          maxMarks: 100,
          enteredBy: 't-002',
          status: 'submitted',
          records: { 'p-01': { marks: 95 }, 'p-02': { marks: 80 } },
        },
      ],
      [
        'bio',
        {
          id: 'm3',
          examId: exam.id,
          sectionId: '2026-27_grade-9_a',
          subjectId: 'bio',
          sessionId: '2026-27',
          maxMarks: 100,
          enteredBy: 't-003',
          status: 'submitted',
          records: { 'p-03': { marks: 80 }, 'p-04': { marks: 60 } },
        },
      ],
    ]);

    const results = computeSectionPublishedResults({
      exam,
      enrollments,
      sectionSubjects,
      marksBySubjectId,
      gradingBands: BANDS,
    });

    const byId = new Map(results.map((r) => [r.studentId, r]));
    expect(byId.get('p-01')?.subjects.map((s) => s.subjectId)).toEqual(['math', 'cs']);
    expect(byId.get('p-01')?.position).toBe(1);
    expect(byId.get('p-01')?.grade).toBe('A*');

    // Bilal (cs) and Clara (bio) both scored 160/200 = 80% -> tied for 2nd
    expect(byId.get('p-02')?.position).toBe(2);
    expect(byId.get('p-03')?.position).toBe(2);
    expect(byId.get('p-03')?.subjects.map((s) => s.subjectId)).toEqual(['math', 'bio']);

    // Danish absent in math (0), 60 in bio -> 30%, position 4
    expect(byId.get('p-04')?.position).toBe(4);
    expect(byId.get('p-04')?.subjects.find((s) => s.subjectId === 'math')?.grade).toBe('AB');
    expect(byId.get('p-04')?.percentage).toBe(30);
  });
});
