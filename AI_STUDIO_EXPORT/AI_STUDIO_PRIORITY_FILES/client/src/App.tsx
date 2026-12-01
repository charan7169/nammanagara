import React, { Suspense, lazy } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import {
  AuthProvider,
  getDashboardPathForRole,
  useAuth,
} from '@/contexts/AuthContext';
import { ProtectedRoute } from '@/components/common/ProtectedRoute';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { UserRole } from '@/types';

// Lazy-loaded auth pages
const CitizenAuthPage = lazy(() => import('@/pages/auth/CitizenAuthPage'));
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'));

// Lazy-loaded role layouts
const CitizenLayout = lazy(() => import('@/components/layout/CitizenLayout'));
const DriverLayout = lazy(() => import('@/components/layout/DriverLayout'));
const ZonalLayout = lazy(() => import('@/components/layout/ZonalLayout'));
const AdminLayout = lazy(() => import('@/components/layout/AdminLayout'));

// Lazy-loaded citizen pages
const CitizenHomePage = lazy(() => import('@/pages/citizen/HomePage'));
const ReportPage = lazy(() => import('@/pages/citizen/ReportPage'));
const ReportsPage = lazy(() => import('@/pages/citizen/ReportsPage'));
const ComplaintDetailPage = lazy(() => import('@/pages/citizen/ComplaintDetailPage'));

// Lazy-loaded driver pages
const DriverHomePage = lazy(() => import('@/pages/driver/DriverHomePage'));
const DriverMapPage = lazy(() => import('@/pages/driver/DriverMapPage'));
const DriverHistoryPage = lazy(() => import('@/pages/driver/DriverHistoryPage'));
const DriverProfilePage = lazy(() => import('@/pages/driver/DriverProfilePage'));
const TaskDetailPage = lazy(() => import('@/pages/driver/TaskDetailPage'));

// Lazy-loaded zonal office pages
const ZonalDashboardPage = lazy(() => import('@/pages/zonal/ZonalDashboardPage'));
const ZonalComplaintsPage = lazy(() => import('@/pages/zonal/ComplaintsPage'));
const CollectionAreasPage = lazy(() => import('@/pages/zonal/CollectionAreasPage'));
const CollectorUnitsPage = lazy(() => import('@/pages/zonal/CollectorUnitsPage'));
const TaskMonitoringPage = lazy(() => import('@/pages/zonal/TaskMonitoringPage'));
const ZonalVerificationPage = lazy(() => import('@/pages/zonal/VerificationPage'));
const ZonalAnalyticsPage = lazy(() => import('@/pages/zonal/AnalyticsPage'));
const ZonalSettingsPage = lazy(() => import('@/pages/zonal/SettingsPage'));

// Lazy-loaded super admin pages
const AdminDashboardPage = lazy(() => import('@/pages/admin/AdminDashboardPage'));
const AdminZonesPage = lazy(() => import('@/pages/admin/AdminZonesPage'));
const AdminZoneDetailPage = lazy(() => import('@/pages/admin/AdminZoneDetailPage'));
const AdminUsersPage = lazy(() => import('@/pages/admin/AdminUsersPage'));
const AdminUserDetailPage = lazy(() => import('@/pages/admin/AdminUserDetailPage'));
const AdminComplaintsPage = lazy(() => import('@/pages/admin/AdminComplaintsPage'));
const AdminCollectorsPage = lazy(() => import('@/pages/admin/AdminCollectorsPage'));
const AdminVehiclesPage = lazy(() => import('@/pages/admin/AdminVehiclesPage'));
const AdminAuditLogsPage = lazy(() => import('@/pages/admin/AdminAuditLogsPage'));

const SectionPlaceholder: React.FC<{ title: string; description: string }> = ({
  title,
  description,
}) => (
  <Card padding="lg">
    <EmptyState icon="clipboard" title={title} description={description} />
  </Card>
);

const RoleRedirect: React.FC = () => {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingSpinner fullPage label="Loading NAMMA NAGARA..." />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/auth/citizen" replace />;
  }

  return <Navigate to={getDashboardPathForRole(user.role)} replace />;
};

