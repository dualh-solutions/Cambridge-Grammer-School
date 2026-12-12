import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createStudentSchema, type CreateStudentInput } from '@shared/schemas/people';
import { ArrowRight, Plus, Printer, Search, Upload } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Avatar, Card, CardBody, PageHeader } from '../../components/ui/Card';
import { Pagination, TableWrapper, TBody, TD, TH, THead, TR } from '../../components/ui/DataTable';
import { Select } from '../../components/ui/FormControls';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { useClasses, useSections, useSessions } from '../setup/useSetupQueries';
import { StudentImportWizard } from './StudentImportWizard';
import { useCreateStudent, useStudents } from './usePeopleQueries';

export function StudentsPage() {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('active');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 25;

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

  useEffect(() => {
    setPage(1);
  }, [search, classFilter, sectionFilter, statusFilter]);

  const pagedStudents = useMemo(
    () => students.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [students, page],
  );

  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c.name])), [classes]);
  const sectionMap = useMemo(() => new Map(sections.map((s) => [s.id, s.displayName])), [sections]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Students"
        description="Manage student records, enrollments, credentials, and uploaded documents."
        actions={
          <>
            <Button variant="secondary" onClick={() => setImportWizardOpen(true)}>
              <Upload className="h-4 w-4" />
              Import students
            </Button>
            <Button onClick={() => setCreateModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Add student
            </Button>
          </>
        }
      />

      {/* Filter Bar */}
      <Card>
        <CardBody className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            id="search-student"
            label="Search"
            placeholder="Name, admission no, phone..."
            leadingIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <Select
            id="filter-class"
            label="Class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
          >
            <option value="all">All classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>

          <Select
            id="filter-section"
            label="Section"
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
          >
            <option value="all">All sections</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.displayName}
              </option>
            ))}
          </Select>

          <Select
            id="filter-status"
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="withdrawn">Withdrawn</option>
            <option value="graduated">Graduated</option>
          </Select>
        </CardBody>
      </Card>

      {/* Table / Mobile Cards */}
      {studentsQuery.isLoading ? (
        <TableSkeleton rows={8} />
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
              : { label: 'Add student', onClick: () => setCreateModalOpen(true) }
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block">
            <TableWrapper>
              <THead>
                <tr>
                  <TH>Admission no.</TH>
                  <TH>Student</TH>
                  <TH>Class & section</TH>
                  <TH>Guardian</TH>
                  <TH>Family ID</TH>
                  <TH>Status</TH>
                  <TH align="right">Actions</TH>
                </tr>
              </THead>
              <TBody>
                {pagedStudents.map((s) => {
                  const classSectionLabel = s.currentSectionId
                    ? sectionMap.get(s.currentSectionId) ||
                      classMap.get(s.currentClassId || '') ||
                      'Enrolled'
                    : null;
                  return (
                    <TR key={s.id}>
                      <TD className="font-mono text-xs font-medium text-ink">
                        <Link
                          to={`/admin/students/${s.id}`}
                          className="text-primary hover:underline"
                        >
                          {s.admissionNo}
                        </Link>
                      </TD>
                      <TD>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={s.fullName} size={32} />
                          <div>
                            <p className="font-medium text-ink">{s.fullName}</p>
                            <p className="text-xs text-ink-muted">{s.loginEmail}</p>
                          </div>
                        </div>
                      </TD>
                      <TD>
                        {classSectionLabel ? (
                          <Badge variant="info">{classSectionLabel}</Badge>
                        ) : (
                          <span className="text-xs text-ink-muted">Not enrolled</span>
                        )}
                      </TD>
                      <TD>
                        <p className="text-ink">{s.guardianName}</p>
                        <p className="text-xs tabular-nums text-ink-muted">{s.guardianPhone}</p>
                      </TD>
                      <TD className="font-mono text-xs text-ink-muted">{s.familyId || '—'}</TD>
                      <TD>
                        <Badge
                          variant={
                            s.status === 'active'
                              ? 'success'
                              : s.status === 'withdrawn'
                                ? 'danger'
                                : 'neutral'
                          }
                          dot
                        >
                          {s.status}
                        </Badge>
                      </TD>
                      <TD align="right">
                        <Link
                          to={`/admin/students/${s.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-page"
                        >
                          View details
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </TableWrapper>
          </div>

          {/* Mobile stacked cards */}
          <div className="space-y-3 md:hidden">
            {pagedStudents.map((s) => {
              const classSectionLabel = s.currentSectionId
                ? sectionMap.get(s.currentSectionId) ||
                  classMap.get(s.currentClassId || '') ||
                  'Enrolled'
                : null;
              return (
                <Card key={s.id}>
                  <CardBody className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={s.fullName} size={32} />
                        <div>
                          <Link
                            to={`/admin/students/${s.id}`}
                            className="font-medium text-ink hover:text-primary"
                          >
                            {s.fullName}
                          </Link>
                          <p className="font-mono text-xs text-ink-muted">{s.admissionNo}</p>
                        </div>
                      </div>
                      <Badge
                        variant={
                          s.status === 'active'
                            ? 'success'
                            : s.status === 'withdrawn'
                              ? 'danger'
                              : 'neutral'
                        }
                        dot
                      >
                        {s.status}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                      <span>
                        {classSectionLabel ?? 'Not enrolled'} · {s.guardianName}
                      </span>
                      <Link
                        to={`/admin/students/${s.id}`}
                        className="inline-flex items-center gap-1 font-medium text-primary"
                      >
                        View details <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </CardBody>
                </Card>
              );
            })}
          </div>

          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={students.length}
            onPageChange={setPage}
          />
        </>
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
                <Printer className="h-4 w-4" />
                Print credential slip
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
