import { useState, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { api } from '@/utils/api';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { ComplaintImage } from '@/components/citizen/ComplaintImage';
import {
  ArrowLeft,
  MapPin,
  Camera,
  CheckCircle2,
  Navigation,
  X,
} from 'lucide-react';
import type { ApiResponse } from '@/types';

interface DriverTaskDetailData {
  id: string;
  complaintId: string;
  complaintNumber: string;
  priority: string;
  wasteCategory: string;
  address: string | null;
  description: string | null;
  status: 'assigned' | 'en_route' | 'arrived' | 'in_progress' | 'completed';
  latitude: number;
  longitude: number;
  citizenName: string;
  collectionAreaName: string | null;
  photos: string[];
  completionPhotos: string[];
  timeline: Array<{ status: string; notes: string | null; changedAt: string }>;
}

export default function TaskDetailPage() {
  const navigate = useNavigate();
  const { taskId } = useParams<{ taskId: string }>();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [notes, setNotes] = useState('');

  const taskQuery = useQuery({
    queryKey: ['driver-task', taskId],
    enabled: Boolean(taskId),
    queryFn: () =>
      api.get<ApiResponse<{ task: DriverTaskDetailData }>>(`/driver/tasks/${taskId}`),
  });

  const transitionMutation = useMutation({
    mutationFn: (status: 'en_route' | 'arrived' | 'in_progress') =>
      api.patch(`/driver/tasks/${taskId}/status`, {
        status,
        ...(gpsCoords ? { latitude: gpsCoords.lat, longitude: gpsCoords.lng } : {}),
      }),
    onSuccess: () => {
      toast.success('Task progress updated');
      void queryClient.invalidateQueries({ queryKey: ['driver-task', taskId] });
      void queryClient.invalidateQueries({ queryKey: ['driver-dashboard'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not update task');
    },
  });

  const completeMutation = useMutation({
    mutationFn: () => {
      if (!photoFile) throw new Error('Completion photograph is required');
      if (!gpsCoords) throw new Error('GPS coordinates are required for completion');

      const formData = new FormData();
      formData.append('photos', photoFile);
      formData.set('latitude', String(gpsCoords.lat));
      formData.set('longitude', String(gpsCoords.lng));
      if (notes.trim()) formData.set('notes', notes.trim());

      return api.post<ApiResponse<{ task: DriverTaskDetailData }>, FormData>(
        `/driver/tasks/${taskId}/complete`,
        formData
      );
    },
    onSuccess: () => {
      toast.success('Collection submitted for verification');
      void queryClient.invalidateQueries({ queryKey: ['driver-task', taskId] });
      void queryClient.invalidateQueries({ queryKey: ['driver-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['driver-history'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not submit completion');
    },
  });

  const captureGPS = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported on this device');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setGpsCoords({ lat: coords.latitude, lng: coords.longitude });
      },
      () => {
        toast.error('Allow location access to capture completion GPS coordinates');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handlePhotoCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Use JPEG, PNG, or WebP images');
      return;
    }
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setPhotoPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
    captureGPS();
  };

  if (taskQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading task details..." />;
  }

  const task = taskQuery.data?.data?.task;
  if (!task) {
    return (
      <EmptyState
        icon="clipboard"
        title="Task not found"
        description="This task may have been reassigned or is no longer available."
      />
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-4 pb-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="rounded-lg p-2 hover:bg-neutral-200"
          aria-label="Go back"
        >
          <ArrowLeft className="h-6 w-6 text-neutral-700" />
        </button>
        <div>
          <p className="text-xs text-neutral-500">{task.complaintNumber}</p>
          <h1 className="text-lg font-bold text-neutral-900">Task Details</h1>
        </div>
      </div>

      {task.photos[0] && (
        <ComplaintImage
          src={task.photos[0]}
          alt="Reported garbage"
          className="aspect-video w-full rounded-xl border border-neutral-200 object-cover"
        />
      )}

      <Card className="space-y-3 p-4">
        <div className="flex items-center justify-between">
          <Badge variant="info">{task.status.replace(/_/g, ' ')}</Badge>
          <Badge variant="neutral">{task.wasteCategory.replace(/_/g, ' ')}</Badge>
        </div>

        <div>
          <p className="flex items-start gap-2 text-base font-semibold text-neutral-900">
            <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-civic-800" />
            <span>
              {task.address ?? `${task.latitude.toFixed(5)}, ${task.longitude.toFixed(5)}`}
            </span>
          </p>
          {task.collectionAreaName && (
            <p className="mt-1 pl-7 text-xs text-neutral-500">
              Area: {task.collectionAreaName}
            </p>
          )}
        </div>

        {task.description && (
          <p className="rounded-lg bg-neutral-50 p-3 text-sm text-neutral-700">
            {task.description}
          </p>
        )}

        <Button
          variant="secondary"
          fullWidth
          onClick={() =>
            window.open(
              `https://www.google.com/maps/dir/?api=1&destination=${task.latitude},${task.longitude}`,
              '_blank',
              'noopener,noreferrer'
            )
          }
          leftIcon={<Navigation className="h-4 w-4" />}
        >
          Open Navigation
        </Button>
      </Card>

      {task.status === 'completed' ? (
        <Card className="border-civic-200 bg-civic-50 p-5 text-center">
          <CheckCircle2 className="mx-auto mb-2 h-10 w-10 text-civic-800" />
          <h2 className="text-base font-bold text-civic-950">
            Collection Submitted for Verification
          </h2>
          <p className="mt-1 text-sm text-civic-900">
            The citizen will confirm resolution before final closure.
          </p>
        </Card>
      ) : task.status !== 'in_progress' ? (
        <Button
          size="lg"
          fullWidth
          className="min-h-[56px] text-base font-bold"
          loading={transitionMutation.isPending}
          onClick={() => {
            if (task.status === 'assigned') transitionMutation.mutate('en_route');
            else if (task.status === 'en_route') transitionMutation.mutate('arrived');
            else if (task.status === 'arrived') transitionMutation.mutate('in_progress');
          }}
        >
          {task.status === 'assigned'
            ? 'START NAVIGATION (EN ROUTE)'
            : task.status === 'en_route'
              ? 'MARK ARRIVED'
              : 'START COLLECTION'}
        </Button>
      ) : (
        <Card className="space-y-4 p-4">
          <h2 className="text-base font-bold text-neutral-900">
            Submit Completion Evidence
          </h2>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="hidden"
            onChange={handlePhotoCapture}
          />

          {photoPreview ? (
            <div className="relative">
              <img
                src={photoPreview}
                alt="After collection preview"
                className="aspect-video w-full rounded-lg object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setPhotoFile(null);
                  setPhotoPreview(null);
                }}
                className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white"
                aria-label="Remove photo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[140px] w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-neutral-300 bg-neutral-50 text-neutral-700 hover:bg-neutral-100"
            >
              <Camera className="h-8 w-8 text-civic-800" />
              <span className="text-sm font-semibold">Take After-Collection Photo</span>
            </button>
          )}

          <div className="flex items-center justify-between rounded-lg bg-neutral-50 px-3 py-2 text-xs text-neutral-700">
            <span>
              {gpsCoords
                ? `GPS: ${gpsCoords.lat.toFixed(5)}, ${gpsCoords.lng.toFixed(5)}`
                : 'GPS coordinates required'}
            </span>
            <button
              type="button"
              onClick={captureGPS}
              className="font-semibold text-civic-800 hover:underline"
            >
              Refresh GPS
            </button>
          </div>

          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional collection notes..."
            className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          />

          <Button
            size="lg"
            fullWidth
            className="min-h-[56px] text-base font-bold"
            disabled={!photoFile || !gpsCoords}
            loading={completeMutation.isPending}
            onClick={() => completeMutation.mutate()}
          >
            SUBMIT COMPLETION
          </Button>
        </Card>
      )}

      {task.timeline.length > 0 && (
        <Card className="p-4">
          <h3 className="text-sm font-semibold text-neutral-900">Progress Timeline</h3>
          <ul className="mt-3 space-y-2 text-xs">
            {task.timeline.map((step, idx) => (
              <li key={idx} className="flex items-center justify-between text-neutral-700">
                <span className="font-medium capitalize">{step.status.replace(/_/g, ' ')}</span>
                <span className="text-neutral-500">
                  {format(new Date(step.changedAt), 'd MMM, h:mm a')}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
