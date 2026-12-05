import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ZodType } from 'zod';
import type { ApiErrorCode } from '../../shared/types.js';

const MAX_BODY_BYTES = 64 * 1024;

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

export function requirePost(req: IncomingMessage, res: ServerResponse): boolean {
  if (req.method !== 'POST') {
    sendError(res, 405, 'VALIDATION', 'Method not allowed; use POST');
    return false;
  }
  return true;
}

export async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const reqWithBody = req as IncomingMessage & { body?: unknown };
  if (reqWithBody.body !== undefined) {
    if (typeof reqWithBody.body === 'string') {
      return reqWithBody.body.length > 0 ? JSON.parse(reqWithBody.body) : {};
    }
    return reqWithBody.body;
  }

  const chunks: Buffer[] = [];
  let total = 0;

  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : (chunk as Buffer);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error('Request body too large');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {};
  }
  return JSON.parse(raw);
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
