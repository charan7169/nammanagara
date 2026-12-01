import { useQuery } from '@tanstack/react-query';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { ApiResponse } from '@/types';

interface AdminCollectorItem {
  id: string;
  unitCode: string;
  name: string;
  dutyStatus: string;
  isAvailable: boolean;
  isActive: boolean;
  zonalOfficeName: string;
  zonalOfficeCode: string;
  driverName: string | null;
  vehicleReg: string | null;
  vehicleType: string | null;
  completedTasks: number;
  pendingTasks: number;
}

export default function AdminCollectorsPage() {
  const collectorsQuery = useQuery({
    queryKey: ['admin-collectors'],
    queryFn: () =>
      api.get<ApiResponse<{ collectors: AdminCollectorItem[] }>>('/admin/collectors'),
  });

  if (collectorsQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading Collector Units..." />;
  }

  const collectors = collectorsQuery.data?.data?.collectors ?? [];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-neutral-900">Collector Units Oversight</h1>
        <p className="mt-1 text-sm text-neutral-500">
          City-wide visibility of Collector Units, duty status, and task completion metrics.
        </p>
      </header>

      {collectors.length === 0 ? (
        <Card padding="lg">
          <EmptyState icon="clipboard" title="No Collector Units" description="No Collector Units registered across zones." />
        </Card>
      ) : (
        <Card padding="none">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
              <thead className="bg-neutral-50 text-xs font-semibold uppercase text-neutral-500">
                <tr>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Zonal Office</th>
                  <th className="px-4 py-3">Driver & Vehicle</th>
                  <th className="px-4 py-3">Duty Status</th>
                  <th className="px-4 py-3">Completed</th>
                  <th className="px-4 py-3">Pending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 bg-white">
                {collectors.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-semibold text-neutral-900">
                      {u.unitCode} — {u.name}
                    </td>
                    <td className="px-4 py-3">
                      {u.zonalOfficeName} <span className="text-xs text-neutral-500">({u.zonalOfficeCode})</span>
                    </td>
                    <td className="px-4 py-3 text-neutral-700">
                      {u.driverName ?? 'Unassigned'} • {u.vehicleReg ?? 'No vehicle'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={u.dutyStatus === 'off_duty' ? 'neutral' : 'success'} size="sm" dot>
                        {u.dutyStatus.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-semibold text-civic-800">{u.completedTasks}</td>
                    <td className="px-4 py-3">{u.pendingTasks}</td>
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
