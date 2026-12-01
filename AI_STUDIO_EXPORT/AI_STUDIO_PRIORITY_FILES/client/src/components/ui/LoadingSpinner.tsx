import React from 'react';
import { cn } from '@/utils/cn';

export type SpinnerSize = 'sm' | 'md' | 'lg';

export interface LoadingSpinnerProps {
  size?: SpinnerSize;
  fullPage?: boolean;
  label?: string;
  className?: string;
}

const SIZE_CLASSES: Record<SpinnerSize, string> = {
  sm: 'h-4 w-4 border-2',
  md: 'h-6 w-6 border-2',
  lg: 'h-10 w-10 border-[3px]',
};

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  size = 'md',
  fullPage = false,
  label = 'Loading...',
  className,
}) => {
  const spinner = (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center justify-center"
    >
      <span
        className={cn(
          'inline-block animate-spin rounded-full border-current border-t-transparent',
          fullPage ? 'text-civic-800' : 'text-current',
          SIZE_CLASSES[size],
          className
        )}
        aria-hidden="true"
      />
      <span className="sr-only">{label}</span>
    </span>
  );

  if (fullPage) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center gap-3 bg-neutral-50 px-4">
        {spinner}
        {label && (
          <p className="text-sm font-medium text-neutral-700">{label}</p>
        )}
      </div>
    );
  }

  return spinner;
};

export default LoadingSpinner;
