import type { ServerResponse } from 'node:http';
import { sendError } from './http.js';

const buckets = new Map<string, number[]>();

/**
 * Enforces an in-memory sliding-window rate limit per key.
 * Returns true if the request is allowed, or sends 429 RATE_LIMITED and returns false.
 */
export function checkRateLimit(
  res: ServerResponse,
  key: string,
  maxAttempts: number,
  windowMs: number,
  now = Date.now(),
): boolean {
  const cutoff = now - windowMs;
  const timestamps = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

  if (timestamps.length >= maxAttempts) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    sendError(
      res,
      429,
      'RATE_LIMITED',
      `Too many requests. Please wait ${retryAfterSec} seconds and try again.`,
    );
    buckets.set(key, timestamps);
    return false;
  }

  timestamps.push(now);
  buckets.set(key, timestamps);
  return true;
}

export function resetRateLimits(): void {
  buckets.clear();
}
