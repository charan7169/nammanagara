import React, { useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { Camera, CheckCircle2, MapPin, X, XCircle } from 'lucide-react';
import { api } from '@/utils/api';
import { cn } from '@/utils/cn';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { ComplaintImage } from '@/components/citizen/ComplaintImage';
import type { ApiResponse, CitizenReport } from '@/types';

const labelStatus = (status: string) => status.replace(/_/g, ' ');

const TIMELINE_STEPS = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'driver_en_route', label: 'Driver on the way' },
  { key: 'collecting', label: 'Collecting' },
  { key: 'awaiting_verification', label: 'Awaiting verification' },
  { key: 'verified', label: 'Resolved' },
];

function getStepIndex(status: string): number {
  if (status === 'closed' || status === 'verified') return 5;
  if (status === 'disputed' || status === 'reopened') return 4;
  const idx = TIMELINE_STEPS.findIndex((s) => s.key === status);
  return idx >= 0 ? idx : 0;
}

const ComplaintDetailPage: React.FC = () => {
  const { complaintId } = useParams();
  const queryClient = useQueryClient();
  const disputeInputRef = useRef<HTMLInputElement>(null);

  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputePhotos, setDisputePhotos] = useState<File[]>([]);

  const report = useQuery({
    queryKey: ['citizen-report', complaintId],
    enabled: Boolean(complaintId),
    queryFn: () =>
      api.get<ApiResponse<{ complaint: CitizenReport }>>(
        `/citizen/complaints/${complaintId}`
      ),
  });

  const confirmMutation = useMutation({
    mutationFn: () =>
      api.post<ApiResponse<{ complaint: CitizenReport }>>(
        `/citizen/complaints/${complaintId}/verify`,
        {}
      ),
    onSuccess: () => {
      toast.success('Thank you! Report marked as resolved.');
      void queryClient.invalidateQueries({ queryKey: ['citizen-report', complaintId] });
      void queryClient.invalidateQueries({ queryKey: ['citizen-reports'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not confirm resolution');
    },
  });

  const disputeMutation = useMutation({
    mutationFn: () => {
      const formData = new FormData();
      formData.set('reason', disputeReason.trim());
      disputePhotos.forEach((photo) => formData.append('photos', photo));
      return api.post<ApiResponse<{ complaint: CitizenReport }>, FormData>(
        `/citizen/complaints/${complaintId}/dispute`,
        formData
      );
    },
    onSuccess: () => {
      toast.success('Dispute submitted for Zonal Office review.');
      setDisputeOpen(false);
      setDisputeReason('');
      setDisputePhotos([]);
      void queryClient.invalidateQueries({ queryKey: ['citizen-report', complaintId] });
      void queryClient.invalidateQueries({ queryKey: ['citizen-reports'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not submit dispute');
    },
  });

  if (report.isLoading) {
    return <LoadingSpinner fullPage label="Loading report..." />;
  }

  const complaint = report.data?.data?.complaint;
  if (!complaint) {
    return (
      <EmptyState
        icon="clipboard"
        title="Report unavailable"
        description="This report may not exist or is no longer available."
      />
    );
  }

  const currentStep = getStepIndex(complaint.status);
  const isAwaitingVerification = complaint.status === 'awaiting_verification';

  const handleAddDisputePhotos = (files: FileList | null) => {
    const valid = Array.from(files ?? []).filter((file) =>
      ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
    );
    if (valid.length !== (files?.length ?? 0)) {
      toast.error('Use JPEG, PNG, or WebP photos.');
    }
    setDisputePhotos((prev) => [...prev, ...valid].slice(0, 3));
  };

  return (
    <div className="mx-auto max-w-lg space-y-4 pb-8">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-neutral-500">Garbage report</p>
          <h1 className="text-2xl font-bold text-neutral-900">
            {complaint.complaintNumber}
          </h1>
        </div>
        <Badge
          variant={
            complaint.status === 'verified' || complaint.status === 'closed'
              ? 'success'
              : complaint.status === 'disputed'
                ? 'danger'
                : complaint.requiresGeographicAllocation
                  ? 'warning'
                  : 'info'
          }
        >
          {complaint.requiresGeographicAllocation
            ? 'Awaiting area allocation'
            : labelStatus(complaint.status)}
        </Badge>
      </header>

      {complaint.photos.length > 0 && (
        <ComplaintImage
          src={complaint.photos[0]}
          alt="Reported waste"
          className="aspect-video w-full rounded-xl object-cover shadow-sm"
        />
      )}

      {/* Citizen Verification Section — shown ONLY when status === awaiting_verification */}
      {isAwaitingVerification && (
        <Card className="space-y-4 border-civic-300 bg-civic-50/70">
          <div>
            <h2 className="text-base font-bold text-neutral-900">
              Confirm Collection Resolution
            </h2>
            <p className="mt-1 text-sm text-neutral-700">
              {complaint.collectorUnit
                ? `Completed by ${complaint.collectorUnit.unitName} (${complaint.collectorUnit.unitCode})`
                : 'Collection has been marked complete'}
              {complaint.completedAt
                ? ` on ${format(new Date(complaint.completedAt), 'd MMM yyyy, h:mm a')}`
                : ''}
              .
            </p>
          </div>

          {complaint.completionPhotos && complaint.completionPhotos.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {complaint.photos[0] && (
                <div>
                  <p className="mb-1 text-xs font-semibold uppercase text-neutral-500">
                    Before
                  </p>
                  <ComplaintImage
                    src={complaint.photos[0]}
                    alt="Before collection"
                    className="aspect-video w-full rounded-lg border border-neutral-200 object-cover"
                  />
                </div>
              )}
              <div>
                <p className="mb-1 text-xs font-semibold uppercase text-civic-800">
                  After Collection
                </p>
                <ComplaintImage
                  src={complaint.completionPhotos[0]}
                  alt="After collection"
                  className="aspect-video w-full rounded-lg border border-civic-200 object-cover"
                />
              </div>
            </div>
          )}

          {!disputeOpen ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                size="lg"
                fullWidth
                className="min-h-[52px]"
                loading={confirmMutation.isPending}
                onClick={() => confirmMutation.mutate()}
                leftIcon={<CheckCircle2 className="h-5 w-5" />}
              >
                YES, RESOLVED
              </Button>
              <Button
                size="lg"
                variant="danger"
                fullWidth
                className="min-h-[52px]"
                disabled={confirmMutation.isPending}
                onClick={() => setDisputeOpen(true)}
                leftIcon={<XCircle className="h-5 w-5" />}
              >
                NO, NOT RESOLVED
              </Button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (disputeReason.trim().length < 5) {
                  toast.error('Please describe why the issue is not resolved (min 5 chars)');
                  return;
                }
                disputeMutation.mutate();
              }}
              className="space-y-3 rounded-xl border border-red-200 bg-white p-4"
            >
              <h3 className="text-sm font-bold text-neutral-900">
                Report Unresolved Issue
              </h3>
              <textarea
                rows={3}
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Explain what garbage remains or why collection is incomplete..."
                required
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-civic-600 focus:outline-none"
              />

              <input
                ref={disputeInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                multiple
                className="hidden"
                onChange={(e) => handleAddDisputePhotos(e.target.files)}
              />

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => disputeInputRef.current?.click()}
                  leftIcon={<Camera className="h-4 w-4" />}
                >
                  Add Photo ({disputePhotos.length}/3)
                </Button>
                {disputePhotos.map((file, idx) => (
                  <span
                    key={`${file.name}-${idx}`}
                    className="inline-flex items-center gap-1 rounded-md bg-neutral-100 px-2 py-1 text-xs text-neutral-700"
                  >
                    {file.name.slice(0, 18)}
                    <button
                      type="button"
                      onClick={() =>
                        setDisputePhotos((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove photo"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>

              <div className="flex gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  className="flex-1"
                  onClick={() => setDisputeOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="danger"
                  className="flex-1"
                  loading={disputeMutation.isPending}
                >
                  Submit Dispute
                </Button>
              </div>
            </form>
          )}
        </Card>
      )}

      {/* Status Timeline */}
      <Card className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
          Progress
        </p>
        <ol className="space-y-2">
          {TIMELINE_STEPS.map((step, index) => {
            const done = index <= currentStep;
            return (
              <li key={step.key} className="flex items-center gap-2.5 text-sm">
                <span
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                    done
                      ? 'bg-civic-800 text-white'
                      : 'border border-neutral-300 bg-white text-neutral-400'
                  )}
                >
                  {done ? '✓' : index + 1}
                </span>
                <span className={done ? 'font-medium text-neutral-900' : 'text-neutral-400'}>
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
      </Card>

      {complaint.verification && (
        <Card
          className={
            complaint.status === 'disputed'
              ? 'border-red-200 bg-red-50'
              : 'border-civic-200 bg-civic-50'
          }
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
            Verification Status
          </p>
          <p className="mt-1 text-sm font-medium text-neutral-900">
            {complaint.status === 'verified'
              ? 'Resolved and confirmed.'
              : complaint.status === 'disputed'
                ? 'Disputed — under Zonal Office review.'
                : `Decision: ${labelStatus(complaint.verification.decision)}`}
          </p>
          {complaint.verification.disputeReason && (
            <p className="mt-1 text-xs text-neutral-700">
              Reason: {complaint.verification.disputeReason}
            </p>
          )}
          {complaint.verification.officerNotes && (
            <p className="mt-1 text-xs text-neutral-700">
              Officer note: {complaint.verification.officerNotes}
            </p>
          )}
        </Card>
      )}

      <Card className="space-y-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
            Location
          </p>
          <p className="mt-1 flex items-center gap-1 text-sm text-neutral-700">
            <MapPin className="h-4 w-4 text-civic-700" />
            {complaint.address ??
              `${complaint.location.latitude.toFixed(6)}, ${complaint.location.longitude.toFixed(6)}`}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
            Submitted
          </p>
          <p className="mt-1 text-sm text-neutral-700">
            {format(new Date(complaint.createdAt), 'd MMMM yyyy, h:mm a')}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
            Waste type
          </p>
          <p className="mt-1 text-sm capitalize text-neutral-700">
            {labelStatus(complaint.wasteCategory)}
          </p>
        </div>
        {complaint.description && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
              Description
            </p>
            <p className="mt-1 text-sm text-neutral-700">{complaint.description}</p>
          </div>
        )}
      </Card>

      {complaint.requiresGeographicAllocation && (
        <Card className="border-amber-200 bg-amber-50">
          <p className="text-sm text-amber-900">
            Your report is safely recorded. Our team will assign it to the right collection area before dispatch.
          </p>
        </Card>
      )}
    </div>
  );
};

export default ComplaintDetailPage;
