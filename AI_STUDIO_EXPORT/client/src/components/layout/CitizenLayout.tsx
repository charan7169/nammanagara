import React from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { Home, PlusCircle, FileText, User } from 'lucide-react';
import { cn } from '@/utils/cn';
import TopBar from './TopBar';

const citizenTabs = [
  { label: 'Home', icon: Home, path: '/citizen' },
  { label: 'Report', icon: PlusCircle, path: '/citizen/report' },
  { label: 'My Reports', icon: FileText, path: '/citizen/reports' },
  { label: 'Profile', icon: User, path: '/citizen/profile' },
];

const CitizenLayout: React.FC = () => {
  const location = useLocation();

  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      {/* Top bar */}
      <TopBar title="NAMMA NAGARA" />

      {/* Content */}
      <main className="mx-auto w-full max-w-[640px] flex-1 px-4 pb-20 pt-4">
        <Outlet />
      </main>

      {/* Bottom tab navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex h-14 max-w-[640px] items-stretch">
          {citizenTabs.map((tab) => {
            const isActive =
              tab.path === '/citizen'
                ? location.pathname === '/citizen'
                : location.pathname.startsWith(tab.path);

            return (
              <NavLink
                key={tab.path}
                to={tab.path}
                className="flex flex-1 flex-col items-center justify-center gap-0.5"
              >
                <tab.icon
                  className={cn(
                    'h-5 w-5 transition-colors',
                    isActive ? 'text-civic-800' : 'text-neutral-400'
                  )}
                />
                <span
                  className={cn(
                    'text-[10px] font-medium transition-colors',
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

export default CitizenLayout;
