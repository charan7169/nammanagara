import React from 'react';
import { NavLink } from 'react-router-dom';
import { cn } from '@/utils/cn';

interface MobileNavItem {
  label: string;
  icon: React.ReactNode;
  path: string;
}

interface MobileNavProps {
  items: MobileNavItem[];
}

const MobileNav: React.FC<MobileNavProps> = ({ items }) => {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="flex h-14 items-stretch">
        {items.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path.split('/').length <= 2}
            className={({ isActive }) =>
              cn(
                'flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 transition-colors',
                isActive ? 'text-civic-800' : 'text-neutral-400'
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    'flex h-5 w-5 items-center justify-center',
                    isActive ? 'text-civic-800' : 'text-neutral-400'
                  )}
                >
                  {item.icon}
                </span>
                <span
                  className={cn(
                    'text-[10px] font-medium',
                    isActive ? 'text-civic-800' : 'text-neutral-400'
                  )}
                >
                  {item.label}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
};

export default MobileNav;
