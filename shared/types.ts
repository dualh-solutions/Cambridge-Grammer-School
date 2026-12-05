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

// ─── Phase 3: People, Enrollment, and Files ────────────────────────────────────

export type StudentStatus = 'active' | 'withdrawn' | 'graduated';

export interface Student {
  id: string; // normalized admissionNo (e.g. "p-14")
  admissionNo: string; // display format (e.g. "P-14")
  uid: string;
  loginEmail: string;
  fullName: string;
  gender: 'M' | 'F' | 'O';
  dob: string; // YYYY-MM-DD
  guardianName: string;
  guardianPhone: string;
  address: string;
  familyId: string;
  photoKey: string | null;
  admissionDate: string; // YYYY-MM-DD
  status: StudentStatus;
  currentSessionId: string | null;
  currentSectionId: string | null;
  currentClassId: string | null;
  createdAt: unknown;
  createdBy: string;
}

export type TeacherStatus = 'active' | 'inactive';

export interface Teacher {
  id: string; // normalized employeeId (e.g. "t-007")
  employeeId: string; // display format (e.g. "T-007")
  uid: string;
  loginEmail: string;
  fullName: string;
  phone: string;
  qualification: string;
  joiningDate: string; // YYYY-MM-DD
  status: TeacherStatus;
  sectionIds: string[]; // all section IDs taught or class teacher of
  classTeacherOf: string | null; // sectionId if assigned as class teacher
  createdAt: unknown;
  createdBy: string;
}

export type EnrollmentStatus = 'active' | 'promoted' | 'withdrawn' | 'held-back';

