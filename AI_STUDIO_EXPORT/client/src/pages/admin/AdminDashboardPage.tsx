import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { Activity, CheckCircle2 } from 'lucide-react';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { ApiResponse } from '@/types';

interface AdminDashboardResponse {
  metrics: {
    totalCitizens: number;
    totalZonalOffices: number;
    totalCollectorUnits: number;
    activeCollectorUnits: number;
    totalVehicles: number;
    totalComplaints: number;
    pendingComplaints: number;
    resolvedComplaints: number;
    disputedComplaints: number;
    resolutionPercentage: number;
  };
  dailyTrends: Array<{ day: string; count: number }>;
  monthlyTrends: Array<{ month: string; count: number }>;
  zonePerformance: Array<{
    id: string;
    name: string;
    code: string;
    isActive: boolean;
    totalComplaints: number;
    resolvedComplaints: number;
    disputedComplaints: number;
    unitCount: number;
  }>;
  categoryDistribution: Array<{ wasteCategory: string; count: number }>;
  recentActivities: Array<{
    id: string;
    actorType: string;
    action: string;
    entityType: string;
    createdAt: string;
  }>;
  systemHealth: {
    database: string;
    postgisVersion: string;
    serverTime: string;
    uptimeSeconds: number;
  };
}

export default function AdminDashboardPage() {
  const dashboardQuery = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => api.get<ApiResponse<AdminDashboardResponse>>('/admin/dashboard'),
  });

  if (dashboardQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading platform overview..." />;
  }

  const data = dashboardQuery.data?.data;
  if (!data) {
    return (
      <EmptyState
        icon="alert"
        title="Dashboard unavailable"
        description="Could not load platform metrics."
      />
    );
  }

  const { metrics } = data;
  const maxDaily = Math.max(1, ...data.dailyTrends.map((d) => d.count));
  const maxMonthly = Math.max(1, ...data.monthlyTrends.map((m) => m.count));

  const kpis = [
    { label: 'Registered Citizens', value: metrics.totalCitizens },
    { label: 'Zonal Offices', value: metrics.totalZonalOffices },
    { label: 'Collector Units', value: `${metrics.activeCollectorUnits} / ${metrics.totalCollectorUnits}` },
    { label: 'Registered Vehicles', value: metrics.totalVehicles },
    { label: 'Total Complaints', value: metrics.totalComplaints },
    { label: 'Pending Complaints', value: metrics.pendingComplaints, tone: 'text-amber-700' },
    { label: 'Resolved Complaints', value: metrics.resolvedComplaints, tone: 'text-civic-800' },
    { label: 'Disputed Complaints', value: metrics.disputedComplaints, tone: metrics.disputedComplaints > 0 ? 'text-red-700' : undefined },
    { label: 'Resolution Rate', value: `${metrics.resolutionPercentage}%`, tone: 'text-civic-800' },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Platform Overview</h1>
          <p className="mt-1 text-sm text-neutral-500">
            City-wide waste collection monitoring, zonal performance, and system health.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-civic-200 bg-civic-50 px-3 py-2 text-xs font-medium text-civic-900">
          <CheckCircle2 className="h-4 w-4 text-civic-800" />
          <span>
            DB: {data.systemHealth.database} • PostGIS {data.systemHealth.postgisVersion.split(' ')[0]} • Uptime {Math.floor(data.systemHealth.uptimeSeconds / 60)}m
          </span>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {kpis.map((item) => (
          <Card key={item.label} padding="md">
            <p className="text-xs font-medium text-neutral-500">{item.label}</p>
            <p className={`mt-2 text-2xl font-bold ${item.tone ?? 'text-neutral-900'}`}>
              {item.value}
            </p>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-base font-semibold text-neutral-900">
            Daily Complaint Trend (Last 14 Days)
          </h2>
          {data.dailyTrends.length === 0 ? (
            <p className="mt-4 text-sm text-neutral-500">No complaints recorded in the last 14 days.</p>
          ) : (
            <div className="mt-4 flex h-40 items-end gap-2">
              {data.dailyTrends.map((d) => (
                <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[11px] font-semibold text-neutral-700">{d.count}</span>
                  <div
                    className="w-full rounded-t bg-civic-700"
                    style={{ height: `${Math.max(8, (d.count / maxDaily) * 110)}px` }}
                    title={`${d.day}: ${d.count}`}
                  />
                  <span className="text-[10px] text-neutral-500">{d.day.slice(5)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-base font-semibold text-neutral-900">
            Monthly Complaint Trend (Last 6 Months)
          </h2>
          {data.monthlyTrends.length === 0 ? (
            <p className="mt-4 text-sm text-neutral-500">No monthly trend data yet.</p>
          ) : (
            <div className="mt-4 flex h-40 items-end gap-3">
              {data.monthlyTrends.map((m) => (
                <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-xs font-semibold text-neutral-700">{m.count}</span>
                  <div
                    className="w-full rounded-t bg-civic-800"
                    style={{ height: `${Math.max(8, (m.count / maxMonthly) * 110)}px` }}
                    title={`${m.month}: ${m.count}`}
                  />
                  <span className="text-xs text-neutral-500">{m.month}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card padding="none" className="lg:col-span-2">
          <div className="border-b border-neutral-200 px-5 py-4">
            <h2 className="text-base font-semibold text-neutral-900">Zone-Wise Performance</h2>
          </div>
          {data.zonePerformance.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon="map"
                title="No Zonal Offices"
                description="Create Zonal Offices to view zone-wise complaint performance."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
                <thead className="bg-neutral-50 text-xs font-semibold uppercase text-neutral-500">
                  <tr>
                    <th className="px-4 py-3">Zone</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Units</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Resolved</th>
                    <th className="px-4 py-3">Disputed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 bg-white">
                  {data.zonePerformance.map((z) => (
                    <tr key={z.id}>
                      <td className="px-4 py-3 font-medium text-neutral-900">
                        {z.name} <span className="text-xs text-neutral-500">({z.code})</span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={z.isActive ? 'success' : 'neutral'} size="sm">
                          {z.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">{z.unitCount}</td>
                      <td className="px-4 py-3">{z.totalComplaints}</td>
                      <td className="px-4 py-3 font-semibold text-civic-800">{z.resolvedComplaints}</td>
                      <td className="px-4 py-3 text-red-700">{z.disputedComplaints}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-base font-semibold text-neutral-900">Recent Platform Activity</h2>
          {data.recentActivities.length === 0 ? (
            <p className="mt-4 text-sm text-neutral-500">No audit activity yet.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {data.recentActivities.map((act) => (
                <li key={act.id} className="flex items-start gap-2.5 text-xs">
                  <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-civic-800" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-neutral-900">{act.action}</p>
                    <p className="text-neutral-500">
                      {act.actorType} • {act.entityType} •{' '}
                      {formatDistanceToNow(new Date(act.createdAt), { addSuffix: true })}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="text-base font-semibold text-neutral-900">Waste Category Distribution</h2>
        {data.categoryDistribution.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">No complaints recorded yet.</p>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {data.categoryDistribution.map((c) => (
              <div
                key={c.wasteCategory}
                className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 text-center"
              >
                <p className="text-xs font-medium capitalize text-neutral-500">
                  {c.wasteCategory.replace(/_/g, ' ')}
                </p>
                <p className="mt-1 text-xl font-bold text-neutral-900">{c.count}</p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
