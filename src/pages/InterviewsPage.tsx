import { useCallback, useEffect, useState } from 'react';
import { Calendar, CalendarClock, Check, CheckCircle2, Pencil, Plus, Search, X } from 'lucide-react';
import { jobTrackApi } from '../api/client';
import type {
  ApplicationStatus,
  InterviewItem,
  InterviewsData,
  JobApplication,
} from '../types/jobtrack';
import {
  APPLICATION_STATUSES,
  STATUS_BADGE_CLASS,
  formatDisplayDate,
} from '../types/jobtrack';

interface InterviewsPageProps {
  refreshKey: number;
  onStartNewApplication: () => void;
  onEditApplicationById: (id: number) => void;
  onDataMutated: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

type InterviewTab = 'all' | 'upcoming' | 'completed';

function formatRelativeDays(daysUntil: number, status: 'Upcoming' | 'Completed'): string {
  if (status === 'Completed') {
    return daysUntil < 0 ? `${Math.abs(daysUntil)}d ago` : 'Concluded';
  }
  if (daysUntil === 0) return 'Today';
  if (daysUntil === 1) return 'Tomorrow';
  return `In ${daysUntil} days`;
}

export function InterviewsPage({
  refreshKey,
  onStartNewApplication,
  onEditApplicationById,
  onDataMutated,
  onNotify,
}: InterviewsPageProps) {
  const [data, setData] = useState<InterviewsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<InterviewTab>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [editingNotesItem, setEditingNotesItem] = useState<InterviewItem | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [dateDraft, setDateDraft] = useState('');
  const [statusDraft, setStatusDraft] = useState<ApplicationStatus>('Interview Scheduled');
  const [savingNotes, setSavingNotes] = useState(false);

  const loadInterviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await jobTrackApi.getInterviews(activeTab);
      setData(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load interviews.');
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    loadInterviews();
  }, [loadInterviews, refreshKey]);

  const openQuickUpdate = (item: InterviewItem) => {
    setEditingNotesItem(item);
    setNotesDraft(item.interview_notes || '');
    setDateDraft(item.interview_date);
    setStatusDraft(item.application_status);
  };

  const handleSaveQuickUpdate = async () => {
    if (!editingNotesItem) return;
    setSavingNotes(true);
    try {
      const updated: JobApplication = await jobTrackApi.updateApplication(
        editingNotesItem.id,
        {
          interview_date: dateDraft || null,
          status: statusDraft,
          notes: notesDraft.trim(),
        }
      );
      setEditingNotesItem(null);
      await loadInterviews();
      onDataMutated();
      onNotify(
        'success',
        'Interview updated',
        `Saved interview details for ${updated.company_name}.`
      );
    } catch (err) {
      onNotify(
        'error',
        'Could not update interview',
        err instanceof Error ? err.message : 'Please try again.'
      );
    } finally {
      setSavingNotes(false);
    }
  };

  const handleStageChange = async (
    item: InterviewItem,
    nextStatus: ApplicationStatus
  ) => {
    if (item.application_status === nextStatus) return;
    try {
      await jobTrackApi.updateApplication(item.id, { status: nextStatus });
      await loadInterviews();
      onDataMutated();
      onNotify(
        'success',
        'Interview stage updated',
        `${item.company_name} moved to ${nextStatus}.`
      );
    } catch (err) {
      onNotify(
        'error',
        'Stage update failed',
        err instanceof Error ? err.message : 'Please try again.'
      );
    }
  };

