import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Building2, Eye, Plus, X } from 'lucide-react';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { ApiResponse } from '@/types';

interface AdminZoneSummary {
  id: string;
  name: string;
  code: string;
  address: string;
  city: string;
  state: string;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  staffCount: number;
  unitCount: number;
  vehicleCount: number;
  complaintCount: number;
}

export default function AdminZonesPage() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [state, setState] = useState('Karnataka');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [managerName, setManagerName] = useState('');
  const [managerEmail, setManagerEmail] = useState('');
  const [managerPassword, setManagerPassword] = useState('');

  const zonesQuery = useQuery({
    queryKey: ['admin-zones'],
    queryFn: () => api.get<ApiResponse<{ zones: AdminZoneSummary[] }>>('/admin/zones'),
  });

  const createZoneMutation = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        address: address.trim(),
        city: city.trim(),
        state: state.trim(),
        phone: phone.trim() || null,
        email: email.trim() || null,
      };
      if (managerName.trim() && managerEmail.trim() && managerPassword) {
        payload.initialManager = {
          name: managerName.trim(),
          email: managerEmail.trim(),
          password: managerPassword,
        };
      }
      return api.post('/admin/zones', payload);
    },
    onSuccess: () => {
      toast.success('Zonal Office created');
      setCreateOpen(false);
      setName('');
      setCode('');
      setAddress('');
      setPhone('');
      setEmail('');
      setManagerName('');
      setManagerEmail('');
      setManagerPassword('');
      void queryClient.invalidateQueries({ queryKey: ['admin-zones'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not create Zonal Office');
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/admin/zones/${id}`, { isActive }),
    onSuccess: () => {
      toast.success('Zonal Office status updated');
      void queryClient.invalidateQueries({ queryKey: ['admin-zones'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Could not update status');
    },
  });

  if (zonesQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading Zonal Offices..." />;
  }

  const zones = zonesQuery.data?.data?.zones ?? [];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">Zonal Offices</h1>
          <p className="mt-1 text-sm text-neutral-500">
            Register and govern Bengaluru municipal zones, office managers, and boundaries.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
          Register Zonal Office
        </Button>
      </header>

      {zones.length === 0 ? (
        <Card padding="lg">
          <EmptyState
            icon="clipboard"
            title="No Zonal Offices registered"
            description="Create your first Zonal Office to start managing collection areas and Collector Units."
            action={
              <Button onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>
                Register Zonal Office
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {zones.map((zone) => (
            <Card key={zone.id} className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-civic-800" />
                    <div>
                      <h2 className="text-base font-semibold text-neutral-900">{zone.name}</h2>
                      <p className="text-xs text-neutral-500">
                        {zone.code} • {zone.city}
                      </p>
                    </div>
                  </div>
                  <Badge variant={zone.isActive ? 'success' : 'neutral'}>
                    {zone.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </div>

                <p className="mt-3 text-xs text-neutral-600">{zone.address}</p>

                <dl className="mt-4 grid grid-cols-4 gap-2 rounded-lg bg-neutral-50 p-2.5 text-center text-xs">
                  <div>
                    <dt className="text-neutral-500">Staff</dt>
                    <dd className="font-bold text-neutral-900">{zone.staffCount}</dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Units</dt>
                    <dd className="font-bold text-neutral-900">{zone.unitCount}</dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Vehicles</dt>
                    <dd className="font-bold text-neutral-900">{zone.vehicleCount}</dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Reports</dt>
                    <dd className="font-bold text-civic-800">{zone.complaintCount}</dd>
                  </div>
                </dl>
              </div>

              <div className="flex items-center gap-2 border-t border-neutral-100 pt-3">
                <Link
                  to={`/admin/zones/${zone.id}`}
                  className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Inspect Zone
                </Link>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (
                      window.confirm(
                        `${zone.isActive ? 'Deactivate' : 'Activate'} ${zone.name}? Historical records will be preserved.`
                      )
                    ) {
                      toggleActiveMutation.mutate({ id: zone.id, isActive: !zone.isActive });
                    }
                  }}
                >
                  {zone.isActive ? 'Deactivate' : 'Activate'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
              <h2 className="text-lg font-bold text-neutral-900">Register Zonal Office</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createZoneMutation.mutate();
              }}
              className="flex-1 space-y-4 overflow-y-auto p-6"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input label="Office Name" value={name} onChange={(e) => setName(e.target.value)} required />
                <Input label="Office Code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="BLR-SOUTH" required />
              </div>
              <Input label="Address" value={address} onChange={(e) => setAddress(e.target.value)} required />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} required />
                <Input label="State" value={state} onChange={(e) => setState(e.target.value)} required />
                <Input label="Phone (optional)" value={phone} onChange={(e) => setPhone(e.target.value)} />
                <Input label="Email (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>

              <div className="space-y-3 rounded-xl border border-neutral-200 p-4">
                <h3 className="text-sm font-semibold text-neutral-900">
                  Initial Zonal Manager (Optional)
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input label="Manager Name" value={managerName} onChange={(e) => setManagerName(e.target.value)} />
                  <Input label="Manager Email" type="email" value={managerEmail} onChange={(e) => setManagerEmail(e.target.value)} />
                  <div className="sm:col-span-2">
                    <Input label="Password (min 8 chars)" type="password" value={managerPassword} onChange={(e) => setManagerPassword(e.target.value)} />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" loading={createZoneMutation.isPending}>
                  Register Office
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
