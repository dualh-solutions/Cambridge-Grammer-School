import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockVerifyIdToken = vi.fn();
const mockTeacherDocGet = vi.fn();

vi.mock('../../api/_lib/admin', () => ({
  getAdminAuth: () => ({
    verifyIdToken: mockVerifyIdToken,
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

import attendanceSubmitHandler from '../../api/_handlers/attendance/submit.js';
import filesDownloadHandler from '../../api/_handlers/files/download-url.js';

function createMockReq(body: unknown) {
  return {
    method: 'POST',
    url: '/api/isolation-test',
    headers: { authorization: 'Bearer valid-token' },
    body,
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

describe('Cross-User, Cross-Section & RLS Isolation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('prevents Student A from downloading Student B photo or documents', async () => {
    mockVerifyIdToken.mockResolvedValue({
      uid: 'uid-stu-a',
      role: 'student',
      entityId: 'p-01',
      mustChange: false,
      auth_time: Math.floor(Date.now() / 1000),
      iat: Math.floor(Date.now() / 1000),
    });

    for (const r2Key of ['students/p-02/photo.jpg', 'students/p-02/docs/123-id.pdf']) {
      const mock = createMockRes();
      await filesDownloadHandler(createMockReq({ r2Key }), mock.res);
      expect(mock.getStatus()).toBe(403);
      expect(mock.getJson().code).toBe('FORBIDDEN');
    }
  });

  it('prevents Teacher A from submitting attendance for Teacher B section', async () => {
    mockVerifyIdToken.mockResolvedValue({
      uid: 'uid-tch-a',
      role: 'teacher',
      entityId: 't-001',
      mustChange: false,
      auth_time: Math.floor(Date.now() / 1000),
      iat: Math.floor(Date.now() / 1000),
    });
    mockTeacherDocGet.mockResolvedValue({
      exists: true,
      data: () => ({ classTeacherOf: 'sec-7a' }),
    });

    const mock = createMockRes();
    await attendanceSubmitHandler(
      createMockReq({
        sectionId: 'sec-8b',
        date: new Date().toISOString().slice(0, 10),
        records: { 'p-02': 'P' },
      }),
      mock.res,
    );

    expect(mock.getStatus()).toBe(403);
    expect(mock.getJson().code).toBe('FORBIDDEN');
  });

  it('verifies firestore.rules enforces strict ownership, server-only writes, and catch-all deny', () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

    // Teachers & students least-privilege scoping
    expect(rules).toContain('allow read: if isAdmin() || (isTeacher() && myId() == id);');
    expect(rules).toContain('resource.data.currentSectionId in mySections()');

    // Server-only collections
    expect(rules).toMatch(/match \/rateLimits\/\{id\}[\s\S]*?allow read, write: if false;/);
    expect(rules).toMatch(/match \/auditLogs\/\{id\}[\s\S]*?allow write: if false;/);
    expect(rules).toMatch(/match \/users\/\{uid\}[\s\S]*?allow write: if false;/);

    // Default deny catch-all
    expect(rules).toMatch(/match \/\{document=\*\*\}[\s\S]*?allow read, write: if false;/);
  });
});
