import { useEffect, useState, type ReactNode } from 'react';
import { listeners, type ToastMessage } from '../../lib/toast';

const iconMap: Record<ToastMessage['variant'], ReactNode> = {
  success: (
    <svg
      className="h-4 w-4 shrink-0 text-status-success"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    </svg>
  ),
  error: (
    <svg
      className="h-4 w-4 shrink-0 text-status-danger"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  ),
  info: (
    <svg
      className="h-4 w-4 shrink-0 text-status-info"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M13 16h-1v-4h-1m1-4h.01"
      />
    </svg>
  ),
};

const borderMap: Record<ToastMessage['variant'], string> = {
  success: 'border-l-4 border-status-success',
  error: 'border-l-4 border-status-danger',
  info: 'border-l-4 border-status-info',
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

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2.5 shadow-md text-sm text-ink ${borderMap[t.variant]}`}
        >
          {iconMap[t.variant]}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}
