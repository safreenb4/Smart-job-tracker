import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpDown,
  ExternalLink,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { jobTrackApi } from '../api/client';
import { ApplicationDetailDrawer } from '../components/ApplicationDetailDrawer';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  deleteApplicationFromFirestore,
  syncApplicationToFirestore,
} from '../services/firestoreSync';
import type { ApplicationStatus, JobApplication } from '../types/jobtrack';
import {
  APPLICATION_STATUSES,
  STATUS_BADGE_CLASS,
  formatDisplayDate,
  getSafeExternalUrl,
} from '../types/jobtrack';

interface ApplicationsPageProps {
  refreshKey: number;
  compactTable: boolean;
  onStartNewApplication: () => void;
  onEditApplication: (app: JobApplication) => void;
  onDataMutated: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

type SortOption =
  | 'application_date:desc'
  | 'application_date:asc'
  | 'interview_date:desc'
  | 'company_name:asc';

export function ApplicationsPage({
  refreshKey,
  compactTable,
  onStartNewApplication,
  onEditApplication,
  onDataMutated,
  onNotify,
}: ApplicationsPageProps) {
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | 'All'>('All');
  const [sortOption, setSortOption] = useState<SortOption>('application_date:desc');

  const [selectedApp, setSelectedApp] = useState<JobApplication | null>(null);
  const [pendingDelete, setPendingDelete] = useState<JobApplication | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const fetchApplications = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [sortBy, sortOrder] = sortOption.split(':') as [
      'application_date' | 'interview_date' | 'company_name',
      'asc' | 'desc',
    ];
    try {
      const rows = await jobTrackApi.listApplications({
        search: debouncedSearch,
        status: statusFilter,
        sortBy,
        sortOrder,
      });
      setApplications(rows);
      setSelectedApp((prev) =>
        prev ? rows.find((item) => item.id === prev.id) || null : null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load job applications.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, sortOption]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications, refreshKey]);

