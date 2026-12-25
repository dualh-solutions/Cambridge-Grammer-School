/**
 * Normalizes an identifier (admission number, employee ID, class/section slug)
 * following 02-TRD.md §4.1:
 * trim, lowercase, spaces -> '-', '/' -> '-', allow only a-z, 0-9, '-', '_', '.'.
 *
 * This file lives in shared/ so both browser (src/) and server (api/) can import it.
 * The server's api/_lib/ids.ts contains the same logic plus buildLoginEmail().
 */
export function normalizeId(raw: string): string {
  if (raw.length > 256) {
    throw new Error('ID exceeds maximum length');
  }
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

/**
 * Validates that a string is a safe single-segment Firestore document ID
 * (no path separators, relative segments, whitespace, or control characters).
 */
export function isSafeFirestoreId(id: string): boolean {
  if (!id || id.length > 128) return false;
  if (id === '.' || id === '..') return false;
  if (id.includes('/') || id.includes('\\') || id.includes('..')) return false;
  if (id === '__proto__' || id === 'constructor' || id === 'prototype') return false;
  for (let i = 0; i < id.length; i += 1) {
    if (id.charCodeAt(i) < 32) return false;
  }
  return true;
}

/** Deterministic section ID: {sessionId}_{classId}_{normalizedSectionName} */
export function buildSectionId(sessionId: string, classId: string, sectionName: string): string {
  return `${normalizeId(sessionId)}_${normalizeId(classId)}_${normalizeId(sectionName)}`;
}

/** Deterministic sectionSubject ID: {sectionId}_{subjectId} */
export function buildSectionSubjectId(sectionId: string, subjectId: string): string {
  return `${sectionId}_${normalizeId(subjectId)}`;
}
