import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { reauthenticateWithCredential, EmailAuthProvider, updatePassword } from 'firebase/auth';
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

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
  });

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

    // Re-authenticate with current password first (required by Firebase before updatePassword)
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

    // Tell the server to clear the mustChange claim
    try {
      await apiPost('/api/users/clear-must-change');
    } catch {
      // If API call fails, still sign out so they re-login with the new password cleanly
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
        <div className="w-full max-w-sm rounded-lg border border-border bg-surface p-6 text-center shadow-sm">
          <svg
            className="mx-auto mb-4 h-10 w-10 text-status-success"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          <h2 className="text-lg font-semibold text-ink">Password changed!</h2>
          <p className="mt-2 text-sm text-ink-muted">You can now access the portal.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-page px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-xl font-semibold text-ink">Change Your Password</h1>
          <p className="mt-1 text-sm text-ink-muted">
            For security, you must set a new password before continuing.
          </p>
        </div>

        <div className="rounded-lg border border-border bg-surface p-6 shadow-sm">
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <div>
              <label htmlFor="current-password" className="mb-1 block text-sm font-medium text-ink">
                Current (temporary) password{' '}
                <span className="text-status-danger" aria-hidden="true">
                  *
                </span>
              </label>
              <input
                id="current-password"
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                aria-invalid={currentPasswordError ? true : undefined}
                aria-describedby={currentPasswordError ? 'current-pwd-error' : undefined}
                className={[
                  'block w-full rounded-md border px-3 py-2 text-sm text-ink',
                  'focus:outline focus:outline-2 focus:outline-offset-1 focus:outline-primary',
                  currentPasswordError ? 'border-status-danger' : 'border-border',
                ].join(' ')}
              />
              {currentPasswordError && (
                <p id="current-pwd-error" role="alert" className="mt-1 text-xs text-status-danger">
                  {currentPasswordError}
                </p>
              )}
            </div>

            <Input
              label="New password"
              type="password"
              autoComplete="new-password"
              required
              hint="At least 8 characters"
              error={errors.newPassword?.message}
              {...register('newPassword')}
            />

            <Input
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              required
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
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
              Set new password
            </Button>
          </form>
        </div>

        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={signOut}
            className="text-xs text-ink-muted underline hover:text-ink"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
