import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { ArrowLeft } from 'lucide-react';
import { api } from '@/utils/api';
import { useAuth } from '@/contexts/AuthContext';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { ApiResponse } from '@/types';

interface UserDetail {
  id: string;
  name: string;
  email: string;
  role: string;
  zonalOfficeName: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export default function AdminUserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const role = searchParams.get('role') ?? 'citizen';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();

  const [newRole, setNewRole] = useState<'manager' | 'operator' | 'verifier'>('operator');
  const [roleReason, setRoleReason] = useState('');

  const detailQuery = useQuery({
    queryKey: ['admin-user-detail', role, id],
    enabled: Boolean(id),
    queryFn: () => api.get<ApiResponse<{ user: UserDetail }>>(`/admin/users/${role}/${id}`),
  });

  const statusMutation = useMutation({
    mutationFn: (isActive: boolean) =>
      api.patch(`/admin/users/${role}/${id}/status`, { isActive }),
    onSuccess: () => {
      toast.success('Account status updated');
      void queryClient.invalidateQueries({ queryKey: ['admin-user-detail', role, id] });
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err: Error) => toast.error(err.message || 'Status update failed'),
  });

  const roleMutation = useMutation({
    mutationFn: () =>
      api.patch(`/admin/users/office-staff/${id}/role`, {
        role: newRole,
        reason: roleReason.trim(),
      }),
    onSuccess: () => {
      toast.success('Staff role updated');
      setRoleReason('');
      navigate(`/admin/users/${id}?role=${newRole}`, { replace: true });
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err: Error) => toast.error(err.message || 'Role update failed'),
  });

  if (detailQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading user details..." />;
  }

  const user = detailQuery.data?.data?.user;
  if (!user) {
    return (
      <EmptyState icon="user" title="User not found" description="Account record could not be located." />
    );
  }

  const isOfficeStaff = ['manager', 'operator', 'verifier'].includes(user.role);
  const isSelf = currentUser?.id === user.id;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/admin/users')}
          className="rounded-lg p-2 hover:bg-neutral-200"
          aria-label="Back to users"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">{user.name}</h1>
          <p className="text-sm text-neutral-500">{user.email}</p>
        </div>
      </div>

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <Badge variant="info">{user.role.replace(/_/g, ' ')}</Badge>
          <Badge variant={user.isActive ? 'success' : 'neutral'}>
            {user.isActive ? 'Active' : 'Inactive'}
          </Badge>
        </div>

        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-neutral-500">Zonal Office</dt>
            <dd className="font-medium text-neutral-900">{user.zonalOfficeName ?? 'Platform-wide'}</dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-500">Phone</dt>
            <dd className="font-medium text-neutral-900">{user.phone ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-500">Created</dt>
            <dd>{format(new Date(user.createdAt), 'd MMM yyyy, h:mm a')}</dd>
          </div>
          <div>
            <dt className="text-xs text-neutral-500">Updated</dt>
            <dd>{format(new Date(user.updatedAt), 'd MMM yyyy, h:mm a')}</dd>
          </div>
        </dl>

        <div className="border-t border-neutral-200 pt-4">
          <Button
            variant={user.isActive ? 'danger' : 'primary'}
            disabled={isSelf && user.role === 'super_admin' && user.isActive}
            loading={statusMutation.isPending}
            onClick={() => {
              if (window.confirm(`${user.isActive ? 'Deactivate' : 'Activate'} ${user.name}?`)) {
                statusMutation.mutate(!user.isActive);
              }
            }}
          >
            {user.isActive ? 'Deactivate Account' : 'Activate Account'}
          </Button>
        </div>
      </Card>

      {isOfficeStaff && (
        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-neutral-900">Change Office Staff Role</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              roleMutation.mutate();
            }}
            className="space-y-3"
          >
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as 'manager' | 'operator' | 'verifier')}
              className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm"
            >
              <option value="manager">Manager</option>
              <option value="operator">Operator</option>
              <option value="verifier">Verifier</option>
            </select>
            <Input
              label="Audit Reason"
              value={roleReason}
              onChange={(e) => setRoleReason(e.target.value)}
              placeholder="Explain why role is changing..."
              required
            />
            <Button type="submit" loading={roleMutation.isPending}>
              Update Role
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
