import type { IncomingMessage, ServerResponse } from 'node:http';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockVerifyIdToken = vi.fn();
const mockR2Send = vi.fn();
const mockStudentGet = vi.fn();
const mockStudentUpdate = vi.fn();
const mockDocSet = vi.fn();

vi.mock('../../api/_lib/admin', () => ({
  getAdminAuth: () => ({
    verifyIdToken: mockVerifyIdToken,
  }),
  getAdminDb: () => ({
    collection: (name: string) => ({
      doc: () =>
        name === 'students'
          ? { get: mockStudentGet, update: mockStudentUpdate }
          : { set: mockDocSet },
    }),
  }),
}));

vi.mock('../../api/_lib/r2', () => ({
  getR2Client: () => ({ send: mockR2Send }),
  getR2Bucket: () => 'test-bucket',
}));

vi.mock('../../api/_lib/audit', () => ({
  writeAuditLog: vi.fn(),
}));

import confirmHandler from '../../api/_handlers/files/confirm.js';
import uploadUrlHandler from '../../api/_handlers/files/upload-url.js';
import {
  detectFileSignature,
  isAllowedSignatureForTarget,
  sanitizeFileName,
} from '../../api/_lib/fileValidation.js';

function createMockReq(body: unknown) {
  return {
    method: 'POST',
    url: '/api/files/test',
    headers: { authorization: 'Bearer admin-token' },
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

describe('File Validation & Upload/Download Security', () => {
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
    mockStudentGet.mockResolvedValue({ exists: true, data: () => ({}) });
    mockStudentUpdate.mockResolvedValue(undefined);
    mockDocSet.mockResolvedValue(undefined);
  });

  describe('detectFileSignature', () => {
    it('detects JPEG, PNG, WebP, and PDF magic bytes', () => {
      expect(detectFileSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
      expect(
        detectFileSignature(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
      ).toBe('image/png');
      expect(
        detectFileSignature(
          new Uint8Array([
            0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
          ]),
        ),
      ).toBe('image/webp');
      expect(detectFileSignature(new TextEncoder().encode('%PDF-1.7\n'))).toBe('application/pdf');
    });

    it('rejects HTML, SVG, PE executables, ELF binaries, and truncated files', () => {
      expect(detectFileSignature(new TextEncoder().encode('<html><script>'))).toBeNull();
      expect(detectFileSignature(new TextEncoder().encode('<svg onload=alert(1)>'))).toBeNull();
      expect(detectFileSignature(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBeNull();
      expect(detectFileSignature(new Uint8Array([0x7f, 0x45, 0x4c, 0x46]))).toBeNull();
      expect(detectFileSignature(new Uint8Array([0xff, 0xd8]))).toBeNull();
    });

    it('enforces target-specific MIME restrictions', () => {
      expect(isAllowedSignatureForTarget('student-photo', 'application/pdf')).toBe(false);
      expect(isAllowedSignatureForTarget('school-logo', 'application/pdf')).toBe(false);
      expect(isAllowedSignatureForTarget('student-document', 'application/pdf')).toBe(true);
      expect(isAllowedSignatureForTarget('student-photo', 'image/jpeg')).toBe(true);
    });
  });

  describe('sanitizeFileName', () => {
    it('strips path traversal, directories, and unsafe characters', () => {
      expect(sanitizeFileName('../../evil/../../shell.html')).toBe('shell.html');
      expect(sanitizeFileName('...hidden file (1).pdf')).toBe('hidden-file--1-.pdf');
    });
  });

  describe('POST /api/files/upload-url', () => {
    it('rejects disallowed content types such as SVG or HTML', async () => {
      const mock = createMockRes();
      await uploadUrlHandler(
        createMockReq({
          target: 'student-document',
          studentId: 'p-14',
          documentType: 'other',
          fileName: 'xss.svg',
          contentType: 'image/svg+xml',
          size: 1024,
        }),
        mock.res,
      );

      expect(mock.getStatus()).toBe(400);
      expect(mock.getJson().code).toBe('VALIDATION');
    });

    it('rejects non-existent studentId with 404', async () => {
      mockStudentGet.mockResolvedValue({ exists: false });
      const mock = createMockRes();
      await uploadUrlHandler(
        createMockReq({
          target: 'student-photo',
          studentId: 'missing-id',
          fileName: 'photo.jpg',
          contentType: 'image/jpeg',
          size: 1024,
        }),
        mock.res,
      );

      expect(mock.getStatus()).toBe(404);
      expect(mock.getJson().code).toBe('NOT_FOUND');
    });
  });

  describe('POST /api/files/confirm', () => {
    it('deletes forged non-image/HTML upload from R2 and returns 400', async () => {
      const htmlBytes = new TextEncoder().encode('<script>alert(1)</script>');
      mockR2Send
        .mockResolvedValueOnce({
          ContentRange: `bytes 0-15/${htmlBytes.length}`,
          Body: { transformToByteArray: async () => htmlBytes },
        })
        .mockResolvedValueOnce({});

      const mock = createMockRes();
      await confirmHandler(
        createMockReq({
          target: 'student-photo',
          studentId: 'p-14',
          r2Key: 'students/p-14/photo.jpg',
        }),
        mock.res,
      );

      expect(mock.getStatus()).toBe(400);
      expect(mock.getJson().code).toBe('VALIDATION');
      expect(mockR2Send).toHaveBeenCalledTimes(2);
      expect(mockStudentUpdate).not.toHaveBeenCalled();
    });

    it('deletes oversized photo from R2 and returns 400', async () => {
      const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
      mockR2Send
        .mockResolvedValueOnce({
          ContentRange: 'bytes 0-15/999999',
          Body: { transformToByteArray: async () => jpegBytes },
        })
        .mockResolvedValueOnce({});

      const mock = createMockRes();
      await confirmHandler(
        createMockReq({
          target: 'student-photo',
          studentId: 'p-14',
          r2Key: 'students/p-14/photo.jpg',
        }),
        mock.res,
      );

      expect(mock.getStatus()).toBe(400);
      expect(mockR2Send).toHaveBeenCalledTimes(2);
    });

    it('accepts valid PDF student document and records server-verified MIME & size', async () => {
      const pdfBytes = new TextEncoder().encode('%PDF-1.7\n1 0 obj');
      mockR2Send.mockResolvedValueOnce({
        ContentRange: 'bytes 0-15/2048',
        Body: { transformToByteArray: async () => pdfBytes },
      });

      const mock = createMockRes();
      await confirmHandler(
        createMockReq({
          target: 'student-document',
          studentId: 'p-14',
          documentType: 'birth-certificate',
          fileName: '../birth cert.pdf',
          r2Key: 'students/p-14/docs/123-birth-cert.pdf',
          contentType: 'text/html',
          size: 1,
        }),
        mock.res,
      );

      expect(mock.getStatus()).toBe(200);
      expect(mockDocSet).toHaveBeenCalledWith(
        expect.objectContaining({
          studentId: 'p-14',
          name: 'birth-cert.pdf',
          contentType: 'application/pdf',
          size: 2048,
        }),
      );
    });
  });
});
