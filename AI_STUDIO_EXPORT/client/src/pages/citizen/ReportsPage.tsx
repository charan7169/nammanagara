import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { MapPin } from 'lucide-react';
import { api } from '@/utils/api';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { ComplaintImage } from '@/components/citizen/ComplaintImage';
import type { CitizenReport, PaginatedResponse } from '@/types';

const statusVariant = (status: string) => status === 'verified' || status === 'closed' ? 'success' : status === 'disputed' ? 'danger' : status === 'assigned' ? 'info' : 'warning';
const labelStatus = (status: string) => status.replace(/_/g, ' ');

const ReportsPage: React.FC = () => {
  const reports = useQuery({ queryKey: ['citizen-reports'], queryFn: () => api.get<PaginatedResponse<CitizenReport>>('/citizen/complaints?limit=50') });
  if (reports.isLoading) return <LoadingSpinner fullPage label="Loading your reports..." />;
  if (reports.isError) return <EmptyState icon="clipboard" title="Reports unavailable" description="Please try again in a moment." />;
  const items = reports.data?.data ?? [];
  if (!items.length) return <EmptyState icon="clipboard" title="No reports yet" description="Use Report to send your first garbage report." />;
  return <div className="space-y-3"><header><h1 className="text-2xl font-bold text-neutral-900">My reports</h1><p className="mt-1 text-sm text-neutral-500">Track each report from submission to resolution.</p></header>{items.map((report) => <Link key={report.id} to={`/citizen/reports/${report.id}`} className="block"><Card className="flex gap-3 p-3 transition-shadow hover:shadow-md"><div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-neutral-100">{report.photos[0] && <ComplaintImage src={report.photos[0]} alt="Reported waste" className="h-full w-full object-cover" />}</div><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><p className="font-semibold text-neutral-900">{report.complaintNumber}</p><Badge variant={statusVariant(report.status)}>{labelStatus(report.status)}</Badge></div><p className="mt-1 flex items-center gap-1 text-sm text-neutral-600"><MapPin className="h-3.5 w-3.5" />{report.address ?? `${report.location.latitude.toFixed(5)}, ${report.location.longitude.toFixed(5)}`}</p><p className="mt-2 text-xs text-neutral-400">Submitted {format(new Date(report.createdAt), 'd MMM yyyy, h:mm a')}</p></div></Card></Link>)}</div>;
};
export default ReportsPage;
