import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ZodType } from 'zod';
import type { ApiErrorCode } from '../../shared/types.js';

export const MAX_BODY_BYTES = 64 * 1024;

export class PayloadTooLargeError extends Error {
  constructor(message = 'Request body too large') {
    super(message);
    this.name = 'PayloadTooLargeError';
  }
}

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export function sendError(
  res: ServerResponse,
  status: number,
  code: ApiErrorCode,
  message: string,
): void {
  sendJson(res, status, { ok: false, code, message });
}

function getAllowedOrigins(req: IncomingMessage): Set<string> {
  const allowed = new Set<string>();
  const raw = process.env.ALLOWED_ORIGIN?.trim();
  if (raw) {
    for (const entry of raw.split(',')) {
      const trimmed = entry.trim().replace(/\/+$/, '');
      if (trimmed) allowed.add(trimmed);
    }
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    allowed.add(`https://${vercelUrl}`);
  }
  if (allowed.size === 0 && req.headers?.host) {
    const host = Array.isArray(req.headers.host) ? req.headers.host[0] : req.headers.host;
    if (host) {
      const proto = host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https';
      allowed.add(`${proto}://${host}`);
    }
  }
  return allowed;
}

/**
 * Applies strict allowlist-only CORS headers and handles OPTIONS preflight requests.
 * Returns `false` if the response was already sent (403 blocked origin or 204 preflight),
 * or `true` if request processing should continue.
 */
export function applyCors(req: IncomingMessage, res: ServerResponse, route: string): boolean {
  const originHeader = req.headers?.origin;
  const rawOrigin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
  const isHealth = route === 'health';
  const allowedMethods = isHealth ? 'GET' : 'POST';
  const allowedHeaders = isHealth
    ? 'Content-Type, Authorization, X-Health-Secret'
    : 'Content-Type, Authorization';

  if (rawOrigin !== undefined) {
    if (rawOrigin.length > 512) {
      sendError(res, 403, 'FORBIDDEN', 'Origin header too long');
      return false;
    }
    const normalizedOrigin = rawOrigin.replace(/\/+$/, '');
    const allowed = getAllowedOrigins(req);
    res.setHeader('Vary', 'Origin');

    if (rawOrigin === 'null' || (allowed.size > 0 && !allowed.has(normalizedOrigin))) {
      sendError(res, 403, 'FORBIDDEN', 'Origin not allowed by CORS policy');
      return false;
    }

    if (allowed.has(normalizedOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
      res.setHeader('Access-Control-Allow-Methods', allowedMethods);
      res.setHeader('Access-Control-Allow-Headers', allowedHeaders);
      res.setHeader('Access-Control-Max-Age', '600');
    }
  }

  if (req.method === 'OPTIONS') {
    if (rawOrigin === undefined) {
      sendError(res, 405, 'VALIDATION', 'Method not allowed');
      return false;
    }
    res.statusCode = 204;
    res.end();
    return false;
  }

  return true;
}

/**
 * Enforces POST-only state changes, validates Origin/Referer against ALLOWED_ORIGIN,
 * and rejects non-JSON Content-Type headers (simple CSRF form/text payloads).
 */
export function requirePost(req: IncomingMessage, res: ServerResponse): boolean {
  if (req.method !== 'POST') {
    sendError(res, 405, 'VALIDATION', 'Method not allowed; use POST');
    return false;
  }

  const originHeader = req.headers?.origin;
  const rawOrigin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
  const refererHeader = req.headers?.referer;
  const rawReferer = Array.isArray(refererHeader) ? refererHeader[0] : refererHeader;

  if (rawOrigin !== undefined) {
    const allowed = getAllowedOrigins(req);
    if (rawOrigin === 'null' || (allowed.size > 0 && !allowed.has(rawOrigin.replace(/\/+$/, '')))) {
      sendError(res, 403, 'FORBIDDEN', 'Cross-origin request blocked');
      return false;
    }
  } else if (rawReferer !== undefined) {
    try {
      const refOrigin = new URL(rawReferer).origin;
      const allowed = getAllowedOrigins(req);
      if (allowed.size > 0 && !allowed.has(refOrigin)) {
        sendError(res, 403, 'FORBIDDEN', 'Cross-origin referer blocked');
        return false;
      }
    } catch {
      sendError(res, 403, 'FORBIDDEN', 'Invalid referer header');
      return false;
    }
  }

  const ctHeader = req.headers?.['content-type'];
  const rawCt = Array.isArray(ctHeader) ? ctHeader[0] : ctHeader;
  if (rawCt !== undefined && !rawCt.toLowerCase().trim().startsWith('application/json')) {
    sendError(res, 415, 'VALIDATION', 'Content-Type must be application/json');
    return false;
  }

  return true;
}

const FORBIDDEN_PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Parses JSON while stripping prototype-pollution keys (`__proto__`, `constructor`, `prototype`)
 * at every nesting depth.
 */
export function safeJsonParse(raw: string): unknown {
  return JSON.parse(raw, (key, value) => (FORBIDDEN_PROTO_KEYS.has(key) ? undefined : value));
}

export async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const contentLengthHeader = req.headers?.['content-length'];
  const rawLen = Array.isArray(contentLengthHeader)
    ? contentLengthHeader[0]
    : contentLengthHeader;
  if (rawLen !== undefined) {
    const declaredLength = Number(rawLen);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
      throw new PayloadTooLargeError();
    }
  }

  const reqWithBody = req as IncomingMessage & { body?: unknown };
  if (reqWithBody.body !== undefined) {
    if (typeof reqWithBody.body === 'string') {
      if (Buffer.byteLength(reqWithBody.body, 'utf8') > MAX_BODY_BYTES) {
        throw new PayloadTooLargeError();
      }
      return reqWithBody.body.length > 0 ? safeJsonParse(reqWithBody.body) : {};
    }
    return reqWithBody.body;
  }

  const chunks: Buffer[] = [];
  let total = 0;

  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : (chunk as Buffer);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new PayloadTooLargeError();
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {};
  }
  return safeJsonParse(raw);
}

export async function parseBody<T>(
  req: IncomingMessage,
  res: ServerResponse,
  schema: ZodType<T>,
): Promise<T | null> {
  let raw: unknown;
  try {
    raw = await readJsonBody(req);
  } catch (err) {
    if (err instanceof PayloadTooLargeError) {
      sendError(res, 413, 'VALIDATION', err.message);
      return null;
    }
    const msg = err instanceof Error ? err.message : 'Invalid JSON body';
    sendError(res, 400, 'VALIDATION', msg);
    return null;
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const message = firstIssue?.message ?? 'Invalid request data';
    sendError(res, 400, 'VALIDATION', message);
    return null;
  }

  return parsed.data;
}
