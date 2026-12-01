import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CircleMarker, MapContainer, Popup, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { api } from '@/utils/api';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { ApiResponse } from '@/types';

interface DriverMapDashboard {
  activeSession: { id: string } | null;
  currentTask: {
    id: string;
    complaintNumber: string;
    address: string | null;
    latitude: number;
    longitude: number;
    priority: string;
  } | null;
  upcomingTasks: Array<{
    id: string;
    complaintNumber: string;
    address: string | null;
    latitude: number;
    longitude: number;
    priority: string;
  }>;
}

const BENGALURU_CENTER: [number, number] = [12.9716, 77.5946];

export default function DriverMapPage() {
  const navigate = useNavigate();
  const dashboardQuery = useQuery({
    queryKey: ['driver-dashboard'],
    queryFn: () =>
      api.get<ApiResponse<DriverMapDashboard>>('/driver/dashboard'),
  });

  if (dashboardQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading route map..." />;
  }

  const data = dashboardQuery.data?.data;
  const tasks = [
    ...(data?.currentTask ? [data.currentTask] : []),
    ...(data?.upcomingTasks ?? []),
  ];

  const center: [number, number] = tasks[0]
    ? [tasks[0].latitude, tasks[0].longitude]
    : BENGALURU_CENTER;

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <header>
        <h1 className="text-xl font-bold text-neutral-900">Collection Route Map</h1>
        <p className="text-xs text-neutral-500">
          {tasks.length} active pickup location(s) assigned to your Collector Unit
        </p>
      </header>

      <Card padding="none" className="overflow-hidden">
        <MapContainer center={center} zoom={13} className="h-[420px] w-full" scrollWheelZoom>
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {tasks.map((t, index) => (
            <CircleMarker
              key={t.id}
              center={[t.latitude, t.longitude]}
              radius={index === 0 ? 11 : 8}
              pathOptions={{
                color: index === 0 ? '#166534' : '#2563eb',
                fillColor: index === 0 ? '#22c55e' : '#3b82f6',
                fillOpacity: 0.9,
              }}
            >
              <Popup>
                <div className="space-y-1 text-xs">
                  <p className="font-bold">{t.complaintNumber}</p>
                  <p>{t.address ?? 'Location pin'}</p>
                  <button
                    type="button"
                    onClick={() => navigate(`/driver/task/${t.id}`)}
                    className="font-semibold text-civic-800 underline"
                  >
                    Open Task
                  </button>
                </div>
              </Popup>
            </CircleMarker>
          ))}
        </MapContainer>
      </Card>

      {tasks.length === 0 && (
        <EmptyState
          icon="map"
          title="No active pickup pins"
          description="Assigned collection locations will appear on the map when tasks are dispatched."
        />
      )}
    </div>
  );
}
