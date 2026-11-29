import type { ReactNode } from 'react';

type Variant = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

interface BadgeProps {
  variant?: Variant;
  children: ReactNode;
}

const variantClasses: Record<Variant, string> = {
  success: 'bg-green-100 text-status-success',
  warning: 'bg-yellow-100 text-status-warning',
  danger: 'bg-red-100 text-status-danger',
  info: 'bg-blue-100 text-status-info',
  neutral: 'bg-primary-soft text-primary',
};

export function Badge({ variant = 'neutral', children }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${variantClasses[variant]}`}
    >
      {children}
    </span>
  );
}
