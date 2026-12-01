import { useQuery } from '@tanstack/react-query';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { ApiResponse } from '@/types';

interface AdminVehicleItem {
  id: string;
  registrationNumber: string;
  vehicleType: string;
  capacityKg: number | null;
  isAvailable: boolean;
  isActive: boolean;
  zonalOfficeName: string;
  zonalOfficeCode: string;
  assignedUnitCode: string | null;
  assignedUnitName: string | null;
}

export default function AdminVehiclesPage() {
  const vehiclesQuery = useQuery({
    queryKey: ['admin-vehicles'],
    queryFn: () => api.get<ApiResponse<{ vehicles: AdminVehicleItem[] }>>('/admin/vehicles'),
  });

  if (vehiclesQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading fleet..." />;
  }

  const vehicles = vehiclesQuery.data?.data?.vehicles ?? [];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-neutral-900">Vehicles Oversight</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Registered municipal waste collection fleet across all Zonal Offices.
        </p>
      </header>

      {vehicles.length === 0 ? (
        <Card padding="lg">
          <EmptyState icon="clipboard" title="No vehicles registered" description="Vehicles registered through Collector Units will appear here." />
        </Card>
      ) : (
        <Card padding="none">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
              <thead className="bg-neutral-50 text-xs font-semibold uppercase text-neutral-500">
                <tr>
                  <th className="px-4 py-3">Registration #</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Capacity</th>
                  <th className="px-4 py-3">Zonal Office</th>
                  <th className="px-4 py-3">Collector Unit</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 bg-white">
                {vehicles.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-3 font-semibold text-neutral-900">{v.registrationNumber}</td>
                    <td className="px-4 py-3 capitalize">{v.vehicleType.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3">{v.capacityKg ? `${v.capacityKg} kg` : '—'}</td>
                    <td className="px-4 py-3">
                      {v.zonalOfficeName} <span className="text-xs text-neutral-500">({v.zonalOfficeCode})</span>
                    </td>
                    <td className="px-4 py-3">
                      {v.assignedUnitCode ? `${v.assignedUnitCode} — ${v.assignedUnitName}` : 'Unassigned'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={v.isActive ? (v.isAvailable ? 'success' : 'info') : 'neutral'} size="sm">
                        {v.isActive ? (v.isAvailable ? 'Available' : 'In Use') : 'Inactive'}
                      </Badge>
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
