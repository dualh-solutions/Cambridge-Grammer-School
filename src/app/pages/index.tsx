import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../features/auth/useAuth';

export function ForbiddenPage() {
  const navigate = useNavigate();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-page px-4 text-center">
      <p className="text-6xl font-bold text-primary">403</p>
      <h1 className="mt-4 text-xl font-semibold text-ink">Access Denied</h1>
      <p className="mt-2 text-sm text-ink-muted">You do not have permission to view this page.</p>
      <Button className="mt-6" onClick={() => navigate(-1)}>
        Go back
      </Button>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-page px-4 text-center">
      <p className="text-6xl font-bold text-primary">404</p>
      <h1 className="mt-4 text-xl font-semibold text-ink">Page not found</h1>
      <p className="mt-2 text-sm text-ink-muted">
        The page you are looking for does not exist or has been moved.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
      >
        Go to home
      </Link>
    </div>
  );
}

export function DeactivatedPage() {
  const { signOut } = useAuth();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface-page px-4 text-center">
      <svg
        className="mb-4 h-12 w-12 text-status-danger"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"
        />
      </svg>
      <h1 className="text-xl font-semibold text-ink">Account deactivated</h1>
      <p className="mt-2 max-w-xs text-sm text-ink-muted">
        Your account has been deactivated. Please contact your school administrator.
      </p>
      <Button variant="secondary" className="mt-6" onClick={signOut}>
        Sign out
      </Button>
    </div>
  );
}

function DashboardPlaceholder({ role }: { role: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <span className="inline-flex items-center rounded-md bg-primary-soft px-3 py-1 text-xs font-medium text-primary">
        Phase 1 — {role} Dashboard Placeholder
      </span>
      <p className="mt-4 text-sm text-ink-muted">
        Features will be added in Phases 2–8. Navigation is fully functional.
      </p>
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
