import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import type { PaginatedResponse } from '@/types';

interface AuditLogEntry {
  id: string;
  actorType: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  oldData: Record<string, unknown> | null;
  newData: Record<string, unknown> | null;
  createdAt: string;
}

export default function AdminAuditLogsPage() {
  const [actorType, setActorType] = useState('');
  const [actionSearch, setActionSearch] = useState('');
  const [page, setPage] = useState(1);

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    p.set('page', String(page));
    p.set('limit', '25');
    if (actorType) p.set('actorType', actorType);
    if (actionSearch.trim()) p.set('action', actionSearch.trim());
    return p.toString();
  }, [page, actorType, actionSearch]);

  const logsQuery = useQuery({
    queryKey: ['admin-audit-logs', queryString],
    queryFn: () => api.get<PaginatedResponse<AuditLogEntry>>(`/admin/audit-logs?${queryString}`),
  });

  const logs = logsQuery.data?.data ?? [];
  const pagination = logsQuery.data?.pagination;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-neutral-900">Immutable Audit Logs</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Tamper-evident trail of administrative actions, role changes, zone edits, and interventions.
        </p>
      </header>

      <Card padding="md">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={actionSearch}
            onChange={(e) => {
              setActionSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by action (e.g. zonal_office, role_changed)..."
            className="h-11 rounded-lg border border-neutral-300 px-3 text-sm sm:col-span-2"
          />
          <select
            value={actorType}
            onChange={(e) => {
              setActorType(e.target.value);
              setPage(1);
            }}
            className="h-11 rounded-lg border border-neutral-300 bg-white px-3 text-sm"
          >
            <option value="">All Actors</option>
            <option value="super_admin">Super Admin</option>
            <option value="office_user">Office Staff</option>
            <option value="driver">Driver</option>
            <option value="citizen">Citizen</option>
            <option value="system">System</option>
          </select>
        </div>
      </Card>

      {logsQuery.isLoading ? (
        <LoadingSpinner fullPage label="Loading audit trail..." />
      ) : logs.length === 0 ? (
        <Card padding="lg">
          <EmptyState icon="clipboard" title="No audit logs found" description="Administrative actions will be recorded here." />
        </Card>
      ) : (
        <Card padding="none">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-neutral-200 text-left text-sm">
              <thead className="bg-neutral-50 text-xs font-semibold uppercase text-neutral-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 bg-white text-xs">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-500">
                      {format(new Date(log.createdAt), 'd MMM yyyy, HH:mm:ss')}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="neutral" size="sm">
                        {log.actorType}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-semibold text-neutral-900">{log.action}</td>
                    <td className="px-4 py-3 text-neutral-700">{log.entityType}</td>
                    <td className="max-w-md truncate px-4 py-3 font-mono text-[11px] text-neutral-600">
                      {log.newData ? JSON.stringify(log.newData) : '—'}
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
    </div>
  );
}
