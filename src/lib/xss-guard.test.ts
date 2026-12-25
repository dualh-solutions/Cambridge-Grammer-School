import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_DIR = path.resolve(process.cwd(), 'src');
const VERCEL_JSON = path.resolve(process.cwd(), 'vercel.json');

const FORBIDDEN_XSS_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'dangerouslySetInnerHTML', regex: /\bdangerouslySetInnerHTML\b/ },
  { label: 'innerHTML', regex: /\.innerHTML\b/ },
  { label: 'outerHTML', regex: /\.outerHTML\b/ },
  { label: 'insertAdjacentHTML', regex: /\.insertAdjacentHTML\b/ },
  { label: 'document.write', regex: /\bdocument\.write\b/ },
  { label: 'eval()', regex: /\beval\s*\(/ },
  { label: 'new Function()', regex: /\bnew\s+Function\s*\(/ },
];

function collectSourceFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

describe('XSS & CSP Security Guard', () => {
  it('contains no unsafe DOM/HTML injection sinks in src/', () => {
    const files = collectSourceFiles(SRC_DIR);
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(process.cwd(), file);

      for (const { label, regex } of FORBIDDEN_XSS_PATTERNS) {
        expect(content, `${rel} must not use ${label}`).not.toMatch(regex);
      }
    }
  });

  it('enforces a restrictive Content Security Policy in vercel.json', () => {
    const config = JSON.parse(fs.readFileSync(VERCEL_JSON, 'utf8')) as {
      headers?: Array<{ headers?: Array<{ key: string; value: string }> }>;
    };
    const allHeaders = (config.headers ?? []).flatMap((h) => h.headers ?? []);
    const csp = allHeaders.find((h) => h.key === 'Content-Security-Policy')?.value ?? '';

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
  });
});
