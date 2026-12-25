import type { IncomingMessage, ServerResponse } from 'node:http';
import type { UserRole } from '../../shared/types.js';
import { getAdminAuth } from './admin.js';
import { sendError } from './http.js';

export const VALID_ROLES = new Set<UserRole>(['superadmin', 'admin', 'teacher', 'student']);
export const ALL_ROLES: readonly UserRole[] = ['superadmin', 'admin', 'teacher', 'student'];

export interface VerifiedCaller {
  uid: string;
  role: UserRole;
  entityId: string | null;
  mustChange: boolean;
  authTime: number;
  issuedAt: number;
  email: string | null;
}

export interface VerifyAuthOptions {
  allowedRoles?: readonly UserRole[];
  allowMustChange?: boolean;
}

function extractBearerToken(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  const raw = Array.isArray(header) ? header[0] : header;
  if (!raw) return null;

  const match = /^Bearer\s+(.+)$/i.exec(raw.trim());
  return match ? match[1].trim() : null;
}

/**
 * Verifies the Firebase ID token from the Authorization header, checks revocation/disabled state,
 * enforces mustChange == false (unless allowMustChange is true), and enforces allowedRoles.
 */
export async function verifyCaller(
  req: IncomingMessage,
  res: ServerResponse,
  options: VerifyAuthOptions = {},
): Promise<VerifiedCaller | null> {
  const token = extractBearerToken(req);
  if (!token) {
    sendError(res, 401, 'UNAUTHENTICATED', 'Missing Bearer token');
    return null;
  }

  let decoded;
  try {
    decoded = await getAdminAuth().verifyIdToken(token, true);
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === 'auth/user-disabled') {
      sendError(res, 403, 'FORBIDDEN', 'This account has been deactivated');
      return null;
    }
    sendError(res, 401, 'UNAUTHENTICATED', 'Invalid or expired authentication token');
    return null;
  }

  const rawRole = decoded.role as unknown;
  if (typeof rawRole !== 'string' || !VALID_ROLES.has(rawRole as UserRole)) {
    sendError(res, 403, 'FORBIDDEN', 'Account has no valid role assigned');
    return null;
  }

  const role = rawRole as UserRole;
  const mustChange = decoded.mustChange === true;
  const entityId = typeof decoded.entityId === 'string' ? decoded.entityId : null;

  if (!options.allowMustChange && mustChange) {
    sendError(res, 403, 'FORBIDDEN', 'You must change your password before continuing');
    return null;
  }

  // Deny-by-default: every endpoint must explicitly declare allowedRoles.
  if (!options.allowedRoles || options.allowedRoles.length === 0 || !options.allowedRoles.includes(role)) {
    sendError(res, 403, 'FORBIDDEN', 'You do not have permission to perform this action');
    return null;
  }

  return {
    uid: decoded.uid,
    role,
    entityId,
    mustChange,
    authTime: decoded.auth_time,
    issuedAt: decoded.iat,
    email: decoded.email ?? null,
  };
}
