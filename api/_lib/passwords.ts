import { randomInt } from 'node:crypto';

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghjkmnpqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%';
const CHARSET = `${UPPER}${LOWER}${DIGITS}${SYMBOLS}`;

export const MIN_TEMP_PASSWORD_LENGTH = 12;

/**
 * Generates a cryptographically random temporary password (>= 12 chars, default 14)
 * using Node's CSPRNG (`crypto.randomInt`) with guaranteed character-class diversity.
 */
export function generateTempPassword(length = 14): string {
  if (!Number.isInteger(length) || length < MIN_TEMP_PASSWORD_LENGTH) {
    throw new Error(`Temporary password length must be at least ${MIN_TEMP_PASSWORD_LENGTH}`);
  }

  const chars: string[] = [
    UPPER[randomInt(0, UPPER.length)],
    LOWER[randomInt(0, LOWER.length)],
    DIGITS[randomInt(0, DIGITS.length)],
    SYMBOLS[randomInt(0, SYMBOLS.length)],
  ];

  for (let i = chars.length; i < length; i += 1) {
    chars.push(CHARSET[randomInt(0, CHARSET.length)]);
  }

  // Cryptographic Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}
