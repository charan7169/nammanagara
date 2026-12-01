import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  getDashboardPathForRole,
  isAdminRole,
  isZonalRole,
  useAuth,
} from '@/contexts/AuthContext';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { UserRole } from '@/types';

export interface ProtectedRouteProps {
  allowedRoles: Array<UserRole | string>;
  children?: React.ReactNode;
  redirectTo?: string;
}

function isRoleAllowed(
  userRole: UserRole | string,
  allowedRoles: Array<UserRole | string>
): boolean {
  if (allowedRoles.includes(userRole)) {
    return true;
  }

  if (allowedRoles.includes(UserRole.ZONAL_OFFICER) && isZonalRole(userRole)) {
    return true;
  }

  if (allowedRoles.includes(UserRole.SUPER_ADMIN) && isAdminRole(userRole)) {
    return true;
  }

  return false;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  allowedRoles,
  children,
  redirectTo = '/auth/login',
}) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <LoadingSpinner fullPage label="Verifying authentication..." />;
  }

  if (!isAuthenticated || !user) {
    return (
      <Navigate to={redirectTo} state={{ from: location }} replace />
    );
  }

  if (!isRoleAllowed(user.role, allowedRoles)) {
    const dashboardPath = getDashboardPathForRole(user.role);
    return <Navigate to={dashboardPath} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};

export default ProtectedRoute;
