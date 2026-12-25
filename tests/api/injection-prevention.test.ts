import type { IncomingMessage, ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockVerifyIdToken = vi.fn();
const mockCollection = vi.fn();

vi.mock('../../api/_lib/admin', () => ({
  getAdminAuth: () => ({
    verifyIdToken: mockVerifyIdToken,
  }),
  getAdminDb: () => ({
    collection: mockCollection,
  }),
}));

vi.mock('../../api/_lib/audit', () => ({
  writeAuditLog: vi.fn(),
}));

import { isSafeFirestoreId } from '../../shared/ids.js';
import { publishExamSchema } from '../../shared/schemas/exams.js';
import { restoreBackupSchema } from '../../shared/schemas/promotion.js';
import backupExportHandler from '../../api/_handlers/backup/export.js';
import backupRestoreHandler from '../../api/_handlers/backup/restore.js';

function createMockReq(method: string, url: string, body?: unknown) {
  return {
    method,
    url,
    headers: { authorization: 'Bearer admin-token' },
    ...(body !== undefined ? { body } : {}),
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

describe('Database & Query Injection Prevention', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockVerifyIdToken.mockResolvedValue({
      uid: 'u-admin',
      role: 'admin',
      entityId: null,
      mustChange: false,
      auth_time: Math.floor(Date.now() / 1000),
      iat: Math.floor(Date.now() / 1000),
    });
  });

  describe('isSafeFirestoreId', () => {
    it('accepts normal Firestore document IDs', () => {
      expect(isSafeFirestoreId('stu-101')).toBe(true);
      expect(isSafeFirestoreId('2026-27_p-14_2026-12')).toBe(true);
    });

    it('rejects subcollection path traversal, relative dots, prototype keys, and control chars', () => {
      expect(isSafeFirestoreId('students/p-14/docs')).toBe(false);
      expect(isSafeFirestoreId('a\\b')).toBe(false);
      expect(isSafeFirestoreId('.')).toBe(false);
      expect(isSafeFirestoreId('..')).toBe(false);
      expect(isSafeFirestoreId('foo..bar')).toBe(false);
      expect(isSafeFirestoreId('__proto__')).toBe(false);
      expect(isSafeFirestoreId('constructor')).toBe(false);
      expect(isSafeFirestoreId('prototype')).toBe(false);
      expect(isSafeFirestoreId('abc\x00def')).toBe(false);
    });
  });

  describe('Backup export query parameter validation', () => {
    it('rejects disallowed collection names (400 VALIDATION)', async () => {
      const mock = createMockRes();
      await backupExportHandler(
        createMockReq('POST', '/api/backup/export?collection=users'),
        mock.res,
      );

      expect(mock.getStatus()).toBe(400);
      expect(mock.getJson().code).toBe('VALIDATION');
      expect(mockCollection).not.toHaveBeenCalled();
    });

    it('rejects path-traversal cursor parameter (400 VALIDATION)', async () => {
      mockCollection.mockReturnValue({
        orderBy: () => ({
          limit: () => ({}),
        }),
      });

      const mock = createMockRes();
      await backupExportHandler(
        createMockReq('POST', '/api/backup/export?collection=students&cursor=foo/bar/baz'),
        mock.res,
      );

      expect(mock.getStatus()).toBe(400);
      expect(mock.getJson().code).toBe('VALIDATION');
    });
  });

  describe('Backup restore & schema injection prevention', () => {
    it('rejects subcollection path IDs in restoreBackupSchema', async () => {
      const mock = createMockRes();
      await backupRestoreHandler(
        createMockReq('POST', '/api/backup/restore', {
          collection: 'students',
          dryRun: true,
          docs: [{ id: 'stu-1/sub/doc', data: { fullName: 'Test' } }],
        }),
        mock.res,
      );

      expect(mock.getStatus()).toBe(400);
      expect(mock.getJson().code).toBe('VALIDATION');
    });

    it('blocks or strips reserved prototype keys in restoreBackupSchema data', () => {
      const constructorParsed = restoreBackupSchema.safeParse({
        collection: 'students',
        dryRun: true,
        docs: [{ id: 'stu-1', data: { constructor: { prototype: { admin: true } } } }],
      });
      expect(constructorParsed.success).toBe(false);

      const protoParsed = restoreBackupSchema.safeParse({
        collection: 'students',
        dryRun: true,
        docs: [{ id: 'stu-1', data: JSON.parse('{"__proto__": {"admin": true}}') }],
      });
      if (protoParsed.success) {
        expect(Object.hasOwn(protoParsed.data.docs[0].data, '__proto__')).toBe(false);
        expect((protoParsed.data.docs[0].data as { admin?: boolean }).admin).toBeUndefined();
      }
    });

    it('rejects path-traversal examId in publishExamSchema', () => {
      expect(publishExamSchema.safeParse({ examId: 'exam-1/../../users' }).success).toBe(false);
      expect(publishExamSchema.safeParse({ examId: 'exam-2026-midterm' }).success).toBe(true);
    });
  });
});
