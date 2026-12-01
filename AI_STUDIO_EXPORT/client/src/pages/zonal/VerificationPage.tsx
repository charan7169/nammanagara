import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { CheckCircle2, RotateCcw, SearchCheck } from 'lucide-react';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { ComplaintImage } from '@/components/citizen/ComplaintImage';
import type { ApiResponse, ZonalDisputeItem } from '@/types';

export default function VerificationPage() {
  const queryClient = useQueryClient();
  const [notesByComplaint, setNotesByComplaint] = useState<Record<string, string>>({});

  const disputesQuery = useQuery({
    queryKey: ['zonal-disputes'],
    queryFn: () => api.get<ApiResponse<{ disputes: ZonalDisputeItem[] }>>('/zonal/disputes'),
  });

  const adjudicateMutation = useMutation({
    mutationFn: ({
      complaintId,
      decision,
      officerNotes,
    }: {
      complaintId: string;
      decision: 'accept_completion' | 'reopen' | 'needs_inspection';
      officerNotes: string;
    }) =>
      api.post<ApiResponse<unknown>>(`/zonal/disputes/${complaintId}/adjudicate`, {
        decision,
        officerNotes,
      }),
    onSuccess: () => {
      toast.success('Verification decision recorded');
      void queryClient.invalidateQueries({ queryKey: ['zonal-disputes'] });
      void queryClient.invalidateQueries({ queryKey: ['zonal-overview'] });
      void queryClient.invalidateQueries({ queryKey: ['zonal-complaints'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not record decision');
    },
  });

  if (disputesQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading verification queue..." />;
  }

  const disputes = disputesQuery.data?.data?.disputes ?? [];

  const handleDecision = (
    complaintId: string,
    decision: 'accept_completion' | 'reopen' | 'needs_inspection'
  ) => {
    const notes = (notesByComplaint[complaintId] ?? '').trim();
    if (notes.length < 3) {
      toast.error('Please enter review notes (at least 3 characters) before submitting');
      return;
    }
    adjudicateMutation.mutate({ complaintId, decision, officerNotes: notes });
  };

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Verification & Disputes</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Compare citizen reports, Collector Unit completion evidence, and dispute submissions.
          </p>
        </div>
        <Badge variant={disputes.length > 0 ? 'warning' : 'success'}>
          {disputes.length} Pending Review
        </Badge>
      </header>

      {disputes.length === 0 ? (
        <Card padding="lg">
          <EmptyState
            icon="check"
            title="No pending verifications"
            description="Disputed collections and completions awaiting officer review will appear here."
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {disputes.map((item) => (
            <Card key={item.complaintId} className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-neutral-900">
                      {item.complaintNumber}
                    </h2>
                    <Badge variant={item.status === 'disputed' ? 'danger' : 'warning'}>
                      {item.status.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-neutral-600">
                    {item.address ?? `${item.latitude.toFixed(5)}, ${item.longitude.toFixed(5)}`}
                  </p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    Citizen: {item.citizenName}
                    {item.citizenEmail ? ` (${item.citizenEmail})` : ''}
                    {item.citizenPhone ? ` • ${item.citizenPhone}` : ''}
                    {' • '}Updated {format(new Date(item.updatedAt), 'd MMM yyyy, h:mm a')}
                  </p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {item.collectorUnit
                      ? `Unit: ${item.collectorUnit.unitCode} (${item.collectorUnit.driverName ?? 'Driver'} / ${item.collectorUnit.vehicleReg ?? 'Vehicle'})`
                      : 'Unit: Unassigned'}
                    {item.completedAt
                      ? ` • Completed ${format(new Date(item.completedAt), 'd MMM yyyy, h:mm a')}`
                      : ''}
                    {item.evidenceGps
                      ? ` • Evidence GPS: ${item.evidenceGps.latitude.toFixed(5)}, ${item.evidenceGps.longitude.toFixed(5)}`
                      : ''}
                  </p>
                </div>
              </div>

              {item.disputeReason && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
                  <span className="font-semibold">Citizen dispute reason: </span>
                  {item.disputeReason}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase text-neutral-500">
                    Original Report Photo
                  </p>
                  {item.originalPhotos[0] ? (
                    <ComplaintImage
                      src={item.originalPhotos[0]}
                      alt="Original report"
                      className="aspect-video w-full rounded-lg border border-neutral-200 object-cover"
                    />
                  ) : (
                    <div className="flex aspect-video items-center justify-center rounded-lg border border-dashed border-neutral-200 text-xs text-neutral-400">
                      No photo
                    </div>
                  )}
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase text-neutral-500">
                    Driver Completion Photo
                  </p>
                  {item.completionPhotos[0] ? (
                    <ComplaintImage
                      src={item.completionPhotos[0]}
                      alt="Driver completion"
                      className="aspect-video w-full rounded-lg border border-neutral-200 object-cover"
                    />
                  ) : (
                    <div className="flex aspect-video items-center justify-center rounded-lg border border-dashed border-neutral-200 text-xs text-neutral-400">
                      Not uploaded yet
                    </div>
                  )}
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase text-neutral-500">
                    Citizen Dispute Evidence
                  </p>
                  {item.disputePhotos[0] ? (
                    <ComplaintImage
                      src={item.disputePhotos[0]}
                      alt="Dispute evidence"
                      className="aspect-video w-full rounded-lg border border-neutral-200 object-cover"
                    />
                  ) : (
                    <div className="flex aspect-video items-center justify-center rounded-lg border border-dashed border-neutral-200 text-xs text-neutral-400">
                      No dispute photo
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-3 border-t border-neutral-100 pt-4">
                <textarea
                  rows={2}
                  value={notesByComplaint[item.complaintId] ?? ''}
                  onChange={(e) =>
                    setNotesByComplaint((prev) => ({
                      ...prev,
                      [item.complaintId]: e.target.value,
                    }))
                  }
                  placeholder="Enter officer verification notes (required for audit trail)..."
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-800 focus:border-civic-600 focus:outline-none focus:ring-2 focus:ring-civic-500/20"
                />

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => handleDecision(item.complaintId, 'accept_completion')}
                    disabled={adjudicateMutation.isPending}
                    leftIcon={<CheckCircle2 className="h-4 w-4" />}
                  >
                    Accept Completion
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => handleDecision(item.complaintId, 'reopen')}
                    disabled={adjudicateMutation.isPending}
                    leftIcon={<RotateCcw className="h-4 w-4" />}
                  >
                    Reopen Complaint
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleDecision(item.complaintId, 'needs_inspection')}
                    disabled={adjudicateMutation.isPending}
                    leftIcon={<SearchCheck className="h-4 w-4" />}
                  >
                    Request Inspection
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
