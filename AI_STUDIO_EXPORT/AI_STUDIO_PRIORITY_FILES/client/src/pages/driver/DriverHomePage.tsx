import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { cn } from '@/utils/cn';
import { api } from '@/utils/api';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import {
  MapPin,
  Navigation,
  Clock,
  CheckCircle2,
  Truck,
  Eye,
  ArrowRight,
  CircleDot,
} from 'lucide-react';
import type { ApiResponse } from '@/types';

interface DriverTaskSummary {
  id: string;
  complaintId: string;
  complaintNumber: string;
  priority: string;
  wasteCategory: string;
  address: string | null;
  description: string | null;
  status: 'assigned' | 'en_route' | 'arrived' | 'in_progress';
  latitude: number;
  longitude: number;
  distanceKm: number | null;
  estimatedMinutes: number | null;
  citizenName: string;
  collectionAreaName: string | null;
}

interface DriverDashboardData {
  unit: {
    unitId: string;
    unitCode: string;
    unitName: string;
    dutyStatus: string;
    isAvailable: boolean;
    vehicle: {
      registrationNumber: string;
      vehicleType: string;
    };
  } | null;
  activeSession: { id: string; startedAt: string } | null;
  currentTask: DriverTaskSummary | null;
  upcomingTasks: DriverTaskSummary[];
  stats: { completedToday: number; pendingCount: number };
}

const priorityStyles: Record<string, { bg: string; text: string; dot: string }> = {
  urgent: { bg: 'bg-red-100', text: 'text-red-800', dot: 'bg-red-600' },
  high: { bg: 'bg-red-100', text: 'text-red-700', dot: 'bg-red-500' },
  medium: { bg: 'bg-amber-100', text: 'text-amber-700', dot: 'bg-amber-500' },
  low: { bg: 'bg-green-100', text: 'text-green-700', dot: 'bg-green-500' },
};

