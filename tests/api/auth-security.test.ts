import type { IncomingMessage, ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockVerifyIdToken = vi.fn();
const mockSetCustomUserClaims = vi.fn();
const mockGetUser = vi.fn();
const mockUpdateUser = vi.fn();
const mockRevokeRefreshTokens = vi.fn();
const mockUserDocGet = vi.fn();
const mockUserDocSet = vi.fn();

vi.mock('../../api/_lib/admin', () => ({
  getAdminAuth: () => ({
    verifyIdToken: mockVerifyIdToken,
    setCustomUserClaims: mockSetCustomUserClaims,
    getUser: mockGetUser,
    updateUser: mockUpdateUser,
    revokeRefreshTokens: mockRevokeRefreshTokens,
  }),
  getAdminDb: () => ({
    collection: () => ({
      doc: () => ({
        get: mockUserDocGet,
        set: mockUserDocSet,
      }),
    }),
  }),
}));

vi.mock('../../api/_lib/audit', () => ({
  writeAuditLog: vi.fn(),
}));

import clearMustChangeHandler from '../../api/_handlers/users/clear-must-change.js';
import resetPasswordHandler from '../../api/_handlers/users/reset-password.js';
import setActiveHandler from '../../api/_handlers/users/set-active.js';
import { checkRateLimit, resetRateLimits } from '../../api/_lib/rateLimit.js';

function createMockReq(method: string, body?: unknown) {
  return {
    method,
    url: '/api/test',
    headers: { authorization: 'Bearer valid-token' },
    ...(body !== undefined ? { body } : {}),
  } as unknown as IncomingMessage;
}

function createMockRes() {
  let body = '';
  const headers = new Map<string, string>();
  const res = {
    statusCode: 200,
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
    },
    end(chunk?: string) {
      if (chunk) body += chunk;
    },
  };
  return {
    res: res as unknown as ServerResponse,
    getStatus: () => res.statusCode,
    getJson: () => JSON.parse(body),
    getHeader: (name: string) => headers.get(name.toLowerCase()),
  };
}

