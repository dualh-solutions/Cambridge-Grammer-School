import {
  ALLOWED_DOC_TYPES,
  ALLOWED_PHOTO_TYPES,
} from '../../shared/schemas/people.js';

export type AllowedMimeType = (typeof ALLOWED_DOC_TYPES)[number];

/**
 * Inspects the leading magic bytes of an uploaded file and returns the detected MIME type,
 * or null if the signature does not match JPEG, PNG, WebP, or PDF.
 */
export function detectFileSignature(bytes: Uint8Array): AllowedMimeType | null {
  if (bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // PDF: "%PDF-" (25 50 44 46 2D)
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  return null;
}

export function isAllowedSignatureForTarget(
  target: 'student-photo' | 'student-document' | 'school-logo',
  detected: AllowedMimeType | null,
): detected is AllowedMimeType {
  if (!detected) return false;
  if (target === 'student-document') {
    return ALLOWED_DOC_TYPES.includes(detected);
  }
  return ALLOWED_PHOTO_TYPES.includes(detected as (typeof ALLOWED_PHOTO_TYPES)[number]);
}

/**
 * Sanitizes a user-supplied filename for safe storage and display.
 */
export function sanitizeFileName(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() ?? 'file';
  const cleaned = base
    .replace(/[^a-zA-Z0-9.\-_]/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .slice(0, 100);
  return cleaned || 'document';
}
