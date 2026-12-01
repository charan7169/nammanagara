import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { Search, ShieldAlert, X } from 'lucide-react';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { ComplaintImage } from '@/components/citizen/ComplaintImage';
import {
  ComplaintStatus,
  WasteCategory,
  type ApiResponse,
  type PaginatedResponse,
} from '@/types';

interface AdminComplaintSummary {
  id: string;
  complaintNumber: string;
  status: string;
  priority: string;
  wasteCategory: string;
  address: string | null;
  zonalOfficeName: string | null;
  zonalOfficeCode: string | null;
  collectionAreaName: string | null;
  citizenName: string;
  unitCode: string | null;
  createdAt: string;
}

interface AdminComplaintDetail extends AdminComplaintSummary {
  description: string | null;
  latitude: number;
  longitude: number;
  originalPhotos: string[];
  completionPhotos: string[];
  disputePhotos: string[];
  verification: {
    decision: string;
    disputeReason: string | null;
    officerDecision: string | null;
    officerNotes: string | null;
  } | null;
}

export default function AdminComplaintsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [interventionReason, setInterventionReason] = useState('');

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    p.set('page', String(page));
    p.set('limit', '20');
    if (status) p.set('status', status);
    if (category) p.set('wasteCategory', category);
    if (zoneId) p.set('zonalOfficeId', zoneId);
    if (search.trim()) p.set('search', search.trim());
    return p.toString();
  }, [page, status, category, zoneId, search]);

  const complaintsQuery = useQuery({
    queryKey: ['admin-complaints', queryString],
    queryFn: () =>
      api.get<PaginatedResponse<AdminComplaintSummary>>(`/admin/complaints?${queryString}`),
  });

  const zonesQuery = useQuery({
    queryKey: ['admin-zones'],
    queryFn: () =>
      api.get<ApiResponse<{ zones: Array<{ id: string; name: string; code: string }> }>>(
        '/admin/zones'
      ),
  });

  const detailQuery = useQuery({
    queryKey: ['admin-complaint-detail', selectedId],
    enabled: Boolean(selectedId),
    queryFn: () =>
      api.get<ApiResponse<{ complaint: AdminComplaintDetail }>>(`/admin/complaints/${selectedId}`),
  });

  const interveneMutation = useMutation({
    mutationFn: (action: 'escalate_urgent' | 'flag_review') =>
      api.post(`/admin/complaints/${selectedId}/intervene`, {
        action,
        reason: interventionReason.trim(),
      }),
    onSuccess: () => {
      toast.success('Intervention recorded in audit log');
      setInterventionReason('');
      void queryClient.invalidateQueries({ queryKey: ['admin-complaint-detail', selectedId] });
      void queryClient.invalidateQueries({ queryKey: ['admin-complaints'] });
    },
    onError: (err: Error) => toast.error(err.message || 'Intervention failed'),
  });

  const complaints = complaintsQuery.data?.data ?? [];
  const pagination = complaintsQuery.data?.pagination;
  const zones = zonesQuery.data?.data?.zones ?? [];
  const detail = detailQuery.data?.data?.complaint;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-neutral-900">Platform Complaints</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Monitor complaints, completion evidence, disputes, and zonal decisions across all zones.
        </p>
      </header>

      <Card padding="md">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search complaint #..."
              className="h-11 w-full rounded-lg border border-neutral-300 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={zoneId}
            onChange={(e) => {
              setZoneId(e.target.value);
              setPage(1);
            }}
            className="h-11 rounded-lg border border-neutral-300 bg-white px-3 text-sm"
          >
            <option value="">All Zones</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name} ({z.code})
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="h-11 rounded-lg border border-neutral-300 bg-white px-3 text-sm"
          >
            <option value="">All Statuses</option>
            {Object.values(ComplaintStatus).map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="h-11 rounded-lg border border-neutral-300 bg-white px-3 text-sm"
          >
            <option value="">All Categories</option>
            {Object.values(WasteCategory).map((c) => (
              <option key={c} value={c}>
                {c.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>
      </Card>

      {complaintsQuery.isLoading ? (
        <LoadingSpinner fullPage label="Loading complaints..." />
      ) : complaints.length === 0 ? (
        <Card padding="lg">
          <EmptyState icon="clipboard" title="No complaints found" description="No records match these filters." />
        </Card>
      ) : (
        <Card padding="none">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
              <thead className="bg-neutral-50 text-xs font-semibold uppercase text-neutral-500">
                <tr>
                  <th className="px-4 py-3">Complaint #</th>
                  <th className="px-4 py-3">Zone / Area</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 bg-white">
                {complaints.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setSelectedId(c.id)}
                    className="cursor-pointer hover:bg-neutral-50"
                  >
                    <td className="px-4 py-3 font-semibold text-neutral-900">{c.complaintNumber}</td>
                    <td className="px-4 py-3">
                      <p className="text-neutral-900">{c.zonalOfficeName ?? 'Unassigned Zone'}</p>
                      <p className="text-xs text-neutral-500">{c.collectionAreaName ?? 'Unallocated Area'}</p>
                    </td>
                    <td className="px-4 py-3 capitalize">{c.wasteCategory.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3">
                      <Badge variant={c.priority === 'urgent' || c.priority === 'high' ? 'danger' : 'neutral'} size="sm">
                        {c.priority}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="info" size="sm">
                        {c.status.replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-neutral-600">{c.unitCode ?? '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-neutral-500">
                      {format(new Date(c.createdAt), 'd MMM, h:mm a')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-neutral-200 px-4 py-3 text-sm">
              <span className="text-neutral-500">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" disabled={!pagination.hasPrevPage} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button size="sm" variant="secondary" disabled={!pagination.hasNextPage} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {selectedId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="dialog" aria-modal="true">
          <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
              <h2 className="text-lg font-bold text-neutral-900">
                {detail?.complaintNumber ?? 'Complaint Detail'}
              </h2>
              <button type="button" onClick={() => setSelectedId(null)} className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {detailQuery.isLoading || !detail ? (
                <LoadingSpinner label="Loading complaint evidence..." />
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {detail.originalPhotos[0] && (
                      <div>
                        <p className="mb-1 text-xs font-semibold uppercase text-neutral-500">Citizen</p>
                        <ComplaintImage src={detail.originalPhotos[0]} alt="Original" className="aspect-video w-full rounded-lg object-cover" />
                      </div>
                    )}
                    {detail.completionPhotos[0] && (
                      <div>
                        <p className="mb-1 text-xs font-semibold uppercase text-civic-800">Completion</p>
                        <ComplaintImage src={detail.completionPhotos[0]} alt="Completion" className="aspect-video w-full rounded-lg object-cover" />
                      </div>
                    )}
                    {detail.disputePhotos[0] && (
                      <div>
                        <p className="mb-1 text-xs font-semibold uppercase text-red-700">Dispute</p>
                        <ComplaintImage src={detail.disputePhotos[0]} alt="Dispute" className="aspect-video w-full rounded-lg object-cover" />
                      </div>
                    )}
                  </div>

                  {detail.verification && (
                    <Card className="bg-neutral-50">
                      <p className="text-xs font-semibold uppercase text-neutral-500">Verification / Zonal Decision</p>
                      <p className="mt-1 text-sm font-medium">{detail.verification.decision}</p>
                      {detail.verification.disputeReason && (
                        <p className="mt-1 text-xs text-red-800">Dispute: {detail.verification.disputeReason}</p>
                      )}
                      {detail.verification.officerDecision && (
                        <p className="mt-1 text-xs text-neutral-700">
                          Officer: {detail.verification.officerDecision} — {detail.verification.officerNotes}
                        </p>
                      )}
                    </Card>
                  )}

                  <Card className="border-amber-200 bg-amber-50 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-amber-950">
                      <ShieldAlert className="h-4 w-4 text-amber-700" />
                      <span>Exceptional Administrative Intervention</span>
                    </div>
                    <textarea
                      rows={2}
                      value={interventionReason}
                      onChange={(e) => setInterventionReason(e.target.value)}
                      placeholder="Mandatory justification (min 10 chars, audit-logged)..."
                      className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm"
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={interventionReason.trim().length < 10 || interveneMutation.isPending}
                        onClick={() => interveneMutation.mutate('escalate_urgent')}
                      >
                        Escalate Priority to Urgent
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={interventionReason.trim().length < 10 || interveneMutation.isPending}
                        onClick={() => interveneMutation.mutate('flag_review')}
                      >
                        Flag for Audit Review
                      </Button>
                    </div>
                  </Card>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
