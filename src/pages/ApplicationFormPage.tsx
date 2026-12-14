import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, Save } from 'lucide-react';
import { ApiError, jobTrackApi } from '../api/client';
import type {
  ApplicationStatus,
  EmploymentType,
  JobApplication,
  JobApplicationInput,
  UserSettings,
} from '../types/jobtrack';
import {
  APPLICATION_SOURCES,
  APPLICATION_STATUSES,
  EMPLOYMENT_TYPES,
  getSafeExternalUrl,
  getTodayIsoDate,
} from '../types/jobtrack';

interface ApplicationFormPageProps {
  editingApplication: JobApplication | null;
  userSettings: UserSettings | null;
  onCancel: () => void;
  onSaved: (saved: JobApplication, isEdit: boolean) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

interface FormState {
  company_name: string;
  job_title: string;
  description: string;
  location: string;
  employment_type: EmploymentType;
  salary_range: string;
  job_url: string;
  application_source: string;
  application_date: string;
  interview_date: string;
  status: ApplicationStatus;
  notes: string;
}

function buildInitialState(
  editing: JobApplication | null,
  settings: UserSettings | null
): FormState {
  if (editing) {
    return {
      company_name: editing.company_name,
      job_title: editing.job_title,
      description: editing.description || '',
      location: editing.location,
      employment_type: editing.employment_type,
      salary_range: editing.salary_range || '',
      job_url: editing.job_url || '',
      application_source: editing.application_source || 'LinkedIn',
      application_date: editing.application_date,
      interview_date: editing.interview_date || '',
      status: editing.status,
      notes: editing.notes || '',
    };
  }

  return {
    company_name: '',
    job_title: '',
    description: '',
    location: '',
    employment_type: settings?.default_employment_type || 'Full-time',
    salary_range: '',
    job_url: '',
    application_source: settings?.default_source || 'LinkedIn',
    application_date: getTodayIsoDate(),
    interview_date: '',
    status: 'Applied',
    notes: '',
  };
}

export function ApplicationFormPage({
  editingApplication,
  userSettings,
  onCancel,
  onSaved,
  onNotify,
}: ApplicationFormPageProps) {
  const [form, setForm] = useState<FormState>(() =>
    buildInitialState(editingApplication, userSettings)
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setForm(buildInitialState(editingApplication, userSettings));
    setFieldErrors({});
    setFormError(null);
  }, [editingApplication, userSettings]);

  const updateField = <K extends keyof FormState>(field: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const validateClient = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    if (!form.company_name.trim()) {
      errors.company_name = 'Company name is required.';
    }
    if (!form.job_title.trim()) {
      errors.job_title = 'Job title is required.';
    }
    if (!form.location.trim()) {
      errors.location = 'Location is required (e.g. Remote, New York, NY).';
    }
    if (!form.application_date.trim()) {
      errors.application_date = 'Application date is required.';
    }
    if (form.job_url.trim() && !getSafeExternalUrl(form.job_url)) {
      errors.job_url = 'Enter a valid URL starting with http:// or https://.';
    }
    if (
      form.interview_date.trim() &&
      form.application_date.trim() &&
      form.interview_date < form.application_date
    ) {
      errors.interview_date = 'Interview date cannot be earlier than the application date.';
    }
    return errors;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setFormError('Please correct the highlighted fields before saving.');
      return;
    }

    const payload: JobApplicationInput = {
      company_name: form.company_name.trim(),
      job_title: form.job_title.trim(),
      description: form.description.trim(),
      location: form.location.trim(),
      employment_type: form.employment_type,
      salary_range: form.salary_range.trim(),
      job_url: form.job_url.trim(),
      application_source: form.application_source.trim() || 'LinkedIn',
      application_date: form.application_date,
      interview_date: form.interview_date.trim() ? form.interview_date.trim() : null,
      status: form.status,
      notes: form.notes.trim(),
    };

