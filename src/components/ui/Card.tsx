import type { ReactNode } from 'react';
import { GraduationCap } from 'lucide-react';

type CardVariant = 'default' | 'flat' | 'interactive' | 'tinted' | 'danger-zone';

const cardVariants: Record<CardVariant, string> = {
  default: 'rounded-lg border border-border bg-white shadow-card',
  flat: 'rounded-lg border border-border bg-white',
  interactive:
    'rounded-lg border border-border bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lift focus-within:ring-2 focus-within:ring-primary-500',
  tinted: 'rounded-lg border border-primary-100 bg-primary-50',
  'danger-zone': 'rounded-lg border border-status-danger-line bg-status-danger-soft/40',
};

export function Card({
  variant = 'default',
  className = '',
  children,
}: {
  variant?: CardVariant;
  className?: string;
  children: ReactNode;
}) {
  return <div className={`${cardVariants[variant]} ${className}`}>{children}</div>;
}

export function CardHeader({
  title,
  description,
  actions,
  className = '',
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-5 ${className}`}
    >
      <div>
        <h2 className="text-h2 text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-small text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={`p-4 sm:p-5 ${className}`}>{children}</div>;
}

export function CardFooter({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`rounded-b-lg border-t border-border bg-surface-sunken/60 px-4 py-3 sm:px-5 ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-2xl font-semibold text-ink sm:text-h1">{title}</h1>
        {description && <p className="mt-1 max-w-prose text-body text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

type Tone = 'brand' | 'success' | 'warning' | 'danger' | 'info';

const chipTones: Record<Tone, string> = {
  brand: 'bg-primary-50 text-primary',
  success: 'bg-status-success-soft text-status-success',
  warning: 'bg-status-warning-soft text-status-warning',
  danger: 'bg-status-danger-soft text-status-danger',
  info: 'bg-status-info-soft text-status-info',
};

const barTones: Record<Tone, string> = {
  brand: 'bg-primary',
  success: 'bg-status-success',
  warning: 'bg-status-warning',
  danger: 'bg-status-danger',
  info: 'bg-status-info',
};

export function ProgressBar({
  value,
  tone = 'brand',
  className = '',
}: {
  value: number;
  tone?: Tone;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`h-2 w-full overflow-hidden rounded-full bg-surface-sunken ${className}`}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-700 ease-out ${barTones[tone]}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export function StatCard({
  label,
  value,
  subtitle,
  icon,
  tone = 'brand',
  progress,
  progressTone,
  className = '',
}: {
  label: string;
  value: ReactNode;
  subtitle?: ReactNode;
  icon: ReactNode;
  tone?: Tone;
  progress?: number;
  progressTone?: Tone;
  className?: string;
}) {
  return (
    <div
      className={`rounded-lg border border-border bg-white p-5 shadow-card transition hover:border-primary-200 ${className}`}
    >
      <div className="flex items-start justify-between">
        <div className={`grid h-10 w-10 place-items-center rounded-md ${chipTones[tone]}`}>
          {icon}
        </div>
      </div>
      <p className="mt-3 text-small font-medium text-ink-muted">{label}</p>
      <p className="mt-1 text-stat tabular-nums text-ink">{value}</p>
      {typeof progress === 'number' && (
        <ProgressBar value={progress} tone={progressTone ?? tone} className="mt-3" />
      )}
      {subtitle && <div className="mt-2 text-small text-ink-muted">{subtitle}</div>}
    </div>
  );
}

export function Avatar({
  name,
  size = 32,
  ringOnNavy = false,
  className = '',
}: {
  name: string;
  size?: 28 | 32 | 40 | 64;
  ringOnNavy?: boolean;
  className?: string;
}) {
  const initials = (name || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const sizeMap: Record<28 | 32 | 40 | 64, string> = {
    28: 'h-7 w-7 text-[11px]',
    32: 'h-8 w-8 text-caption',
    40: 'h-10 w-10 text-small',
    64: 'h-16 w-16 text-h2',
  };

  return (
    <span
      aria-hidden="true"
      className={[
        'inline-flex shrink-0 items-center justify-center rounded-full bg-primary-100 font-semibold text-primary-800',
        sizeMap[size],
        ringOnNavy ? 'ring-2 ring-accent-300 ring-offset-2 ring-offset-primary-900' : '',
        className,
      ].join(' ')}
    >
      {initials || 'U'}
    </span>
  );
}

export function BrandMark({
  logoUrl,
  name = 'Cambridge',
}: {
  logoUrl?: string | null;
  name?: string;
}) {
  if (logoUrl) {
    return (
      <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-md bg-white p-0.5 shadow-xs">
        <img src={logoUrl} alt={name} className="h-full w-full object-contain" />
      </span>
    );
  }
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-white/15 text-accent-300 ring-1 ring-white/20">
      <GraduationCap size={20} strokeWidth={1.75} aria-hidden="true" />
    </span>
  );
}

export function Money({ value, className = '' }: { value: number; className?: string }) {
  const n = Math.round(value);
  const absFormatted = Math.abs(n).toLocaleString();
  return (
    <span className={`tabular-nums ${className}`}>
      {n < 0 && '-'}
      <span className="mr-1 text-[0.7em] font-semibold text-ink-muted">PKR</span>
      {absFormatted}
    </span>
  );
}
