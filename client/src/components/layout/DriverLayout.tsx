import React, { useEffect } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ClipboardList, MapPin, Clock, User } from 'lucide-react';
import { cn } from '@/utils/cn';
import { api } from '@/utils/api';
import TopBar from './TopBar';
import type { ApiResponse } from '@/types';

interface DriverDashboardSummary {
  unit: {
    unitCode: string;
    unitName: string;
    dutyStatus: string;
  } | null;
  activeSession: { id: string; startedAt: string } | null;
  stats: { completedToday: number; pendingCount: number };
}

const driverTabs = [
  { label: 'Tasks', icon: ClipboardList, path: '/driver' },
  { label: 'Map', icon: MapPin, path: '/driver/map' },
  { label: 'History', icon: Clock, path: '/driver/history' },
  { label: 'Profile', icon: User, path: '/driver/profile' },
];

const DriverLayout: React.FC = () => {
  const location = useLocation();

  const dashboardQuery = useQuery({
    queryKey: ['driver-dashboard'],
    queryFn: () =>
      api.get<ApiResponse<DriverDashboardSummary>>('/driver/dashboard'),
    refetchInterval: 30000,
  });

  const isOnDuty = Boolean(dashboardQuery.data?.data?.activeSession);
  const pendingTasks = dashboardQuery.data?.data?.stats?.pendingCount ?? 0;
  const unitCode = dashboardQuery.data?.data?.unit?.unitCode;

  // Periodic GPS telemetry ONLY while an active duty session exists
  useEffect(() => {
    if (!isOnDuty || typeof navigator === 'undefined' || !navigator.geolocation) {
      return;
    }

    const sendPosition = () => {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          void api
            .post('/driver/location', {
              latitude: coords.latitude,
              longitude: coords.longitude,
              accuracy: coords.accuracy,
              speed: coords.speed ?? undefined,
              heading: coords.heading ?? undefined,
            })
            .catch(() => {
              // Silent retry on next interval
            });
        },
        () => {
          // GPS permission unavailable; do not fabricate coordinates
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
      );
    };

    sendPosition();
    const timer = window.setInterval(sendPosition, 20000);
    return () => window.clearInterval(timer);
  }, [isOnDuty]);

  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      <TopBar
        title={unitCode ? `Unit ${unitCode}` : 'NAMMA NAGARA'}
        rightContent={
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-neutral-600">
              {pendingTasks} tasks
            </span>

            <span
              className={cn(
                'flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold',
                isOnDuty
                  ? 'bg-green-50 text-green-700'
                  : 'bg-neutral-100 text-neutral-500'
              )}
            >
              <span
                className={cn(
                  'inline-block h-2 w-2 rounded-full',
                  isOnDuty ? 'bg-green-500' : 'bg-neutral-400'
                )}
              />
              {isOnDuty ? 'On Duty • GPS Active' : 'Off Duty'}
            </span>
          </div>
        }
      />

      <main className="flex-1 px-4 pb-24 pt-4">
        <Outlet />
      </main>

      <nav
        aria-label="Driver navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <div className="flex h-16 items-stretch">
          {driverTabs.map((tab) => {
            const isActive =
              tab.path === '/driver'
                ? location.pathname === '/driver'
                : location.pathname.startsWith(tab.path);

            return (
              <NavLink
                key={tab.path}
                to={tab.path}
                className="flex min-h-[44px] flex-1 flex-col items-center justify-center gap-1"
              >
                <tab.icon
                  className={cn(
                    'h-6 w-6 transition-colors',
                    isActive ? 'text-civic-800' : 'text-neutral-400'
                  )}
                  strokeWidth={isActive ? 2.5 : 2}
                />
                <span
                  className={cn(
                    'text-[11px] font-semibold transition-colors',
                    isActive ? 'text-civic-800' : 'text-neutral-400'
                  )}
                >
                  {tab.label}
                </span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export default DriverLayout;
