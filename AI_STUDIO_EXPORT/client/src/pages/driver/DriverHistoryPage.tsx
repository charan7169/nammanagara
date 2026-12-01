import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { MapPin } from 'lucide-react';
import { cn } from '@/utils/cn';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';

type DateFilter = 'today' | 'week' | 'month';

interface HistoryResponse {
  success: boolean;
  data: Array<{
    id: string;
    complaintNumber: string;
    address: string | null;
    wasteCategory: string;
    completedAt: string;
    verificationStatus: 'verified' | 'disputed' | 'pending_verification';
  }>;
  summary: { total: number; verifiedCount: number };
}

export default function DriverHistoryPage() {
  const [dateFilter, setDateFilter] = useState<DateFilter>('today');

  const historyQuery = useQuery({
    queryKey: ['driver-history', dateFilter],
    queryFn: () =>
      api.get<HistoryResponse>(`/driver/history?range=${dateFilter}`),
  });

  const items = historyQuery.data?.data ?? [];
  const total = historyQuery.data?.summary?.total ?? 0;
  const verifiedCount = historyQuery.data?.summary?.verifiedCount ?? 0;
  const verificationRate = total > 0 ? Math.round((verifiedCount / total) * 100) : 0;

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <header>
        <h1 className="text-xl font-bold text-neutral-900">Collection History</h1>
      </header>

      <div className="flex gap-2">
        {(['today', 'week', 'month'] as const).map((range) => (
          <button
            key={range}
            type="button"
            onClick={() => setDateFilter(range)}
            className={cn(
              'min-h-[44px] flex-1 rounded-lg text-sm font-semibold capitalize transition-colors',
              dateFilter === range
                ? 'bg-civic-800 text-white'
                : 'border border-neutral-300 bg-white text-neutral-700'
            )}
          >
            {range === 'today' ? 'Today' : range === 'week' ? 'This Week' : 'This Month'}
          </button>
        ))}
      </div>

      <Card className="p-4">
        <div className="flex items-center justify-around text-center">
          <div>
            <p className="text-2xl font-bold text-neutral-900">{total}</p>
            <p className="text-xs text-neutral-500">Collections</p>
          </div>
          <div className="h-8 w-px bg-neutral-200" />
          <div>
            <p className="text-2xl font-bold text-civic-800">{verificationRate}%</p>
            <p className="text-xs text-neutral-500">Verified</p>
          </div>
        </div>
      </Card>

      {historyQuery.isLoading ? (
        <LoadingSpinner label="Loading collection history..." />
      ) : items.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            icon="clipboard"
            title="No completed collections"
            description="Completed tasks for this time range will appear here."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id} className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-neutral-900">
                  {item.complaintNumber}
                </span>
                <Badge
                  variant={
                    item.verificationStatus === 'verified'
                      ? 'success'
                      : item.verificationStatus === 'disputed'
                        ? 'danger'
                        : 'warning'
                  }
                  size="sm"
                >
                  {item.verificationStatus.replace(/_/g, ' ')}
                </Badge>
              </div>
              <p className="flex items-center gap-1.5 text-sm text-neutral-700">
                <MapPin className="h-4 w-4 shrink-0 text-neutral-400" />
                <span className="truncate">{item.address ?? 'Location recorded'}</span>
              </p>
              <p className="text-xs text-neutral-500">
                {item.wasteCategory.replace(/_/g, ' ')} •{' '}
                {format(new Date(item.completedAt), 'd MMM yyyy, h:mm a')}
              </p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
