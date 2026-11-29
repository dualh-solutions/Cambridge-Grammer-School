/**
 * Auth hooks — extracted from AuthProvider.tsx so react-refresh
 * doesn't warn about exporting hooks alongside components.
 */
import { useContext } from 'react';
import { AuthContext, type AuthContextValue, type AuthUser } from './authContext';

export type { AuthContextValue, AuthUser };

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export function useAuthUser(): AuthUser {
  const { state } = useAuth();
  if (state.status !== 'authenticated') {
    throw new Error('useAuthUser called outside authenticated context');
  }
  return state.user;
}
