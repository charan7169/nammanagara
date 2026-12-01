import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { ApiResponse, ZonalSettingsInfo } from '@/types';

export default function SettingsPage() {
  const settingsQuery = useQuery({
    queryKey: ['zonal-settings'],
    queryFn: () => api.get<ApiResponse<ZonalSettingsInfo>>('/zonal/settings'),
  });

  if (settingsQuery.isLoading) {
    return <LoadingSpinner fullPage label="Loading office settings..." />;
  }

  const settings = settingsQuery.data?.data;
  if (!settings) {
    return (
      <EmptyState
        icon="alert"
        title="Settings unavailable"
        description="Could not load zonal office configuration."
      />
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-neutral-900">Zonal Office Settings</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Office profile, jurisdiction contact details, and authorized office staff.
        </p>
      </header>

      <Card>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-neutral-900">{settings.office.name}</h2>
            <p className="text-xs text-neutral-500">Office Code: {settings.office.code}</p>
          </div>
          <Badge variant={settings.office.isActive ? 'success' : 'neutral'}>
            {settings.office.isActive ? 'Active' : 'Inactive'}
          </Badge>
        </div>

        <dl className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-neutral-500">Address</dt>
            <dd className="mt-0.5 text-neutral-800">{settings.office.address}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-neutral-500">City / State</dt>
            <dd className="mt-0.5 text-neutral-800">
              {settings.office.city}, {settings.office.state}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-neutral-500">Phone</dt>
            <dd className="mt-0.5 text-neutral-800">{settings.office.phone ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-neutral-500">Official Email</dt>
            <dd className="mt-0.5 text-neutral-800">{settings.office.email ?? '—'}</dd>
          </div>
        </dl>
      </Card>

      <Card padding="none">
        <div className="border-b border-neutral-200 px-5 py-4">
          <h2 className="text-base font-semibold text-neutral-900">Authorized Office Staff</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
            <thead className="bg-neutral-50 text-xs font-semibold uppercase text-neutral-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 bg-white">
              {settings.staff.map((member) => (
                <tr key={member.id}>
                  <td className="px-4 py-3 font-medium text-neutral-900">{member.name}</td>
                  <td className="px-4 py-3 text-neutral-600">{member.email}</td>
                  <td className="px-4 py-3 capitalize text-neutral-700">{member.role}</td>
                  <td className="px-4 py-3">
                    <Badge variant={member.isActive ? 'success' : 'neutral'} size="sm">
                      {member.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
