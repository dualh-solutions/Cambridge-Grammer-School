import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  enrollStudentSchema,
  updateStudentSchema,
  type EnrollStudentInput,
  type UpdateStudentInput,
} from '@shared/schemas/people';
import type { StudentDocType, StudentDocument } from '@shared/types';
import {
  ArrowLeft,
  Camera,
  Download,
  KeyRound,
  ShieldAlert,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Avatar, Card, CardBody, CardHeader } from '../../components/ui/Card';
import { TableWrapper, Tabs, TBody, TD, TH, THead, TR } from '../../components/ui/DataTable';
import { Select } from '../../components/ui/FormControls';
import { Input } from '../../components/ui/Input';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { SkeletonRows, TableSkeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useClasses, useSections, useSessions } from '../setup/useSetupQueries';
import {
  useDeleteR2File,
  useEnrollStudent,
  useResetPassword,
  useSetUserActive,
  useStudent,
  useStudentDocuments,
  useStudentEnrollments,
  useUpdateStudent,
  useUploadStudentDocument,
  useUploadStudentPhoto,
  useWithdrawStudent,
} from './usePeopleQueries';
import { getDownloadUrl } from './peopleApi';

type Tab = 'profile' | 'enrollment' | 'documents' | 'account';

export function StudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const studentId = id ?? '';
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<Tab>('profile');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);

  const studentQuery = useStudent(studentId);
  const student = studentQuery.data;

  const enrollmentsQuery = useStudentEnrollments(studentId);
  const documentsQuery = useStudentDocuments(studentId);

  // Fetch photo URL when student has photoKey
  useEffect(() => {
    if (student?.photoKey) {
      getDownloadUrl(student.photoKey)
        .then((url) => setPhotoUrl(url))
        .catch(() => setPhotoUrl(null));
    } else {
      setPhotoUrl(null);
    }
  }, [student?.photoKey]);

  const uploadPhotoMut = useUploadStudentPhoto(studentId);

  async function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setPhotoUploading(true);
      await uploadPhotoMut.mutateAsync(file);
    } finally {
      setPhotoUploading(false);
      e.target.value = '';
    }
  }

  if (studentQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 rounded bg-border/60" />
        <SkeletonRows rows={6} />
      </div>
    );
  }

  if (studentQuery.isError || !student) {
    return (
      <ErrorState
        title="Student not found"
        message={`No student found with ID ${studentId}.`}
        code={
          studentQuery.error instanceof Error
            ? studentQuery.error.message
            : studentQuery.error
              ? String(studentQuery.error)
              : undefined
        }
        onRetry={() => navigate('/admin/students')}
      />
    );
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'profile', label: 'Profile' },
    { id: 'enrollment', label: 'Enrollment' },
    { id: 'documents', label: 'Documents' },
    { id: 'account', label: 'Account' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <Card>
        <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {/* Photo Avatar */}
            <div className="relative shrink-0">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={student.fullName}
                  className="h-16 w-16 rounded-full border border-border object-cover"
                />
              ) : (
                <Avatar name={student.fullName} size={64} />
              )}
              {photoUploading && (
                <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 text-xs text-white">
                  ...
                </div>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
                  {student.fullName}
                </h1>
                <Badge
                  variant={
                    student.status === 'active'
                      ? 'success'
                      : student.status === 'withdrawn'
                        ? 'danger'
                        : 'neutral'
                  }
                  dot
                >
                  {student.status}
                </Badge>
              </div>
              <p className="mt-0.5 font-mono text-xs text-ink-muted">
                Admission no: {student.admissionNo} · ID: {student.id}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                Guardian: {student.guardianName} ({student.guardianPhone})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="cursor-pointer">
              <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-page">
                <Camera className="h-3.5 w-3.5" />
                {student.photoKey ? 'Change photo' : 'Upload photo'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handlePhotoSelected}
              />
            </label>
            <Button variant="secondary" size="sm" onClick={() => navigate('/admin/students')}>
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to list
            </Button>
          </div>
        </CardBody>
      </Card>

      <Tabs tabs={tabs} active={activeTab} onChange={setActiveTab} aria-label="Student tabs" />

      {/* Tab Content */}
      {activeTab === 'profile' && <ProfileTab student={student} />}
      {activeTab === 'enrollment' && (
        <EnrollmentTab
          student={student}
          enrollments={enrollmentsQuery.data ?? []}
          isLoading={enrollmentsQuery.isLoading}
        />
      )}
      {activeTab === 'documents' && (
        <DocumentsTab
          studentId={student.id}
          documents={documentsQuery.data ?? []}
          isLoading={documentsQuery.isLoading}
        />
      )}
      {activeTab === 'account' && <AccountTab student={student} />}
    </div>
  );
}

// ─── Sub-Tab 1: Profile ────────────────────────────────────────────────────────

