import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { CircleX } from 'lucide-react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  leadingIcon?: ReactNode;
  trailingAction?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, id, className = '', required, leadingIcon, trailingAction, ...props },
  ref,
) {
  const inputId = id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  return (
    <div className={className}>
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-small font-semibold text-ink">
          {label}
          {required && (
            <span className="ml-0.5 text-status-danger" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div className="relative">
        {leadingIcon && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle"
          >
            {leadingIcon}
          </span>
        )}
        <input
          id={inputId}
          ref={ref}
          required={required}
          aria-describedby={
            error && inputId ? `${inputId}-error` : hint && inputId ? `${inputId}-hint` : undefined
          }
          aria-invalid={error ? true : undefined}
          className={[
            'h-10 w-full rounded-md border bg-white px-3 text-body text-ink shadow-xs transition',
            'placeholder:text-ink-subtle hover:border-ink-subtle',
            'focus:outline-none focus:ring-4',
            'disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-subtle',
            leadingIcon ? 'pl-9' : '',
            trailingAction ? 'pr-10' : '',
            error
              ? 'border-status-danger focus:border-status-danger focus:ring-status-danger-soft'
              : 'border-border-strong focus:border-primary-500 focus:ring-primary-100',
          ]
            .filter(Boolean)
            .join(' ')}
          {...props}
        />
        {trailingAction && (
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2">{trailingAction}</div>
        )}
      </div>
      {hint && !error && (
        <p
          id={inputId ? `${inputId}-hint` : undefined}
          className="mt-1.5 text-small text-ink-muted"
        >
          {hint}
        </p>
      )}
      {error && (
        <p
          id={inputId ? `${inputId}-error` : undefined}
          role="alert"
          className="mt-1.5 flex items-center gap-1.5 text-small text-status-danger"
        >
          <CircleX size={14} className="shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
});
