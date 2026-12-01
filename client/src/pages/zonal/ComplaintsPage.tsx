import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { CircleMarker, MapContainer, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import toast from 'react-hot-toast';
import { AlertTriangle, MapPin, Search, X } from 'lucide-react';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { ComplaintImage } from '@/components/citizen/ComplaintImage';
import {
  ComplaintStatus,
  Priority,
  WasteCategory,
  type ApiResponse,
  type PaginatedResponse,
  type ZonalCollectionArea,
  type ZonalComplaintSummary,
} from '@/types';

function statusBadgeVariant(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (status === 'verified' || status === 'closed' || status === 'completed') return 'success';
  if (status === 'disputed') return 'danger';
  if (status === 'assigned' || status === 'driver_en_route' || status === 'collecting') return 'info';
  return 'warning';
}

function priorityBadgeVariant(priority: string): 'danger' | 'warning' | 'info' | 'neutral' {
  if (priority === 'urgent' || priority === 'high') return 'danger';
  if (priority === 'medium') return 'warning';
  return 'neutral';
}

export default function ComplaintsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [unallocatedOnly, setUnallocatedOnly] = useState(
    searchParams.get('unallocatedOnly') === 'true'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('selected'));
  const [targetAreaId, setTargetAreaId] = useState('');

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', '20');
    if (statusFilter) params.set('status', statusFilter);
    if (categoryFilter) params.set('wasteCategory', categoryFilter);
    if (priorityFilter) params.set('priority', priorityFilter);
    if (unallocatedOnly) params.set('unallocatedOnly', 'true');
    if (searchTerm.trim()) params.set('search', searchTerm.trim());
    return params.toString();
  }, [page, statusFilter, categoryFilter, priorityFilter, unallocatedOnly, searchTerm]);

  const complaintsQuery = useQuery({
    queryKey: ['zonal-complaints', queryString],
    queryFn: () =>
      api.get<PaginatedResponse<ZonalComplaintSummary>>(`/zonal/complaints?${queryString}`),
  });

  const areasQuery = useQuery({
    queryKey: ['zonal-areas'],
    queryFn: () => api.get<ApiResponse<{ areas: ZonalCollectionArea[] }>>('/zonal/areas'),
  });

  const detailQuery = useQuery({
    queryKey: ['zonal-complaint-detail', selectedId],
    enabled: Boolean(selectedId),
    queryFn: () =>
      api.get<ApiResponse<{ complaint: ZonalComplaintSummary }>>(
        `/zonal/complaints/${selectedId}`
      ),
  });

  const assignAreaMutation = useMutation({
    mutationFn: ({ complaintId, collectionAreaId }: { complaintId: string; collectionAreaId: string }) =>
      api.post<ApiResponse<{ complaint: ZonalComplaintSummary }>>(
        `/zonal/complaints/${complaintId}/assign-area`,
        { collectionAreaId }
      ),
    onSuccess: () => {
      toast.success('Collection area assigned to complaint');
      setTargetAreaId('');
      void queryClient.invalidateQueries({ queryKey: ['zonal-complaints'] });
      void queryClient.invalidateQueries({ queryKey: ['zonal-complaint-detail', selectedId] });
      void queryClient.invalidateQueries({ queryKey: ['zonal-overview'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not assign collection area');
    },
  });

  const complaints = complaintsQuery.data?.data ?? [];
  const pagination = complaintsQuery.data?.pagination;
  const activeAreas = (areasQuery.data?.data?.areas ?? []).filter((a) => a.isActive);
  const selectedComplaint = detailQuery.data?.data?.complaint;

  const openDetail = (id: string) => {
    setSelectedId(id);
    setTargetAreaId('');
    const next = new URLSearchParams(searchParams);
    next.set('selected', id);
    setSearchParams(next, { replace: true });
  };

  const closeDetail = () => {
    setSelectedId(null);
    const next = new URLSearchParams(searchParams);
    next.delete('selected');
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-bold text-neutral-900">Complaints</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Review incoming complaints, inspect evidence, and resolve geographical allocation exceptions.
        </p>
      </header>

      <Card padding="md">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-neutral-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
              placeholder="Search complaint #, address, or notes..."
              className="h-11 w-full rounded-lg border border-neutral-300 bg-white pl-9 pr-3 text-sm text-neutral-800 focus:border-civic-600 focus:outline-none focus:ring-2 focus:ring-civic-500/20"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
            className="h-11 rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-800"
          >
            <option value="">All Statuses</option>
            {Object.values(ComplaintStatus).map((st) => (
              <option key={st} value={st}>
                {st.replace(/_/g, ' ')}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by waste category"
            className="h-11 rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-800"
          >
            <option value="">All Categories</option>
            {Object.values(WasteCategory).map((cat) => (
              <option key={cat} value={cat}>
                {cat.replace(/_/g, ' ')}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by priority"
            className="h-11 rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-800"
          >
            <option value="">All Priorities</option>
            {Object.values(Priority).map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              checked={unallocatedOnly}
              onChange={(e) => {
                setUnallocatedOnly(e.target.checked);
                setPage(1);
              }}
              className="h-4 w-4 rounded border-neutral-300 text-civic-800 focus:ring-civic-600"
            />
            Show only complaints outside collection areas
          </label>
          {(statusFilter || categoryFilter || priorityFilter || unallocatedOnly || searchTerm) && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('');
                setCategoryFilter('');
                setPriorityFilter('');
                setUnallocatedOnly(false);
                setSearchTerm('');
                setPage(1);
              }}
              className="text-sm font-medium text-civic-800 hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>
      </Card>

      {complaintsQuery.isLoading ? (
        <LoadingSpinner fullPage label="Loading complaints..." />
      ) : complaintsQuery.isError ? (
        <EmptyState
          icon="alert"
          title="Could not load complaints"
          description="Please refresh or try again shortly."
        />
      ) : complaints.length === 0 ? (
        <Card padding="lg">
          <EmptyState
            icon="clipboard"
            title="No complaints match these filters"
            description="Adjust filters or wait for new citizen reports in this zone."
          />
        </Card>
      ) : (
        <Card padding="none">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
              <thead className="bg-neutral-50 text-xs font-semibold uppercase text-neutral-500">
                <tr>
                  <th className="px-4 py-3">Complaint</th>
                  <th className="px-4 py-3">Location / Area</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Collector Unit</th>
                  <th className="px-4 py-3">Reported</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 bg-white">
                {complaints.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => openDetail(item.id)}
                    className="cursor-pointer transition-colors hover:bg-neutral-50"
                  >
                    <td className="px-4 py-3 font-semibold text-neutral-900">
                      <div className="flex items-center gap-2.5">
                        {item.photos[0] ? (
                          <ComplaintImage
                            src={item.photos[0]}
                            alt={item.complaintNumber}
                            className="h-10 w-10 shrink-0 rounded-md object-cover bg-neutral-100"
                          />
                        ) : (
                          <div className="h-10 w-10 shrink-0 rounded-md bg-neutral-100" />
                        )}
                        <span>{item.complaintNumber}</span>
                      </div>
                    </td>
                    <td className="max-w-xs px-4 py-3 text-neutral-700">
                      <p className="truncate">
                        {item.address ?? `${item.latitude.toFixed(5)}, ${item.longitude.toFixed(5)}`}
                      </p>
                      {item.requiresGeographicAllocation ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                          <AlertTriangle className="h-3 w-3" />
                          Outside collection area
                        </span>
                      ) : (
                        <span className="text-xs text-neutral-500">
                          {item.collectionAreaName}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 capitalize text-neutral-700">
                      {item.wasteCategory.replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={priorityBadgeVariant(item.priority)} size="sm">
                        {item.priority}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={statusBadgeVariant(item.status)} size="sm">
                        {item.status.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-neutral-600">
                      {item.assignedUnitCode ? `${item.assignedUnitCode} — ${item.assignedUnitName}` : 'Pending auto-allocation'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-neutral-500">
                      {format(new Date(item.createdAt), 'd MMM, h:mm a')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-neutral-200 px-4 py-3 text-sm">
              <span className="text-neutral-500">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!pagination.hasPrevPage}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!pagination.hasNextPage}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {selectedId && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-label="Complaint details"
        >
          <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
              <div>
                <p className="text-xs font-medium uppercase text-neutral-500">Complaint Detail</p>
                <h2 className="text-lg font-bold text-neutral-900">
                  {selectedComplaint?.complaintNumber ?? 'Loading...'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeDetail}
                className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100"
                aria-label="Close detail"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {detailQuery.isLoading || !selectedComplaint ? (
                <LoadingSpinner label="Loading complaint details..." />
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusBadgeVariant(selectedComplaint.status)}>
                      {selectedComplaint.status.replace(/_/g, ' ')}
                    </Badge>
                    <Badge variant={priorityBadgeVariant(selectedComplaint.priority)}>
                      {selectedComplaint.priority} priority
                    </Badge>
                    <Badge variant="neutral">
                      {selectedComplaint.wasteCategory.replace(/_/g, ' ')}
                    </Badge>
                  </div>

                  {selectedComplaint.photos.length > 0 && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {selectedComplaint.photos.map((photoUrl) => (
                        <ComplaintImage
                          key={photoUrl}
                          src={photoUrl}
                          alt="Complaint photo"
                          className="aspect-video w-full rounded-lg border border-neutral-200 object-cover"
                        />
                      ))}
                    </div>
                  )}

                  <div className="overflow-hidden rounded-xl border border-neutral-200">
                    <MapContainer
                      key={selectedComplaint.id}
                      center={[selectedComplaint.latitude, selectedComplaint.longitude]}
                      zoom={16}
                      className="h-52 w-full"
                      scrollWheelZoom={false}
                    >
                      <TileLayer
                        attribution='&copy; OpenStreetMap contributors'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      />
                      <CircleMarker
                        center={[selectedComplaint.latitude, selectedComplaint.longitude]}
                        radius={10}
                        pathOptions={{ color: '#166534', fillColor: '#22c55e', fillOpacity: 0.9 }}
                      />
                    </MapContainer>
                    <div className="flex items-center gap-2 bg-neutral-50 px-3 py-2 text-xs text-neutral-600">
                      <MapPin className="h-3.5 w-3.5 text-civic-800" />
                      <span>
                        {selectedComplaint.address ??
                          `${selectedComplaint.latitude.toFixed(6)}, ${selectedComplaint.longitude.toFixed(6)}`}
                      </span>
                    </div>
                  </div>

                  <dl className="grid grid-cols-2 gap-4 rounded-xl border border-neutral-200 p-4 text-sm">
                    <div>
                      <dt className="text-xs font-medium text-neutral-500">Citizen</dt>
                      <dd className="mt-0.5 font-medium text-neutral-900">
                        {selectedComplaint.citizenName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-neutral-500">Submitted</dt>
                      <dd className="mt-0.5 text-neutral-800">
                        {format(new Date(selectedComplaint.createdAt), 'd MMM yyyy, h:mm a')}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-neutral-500">Collection Area</dt>
                      <dd className="mt-0.5 text-neutral-800">
                        {selectedComplaint.collectionAreaName ?? 'Unallocated'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-neutral-500">Collector Unit</dt>
                      <dd className="mt-0.5 text-neutral-800">
                        {selectedComplaint.assignedUnitCode
                          ? `${selectedComplaint.assignedUnitCode} (${selectedComplaint.assignedUnitName})`
                          : 'Awaiting allocation'}
                      </dd>
                    </div>
                    {selectedComplaint.description && (
                      <div className="col-span-2">
                        <dt className="text-xs font-medium text-neutral-500">Description</dt>
                        <dd className="mt-0.5 text-neutral-800">
                          {selectedComplaint.description}
                        </dd>
                      </div>
                    )}
                  </dl>

                  {selectedComplaint.requiresGeographicAllocation && (
                    <Card className="border-amber-200 bg-amber-50">
                      <h3 className="text-sm font-semibold text-amber-950">
                        Resolve Geographical Exception
                      </h3>
                      <p className="mt-1 text-xs text-amber-900">
                        This report lies outside active collection area boundaries. Assign it to a collection area in your zone so it enters automatic dispatch.
                      </p>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <select
                          value={targetAreaId}
                          onChange={(e) => setTargetAreaId(e.target.value)}
                          className="h-11 flex-1 rounded-lg border border-amber-300 bg-white px-3 text-sm text-neutral-800"
                        >
                          <option value="">Select collection area...</option>
                          {activeAreas.map((area) => (
                            <option key={area.id} value={area.id}>
                              {area.name} ({area.code})
                            </option>
                          ))}
                        </select>
                        <Button
                          onClick={() =>
                            assignAreaMutation.mutate({
                              complaintId: selectedComplaint.id,
                              collectionAreaId: targetAreaId,
                            })
                          }
                          disabled={!targetAreaId || assignAreaMutation.isPending}
                          loading={assignAreaMutation.isPending}
                        >
                          Assign Area
                        </Button>
                      </div>
                    </Card>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