const PublicAuthRoute: React.FC = () => {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingSpinner fullPage label="Checking session..." />;
  }

  if (isAuthenticated && user) {
    return <Navigate to={getDashboardPathForRole(user.role)} replace />;
  }

  return <Outlet />;
};

const AppRoutes: React.FC = () => {
  return (
    <Suspense fallback={<LoadingSpinner fullPage label="Loading view..." />}>
      <Routes>
        {/* Root role-based redirect */}
        <Route path="/" element={<RoleRedirect />} />

        {/* Legacy /login convenience redirect */}
        <Route path="/login" element={<Navigate to="/auth/login" replace />} />

        {/* Public authentication routes */}
        <Route path="/auth" element={<PublicAuthRoute />}>
          <Route index element={<Navigate to="/auth/citizen" replace />} />
          <Route path="citizen" element={<CitizenAuthPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="*" element={<Navigate to="/auth/login" replace />} />
        </Route>

        {/* Citizen routes */}
        <Route
          path="/citizen"
          element={<ProtectedRoute allowedRoles={[UserRole.CITIZEN]} />}
        >
          <Route element={<CitizenLayout />}>
            <Route index element={<CitizenHomePage />} />
            <Route
              path="report"
              element={<ReportPage />}
            />
            <Route
              path="reports"
              element={<ReportsPage />}
            />
            <Route
              path="reports/:complaintId"
              element={<ComplaintDetailPage />}
            />
            <Route
              path="profile"
              element={
                <SectionPlaceholder
                  title="Citizen Profile"
                  description="Manage your contact details and notification settings."
                />
              }
            />
            <Route path="*" element={<Navigate to="/citizen" replace />} />
          </Route>
        </Route>

        {/* Driver routes */}
        <Route
          path="/driver"
          element={<ProtectedRoute allowedRoles={[UserRole.DRIVER]} />}
        >
          <Route element={<DriverLayout />}>
            <Route index element={<DriverHomePage />} />
            <Route path="map" element={<DriverMapPage />} />
            <Route path="history" element={<DriverHistoryPage />} />
            <Route path="profile" element={<DriverProfilePage />} />
            <Route path="task/:taskId" element={<TaskDetailPage />} />
            <Route path="*" element={<Navigate to="/driver" replace />} />
          </Route>
        </Route>

        {/* Zonal Officer routes */}
        <Route
          path="/zonal"
          element={<ProtectedRoute allowedRoles={[UserRole.ZONAL_OFFICER]} />}
        >
          <Route element={<ZonalLayout />}>
            <Route index element={<ZonalDashboardPage />} />
            <Route path="complaints" element={<ZonalComplaintsPage />} />
            <Route path="areas" element={<CollectionAreasPage />} />
            <Route path="units" element={<CollectorUnitsPage />} />
            <Route path="tasks" element={<TaskMonitoringPage />} />
            <Route path="verification" element={<ZonalVerificationPage />} />
            <Route path="analytics" element={<ZonalAnalyticsPage />} />
            <Route path="settings" element={<ZonalSettingsPage />} />
            <Route path="*" element={<Navigate to="/zonal" replace />} />
          </Route>
        </Route>

        {/* Super Admin routes */}
        <Route
          path="/admin"
          element={<ProtectedRoute allowedRoles={[UserRole.SUPER_ADMIN]} />}
        >
          <Route element={<AdminLayout />}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboardPage />} />
            <Route path="zones" element={<AdminZonesPage />} />
            <Route path="zones/:id" element={<AdminZoneDetailPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="users/:id" element={<AdminUserDetailPage />} />
            <Route path="complaints" element={<AdminComplaintsPage />} />
            <Route path="collectors" element={<AdminCollectorsPage />} />
            <Route path="vehicles" element={<AdminVehiclesPage />} />
            <Route path="audit-logs" element={<AdminAuditLogsPage />} />
            <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
          </Route>
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
};

export function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}

export default App;
