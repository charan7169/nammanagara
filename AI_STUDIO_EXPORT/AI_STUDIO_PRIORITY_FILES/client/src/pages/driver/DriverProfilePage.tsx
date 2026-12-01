import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { api } from '@/utils/api';
import { useAuth } from '@/contexts/AuthContext';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Award, Calendar, LogOut, MapPin, Power, Star, Truck } from 'lucide-react';
import type { ApiResponse } from '@/types';

interface DriverProfileResponse {
  driver: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    licenseNumber: string | null;
    rating: number;
    totalCollections: number;
    thisMonthCollections: number;
    incentivePoints: number;
  };
  unit: {
    unitCode: string;
    unitName: string;
    vehicle: { registrationNumber: string; vehicleType: string };
    areas: Array<{ id: string; name: string; code: string }>;
  } | null;
  activeSession: { id: string; startedAt: string } | null;
  shift: { shiftType: string; startTime: string; endTime: string } | null;
}

export default function DriverProfilePage() {
  const { logout } = useAuth();
  const queryClient = useQueryClient();

  const profileQuery = useQuery({
    queryKey: ['driver-profile'],
    queryFn: () => api.get<ApiResponse<DriverProfileResponse>>('/driver/profile'),
  });

  const endDutyMutation = useMutation({
    mutationFn: () => api.post('/driver/duty/end', {}),
    onSuccess: () => {
      toast.success('Duty ended');
      void queryClient.invalidateQueries({ queryKey: ['driver-profile'] });
      void queryClient.invalidateQueries({ queryKey: ['driver-dashboard'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not end duty');
    },
  });

  if (profileQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading profile..." />;
  }

  const profile = profileQuery.data?.data;
  if (!profile) {
    return (
      <EmptyState
        icon="alert"
        title="Profile unavailable"
        description="Could not load driver profile."
      />
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Card className="flex items-center gap-4 p-5">
        <Avatar name={profile.driver.name} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold text-neutral-900">
            {profile.driver.name}
          </h1>
          <p className="text-sm text-neutral-600">{profile.driver.phone}</p>
          {profile.driver.licenseNumber && (
            <p className="text-xs text-neutral-500">
              License: {profile.driver.licenseNumber}
            </p>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4 text-center">
          <Truck className="mx-auto mb-1 h-5 w-5 text-civic-800" />
          <p className="text-xl font-bold text-neutral-900">
            {profile.driver.totalCollections}
          </p>
          <p className="text-xs text-neutral-500">Total Collections</p>
        </Card>
        <Card className="p-4 text-center">
          <Calendar className="mx-auto mb-1 h-5 w-5 text-civic-800" />
          <p className="text-xl font-bold text-neutral-900">
            {profile.driver.thisMonthCollections}
          </p>
          <p className="text-xs text-neutral-500">This Month</p>
        </Card>
        <Card className="p-4 text-center">
          <Star className="mx-auto mb-1 h-5 w-5 text-amber-500" />
          <p className="text-xl font-bold text-neutral-900">{profile.driver.rating}</p>
          <p className="text-xs text-neutral-500">Rating</p>
        </Card>
        <Card className="p-4 text-center">
          <Award className="mx-auto mb-1 h-5 w-5 text-civic-800" />
          <p className="text-xl font-bold text-neutral-900">
            {profile.driver.incentivePoints}
          </p>
          <p className="text-xs text-neutral-500">Incentive Points</p>
        </Card>
      </div>

      {profile.unit && (
        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-neutral-900">Collector Unit</h2>
            <Badge variant="info">{profile.unit.unitCode}</Badge>
          </div>
          <p className="text-sm text-neutral-700">
            {profile.unit.unitName} • Vehicle {profile.unit.vehicle.registrationNumber} (
            {profile.unit.vehicle.vehicleType.replace(/_/g, ' ')})
          </p>
          <div>
            <p className="mb-1 text-xs font-medium text-neutral-500">
              Authorized Collection Areas
            </p>
            <div className="flex flex-wrap gap-1.5">
              {profile.unit.areas.map((a) => (
                <Badge key={a.id} variant="neutral" size="sm">
                  <MapPin className="mr-1 h-3 w-3" />
                  {a.name}
                </Badge>
              ))}
            </div>
          </div>
        </Card>
      )}

      {profile.shift && (
        <Card className="p-4">
          <p className="text-xs font-medium uppercase text-neutral-500">Assigned Shift</p>
          <p className="mt-1 text-sm font-semibold capitalize text-neutral-900">
            {profile.shift.shiftType} ({profile.shift.startTime} – {profile.shift.endTime})
          </p>
        </Card>
      )}

      <div className="space-y-2 pt-2">
        {profile.activeSession && (
          <Button
            size="lg"
            variant="danger"
            fullWidth
            loading={endDutyMutation.isPending}
            onClick={() => endDutyMutation.mutate()}
            leftIcon={<Power className="h-4 w-4" />}
          >
            End Duty
          </Button>
        )}

        <Button
          size="lg"
          variant="secondary"
          fullWidth
          onClick={() => void logout()}
          leftIcon={<LogOut className="h-4 w-4" />}
        >
          Sign Out
        </Button>
      </div>
    </div>
  );
}
