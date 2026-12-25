import type { IncomingMessage, ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockVerifyIdToken = vi.fn();
const mockGetUser = vi.fn();
const mockTeacherDocGet = vi.fn();

vi.mock('../../api/_lib/admin', () => ({
  getAdminAuth: () => ({
    verifyIdToken: mockVerifyIdToken,
    getUser: mockGetUser,
  }),
  getAdminDb: () => ({
    collection: (name: string) => ({
      doc: () => ({
        get: name === 'teachers' ? mockTeacherDocGet : vi.fn(),
      }),
    }),
  }),
}));

vi.mock('../../api/_lib/r2', () => ({
  getR2Client: () => ({ send: vi.fn() }),
  getR2Bucket: () => 'test-bucket',
}));

vi.mock('../../api/_lib/audit', () => ({
  writeAuditLog: vi.fn(),
}));

import { verifyCaller } from '../../api/_lib/auth.js';
import { resetRateLimits } from '../../api/_lib/rateLimit.js';
import routerHandler, { ROUTES } from '../../api/index.js';

function createMockReq(
  method: string,
  url: string,
  headers: Record<string, string> = {},
  body?: unknown,
) {
  return {
    method,
    url,
    headers,
    ...(body !== undefined ? { body } : {}),
  } as unknown as IncomingMessage;
}

function createMockRes() {
  let body = '';
  const res = {
    statusCode: 200,
    writableEnded: false,
    setHeader() {},
    end(chunk?: string) {
      if (chunk) body += chunk;
      res.writableEnded = true;
    },
  };
  return {
    res: res as unknown as ServerResponse,
    getStatus: () => res.statusCode,
    getJson: () => JSON.parse(body),
  };
}

const PROTECTED_ROUTES = Object.keys(ROUTES).filter((r) => r !== 'health');

const ADMIN_ONLY_ROUTES = PROTECTED_ROUTES.filter(
  (r) => r !== 'attendance/submit' && r !== 'files/download-url' && r !== 'users/clear-must-change',
);

describe('Access Control Regression Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimits();
  });

  describe('Router deny-by-default (api/index.ts)', () => {
    it('returns 404 for unknown routes', async () => {
      const req = createMockReq('POST', '/api/unknown/endpoint');
      const mock = createMockRes();

      await routerHandler(req, mock.res);

      expect(mock.getStatus()).toBe(404);
      expect(mock.getJson().code).toBe('NOT_FOUND');
    });

    it.each(['toString', 'constructor', '__proto__', 'valueOf'])(
      'returns 404 for prototype property route "%s"',
      async (route) => {
        const req = createMockReq('POST', `/api/${route}`);
        const mock = createMockRes();

        await routerHandler(req, mock.res);

        expect(mock.getStatus()).toBe(404);
        expect(mock.getJson().code).toBe('NOT_FOUND');
      },
    );
  });

  describe('verifyCaller deny-by-default', () => {
    it('rejects requests when allowedRoles is omitted even for superadmin', async () => {
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-1',
        role: 'superadmin',
        entityId: null,
        mustChange: false,
        auth_time: Math.floor(Date.now() / 1000),
      });

      const req = createMockReq('POST', '/api/test', { authorization: 'Bearer valid-token' });
      const mock = createMockRes();

      const caller = await verifyCaller(req, mock.res);

      expect(caller).toBeNull();
      expect(mock.getStatus()).toBe(403);
      expect(mock.getJson().code).toBe('FORBIDDEN');
    });
  });

  describe('Unauthenticated requests across all protected endpoints', () => {
    it.each(PROTECTED_ROUTES)('POST /api/%s rejects missing Bearer token with 401', async (route) => {
      const req = createMockReq('POST', `/api/${route}`, {}, {});
      const mock = createMockRes();

      await routerHandler(req, mock.res);

      expect(mock.getStatus()).toBe(401);
      expect(mock.getJson().code).toBe('UNAUTHENTICATED');
    });

    it.each(PROTECTED_ROUTES)('POST /api/%s rejects invalid Bearer token with 401', async (route) => {
      mockVerifyIdToken.mockRejectedValue({ code: 'auth/id-token-expired' });
      const req = createMockReq(
        'POST',
        `/api/${route}`,
        { authorization: 'Bearer bad-token' },
        {},
      );
      const mock = createMockRes();

      await routerHandler(req, mock.res);

      expect(mock.getStatus()).toBe(401);
      expect(mock.getJson().code).toBe('UNAUTHENTICATED');
    });

    it.each(PROTECTED_ROUTES)('POST /api/%s rejects disabled user with 403', async (route) => {
      mockVerifyIdToken.mockRejectedValue({ code: 'auth/user-disabled' });
      const req = createMockReq(
        'POST',
        `/api/${route}`,
        { authorization: 'Bearer disabled-token' },
        {},
      );
      const mock = createMockRes();

      await routerHandler(req, mock.res);

      expect(mock.getStatus()).toBe(403);
      expect(mock.getJson().code).toBe('FORBIDDEN');
    });

    it.each(PROTECTED_ROUTES)('POST /api/%s rejects unknown role claim with 403', async (route) => {
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-unknown',
        role: 'guest',
        mustChange: false,
        auth_time: Math.floor(Date.now() / 1000),
      });
      const req = createMockReq(
        'POST',
        `/api/${route}`,
        { authorization: 'Bearer guest-token' },
        {},
      );
      const mock = createMockRes();

      await routerHandler(req, mock.res);

      expect(mock.getStatus()).toBe(403);
      expect(mock.getJson().code).toBe('FORBIDDEN');
    });
  });

  describe('mustChange enforcement', () => {
    const NON_CLEAR_ROUTES = PROTECTED_ROUTES.filter((r) => r !== 'users/clear-must-change');

    it.each(NON_CLEAR_ROUTES)(
      'POST /api/%s blocks callers with mustChange=true (403)',
      async (route) => {
        mockVerifyIdToken.mockResolvedValue({
          uid: 'u-admin',
          role: 'superadmin',
          entityId: null,
          mustChange: true,
          auth_time: Math.floor(Date.now() / 1000),
        });
        const req = createMockReq(
          'POST',
          `/api/${route}`,
          { authorization: 'Bearer must-change-token' },
          {},
        );
        const mock = createMockRes();

        await routerHandler(req, mock.res);

        expect(mock.getStatus()).toBe(403);
        expect(mock.getJson().code).toBe('FORBIDDEN');
      },
    );
  });

  describe('Role-based authorization (RBAC)', () => {
    it.each(ADMIN_ONLY_ROUTES)(
      'POST /api/%s rejects student role with 403',
      async (route) => {
        mockVerifyIdToken.mockResolvedValue({
          uid: 'u-stu',
          role: 'student',
          entityId: 'stu-1',
          mustChange: false,
          auth_time: Math.floor(Date.now() / 1000),
        });
        const req = createMockReq(
          'POST',
          `/api/${route}`,
          { authorization: 'Bearer student-token' },
          {},
        );
        const mock = createMockRes();

        await routerHandler(req, mock.res);

        expect(mock.getStatus()).toBe(403);
        expect(mock.getJson().code).toBe('FORBIDDEN');
      },
    );

    it.each(ADMIN_ONLY_ROUTES)(
      'POST /api/%s rejects teacher role with 403',
      async (route) => {
        mockVerifyIdToken.mockResolvedValue({
          uid: 'u-tch',
          role: 'teacher',
          entityId: 'tch-1',
          mustChange: false,
          auth_time: Math.floor(Date.now() / 1000),
        });
        const req = createMockReq(
          'POST',
          `/api/${route}`,
          { authorization: 'Bearer teacher-token' },
          {},
        );
        const mock = createMockRes();

        await routerHandler(req, mock.res);

        expect(mock.getStatus()).toBe(403);
        expect(mock.getJson().code).toBe('FORBIDDEN');
      },
    );

    it('POST /api/attendance/submit rejects admin and student roles with 403', async () => {
      for (const role of ['admin', 'student'] as const) {
        mockVerifyIdToken.mockResolvedValue({
          uid: `u-${role}`,
          role,
          entityId: role === 'student' ? 'stu-1' : null,
          mustChange: false,
          auth_time: Math.floor(Date.now() / 1000),
        });
        const req = createMockReq(
          'POST',
          '/api/attendance/submit',
          { authorization: 'Bearer role-token' },
          {},
        );
        const mock = createMockRes();

        await routerHandler(req, mock.res);

        expect(mock.getStatus()).toBe(403);
        expect(mock.getJson().code).toBe('FORBIDDEN');
      }
    });

    it('admin cannot reset password or deactivate a superadmin account', async () => {
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-admin',
        role: 'admin',
        entityId: null,
        mustChange: false,
        auth_time: Math.floor(Date.now() / 1000),
      });
      mockGetUser.mockResolvedValue({
        uid: 'u-super',
        email: 'super@cambridge-school.com',
        customClaims: { role: 'superadmin', entityId: null },
      });

      const resetReq = createMockReq(
        'POST',
        '/api/users/reset-password',
        { authorization: 'Bearer admin-token' },
        { uid: 'u-super' },
      );
      const resetMock = createMockRes();
      await routerHandler(resetReq, resetMock.res);
      expect(resetMock.getStatus()).toBe(403);
      expect(resetMock.getJson().code).toBe('FORBIDDEN');

      const activeReq = createMockReq(
        'POST',
        '/api/users/set-active',
        { authorization: 'Bearer admin-token' },
        { uid: 'u-super', active: false },
      );
      const activeMock = createMockRes();
      await routerHandler(activeReq, activeMock.res);
      expect(activeMock.getStatus()).toBe(403);
      expect(activeMock.getJson().code).toBe('FORBIDDEN');
    });
  });

  describe('Resource ownership & IDOR protections', () => {
    it('student cannot request download URL for another student file', async () => {
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-stu-1',
        role: 'student',
        entityId: 'stu-1',
        mustChange: false,
        auth_time: Math.floor(Date.now() / 1000),
      });
      const req = createMockReq(
        'POST',
        '/api/files/download-url',
        { authorization: 'Bearer student-token' },
        { r2Key: 'students/stu-2/docs/birth-cert.pdf' },
      );
      const mock = createMockRes();

      await routerHandler(req, mock.res);

      expect(mock.getStatus()).toBe(403);
      expect(mock.getJson().code).toBe('FORBIDDEN');
    });

    it('student without entityId cannot access students/null/ files', async () => {
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-stu-no-id',
        role: 'student',
        entityId: null,
        mustChange: false,
        auth_time: Math.floor(Date.now() / 1000),
      });
      const req = createMockReq(
        'POST',
        '/api/files/download-url',
        { authorization: 'Bearer student-token' },
        { r2Key: 'students/null/photo.jpg' },
      );
      const mock = createMockRes();

      await routerHandler(req, mock.res);

      expect(mock.getStatus()).toBe(403);
      expect(mock.getJson().code).toBe('FORBIDDEN');
    });

    it('teacher cannot download student documents or student photos', async () => {
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-tch-1',
        role: 'teacher',
        entityId: 'tch-1',
        mustChange: false,
        auth_time: Math.floor(Date.now() / 1000),
      });

      for (const r2Key of ['students/stu-1/docs/secret.pdf', 'students/stu-1/photo.jpg']) {
        const req = createMockReq(
          'POST',
          '/api/files/download-url',
          { authorization: 'Bearer teacher-token' },
          { r2Key },
        );
        const mock = createMockRes();

        await routerHandler(req, mock.res);

        expect(mock.getStatus()).toBe(403);
        expect(mock.getJson().code).toBe('FORBIDDEN');
      }
    });

    it('rejects path-traversal r2Key even for admin', async () => {
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-admin',
        role: 'admin',
        entityId: null,
        mustChange: false,
        auth_time: Math.floor(Date.now() / 1000),
      });
      const req = createMockReq(
        'POST',
        '/api/files/download-url',
        { authorization: 'Bearer admin-token' },
        { r2Key: 'students/stu-1/../stu-2/photo.jpg' },
      );
      const mock = createMockRes();

      await routerHandler(req, mock.res);

      expect(mock.getStatus()).toBe(403);
      expect(mock.getJson().code).toBe('FORBIDDEN');
    });

    it('teacher without entityId is rejected cleanly with 403 on attendance/submit', async () => {
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-tch-no-id',
        role: 'teacher',
        entityId: null,
        mustChange: false,
        auth_time: Math.floor(Date.now() / 1000),
      });
      const req = createMockReq(
        'POST',
        '/api/attendance/submit',
        { authorization: 'Bearer teacher-token' },
        {
          sectionId: 'sec-7b',
          date: new Date().toISOString().slice(0, 10),
          records: { 'stu-1': 'P' },
        },
      );
      const mock = createMockRes();

      await routerHandler(req, mock.res);

      expect(mock.getStatus()).toBe(403);
      expect(mock.getJson().code).toBe('FORBIDDEN');
    });

    it('teacher who is not classTeacherOf section is rejected with 403 on attendance/submit', async () => {
      mockVerifyIdToken.mockResolvedValue({
        uid: 'u-tch-1',
        role: 'teacher',
        entityId: 'tch-1',
        mustChange: false,
        auth_time: Math.floor(Date.now() / 1000),
      });
      mockTeacherDocGet.mockResolvedValue({
        exists: true,
        data: () => ({ classTeacherOf: 'sec-8a' }),
      });

      const req = createMockReq(
        'POST',
        '/api/attendance/submit',
        { authorization: 'Bearer teacher-token' },
        {
          sectionId: 'sec-7b',
          date: new Date().toISOString().slice(0, 10),
          records: { 'stu-1': 'P' },
        },
      );
      const mock = createMockRes();

      await routerHandler(req, mock.res);

      expect(mock.getStatus()).toBe(403);
      expect(mock.getJson().code).toBe('FORBIDDEN');
    });
  });
});
