import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateOutboundUrl } from '../../api/_lib/ssrf.js';

function collectApiFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const out: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectApiFiles(full));
    } else if (/\.ts$/.test(entry.name) && !/\.test\.ts$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('SSRF & Outbound Network Security Guard', () => {
  it('blocks HTTP, credentials, localhost, private IPs, and cloud metadata endpoints', () => {
    const blocked = [
      'http://example.com/hook',
      'file:///etc/passwd',
      'https://user:pass@example.com/',
      'https://localhost/admin',
      'https://127.0.0.1:8080/internal',
      'https://169.254.169.254/latest/meta-data/',
      'https://metadata.google.internal/computeMetadata/v1/',
      'https://10.0.0.1/secret',
      'https://172.16.5.4/secret',
      'https://192.168.1.1/router',
      'https://[::1]/internal',
      'https://[fe80::1]/link-local',
      'https://service.internal/api',
    ];

    for (const url of blocked) {
      expect(() => validateOutboundUrl(url), `${url} must be blocked`).toThrow();
    }
  });

  it('allows valid HTTPS URLs on allowlisted hosts', () => {
    const allowlist = new Set(['my-account.r2.cloudflarestorage.com']);
    const parsed = validateOutboundUrl(
      'https://my-account.r2.cloudflarestorage.com/bucket/key',
      allowlist,
    );
    expect(parsed.hostname).toBe('my-account.r2.cloudflarestorage.com');

    expect(() =>
      validateOutboundUrl('https://evil.example.com/bucket/key', allowlist),
    ).toThrow();
  });

  it('confirms no backend API file performs unvalidated fetch/http.request calls', () => {
    const apiFiles = collectApiFiles(path.resolve(process.cwd(), 'api'));
    expect(apiFiles.length).toBeGreaterThan(0);

    for (const file of apiFiles) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(process.cwd(), file);
      expect(content, `${rel} must not use raw fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(content, `${rel} must not use http.request()`).not.toMatch(/\bhttps?\.request\s*\(/);
    }
  });
});
