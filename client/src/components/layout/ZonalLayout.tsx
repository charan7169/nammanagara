import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  MessageSquare,
  Map,
  Truck,
  ClipboardList,
  ShieldCheck,
  BarChart3,
  Settings,
} from 'lucide-react';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import { useAuth } from '@/contexts/AuthContext';

const zonalSidebarItems = [
  { label: 'Overview', icon: <LayoutDashboard className="h-5 w-5" />, path: '/zonal', exact: true },
  { label: 'Complaints', icon: <MessageSquare className="h-5 w-5" />, path: '/zonal/complaints' },
  { label: 'Collection Areas', icon: <Map className="h-5 w-5" />, path: '/zonal/areas' },
  { label: 'Collector Units', icon: <Truck className="h-5 w-5" />, path: '/zonal/units' },
  { label: 'Task Monitoring', icon: <ClipboardList className="h-5 w-5" />, path: '/zonal/tasks' },
  { label: 'Verification & Disputes', icon: <ShieldCheck className="h-5 w-5" />, path: '/zonal/verification' },
  { label: 'Reports & Analytics', icon: <BarChart3 className="h-5 w-5" />, path: '/zonal/analytics' },
  { label: 'Settings', icon: <Settings className="h-5 w-5" />, path: '/zonal/settings' },
];

const ZonalLayout: React.FC = () => {
  const location = useLocation();
  const { user } = useAuth();

  return (
    <div className="flex min-h-screen bg-neutral-50">
      <Sidebar items={zonalSidebarItems} currentPath={location.pathname} />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          title={user?.zonalOfficeName ? `${user.zonalOfficeName} (${user.zonalOfficeCode ?? ''})` : 'Zonal Office'}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};

export default ZonalLayout;
