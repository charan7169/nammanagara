import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { AlertTriangle, Clock } from 'lucide-react';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { ApiResponse, ZonalTaskItem } from '@/types';

function taskVariant(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (status === 'completed') return 'success';
  if (status === 'failed' || status === 'cancelled') return 'danger';
  if (status === 'en_route' || status === 'arrived' || status === 'in_progress') return 'info';
  return 'warning';
}

export default function TaskMonitoringPage() {
  const tasksQuery = useQuery({
    queryKey: ['zonal-tasks'],
    queryFn: () => api.get<ApiResponse<{ tasks: ZonalTaskItem[] }>>('/zonal/tasks'),
  });

  if (tasksQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading collection tasks..." />;
  }

  const tasks = tasksQuery.data?.data?.tasks ?? [];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-neutral-900">Task Monitoring</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Track collection tasks dispatched to Collector Units and monitor SLA deadlines.
        </p>
      </header>

      {tasks.length === 0 ? (
        <Card padding="lg">
          <EmptyState
            icon="clipboard"
            title="No collection tasks yet"
            description="Collection tasks generated from citizen complaints will appear here."
          />
        </Card>
      ) : (
        <Card padding="none">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
              <thead className="bg-neutral-50 text-xs font-semibold uppercase text-neutral-500">
                <tr>
                  <th className="px-4 py-3">Complaint #</th>
                  <th className="px-4 py-3">Area / Location</th>
                  <th className="px-4 py-3">Collector Unit</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">SLA</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 bg-white">
                {tasks.map((task) => (
                  <tr key={task.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-3 font-semibold text-neutral-900">
                      {task.complaintNumber}
                      <span className="block text-xs font-normal capitalize text-neutral-500">
                        {task.wasteCategory.replace(/_/g, ' ')} • {task.priority}
                      </span>
                    </td>
                    <td className="max-w-xs px-4 py-3 text-neutral-700">
                      <p className="truncate">{task.collectionAreaName ?? 'Unallocated'}</p>
                      {task.address && (
                        <p className="truncate text-xs text-neutral-500">{task.address}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-neutral-700">
                      {task.unitCode ? (
                        <div>
                          <p className="font-medium text-neutral-900">
                            {task.unitCode} — {task.unitName}
                          </p>
                          <p className="text-xs text-neutral-500">
                            {task.driverName ?? 'No driver'} • {task.vehicleReg ?? 'No vehicle'}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-amber-700">Awaiting allocation</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={taskVariant(task.status)} size="sm">
                        {task.status.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {task.isEscalated ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Escalated
                        </span>
                      ) : task.completionDeadline ? (
                        <span className="inline-flex items-center gap-1 text-neutral-600">
                          <Clock className="h-3.5 w-3.5" />
                          Due {format(new Date(task.completionDeadline), 'd MMM, h:mm a')}
                        </span>
                      ) : (
                        <span className="text-neutral-400">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-neutral-500">
                      {format(new Date(task.createdAt), 'd MMM, h:mm a')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
