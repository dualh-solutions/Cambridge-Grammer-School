import { isIP } from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
]);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // Cloud metadata / link-local
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
    return true; // Link-local
  }
  if (lower.startsWith('::ffff:')) {
    return isPrivateOrReservedIpv4(lower.slice('::ffff:'.length));
  }
  return false;
}

/**
 * Validates an outbound URL against SSRF risks:
 * - Requires HTTPS
 * - Rejects embedded credentials
 * - Blocks localhost, .internal/.local domains, cloud metadata IPs, and private/reserved IPv4/IPv6 ranges
 * - Optionally enforces an explicit hostname allowlist
 */
export function validateOutboundUrl(rawUrl: string, allowedHosts?: ReadonlySet<string>): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid outbound URL');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS outbound URLs are permitted');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URL credentials are not permitted');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Blocked internal or metadata hostname');
  }

  const ipVersion = isIP(hostname);
  if (ipVersion === 4 && isPrivateOrReservedIpv4(hostname)) {
    throw new Error('Blocked private or reserved IPv4 address');
  }
  if (ipVersion === 6 && isPrivateOrReservedIpv6(hostname)) {
    throw new Error('Blocked private or reserved IPv6 address');
  }

  if (allowedHosts && !allowedHosts.has(hostname)) {
    throw new Error('Hostname is not in the outbound allowlist');
  }

  return parsed;
}
