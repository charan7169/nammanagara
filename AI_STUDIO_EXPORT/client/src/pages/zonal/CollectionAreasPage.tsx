import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CircleMarker,
  MapContainer,
  Polygon,
  Popup,
  TileLayer,
  useMapEvents,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import toast from 'react-hot-toast';
import { Edit2, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { ApiResponse, Coordinate, ZonalCollectionArea } from '@/types';

const BENGALURU_CENTER: [number, number] = [12.9716, 77.5946];

function BoundaryDrawerEvents({
  enabled,
  onAddPoint,
}: {
  enabled: boolean;
  onAddPoint: (pt: Coordinate) => void;
}) {
  useMapEvents({
    click(e) {
      if (enabled) {
        onAddPoint({ lat: Number(e.latlng.lat.toFixed(6)), lng: Number(e.latlng.lng.toFixed(6)) });
      }
    },
  });
  return null;
}

export default function CollectionAreasPage() {
  const queryClient = useQueryClient();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingArea, setEditingArea] = useState<ZonalCollectionArea | null>(null);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [wardNumber, setWardNumber] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [draftPoints, setDraftPoints] = useState<Coordinate[]>([]);

  const areasQuery = useQuery({
    queryKey: ['zonal-areas'],
    queryFn: () => api.get<ApiResponse<{ areas: ZonalCollectionArea[] }>>('/zonal/areas'),
  });

  const saveAreaMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        wardNumber: wardNumber.trim() || null,
        isActive,
        coordinates: draftPoints,
      };
      if (editingArea) {
        return api.put<ApiResponse<{ area: ZonalCollectionArea }>>(
          `/zonal/areas/${editingArea.id}`,
          payload
        );
      }
      return api.post<ApiResponse<{ area: ZonalCollectionArea }>>('/zonal/areas', payload);
    },
    onSuccess: () => {
      toast.success(editingArea ? 'Collection area updated' : 'Collection area created');
      closeEditor();
      void queryClient.invalidateQueries({ queryKey: ['zonal-areas'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not save collection area');
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ areaId, nextActive }: { areaId: string; nextActive: boolean }) =>
      api.patch<ApiResponse<{ area: ZonalCollectionArea }>>(`/zonal/areas/${areaId}/status`, {
        isActive: nextActive,
      }),
    onSuccess: () => {
      toast.success('Collection area status updated');
      void queryClient.invalidateQueries({ queryKey: ['zonal-areas'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not update status');
    },
  });

  const areas = areasQuery.data?.data?.areas ?? [];

  const openCreate = () => {
    setEditingArea(null);
    setName('');
    setCode('');
    setWardNumber('');
    setIsActive(true);
    setDraftPoints([]);
    setEditorOpen(true);
  };

  const openEdit = (area: ZonalCollectionArea) => {
    setEditingArea(area);
    setName(area.name);
    setCode(area.code);
    setWardNumber(area.wardNumber ?? '');
    setIsActive(area.isActive);
    // Strip closing duplicate vertex so user edits distinct corners
    const pts = area.boundary;
    const trimmed =
      pts.length > 3 &&
      pts[0].lat === pts[pts.length - 1].lat &&
      pts[0].lng === pts[pts.length - 1].lng
        ? pts.slice(0, -1)
        : pts;
    setDraftPoints(trimmed);
    setEditorOpen(true);
  };

  const closeEditor = () => {
    setEditorOpen(false);
    setEditingArea(null);
    setDraftPoints([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (draftPoints.length < 3) {
      toast.error('Click at least 3 boundary points on the map');
      return;
    }
    saveAreaMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Collection Areas</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Manage ward boundaries used for automatic PostGIS complaint routing and Collector Unit coverage.
          </p>
        </div>
        <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
          Create Collection Area
        </Button>
      </header>

      <Card padding="none" className="overflow-hidden">
        <MapContainer
          center={BENGALURU_CENTER}
          zoom={12}
          className="h-80 w-full"
          scrollWheelZoom
        >
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {areas.map((area) =>
            area.boundary.length >= 3 ? (
              <Polygon
                key={area.id}
                positions={area.boundary.map((pt) => [pt.lat, pt.lng])}
                pathOptions={{
                  color: area.isActive ? '#166534' : '#737373',
                  fillColor: area.isActive ? '#22c55e' : '#a3a3a3',
                  fillOpacity: area.isActive ? 0.22 : 0.12,
                  weight: 2,
                }}
              >
                <Popup>
                  <div className="text-xs">
                    <p className="font-semibold">{area.name}</p>
                    <p>Code: {area.code}{area.wardNumber ? ` • Ward ${area.wardNumber}` : ''}</p>
                    <p>Complaints: {area.complaintCount} • Units: {area.assignedUnitCount}</p>
                  </div>
                </Popup>
              </Polygon>
            ) : null
          )}
        </MapContainer>
      </Card>

      {areasQuery.isLoading ? (
        <LoadingSpinner label="Loading collection areas..." />
      ) : areas.length === 0 ? (
        <Card padding="lg">
          <EmptyState
            icon="map"
            title="No collection areas configured"
            description="Create your first collection area and draw its polygon boundary so citizen complaints are automatically routed."
            action={
              <Button onClick={openCreate} leftIcon={<Plus className="h-4 w-4" />}>
                Create Collection Area
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {areas.map((area) => (
            <Card key={area.id} className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-neutral-900">{area.name}</h2>
                    <p className="text-xs text-neutral-500">
                      {area.code}
                      {area.wardNumber ? ` • Ward ${area.wardNumber}` : ''}
                    </p>
                  </div>
                  <Badge variant={area.isActive ? 'success' : 'neutral'}>
                    {area.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </div>

                <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-neutral-50 p-3 text-center text-xs">
                  <div>
                    <dt className="text-neutral-500">Complaints</dt>
                    <dd className="mt-0.5 text-base font-bold text-neutral-900">
                      {area.complaintCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Resolved</dt>
                    <dd className="mt-0.5 text-base font-bold text-civic-800">
                      {area.resolvedComplaintCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Units</dt>
                    <dd className="mt-0.5 text-base font-bold text-neutral-900">
                      {area.assignedUnitCount}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="flex items-center gap-2 border-t border-neutral-100 pt-3">
                <Button
                  size="sm"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => openEdit(area)}
                  leftIcon={<Edit2 className="h-3.5 w-3.5" />}
                >
                  Edit Boundary
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={toggleStatusMutation.isPending}
                  onClick={() =>
                    toggleStatusMutation.mutate({
                      areaId: area.id,
                      nextActive: !area.isActive,
                    })
                  }
                >
                  {area.isActive ? 'Deactivate' : 'Activate'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingArea ? 'Edit collection area' : 'Create collection area'}
        >
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
              <h2 className="text-lg font-bold text-neutral-900">
                {editingArea ? `Edit ${editingArea.name}` : 'New Collection Area'}
              </h2>
              <button
                type="button"
                onClick={closeEditor}
                className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="Area Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Jayanagar 4th Block"
                  required
                />
                <Input
                  label="Area Code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="JAY-04"
                  required
                />
                <Input
                  label="Ward Number (optional)"
                  value={wardNumber}
                  onChange={(e) => setWardNumber(e.target.value)}
                  placeholder="168"
                />
              </div>

              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-neutral-800">
                      Draw Geographical Boundary ({draftPoints.length} points)
                    </p>
                    <p className="text-xs text-neutral-500">
                      Click on the map to place polygon vertices in order (minimum 3 points).
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={draftPoints.length === 0}
                      onClick={() => setDraftPoints((pts) => pts.slice(0, -1))}
                      leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                    >
                      Undo Point
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={draftPoints.length === 0}
                      onClick={() => setDraftPoints([])}
                      leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                    >
                      Clear
                    </Button>
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-neutral-300">
                  <MapContainer
                    center={
                      draftPoints[0]
                        ? [draftPoints[0].lat, draftPoints[0].lng]
                        : BENGALURU_CENTER
                    }
                    zoom={14}
                    className="h-72 w-full cursor-crosshair"
                    scrollWheelZoom
                  >
                    <TileLayer
                      attribution='&copy; OpenStreetMap contributors'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    <BoundaryDrawerEvents
                      enabled
                      onAddPoint={(pt) => setDraftPoints((prev) => [...prev, pt])}
                    />
                    {draftPoints.map((pt, idx) => (
                      <CircleMarker
                        key={`${pt.lat}-${pt.lng}-${idx}`}
                        center={[pt.lat, pt.lng]}
                        radius={6}
                        pathOptions={{ color: '#166534', fillColor: '#16a34a', fillOpacity: 1 }}
                      />
                    ))}
                    {draftPoints.length >= 3 && (
                      <Polygon
                        positions={draftPoints.map((pt) => [pt.lat, pt.lng])}
                        pathOptions={{ color: '#166534', fillColor: '#22c55e', fillOpacity: 0.25 }}
                      />
                    )}
                  </MapContainer>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-neutral-200 pt-4">
                <label className="inline-flex items-center gap-2 text-sm text-neutral-700">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 rounded border-neutral-300 text-civic-800"
                  />
                  Area active for automatic complaint routing
                </label>

                <div className="flex gap-2">
                  <Button type="button" variant="secondary" onClick={closeEditor}>
                    Cancel
                  </Button>
                  <Button type="submit" loading={saveAreaMutation.isPending}>
                    {editingArea ? 'Save Changes' : 'Create Area'}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