describe('Authentication, Recovery & Replay Protection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimits();
    mockSetCustomUserClaims.mockResolvedValue(undefined);
    mockUserDocSet.mockResolvedValue(undefined);
    mockUpdateUser.mockResolvedValue(undefined);
    mockRevokeRefreshTokens.mockResolvedValue(undefined);
  });

  describe('POST /api/users/clear-must-change', () => {
    it('rejects stale auth_time (> 300s old) with 403', async () => {
      const staleAuthTime = Math.floor(Date.now() / 1000) - 301;
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-1',
        role: 'student',
        entityId: 'stu-1',
        mustChange: true,
        auth_time: staleAuthTime,
        iat: staleAuthTime,
      });

      const mock = createMockRes();
      await clearMustChangeHandler(createMockReq('POST'), mock.res);

      expect(mock.getStatus()).toBe(403);
      expect(mock.getJson().code).toBe('FORBIDDEN');
      expect(mockSetCustomUserClaims).not.toHaveBeenCalled();
    });

    it('rejects future auth_time (> 60s skew) with 403', async () => {
      const futureAuthTime = Math.floor(Date.now() / 1000) + 120;
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-1',
        role: 'student',
        entityId: 'stu-1',
        mustChange: true,
        auth_time: futureAuthTime,
        iat: futureAuthTime,
      });

      const mock = createMockRes();
      await clearMustChangeHandler(createMockReq('POST'), mock.res);

      expect(mock.getStatus()).toBe(403);
      expect(mock.getJson().code).toBe('FORBIDDEN');
    });

    it('clears mustChange on first use and records lastClearedAuthTime', async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-1',
        role: 'teacher',
        entityId: 'tch-1',
        mustChange: true,
        auth_time: nowSec,
        iat: nowSec,
      });
      mockUserDocGet.mockResolvedValue({
        exists: true,
        data: () => ({ mustChange: true }),
      });

      const mock = createMockRes();
      await clearMustChangeHandler(createMockReq('POST'), mock.res);

      expect(mock.getStatus()).toBe(200);
      expect(mock.getJson()).toEqual({ ok: true });
      expect(mockSetCustomUserClaims).toHaveBeenCalledWith('u-1', {
        role: 'teacher',
        entityId: 'tch-1',
        mustChange: false,
      });
      expect(mockUserDocSet).toHaveBeenCalledWith(
        { mustChange: false, lastClearedAuthTime: nowSec },
        { merge: true },
      );
    });

    it('blocks single-use token replay with 409 CONFLICT', async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-1',
        role: 'student',
        entityId: 'stu-1',
        mustChange: true,
        auth_time: nowSec,
        iat: nowSec,
      });
      mockUserDocGet.mockResolvedValue({
        exists: true,
        data: () => ({ mustChange: false, lastClearedAuthTime: nowSec }),
      });

      const mock = createMockRes();
      await clearMustChangeHandler(createMockReq('POST'), mock.res);

      expect(mock.getStatus()).toBe(409);
      expect(mock.getJson().code).toBe('CONFLICT');
      expect(mockSetCustomUserClaims).not.toHaveBeenCalled();
    });

    it('returns alreadyCleared no-op when mustChange is already false (voluntary change)', async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-1',
        role: 'student',
        entityId: 'stu-1',
        mustChange: false,
        auth_time: nowSec,
        iat: nowSec,
      });

      const mock = createMockRes();
      await clearMustChangeHandler(createMockReq('POST'), mock.res);

      expect(mock.getStatus()).toBe(200);
      expect(mock.getJson()).toEqual({ ok: true, alreadyCleared: true });
      expect(mockSetCustomUserClaims).not.toHaveBeenCalled();
    });

    it('enforces rate limit (429 RATE_LIMITED) after 5 attempts', async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-rate',
        role: 'student',
        entityId: 'stu-1',
        mustChange: false,
        auth_time: nowSec,
        iat: nowSec,
      });

      for (let i = 0; i < 5; i++) {
        const okMock = createMockRes();
        await clearMustChangeHandler(createMockReq('POST'), okMock.res);
        expect(okMock.getStatus()).toBe(200);
      }

      const blocked = createMockRes();
      await clearMustChangeHandler(createMockReq('POST'), blocked.res);
      expect(blocked.getStatus()).toBe(429);
      expect(blocked.getJson().code).toBe('RATE_LIMITED');
      expect(blocked.getHeader('retry-after')).toBeDefined();
    });
  });

  describe('POST /api/users/reset-password', () => {
    it('rejects target accounts with missing/invalid role claim instead of defaulting to student', async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-admin',
        role: 'admin',
        entityId: null,
        mustChange: false,
        auth_time: nowSec,
        iat: nowSec,
      });
      mockGetUser.mockResolvedValue({
        uid: 'u-target',
        email: 'orphan@cambridge-school.com',
        customClaims: {},
      });

      const mock = createMockRes();
      await resetPasswordHandler(createMockReq('POST', { uid: 'u-target' }), mock.res);

      expect(mock.getStatus()).toBe(403);
      expect(mock.getJson().code).toBe('FORBIDDEN');
      expect(mockUpdateUser).not.toHaveBeenCalled();
    });

    it('revokes refresh tokens and forces mustChange=true on valid password reset', async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-admin',
        role: 'admin',
        entityId: null,
        mustChange: false,
        auth_time: nowSec,
        iat: nowSec,
      });
      mockGetUser.mockResolvedValue({
        uid: 'u-stu',
        email: 'p14@cambridge-school.com',
        customClaims: { role: 'student', entityId: 'p14' },
      });

      const mock = createMockRes();
      await resetPasswordHandler(createMockReq('POST', { uid: 'u-stu' }), mock.res);

      expect(mock.getStatus()).toBe(200);
      expect(mock.getJson().ok).toBe(true);
      expect(mockUpdateUser).toHaveBeenCalledTimes(1);
      expect(mockSetCustomUserClaims).toHaveBeenCalledWith('u-stu', {
        role: 'student',
        entityId: 'p14',
        mustChange: true,
      });
      expect(mockRevokeRefreshTokens).toHaveBeenCalledWith('u-stu');
    });

    it('enforces rate limit (429 RATE_LIMITED) after 10 attempts', async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-admin-rl',
        role: 'admin',
        entityId: null,
        mustChange: false,
        auth_time: nowSec,
        iat: nowSec,
      });
      mockGetUser.mockResolvedValue({
        uid: 'u-stu',
        email: 'p14@cambridge-school.com',
        customClaims: { role: 'student', entityId: 'p14' },
      });

      for (let i = 0; i < 10; i++) {
        const okMock = createMockRes();
        await resetPasswordHandler(createMockReq('POST', { uid: 'u-stu' }), okMock.res);
        expect(okMock.getStatus()).toBe(200);
      }

      const blocked = createMockRes();
      await resetPasswordHandler(createMockReq('POST', { uid: 'u-stu' }), blocked.res);
      expect(blocked.getStatus()).toBe(429);
      expect(blocked.getJson().code).toBe('RATE_LIMITED');
    });
  });

  describe('POST /api/users/set-active', () => {
    it('prevents an admin from deactivating their own account', async () => {
      const nowSec = Math.floor(Date.now() / 1000);
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-admin',
        role: 'admin',
        entityId: null,
        mustChange: false,
        auth_time: nowSec,
        iat: nowSec,
      });

      const mock = createMockRes();
      await setActiveHandler(createMockReq('POST', { uid: 'u-admin', active: false }), mock.res);

      expect(mock.getStatus()).toBe(400);
      expect(mock.getJson().code).toBe('VALIDATION');
    });
  });

  describe('checkRateLimit sliding window', () => {
    it('allows requests again after the window expires', () => {
      const t0 = 1_000_000;
      const m1 = createMockRes();
      const m2 = createMockRes();
      const m3 = createMockRes();

      expect(checkRateLimit(m1.res, 'k1', 1, 60_000, t0)).toBe(true);
      expect(checkRateLimit(m2.res, 'k1', 1, 60_000, t0 + 1_000)).toBe(false);
      expect(m2.getStatus()).toBe(429);
      expect(checkRateLimit(m3.res, 'k1', 1, 60_000, t0 + 61_000)).toBe(true);
    });
  });
});
