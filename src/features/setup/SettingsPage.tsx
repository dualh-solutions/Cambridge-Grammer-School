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
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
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

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'profile', label: 'School Profile' },
    { id: 'grading', label: 'Grading Bands' },
    { id: 'fees', label: 'Fee Types' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">School Settings</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Manage school details, Cambridge grading bands, and fee types.
        </p>
      </div>

      {/* Tabs */}
      <div className="border-b border-border">
        <nav className="-mb-px flex gap-4 overflow-x-auto" aria-label="Settings tabs">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={[
                'whitespace-nowrap border-b-2 px-1 py-2.5 text-sm font-medium transition-colors',
                tab === t.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-ink-muted hover:border-border hover:text-ink',
              ].join(' ')}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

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
      <form
        onSubmit={handleSubmit((v) => saveMut.mutate(v))}
        className="space-y-4 rounded-lg border border-border bg-surface p-6 lg:col-span-2"
      >
        <h2 className="text-base font-semibold text-ink">School Details</h2>
        <Input label="School Name" required error={errors.name?.message} {...register('name')} />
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
            label="Default Fee Due Day"
            type="number"
            required
            hint="Day of month (1–28)"
            error={errors.dueDay?.message}
            {...register('dueDay', { valueAsNumber: true })}
          />
        </div>
        <div className="flex justify-end pt-2">
          <Button type="submit" loading={saveMut.isPending}>
            Save Profile
          </Button>
        </div>
      </form>

      <div className="space-y-4">
        <div className="rounded-lg border border-border bg-surface p-5">
          <h3 className="text-sm font-semibold text-ink">Active Academic Session</h3>
          <p className="mt-2 text-sm text-ink-muted">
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
            className="mt-3 inline-block text-xs font-medium text-primary hover:underline"
          >
            Manage sessions →
          </Link>
        </div>

        <div className="rounded-lg border border-border bg-surface p-5">
          <h3 className="text-sm font-semibold text-ink">School Logo</h3>
          <p className="mt-1 text-xs text-ink-muted">
            Uploaded to private Cloudflare R2 storage and displayed on reports & vouchers.
          </p>

          <div className="mt-4 flex items-center gap-4">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="School logo"
                className="h-16 w-16 object-contain rounded border border-border bg-surface-page p-1"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded border border-border bg-surface-page text-xs text-ink-muted">
                No Logo
              </div>
            )}

            <label className="cursor-pointer">
              <span className="inline-flex items-center rounded-md border border-border bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-page">
                {uploadingLogo ? 'Uploading...' : initial.logoKey ? 'Change Logo' : 'Upload Logo'}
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
        </div>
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
    <form
      onSubmit={handleSubmit((v) => saveMut.mutate(v.bands))}
      className="max-w-xl space-y-4 rounded-lg border border-border bg-surface p-6"
    >
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-ink">Cambridge Grading Bands</h2>
          <p className="text-xs text-ink-muted">
            Minimum percentage required for each letter grade (must include a 0% band).
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => reset({ bands: DEFAULT_GRADING_BANDS })}
        >
          Reset defaults
        </Button>
      </div>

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
          + Add Band
        </Button>
        <Button type="submit" loading={saveMut.isPending}>
          Save Grading Bands
        </Button>
      </div>
    </form>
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
          + Add Fee Type
        </Button>
      </div>

      {feeTypes.length === 0 ? (
        <EmptyState
          title="No fee types yet"
          description="Add fee types like Annual Fund, Exam Fee, Lab Fee, or Transport."
          action={{ label: '+ Add Fee Type', onClick: () => setModal({ open: true }) }}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="min-w-full divide-y divide-border text-sm">
            <thead className="bg-surface-page text-left text-xs font-medium uppercase text-ink-muted">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Frequency</th>
                <th className="px-4 py-3">Default Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {feeTypes.map((ft) => (
                <tr key={ft.id} className="hover:bg-surface-page/50">
                  <td className="px-4 py-3 font-medium text-ink">{ft.name}</td>
                  <td className="px-4 py-3 capitalize text-ink-muted">{ft.frequency}</td>
                  <td className="px-4 py-3 text-ink">{ft.defaultAmount.toLocaleString()}</td>
                  <td className="px-4 py-3">
                    <Badge variant={ft.active ? 'success' : 'neutral'}>
                      {ft.active ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setModal({ open: true, editing: ft })}
                      >
                        Edit
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => setConfirmDelete(ft)}>
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
