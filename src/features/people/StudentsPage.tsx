import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createStudentSchema, type CreateStudentInput } from '@shared/schemas/people';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useClasses, useSections, useSessions } from '../setup/useSetupQueries';
import { StudentImportWizard } from './StudentImportWizard';
import { useCreateStudent, useStudents } from './usePeopleQueries';

export function StudentsPage() {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('active');

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [importWizardOpen, setImportWizardOpen] = useState(false);
  const [credentialsModal, setCredentialsModal] = useState<{
    open: boolean;
    name: string;
    admissionNo: string;
    email: string;
    tempPassword?: string;
  } | null>(null);

  const sessionsQuery = useSessions();
  const currentSession = (sessionsQuery.data ?? []).find((s) => s.isCurrent);
  const classesQuery = useClasses();
  const sectionsQuery = useSections(currentSession?.id ?? '');

  const classes = useMemo(() => classesQuery.data ?? [], [classesQuery.data]);
  const sections = useMemo(() => sectionsQuery.data ?? [], [sectionsQuery.data]);

  const studentsQuery = useStudents({
    classId: classFilter,
    sectionId: sectionFilter,
    status: statusFilter,
    search,
  });

  const students = useMemo(() => studentsQuery.data ?? [], [studentsQuery.data]);

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c.name])), [classes]);
  const sectionMap = useMemo(() => new Map(sections.map((s) => [s.id, s.displayName])), [sections]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink">Students</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Manage student records, enrollments, credentials, and uploaded documents.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => setImportWizardOpen(true)}>
            Import CSV
          </Button>
          <Button onClick={() => setCreateModalOpen(true)}>+ Add Student</Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-4">
        <div>
          <label htmlFor="search-student" className="mb-1 block text-xs font-medium text-ink-muted">
            Search
          </label>
          <input
            id="search-student"
            type="text"
            placeholder="Name, admission no, phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="block w-full rounded-md border border-border px-3 py-1.5 text-sm text-ink focus:outline focus:outline-2 focus:outline-primary"
          />
        </div>

        <div>
          <label htmlFor="filter-class" className="mb-1 block text-xs font-medium text-ink-muted">
            Class
          </label>
          <select
            id="filter-class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="block w-full rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-ink"
          >
            <option value="all">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-section" className="mb-1 block text-xs font-medium text-ink-muted">
            Section
          </label>
          <select
            id="filter-section"
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="block w-full rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-ink"
          >
            <option value="all">All Sections</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.displayName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-status" className="mb-1 block text-xs font-medium text-ink-muted">
            Status
          </label>
          <select
            id="filter-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="block w-full rounded-md border border-border bg-surface px-3 py-1.5 text-sm text-ink"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="withdrawn">Withdrawn</option>
            <option value="graduated">Graduated</option>
          </select>
        </div>
      </div>

      {/* Table */}
      {studentsQuery.isLoading ? (
        <SkeletonRows rows={8} />
      ) : studentsQuery.isError ? (
        <ErrorState
          message="Could not load student records."
          code={
            studentsQuery.error instanceof Error
              ? studentsQuery.error.message
              : String(studentsQuery.error ?? '')
          }
          onRetry={() => void studentsQuery.refetch()}
        />
      ) : students.length === 0 ? (
        <EmptyState
          title="No students found"
          description={
            search || classFilter !== 'all' || sectionFilter !== 'all'
              ? 'Try adjusting your search filters.'
              : 'Add individual students or import a batch via CSV.'
          }
          action={
            search || classFilter !== 'all'
              ? {
                  label: 'Clear filters',
                  onClick: () => {
                    setSearch('');
                    setClassFilter('all');
                    setSectionFilter('all');
                  },
                }
              : { label: '+ Add Student', onClick: () => setCreateModalOpen(true) }
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
              <tr>
                <th className="px-4 py-3">Admission No.</th>
                <th className="px-4 py-3">Student Name</th>
                <th className="px-4 py-3">Class & Section</th>
                <th className="px-4 py-3">Guardian</th>
                <th className="px-4 py-3">Family ID</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {students.map((s) => (
                <tr key={s.id} className="hover:bg-surface-page/50">
                  <td className="px-4 py-3 font-mono text-xs font-medium text-ink">
                    <Link to={`/admin/students/${s.id}`} className="text-primary hover:underline">
                      {s.admissionNo}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink">{s.fullName}</p>
                    <p className="text-xs text-ink-muted">{s.loginEmail}</p>
                  </td>
                  <td className="px-4 py-3">
                    {s.currentSectionId ? (
                      <span className="font-medium text-ink">
                        {sectionMap.get(s.currentSectionId) ||
                          classMap.get(s.currentClassId || '') ||
                          'Enrolled'}
                      </span>
                    ) : (
                      <span className="text-xs text-ink-muted">Not enrolled</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-ink">{s.guardianName}</p>
                    <p className="text-xs text-ink-muted">{s.guardianPhone}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-muted">
                    {s.familyId || '—'}
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={
                        s.status === 'active'
                          ? 'success'
                          : s.status === 'withdrawn'
                            ? 'danger'
                            : 'neutral'
                      }
                    >
                      {s.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/admin/students/${s.id}`}
                      className="inline-flex items-center rounded-md border border-border bg-white px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-page"
                    >
                      View Details →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Student Modal */}
      <CreateStudentModal
        open={createModalOpen}
        currentSessionId={currentSession?.id}
        classes={classes}
        sections={sections}
        onClose={() => setCreateModalOpen(false)}
        onCreated={(cred) => {
          setCreateModalOpen(false);
          setCredentialsModal({
            open: true,
            name: cred.name,
            admissionNo: cred.admissionNo,
            email: cred.email,
            tempPassword: cred.tempPassword,
          });
        }}
      />

      {/* Credentials Modal */}
      {credentialsModal && (
        <Modal
          open={credentialsModal.open}
          title="Student Account Created"
          onClose={() => setCredentialsModal(null)}
          footer={
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => window.print()}>
                Print Credential Slip
              </Button>
              <Button onClick={() => setCredentialsModal(null)}>Done</Button>
            </div>
          }
        >
          <div className="space-y-4 printable-area">
            <p className="text-sm text-ink">
              One-time credentials for <strong>{credentialsModal.name}</strong> (
              {credentialsModal.admissionNo}):
            </p>
            <div className="rounded-lg border border-border bg-surface-page p-4 font-mono text-sm space-y-2">
              <div>
                <span className="text-ink-muted text-xs block">Admission Number:</span>
                <span className="font-semibold text-ink">{credentialsModal.admissionNo}</span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">Login Identifier / Email:</span>
                <span className="font-semibold text-ink select-all">{credentialsModal.email}</span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">Temporary Password:</span>
                <span className="font-semibold text-primary select-all text-base">
                  {credentialsModal.tempPassword}
                </span>
              </div>
            </div>
            <p className="text-xs text-status-warning">
              The student/parent will be asked to set their own password upon first sign-in.
            </p>
          </div>
        </Modal>
      )}

      {/* CSV Import Wizard */}
      {importWizardOpen && (
        <StudentImportWizard
          open={importWizardOpen}
          sessionId={currentSession?.id}
          onClose={() => setImportWizardOpen(false)}
        />
      )}
    </div>
  );
}

function CreateStudentModal({
  open,
  currentSessionId,
  classes,
  sections,
  onClose,
  onCreated,
}: {
  open: boolean;
  currentSessionId?: string;
  classes: Array<{ id: string; name: string }>;
  sections: Array<{ id: string; classId: string; displayName: string }>;
  onClose: () => void;
  onCreated: (cred: {
    name: string;
    admissionNo: string;
    email: string;
    tempPassword?: string;
  }) => void;
}) {
  const createMut = useCreateStudent();
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || '');

  const availableSections = useMemo(
    () => sections.filter((s) => s.classId === selectedClassId),
    [sections, selectedClassId],
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateStudentInput>({
    resolver: zodResolver(createStudentSchema),
    defaultValues: {
      admissionNo: '',
      fullName: '',
      gender: 'M',
      dob: '',
      guardianName: '',
      guardianPhone: '',
      address: '',
      familyId: '',
      admissionDate: new Date().toISOString().slice(0, 10),
      sessionId: currentSessionId || '',
      classId: classes[0]?.id || '',
      sectionId: '',
    },
  });

  useEffect(() => {
    if (open) reset();
  }, [open, reset]);

  async function onSubmit(values: CreateStudentInput) {
    const res = await createMut.mutateAsync(values);
    onCreated({
      name: values.fullName,
      admissionNo: values.admissionNo,
      email: res.loginEmail,
      tempPassword: res.temporaryPassword,
    });
  }

  return (
    <Modal open={open} title="Add New Student" onClose={onClose}>
      <form
        onSubmit={handleSubmit(onSubmit)}
        className="space-y-4 max-h-[75vh] overflow-y-auto px-1"
      >
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Admission Number"
            placeholder="P-14"
            required
            error={errors.admissionNo?.message}
            {...register('admissionNo')}
          />
          <Input
            label="Full Name"
            placeholder="Ayesha Khan"
            required
            error={errors.fullName?.message}
            {...register('fullName')}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="student-gender-select"
              className="mb-1 block text-sm font-medium text-ink"
            >
              Gender <span className="text-status-danger">*</span>
            </label>
            <select
              id="student-gender-select"
              className="block w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
              {...register('gender')}
            >
              <option value="M">Male</option>
              <option value="F">Female</option>
              <option value="O">Other</option>
            </select>
          </div>
          <Input
            label="Date of Birth"
            type="date"
            error={errors.dob?.message}
            {...register('dob')}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Guardian Name"
            placeholder="Imran Khan"
            required
            error={errors.guardianName?.message}
            {...register('guardianName')}
          />
          <Input
            label="Guardian Phone"
            placeholder="0300-1234567"
            required
            error={errors.guardianPhone?.message}
            {...register('guardianPhone')}
          />
        </div>

        <Input
          label="Address"
          placeholder="House 12, Street 3, Lahore"
          error={errors.address?.message}
          {...register('address')}
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Family ID (Optional)"
            placeholder="fam-khan"
            hint="Links siblings for sibling discounts"
            error={errors.familyId?.message}
            {...register('familyId')}
          />
          <Input
            label="Admission Date"
            type="date"
            error={errors.admissionDate?.message}
            {...register('admissionDate')}
          />
        </div>

        {/* Initial Enrollment Section */}
        {currentSessionId && (
          <div className="rounded-lg border border-border bg-surface-page p-3 space-y-3">
            <p className="text-xs font-semibold uppercase text-ink-muted">
              Enroll in Current Session
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="student-class-select"
                  className="mb-1 block text-xs font-medium text-ink"
                >
                  Class
                </label>
                <select
                  id="student-class-select"
                  className="block w-full rounded-md border border-border bg-surface px-3 py-1.5 text-xs text-ink"
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                >
                  <option value="">Select class</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="student-section-select"
                  className="mb-1 block text-xs font-medium text-ink"
                >
                  Section
                </label>
                <select
                  id="student-section-select"
                  className="block w-full rounded-md border border-border bg-surface px-3 py-1.5 text-xs text-ink"
                  {...register('sectionId')}
                >
                  <option value="">Select section</option>
                  {availableSections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.displayName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={createMut.isPending}>
            Create Student
          </Button>
        </div>
      </form>
    </Modal>
  );
}