  const visibleInterviews = (data?.interviews || []).filter((item) => {
    if (!searchQuery.trim()) return true;
    const term = searchQuery.toLowerCase();
    return (
      item.company_name.toLowerCase().includes(term) ||
      item.job_title.toLowerCase().includes(term) ||
      item.interview_type.toLowerCase().includes(term) ||
      item.interview_notes.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F3F5F8]">
            Interview Tracker
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Stay ahead of upcoming screens, technical panels, and completed interview notes.
          </p>
        </div>
      </div>

      {/* 3-Column Summary Strip with subtle 3D elevation */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="surface-card card-3d rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Scheduled Interviews
            </p>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-[#222938] dark:text-slate-300">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-[var(--font-mono)] text-3xl font-semibold text-slate-900 tabular-nums dark:text-[#F3F5F8]">
            {data?.total ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Applications with interview dates
          </p>
        </div>
        <div className="surface-card card-3d rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Upcoming</p>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/14 dark:text-blue-400">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-[var(--font-mono)] text-3xl font-semibold text-blue-700 tabular-nums dark:text-blue-400">
            {data?.upcoming_count ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Active upcoming rounds
          </p>
        </div>
        <div className="surface-card card-3d rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Completed</p>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/14 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-[var(--font-mono)] text-3xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
            {data?.completed_count ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Past dates or finalized stages
          </p>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="surface-card flex flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100/90 p-1 dark:bg-[#10141C]">
          {(
            [
              { id: 'all', label: 'All Interviews' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1D2433] dark:text-[#F3F5F8]'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter interviews..."
            aria-label="Filter interviews"
            className="w-full rounded-lg border border-slate-200/90 bg-slate-50/60 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15 dark:border-[#262E3F] dark:bg-[#10141C] dark:text-[#F3F5F8] dark:placeholder:text-slate-500"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/80 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/12 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Interviews Table */}
      <div className="surface-card overflow-hidden rounded-xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/80 text-xs font-semibold text-slate-500 dark:border-[#242B3A] dark:bg-[#121620] dark:text-slate-400">
                <th className="px-5 py-3">Company Name</th>
                <th className="px-4 py-3">Job Role</th>
                <th className="px-4 py-3">Interview Date</th>
                <th className="px-4 py-3">Interview Type</th>
                <th className="px-4 py-3">Interview Notes</th>
                <th className="px-4 py-3">Interview Status</th>
                <th className="px-5 py-3 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm dark:divide-[#202736]">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="px-5 py-4">
                      <div className="h-5 w-full animate-pulse rounded bg-slate-100 dark:bg-[#1E2534]" />
                    </td>
                  </tr>
                ))
              ) : visibleInterviews.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-14 text-center">
                    <Calendar className="mx-auto h-6 w-6 text-slate-400 dark:text-slate-500" />
                    <p className="mt-3 text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
                      No interviews match this view
                    </p>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      Add an interview date to any job application to track preparation notes here.
                    </p>
                    <button
                      type="button"
                      onClick={onStartNewApplication}
                      className="btn-primary-depth mt-4 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Add Application</span>
                    </button>
                  </td>
                </tr>
              ) : (
                visibleInterviews.map((iv) => (
                  <tr
                    key={iv.id}
                    className="align-top transition-colors hover:bg-slate-50/80 dark:hover:bg-[#1C2230]/65"
                  >
                    <td className="px-5 py-4 font-semibold text-slate-900 dark:text-[#F3F5F8]">
                      {iv.company_name}
                      <div className="mt-0.5 text-xs font-normal text-slate-400 dark:text-slate-500">
                        {iv.location}
                      </div>
                    </td>
                    <td className="px-4 py-4 font-medium text-slate-800 dark:text-slate-200">
                      {iv.job_title}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <div className="font-[var(--font-mono)] text-xs font-medium text-slate-900 tabular-nums dark:text-[#F3F5F8]">
                        {formatDisplayDate(iv.interview_date)}
                      </div>
                      <div
                        className={`mt-0.5 text-xs tabular-nums ${
                          iv.interview_status === 'Upcoming' && iv.days_until <= 2
                            ? 'font-medium text-amber-700 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {formatRelativeDays(iv.days_until, iv.interview_status)}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        {iv.interview_type}
                      </div>
                      <select
                        aria-label={`Update stage for ${iv.company_name}`}
                        value={iv.application_status}
                        onChange={(e) =>
                          handleStageChange(iv, e.target.value as ApplicationStatus)
                        }
                        className={`mt-1.5 cursor-pointer rounded-md border py-0.5 pr-5 pl-2 text-[11px] font-medium transition-colors focus:border-blue-500 focus:outline-none ${
                          STATUS_BADGE_CLASS[iv.application_status]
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
                    <td className="max-w-xs px-4 py-4 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {iv.interview_notes ? (
                        <p className="line-clamp-2">{iv.interview_notes}</p>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">
                          No interview notes added
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                          iv.interview_status === 'Upcoming'
                            ? 'border-blue-200/80 bg-blue-50/90 text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/14 dark:text-blue-300'
                            : 'border-emerald-200/80 bg-emerald-50/90 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/14 dark:text-emerald-300'
                        }`}
                      >
                        {iv.interview_status}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openQuickUpdate(iv)}
                          className="btn-secondary-depth whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#283042] dark:bg-[#1C2230] dark:text-slate-200 dark:hover:bg-[#242C3D]"
                        >
                          Notes & Date
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditApplicationById(iv.id)}
                          aria-label={`Edit full application for ${iv.company_name}`}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-blue-500/14 dark:hover:text-blue-400"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Interview Notes & Date Modal */}
      {editingNotesItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="interview-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onClick={() => setEditingNotesItem(null)}
        >
          <div
            className="surface-elevated panel-enter w-full max-w-lg rounded-2xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                  {editingNotesItem.company_name}
                </p>
                <h3
                  id="interview-modal-title"
                  className="mt-0.5 text-base font-semibold text-slate-900 dark:text-[#F3F5F8]"
                >
                  Update Interview Details · {editingNotesItem.job_title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingNotesItem(null)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#252D3E] dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="iv-modal-date"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Interview Date
                </label>
                <input
                  id="iv-modal-date"
                  type="date"
                  value={dateDraft}
                  onChange={(e) => setDateDraft(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-200/90 bg-white px-3 py-2 font-[var(--font-mono)] text-sm text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none dark:border-[#2B3447] dark:bg-[#10141C] dark:text-[#F3F5F8]"
                />
              </div>
              <div>
                <label
                  htmlFor="iv-modal-status"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Application Stage
                </label>
                <select
                  id="iv-modal-status"
                  value={statusDraft}
                  onChange={(e) => setStatusDraft(e.target.value as ApplicationStatus)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-200/90 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[#2B3447] dark:bg-[#10141C] dark:text-[#F3F5F8]"
                >
                  {APPLICATION_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="iv-modal-notes"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Interview Notes & Prep Checklist
              </label>
              <textarea
                id="iv-modal-notes"
                rows={4}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Key questions, interviewers, feedback, and next steps..."
                className="mt-1.5 block w-full rounded-lg border border-slate-200/90 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-[#2B3447] dark:bg-[#10141C] dark:text-[#F3F5F8]"
              />
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={savingNotes}
                onClick={() => setEditingNotesItem(null)}
                className="btn-secondary-depth whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#2B3447] dark:bg-[#222938] dark:text-slate-200 dark:hover:bg-[#2A3346]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingNotes}
                onClick={handleSaveQuickUpdate}
                className="btn-primary-depth inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                <span>{savingNotes ? 'Saving...' : 'Save Notes'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
