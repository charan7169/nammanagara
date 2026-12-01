import React from 'react';
import {
  AlertTriangle,
  ClipboardList,
  Inbox,
  MapPin,
  Search,
  Truck,
} from 'lucide-react';
import { cn } from '@/utils/cn';
import { Button } from '@/components/ui/Button';

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary';
}

export interface EmptyStateProps {
  icon?: React.ReactNode | string;
  title?: string;
  message?: string;
  description?: string;
  action?: React.ReactNode | EmptyStateAction;
  className?: string;
}

const NAMED_ICONS: Record<string, React.ReactNode> = {
  clipboard: <ClipboardList className="h-8 w-8 text-neutral-400" />,
  inbox: <Inbox className="h-8 w-8 text-neutral-400" />,
  search: <Search className="h-8 w-8 text-neutral-400" />,
  map: <MapPin className="h-8 w-8 text-neutral-400" />,
  truck: <Truck className="h-8 w-8 text-neutral-400" />,
  alert: <AlertTriangle className="h-8 w-8 text-neutral-400" />,
};

function isActionConfig(
  action: EmptyStateProps['action']
): action is EmptyStateAction {
  return (
    typeof action === 'object' &&
    action !== null &&
    !React.isValidElement(action) &&
    'label' in action &&
    'onClick' in action
  );
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  message,
  description,
  action,
  className,
}) => {
  const headingText = title ?? message ?? 'Nothing here yet';

  const renderedIcon =
    typeof icon === 'string'
      ? NAMED_ICONS[icon.toLowerCase()] ?? NAMED_ICONS.inbox
      : icon ?? NAMED_ICONS.inbox;

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center px-4 py-12 text-center',
        className
      )}
    >
      <div
        className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100"
        aria-hidden="true"
      >
        {renderedIcon}
      </div>

      <h3 className="text-base font-semibold text-neutral-900">{headingText}</h3>

      {description && (
        <p className="mt-1.5 max-w-sm text-sm text-neutral-600">{description}</p>
      )}

      {action && (
        <div className="mt-5">
          {isActionConfig(action) ? (
            <Button
              variant={action.variant ?? 'primary'}
              onClick={action.onClick}
            >
              {action.label}
            </Button>
          ) : (
            action
          )}
        </div>
      )}
    </div>
  );
};

export default EmptyState;
