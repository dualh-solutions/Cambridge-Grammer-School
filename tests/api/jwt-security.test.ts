import type { IncomingMessage, ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockVerifyIdToken = vi.fn();

vi.mock('../../api/_lib/admin', () => ({
  getAdminAuth: () => ({
    verifyIdToken: mockVerifyIdToken,
  }),
}));

import { ALL_ROLES, verifyCaller } from '../../api/_lib/auth.js';

function makeFakeJwt(header: Record<string, unknown>, payload: Record<string, unknown> = { sub: 'u-1' }): string {
  const h = Buffer.from(JSON.stringify(header)).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${h}.${p}.fakesignature`;
}

function createMockReq(token: string) {
  return {
    method: 'POST',
    url: '/api/test',
    headers: { authorization: `Bearer ${token}` },
  } as unknown as IncomingMessage;
}

function createMockRes() {
  let body = '';
  const res = {
    statusCode: 200,
    setHeader() {},
    end(chunk?: string) {
      if (chunk) body += chunk;
    },
  };
  return {
    res: res as unknown as ServerResponse,
    getStatus: () => res.statusCode,
    getJson: () => JSON.parse(body),
  };
}

describe('JWT Algorithm, Signature & Claim Security', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects alg=none JWT before calling Firebase verifyIdToken', async () => {
    const token = makeFakeJwt({ alg: 'none', kid: 'k1', typ: 'JWT' });
    const mock = createMockRes();

    const caller = await verifyCaller(createMockReq(token), mock.res, { allowedRoles: ALL_ROLES });

    expect(caller).toBeNull();
    expect(mock.getStatus()).toBe(401);
    expect(mockVerifyIdToken).not.toHaveBeenCalled();
  });

  it('rejects HS256 algorithm-confusion JWT before calling Firebase verifyIdToken', async () => {
    const token = makeFakeJwt({ alg: 'HS256', kid: 'k1', typ: 'JWT' });
    const mock = createMockRes();

    const caller = await verifyCaller(createMockReq(token), mock.res, { allowedRoles: ALL_ROLES });

    expect(caller).toBeNull();
    expect(mock.getStatus()).toBe(401);
    expect(mockVerifyIdToken).not.toHaveBeenCalled();
  });

  it('rejects JWT missing kid in header', async () => {
    const token = makeFakeJwt({ alg: 'RS256', typ: 'JWT' });
    const mock = createMockRes();

    const caller = await verifyCaller(createMockReq(token), mock.res, { allowedRoles: ALL_ROLES });

    expect(caller).toBeNull();
    expect(mock.getStatus()).toBe(401);
    expect(mockVerifyIdToken).not.toHaveBeenCalled();
  });

  it('rejects malformed segment count and oversized JWTs', async () => {
    const twoPart = `${Buffer.from('{"alg":"RS256","kid":"k1"}').toString('base64url')}.payload`;
    const m1 = createMockRes();
    expect(await verifyCaller(createMockReq(twoPart), m1.res, { allowedRoles: ALL_ROLES })).toBeNull();
    expect(m1.getStatus()).toBe(401);

    const oversized = makeFakeJwt({ alg: 'RS256', kid: 'k1' }) + 'a'.repeat(9000);
    const m2 = createMockRes();
    expect(await verifyCaller(createMockReq(oversized), m2.res, { allowedRoles: ALL_ROLES })).toBeNull();
    expect(m2.getStatus()).toBe(401);
    expect(mockVerifyIdToken).not.toHaveBeenCalled();
  });

  it('passes valid RS256+kid JWT to verifyIdToken with checkRevoked=true', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = makeFakeJwt({ alg: 'RS256', kid: 'google-key-1', typ: 'JWT' });
    mockVerifyIdToken.mockResolvedValue({
      uid: 'u-1',
      sub: 'u-1',
      role: 'admin',
      entityId: null,
      mustChange: false,
      auth_time: now,
      iat: now,
      exp: now + 3600,
    });

    const mock = createMockRes();
    const caller = await verifyCaller(createMockReq(token), mock.res, { allowedRoles: ALL_ROLES });

    expect(caller?.uid).toBe('u-1');
    expect(mockVerifyIdToken).toHaveBeenCalledWith(token, true);
  });

  it('rejects expired exp claim even if verifier returns decoded payload', async () => {
    const past = Math.floor(Date.now() / 1000) - 10;
    const token = makeFakeJwt({ alg: 'RS256', kid: 'google-key-1' });
    mockVerifyIdToken.mockResolvedValue({
      uid: 'u-1',
      sub: 'u-1',
      role: 'admin',
      mustChange: false,
      auth_time: past - 100,
      iat: past - 100,
      exp: past,
    });

    const mock = createMockRes();
    const caller = await verifyCaller(createMockReq(token), mock.res, { allowedRoles: ALL_ROLES });

    expect(caller).toBeNull();
    expect(mock.getStatus()).toBe(401);
  });

  it('rejects token when sub does not match uid', async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = makeFakeJwt({ alg: 'RS256', kid: 'google-key-1' });
    mockVerifyIdToken.mockResolvedValue({
      uid: 'u-1',
      sub: 'u-other',
      role: 'admin',
      mustChange: false,
      auth_time: now,
      iat: now,
      exp: now + 3600,
    });

    const mock = createMockRes();
    const caller = await verifyCaller(createMockReq(token), mock.res, { allowedRoles: ALL_ROLES });

    expect(caller).toBeNull();
    expect(mock.getStatus()).toBe(401);
  });
});
