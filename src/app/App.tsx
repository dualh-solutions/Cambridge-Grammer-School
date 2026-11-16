import { useState } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { isFirebaseConfigured } from '../lib/firebase';

type HealthCheckState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; message: string }
  | { status: 'error'; message: string };

function HomePage() {
  const [health, setHealth] = useState<HealthCheckState>({ status: 'idle' });
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;

  async function checkApiHealth() {
    setHealth({ status: 'loading' });
    try {
      const response = await fetch('/api/health');
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as { ok?: boolean };
      setHealth({
        status: data.ok ? 'ok' : 'error',
        message: data.ok ? '/api/health responded { ok: true }' : 'Unexpected response',
      });
    } catch (error) {
      setHealth({
        status: 'error',
        message: error instanceof Error ? error.message : 'Request failed',
      });
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-4 py-12">
      <div className="rounded-lg border border-border bg-surface p-6">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center rounded-md bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary">
            Phase 0 · Foundations
          </span>
          <span className="text-xs text-ink-muted">Vite + React 18 + TypeScript</span>
        </div>

        <h1 className="mt-4 text-2xl font-semibold text-ink">Cambridge School Portal</h1>
        <p className="mt-2 text-sm text-ink-muted">
          The application shell is running. Features will be added one phase at a time starting in
          Phase 1.
        </p>

        <dl className="mt-6 space-y-3 border-t border-border pt-4 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-ink-muted">Browser Firebase config</dt>
            <dd
              className={
                isFirebaseConfigured ? 'font-medium text-status-success' : 'text-status-warning'
              }
            >
              {isFirebaseConfigured ? `Configured (${projectId})` : 'Not configured in .env.local'}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-ink-muted">API health check</dt>
            <dd className="flex items-center gap-3">
              <button
                type="button"
                onClick={checkApiHealth}
                disabled={health.status === 'loading'}
                className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-white hover:opacity-95 disabled:opacity-60"
              >
                {health.status === 'loading' ? 'Checking...' : 'Ping /api/health'}
              </button>
            </dd>
          </div>
        </dl>

        {health.status === 'ok' && (
          <p className="mt-3 rounded-md border border-border bg-surface-page px-3 py-2 text-xs text-status-success">
            {health.message}
          </p>
        )}
        {health.status === 'error' && (
          <p className="mt-3 rounded-md border border-border bg-surface-page px-3 py-2 text-xs text-status-danger">
            Could not reach /api/health ({health.message}). Locally, API routes require{' '}
            <code>vercel dev</code>.
          </p>
        )}

        <div className="mt-6 border-t border-border pt-4 text-xs text-ink-muted">
          Deep-link check:{' '}
          <Link to="/admin/test" className="font-medium text-primary underline">
            Open /admin/test
          </Link>
        </div>
      </div>
    </main>
  );
}

function DeepLinkPlaceholder() {
  const location = useLocation();

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-4 py-12">
      <div className="rounded-lg border border-border bg-surface p-6">
        <span className="inline-flex items-center rounded-md bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary">
          SPA Deep-Link Placeholder
        </span>
        <h1 className="mt-4 text-xl font-semibold text-ink">Route: {location.pathname}</h1>
        <p className="mt-2 text-sm text-ink-muted">
          If you refreshed the browser on this URL without getting a 404, the Vercel SPA rewrite is
          working. Role-based routes will be built in Phase 1.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex rounded-md bg-primary px-3 py-2 text-sm font-medium text-white"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </main>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="*" element={<DeepLinkPlaceholder />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
