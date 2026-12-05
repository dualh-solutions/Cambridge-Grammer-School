import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  feeTypeSchema,
  gradingSettingsSchema,
  schoolSettingsSchema,
  type FeeTypeFormValues,
  type GradingSettingsFormValues,
  type SchoolSettingsFormValues,
} from '@shared/schemas/setup';
import type { FeeType } from '@shared/types';
import { ArrowRight, Award, Building2, Plus, Receipt, RotateCcw, Upload } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardBody, CardHeader, Money, PageHeader } from '../../components/ui/Card';
import { TableWrapper, Tabs, TBody, TD, TH, THead, TR } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { SkeletonRows } from '../../components/ui/Skeleton';
import { EmptyState, ErrorState } from '../../components/ui/States';
import { DEFAULT_GRADING_BANDS } from './setupApi';
import { getDownloadUrl } from '../people/peopleApi';
import { useUploadSchoolLogo } from '../people/usePeopleQueries';
import {
  useDeleteFeeType,
  useFeeTypes,
  useGradingSettings,
  useSaveFeeType,
  useSaveGradingSettings,
  useSaveSchoolSettings,
  useSchoolSettings,
  useSessions,
} from './useSetupQueries';

type SettingsTab = 'profile' | 'grading' | 'fees';

export function SettingsPage() {
  const [tab, setTab] = useState<SettingsTab>('profile');

  const schoolQuery = useSchoolSettings();
  const gradingQuery = useGradingSettings();
  const feeTypesQuery = useFeeTypes();
  const sessionsQuery = useSessions();

  if (schoolQuery.isLoading || gradingQuery.isLoading || feeTypesQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 rounded bg-border/60" />
        <SkeletonRows rows={6} />
      </div>
    );
  }

  if (schoolQuery.isError || gradingQuery.isError || feeTypesQuery.isError) {
    const error = schoolQuery.error ?? gradingQuery.error ?? feeTypesQuery.error;
    return (
      <ErrorState
        message="Could not load school settings."
        code={error instanceof Error ? error.message : String(error ?? '')}
        onRetry={() => {
          void schoolQuery.refetch();
          void gradingQuery.refetch();
          void feeTypesQuery.refetch();
        }}
      />
    );
  }

  const currentSession = (sessionsQuery.data ?? []).find((s) => s.isCurrent);

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
    { id: 'profile', label: 'School profile', icon: <Building2 className="h-4 w-4" /> },
    { id: 'grading', label: 'Grading bands', icon: <Award className="h-4 w-4" /> },
    { id: 'fees', label: 'Fee types', icon: <Receipt className="h-4 w-4" /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="School settings"
        description="Manage school details, Cambridge grading bands, and fee types."
      />

      <Tabs tabs={tabs} active={tab} onChange={setTab} aria-label="Settings tabs" />

      {tab === 'profile' && schoolQuery.data && (
        <SchoolProfileTab
          initial={schoolQuery.data}
          currentSessionName={currentSession?.name ?? null}
        />
      )}

      {tab === 'grading' && gradingQuery.data && (
        <GradingBandsTab initialBands={gradingQuery.data.bands} />
      )}

      {tab === 'fees' && <FeeTypesTab feeTypes={feeTypesQuery.data ?? []} />}
    </div>
  );
}

