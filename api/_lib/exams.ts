import type {
  Enrollment,
  Exam,
  GradingBand,
  MarksSheet,
  PublishedResult,
  SectionSubject,
  SubjectResult,
} from '../../shared/types.js';

export function resolveGrade(percentage: number, bands: GradingBand[]): string {
  const sorted = [...bands].sort((a, b) => b.min - a.min);
  for (const band of sorted) {
    if (percentage >= band.min) {
      return band.grade;
    }
  }
  return sorted[sorted.length - 1]?.grade ?? 'U';
}

export function roundPercentage(obtainedTotal: number, maxTotal: number): number {
  if (maxTotal <= 0) return 0;
  return Math.round((obtainedTotal / maxTotal) * 1000) / 10;
}

/**
 * Computes PublishedResult objects (without serverTimestamp) for all active enrollments
 * of one section in an exam, respecting electives and competition-style tie positions (1, 2, 2, 4).
 */
export function computeSectionPublishedResults(params: {
  exam: Exam;
  enrollments: Enrollment[];
  sectionSubjects: SectionSubject[];
  marksBySubjectId: Map<string, MarksSheet>;
  gradingBands: GradingBand[];
}): Array<Omit<PublishedResult, 'publishedAt'>> {
  const { exam, enrollments, sectionSubjects, marksBySubjectId, gradingBands } = params;

  const rawResults: Array<Omit<PublishedResult, 'publishedAt' | 'position'>> = enrollments.map(
    (enrollment) => {
      const applicableSubjects = sectionSubjects.filter(
        (ss) => !ss.isElective || enrollment.electiveSubjectIds.includes(ss.subjectId),
      );

      let maxTotal = 0;
      let obtainedTotal = 0;

      const subjects: SubjectResult[] = applicableSubjects.map((ss) => {
        const sheet = marksBySubjectId.get(ss.subjectId);
        const max = sheet?.maxMarks ?? exam.defaultMaxMarks;
        const entry = sheet?.records?.[enrollment.studentId];

        maxTotal += max;

        if (entry?.absent) {
          return {
            subjectId: ss.subjectId,
            name: ss.subjectName,
            max,
            obtained: 0,
            absent: true,
            grade: 'AB',
          };
        }

        const obtained = typeof entry?.marks === 'number' ? entry.marks : 0;
        obtainedTotal += obtained;
        const pct = max > 0 ? Math.round((obtained / max) * 1000) / 10 : 0;

        return {
          subjectId: ss.subjectId,
          name: ss.subjectName,
          max,
          obtained,
          absent: false,
          grade: resolveGrade(pct, gradingBands),
        };
      });

      const percentage = roundPercentage(obtainedTotal, maxTotal);
      const grade = resolveGrade(percentage, gradingBands);

      return {
        id: `${exam.id}_${enrollment.studentId}`,
        examId: exam.id,
        studentId: enrollment.studentId,
        sessionId: exam.sessionId,
        examName: exam.name,
        classId: enrollment.classId,
        sectionId: enrollment.sectionId,
        sectionName: enrollment.sectionName,
        studentName: enrollment.studentName,
        admissionNo: enrollment.admissionNo,
        rollNo: enrollment.rollNo,
        subjects,
        maxTotal,
        obtainedTotal,
        percentage,
        grade,
      };
    },
  );

  // Assign positions within the section (standard competition ranking: 1, 2, 2, 4)
  const ranked = [...rawResults].sort(
    (a, b) => b.percentage - a.percentage || b.obtainedTotal - a.obtainedTotal,
  );

  const positions = new Map<string, number>();
  let currentPos = 0;
  let lastScoreKey: string | null = null;

  ranked.forEach((item, index) => {
    const scoreKey = `${item.percentage}:${item.obtainedTotal}`;
    if (scoreKey !== lastScoreKey) {
      currentPos = index + 1;
      lastScoreKey = scoreKey;
    }
    positions.set(item.studentId, currentPos);
  });

  return rawResults.map((item) => ({
    ...item,
    position: positions.get(item.studentId) ?? 1,
  }));
}
