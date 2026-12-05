import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, KeyRound, LogOut } from 'lucide-react';
import { Avatar } from './Card';

export function UserMenu({
  name,
  roleLabel,
  onSignOut,
  onNavy = false,
}: {
  name: string;
  roleLabel: string;
  onSignOut: () => void | Promise<void>;
  onNavy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    function onClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-2 transition-colors focus-visible:outline-none focus-visible:ring-2 ${
          onNavy
            ? 'text-white hover:bg-white/10 focus-visible:ring-accent-400'
            : 'text-ink hover:bg-surface-sunken focus-visible:ring-primary-500'
        }`}
      >
        <Avatar name={name} size={32} ringOnNavy={onNavy} />
        <span className="hidden text-small font-semibold sm:block">{name}</span>
        <ChevronDown
          size={15}
          className={onNavy ? 'text-primary-200' : 'text-ink-muted'}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-56 rounded-lg border border-border bg-white p-1 text-ink shadow-pop animate-fade-in"
        >
          <div className="border-b border-border px-3 py-2">
            <p className="truncate text-small font-semibold text-ink">{name}</p>
            <p className="text-caption text-ink-muted">{roleLabel}</p>
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              navigate('/change-password');
            }}
            className="mt-1 flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-body font-medium text-ink transition-colors hover:bg-surface-sunken"
          >
            <KeyRound size={16} className="text-ink-muted" aria-hidden="true" />
            Change password
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              void onSignOut();
            }}
            className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-body font-medium text-status-danger transition-colors hover:bg-status-danger-soft"
          >
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