function SchoolProfileTab({
  initial,
  currentSessionName,
}: {
  initial: {
    name: string;
    address: string;
    phone: string;
    currency: string;
    dueDay: number;
    logoKey?: string | null;
  };
  currentSessionName: string | null;
}) {
  const saveMut = useSaveSchoolSettings();
  const uploadLogoMut = useUploadSchoolLogo();
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    if (initial.logoKey) {
      getDownloadUrl(initial.logoKey)
        .then((url) => setLogoUrl(url))
        .catch(() => setLogoUrl(null));
    } else {
      setLogoUrl(null);
    }
  }, [initial.logoKey]);

  async function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingLogo(true);
      await uploadLogoMut.mutateAsync(file);
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  }
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SchoolSettingsFormValues>({
    resolver: zodResolver(schoolSettingsSchema),
    defaultValues: initial,
  });

  useEffect(() => {
    reset(initial);
  }, [initial, reset]);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader
          title="School details"
          description="Shown on vouchers, receipts, and report cards."
        />
        <CardBody>
          <form onSubmit={handleSubmit((v) => saveMut.mutate(v))} className="space-y-4">
            <Input
              label="School name"
              required
              error={errors.name?.message}
              {...register('name')}
            />
            <Input label="Address" error={errors.address?.message} {...register('address')} />
            <div className="grid gap-4 sm:grid-cols-3">
              <Input label="Phone" error={errors.phone?.message} {...register('phone')} />
              <Input
                label="Currency"
                required
                error={errors.currency?.message}
                {...register('currency')}
              />
              <Input
                label="Default fee due day"
                type="number"
                required
                hint="Day of month (1–28)"
                error={errors.dueDay?.message}
                {...register('dueDay', { valueAsNumber: true })}
              />
            </div>
            <div className="flex justify-end pt-2">
              <Button type="submit" loading={saveMut.isPending}>
                Save profile
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <div className="space-y-4">
        <Card>
          <CardHeader title="Active academic session" />
          <CardBody>
            <p className="text-sm text-ink-muted">
              {currentSessionName ? (
                <>
                  Current session: <strong className="text-ink">{currentSessionName}</strong>
                </>
              ) : (
                'No current session selected yet.'
              )}
            </p>
            <Link
              to="/admin/classes"
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Manage sessions
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="School logo"
            description="Uploaded to private Cloudflare R2 storage and displayed on reports & vouchers."
          />
          <CardBody>
            <div className="flex items-center gap-4">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt="School logo"
                  className="h-16 w-16 rounded-lg border border-border bg-surface-page object-contain p-1"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-border bg-surface-page text-xs text-ink-muted">
                  No logo
                </div>
              )}

              <label className="cursor-pointer">
                <span className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-page">
                  <Upload className="h-3.5 w-3.5" />
                  {uploadingLogo ? 'Uploading...' : initial.logoKey ? 'Change logo' : 'Upload logo'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingLogo}
                  className="hidden"
                  onChange={handleLogoChange}
                />
              </label>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function GradingBandsTab({
  initialBands,
}: {
  initialBands: Array<{ min: number; grade: string }>;
}) {
  const saveMut = useSaveGradingSettings();
  const sortedInitial = useMemo(
    () => [...initialBands].sort((a, b) => b.min - a.min),
    [initialBands],
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<GradingSettingsFormValues>({
    resolver: zodResolver(gradingSettingsSchema),
    defaultValues: { bands: sortedInitial },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'bands' });

  useEffect(() => {
    reset({ bands: sortedInitial });
  }, [sortedInitial, reset]);

  return (
    <Card className="max-w-xl">
      <CardHeader
        title="Cambridge grading bands"
        description="Minimum percentage required for each letter grade (must include a 0% band)."
        actions={
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => reset({ bands: DEFAULT_GRADING_BANDS })}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset defaults
          </Button>
        }
      />
      <CardBody>
        <form onSubmit={handleSubmit((v) => saveMut.mutate(v.bands))} className="space-y-4">
          <div className="space-y-2">
            <div className="flex gap-3 text-xs font-medium text-ink-muted">
              <span className="w-32">Min %</span>
              <span className="flex-1">Grade Label</span>
              <span className="w-12" />
            </div>
            {fields.map((field, index) => (
              <div key={field.id} className="flex items-start gap-3">
                <div className="w-32">
                  <input
                    type="number"
                    aria-label={`Band ${index + 1} minimum percentage`}
                    className="block w-full rounded-md border border-border px-3 py-2 text-sm text-ink focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-primary"
                    {...register(`bands.${index}.min`, { valueAsNumber: true })}
                  />
                  {errors.bands?.[index]?.min?.message && (
                    <p className="mt-1 text-xs text-status-danger">
                      {errors.bands[index]?.min?.message}
                    </p>
                  )}
                </div>
                <div className="flex-1">
                  <input
                    type="text"
                    aria-label={`Band ${index + 1} grade label`}
                    className="block w-full rounded-md border border-border px-3 py-2 text-sm text-ink focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-primary"
                    {...register(`bands.${index}.grade`)}
                  />
                  {errors.bands?.[index]?.grade?.message && (
                    <p className="mt-1 text-xs text-status-danger">
                      {errors.bands[index]?.grade?.message}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => remove(index)}
                  disabled={fields.length <= 1}
                  className="mt-2.5 w-12 text-xs text-status-danger hover:underline disabled:opacity-40"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          {errors.bands?.message && (
            <p role="alert" className="text-xs text-status-danger">
              {errors.bands.message}
            </p>
          )}
          {errors.bands?.root?.message && (
            <p role="alert" className="text-xs text-status-danger">
              {errors.bands.root.message}
            </p>
          )}

          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => append({ min: 0, grade: '' })}
            >
              <Plus className="h-4 w-4" />
              Add band
            </Button>
            <Button type="submit" loading={saveMut.isPending}>
              Save grading bands
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

function FeeTypesTab({ feeTypes }: { feeTypes: FeeType[] }) {
  const [modal, setModal] = useState<{ open: boolean; editing?: FeeType }>({ open: false });
  const [confirmDelete, setConfirmDelete] = useState<FeeType | null>(null);
  const deleteMut = useDeleteFeeType();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-muted">
          Standard charges used when building class fee structures.
        </p>
        <Button size="sm" onClick={() => setModal({ open: true })}>
          <Plus className="h-4 w-4" />
          Add fee type
        </Button>
      </div>

      {feeTypes.length === 0 ? (
        <EmptyState
          title="No fee types yet"
          description="Add fee types like Annual Fund, Exam Fee, Lab Fee, or Transport."
          action={{ label: 'Add fee type', onClick: () => setModal({ open: true }) }}
        />
      ) : (
        <TableWrapper>
          <THead>
            <tr>
              <TH>Name</TH>
              <TH>Frequency</TH>
              <TH align="right">Default amount</TH>
              <TH>Status</TH>
              <TH align="right">Actions</TH>
            </tr>
          </THead>
          <TBody>
            {feeTypes.map((ft) => (
              <TR key={ft.id}>
                <TD className="font-medium text-ink">{ft.name}</TD>
                <TD className="capitalize text-ink-muted">{ft.frequency}</TD>
                <TD align="right" numeric className="text-ink">
                  <Money value={ft.defaultAmount} />
                </TD>
                <TD>
                  <Badge variant={ft.active ? 'success' : 'neutral'} dot>
                    {ft.active ? 'Active' : 'Inactive'}
                  </Badge>
                </TD>
                <TD align="right">
                  <div className="inline-flex items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setModal({ open: true, editing: ft })}
                    >
                      Edit
                    </Button>
                    <Button variant="danger-outline" size="sm" onClick={() => setConfirmDelete(ft)}>
                      Delete
                    </Button>
                  </div>
                </TD>
              </TR>
            ))}
          </TBody>
        </TableWrapper>
      )}

      <FeeTypeModal
        open={modal.open}
        editing={modal.editing}
        onClose={() => setModal({ open: false })}
      />

      {confirmDelete && (
        <ConfirmDialog
          open
          title={`Delete ${confirmDelete.name}?`}
          message="This removes the fee type from the catalogue."
          confirmLabel="Delete"
          confirmVariant="danger"
          onConfirm={() => {
            deleteMut.mutate(confirmDelete.id);
            setConfirmDelete(null);
          }}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}

function FeeTypeModal({
  open,
  editing,
  onClose,
}: {
  open: boolean;
  editing?: FeeType;
  onClose: () => void;
}) {
  const saveMut = useSaveFeeType();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FeeTypeFormValues>({
    resolver: zodResolver(feeTypeSchema),
    defaultValues: { name: '', frequency: 'yearly', defaultAmount: 0, active: true },
  });

  useEffect(() => {
    if (open) {
      reset(
        editing
          ? {
              name: editing.name,
              frequency: editing.frequency,
              defaultAmount: editing.defaultAmount,
              active: editing.active,
            }
          : { name: '', frequency: 'yearly', defaultAmount: 0, active: true },
      );
    }
  }, [open, editing, reset]);

  function onSubmit(values: FeeTypeFormValues) {
    saveMut.mutate({ values, existingId: editing?.id }, { onSuccess: () => onClose() });
  }

  return (
    <Modal open={open} title={editing ? 'Edit Fee Type' : 'Add Fee Type'} onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          label="Name"
          placeholder="Annual Fund"
          required
          error={errors.name?.message}
          {...register('name')}
        />
        <div>
          <label htmlFor="ft-freq" className="mb-1 block text-sm font-medium text-ink">
            Frequency
          </label>
          <select
            id="ft-freq"
            className="block w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink"
            {...register('frequency')}
          >
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
            <option value="one-time">One-time</option>
          </select>
        </div>
        <Input
          label="Default Amount"
          type="number"
          required
          error={errors.defaultAmount?.message}
          {...register('defaultAmount', { valueAsNumber: true })}
        />
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" className="rounded border-border" {...register('active')} />
          Active
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saveMut.isPending}>
            Save Fee Type
          </Button>
        </div>
      </form>
    </Modal>
  );
}
