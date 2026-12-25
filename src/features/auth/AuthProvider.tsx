import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { onIdTokenChanged } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../../lib/firebase';
import type { UserRole } from '@shared/types';
import { AuthContext, type AuthState } from './authContext';

export type { AuthUser, AuthContextValue } from './authContext';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  const [firebaseUser, setFirebaseUser] = useState<import('firebase/auth').User | null>(null);

  useEffect(() => {
    if (!auth) {
      setState({ status: 'unauthenticated' });
      return;
    }

    const unsubscribe = onIdTokenChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);

      if (!fbUser) {
        queryClient.clear();
        setState({ status: 'unauthenticated' });
        return;
      }

      try {
        const tokenResult = await fbUser.getIdTokenResult(false);
        const claims = tokenResult.claims;
        const role = claims.role as UserRole | undefined;

        if (!role) {
          queryClient.clear();
          setState({ status: 'unauthenticated' });
          return;
        }

        setState({
          status: 'authenticated',
          user: {
            uid: fbUser.uid,
            email: fbUser.email,
            role,
            entityId: (claims.entityId as string | null) ?? null,
            mustChange: claims.mustChange === true,
            displayName: fbUser.displayName ?? '',
          },
        });
      } catch {
        setState({ status: 'unauthenticated' });
      }
    });

    return unsubscribe;
  }, [queryClient]);

  // Sync displayName and enforce server-side deactivation / forced password reset in real time
  const uid = state.status === 'authenticated' ? state.user.uid : null;
  const currentMustChange = state.status === 'authenticated' ? state.user.mustChange : false;
  useEffect(() => {
    if (!uid || !db) return;
    const ref = doc(db, 'users', uid);
    const unsub = onSnapshot(ref, async (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();

      if (data.active === false) {
        if (auth) {
          await auth.signOut();
        }
        queryClient.clear();
        setState({ status: 'unauthenticated' });
        return;
      }

      if (data.mustChange === true && !currentMustChange && firebaseUser) {
        await firebaseUser.getIdTokenResult(true).catch(() => undefined);
      }

      if (typeof data.displayName === 'string') {
        setState((prev) =>
          prev.status === 'authenticated' && data.displayName !== prev.user.displayName
            ? { ...prev, user: { ...prev.user, displayName: data.displayName as string } }
            : prev,
        );
      }
    });
    return unsub;
  }, [uid, currentMustChange, firebaseUser, queryClient]);

  const refreshToken = useMemo(
    () => async () => {
      if (firebaseUser) {
        const tokenResult = await firebaseUser.getIdTokenResult(true);
        const claims = tokenResult.claims;
        const role = claims.role as UserRole | undefined;
        if (!role) return;
        setState({
          status: 'authenticated',
          user: {
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            role,
            entityId: (claims.entityId as string | null) ?? null,
            mustChange: claims.mustChange === true,
            displayName: firebaseUser.displayName ?? '',
          },
        });
      }
    },
    [firebaseUser],
  );

  const handleSignOut = useMemo(
    () => async () => {
      if (auth) {
        await auth.signOut();
      }
      queryClient.clear();
      setState({ status: 'unauthenticated' });
    },
    [queryClient],
  );

  return (
    <AuthContext.Provider value={{ state, firebaseUser, refreshToken, signOut: handleSignOut }}>
      {children}
    </AuthContext.Provider>
  );
}
