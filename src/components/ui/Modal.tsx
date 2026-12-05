import { useEffect, type ReactNode } from 'react';
import { Info, TriangleAlert, X } from 'lucide-react';
import { Button } from './Button';

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const sizeClasses: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-3xl',
};

export function Modal({ open, title, onClose, children, footer, size = 'md' }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-primary-950/50 p-0 backdrop-blur-[2px] animate-fade-in sm:items-center sm:p-4 print:bg-transparent print:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${sizeClasses[size]} max-h-[92dvh] overflow-y-auto rounded-t-xl rounded-b-none border border-border bg-white shadow-pop animate-sheet-in sm:rounded-xl sm:animate-modal-in print:max-h-none print:animate-none print:transform-none print:border-0 print:shadow-none`}
      >
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-border-strong sm:hidden print:hidden" />
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4 print:hidden">
          <h2 id="modal-title" className="text-h2 text-ink">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="px-5 py-5">{children}</div>
        {footer && (
          <div className="flex flex-col-reverse gap-2 rounded-b-xl border-t border-border bg-surface-sunken/60 px-5 py-4 sm:flex-row sm:justify-end print:hidden">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  confirmVariant?: 'primary' | 'danger';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  confirmVariant = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const isDanger = confirmVariant === 'danger';

  return (
    <Modal
      open={open}
      title={title}
      size="sm"
      onClose={onCancel}
      footer={
        <>
          <Button
            variant="secondary"
            className="w-full sm:w-auto"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            variant={confirmVariant}
            className="w-full sm:w-auto"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col items-center text-center">
        <div
          className={`mb-3 grid h-14 w-14 place-items-center rounded-full ${
            isDanger ? 'bg-status-danger-soft text-status-danger' : 'bg-primary-50 text-primary'
          }`}
        >
          {isDanger ? (
            <TriangleAlert size={24} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Info size={24} strokeWidth={1.75} aria-hidden="true" />
          )}
        </div>
        <p className="text-body text-ink-muted">{message}</p>
      </div>
    </Modal>
  );
}
