import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Camera, ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/utils/cn';
import { formatDistanceToNow } from 'date-fns';

// ---------------------------------------------------------------------------
// Citizen Home Page
// ---------------------------------------------------------------------------
// The single most important screen for citizens. Must communicate the primary
// action – "Report Garbage" – within 3 seconds of opening.
// ---------------------------------------------------------------------------

// TODO: Replace with real API data from GET /api/citizen/reports?limit=3
const MOCK_REPORTS = [
  {
    id: 'NN-2024-00042',
    thumbnail: '/placeholder-report-1.jpg',
    address: '3rd Cross, Jayanagar 4th Block, Bengaluru',
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
    status: 'assigned' as const,
  },
  {
    id: 'NN-2024-00039',
    thumbnail: '/placeholder-report-2.jpg',
    address: 'Near Lalbagh West Gate, Mavalli',
    createdAt: new Date(Date.now() - 26 * 60 * 60 * 1000), // 1 day ago
    status: 'resolved' as const,
  },
];

const STATUS_STYLES: Record<string, { label: string; variant: string }> = {
  submitted: { label: 'Submitted', variant: 'default' },
  assigned: { label: 'Assigned', variant: 'info' },
  in_progress: { label: 'In Progress', variant: 'warning' },
  awaiting_verification: { label: 'Verify', variant: 'warning' },
  resolved: { label: 'Resolved', variant: 'success' },
  escalated: { label: 'Escalated', variant: 'danger' },
};

const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();

  const firstName = user?.name?.split(' ')[0];
  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  // TODO: Replace with real reports from API / context
  const reports = MOCK_REPORTS;

  return (
    <div className="min-h-screen bg-neutral-50">
      <div className="max-w-lg mx-auto px-4 pt-6 pb-24 space-y-6">
        {/* ---- Greeting -------------------------------------------------- */}
        <header>
          <h1 className="text-2xl font-bold text-neutral-800">
            Hello{firstName ? `, ${firstName}` : '!'}
          </h1>
          <p className="text-sm text-neutral-500 mt-0.5">📍 Bengaluru</p>
          <p className="text-xs text-neutral-400 mt-0.5">{today}</p>
        </header>

        {/* ---- Primary Action ------------------------------------------- */}
        <button
          onClick={() => navigate('/citizen/report')}
          className={cn(
            'w-full flex items-center justify-center gap-3',
            'bg-civic-800 hover:bg-civic-900 active:scale-[0.98]',
            'text-white font-bold text-lg',
            'rounded-2xl shadow-lg',
            'h-16 transition-all',
          )}
          aria-label="Report garbage"
        >
          <Camera size={24} />
          REPORT GARBAGE
        </button>

        {/* ---- Recent Reports ------------------------------------------- */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-neutral-700">
              My Reports
            </h2>
            <Link
              to="/citizen/reports"
              className="text-sm text-civic-700 hover:text-civic-900 font-medium flex items-center gap-0.5"
            >
              View All <ChevronRight size={14} />
            </Link>
          </div>

          {reports.length === 0 ? (
            <EmptyState
              icon="clipboard"
              message="No reports yet"
              className="py-10"
            />
          ) : (
            <div className="space-y-3">
              {reports.map((report) => {
                const statusInfo = STATUS_STYLES[report.status] ?? {
                  label: report.status,
                  variant: 'default',
                };

                return (
                  <Card
                    key={report.id}
                    className="flex items-center gap-3 p-3 cursor-pointer hover:shadow-md transition-shadow"
                    onClick={() => navigate(`/citizen/reports/${report.id}`)}
                    role="link"
                    tabIndex={0}
                    onKeyDown={(e: React.KeyboardEvent) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/citizen/reports/${report.id}`);
                      }
                    }}
                  >
                    {/* Thumbnail */}
                    <div className="w-12 h-12 rounded-lg bg-neutral-200 overflow-hidden flex-shrink-0">
                      <img
                        src={report.thumbnail}
                        alt=""
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-neutral-800 truncate">
                        {report.address}
                      </p>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        {formatDistanceToNow(report.createdAt, {
                          addSuffix: true,
                        })}
                      </p>
                    </div>

                    {/* Status */}
                    <Badge variant={statusInfo.variant as any}>
                      {statusInfo.label}
                    </Badge>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default HomePage;
