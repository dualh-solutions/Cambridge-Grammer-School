import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { normalizeId } from '@shared/ids';
import { loginSchema, type LoginFormValues } from '@shared/schemas/auth';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

const LOGIN_DOMAIN = import.meta.env.VITE_LOGIN_EMAIL_DOMAIN ?? 'cambridge-school.com';

function resolveEmail(identifier: string): string {
  const trimmed = identifier.trim();
  if (trimmed.includes('@')) return trimmed.toLowerCase();
  try {
    return `${normalizeId(trimmed)}@${LOGIN_DOMAIN}`;
  } catch {
    return `${trimmed.toLowerCase()}@${LOGIN_DOMAIN}`;
  }
}

export function LoginPage() {
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(values: LoginFormValues) {
    if (!auth) {
      setServerError('Firebase is not configured. Check your .env.local file.');
      return;
    }
    setServerError(null);
    try {
      const email = resolveEmail(values.identifier);
      await signInWithEmailAndPassword(auth, email, values.password);
      // AuthProvider listens to onAuthStateChanged — navigation happens in App.tsx
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setServerError('Incorrect email/ID or password. Please try again.');
      } else if (code === 'auth/user-disabled') {
        setServerError('This account has been deactivated. Contact your administrator.');
      } else if (code === 'auth/too-many-requests') {
        setServerError('Too many failed attempts. Please wait a few minutes and try again.');
      } else {
        setServerError('Sign-in failed. Check your internet connection and try again.');
      }
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-page px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary">
            <svg
              className="h-6 w-6 text-white"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 14l9-5-9-5-9 5 9 5z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 14l6.16-3.422A12.083 12.083 0 0112 21.5a12.083 12.083 0 01-6.16-10.922L12 14z"
              />
            </svg>
          </div>
          <h1 className="text-2xl font-semibold text-ink">Cambridge School Portal</h1>
          <p className="mt-1 text-sm text-ink-muted">Sign in to continue</p>
        </div>

        <div className="rounded-lg border border-border bg-surface p-6 shadow-sm">
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <Input
              label="Admission No. / Employee ID / Email"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              required
              error={errors.identifier?.message}
              hint={`E.g. P-14 or T-007 — we'll add @${LOGIN_DOMAIN} automatically`}
              {...register('identifier')}
            />

            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              required
              error={errors.password?.message}
              {...register('password')}
            />

            {serverError && (
              <p
                role="alert"
                className="rounded-md border border-status-danger/30 bg-red-50 px-3 py-2 text-xs text-status-danger"
              >
                {serverError}
              </p>
            )}

            <Button type="submit" loading={isSubmitting} className="w-full">
              Sign in
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-ink-muted">
          Forgot your password? Contact your school administrator.
        </p>
      </div>
    </div>
  );
}
