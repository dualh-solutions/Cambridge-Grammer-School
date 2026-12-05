import { Link, useNavigate } from 'react-router-dom';
import { Lock, SearchX, ShieldAlert } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../features/auth/useAuth';

export function ForbiddenPage() {
  const navigate = useNavigate();
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-page px-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-white p-8 text-center shadow-card">
        <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-status-warning-soft text-status-warning">
          <ShieldAlert size={28} strokeWidth={1.75} aria-hidden="true" />
        </div>
        <h1 className="font-display text-3xl font-semibold text-ink">Access denied</h1>
        <p className="mt-2 text-body text-ink-muted">
          You do not have permission to view this page.
        </p>
        <Button className="mt-6" onClick={() => navigate(-1)}>
          Go back
        </Button>
      </div>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-page px-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-white p-8 text-center shadow-card">
        <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-primary-50 text-primary">
          <SearchX size={28} strokeWidth={1.75} aria-hidden="true" />
        </div>
        <h1 className="font-display text-3xl font-semibold text-ink">Page not found</h1>
        <p className="mt-2 text-body text-ink-muted">
          The page you are looking for does not exist or has been moved.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-body font-semibold text-white shadow-xs transition-colors hover:bg-primary-800"
        >
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}

export function DeactivatedPage() {
  const { signOut } = useAuth();
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-page px-4">
      <div className="w-full max-w-md rounded-xl border border-border bg-white p-8 text-center shadow-card">
        <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-status-danger-soft text-status-danger">
          <Lock size={28} strokeWidth={1.75} aria-hidden="true" />
        </div>
        <h1 className="font-display text-3xl font-semibold text-ink">Account deactivated</h1>
        <p className="mt-2 text-body text-ink-muted">
          Your account is inactive. Please contact the school office.
        </p>
        <Button variant="secondary" className="mt-6" onClick={signOut}>
          Sign out
        </Button>
      </div>
    </div>
  );
}

function DashboardPlaceholder({ role }: { role: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <span className="inline-flex items-center rounded-md bg-primary-soft px-3 py-1 text-xs font-medium text-primary">
        {role} Dashboard
      </span>
    </div>
  );
}

export function AdminDashboard() {
  return <DashboardPlaceholder role="Admin" />;
}
export function TeacherDashboard() {
  return <DashboardPlaceholder role="Teacher" />;
}
export function StudentDashboard() {
  return <DashboardPlaceholder role="Student/Parent" />;
}
