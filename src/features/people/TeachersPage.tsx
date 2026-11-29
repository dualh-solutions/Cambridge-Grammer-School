import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  createTeacherSchema,
  updateTeacherSchema,
  type CreateTeacherInput,
  type UpdateTeacherInput,
} from '@shared/schemas/people';
import type { Teacher } from '@shared/types';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import {
  useCreateTeacher,
  useResetPassword,
  useSetUserActive,
  useTeachers,
  useUpdateTeacher,
} from './usePeopleQueries';

export function TeachersPage() {
  const teachersQuery = useTeachers();
  const teachers = useMemo(() => teachersQuery.data ?? [], [teachersQuery.data]);

  const [search, setSearch] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editTeacher, setEditTeacher] = useState<Teacher | null>(null);
  const [credentialsModal, setCredentialsModal] = useState<{
    open: boolean;
    name: string;
    email: string;
    tempPassword?: string;
  } | null>(null);
  const [confirmToggleActive, setConfirmToggleActive] = useState<{
    teacher: Teacher;
    newActive: boolean;
  } | null>(null);

  const resetPasswordMut = useResetPassword();
  const setActiveMut = useSetUserActive();

  const filtered = useMemo(() => {
    if (!search.trim()) return teachers;
    const term = search.trim().toLowerCase();
    return teachers.filter(
      (t) =>
        t.fullName.toLowerCase().includes(term) ||
        t.employeeId.toLowerCase().includes(term) ||
        t.phone.includes(term) ||
        t.loginEmail.toLowerCase().includes(term),
    );
  }, [teachers, search]);

  if (teachersQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 rounded bg-border/60" />
        <SkeletonRows rows={6} />
      </div>
    );
  }

  if (teachersQuery.isError) {
    return (
      <ErrorState
        message="Could not load teachers catalogue."
        code={
          teachersQuery.error instanceof Error
            ? teachersQuery.error.message
            : String(teachersQuery.error ?? '')
        }
        onRetry={() => void teachersQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink">Teachers</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Manage teaching staff, view section assignments, and handle account credentials.
          </p>
        </div>

        <Button onClick={() => setCreateModalOpen(true)}>+ Add Teacher</Button>
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-3">
        <div className="max-w-xs flex-1">
          <Input
            label=""
            placeholder="Search by name, ID, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <p className="text-xs text-ink-muted">
          Showing {filtered.length} of {teachers.length} teachers
        </p>
      </div>

      {/* Teachers Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title={search ? 'No teachers match your search' : 'No teachers registered yet'}
          description={
            search
              ? 'Try clearing your search query'
              : 'Create teacher accounts to assign classes and subjects.'
          }
          action={
            search
              ? { label: 'Clear search', onClick: () => setSearch('') }
              : { label: '+ Add Teacher', onClick: () => setCreateModalOpen(true) }
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
              <tr>
                <th className="px-4 py-3">Employee ID</th>
                <th className="px-4 py-3">Full Name</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Qualification</th>
                <th className="px-4 py-3">Assigned Sections</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((t) => (
                <tr key={t.id} className="hover:bg-surface-page/50">
                  <td className="px-4 py-3 font-mono text-xs font-medium text-ink">
                    {t.employeeId}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink">{t.fullName}</p>
                    <p className="text-xs text-ink-muted">{t.loginEmail}</p>
                  </td>
                  <td className="px-4 py-3 text-ink-muted">{t.phone}</td>
                  <td className="px-4 py-3 text-ink-muted">{t.qualification || '—'}</td>
                  <td className="px-4 py-3">
                    {t.sectionIds && t.sectionIds.length > 0 ? (
                      <span className="inline-flex items-center rounded bg-primary-soft px-2 py-0.5 text-xs text-primary font-medium">
                        {t.sectionIds.length} {t.sectionIds.length === 1 ? 'section' : 'sections'}
                        {t.classTeacherOf ? ' (Class Teacher)' : ''}
                      </span>
                    ) : (
                      <span className="text-xs text-ink-muted">None assigned</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={t.status === 'active' ? 'success' : 'neutral'}>
                      {t.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Button variant="secondary" size="sm" onClick={() => setEditTeacher(t)}>
                        Edit
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          const res = await resetPasswordMut.mutateAsync(t.uid);
                          setCredentialsModal({
                            open: true,
                            name: t.fullName,
                            email: t.loginEmail,
                            tempPassword: res.temporaryPassword,
                          });
                        }}
                      >
                        Reset Pwd
                      </Button>
                      <Button
                        variant={t.status === 'active' ? 'danger' : 'secondary'}
                        size="sm"
                        onClick={() =>
                          setConfirmToggleActive({
                            teacher: t,
                            newActive: t.status !== 'active',
                          })
                        }
                      >
                        {t.status === 'active' ? 'Deactivate' : 'Activate'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Teacher Modal */}
      <CreateTeacherModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onCreated={(cred) => {
          setCreateModalOpen(false);
          setCredentialsModal({
            open: true,
            name: cred.name,
            email: cred.email,
            tempPassword: cred.tempPassword,
          });
        }}
      />

      {/* Edit Teacher Modal */}
      {editTeacher && (
        <EditTeacherModal teacher={editTeacher} onClose={() => setEditTeacher(null)} />
      )}

      {/* Credentials Modal (Printable) */}
      {credentialsModal && (
        <Modal
          open={credentialsModal.open}
          title="Teacher Account Credentials"
          onClose={() => setCredentialsModal(null)}
          footer={
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => window.print()}>
                Print
              </Button>
              <Button onClick={() => setCredentialsModal(null)}>Done</Button>
            </div>
          }
        >
          <div className="space-y-4 printable-area">
            <p className="text-sm text-ink">
              Provide these initial login credentials to <strong>{credentialsModal.name}</strong>.
              They will be prompted to set their own password upon first sign-in.
            </p>
            <div className="rounded-lg border border-border bg-surface-page p-4 font-mono text-sm space-y-2">
              <div>
                <span className="text-ink-muted text-xs block">Login Email / ID:</span>
                <span className="font-semibold text-ink select-all">{credentialsModal.email}</span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">One-Time Temporary Password:</span>
                <span className="font-semibold text-primary select-all text-base">
                  {credentialsModal.tempPassword}
                </span>
              </div>
            </div>
            <p className="text-xs text-status-warning">
              This password will only be displayed once. Please record or print it now.
            </p>
          </div>
        </Modal>
      )}

      {/* Confirm Deactivate / Activate */}
      {confirmToggleActive && (
        <ConfirmDialog
          open
          title={`${confirmToggleActive.newActive ? 'Activate' : 'Deactivate'} ${confirmToggleActive.teacher.fullName}?`}
          message={
            confirmToggleActive.newActive
              ? 'This will restore login access for this teacher.'
              : 'This will immediately revoke their access and disable sign-in.'
          }
          confirmLabel={confirmToggleActive.newActive ? 'Activate' : 'Deactivate'}
          confirmVariant={confirmToggleActive.newActive ? 'primary' : 'danger'}
          onConfirm={async () => {
            await setActiveMut.mutateAsync({
              uid: confirmToggleActive.teacher.uid,
              active: confirmToggleActive.newActive,
            });
            setConfirmToggleActive(null);
          }}
          onCancel={() => setConfirmToggleActive(null)}
        />
      )}
    </div>
  );
}

function CreateTeacherModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (cred: { name: string; email: string; tempPassword?: string }) => void;
}) {
  const createMut = useCreateTeacher();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateTeacherInput>({
    resolver: zodResolver(createTeacherSchema),
    defaultValues: {
      employeeId: '',
      fullName: '',
      phone: '',
      qualification: '',
      joiningDate: new Date().toISOString().slice(0, 10),
    },
  });

  useEffect(() => {
    if (open) reset();
  }, [open, reset]);

  async function onSubmit(values: CreateTeacherInput) {
    const res = await createMut.mutateAsync(values);
    onCreated({
      name: values.fullName,
      email: res.loginEmail,
      tempPassword: res.temporaryPassword,
    });
  }

  return (
    <Modal open={open} title="Add New Teacher" onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          label="Employee ID"
          placeholder="T-007"
          hint="Normalized deterministic ID, e.g. T-007"
          required
          error={errors.employeeId?.message}
          {...register('employeeId')}
        />
        <Input
          label="Full Name"
          placeholder="Tariq Mehmood"
          required
          error={errors.fullName?.message}
          {...register('fullName')}
        />
        <Input
          label="Phone Number"
          placeholder="0300-1234567"
          required
          error={errors.phone?.message}
          {...register('phone')}
        />
        <Input
          label="Qualification"
          placeholder="M.Sc. Mathematics"
          error={errors.qualification?.message}
          {...register('qualification')}
        />
        <Input
          label="Joining Date"
          type="date"
          error={errors.joiningDate?.message}
          {...register('joiningDate')}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={createMut.isPending}>
            Create Teacher
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function EditTeacherModal({ teacher, onClose }: { teacher: Teacher; onClose: () => void }) {
  const updateMut = useUpdateTeacher();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateTeacherInput>({
    resolver: zodResolver(updateTeacherSchema),
    defaultValues: {
      teacherId: teacher.id,
      fullName: teacher.fullName,
      phone: teacher.phone,
      qualification: teacher.qualification,
      joiningDate: teacher.joiningDate,
      status: teacher.status,
    },
  });

  async function onSubmit(values: UpdateTeacherInput) {
    await updateMut.mutateAsync(values);
    onClose();
  }

  return (
    <Modal open title={`Edit Teacher · ${teacher.employeeId}`} onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          label="Full Name"
          required
          error={errors.fullName?.message}
          {...register('fullName')}
        />
        <Input label="Phone Number" required error={errors.phone?.message} {...register('phone')} />
        <Input
          label="Qualification"
          error={errors.qualification?.message}
          {...register('qualification')}
        />
        <Input
          label="Joining Date"
          type="date"
          error={errors.joiningDate?.message}
          {...register('joiningDate')}
        />
        <div>
          <label
            htmlFor="teacher-status-select"
            className="mb-1 block text-sm font-medium text-ink"
          >
            Status
          </label>
          <select
            id="teacher-status-select"
            className="block w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
            {...register('status')}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={updateMut.isPending}>
            Save Changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}