function ProfileTab({ student }: { student: import('@shared/types').Student }) {
  const updateMut = useUpdateStudent();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<UpdateStudentInput>({
    resolver: zodResolver(updateStudentSchema),
    defaultValues: {
      studentId: student.id,
      fullName: student.fullName,
      gender: student.gender,
      dob: student.dob,
      guardianName: student.guardianName,
      guardianPhone: student.guardianPhone,
      address: student.address,
      familyId: student.familyId,
      admissionDate: student.admissionDate,
      status: student.status,
    },
  });

  useEffect(() => {
    reset({
      studentId: student.id,
      fullName: student.fullName,
      gender: student.gender,
      dob: student.dob,
      guardianName: student.guardianName,
      guardianPhone: student.guardianPhone,
      address: student.address,
      familyId: student.familyId,
      admissionDate: student.admissionDate,
      status: student.status,
    });
  }, [student, reset]);

  return (
    <Card className="max-w-2xl">
      <CardHeader
        title="Personal & guardian details"
        description="Update student identity, guardian contact, and family link."
      />
      <CardBody>
        <form onSubmit={handleSubmit((values) => updateMut.mutate(values))} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Full name"
              required
              error={errors.fullName?.message}
              {...register('fullName')}
            />
            <Select id="edit-student-gender" label="Gender" {...register('gender')}>
              <option value="M">Male</option>
              <option value="F">Female</option>
              <option value="O">Other</option>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Date of birth"
              type="date"
              error={errors.dob?.message}
              {...register('dob')}
            />
            <Input
              label="Admission date"
              type="date"
              error={errors.admissionDate?.message}
              {...register('admissionDate')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Guardian name"
              required
              error={errors.guardianName?.message}
              {...register('guardianName')}
            />
            <Input
              label="Guardian phone"
              required
              error={errors.guardianPhone?.message}
              {...register('guardianPhone')}
            />
          </div>

          <Input
            label="Residential address"
            error={errors.address?.message}
            {...register('address')}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Family ID"
              hint="Links siblings together for combined fees & discounts"
              error={errors.familyId?.message}
              {...register('familyId')}
            />
            <Select id="edit-student-status" label="Status" {...register('status')}>
              <option value="active">Active</option>
              <option value="withdrawn">Withdrawn</option>
              <option value="graduated">Graduated</option>
            </Select>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" loading={updateMut.isPending}>
              <User className="h-4 w-4" />
              Save profile
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

// ─── Sub-Tab 2: Enrollment ─────────────────────────────────────────────────────

function EnrollmentTab({
  student,
  enrollments,
  isLoading,
}: {
  student: import('@shared/types').Student;
  enrollments: import('@shared/types').Enrollment[];
  isLoading: boolean;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const sessionsQuery = useSessions();
  const currentSession = (sessionsQuery.data ?? []).find((s) => s.isCurrent);
  const classesQuery = useClasses();
  const sectionsQuery = useSections(currentSession?.id ?? '');

  const classes = useMemo(() => classesQuery.data ?? [], [classesQuery.data]);
  const sections = useMemo(() => sectionsQuery.data ?? [], [sectionsQuery.data]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-ink">Academic Enrollment</h2>
          <p className="text-xs text-ink-muted">
            Enroll the student in class, section, and elective subjects per session.
          </p>
        </div>
        {currentSession && (
          <Button size="sm" onClick={() => setModalOpen(true)}>
            {student.currentSectionId ? 'Change Section / Roll No' : 'Enroll in Current Session'}
          </Button>
        )}
      </div>

      {isLoading ? (
        <SkeletonRows rows={4} />
      ) : enrollments.length === 0 ? (
        <EmptyState
          title="Not enrolled in any session"
          description="Enroll this student into an academic session and class section."
          action={
            currentSession ? { label: 'Enroll Now', onClick: () => setModalOpen(true) } : undefined
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
              <tr>
                <th className="px-4 py-3">Session</th>
                <th className="px-4 py-3">Section</th>
                <th className="px-4 py-3">Roll No.</th>
                <th className="px-4 py-3">Electives</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {enrollments.map((enr) => (
                <tr key={enr.id} className="hover:bg-surface-page/50">
                  <td className="px-4 py-3 font-medium text-ink">{enr.sessionId}</td>
                  <td className="px-4 py-3 text-ink">{enr.sectionName}</td>
                  <td className="px-4 py-3 font-mono text-ink">
                    {enr.rollNo !== null ? enr.rollNo : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-muted">
                    {enr.electiveSubjectIds && enr.electiveSubjectIds.length > 0
                      ? enr.electiveSubjectIds.join(', ')
                      : 'None'}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={enr.status === 'active' ? 'success' : 'neutral'}>
                      {enr.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {currentSession && modalOpen && (
        <EnrollModal
          student={student}
          sessionId={currentSession.id}
          classes={classes}
          sections={sections}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}

function EnrollModal({
  student,
  sessionId,
  classes,
  sections,
  onClose,
}: {
  student: import('@shared/types').Student;
  sessionId: string;
  classes: Array<{ id: string; name: string }>;
  sections: Array<{ id: string; classId: string; displayName: string }>;
  onClose: () => void;
}) {
  const enrollMut = useEnrollStudent();
  const [selectedClassId, setSelectedClassId] = useState(
    student.currentClassId || classes[0]?.id || '',
  );

  const availableSections = useMemo(
    () => sections.filter((s) => s.classId === selectedClassId),
    [sections, selectedClassId],
  );

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<EnrollStudentInput>({
    resolver: zodResolver(enrollStudentSchema),
    defaultValues: {
      studentId: student.id,
      sessionId,
      classId: selectedClassId,
      sectionId: student.currentSectionId || availableSections[0]?.id || '',
      rollNo: null,
      electiveSubjectIds: [],
    },
  });

  async function onSubmit(values: EnrollStudentInput) {
    await enrollMut.mutateAsync({
      ...values,
      classId: selectedClassId,
    });
    onClose();
  }

  return (
    <Modal open title="Enroll Student" onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label htmlFor="enroll-modal-class" className="mb-1 block text-sm font-medium text-ink">
            Class
          </label>
          <select
            id="enroll-modal-class"
            className="block w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="enroll-modal-section" className="mb-1 block text-sm font-medium text-ink">
            Section <span className="text-status-danger">*</span>
          </label>
          <select
            id="enroll-modal-section"
            className="block w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
            {...register('sectionId')}
          >
            {availableSections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.displayName}
              </option>
            ))}
          </select>
          {errors.sectionId && (
            <p className="mt-1 text-xs text-status-danger">{errors.sectionId.message}</p>
          )}
        </div>

        <Input
          label="Roll Number"
          type="number"
          placeholder="14"
          error={errors.rollNo?.message}
          {...register('rollNo', { valueAsNumber: true })}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={enrollMut.isPending}>
            Confirm Enrollment
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ─── Sub-Tab 3: Documents ──────────────────────────────────────────────────────

function DocumentsTab({
  studentId,
  documents,
  isLoading,
}: {
  studentId: string;
  documents: StudentDocument[];
  isLoading: boolean;
}) {
  const uploadDocMut = useUploadStudentDocument(studentId);
  const deleteFileMut = useDeleteR2File(studentId);

  const [uploading, setUploading] = useState(false);
  const [docType, setDocType] = useState<StudentDocType>('birth-certificate');

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploading(true);
      await uploadDocMut.mutateAsync({ file, documentType: docType });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function downloadDoc(r2Key: string) {
    const url = await getDownloadUrl(r2Key);
    if (!/^https?:\/\//i.test(url)) {
      throw new Error('Blocked unsafe download URL');
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="space-y-6">
      {/* Upload Box */}
      <Card>
        <CardHeader
          title="Upload document"
          description="Allowed types: PDF, JPEG, PNG, WebP (max 5 MB). Stored securely in private Cloudflare R2."
        />
        <CardBody>
          <div className="flex flex-col items-start justify-between gap-4 rounded-xl border-2 border-dashed border-border bg-surface-page/50 p-5 sm:flex-row sm:items-center">
            <div className="w-full sm:w-64">
              <Select
                aria-label="Document type"
                compact
                value={docType}
                onChange={(e) => setDocType(e.target.value as StudentDocType)}
              >
                <option value="birth-certificate">Birth Certificate / B-Form</option>
                <option value="previous-result">Previous School Result</option>
                <option value="other">Other Document</option>
              </Select>
            </div>

            <label className="cursor-pointer">
              <span className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-primary-700">
                <Upload className="h-4 w-4" />
                {uploading ? 'Uploading...' : 'Choose file & upload'}
              </span>
              <input
                type="file"
                accept=".pdf,image/jpeg,image/png,image/webp"
                disabled={uploading}
                className="hidden"
                onChange={handleFileChange}
              />
            </label>
          </div>
        </CardBody>
      </Card>

      {/* Documents List */}
      {isLoading ? (
        <TableSkeleton rows={3} />
      ) : documents.length === 0 ? (
        <EmptyState
          title="No documents uploaded"
          description="Upload student B-form, birth certificate, or previous school reports."
        />
      ) : (
        <TableWrapper>
          <THead>
            <tr>
              <TH>Document name</TH>
              <TH>Type</TH>
              <TH>Size</TH>
              <TH align="right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {documents.map((d) => (
              <TR key={d.id}>
                <TD className="font-medium text-ink">{d.name}</TD>
                <TD className="capitalize text-ink-muted">{d.type.replace('-', ' ')}</TD>
                <TD className="text-xs tabular-nums text-ink-muted">
                  {(d.size / 1024).toFixed(0)} KB
                </TD>
                <TD align="right">
                  <div className="inline-flex items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => downloadDoc(d.r2Key)}>
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </Button>
                    <Button
                      variant="danger-outline"
                      size="sm"
                      loading={deleteFileMut.isPending}
                      onClick={() =>
                        deleteFileMut.mutate({
                          r2Key: d.r2Key,
                          documentId: d.id,
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </Button>
                  </div>
                </TD>
              </TR>
            ))}
          </TBody>
        </TableWrapper>
      )}
    </div>
  );
}

// ─── Sub-Tab 4: Account ────────────────────────────────────────────────────────

function AccountTab({ student }: { student: import('@shared/types').Student }) {
  const resetPasswordMut = useResetPassword();
  const setActiveMut = useSetUserActive();
  const withdrawMut = useWithdrawStudent();

  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);

  return (
    <div className="max-w-xl space-y-6">
      {/* Account Info */}
      <Card>
        <CardHeader title="Account & sign-in" description="Manage portal credentials and access." />
        <CardBody className="space-y-4">
          <div className="space-y-2 text-sm">
            <div>
              <span className="block text-xs text-ink-muted">Login identifier / Email</span>
              <span className="font-mono font-medium text-ink">{student.loginEmail}</span>
            </div>
            <div>
              <span className="block text-xs text-ink-muted">Linked Auth UID</span>
              <span className="font-mono text-xs text-ink-muted">{student.uid}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <Button
              variant="secondary"
              loading={resetPasswordMut.isPending}
              onClick={async () => {
                const res = await resetPasswordMut.mutateAsync(student.uid);
                setTempPassword(res.temporaryPassword ?? null);
              }}
            >
              <KeyRound className="h-4 w-4" />
              Reset password
            </Button>

            {student.status !== 'active' && (
              <Button
                variant="secondary"
                loading={setActiveMut.isPending}
                onClick={() => setActiveMut.mutate({ uid: student.uid, active: true })}
              >
                Activate sign-in
              </Button>
            )}
          </div>
        </CardBody>
      </Card>

      {/* Danger Zone */}
      {student.status !== 'withdrawn' && (
        <Card variant="danger-zone">
          <CardHeader
            title="Danger zone"
            description="Deactivating or withdrawing revokes active portal sessions."
          />
          <CardBody className="flex flex-wrap gap-2">
            {student.status === 'active' && (
              <Button variant="danger-outline" onClick={() => setConfirmDeactivate(true)}>
                <ShieldAlert className="h-4 w-4" />
                Deactivate sign-in
              </Button>
            )}
            <Button variant="danger" onClick={() => setWithdrawModalOpen(true)}>
              Withdraw student
            </Button>
          </CardBody>
        </Card>
      )}

      {/* One-Time Password Alert */}
      {tempPassword && (
        <div className="rounded-lg border border-border bg-surface-page p-4 font-mono text-sm space-y-2">
          <p className="font-semibold text-ink">Temporary Password Generated:</p>
          <div className="text-lg font-bold text-primary select-all">{tempPassword}</div>
          <p className="text-xs text-ink-muted">
            The student/parent will be asked to choose their own password upon login.
          </p>
        </div>
      )}

      {/* Withdraw Modal */}
      {withdrawModalOpen && (
        <Modal
          open
          title={`Withdraw ${student.fullName}?`}
          onClose={() => setWithdrawModalOpen(false)}
        >
          <div className="space-y-4">
            <p className="text-sm text-ink">
              Withdrawing the student will mark their status as <strong>withdrawn</strong>, disable
              their login account, and revoke active sessions. Historical attendance and fees are
              preserved.
            </p>
            <Input
              label="Reason for withdrawal (optional)"
              placeholder="e.g. Relocated to another city"
              value={withdrawReason}
              onChange={(e) => setWithdrawReason(e.target.value)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setWithdrawModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={withdrawMut.isPending}
                onClick={async () => {
                  await withdrawMut.mutateAsync({
                    studentId: student.id,
                    reason: withdrawReason,
                  });
                  setWithdrawModalOpen(false);
                }}
              >
                Confirm Withdrawal
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Deactivate confirmation */}
      {confirmDeactivate && (
        <ConfirmDialog
          open
          title="Deactivate Student Account?"
          message="This will immediately revoke their sessions and prevent them from signing in."
          confirmLabel="Deactivate"
          confirmVariant="danger"
          onConfirm={async () => {
            await setActiveMut.mutateAsync({ uid: student.uid, active: false });
            setConfirmDeactivate(false);
          }}
          onCancel={() => setConfirmDeactivate(false)}
        />
      )}
    </div>
  );
}
