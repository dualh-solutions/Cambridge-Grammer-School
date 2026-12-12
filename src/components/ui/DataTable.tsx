import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function TableWrapper({
  maxHeight = false,
  children,
}: {
  maxHeight?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-white shadow-card">
      <div
        className={`scroll-thin overflow-x-auto ${maxHeight ? 'max-h-[70vh] overflow-y-auto' : ''}`}
      >
        <table className="min-w-full border-separate border-spacing-0 text-body">{children}</table>
      </div>
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return <thead className="sticky top-0 z-10 bg-surface-sunken">{children}</thead>;
}

export function TH({
  align = 'left',
  className = '',
  children,
}: {
  align?: 'left' | 'right' | 'center';
  className?: string;
  children: ReactNode;
}) {
  const alignCls =
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';
  return (
    <th
      className={`whitespace-nowrap border-b border-border px-4 py-3 text-caption font-semibold text-ink-muted ${alignCls} ${className}`}
    >
      {children}
    </th>
  );
}

export function TBody({ children }: { children: ReactNode }) {
  return <tbody className="[&>tr:last-child>td]:border-b-0">{children}</tbody>;
}

export function TR({
  tone = 'default',
  className = '',
  children,
}: {
  tone?: 'default' | 'selected' | 'warning';
  className?: string;
  children: ReactNode;
}) {
  const toneCls =
    tone === 'selected'
      ? 'bg-primary-50'
      : tone === 'warning'
        ? 'bg-status-warning-soft/40'
        : 'transition-colors hover:bg-primary-50/50';
  return <tr className={`${toneCls} ${className}`}>{children}</tr>;
}

export function TD({
  align = 'left',
  numeric = false,
  className = '',
  children,
}: {
  align?: 'left' | 'right' | 'center';
  numeric?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const alignCls =
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';
  return (
    <td
      className={`border-b border-border px-4 py-3 ${alignCls} ${numeric ? 'tabular-nums' : ''} ${className}`}
    >
      {children}
    </td>
  );
}

export interface TabOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  ariaLabel = 'Tabs',
}: {
  tabs: ReadonlyArray<TabOption<T>>;
  active: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div className="border-b border-border">
      <nav
        role="tablist"
        aria-label={ariaLabel}
        className="scroll-thin -mb-px flex gap-1 overflow-x-auto"
      >
        {tabs.map((t) => {
          const isActive = active === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(t.id)}
              className={[
                'relative whitespace-nowrap rounded-t-md px-3.5 py-2.5 text-body font-semibold transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                isActive
                  ? 'text-primary after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary'
                  : 'text-ink-muted hover:text-ink',
              ].join(' ')}
            >
              {t.label}
              {typeof t.count === 'number' && (
                <span className="ml-2 rounded-full bg-surface-sunken px-1.5 py-0.5 text-caption tabular-nums text-ink-muted">
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel = 'Options',
}: {
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap gap-1 rounded-md bg-surface-sunken p-1"
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={[
              'rounded-sm px-3 py-1.5 text-small font-semibold transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
              active ? 'bg-white text-primary shadow-xs' : 'text-ink-muted hover:text-ink',
            ].join(' ')}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-2.5 text-xs text-ink-muted">
      <span className="tabular-nums">
        Showing <strong className="text-ink">{start}</strong>–
        <strong className="text-ink">{end}</strong> of <strong className="text-ink">{total}</strong>
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-surface px-2.5 font-medium text-ink transition-colors hover:bg-surface-page disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>
        <span className="tabular-nums text-ink">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-surface px-2.5 font-medium text-ink transition-colors hover:bg-surface-page disabled:opacity-40"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
