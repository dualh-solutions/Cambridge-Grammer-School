import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getAdminDb } from '../_lib/admin.js';
import { getR2Bucket, getR2Client } from '../_lib/r2.js';

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function isAuthorizedDeepCheck(req: IncomingMessage): boolean {
  const expected = process.env.HEALTHCHECK_SECRET?.trim();
  const providedHeader = req.headers['x-health-secret'];
  const provided = Array.isArray(providedHeader) ? providedHeader[0] : providedHeader;

  if (!expected || !provided) {
    return false;
  }

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, providedBuf);
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, code: 'VALIDATION', message: 'Method not allowed' });
    return;
  }

  const url = new URL(req.url ?? '/', 'http://localhost');
  const checkMode = url.searchParams.get('check');

  if (checkMode !== 'services') {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (!isAuthorizedDeepCheck(req)) {
    sendJson(res, 401, {
      ok: false,
      code: 'UNAUTHENTICATED',
      message: 'Unauthorized health check',
    });
    return;
  }

  try {
    const db = getAdminDb();
    const snap = await db.collection('_health').doc('ping').get();

    const r2 = getR2Client();
    const bucket = getR2Bucket();
    const key = '_health/ping.txt';
    const expectedBody = 'ok';

    await r2.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: expectedBody,
        ContentType: 'text/plain',
      }),
    );

    const obj = await r2.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );

    const bodyText = obj.Body ? await obj.Body.transformToString() : '';

    sendJson(res, 200, {
      ok: true,
      firestore: {
        reachable: true,
        docExists: snap.exists,
      },
      r2: {
        reachable: true,
        roundTripOk: bodyText === expectedBody,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[api/health] connectivity check failed:', message);
    sendJson(res, 500, {
      ok: false,
      code: 'SERVER',
      message: 'Connectivity check failed',
    });
  }
}