export interface Enrollment {
  id: string; // {sessionId}_{studentId}
  sessionId: string;
  studentId: string;
  admissionNo: string;
  studentName: string;
  classId: string;
  sectionId: string;
  sectionName: string;
  rollNo: number | null;
  electiveSubjectIds: string[];
  status: EnrollmentStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type StudentDocType = 'birth-certificate' | 'previous-result' | 'other';

export interface StudentDocument {
  id: string;
  studentId: string;
  type: StudentDocType;
  name: string;
  r2Key: string;
  contentType: string;
  size: number;
  uploadedBy: string;
  uploadedAt: unknown;
}

// ─── Phase 4: Attendance ───────────────────────────────────────────────────────

export type AttendanceStatus = 'P' | 'A' | 'L' | 'LV';

/** Section-day attendance sheet (admin/teacher read) */
export interface AttendanceDoc {
  id: string; // {sectionId}_{date}
  sessionId: string;
  sectionId: string;
  date: string; // YYYY-MM-DD
  markedBy: string; // teacherId
  submittedAt: unknown;
  records: Record<string, AttendanceStatus>; // studentId -> status
  counts: { P: number; A: number; L: number; LV: number };
  corrected: boolean;
  correctionReason?: string;
  correctedBy?: string;
  correctedAt?: unknown;
}

/** Per-student monthly attendance copy (student read) */
export interface StudentAttendanceDoc {
  id: string; // {sessionId}_{studentId}_{YYYY-MM}
  sessionId: string;
  studentId: string;
  month: string; // YYYY-MM
  days: Record<string, AttendanceStatus>; // day-of-month ('01'..'31') -> status
  present: number;
  absent: number;
  late: number;
  leave: number;
  workingDays: number;
}

export interface ImportStudentRow {
  admissionNo: string;
  fullName: string;
  gender: 'M' | 'F' | 'O';
  dob?: string;
  guardianName: string;
  guardianPhone: string;
  address?: string;
  familyId?: string;
  admissionDate?: string;
  classId?: string;
  sectionName?: string;
  rollNo?: number;
}

export interface ImportResultRow {
  rowNumber: number;
  admissionNo: string;
  fullName: string;
  ok: boolean;
  error?: string;
  uid?: string;
  studentId?: string;
  loginEmail?: string;
  temporaryPassword?: string;
}

// ─── Phase 5: Fees ─────────────────────────────────────────────────────────────

export interface FeeStructureItem {
  feeTypeId: string;
  name: string;
  amount: number; // integer PKR
  frequency: FeeFrequency;
  billMonth?: string; // YYYY-MM (for yearly/one-time items)
}

export interface FeeStructure {
  id: string; // {sessionId}_{classId}
  sessionId: string;
  classId: string;
  tuitionMonthly: number; // integer PKR
  items: FeeStructureItem[];
}

export type DiscountKind = 'sibling' | 'staff-child' | 'custom';
export type DiscountMode = 'percent' | 'fixed';

export interface FeeDiscount {
  id: string;
  kind: DiscountKind;
  mode: DiscountMode;
  value: number;
  appliesTo: 'tuition' | 'all';
  reason: string;
}

export interface FeeProfile {
  id: string; // {sessionId}_{studentId}
  sessionId: string;
  studentId: string;
  familyId: string;
  discounts: FeeDiscount[];
}

export type InvoiceLineKind = 'tuition' | 'charge' | 'discount' | 'fine' | 'adjustment';
export type InvoiceStatus = 'unpaid' | 'partial' | 'paid' | 'void';

export interface InvoiceLine {
  id: string;
  kind: InvoiceLineKind;
  label: string;
  amount: number; // integer PKR (negative for discounts)
  waived?: boolean;
  waiveReason?: string;
  waivedBy?: string;
}

export interface Invoice {
  id: string; // {sessionId}_{studentId}_{YYYY-MM}
  sessionId: string;
  studentId: string;
  studentName: string;
  admissionNo?: string;
  classId?: string;
  sectionId?: string;
  sectionName: string;
  familyId?: string;
  month: string; // YYYY-MM
  type: 'monthly';
  voucherNo: string; // e.g. V-000001
  dueDate: string; // YYYY-MM-DD
  lines: InvoiceLine[];
  total: number; // integer PKR
  paidTotal: number; // integer PKR
  balance: number; // integer PKR
  status: InvoiceStatus;
  createdAt?: unknown;
  createdBy?: string;
}

export type PaymentMethod = 'cash' | 'bank';
export type PaymentType = 'payment' | 'reversal';

export interface PaymentRecord {
  id: string;
  invoiceId: string;
  studentId: string;
  sessionId: string;
  type: PaymentType;
  amount: number; // positive integer for payment, negative integer for reversal
  method: PaymentMethod;
  receiptNo: string; // e.g. R-000001
  idempotencyKey?: string;
  receivedAt: unknown;
  receivedBy: string;
  note: string;
  reversalOf: string | null;
}

// ─── Phase 6: Exams & Results ──────────────────────────────────────────────────

export type ExamStatus = 'draft' | 'marking' | 'locked' | 'published';

export interface Exam {
  id: string; // {sessionId}_{slug}
  sessionId: string;
  name: string;
  slug: string;
  classIds: string[];
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  defaultMaxMarks: number;
  status: ExamStatus;
  createdAt?: unknown;
  createdBy?: string;
  publishedAt?: unknown;
  publishedBy?: string;
}

export interface MarkEntry {
  marks?: number;
  absent?: boolean;
}

export type MarksSheetStatus = 'draft' | 'submitted';

export interface MarksSheet {
  id: string; // {examId}_{sectionId}_{subjectId}
  examId: string;
  sectionId: string;
  subjectId: string;
  sessionId: string;
  maxMarks: number;
  enteredBy: string; // teacherId or admin uid
  status: MarksSheetStatus;
  records: Record<string, MarkEntry>;
  updatedAt?: unknown;
}

export interface SubjectResult {
  subjectId: string;
  name: string;
  max: number;
  obtained: number;
  absent: boolean;
  grade: string;
}

export interface PublishedResult {
  id: string; // {examId}_{studentId}
  examId: string;
  studentId: string;
  sessionId: string;
  examName: string;
  classId: string;
  sectionId: string;
  sectionName: string;
  studentName: string;
  admissionNo: string;
  rollNo: number | null;
  subjects: SubjectResult[];
  maxTotal: number;
  obtainedTotal: number;
  percentage: number;
  grade: string;
  position: number;
  publishedAt?: unknown;
}

// ─── Phase 7: Notices & Audit Log ──────────────────────────────────────────────

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audienceKeys: string[]; // e.g. ['all'], ['teachers'], ['students'], ['class:grade-5']
  pinned: boolean;
  expiresAt: string | null; // YYYY-MM-DD or null (never expires)
  createdBy: string;
  createdAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  at?: unknown;
  actorUid: string;
  actorRole: UserRole | 'system';
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  meta?: Record<string, unknown>;
}
