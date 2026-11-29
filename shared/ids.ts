/**
 * Normalizes an identifier (admission number, employee ID, class/section slug)
 * following 02-TRD.md §4.1:
 * trim, lowercase, spaces -> '-', '/' -> '-', allow only a-z, 0-9, '-', '_', '.'.
 *
 * This file lives in shared/ so both browser (src/) and server (api/) can import it.
 * The server's api/_lib/ids.ts contains the same logic plus buildLoginEmail().
 */
export function normalizeId(raw: string): string {
  const normalized = raw
    .trim()
    .toLowerCase()
    .replace(/[\s/]+/g, '-')
    .replace(/[^a-z0-9\-_.]/g, '')
    .replace(/^-+|-+$/g, '');

  if (!normalized) {
    throw new Error('ID cannot be empty after normalization');
  }

  return normalized;
}

/** Deterministic section ID: {sessionId}_{classId}_{normalizedSectionName} */
export function buildSectionId(sessionId: string, classId: string, sectionName: string): string {
  return `${normalizeId(sessionId)}_${normalizeId(classId)}_${normalizeId(sectionName)}`;
}

/** Deterministic sectionSubject ID: {sectionId}_{subjectId} */
export function buildSectionSubjectId(sectionId: string, subjectId: string): string {
  return `${sectionId}_${normalizeId(subjectId)}`;
}
