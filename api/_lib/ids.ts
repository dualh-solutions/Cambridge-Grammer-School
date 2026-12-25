/**
 * Normalizes an identifier (admission number, employee ID, class/section slug)
 * following 02-TRD.md §4.1:
 * trim, lowercase, spaces -> '-', '/' -> '-', allow only a-z, 0-9, '-', '_', '.'.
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
 * Builds a deterministic login email identifier (not a real inbox)
 * from an admission number or employee ID and the configured domain.
 */
export function buildLoginEmail(rawId: string, domain: string): string {
  const cleanDomain = domain.trim().toLowerCase();
  if (!cleanDomain || cleanDomain.includes('@') || /\s/.test(cleanDomain)) {
    throw new Error('Invalid login email domain');
  }

  return `${normalizeId(rawId)}@${cleanDomain}`;
}
