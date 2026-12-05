import type { ReactNode } from 'react';

type Variant = 'success' | 'warning' | 'danger' | 'info' | 'brand' | 'neutral';

interface BadgeProps {
  variant?: Variant;
  dot?: boolean;
  children: ReactNode;
}

const variantClasses: Record<Variant, string> = {
  success: 'bg-status-success-soft text-status-success ring-status-success-line',
  warning: 'bg-status-warning-soft text-status-warning ring-status-warning-line',
  danger: 'bg-status-danger-soft text-status-danger ring-status-danger-line',
  info: 'bg-status-info-soft text-status-info ring-status-info-line',
  brand: 'bg-primary-50 text-primary-700 ring-primary-100',
  neutral: 'bg-surface-sunken text-ink-muted ring-border',
};

export function Badge({ variant = 'neutral', dot = false, children }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-caption font-semibold ring-1 ring-inset ${variantClasses[variant]}`}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}
