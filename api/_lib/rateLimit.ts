import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getAdminDb } from './admin.js';
import { sendError } from './http.js';

const buckets = new Map<string, number[]>();

/**
 * Extracts the client IP address while preventing X-Forwarded-For spoofing.
 * Proxy headers are only trusted when running behind Vercel (`VERCEL=1`) or `TRUST_PROXY=true`.
 */
export function getClientIp(req: IncomingMessage): string {
  const trustProxy = process.env.VERCEL === '1' || process.env.TRUST_PROXY === 'true';
  if (trustProxy) {
    const vercelIp = req.headers['x-vercel-forwarded-for'];
    const realIp = req.headers['x-real-ip'];
    const forwarded = req.headers['x-forwarded-for'];
    const candidate =
      (Array.isArray(vercelIp) ? vercelIp[0] : vercelIp) ??
      (Array.isArray(realIp) ? realIp[0] : realIp) ??
      (Array.isArray(forwarded) ? forwarded[0] : forwarded);

    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.split(',')[0].trim();
    }
  }

  return req.socket?.remoteAddress ?? 'unknown';
}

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

/**
 * Enforces a distributed sliding-window rate limit backed by Firestore (`rateLimits/{hash}`)
 * when Firebase Admin is configured, falling back to in-memory sliding window in local/test runs.
 */
export async function checkDistributedRateLimit(
  res: ServerResponse,
  key: string,
  maxAttempts: number,
  windowMs: number,
  now = Date.now(),
): Promise<boolean> {
  if (process.env.RATE_LIMIT_STORE === 'memory' || process.env.VITEST === 'true') {
    return checkRateLimit(res, key, maxAttempts, windowMs, now);
  }

  try {
    const db = getAdminDb();
    const docId = createHash('sha256').update(key).digest('hex').slice(0, 40);
    const ref = db.collection('rateLimits').doc(docId);
    const cutoff = now - windowMs;

    const outcome = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const raw = snap.exists ? (snap.data()?.timestamps as unknown) : [];
      const timestamps = Array.isArray(raw)
        ? raw.filter((ts): ts is number => typeof ts === 'number' && ts > cutoff)
        : [];

      if (timestamps.length >= maxAttempts) {
        const oldest = timestamps[0];
        const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
        return { allowed: false as const, retryAfterSec };
      }

      timestamps.push(now);
      tx.set(ref, { timestamps, updatedAt: now }, { merge: true });
      return { allowed: true as const };
    });

    if (!outcome.allowed) {
      res.setHeader('Retry-After', String(outcome.retryAfterSec));
      sendError(
        res,
        429,
        'RATE_LIMITED',
        `Too many requests. Please wait ${outcome.retryAfterSec} seconds and try again.`,
      );
      return false;
    }

    return true;
  } catch {
    return checkRateLimit(res, key, maxAttempts, windowMs, now);
  }
}

export function resetRateLimits(): void {
  buckets.clear();
}
