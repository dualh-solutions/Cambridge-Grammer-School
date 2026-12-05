import { useEffect, useState, type ReactNode } from 'react';
import { CircleCheck, CircleX, Info, X } from 'lucide-react';
import { listeners, type ToastMessage } from '../../lib/toast';

const iconMap: Record<ToastMessage['variant'], ReactNode> = {
  success: <CircleCheck size={18} className="shrink-0 text-status-success" aria-hidden="true" />,
  error: <CircleX size={18} className="shrink-0 text-status-danger" aria-hidden="true" />,
  info: <Info size={18} className="shrink-0 text-status-info" aria-hidden="true" />,
};

const barMap: Record<ToastMessage['variant'], string> = {
  success: 'bg-status-success',
  error: 'bg-status-danger',
  info: 'bg-status-info',
};

export function ToastContainer() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const listener = (msg: ToastMessage) => {
      setToasts((prev) => [...prev, msg]);
      setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== msg.id)), 4000);
    };
    listeners.push(listener);
    return () => {
      listeners.splice(listeners.indexOf(listener), 1);
    };
  }, []);

  function dismiss(id: string) {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed inset-x-3 top-3 z-[60] flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:top-4 sm:w-[360px] print:hidden"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.variant === 'error' ? 'alert' : 'status'}
          className="relative flex items-start gap-3 overflow-hidden rounded-lg border border-border bg-white p-3.5 pl-4 shadow-pop animate-toast-in"
        >
          <span
            className={`absolute inset-y-0 left-0 w-1 ${barMap[t.variant]}`}
            aria-hidden="true"
          />
          {iconMap[t.variant]}
          <span className="flex-1 text-small font-semibold text-ink">{t.message}</span>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 text-ink-subtle hover:bg-surface-sunken hover:text-ink"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
