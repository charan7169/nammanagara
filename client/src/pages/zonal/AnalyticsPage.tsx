import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/utils/api';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { ApiResponse, ZonalAnalyticsData } from '@/types';

export default function AnalyticsPage() {
  const analyticsQuery = useQuery({
    queryKey: ['zonal-analytics'],
    queryFn: () =>
      api.get<ApiResponse<{ analytics: ZonalAnalyticsData }>>('/zonal/analytics'),
  });

  if (analyticsQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading zonal analytics..." />;
  }

  const data = analyticsQuery.data?.data?.analytics;
  if (!data) {
    return (
      <EmptyState
        icon="alert"
        title="Analytics unavailable"
        description="Could not load zonal performance metrics."
      />
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-neutral-900">Reports & Analytics</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Area-wise complaint resolution and Collector Unit operational metrics.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card padding="none">
          <div className="border-b border-neutral-200 px-5 py-4">
            <h2 className="text-base font-semibold text-neutral-900">
              Area-wise Performance
            </h2>
          </div>
          {data.areaPerformance.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon="map"
                title="No area data yet"
                description="Create collection areas to track area-wise complaint resolution."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
                <thead className="bg-neutral-50 text-xs font-semibold uppercase text-neutral-500">
                  <tr>
                    <th className="px-4 py-3">Area</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Resolved</th>
                    <th className="px-4 py-3">Disputed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 bg-white">
                  {data.areaPerformance.map((row) => (
                    <tr key={row.areaId}>
                      <td className="px-4 py-3 font-medium text-neutral-900">
                        {row.areaName}{' '}
                        <span className="text-xs text-neutral-500">({row.areaCode})</span>
                      </td>
                      <td className="px-4 py-3">{row.totalComplaints}</td>
                      <td className="px-4 py-3 font-semibold text-civic-800">
                        {row.resolvedComplaints}
                      </td>
                      <td className="px-4 py-3 text-red-700">{row.disputedComplaints}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card padding="none">
          <div className="border-b border-neutral-200 px-5 py-4">
            <h2 className="text-base font-semibold text-neutral-900">
              Collector Unit Performance
            </h2>
          </div>
          {data.unitPerformance.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon="clipboard"
                title="No Collector Units yet"
                description="Create Collector Units to monitor completed and pending tasks."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
                <thead className="bg-neutral-50 text-xs font-semibold uppercase text-neutral-500">
                  <tr>
                    <th className="px-4 py-3">Unit</th>
                    <th className="px-4 py-3">Driver</th>
                    <th className="px-4 py-3">Completed</th>
                    <th className="px-4 py-3">Pending</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 bg-white">
                  {data.unitPerformance.map((u) => (
                    <tr key={u.unitId}>
                      <td className="px-4 py-3 font-medium text-neutral-900">
                        {u.unitCode} — {u.unitName}
                      </td>
                      <td className="px-4 py-3 text-neutral-600">{u.driverName ?? '—'}</td>
                      <td className="px-4 py-3 font-semibold text-civic-800">
                        {u.completedTasks}
                      </td>
                      <td className="px-4 py-3">{u.pendingTasks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="text-base font-semibold text-neutral-900">
          Complaints by Waste Category
        </h2>
        {data.categoryBreakdown.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-500">No complaints recorded in this zone yet.</p>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {data.categoryBreakdown.map((c) => (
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
