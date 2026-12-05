import { forwardRef, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { ChevronDown, CircleX } from 'lucide-react';

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  compact?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, error, hint, id, compact = false, className = '', required, children, ...props },
  ref,
) {
  const selectId = id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  return (
    <div className={className}>
      {label && (
        <label htmlFor={selectId} className="mb-1.5 block text-small font-semibold text-ink">
          {label}
          {required && (
            <span className="ml-0.5 text-status-danger" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div className="relative">
        <select
          id={selectId}
          ref={ref}
          required={required}
          aria-invalid={error ? true : undefined}
          className={[
            'w-full appearance-none rounded-md border bg-white pl-3 pr-9 text-ink shadow-xs transition',
            'hover:border-ink-subtle focus:outline-none focus:ring-4',
            'disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-subtle',
            compact ? 'h-9 text-small' : 'h-10 text-body',
            error
              ? 'border-status-danger focus:border-status-danger focus:ring-status-danger-soft'
              : 'border-border-strong focus:border-primary-500 focus:ring-primary-100',
          ].join(' ')}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          size={16}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted"
          aria-hidden="true"
        />
      </div>
      {hint && !error && <p className="mt-1.5 text-small text-ink-muted">{hint}</p>}
      {error && (
        <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-small text-status-danger">
          <CircleX size={14} className="shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
});

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, hint, id, className = '', required, ...props },
  ref,
) {
  const areaId = id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  return (
    <div className={className}>
      {label && (
        <label htmlFor={areaId} className="mb-1.5 block text-small font-semibold text-ink">
          {label}
          {required && (
            <span className="ml-0.5 text-status-danger" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <textarea
        id={areaId}
        ref={ref}
        required={required}
        aria-invalid={error ? true : undefined}
        className={[
          'min-h-[96px] w-full resize-y rounded-md border bg-white px-3 py-2.5 text-body text-ink shadow-xs transition',
          'placeholder:text-ink-subtle hover:border-ink-subtle focus:outline-none focus:ring-4',
          'disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-subtle',
          error
            ? 'border-status-danger focus:border-status-danger focus:ring-status-danger-soft'
            : 'border-border-strong focus:border-primary-500 focus:ring-primary-100',
        ].join(' ')}
        {...props}
      />
      {hint && !error && <p className="mt-1.5 text-small text-ink-muted">{hint}</p>}
      {error && (
        <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-small text-status-danger">
          <CircleX size={14} className="shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
});

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  'aria-label'?: string;
}

export function Switch({
  checked,
  onChange,
  disabled = false,
  label,
  'aria-label': ariaLabel,
}: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel ?? label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={[
        'inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2',
        'disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-primary' : 'bg-border-strong',
      ].join(' ')}
    >
      <span
        className={`h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 ${
          checked ? 'translate-x-[22px]' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}
