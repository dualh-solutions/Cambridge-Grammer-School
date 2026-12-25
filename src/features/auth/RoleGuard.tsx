import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from './useAuth';
import type { UserRole } from '@shared/types';
import { SkeletonRows } from '../../components/ui/Skeleton';

interface RoleGuardProps {
  allowedRoles: readonly UserRole[];
  allowMustChange?: boolean;
  children: ReactNode;
}

export function RoleGuard({ allowedRoles, allowMustChange = false, children }: RoleGuardProps) {
  const { state } = useAuth();

  if (state.status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-page p-8">
        <div className="w-full max-w-md">
          <SkeletonRows rows={4} />
        </div>
      </div>
    );
  }

  if (state.status === 'unauthenticated') {
    return <Navigate to="/login" replace />;
  }

  // If authenticated but mustChange, force the password change screen
  if (state.user.mustChange && !allowMustChange) {
    return <Navigate to="/change-password" replace />;
  }

  if (!allowedRoles.includes(state.user.role)) {
    return <Navigate to="/403" replace />;
  }

  return <>{children}</>;
}
