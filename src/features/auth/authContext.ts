/**
 * Auth context — separated from AuthProvider component
 * to avoid react-refresh warnings about exporting non-components.
 */
import { createContext } from 'react';
import type { User } from 'firebase/auth';
import type { UserRole } from '@shared/types';

export interface AuthUser {
  uid: string;
  email: string | null;
  role: UserRole;
  entityId: string | null;
  mustChange: boolean;
  displayName: string;
}

export type AuthState =
  | { status: 'loading' }
  | { status: 'unauthenticated' }
  | { status: 'authenticated'; user: AuthUser };

export interface AuthContextValue {
  state: AuthState;
  firebaseUser: User | null;
  refreshToken: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
