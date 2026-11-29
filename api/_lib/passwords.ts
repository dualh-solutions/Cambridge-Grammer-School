import { randomInt } from 'node:crypto';

const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%';

/**
 * Generates a cryptographically random temporary password using an unambiguous alphabet.
 */
export function generateTempPassword(length = 12): string {
  let result = '';
  for (let i = 0; i < length; i += 1) {
    result += CHARSET[randomInt(0, CHARSET.length)];
  }
  return result;
}
