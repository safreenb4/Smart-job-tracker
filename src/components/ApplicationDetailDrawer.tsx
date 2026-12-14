import { ExternalLink, Pencil, Trash2, X } from 'lucide-react';
import type { ApplicationStatus, JobApplication } from '../types/jobtrack';
import {
  APPLICATION_STATUSES,
  STATUS_BADGE_CLASS,
  formatDisplayDate,
  getSafeExternalUrl,
} from '../types/jobtrack';

interface ApplicationDetailDrawerProps {
  application: JobApplication | null;
  onClose: () => void;
  onEdit: (app: JobApplication) => void;
  onDelete: (app: JobApplication) => void;
  onStatusChange: (app: JobApplication, nextStatus: ApplicationStatus) => void;
}

export function ApplicationDetailDrawer({
  application,
  onClose,
  onEdit,
  onDelete,
  onStatusChange,
}: ApplicationDetailDrawerProps) {
  if (!application) return null;

  const safeJobUrl = getSafeExternalUrl(application.job_url);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
      className="fixed inset-0 z-40 flex justify-end bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="drawer-enter flex h-full w-full max-w-lg flex-col border-l border-slate-200/90 bg-white shadow-2xl dark:border-[#242B3A] dark:bg-[#161B25]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 px-6 py-5 dark:border-[#242B3A]">
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
              {application.company_name}
            </p>
            <h2
              id="drawer-title"
              className="mt-0.5 text-lg font-bold tracking-tight text-slate-900 dark:text-[#F3F5F8]"
            >
              {application.job_title}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {application.location} · {application.employment_type} ·{' '}
              {application.application_source}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details panel"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#252D3E] dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Status Selector */}
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-5 dark:border-[#242B3A]">
            <div>
              <label
                htmlFor="drawer-status-select"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400"
              >
                Current Application Status
              </label>
              <span
                className={`mt-1.5 inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
                  STATUS_BADGE_CLASS[application.status]
                }`}
              >
                {application.status}
              </span>
            </div>
            <select
              id="drawer-status-select"
              value={application.status}
              onChange={(e) =>
                onStatusChange(application, e.target.value as ApplicationStatus)
              }
              className="rounded-lg border border-slate-200/90 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none dark:border-[#2B3447] dark:bg-[#10141C] dark:text-[#F3F5F8]"
            >
              {APPLICATION_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {/* Key Metadata Grid */}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-slate-100 pb-5 text-sm dark:border-[#242B3A]">
            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Salary Range
              </dt>
              <dd className="mt-1 font-[var(--font-mono)] text-sm font-medium text-slate-900 tabular-nums dark:text-[#F3F5F8]">
                {application.salary_range || 'Not specified'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Employment Type
              </dt>
              <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-[#F3F5F8]">
                {application.employment_type}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Application Date
              </dt>
              <dd className="mt-1 font-[var(--font-mono)] text-sm text-slate-800 tabular-nums dark:text-slate-200">
                {formatDisplayDate(application.application_date)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Interview Date
              </dt>
              <dd className="mt-1 font-[var(--font-mono)] text-sm text-slate-800 tabular-nums dark:text-slate-200">
                {application.interview_date
                  ? formatDisplayDate(application.interview_date)
                  : 'Not scheduled'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Application Source
              </dt>
              <dd className="mt-1 text-sm text-slate-800 dark:text-slate-200">
                {application.application_source}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Job Posting Link
              </dt>
              <dd className="mt-1">
                {safeJobUrl ? (
                  <a
                    href={safeJobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline dark:text-blue-400"
                  >
                    <span>Open posting</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <span className="text-sm text-slate-400 dark:text-slate-500">
                    No URL saved
                  </span>
                )}
              </dd>
            </div>
          </dl>

          {/* Description */}
          <div>
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Job Description
            </h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {application.description || 'No description provided for this role.'}
            </p>
          </div>

          {/* Notes */}
          <div>
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Personal Notes
            </h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              {application.notes || 'No notes added yet.'}
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/75 px-6 py-4 dark:border-[#242B3A] dark:bg-[#121620]">
          <button
            type="button"
            onClick={() => onDelete(application)}
            className="btn-secondary-depth inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:bg-[#1C2230] dark:text-rose-400 dark:hover:bg-rose-500/14"
          >
            <Trash2 className="h-4 w-4" />
            <span>Delete</span>
          </button>
          <button
            type="button"
            onClick={() => onEdit(application)}
            className="btn-primary-depth inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Pencil className="h-4 w-4" />
            <span>Edit Application</span>
          </button>
        </div>
      </div>
    </div>
  );
}
