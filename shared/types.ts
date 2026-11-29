export type UserRole = 'superadmin' | 'admin' | 'teacher' | 'student';

export const ADMIN_ROLES: readonly UserRole[] = ['superadmin', 'admin'];

export type ApiErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'VALIDATION'
  | 'CONFLICT'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'SERVER';

export interface ApiErrorBody {
  ok: false;
  code: ApiErrorCode;
  message: string;
}

export type ApiSuccessBody<T extends Record<string, unknown> = Record<string, never>> = {
  ok: true;
} & T;

export type ApiResponseBody<T extends Record<string, unknown> = Record<string, never>> =
  ApiSuccessBody<T> | ApiErrorBody;

export interface AuthClaims {
  role: UserRole;
  entityId: string | null;
  mustChange: boolean;
}

export interface UserDoc {
  role: UserRole;
  entityId: string | null;
  displayName: string;
  loginEmail: string;
  active: boolean;
  mustChange: boolean;
  createdAt: unknown;
  createdBy: string;
}
