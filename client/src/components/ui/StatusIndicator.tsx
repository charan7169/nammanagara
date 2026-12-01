import React from 'react';
import { cn } from '@/utils/cn';
import {
  ComplaintStatus,
  DriverStatus,
  IncentiveStatus,
  Priority,
  TaskStatus,
} from '@/types';

export type StatusValue =
  | ComplaintStatus
  | TaskStatus
  | DriverStatus
  | Priority
  | IncentiveStatus
  | string;

export interface StatusIndicatorProps {
  status: StatusValue;
  label?: string;
  size?: 'sm' | 'md';
  pulse?: boolean;
  className?: string;
}

interface StatusStyle {
  label: string;
  dotClass: string;
  textClass: string;
}

const STATUS_STYLES: Record<string, StatusStyle> = {
  // ComplaintStatus
  [ComplaintStatus.SUBMITTED]: {
    label: 'Submitted',
    dotClass: 'bg-neutral-500',
    textClass: 'text-neutral-700',
  },
  [ComplaintStatus.ASSIGNED]: {
    label: 'Assigned',
    dotClass: 'bg-blue-600',
    textClass: 'text-blue-800',
  },
  [ComplaintStatus.DRIVER_EN_ROUTE]: {
    label: 'Driver En Route',
    dotClass: 'bg-indigo-600',
    textClass: 'text-indigo-800',
  },
  [ComplaintStatus.COLLECTING]: {
    label: 'Collecting',
    dotClass: 'bg-amber-600',
    textClass: 'text-amber-800',
  },
  [ComplaintStatus.COMPLETED]: {
    label: 'Completed',
    dotClass: 'bg-civic-600',
    textClass: 'text-civic-800',
  },
  [ComplaintStatus.AWAITING_VERIFICATION]: {
    label: 'Awaiting Verification',
    dotClass: 'bg-amber-600',
    textClass: 'text-amber-800',
  },
  [ComplaintStatus.VERIFIED]: {
    label: 'Verified',
    dotClass: 'bg-green-600',
    textClass: 'text-green-800',
  },
  [ComplaintStatus.DISPUTED]: {
    label: 'Disputed',
    dotClass: 'bg-red-600',
    textClass: 'text-red-800',
  },
  [ComplaintStatus.REOPENED]: {
    label: 'Reopened',
    dotClass: 'bg-orange-600',
    textClass: 'text-orange-800',
  },
  [ComplaintStatus.CLOSED]: {
    label: 'Closed',
    dotClass: 'bg-neutral-500',
    textClass: 'text-neutral-700',
  },

  // TaskStatus
  [TaskStatus.PENDING]: {
    label: 'Pending',
    dotClass: 'bg-neutral-500',
    textClass: 'text-neutral-700',
  },
  [TaskStatus.EN_ROUTE]: {
    label: 'En Route',
    dotClass: 'bg-blue-600',
    textClass: 'text-blue-800',
  },
  [TaskStatus.ARRIVED]: {
    label: 'Arrived',
    dotClass: 'bg-cyan-600',
    textClass: 'text-cyan-800',
  },
  [TaskStatus.IN_PROGRESS]: {
    label: 'In Progress',
    dotClass: 'bg-amber-600',
    textClass: 'text-amber-800',
  },
  [TaskStatus.FAILED]: {
    label: 'Failed',
    dotClass: 'bg-red-600',
    textClass: 'text-red-800',
  },
  [TaskStatus.CANCELLED]: {
    label: 'Cancelled',
    dotClass: 'bg-neutral-400',
    textClass: 'text-neutral-700',
  },

  // DriverStatus
  [DriverStatus.OFF_DUTY]: {
    label: 'Off Duty',
    dotClass: 'bg-neutral-400',
    textClass: 'text-neutral-700',
  },
  [DriverStatus.AVAILABLE]: {
    label: 'Available',
    dotClass: 'bg-green-600',
    textClass: 'text-green-800',
  },
  [DriverStatus.RETURNING]: {
    label: 'Returning',
    dotClass: 'bg-blue-600',
    textClass: 'text-blue-800',
  },
  [DriverStatus.BREAK]: {
    label: 'On Break',
    dotClass: 'bg-amber-600',
    textClass: 'text-amber-800',
  },

  // Priority
  [Priority.LOW]: {
    label: 'Low',
    dotClass: 'bg-green-600',
    textClass: 'text-green-800',
  },
  [Priority.MEDIUM]: {
    label: 'Medium',
    dotClass: 'bg-amber-600',
    textClass: 'text-amber-800',
  },
  [Priority.HIGH]: {
    label: 'High',
    dotClass: 'bg-orange-600',
    textClass: 'text-orange-800',
  },
  [Priority.URGENT]: {
    label: 'Urgent',
    dotClass: 'bg-red-600',
    textClass: 'text-red-800',
  },

  // Incentive / Common Aliases
  [IncentiveStatus.CONFIRMED]: {
    label: 'Confirmed',
    dotClass: 'bg-green-600',
    textClass: 'text-green-800',
  },
  [IncentiveStatus.REVOKED]: {
    label: 'Revoked',
    dotClass: 'bg-red-600',
    textClass: 'text-red-800',
  },
  active: {
    label: 'Active',
    dotClass: 'bg-green-600',
    textClass: 'text-green-800',
  },
  inactive: {
    label: 'Inactive',
    dotClass: 'bg-neutral-400',
    textClass: 'text-neutral-700',
  },
  on_duty: {
    label: 'On Duty',
    dotClass: 'bg-green-600',
    textClass: 'text-green-800',
  },
  resolved: {
    label: 'Resolved',
    dotClass: 'bg-green-600',
    textClass: 'text-green-800',
  },
  escalated: {
    label: 'Escalated',
    dotClass: 'bg-red-600',
    textClass: 'text-red-800',
  },
  pending_verification: {
    label: 'Pending Verification',
    dotClass: 'bg-amber-600',
    textClass: 'text-amber-800',
  },
};

function formatFallbackLabel(status: string): string {
  return status
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  status,
  label,
  size = 'md',
  pulse = false,
  className,
}) => {
  const normalizedKey = String(status).toLowerCase().trim();
  const style = STATUS_STYLES[normalizedKey] ?? {
    label: formatFallbackLabel(String(status)),
    dotClass: 'bg-neutral-500',
    textClass: 'text-neutral-700',
  };

  const displayLabel = label ?? style.label;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 font-medium',
        size === 'sm' ? 'text-xs' : 'text-sm',
        style.textClass,
        className
      )}
    >
      <span className="relative flex h-2.5 w-2.5 shrink-0 items-center justify-center">
        {pulse && (
          <span
            className={cn(
              'absolute inline-flex h-full w-full animate-ping rounded-full opacity-75',
              style.dotClass
            )}
            aria-hidden="true"
          />
        )}
        <span
          className={cn(
            'relative inline-flex rounded-full',
            size === 'sm' ? 'h-2 w-2' : 'h-2.5 w-2.5',
            style.dotClass
          )}
          aria-hidden="true"
        />
      </span>
      <span>{displayLabel}</span>
    </span>
  );
};

export default StatusIndicator;
