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

// ─── Phase 2: School setup & academic structure ───────────────────────────────

export interface SchoolSettings {
  name: string;
  address: string;
  phone: string;
  logoKey: string | null;
  currency: string;
  dueDay: number;
  currentSessionId: string | null;
}

export interface GradingBand {
  min: number;
  grade: string;
}

export interface GradingSettings {
  bands: GradingBand[];
}

export type SessionStatus = 'active' | 'archived';

export interface AcademicSession {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: SessionStatus;
  isCurrent: boolean;
}

export interface SchoolClass {
  id: string;
  name: string;
  order: number;
  hasElectives: boolean;
}

export interface Section {
  id: string;
  sessionId: string;
  classId: string;
  name: string;
  displayName: string;
  classTeacherId: string | null;
  capacity: number;
}

export interface Subject {
  id: string;
  name: string;
  code: string;
  isElective: boolean;
}

export interface SectionSubject {
  id: string;
  sessionId: string;
  sectionId: string;
  classId: string;
  subjectId: string;
  subjectName: string;
  teacherId: string | null;
  isElective: boolean;
}

export type FeeFrequency = 'monthly' | 'yearly' | 'one-time';

export interface FeeType {
  id: string;
  name: string;
  frequency: FeeFrequency;
  defaultAmount: number;
  active: boolean;
}