    setSubmitting(true);
    try {
      const saved = editingApplication
        ? await jobTrackApi.updateApplication(editingApplication.id, payload)
        : await jobTrackApi.createApplication(payload);
      onSaved(saved, Boolean(editingApplication));
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fieldErrors);
        setFormError(err.message);
      } else {
        setFormError('Unable to save application. Please try again.');
      }
      onNotify(
        'error',
        editingApplication ? 'Update failed' : 'Could not create application',
        err instanceof Error ? err.message : 'Please check your input.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = (field: string) =>
    `mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 dark:bg-[#10141C] dark:text-[#F3F5F8] dark:placeholder:text-slate-500 ${
      fieldErrors[field]
        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15 dark:border-rose-500/70'
        : 'border-slate-200/90 focus:border-blue-500 dark:border-[#262E3F]'
    }`;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Applications</span>
          </button>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F3F5F8]">
            {editingApplication ? 'Edit Job Application' : 'Add Job Application'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {editingApplication
              ? `Updating details for ${editingApplication.company_name} – ${editingApplication.job_title}.`
              : 'Record a new opportunity to track its progress through your hiring funnel.'}
          </p>
        </div>
      </div>

      {formError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/12 dark:text-rose-200"
        >
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="surface-card rounded-xl">
        <div className="border-b border-slate-200/80 p-6 dark:border-[#242B3A]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
            Role & Company Details
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Core details displayed in your dashboard and application table
          </p>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="company_name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Company Name <span className="text-rose-600">*</span>
              </label>
              <input
                id="company_name"
                type="text"
                required
                value={form.company_name}
                onChange={(e) => updateField('company_name', e.target.value)}
                placeholder="e.g. Stripe"
                className={inputClass('company_name')}
              />
              {fieldErrors.company_name && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.company_name}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="job_title"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Job Title <span className="text-rose-600">*</span>
              </label>
              <input
                id="job_title"
                type="text"
                required
                value={form.job_title}
                onChange={(e) => updateField('job_title', e.target.value)}
                placeholder="e.g. Senior Frontend Engineer"
                className={inputClass('job_title')}
              />
              {fieldErrors.job_title && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.job_title}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="location"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Location <span className="text-rose-600">*</span>
              </label>
              <input
                id="location"
                type="text"
                required
                value={form.location}
                onChange={(e) => updateField('location', e.target.value)}
                placeholder="e.g. San Francisco, CA or Remote"
                className={inputClass('location')}
              />
              {fieldErrors.location && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.location}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="employment_type"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Employment Type
              </label>
              <select
                id="employment_type"
                value={form.employment_type}
                onChange={(e) =>
                  updateField('employment_type', e.target.value as EmploymentType)
                }
                className={inputClass('employment_type')}
              >
                {EMPLOYMENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              {fieldErrors.employment_type && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.employment_type}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="salary_range"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Salary Range
              </label>
              <input
                id="salary_range"
                type="text"
                value={form.salary_range}
                onChange={(e) => updateField('salary_range', e.target.value)}
                placeholder={`e.g. ${userSettings?.currency_symbol || '$'}150,000 - ${userSettings?.currency_symbol || '$'}180,000`}
                className={inputClass('salary_range')}
              />
              {fieldErrors.salary_range && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.salary_range}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="application_source"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Application Source
              </label>
              <select
                id="application_source"
                value={form.application_source}
                onChange={(e) => updateField('application_source', e.target.value)}
                className={inputClass('application_source')}
              >
                {APPLICATION_SOURCES.map((source) => (
                  <option key={source} value={source}>
                    {source}
                  </option>
                ))}
              </select>
              {fieldErrors.application_source && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.application_source}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="job_url"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Job Application URL
              </label>
              <input
                id="job_url"
                type="url"
                value={form.job_url}
                onChange={(e) => updateField('job_url', e.target.value)}
                placeholder="https://company.com/careers/role-id"
                className={inputClass('job_url')}
              />
              {fieldErrors.job_url && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.job_url}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="border-b border-slate-200/80 p-6 dark:border-[#242B3A]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
            Timeline & Status
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Track submission dates, upcoming interviews, and current hiring stage
          </p>

          <div className="mt-5 grid gap-5 sm:grid-cols-3">
            <div>
              <label
                htmlFor="application_date"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Application Date <span className="text-rose-600">*</span>
              </label>
              <input
                id="application_date"
                type="date"
                required
                value={form.application_date}
                onChange={(e) => updateField('application_date', e.target.value)}
                className={`${inputClass('application_date')} font-[var(--font-mono)] tabular-nums`}
              />
              {fieldErrors.application_date && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.application_date}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="interview_date"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Interview Date
              </label>
              <input
                id="interview_date"
                type="date"
                value={form.interview_date}
                onChange={(e) => updateField('interview_date', e.target.value)}
                className={`${inputClass('interview_date')} font-[var(--font-mono)] tabular-nums`}
              />
              {fieldErrors.interview_date && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.interview_date}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="status"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Application Status
              </label>
              <select
                id="status"
                value={form.status}
                onChange={(e) =>
                  updateField('status', e.target.value as ApplicationStatus)
                }
                className={inputClass('status')}
              >
                {APPLICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              {fieldErrors.status && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.status}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
            Description & Notes
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Save key role requirements, interviewer names, and preparation notes
          </p>

          <div className="mt-5 space-y-5">
            <div>
              <label
                htmlFor="description"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Job Description
              </label>
              <textarea
                id="description"
                rows={4}
                value={form.description}
                onChange={(e) => updateField('description', e.target.value)}
                placeholder="Paste role responsibilities, tech stack, or team context..."
                className={inputClass('description')}
              />
              {fieldErrors.description && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.description}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="notes"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Notes
              </label>
              <textarea
                id="notes"
                rows={3}
                value={form.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                placeholder="Referral contact, interview prep topics, follow-up dates..."
                className={inputClass('notes')}
              />
              {fieldErrors.notes && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.notes}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 rounded-b-xl border-t border-slate-200/80 bg-slate-50/75 px-6 py-4 dark:border-[#242B3A] dark:bg-[#121620]">
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="btn-secondary-depth whitespace-nowrap shrink-0 rounded-lg border border-slate-200/90 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#2B3447] dark:bg-[#1C2230] dark:text-slate-200 dark:hover:bg-[#242C3D]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="btn-primary-depth inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>
              {submitting
                ? 'Saving...'
                : editingApplication
                  ? 'Save Changes'
                  : 'Create Application'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
