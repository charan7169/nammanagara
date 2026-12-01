import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { Plus, Search, Shield, X } from 'lucide-react';
import { api } from '@/utils/api';
import { useAuth } from '@/contexts/AuthContext';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { ApiResponse, PaginatedResponse } from '@/types';

interface PlatformUserItem {
  id: string;
  name: string;
  email: string;
  role: string;
  zonalOfficeId: string | null;
  zonalOfficeName: string | null;
  isActive: boolean;
  createdAt: string;
}

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [createType, setCreateType] = useState<'super_admin' | 'office_staff' | null>(null);
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formZoneId, setFormZoneId] = useState('');
  const [formStaffRole, setFormStaffRole] = useState<'manager' | 'operator' | 'verifier'>('manager');

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    p.set('page', String(page));
    p.set('limit', '20');
    if (roleFilter) p.set('role', roleFilter);
    if (statusFilter) p.set('isActive', statusFilter);
    if (search.trim()) p.set('search', search.trim());
    return p.toString();
  }, [page, roleFilter, statusFilter, search]);

  const usersQuery = useQuery({
    queryKey: ['admin-users', queryString],
    queryFn: () => api.get<PaginatedResponse<PlatformUserItem>>(`/admin/users?${queryString}`),
  });

  const zonesQuery = useQuery({
    queryKey: ['admin-zones'],
    enabled: createType === 'office_staff',
    queryFn: () => api.get<ApiResponse<{ zones: Array<{ id: string; name: string; code: string }> }>>('/admin/zones'),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ role, id, isActive }: { role: string; id: string; isActive: boolean }) =>
      api.patch(`/admin/users/${role}/${id}/status`, { isActive }),
    onSuccess: () => {
      toast.success('Account status updated');
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err: Error) => toast.error(err.message || 'Could not update account status'),
  });

  const createAccountMutation = useMutation({
    mutationFn: () => {
      if (createType === 'super_admin') {
        return api.post('/admin/users/super-admins', {
          name: formName.trim(),
          email: formEmail.trim(),
          password: formPassword,
        });
      }
      return api.post('/admin/users/office-staff', {
        zonalOfficeId: formZoneId,
        name: formName.trim(),
        email: formEmail.trim(),
        password: formPassword,
        role: formStaffRole,
      });
    },
    onSuccess: () => {
      toast.success('Account created');
      setCreateType(null);
      setFormName('');
      setFormEmail('');
      setFormPassword('');
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err: Error) => toast.error(err.message || 'Could not create account'),
  });

  const users = usersQuery.data?.data ?? [];
  const pagination = usersQuery.data?.pagination;
  const zones = zonesQuery.data?.data?.zones ?? [];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">User Management</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Manage platform accounts, office staff roles, and Super Admin access.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => setCreateType('office_staff')}
            leftIcon={<Plus className="h-4 w-4" />}
          >
            Add Office Staff
          </Button>
          <Button
            onClick={() => setCreateType('super_admin')}
            leftIcon={<Shield className="h-4 w-4" />}
          >
            Add Super Admin
          </Button>
        </div>
      </header>

      <Card padding="md">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name or email..."
              className="h-11 w-full rounded-lg border border-neutral-300 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="h-11 rounded-lg border border-neutral-300 bg-white px-3 text-sm"
          >
            <option value="">All Roles</option>
            <option value="super_admin">Super Admin</option>
            <option value="manager">Zone Manager</option>
            <option value="operator">Zone Operator</option>
            <option value="verifier">Zone Verifier</option>
            <option value="driver">Driver</option>
            <option value="citizen">Citizen</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-11 rounded-lg border border-neutral-300 bg-white px-3 text-sm"
          >
            <option value="">All Statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>
      </Card>

      {usersQuery.isLoading ? (
        <LoadingSpinner fullPage label="Loading users..." />
      ) : users.length === 0 ? (
        <Card padding="lg">
          <EmptyState icon="user" title="No users found" description="Try adjusting your search or role filters." />
        </Card>
      ) : (
        <Card padding="none">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
              <thead className="bg-neutral-50 text-xs font-semibold uppercase text-neutral-500">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Zonal Office</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Joined</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 bg-white">
                {users.map((u) => {
                  const isSelf = currentUser?.id === u.id;
                  return (
                    <tr key={`${u.role}-${u.id}`} className="hover:bg-neutral-50">
                      <td className="px-4 py-3">
                        <Link
                          to={`/admin/users/${u.id}?role=${u.role}`}
                          className="font-semibold text-neutral-900 hover:text-civic-800 hover:underline"
                        >
                          {u.name}
                        </Link>
                        <p className="text-xs text-neutral-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 capitalize">{u.role.replace(/_/g, ' ')}</td>
                      <td className="px-4 py-3 text-neutral-600">{u.zonalOfficeName ?? '—'}</td>
                      <td className="px-4 py-3">
                        <Badge variant={u.isActive ? 'success' : 'neutral'} size="sm">
                          {u.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-neutral-500">
                        {format(new Date(u.createdAt), 'd MMM yyyy')}
                      </td>
                      <td className="px-4 py-3">
                        <Button
                          size="sm"
                          variant={u.isActive ? 'ghost' : 'secondary'}
                          disabled={isSelf && u.role === 'super_admin' && u.isActive}
                          onClick={() => {
                            if (
                              window.confirm(
                                `${u.isActive ? 'Deactivate' : 'Activate'} ${u.name} (${u.role})?`
                              )
                            ) {
                              toggleStatusMutation.mutate({
                                role: u.role,
                                id: u.id,
                                isActive: !u.isActive,
                              });
                            }
                          }}
                        >
                          {u.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-neutral-200 px-4 py-3 text-sm">
              <span className="text-neutral-500">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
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

      {createType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
              <h2 className="text-lg font-bold text-neutral-900">
                {createType === 'super_admin' ? 'New Super Admin' : 'New Office Staff'}
              </h2>
              <button type="button" onClick={() => setCreateType(null)} className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createAccountMutation.mutate();
              }}
              className="space-y-4 p-6"
            >
              {createType === 'office_staff' && (
                <>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-neutral-700">Zonal Office</label>
                    <select
                      value={formZoneId}
                      onChange={(e) => setFormZoneId(e.target.value)}
                      required
                      className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm"
                    >
                      <option value="">Select Zonal Office...</option>
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.name} ({z.code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-neutral-700">Staff Role</label>
                    <select
                      value={formStaffRole}
                      onChange={(e) => setFormStaffRole(e.target.value as 'manager' | 'operator' | 'verifier')}
                      className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-sm"
                    >
                      <option value="manager">Manager</option>
                      <option value="operator">Operator</option>
                      <option value="verifier">Verifier</option>
                    </select>
                  </div>
                </>
              )}
              <Input label="Full Name" value={formName} onChange={(e) => setFormName(e.target.value)} required />
              <Input label="Email" type="email" value={formEmail} onChange={(e) => setFormEmail(e.target.value)} required />
              <Input label="Password (min 8 chars)" type="password" value={formPassword} onChange={(e) => setFormPassword(e.target.value)} required />

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => setCreateType(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={createAccountMutation.isPending}>
                  Create Account
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