  const handleQuickStatusChange = async (
    app: JobApplication,
    nextStatus: ApplicationStatus
  ) => {
    if (app.status === nextStatus) return;
    setUpdatingStatusId(app.id);
    try {
      const updated = await jobTrackApi.updateApplication(app.id, { status: nextStatus });
      setApplications((prev) =>
        prev.map((item) => (item.id === app.id ? updated : item))
      );
      if (selectedApp?.id === app.id) {
        setSelectedApp(updated);
      }
      void syncApplicationToFirestore(updated).catch((err) => {
        console.error('Firestore status sync warning:', err);
      });
      onDataMutated();
      onNotify(
        'success',
        'Status updated',
        `${app.company_name} moved to ${nextStatus}.`
      );
    } catch (err) {
      onNotify(
        'error',
        'Could not update status',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await jobTrackApi.deleteApplication(pendingDelete.id);
      const removed = pendingDelete;
      setPendingDelete(null);
      if (selectedApp?.id === removed.id) {
        setSelectedApp(null);
      }
      void deleteApplicationFromFirestore(removed.id).catch((err) => {
        console.error('Firestore delete sync warning:', err);
      });
      await fetchApplications();
      onDataMutated();
      onNotify(
        'success',
        'Application deleted',
        `${removed.company_name} – ${removed.job_title} was removed.`
      );
    } catch (err) {
      onNotify(
        'error',
        'Delete failed',
        err instanceof Error ? err.message : 'Could not delete application.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = Boolean(searchInput.trim()) || statusFilter !== 'All';
  const rowPadding = compactTable ? 'py-2.5' : 'py-3.5';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F3F5F8]">
            My Applications
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Search, filter, update recruitment stages, and manage every role in one table.
          </p>
        </div>
        <p className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
          {loading
            ? 'Loading records...'
            : `${applications.length} application${applications.length === 1 ? '' : 's'} shown`}
        </p>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="surface-card rounded-xl p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 lg:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search company, role, location, or notes..."
              aria-label="Search applications"
              className="w-full rounded-lg border border-slate-200/90 bg-slate-50/60 py-2 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15 dark:border-[#262E3F] dark:bg-[#10141C] dark:text-[#F3F5F8] dark:placeholder:text-slate-500 dark:focus:bg-[#10141C]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <label
                htmlFor="status-filter"
                className="text-xs font-medium text-slate-500 dark:text-slate-400"
              >
                Status
              </label>
              <select
                id="status-filter"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as ApplicationStatus | 'All')
                }
                className="rounded-lg border border-slate-200/90 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none dark:border-[#262E3F] dark:bg-[#10141C] dark:text-slate-200"
              >
                <option value="All">All Statuses</option>
                {APPLICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <select
                aria-label="Sort applications"
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value as SortOption)}
                className="rounded-lg border border-slate-200/90 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none dark:border-[#262E3F] dark:bg-[#10141C] dark:text-slate-200"
              >
                <option value="application_date:desc">Applied Date (Newest)</option>
                <option value="application_date:asc">Applied Date (Oldest)</option>
                <option value="interview_date:desc">Interview Date (Latest)</option>
                <option value="company_name:asc">Company Name (A–Z)</option>
              </select>
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setStatusFilter('All');
                }}
                className="whitespace-nowrap shrink-0 rounded-lg px-2.5 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/14"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>

        {/* Segmented Quick Status Filter Bar */}
        <div className="mt-3 flex items-center gap-1 overflow-x-auto border-t border-slate-100 pt-3 dark:border-[#242B3A]">
          {(['All', ...APPLICATION_STATUSES] as const).map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-all ${
                  active
                    ? 'btn-primary-depth bg-blue-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#222938] dark:hover:text-[#F3F5F8]'
                }`}
              >
                {status}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/80 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/12 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Table Card */}
      <div className="surface-card overflow-hidden rounded-xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-500 dark:border-[#242B3A] dark:bg-[#121620] dark:text-slate-400">
                <th className="px-5 py-3">Company</th>
                <th className="px-4 py-3">Job Title</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Salary</th>
                <th className="px-4 py-3">Application Date</th>
                <th className="px-4 py-3">Current Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm dark:divide-[#202736]">
              {loading ? (
                Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={7} className="px-5 py-3.5">
                      <div className="h-5 w-full animate-pulse rounded bg-slate-100 dark:bg-[#1E2534]" />
                    </td>
                  </tr>
                ))
              ) : applications.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-14 text-center">
                    <p className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
                      {hasFilters
                        ? 'No matching applications found'
                        : 'No job applications tracked yet'}
                    </p>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      {hasFilters
                        ? 'Try adjusting your search keywords or clearing the status filter.'
                        : 'Add your first application to start tracking interviews and offers.'}
                    </p>
                    <div className="mt-4 flex justify-center gap-2.5">
                      {hasFilters ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchInput('');
                            setStatusFilter('All');
                          }}
                          className="btn-secondary-depth whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#283042] dark:bg-[#1C2230] dark:text-slate-200 dark:hover:bg-[#242C3D]"
                        >
                          Clear Filters
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={onStartNewApplication}
                          className="btn-primary-depth inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                        >
                          <Plus className="h-4 w-4" />
                          <span>Add Application</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                applications.map((app) => {
                  const safeUrl = getSafeExternalUrl(app.job_url);
                  return (
                    <tr
                      key={app.id}
                      className="transition-colors hover:bg-slate-50/90 dark:hover:bg-[#1C2230]/65"
                    >
                      <td
                        className={`px-5 ${rowPadding} font-semibold text-slate-900 dark:text-[#F3F5F8]`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedApp(app)}
                          className="text-left hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-blue-600 dark:hover:text-blue-400"
                        >
                          {app.company_name}
                        </button>
                        <div className="mt-0.5 text-xs font-normal text-slate-400 dark:text-slate-500">
                          {app.employment_type} · {app.application_source}
                        </div>
                      </td>
                      <td className={`px-4 ${rowPadding} text-slate-800 dark:text-slate-200`}>
                        <button
                          type="button"
                          onClick={() => setSelectedApp(app)}
                          className="max-w-[220px] truncate text-left font-medium hover:text-blue-600 dark:hover:text-blue-400"
                          title={app.job_title}
                        >
                          {app.job_title}
                        </button>
                      </td>
                      <td className={`px-4 ${rowPadding} text-slate-600 dark:text-slate-400`}>
                        <span className="block max-w-[160px] truncate" title={app.location}>
                          {app.location}
                        </span>
                      </td>
                      <td
                        className={`px-4 ${rowPadding} font-[var(--font-mono)] text-xs text-slate-700 tabular-nums whitespace-nowrap dark:text-slate-300`}
                      >
                        {app.salary_range || '—'}
                      </td>
                      <td
                        className={`px-4 ${rowPadding} font-[var(--font-mono)] text-xs text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-400`}
                      >
                        {formatDisplayDate(app.application_date)}
                      </td>
                      <td className={`px-4 ${rowPadding}`}>
                        <select
                          aria-label={`Change status for ${app.company_name}`}
                          value={app.status}
                          disabled={updatingStatusId === app.id}
                          onChange={(e) =>
                            handleQuickStatusChange(
                              app,
                              e.target.value as ApplicationStatus
                            )
                          }
                          className={`cursor-pointer rounded-md border py-1 pr-6 pl-2 text-xs font-medium transition-colors focus:border-blue-500 focus:outline-none disabled:opacity-50 ${
                            STATUS_BADGE_CLASS[app.status]
                          }`}
                        >
                          {APPLICATION_STATUSES.map((st) => (
                            <option
                              key={st}
                              value={st}
                              className="bg-white font-normal text-slate-900 dark:bg-[#1C2230] dark:text-[#F3F5F8]"
                            >
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className={`px-5 ${rowPadding} text-right`}>
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedApp(app)}
                            title="View details"
                            aria-label={`View ${app.company_name} details`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#252D3E] dark:hover:text-white"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditApplication(app)}
                            title="Edit application"
                            aria-label={`Edit ${app.company_name}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/14 dark:hover:text-blue-400"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open job posting"
                              aria-label={`Open ${app.company_name} job posting`}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#252D3E] dark:hover:text-white"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => setPendingDelete(app)}
                            title="Delete application"
                            aria-label={`Delete ${app.company_name}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-500/14 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ApplicationDetailDrawer
        application={selectedApp}
        onClose={() => setSelectedApp(null)}
        onEdit={(app) => {
          setSelectedApp(null);
          onEditApplication(app);
        }}
        onDelete={(app) => setPendingDelete(app)}
        onStatusChange={handleQuickStatusChange}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete job application?"
        description={
          pendingDelete
            ? `This will permanently remove your application for ${pendingDelete.job_title} at ${pendingDelete.company_name} from the database.`
            : ''
        }
        confirmLabel="Delete Application"
        destructive
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
