import React from 'react';
import { ArrowLeft, LogOut } from 'lucide-react';
import Avatar from '@/components/ui/Avatar';
import { useAuth } from '@/contexts/AuthContext';

interface TopBarProps {
  title?: string;
  showBackButton?: boolean;
  onBack?: () => void;
  rightContent?: React.ReactNode;
}

const TopBar: React.FC<TopBarProps> = ({
  title,
  showBackButton = false,
  onBack,
  rightContent,
}) => {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center border-b border-neutral-200 bg-white px-4 pl-14 sm:px-6 lg:pl-6">
      <div className="flex items-center gap-3">
        {showBackButton && (
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 items-center justify-center rounded-md text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
            aria-label="Go back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}
        {title && (
          <h2 className="truncate text-base font-semibold text-neutral-900">{title}</h2>
        )}
      </div>

      <div className="flex-1" />

      <div className="flex items-center gap-3">
        {rightContent}

        <div className="hidden items-center gap-2 sm:flex">
          <Avatar name={user?.name ?? 'User'} src={user?.avatarUrl ?? undefined} size="sm" />
          <span className="max-w-[160px] truncate text-sm font-medium text-neutral-700">
            {user?.name ?? ''}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void logout()}
          className="flex h-10 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
          aria-label="Sign out"
        >
          <LogOut className="h-4 w-4" />
          <span className="hidden md:inline">Sign out</span>
        </button>
      </div>
    </header>
  );
};

export default TopBar;
