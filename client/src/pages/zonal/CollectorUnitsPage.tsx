import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import {
  History,
  MapPin,
  Plus,
  RefreshCw,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import {
  VehicleType,
  type ApiResponse,
  type AvailableUnitResources,
  type CollectorUnitDetail,
  type CollectorUnitSummary,
  type ZonalCollectionArea,
} from '@/types';

function dutyStatusVariant(status: string): 'success' | 'warning' | 'info' | 'neutral' {
  if (status === 'available') return 'success';
  if (status === 'en_route' || status === 'collecting') return 'info';
  if (status === 'break' || status === 'returning') return 'warning';
  return 'neutral';
}

export default function CollectorUnitsPage() {
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [detailUnitId, setDetailUnitId] = useState<string | null>(null);
  const [replaceModal, setReplaceModal] = useState<{
    type: 'driver' | 'vehicle';
    unit: CollectorUnitSummary;
  } | null>(null);
  const [areasModalUnit, setAreasModalUnit] = useState<CollectorUnitSummary | null>(null);

  // Create Unit Form State
  const [unitCode, setUnitCode] = useState('');
  const [unitName, setUnitName] = useState('');
  const [driverMode, setDriverMode] = useState<'existing' | 'new'>('new');
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [driverEmail, setDriverEmail] = useState('');
  const [driverLicense, setDriverLicense] = useState('');
  const [driverPassword, setDriverPassword] = useState('');

  const [vehicleMode, setVehicleMode] = useState<'existing' | 'new'>('new');
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [vehicleReg, setVehicleReg] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>(VehicleType.AUTO);
  const [vehicleCapacity, setVehicleCapacity] = useState('500');
  const [selectedAreaIds, setSelectedAreaIds] = useState<string[]>([]);

  // Replace Driver/Vehicle State
  const [replaceMode, setReplaceMode] = useState<'existing' | 'new'>('existing');
  const [replaceExistingId, setReplaceExistingId] = useState('');
  const [replaceReason, setReplaceReason] = useState('');

  // Area Edit State
  const [editAreaIds, setEditAreaIds] = useState<string[]>([]);

  const unitsQuery = useQuery({
    queryKey: ['zonal-units'],
    queryFn: () => api.get<ApiResponse<{ units: CollectorUnitSummary[] }>>('/zonal/units'),
  });

  const areasQuery = useQuery({
    queryKey: ['zonal-areas'],
    queryFn: () => api.get<ApiResponse<{ areas: ZonalCollectionArea[] }>>('/zonal/areas'),
  });

  const resourcesQuery = useQuery({
    queryKey: ['zonal-unit-resources'],
    enabled: createOpen || Boolean(replaceModal),
    queryFn: () => api.get<ApiResponse<AvailableUnitResources>>('/zonal/units/resources/available'),
  });

  const detailQuery = useQuery({
    queryKey: ['zonal-unit-detail', detailUnitId],
    enabled: Boolean(detailUnitId),
    queryFn: () =>
      api.get<ApiResponse<{ unit: CollectorUnitDetail }>>(`/zonal/units/${detailUnitId}`),
  });

  const invalidateUnitQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ['zonal-units'] });
    void queryClient.invalidateQueries({ queryKey: ['zonal-unit-resources'] });
    void queryClient.invalidateQueries({ queryKey: ['zonal-overview'] });
    if (detailUnitId) {
      void queryClient.invalidateQueries({ queryKey: ['zonal-unit-detail', detailUnitId] });
    }
  };

  const createUnitMutation = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        unitCode: unitCode.trim().toUpperCase(),
        name: unitName.trim(),
        areaIds: selectedAreaIds,
        primaryAreaId: selectedAreaIds[0],
      };

      if (driverMode === 'existing') {
        payload.driverId = selectedDriverId;
      } else {
        payload.newDriver = {
          name: driverName.trim(),
          phone: driverPhone.trim(),
          email: driverEmail.trim(),
          licenseNumber: driverLicense.trim(),
          password: driverPassword,
        };
      }

      if (vehicleMode === 'existing') {
        payload.vehicleId = selectedVehicleId;
      } else {
        payload.newVehicle = {
          registrationNumber: vehicleReg.trim().toUpperCase(),
          vehicleType,
          capacityKg: Number(vehicleCapacity),
        };
      }

      return api.post<ApiResponse<{ unit: CollectorUnitDetail }>>('/zonal/units', payload);
    },
    onSuccess: () => {
      toast.success('Collector Unit created');
      setCreateOpen(false);
      resetCreateForm();
      invalidateUnitQueries();
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not create Collector Unit');
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ unitId, isActive }: { unitId: string; isActive: boolean }) =>
      api.patch<ApiResponse<{ unit: CollectorUnitDetail }>>(`/zonal/units/${unitId}`, {
        isActive,
      }),
    onSuccess: () => {
      toast.success('Collector Unit status updated');
      invalidateUnitQueries();
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not update unit status');
    },
  });

  const replaceMutation = useMutation({
    mutationFn: () => {
      if (!replaceModal) throw new Error('No replacement target selected');
      const { type, unit } = replaceModal;
      const endpoint =
        type === 'driver'
          ? `/zonal/units/${unit.id}/replace-driver`
          : `/zonal/units/${unit.id}/replace-vehicle`;

      const payload: Record<string, unknown> = {
        reason: replaceReason.trim(),
      };

      if (type === 'driver') {
        if (replaceMode === 'existing') payload.driverId = replaceExistingId;
        else {
          payload.newDriver = {
            name: driverName.trim(),
            phone: driverPhone.trim(),
            email: driverEmail.trim(),
            licenseNumber: driverLicense.trim(),
            password: driverPassword,
          };
        }
      } else {
        if (replaceMode === 'existing') payload.vehicleId = replaceExistingId;
        else {
          payload.newVehicle = {
            registrationNumber: vehicleReg.trim().toUpperCase(),
            vehicleType,
            capacityKg: Number(vehicleCapacity),
          };
        }
      }

      return api.post<ApiResponse<{ unit: CollectorUnitDetail }>>(endpoint, payload);
    },
    onSuccess: () => {
      toast.success(
        replaceModal?.type === 'driver'
          ? 'Driver replaced and history archived'
          : 'Vehicle replaced and history archived'
      );
      setReplaceModal(null);
      setReplaceExistingId('');
      setReplaceReason('');
      resetInlineDriverVehicleFields();
      invalidateUnitQueries();
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Replacement failed');
    },
  });

  const updateAreasMutation = useMutation({
    mutationFn: () => {
      if (!areasModalUnit) throw new Error('No unit selected');
      return api.put<ApiResponse<{ unit: CollectorUnitDetail }>>(
        `/zonal/units/${areasModalUnit.id}/areas`,
        {
          areaIds: editAreaIds,
          primaryAreaId: editAreaIds[0],
        }
      );
    },
    onSuccess: () => {
      toast.success('Authorized collection areas updated');
      setAreasModalUnit(null);
      invalidateUnitQueries();
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not update areas');
    },
  });

  const resetInlineDriverVehicleFields = () => {
    setDriverName('');
    setDriverPhone('');
    setDriverEmail('');
    setDriverLicense('');
    setDriverPassword('');
    setVehicleReg('');
    setVehicleType(VehicleType.AUTO);
    setVehicleCapacity('500');
  };

  const resetCreateForm = () => {
    setUnitCode('');
    setUnitName('');
    setSelectedDriverId('');
    setSelectedVehicleId('');
    setSelectedAreaIds([]);
    resetInlineDriverVehicleFields();
  };

  const units = unitsQuery.data?.data?.units ?? [];
  const activeAreas = (areasQuery.data?.data?.areas ?? []).filter((a) => a.isActive);
  const availableDrivers = resourcesQuery.data?.data?.drivers ?? [];
  const availableVehicles = resourcesQuery.data?.data?.vehicles ?? [];
  const detailUnit = detailQuery.data?.data?.unit;

  const toggleAreaSelection = (list: string[], setList: (v: string[]) => void, id: string) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Collector Units</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Manage operational driver-and-vehicle teams, authorized collection areas, and assignment history.
          </p>
        </div>
        <Button
          onClick={() => {
            resetCreateForm();
            setDriverMode(availableDrivers.length > 0 ? 'existing' : 'new');
            setVehicleMode(availableVehicles.length > 0 ? 'existing' : 'new');
            setCreateOpen(true);
          }}
          leftIcon={<Plus className="h-4 w-4" />}
        >
          Create Collector Unit
        </Button>
      </header>

      {unitsQuery.isLoading ? (
        <LoadingSpinner fullPage label="Loading Collector Units..." />
      ) : units.length === 0 ? (
        <Card padding="lg">
          <EmptyState
            icon="clipboard"
            title="No Collector Units configured"
            description="Create a Collector Unit to pair a driver and collection vehicle with authorized collection areas."
            action={
              <Button onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
                Create Collector Unit
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {units.map((unit) => (
            <Card key={unit.id} className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-civic-100 px-2 py-0.5 text-xs font-bold text-civic-900">
                      {unit.unitCode}
                    </span>
                    <h2 className="text-base font-semibold text-neutral-900">{unit.name}</h2>
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">
                    Pending: {unit.pendingTasks} • Completed: {unit.completedTasks}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={dutyStatusVariant(unit.dutyStatus)} dot>
                    {unit.dutyStatus.replace(/_/g, ' ')}
                  </Badge>
                  <Badge variant={unit.isActive ? 'success' : 'neutral'}>
                    {unit.isActive ? (unit.isAvailable ? 'Available' : 'Active') : 'Inactive'}
                  </Badge>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-lg bg-neutral-50 p-3 text-sm sm:grid-cols-2">
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-neutral-500">
                    <UserCheck className="h-3.5 w-3.5 text-civic-800" />
                    Assigned Driver
                  </p>
                  {unit.driver ? (
                    <div className="mt-1">
                      <p className="font-medium text-neutral-900">{unit.driver.name}</p>
                      <p className="text-xs text-neutral-600">{unit.driver.phone}</p>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-neutral-400">Unassigned</p>
                  )}
                </div>

                <div>
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase text-neutral-500">
                    <Truck className="h-3.5 w-3.5 text-civic-800" />
                    Assigned Vehicle
                  </p>
                  {unit.vehicle ? (
                    <div className="mt-1">
                      <p className="font-medium text-neutral-900">
                        {unit.vehicle.registrationNumber}
                      </p>
                      <p className="text-xs capitalize text-neutral-600">
                        {unit.vehicle.vehicleType.replace(/_/g, ' ')}
                        {unit.vehicle.capacityKg ? ` • ${unit.vehicle.capacityKg} kg` : ''}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-neutral-400">Unassigned</p>
                  )}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase text-neutral-500">
                  Authorized Collection Areas
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {unit.areas.length > 0 ? (
                    unit.areas.map((a) => (
                      <Badge key={a.id} variant={a.isPrimary ? 'info' : 'neutral'} size="sm">
                        {a.name} ({a.code})
                      </Badge>
                    ))
                  ) : (
                    <span className="text-xs text-neutral-400">No areas assigned</span>
                  )}
                </div>
              </div>

              {unit.currentLocation && (
                <div className="flex items-center gap-1.5 text-xs text-civic-800">
                  <MapPin className="h-3.5 w-3.5" />
                  <span>
                    Live GPS: {unit.currentLocation.latitude.toFixed(5)},{' '}
                    {unit.currentLocation.longitude.toFixed(5)}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-3">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setDetailUnitId(unit.id)}
                  leftIcon={<History className="h-3.5 w-3.5" />}
                >
                  Details & History
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    resetInlineDriverVehicleFields();
                    setReplaceExistingId('');
                    setReplaceReason('');
                    setReplaceMode('existing');
                    setReplaceModal({ type: 'driver', unit });
                  }}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Replace Driver
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    resetInlineDriverVehicleFields();
                    setReplaceExistingId('');
                    setReplaceReason('');
                    setReplaceMode('existing');
                    setReplaceModal({ type: 'vehicle', unit });
                  }}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  Replace Vehicle
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditAreaIds(unit.areas.map((a) => a.id));
                    setAreasModalUnit(unit);
                  }}
                >
                  Areas
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    toggleActiveMutation.mutate({
                      unitId: unit.id,
                      isActive: !unit.isActive,
                    })
                  }
                >
                  {unit.isActive ? 'Deactivate' : 'Activate'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create Collector Unit Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create Collector Unit"
        >
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
              <h2 className="text-lg font-bold text-neutral-900">Create Collector Unit</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (selectedAreaIds.length === 0) {
                  toast.error('Select at least one authorized collection area');
                  return;
                }
                createUnitMutation.mutate();
              }}
              className="flex-1 space-y-5 overflow-y-auto p-6"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Unit Code"
                  value={unitCode}
                  onChange={(e) => setUnitCode(e.target.value)}
                  placeholder="CU-JAY-01"
                  required
                />
                <Input
                  label="Unit Name"
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  placeholder="Jayanagar Alpha Unit"
                  required
                />
              </div>

              {/* Driver Section */}
              <div className="space-y-3 rounded-xl border border-neutral-200 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-neutral-900">Driver</h3>
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setDriverMode('existing')}
                      className={`rounded-md px-2.5 py-1 font-medium ${
                        driverMode === 'existing'
                          ? 'bg-civic-800 text-white'
                          : 'bg-neutral-100 text-neutral-700'
                      }`}
                    >
                      Select Existing ({availableDrivers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDriverMode('new')}
                      className={`rounded-md px-2.5 py-1 font-medium ${
                        driverMode === 'new'
                          ? 'bg-civic-800 text-white'
                          : 'bg-neutral-100 text-neutral-700'
                      }`}
                    >
                      Register New
                    </button>
                  </div>
                </div>

                {driverMode === 'existing' ? (
                  <select
                    value={selectedDriverId}
                    onChange={(e) => setSelectedDriverId(e.target.value)}
                    required
                    className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm"
                  >
                    <option value="">Select unassigned driver...</option>
                    {availableDrivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.phone})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input
                      label="Driver Name"
                      value={driverName}
                      onChange={(e) => setDriverName(e.target.value)}
                      required
                    />
                    <Input
                      label="Phone"
                      value={driverPhone}
                      onChange={(e) => setDriverPhone(e.target.value)}
                      required
                    />
                    <Input
                      label="Login Email"
                      type="email"
                      value={driverEmail}
                      onChange={(e) => setDriverEmail(e.target.value)}
                      required
                    />
                    <Input
                      label="License Number"
                      value={driverLicense}
                      onChange={(e) => setDriverLicense(e.target.value)}
                      required
                    />
                    <div className="sm:col-span-2">
                      <Input
                        label="Account Password (min 8 chars)"
                        type="password"
                        value={driverPassword}
                        onChange={(e) => setDriverPassword(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Vehicle Section */}
              <div className="space-y-3 rounded-xl border border-neutral-200 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-neutral-900">Vehicle</h3>
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setVehicleMode('existing')}
                      className={`rounded-md px-2.5 py-1 font-medium ${
                        vehicleMode === 'existing'
                          ? 'bg-civic-800 text-white'
                          : 'bg-neutral-100 text-neutral-700'
                      }`}
                    >
                      Select Existing ({availableVehicles.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setVehicleMode('new')}
                      className={`rounded-md px-2.5 py-1 font-medium ${
                        vehicleMode === 'new'
                          ? 'bg-civic-800 text-white'
                          : 'bg-neutral-100 text-neutral-700'
                      }`}
                    >
                      Register New
                    </button>
                  </div>
                </div>

                {vehicleMode === 'existing' ? (
                  <select
                    value={selectedVehicleId}
                    onChange={(e) => setSelectedVehicleId(e.target.value)}
                    required
                    className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm"
                  >
                    <option value="">Select unassigned vehicle...</option>
                    {availableVehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.registrationNumber} ({v.vehicleType.replace(/_/g, ' ')})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Input
                      label="Registration #"
                      value={vehicleReg}
                      onChange={(e) => setVehicleReg(e.target.value)}
                      placeholder="KA01AB1234"
                      required
                    />
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-neutral-700">
                        Vehicle Type
                      </label>
                      <select
                        value={vehicleType}
                        onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                        className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm"
                      >
                        {Object.values(VehicleType).map((t) => (
                          <option key={t} value={t}>
                            {t.replace(/_/g, ' ')}
                          </option>
                        ))}
                      </select>
                    </div>
                    <Input
                      label="Capacity (kg)"
                      type="number"
                      min={1}
                      value={vehicleCapacity}
                      onChange={(e) => setVehicleCapacity(e.target.value)}
                      required
                    />
                  </div>
                )}
              </div>

              {/* Authorized Collection Areas */}
              <div className="space-y-2">
                <p className="text-sm font-semibold text-neutral-900">
                  Authorized Collection Areas
                </p>
                {activeAreas.length === 0 ? (
                  <p className="text-xs text-amber-700">
                    Create at least one active Collection Area first before creating a Collector Unit.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {activeAreas.map((area) => (
                      <label
                        key={area.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-sm hover:bg-neutral-50"
                      >
                        <input
                          type="checkbox"
                          checked={selectedAreaIds.includes(area.id)}
                          onChange={() =>
                            toggleAreaSelection(selectedAreaIds, setSelectedAreaIds, area.id)
                          }
                          className="h-4 w-4 rounded border-neutral-300 text-civic-800"
                        />
                        <span>
                          {area.name} ({area.code})
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-neutral-200 pt-4">
                <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  loading={createUnitMutation.isPending}
                  disabled={activeAreas.length === 0}
                >
                  Create Collector Unit
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Replace Driver / Vehicle Modal */}
      {replaceModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
              <h2 className="text-lg font-bold text-neutral-900">
                Replace {replaceModal.type === 'driver' ? 'Driver' : 'Vehicle'} —{' '}
                {replaceModal.unit.unitCode}
              </h2>
              <button
                type="button"
                onClick={() => setReplaceModal(null)}
                className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                replaceMutation.mutate();
              }}
              className="space-y-4 p-6"
            >
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setReplaceMode('existing')}
                  className={`rounded-md px-3 py-1.5 font-medium ${
                    replaceMode === 'existing'
                      ? 'bg-civic-800 text-white'
                      : 'bg-neutral-100 text-neutral-700'
                  }`}
                >
                  Select Unassigned
                </button>
                <button
                  type="button"
                  onClick={() => setReplaceMode('new')}
                  className={`rounded-md px-3 py-1.5 font-medium ${
                    replaceMode === 'new'
                      ? 'bg-civic-800 text-white'
                      : 'bg-neutral-100 text-neutral-700'
                  }`}
                >
                  Register New
                </button>
              </div>

              {replaceMode === 'existing' ? (
                <select
                  value={replaceExistingId}
                  onChange={(e) => setReplaceExistingId(e.target.value)}
                  required
                  className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm"
                >
                  <option value="">
                    Select unassigned {replaceModal.type}...
                  </option>
                  {(replaceModal.type === 'driver' ? availableDrivers : availableVehicles).map(
                    (item) => (
                      <option key={item.id} value={item.id}>
                        {'name' in item
                          ? `${item.name} (${item.phone})`
                          : `${item.registrationNumber} (${item.vehicleType})`}
                      </option>
                    )
                  )}
                </select>
              ) : replaceModal.type === 'driver' ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label="Driver Name"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    required
                  />
                  <Input
                    label="Phone"
                    value={driverPhone}
                    onChange={(e) => setDriverPhone(e.target.value)}
                    required
                  />
                  <Input
                    label="Email"
                    type="email"
                    value={driverEmail}
                    onChange={(e) => setDriverEmail(e.target.value)}
                    required
                  />
                  <Input
                    label="License #"
                    value={driverLicense}
                    onChange={(e) => setDriverLicense(e.target.value)}
                    required
                  />
                  <div className="sm:col-span-2">
                    <Input
                      label="Password"
                      type="password"
                      value={driverPassword}
                      onChange={(e) => setDriverPassword(e.target.value)}
                      required
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Input
                    label="Registration #"
                    value={vehicleReg}
                    onChange={(e) => setVehicleReg(e.target.value)}
                    required
                  />
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-neutral-700">
                      Type
                    </label>
                    <select
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                      className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm"
                    >
                      {Object.values(VehicleType).map((t) => (
                        <option key={t} value={t}>
                          {t.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Input
                    label="Capacity (kg)"
                    type="number"
                    min={1}
                    value={vehicleCapacity}
                    onChange={(e) => setVehicleCapacity(e.target.value)}
                    required
                  />
                </div>
              )}

              <Input
                label="Reason for replacement (logged in history)"
                value={replaceReason}
                onChange={(e) => setReplaceReason(e.target.value)}
                placeholder="e.g. Scheduled vehicle maintenance / driver leave"
                required
              />

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => setReplaceModal(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={replaceMutation.isPending}>
                  Confirm Replacement
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Areas Modal */}
      {areasModalUnit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
              <h2 className="text-lg font-bold text-neutral-900">
                Authorized Areas — {areasModalUnit.unitCode}
              </h2>
              <button
                type="button"
                onClick={() => setAreasModalUnit(null)}
                className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3 p-6">
              {activeAreas.map((area) => (
                <label
                  key={area.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={editAreaIds.includes(area.id)}
                    onChange={() =>
                      toggleAreaSelection(editAreaIds, setEditAreaIds, area.id)
                    }
                    className="h-4 w-4 rounded border-neutral-300 text-civic-800"
                  />
                  <span>
                    {area.name} ({area.code})
                  </span>
                </label>
              ))}
              <div className="flex justify-end gap-2 pt-3">
                <Button variant="secondary" onClick={() => setAreasModalUnit(null)}>
                  Cancel
                </Button>
                <Button
                  disabled={editAreaIds.length === 0}
                  loading={updateAreasMutation.isPending}
                  onClick={() => updateAreasMutation.mutate()}
                >
                  Save Areas
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unit Operational History Drawer */}
      {detailUnitId && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
              <h2 className="text-lg font-bold text-neutral-900">
                {detailUnit ? `${detailUnit.unitCode} — ${detailUnit.name}` : 'Unit History'}
              </h2>
              <button
                type="button"
                onClick={() => setDetailUnitId(null)}
                className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              {detailQuery.isLoading || !detailUnit ? (
                <LoadingSpinner label="Loading unit history..." />
              ) : (
                <>
                  <section>
                    <h3 className="text-sm font-semibold text-neutral-900">
                      Driver Assignment History
                    </h3>
                    <ul className="mt-2 space-y-2">
                      {detailUnit.driverHistory.map((h) => (
                        <li
                          key={h.id}
                          className="rounded-lg border border-neutral-200 p-3 text-sm"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-neutral-900">{h.driverName}</span>
                            <Badge variant={h.unassignedAt ? 'neutral' : 'success'} size="sm">
                              {h.unassignedAt ? 'Previous' : 'Current'}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-neutral-500">
                            Assigned {format(new Date(h.assignedAt), 'd MMM yyyy, h:mm a')}
                            {h.unassignedAt
                              ? ` • Ended ${format(new Date(h.unassignedAt), 'd MMM yyyy, h:mm a')}`
                              : ''}
                          </p>
                          {h.unassignmentReason && (
                            <p className="mt-1 text-xs text-neutral-600">
                              Reason: {h.unassignmentReason}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>

                  <section>
                    <h3 className="text-sm font-semibold text-neutral-900">
                      Vehicle Assignment History
                    </h3>
                    <ul className="mt-2 space-y-2">
                      {detailUnit.vehicleHistory.map((h) => (
                        <li
                          key={h.id}
                          className="rounded-lg border border-neutral-200 p-3 text-sm"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-neutral-900">
                              {h.registrationNumber} ({h.vehicleType.replace(/_/g, ' ')})
                            </span>
                            <Badge variant={h.unassignedAt ? 'neutral' : 'success'} size="sm">
                              {h.unassignedAt ? 'Previous' : 'Current'}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-neutral-500">
                            Assigned {format(new Date(h.assignedAt), 'd MMM yyyy, h:mm a')}
                            {h.unassignedAt
                              ? ` • Ended ${format(new Date(h.unassignedAt), 'd MMM yyyy, h:mm a')}`
                              : ''}
                          </p>
                          {h.unassignmentReason && (
                            <p className="mt-1 text-xs text-neutral-600">
                              Reason: {h.unassignmentReason}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
