import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapContainer, Polygon, Popup, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import toast from 'react-hot-toast';
import { ArrowLeft } from 'lucide-react';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { ApiResponse, Coordinate } from '@/types';

interface ZoneDetailData {
  office: {
    id: string;
    name: string;
    code: string;
    address: string;
    city: string;
    state: string;
    phone: string | null;
    email: string | null;
    isActive: boolean;
    boundary: Coordinate[];
  };
  staff: Array<{ id: string; name: string; email: string; role: string; isActive: boolean }>;
  collectionAreas: Array<{
    id: string;
    name: string;
    code: string;
    wardNumber: string | null;
    isActive: boolean;
    boundary: Coordinate[];
  }>;
  collectorUnits: Array<{
    id: string;
    unitCode: string;
    name: string;
    dutyStatus: string;
    isActive: boolean;
    driverName: string | null;
    vehicleReg: string | null;
  }>;
  vehicles: Array<{
    id: string;
    registrationNumber: string;
    vehicleType: string;
    capacityKg: number | null;
    isActive: boolean;
  }>;
  complaintStats: { total: number; pending: number; resolved: number; disputed: number };
}

export default function AdminZoneDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');

  const detailQuery = useQuery({
    queryKey: ['admin-zone-detail', id],
    enabled: Boolean(id),
    queryFn: () => api.get<ApiResponse<ZoneDetailData>>(`/admin/zones/${id}`),
  });

  const updateMutation = useMutation({
    mutationFn: () => api.patch(`/admin/zones/${id}`, { name, address, phone: phone || null }),
    onSuccess: () => {
      toast.success('Zonal Office updated');
      setEditing(false);
      void queryClient.invalidateQueries({ queryKey: ['admin-zone-detail', id] });
      void queryClient.invalidateQueries({ queryKey: ['admin-zones'] });
    },
    onError: (err: Error) => toast.error(err.message || 'Update failed'),
  });

  if (detailQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading Zonal Office..." />;
  }

  const data = detailQuery.data?.data;
  if (!data) {
    return (
      <EmptyState
        icon="alert"
        title="Zonal Office not found"
        description="This office may not exist."
      />
    );
  }

  const { office } = data;
  const allPolygons = [
    ...(office.boundary.length >= 3 ? [{ id: office.id, name: office.name, boundary: office.boundary, primary: true }] : []),
    ...data.collectionAreas
      .filter((a) => a.boundary.length >= 3)
      .map((a) => ({ id: a.id, name: `${a.name} (${a.code})`, boundary: a.boundary, primary: false })),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/admin/zones')}
            className="rounded-lg p-2 hover:bg-neutral-200"
            aria-label="Back to zones"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-neutral-900">{office.name}</h1>
              <Badge variant={office.isActive ? 'success' : 'neutral'}>
                {office.isActive ? 'Active' : 'Inactive'}
              </Badge>
            </div>
            <p className="text-sm text-neutral-500">
              {office.code} • {office.address}, {office.city}
            </p>
          </div>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            setName(office.name);
            setAddress(office.address);
            setPhone(office.phone ?? '');
            setEditing((v) => !v);
          }}
        >
          {editing ? 'Cancel Edit' : 'Edit Office'}
        </Button>
      </div>

      {editing && (
        <Card>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate();
            }}
            className="grid grid-cols-1 gap-4 sm:grid-cols-3"
          >
            <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
            <Input label="Address" value={address} onChange={(e) => setAddress(e.target.value)} required />
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <div className="sm:col-span-3 flex justify-end">
              <Button type="submit" loading={updateMutation.isPending}>
                Save Changes
              </Button>
            </div>
          </form>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card padding="md">
          <p className="text-xs text-neutral-500">Total Complaints</p>
          <p className="mt-1 text-2xl font-bold">{data.complaintStats.total}</p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-neutral-500">Pending</p>
          <p className="mt-1 text-2xl font-bold text-amber-700">{data.complaintStats.pending}</p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-neutral-500">Resolved</p>
          <p className="mt-1 text-2xl font-bold text-civic-800">{data.complaintStats.resolved}</p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-neutral-500">Disputed</p>
          <p className="mt-1 text-2xl font-bold text-red-700">{data.complaintStats.disputed}</p>
        </Card>
      </div>

      <Card padding="none" className="overflow-hidden">
        <MapContainer center={[12.9716, 77.5946]} zoom={12} className="h-72 w-full" scrollWheelZoom={false}>
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {allPolygons.map((p) => (
            <Polygon
              key={p.id}
              positions={p.boundary.map((pt) => [pt.lat, pt.lng])}
              pathOptions={{
                color: p.primary ? '#14532d' : '#16a34a',
                fillOpacity: p.primary ? 0.15 : 0.25,
              }}
            >
              <Popup>{p.name}</Popup>
            </Polygon>
          ))}
        </MapContainer>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card padding="none">
          <div className="border-b border-neutral-200 px-5 py-3">
            <h2 className="text-sm font-semibold text-neutral-900">Office Staff ({data.staff.length})</h2>
          </div>
          <ul className="divide-y divide-neutral-200 text-sm">
            {data.staff.map((s) => (
              <li key={s.id} className="flex items-center justify-between px-5 py-3">
                <div>
                  <p className="font-medium text-neutral-900">{s.name}</p>
                  <p className="text-xs text-neutral-500">{s.email}</p>
                </div>
                <Badge variant={s.isActive ? 'info' : 'neutral'} size="sm">
                  {s.role}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>

        <Card padding="none">
          <div className="border-b border-neutral-200 px-5 py-3">
            <h2 className="text-sm font-semibold text-neutral-900">
              Collector Units ({data.collectorUnits.length})
            </h2>
          </div>
          <ul className="divide-y divide-neutral-200 text-sm">
            {data.collectorUnits.map((u) => (
              <li key={u.id} className="flex items-center justify-between px-5 py-3">
                <div>
                  <p className="font-medium text-neutral-900">
                    {u.unitCode} — {u.name}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {u.driverName ?? 'No driver'} • {u.vehicleReg ?? 'No vehicle'}
                  </p>
                </div>
                <Badge variant={u.isActive ? 'success' : 'neutral'} size="sm">
                  {u.dutyStatus.replace(/_/g, ' ')}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
