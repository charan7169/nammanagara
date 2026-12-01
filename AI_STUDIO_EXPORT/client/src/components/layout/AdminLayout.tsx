import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import {
  Building2,
  ClipboardList,
  FileSearch,
  LayoutDashboard,
  ShieldAlert,
  Truck,
  Users,
} from 'lucide-react';
import Sidebar from './Sidebar';
import TopBar from './TopBar';

const adminSidebarItems = [
  { label: 'Dashboard', icon: <LayoutDashboard className="h-5 w-5" />, path: '/admin/dashboard' },
  { label: 'Zonal Offices', icon: <Building2 className="h-5 w-5" />, path: '/admin/zones' },
  { label: 'Users', icon: <Users className="h-5 w-5" />, path: '/admin/users' },
  { label: 'Complaints', icon: <ClipboardList className="h-5 w-5" />, path: '/admin/complaints' },
  { label: 'Collector Units', icon: <Truck className="h-5 w-5" />, path: '/admin/collectors' },
  { label: 'Vehicles', icon: <ShieldAlert className="h-5 w-5" />, path: '/admin/vehicles' },
  { label: 'Audit Logs', icon: <FileSearch className="h-5 w-5" />, path: '/admin/audit-logs' },
];

const AdminLayout: React.FC = () => {
  const location = useLocation();

  return (
    <div className="flex min-h-screen bg-neutral-50">
      <Sidebar items={adminSidebarItems} currentPath={location.pathname} />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar title="Super Admin Command Center" />

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
