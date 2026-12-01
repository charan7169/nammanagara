import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { AlertTriangle, ArrowRight, MapPin, Truck } from 'lucide-react';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type {
  ApiResponse,
  PaginatedResponse,
  ZonalComplaintSummary,
  ZonalOverviewStats,
} from '@/types';

function getStatusVariant(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (status === 'verified' || status === 'closed' || status === 'completed') return 'success';
  if (status === 'disputed') return 'danger';
  if (status === 'assigned' || status === 'driver_en_route' || status === 'collecting') return 'info';
  return 'warning';
}

export default function ZonalDashboardPage() {
  const overviewQuery = useQuery({
    queryKey: ['zonal-overview'],
    queryFn: () => api.get<ApiResponse<{ overview: ZonalOverviewStats }>>('/zonal/overview'),
  });

  const recentQuery = useQuery({
    queryKey: ['zonal-recent-complaints'],
    queryFn: () =>
      api.get<PaginatedResponse<ZonalComplaintSummary>>('/zonal/complaints?limit=5'),
  });

  if (overviewQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading zonal overview..." />;
  }

  if (overviewQuery.isError || !overviewQuery.data?.data?.overview) {
    return (
      <EmptyState
        icon="alert"
        title="Overview unavailable"
        description="Could not load zonal office metrics. Check your connection and try again."
      />
    );
  }

  const stats = overviewQuery.data.data.overview;
  const recentComplaints = recentQuery.data?.data ?? [];

  const complaintMetrics = [
    { label: 'Total Complaints', value: stats.totalComplaints, tone: 'text-neutral-900' },
    { label: 'Pending', value: stats.pendingComplaints, tone: 'text-amber-700' },
    { label: 'In Progress', value: stats.inProgressComplaints, tone: 'text-blue-700' },
    { label: 'Completed', value: stats.completedComplaints, tone: 'text-civic-800' },
    { label: 'Disputed', value: stats.disputedComplaints, tone: stats.disputedComplaints > 0 ? 'text-red-700' : 'text-neutral-900' },
    { label: 'Unallocated', value: stats.unallocatedComplaints, tone: stats.unallocatedComplaints > 0 ? 'text-amber-700' : 'text-neutral-900' },
  ];

  const unitMetrics = [
    { label: 'Active Collector Units', value: stats.activeCollectorUnits },
    { label: 'Available Units', value: stats.availableCollectorUnits },
    { label: 'Units On Duty', value: stats.onDutyCollectorUnits },
    { label: 'Overdue Tasks', value: stats.overdueTasks, alert: stats.overdueTasks > 0 },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Zonal Overview</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Live complaint status, area coverage, and Collector Unit readiness.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/zonal/units"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
          >
            <Truck className="h-4 w-4 text-civic-800" />
            Collector Units
          </Link>
          <Link
            to="/zonal/areas"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-civic-800 px-4 text-sm font-medium text-white hover:bg-civic-700"
          >
            <MapPin className="h-4 w-4" />
            Collection Areas
          </Link>
        </div>
      </header>

      {(stats.unallocatedComplaints > 0 || stats.overdueTasks > 0) && (
        <div className="space-y-2">
          {stats.unallocatedComplaints > 0 && (
            <Link
              to="/zonal/complaints?unallocatedOnly=true"
              className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 transition-colors hover:bg-amber-100/80"
            >
              <span className="flex items-center gap-2 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                {stats.unallocatedComplaints} complaint(s) fall outside configured collection areas and require area assignment.
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          )}
          {stats.overdueTasks > 0 && (
            <Link
              to="/zonal/tasks"
              className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 transition-colors hover:bg-red-100/80"
            >
              <span className="flex items-center gap-2 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-700" />
                {stats.overdueTasks} overdue collection task(s) need attention.
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          )}
        </div>
      )}

      <section aria-label="Complaint metrics">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-500">
          Complaints
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {complaintMetrics.map((item) => (
            <Card key={item.label} padding="md">
              <p className="text-xs font-medium text-neutral-500">{item.label}</p>
              <p className={`mt-2 text-2xl font-bold ${item.tone}`}>{item.value}</p>
            </Card>
          ))}
        </div>
      </section>

      <section aria-label="Collector Unit readiness">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-500">
          Collector Units & Operations
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {unitMetrics.map((item) => (
            <Card key={item.label} padding="md">
              <p className="text-xs font-medium text-neutral-500">{item.label}</p>
              <p
                className={`mt-2 text-2xl font-bold ${
                  item.alert ? 'text-red-700' : 'text-neutral-900'
                }`}
              >
                {item.value}
              </p>
            </Card>
          ))}
        </div>
      </section>

      <section aria-label="Recent complaints">
        <Card padding="none">
          <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
            <h2 className="text-base font-semibold text-neutral-900">Recent Complaints</h2>
            <Link
              to="/zonal/complaints"
              className="text-sm font-medium text-civic-800 hover:underline"
            >
              View all
            </Link>
          </div>

          {recentQuery.isLoading ? (
            <div className="p-6">
              <LoadingSpinner label="Loading recent complaints..." />
            </div>
          ) : recentComplaints.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon="clipboard"
                title="No complaints yet"
                description="Incoming citizen complaints in your zone will appear here."
              />
            </div>
          ) : (
            <ul className="divide-y divide-neutral-200">
              {recentComplaints.map((item) => (
                <li key={item.id}>
                  <Link
                    to={`/zonal/complaints?selected=${item.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-neutral-50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-neutral-900">
                          {item.complaintNumber}
                        </span>
                        <span className="text-xs capitalize text-neutral-500">
                          {item.wasteCategory.replace(/_/g, ' ')}
                        </span>
                        {item.requiresGeographicAllocation && (
                          <Badge variant="warning" size="sm">
                            Unallocated Area
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-sm text-neutral-600">
                        {item.address ??
                          `${item.latitude.toFixed(5)}, ${item.longitude.toFixed(5)}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-neutral-400">
                        {formatDistanceToNow(new Date(item.createdAt), { addSuffix: true })}
                      </span>
                      <Badge variant={getStatusVariant(item.status)}>
                        {item.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </div>
  );
}
