import { type ButtonHTMLAttributes, type ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'danger-outline';
type Size = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  children: ReactNode;
}

const variantClasses: Record<Variant, string> = {
  primary: 'bg-primary text-white shadow-xs hover:bg-primary-800 active:bg-primary-900',
  secondary:
    'bg-white text-ink border border-border-strong shadow-xs hover:bg-surface-sunken active:bg-primary-50',
  ghost: 'text-primary hover:bg-primary-50 active:bg-primary-100',
  danger:
    'bg-status-danger text-white shadow-xs hover:bg-[#912017] active:bg-[#7A1A13] focus-visible:ring-status-danger',
  'danger-outline':
    'bg-white text-status-danger border border-status-danger/40 hover:bg-status-danger-soft focus-visible:ring-status-danger',
};

const sizeClasses: Record<Size, string> = {
  sm: 'h-8 px-3 text-small',
  md: 'h-10 px-4 text-body',
  lg: 'h-11 px-5 text-lead',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  children,
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled ?? loading}
      aria-busy={loading || undefined}
      className={[
        'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold transition-colors duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2',
        'disabled:pointer-events-none disabled:opacity-50',
        variantClasses[variant],
        sizeClasses[size],
        className,
      ].join(' ')}
      {...props}
    >
      {loading && <LoaderCircle className="animate-spin" size={16} aria-hidden="true" />}
      {children}
    </button>
  );
}
