import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Menu, X, LogOut } from 'lucide-react';
import { cn } from '@/utils/cn';
import Avatar from '@/components/ui/Avatar';
import { useAuth } from '@/contexts/AuthContext';

export interface SidebarItem {
  label: string;
  icon: React.ReactNode;
  path: string;
  badge?: number;
  exact?: boolean;
}

interface SidebarProps {
  items: SidebarItem[];
  currentPath: string;
}

const Sidebar: React.FC<SidebarProps> = ({ items, currentPath }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();

  const roleLabel = user?.role ? user.role.replace(/_/g, ' ') : 'Staff';

  return (
    <>
      <button
        type="button"
        className="fixed top-4 left-4 z-50 rounded-md p-2 text-neutral-700 hover:bg-neutral-100 lg:hidden"
        onClick={() => setMobileOpen(true)}
        aria-label="Open navigation menu"
      >
        <Menu className="h-6 w-6" />
      </button>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-neutral-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-5">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-civic-800">
              NAMMA NAGARA
            </h1>
            <p className="text-xs text-neutral-500">ನಮ್ಮ ನಗರ, ನಮ್ಮ ಜವಾಬ್ದಾರಿ</p>
          </div>
          <button
            type="button"
            className="rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Primary navigation">
          <ul className="space-y-1">
            {items.map((item) => {
              const isActive = item.exact
                ? currentPath === item.path
                : currentPath === item.path || currentPath.startsWith(item.path + '/');

              return (
                <li key={item.path}>
                  <NavLink
                    to={item.path}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'group flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors',
                      isActive
                        ? 'border-l-2 border-civic-800 bg-civic-100 text-civic-800'
                        : 'text-neutral-600 hover:bg-civic-50 hover:text-civic-800'
                    )}
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                      {item.icon}
                    </span>
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-semibold text-white">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-neutral-200 px-4 py-4">
          <div className="flex items-center gap-3">
            <Avatar name={user?.name ?? 'User'} src={user?.avatarUrl ?? undefined} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-neutral-900">
                {user?.name ?? 'Officer'}
              </p>
              <p className="truncate text-xs capitalize text-neutral-500">
                {roleLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-md p-2 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-800"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
