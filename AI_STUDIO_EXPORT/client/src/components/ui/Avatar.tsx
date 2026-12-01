import React, { useEffect, useState } from 'react';
import { cn } from '@/utils/cn';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface AvatarProps {
  src?: string | null;
  name?: string;
  alt?: string;
  fallback?: string;
  size?: AvatarSize;
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-16 w-16 text-xl',
};

function computeInitials(
  fallback?: string,
  name?: string,
  alt?: string
): string {
  if (fallback && fallback.trim()) {
    return fallback.trim().slice(0, 2).toUpperCase();
  }

  const label = (name ?? alt ?? '').trim();
  if (!label) return '?';

  const parts = label.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }

  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  alt,
  fallback,
  size = 'md',
  className,
}) => {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [src]);

  const label = alt ?? name ?? 'User avatar';
  const initials = computeInitials(fallback, name, alt);
  const showImage = Boolean(src) && !imageFailed;

  return (
    <div
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full',
        'border border-civic-200 bg-civic-100 font-semibold text-civic-800 select-none',
        SIZE_CLASSES[size],
        className
      )}
      aria-label={label}
    >
      {showImage ? (
        <img
          src={src ?? undefined}
          alt={label}
          className="h-full w-full object-cover"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </div>
  );
};

export default Avatar;
