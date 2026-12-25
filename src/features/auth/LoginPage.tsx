import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { CircleX, Eye, EyeOff, GraduationCap } from 'lucide-react';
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

const MAX_CLIENT_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 30;

export function LoginPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  useEffect(() => {
    if (!cooldownUntil) return;
    const tick = () => {
      const left = Math.ceil((cooldownUntil - Date.now()) / 1000);
      if (left <= 0) {
        setCooldownUntil(null);
        setRemainingSeconds(0);
        setFailedAttempts(0);
      } else {
        setRemainingSeconds(left);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [cooldownUntil]);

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
    if (cooldownUntil && Date.now() < cooldownUntil) {
      setServerError(`Too many failed attempts. Please wait ${remainingSeconds}s and try again.`);
      return;
    }
    setServerError(null);
    try {
      const email = resolveEmail(values.identifier);
      await signInWithEmailAndPassword(auth, email, values.password);
      setFailedAttempts(0);
    } catch (err) {
      const nextAttempts = failedAttempts + 1;
      setFailedAttempts(nextAttempts);
      if (nextAttempts >= MAX_CLIENT_ATTEMPTS) {
        setCooldownUntil(Date.now() + COOLDOWN_SECONDS * 1000);
      }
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
        setCooldownUntil(Date.now() + COOLDOWN_SECONDS * 1000);
        setServerError('Too many failed attempts. Please wait a few minutes and try again.');
      } else {
        setServerError('Sign-in failed. Check your internet connection and try again.');
      }
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-surface-page lg:flex-row">
      {/* Desktop brand panel */}
      <div className="relative hidden overflow-hidden bg-brand-gradient p-12 text-white lg:flex lg:w-[46%] lg:flex-col lg:justify-between">
        <svg
          aria-hidden="true"
          viewBox="0 0 400 400"
          className="pointer-events-none absolute -bottom-24 -right-24 h-96 w-96 opacity-10"
        >
          <circle cx="200" cy="200" r="180" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="200" cy="200" r="130" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="200" cy="200" r="80" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>

        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-md bg-white/15 text-accent-300 ring-1 ring-white/20">
            <GraduationCap size={22} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div>
            <p className="text-body font-bold text-white">Cambridge School Portal</p>
            <p className="text-caption text-primary-200">Academic &amp; school management</p>
          </div>
        </div>

        <div className="max-w-md">
          <h2 className="font-display text-[40px] font-semibold leading-[44px] tracking-tight text-white">
            Everything your school needs, in one place.
          </h2>
          <p className="mt-4 text-lead text-primary-100">
            Fees, attendance, results and notices — for staff, students and parents.
          </p>
        </div>

        <p className="text-caption text-primary-200">
          Secure role-based portal · Admin, Teachers &amp; Families
        </p>
      </div>

      {/* Mobile navy header */}
      <div className="bg-brand-gradient px-6 pb-14 pt-10 text-white lg:hidden">
        <div className="mx-auto flex max-w-[400px] items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-md bg-white/15 text-accent-300 ring-1 ring-white/20">
            <GraduationCap size={22} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div>
            <p className="text-body font-bold text-white">Cambridge School Portal</p>
            <p className="text-caption text-primary-200">Staff, students &amp; parents</p>
          </div>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex flex-1 items-start justify-center px-4 pb-10 lg:items-center lg:py-12">
        <div className="-mt-8 w-full max-w-[400px] rounded-xl border border-border bg-white p-7 shadow-pop sm:p-8 lg:mt-0 lg:shadow-lift">
          <h1 className="font-display text-3xl font-semibold text-ink">Welcome back</h1>
          <p className="mt-1.5 text-body text-ink-muted">Sign in to continue to your portal.</p>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
            <Input
              label="Admission No. / Employee ID / Email"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              required
              error={errors.identifier?.message}
              hint={`E.g. P-14 or T-007 — adds @${LOGIN_DOMAIN} automatically`}
              {...register('identifier')}
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              error={errors.password?.message}
              trailingAction={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-surface-sunken hover:text-ink"
                >
                  {showPassword ? (
                    <EyeOff size={16} aria-hidden="true" />
                  ) : (
                    <Eye size={16} aria-hidden="true" />
                  )}
                </button>
              }
              {...register('password')}
            />

            {serverError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-status-danger-line bg-status-danger-soft p-3 text-small text-status-danger"
              >
                <CircleX size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{serverError}</span>
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              loading={isSubmitting}
              disabled={remainingSeconds > 0}
              className="w-full"
            >
              {remainingSeconds > 0 ? `Wait ${remainingSeconds}s` : 'Sign in'}
            </Button>
          </form>

          <p className="mt-6 text-center text-caption text-ink-muted">
            Forgot your password? Contact the school office.
          </p>
        </div>
      </div>
    </div>
  );
}
