import { Inbox, TriangleAlert } from 'lucide-react';
import { Button } from './Button';

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border-strong bg-white px-6 py-12 text-center">
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-primary-50 text-primary">
        <Inbox size={24} strokeWidth={1.75} aria-hidden="true" />
      </div>
      <p className="text-h3 text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-small text-ink-muted">{description}</p>}
      {action && (
        <Button size="sm" className="mt-4" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  code?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Could not load data',
  message,
  code,
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-status-danger-line bg-status-danger-soft/50 px-6 py-12 text-center">
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-status-danger-soft text-status-danger">
        <TriangleAlert size={24} strokeWidth={1.75} aria-hidden="true" />
      </div>
      <p className="text-h3 text-ink">{title}</p>
      <p className="mt-1 max-w-sm text-small text-ink-muted">{message}</p>
      {code && (
        <div className="mt-3 max-w-lg overflow-x-auto rounded-md border border-status-danger-line bg-white px-3 py-2 text-left font-mono text-caption text-status-danger">
          {code}
        </div>
      )}
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
