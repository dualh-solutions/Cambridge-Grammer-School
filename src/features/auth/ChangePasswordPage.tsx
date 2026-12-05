import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { CheckCircle2, Circle, CircleX, Eye, EyeOff, KeyRound } from 'lucide-react';
import { auth } from '../../lib/firebase';
import { changePasswordSchema, type ChangePasswordFormValues } from '@shared/schemas/auth';
import { apiPost } from '../../lib/apiClient';
import { useAuth } from './useAuth';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

export function ChangePasswordPage() {
  const { state, firebaseUser, signOut, refreshToken } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [currentPasswordError, setCurrentPasswordError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
  });

  const newPwdValue = watch('newPassword') ?? '';
  const confirmPwdValue = watch('confirmPassword') ?? '';

  const hasMinLength = newPwdValue.length >= 8;
  const passwordsMatch = Boolean(newPwdValue) && newPwdValue === confirmPwdValue;

  const userEmail =
    state.status === 'authenticated' ? (state.user.email ?? '') : (firebaseUser?.email ?? '');

  async function onSubmit(values: ChangePasswordFormValues) {
    if (!auth || !firebaseUser) return;
    setServerError(null);
    setCurrentPasswordError(null);

    if (!currentPassword.trim()) {
      setCurrentPasswordError('Enter your current (temporary) password');
      return;
    }

    try {
      const credential = EmailAuthProvider.credential(userEmail, currentPassword);
      await reauthenticateWithCredential(firebaseUser, credential);
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setCurrentPasswordError('Current password is incorrect');
      } else {
        setCurrentPasswordError('Could not verify current password. Try again.');
      }
      return;
    }

    try {
      await updatePassword(firebaseUser, values.newPassword);
    } catch {
      setServerError('Failed to update password. Please try again.');
      return;
    }

    try {
      await apiPost('/api/users/clear-must-change');
    } catch {
      setServerError('Password changed but session could not be refreshed. Please sign in again.');
      await signOut();
      return;
    }

    await refreshToken();
    setSuccess(true);
  }

  if (success) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-page px-4">
        <div className="w-full max-w-md rounded-xl border border-border bg-white p-8 text-center shadow-lift">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-status-success-soft text-status-success">
            <CheckCircle2 size={28} aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-ink">Password changed</h1>
          <p className="mt-2 text-body text-ink-muted">You can now access the portal.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-page px-4 py-10">
      <div className="w-full max-w-md">
        <div className="rounded-xl border border-border bg-white p-7 shadow-lift sm:p-8">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full bg-primary-50 text-primary">
              <KeyRound size={22} strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl font-semibold text-ink">Change your password</h1>
            <p className="mt-1.5 text-body text-ink-muted">
              You need to set a new password before continuing.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <Input
              id="current-password"
              label="Current (temporary) password"
              type={showCurrent ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              error={currentPasswordError ?? undefined}
              trailingAction={
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-surface-sunken hover:text-ink"
                >
                  {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
            />

            <Input
              label="New password"
              type={showNew ? 'text' : 'password'}
              autoComplete="new-password"
              required
              error={errors.newPassword?.message}
              trailingAction={
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? 'Hide new password' : 'Show new password'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-surface-sunken hover:text-ink"
                >
                  {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
              {...register('newPassword')}
            />

            <Input
              label="Confirm new password"
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              required
              error={errors.confirmPassword?.message}
              trailingAction={
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={
                    showConfirm ? 'Hide confirmation password' : 'Show confirmation password'
                  }
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:bg-surface-sunken hover:text-ink"
                >
                  {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
              {...register('confirmPassword')}
            />

            {/* Live checklist reflecting existing validation rules */}
            <ul className="space-y-1.5 rounded-md bg-surface-sunken px-3.5 py-2.5 text-small">
              <li className="flex items-center gap-2">
                {hasMinLength ? (
                  <CheckCircle2 size={15} className="text-status-success" aria-hidden="true" />
                ) : (
                  <Circle size={15} className="text-ink-subtle" aria-hidden="true" />
                )}
                <span className={hasMinLength ? 'text-status-success' : 'text-ink-muted'}>
                  At least 8 characters
                </span>
              </li>
              <li className="flex items-center gap-2">
                {passwordsMatch ? (
                  <CheckCircle2 size={15} className="text-status-success" aria-hidden="true" />
                ) : (
                  <Circle size={15} className="text-ink-subtle" aria-hidden="true" />
                )}
                <span className={passwordsMatch ? 'text-status-success' : 'text-ink-muted'}>
                  Passwords match
                </span>
              </li>
            </ul>

            {serverError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-status-danger-line bg-status-danger-soft p-3 text-small text-status-danger"
              >
                <CircleX size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{serverError}</span>
              </div>
            )}

            <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
              Set new password
            </Button>
          </form>
        </div>

        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={signOut}
            className="text-small font-medium text-ink-muted underline hover:text-ink"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