export default function DriverHomePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const dashboardQuery = useQuery({
    queryKey: ['driver-dashboard'],
    queryFn: () =>
      api.get<ApiResponse<DriverDashboardData>>('/driver/dashboard'),
  });

  const startDutyMutation = useMutation({
    mutationFn: () =>
      new Promise<{ latitude?: number; longitude?: number; accuracy?: number }>((resolve) => {
        if (!navigator.geolocation) {
          resolve({});
          return;
        }
        navigator.geolocation.getCurrentPosition(
          ({ coords }) =>
            resolve({
              latitude: coords.latitude,
              longitude: coords.longitude,
              accuracy: coords.accuracy,
            }),
          () => resolve({}),
          { enableHighAccuracy: true, timeout: 6000 }
        );
      }).then((coords) => api.post('/driver/duty/start', coords)),
    onSuccess: () => {
      toast.success('Duty started — GPS tracking active');
      void queryClient.invalidateQueries({ queryKey: ['driver-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['driver-profile'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not start duty');
    },
  });

  const endDutyMutation = useMutation({
    mutationFn: () => api.post('/driver/duty/end', {}),
    onSuccess: () => {
      toast.success('Duty ended — GPS tracking stopped');
      void queryClient.invalidateQueries({ queryKey: ['driver-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['driver-profile'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not end duty');
    },
  });

  const transitionMutation = useMutation({
    mutationFn: ({
      taskId,
      status,
    }: {
      taskId: string;
      status: 'en_route' | 'arrived' | 'in_progress';
    }) => api.patch(`/driver/tasks/${taskId}/status`, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['driver-dashboard'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not update task status');
    },
  });

  if (dashboardQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading Collector Unit dashboard..." />;
  }

  if (dashboardQuery.isError || !dashboardQuery.data?.data) {
    return (
      <EmptyState
        icon="alert"
        title="Dashboard unavailable"
        description="Could not load Collector Unit status. Please check your connection."
      />
    );
  }

  const { unit, activeSession, currentTask, upcomingTasks, stats } =
    dashboardQuery.data.data;
  const isOnDuty = Boolean(activeSession);

  if (!unit) {
    return (
      <div className="mx-auto max-w-lg py-6">
        <EmptyState
          icon="alert"
          title="No Collector Unit Assigned"
          description="Contact your Zonal Office to assign your driver profile to an active Collector Unit and vehicle."
        />
      </div>
    );
  }

  const pStyle = currentTask
    ? priorityStyles[currentTask.priority] ?? priorityStyles.medium
    : priorityStyles.medium;

  const handleTaskAction = () => {
    if (!currentTask) return;
    if (currentTask.status === 'assigned') {
      window.open(
        `https://www.google.com/maps/dir/?api=1&destination=${currentTask.latitude},${currentTask.longitude}`,
        '_blank',
        'noopener,noreferrer'
      );
      transitionMutation.mutate({ taskId: currentTask.id, status: 'en_route' });
    } else if (currentTask.status === 'en_route') {
      transitionMutation.mutate({ taskId: currentTask.id, status: 'arrived' });
    } else if (currentTask.status === 'arrived') {
      transitionMutation.mutate({ taskId: currentTask.id, status: 'in_progress' });
    } else if (currentTask.status === 'in_progress') {
      navigate(`/driver/task/${currentTask.id}`);
    }
  };

  const getActionLabel = (status: DriverTaskSummary['status']) => {
    switch (status) {
      case 'assigned':
        return 'NAVIGATE';
      case 'en_route':
        return 'ARRIVED';
      case 'arrived':
        return 'START COLLECTION';
      case 'in_progress':
        return 'COMPLETE COLLECTION';
    }
  };

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-5 pb-4">
      <div className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
              {unit.unitCode} • {unit.vehicle.registrationNumber}
            </p>
            <div className="mt-1 flex items-center gap-2">
              <span
                className={cn(
                  'h-3 w-3 rounded-full',
                  isOnDuty ? 'animate-pulse bg-green-600' : 'bg-neutral-400'
                )}
              />
              <span className="text-lg font-bold text-neutral-900">
                {isOnDuty ? 'ON DUTY' : 'OFF DUTY'}
              </span>
            </div>
          </div>

          <Button
            size="lg"
            variant={isOnDuty ? 'danger' : 'primary'}
            loading={startDutyMutation.isPending || endDutyMutation.isPending}
            onClick={() =>
              isOnDuty ? endDutyMutation.mutate() : startDutyMutation.mutate()
            }
          >
            {isOnDuty ? 'END DUTY' : 'START DUTY'}
          </Button>
        </div>
      </div>

      {!isOnDuty ? (
        <Card className="p-6 text-center">
          <Truck className="mx-auto mb-3 h-10 w-10 text-neutral-400" />
          <h2 className="text-base font-semibold text-neutral-900">
            Collector Unit Off Duty
          </h2>
          <p className="mt-1 text-sm text-neutral-500">
            Tap START DUTY to enable GPS tracking and receive automatic collection tasks.
          </p>
        </Card>
      ) : !currentTask ? (
        <Card className="p-6 text-center">
          <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-civic-700" />
          <h2 className="text-base font-semibold text-neutral-900">No Pending Tasks</h2>
          <p className="mt-1 text-sm text-neutral-500">
            Your Collector Unit is available and ready for automatic dispatch.
          </p>
        </Card>
      ) : (
        <Card className="space-y-4 border-civic-200 p-5">
          <div className="flex items-center justify-between">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase',
                pStyle.bg,
                pStyle.text
              )}
            >
              <CircleDot className="h-3 w-3" />
              {currentTask.priority} Priority
            </span>
            <Badge variant="neutral">{currentTask.wasteCategory.replace(/_/g, ' ')}</Badge>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
              {currentTask.complaintNumber}
              {currentTask.collectionAreaName ? ` • ${currentTask.collectionAreaName}` : ''}
            </p>
            <h2 className="mt-1 flex items-start gap-2 text-lg font-bold text-neutral-900">
              <MapPin className="mt-1 h-5 w-5 shrink-0 text-civic-800" />
              <span>
                {currentTask.address ??
                  `${currentTask.latitude.toFixed(5)}, ${currentTask.longitude.toFixed(5)}`}
              </span>
            </h2>
          </div>

          {(currentTask.distanceKm !== null || currentTask.estimatedMinutes !== null) && (
            <div className="flex items-center gap-4 text-sm font-medium text-neutral-700">
              {currentTask.distanceKm !== null && (
                <span className="flex items-center gap-1">
                  <Navigation className="h-4 w-4 text-civic-800" />
                  {currentTask.distanceKm} km away
                </span>
              )}
              {currentTask.estimatedMinutes !== null && (
                <span className="flex items-center gap-1">
                  <Clock className="h-4 w-4 text-civic-800" />
                  ~{currentTask.estimatedMinutes} min
                </span>
              )}
            </div>
          )}

          <div className="space-y-2 pt-2">
            <Button
              size="lg"
              fullWidth
              className="min-h-[56px] text-base font-bold"
              loading={transitionMutation.isPending}
              onClick={handleTaskAction}
            >
              {getActionLabel(currentTask.status)}
            </Button>

            <Button
              size="lg"
              variant="secondary"
              fullWidth
              className="min-h-[50px]"
              onClick={() => navigate(`/driver/task/${currentTask.id}`)}
              leftIcon={<Eye className="h-4 w-4" />}
            >
              VIEW DETAILS
            </Button>
          </div>
        </Card>
      )}

      {upcomingTasks.length > 0 && (
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
              Next in Queue ({upcomingTasks.length})
            </p>
            <ArrowRight className="h-4 w-4 text-neutral-400" />
          </div>
          <p className="mt-1 font-medium text-neutral-900">
            {upcomingTasks[0].address ?? upcomingTasks[0].complaintNumber}
          </p>
          <p className="mt-0.5 text-xs text-neutral-500">
            {upcomingTasks[0].wasteCategory.replace(/_/g, ' ')} • {upcomingTasks[0].priority} priority
          </p>
        </Card>
      )}

      <Card className="p-4">
        <div className="flex items-center justify-around text-center">
          <div>
            <p className="text-2xl font-bold text-civic-800">{stats.completedToday}</p>
            <p className="text-xs font-medium text-neutral-500">Completed Today</p>
          </div>
          <div className="h-8 w-px bg-neutral-200" />
          <div>
            <p className="text-2xl font-bold text-neutral-900">{stats.pendingCount}</p>
            <p className="text-xs font-medium text-neutral-500">Pending Tasks</p>
          </div>
        </div>
      </Card>
    </div>
  );
}
