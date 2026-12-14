import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Check, Download, Moon, RotateCcw, Save, Sun } from 'lucide-react';
import { ApiError, jobTrackApi } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { UserAvatar } from '../components/UserAvatar';
import { useTheme } from '../context/ThemeContext';
import type {
  EmploymentType,
  NavPage,
  UserProfile,
  UserSettings,
} from '../types/jobtrack';
import {
  APPLICATION_SOURCES,
  EMPLOYMENT_TYPES,
  getSafeExternalUrl,
  getTodayIsoDate,
} from '../types/jobtrack';

interface SettingsPageProps {
  user: UserProfile;
  settings: UserSettings | null;
  onSettingsSaved: (updated: UserSettings) => void;
  onNavigate: (page: NavPage) => void;
  onDataMutated: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

function buildFallbackSettings(user: UserProfile): UserSettings {
  return {
    full_name: user.full_name,
    email: user.email,
    target_role: user.headline || 'Full-Stack Software Engineer',
    location: user.location || '',
    weekly_goal: 8,
    portfolio_url: user.portfolio_url || '',
    default_employment_type: 'Full-time',
    default_source: 'LinkedIn',
    currency_symbol: '$',
    reminder_days_before: 2,
    compact_table: false,
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function SettingsPage({
  user,
  settings,
  onSettingsSaved,
  onNavigate,
  onDataMutated,
  onNotify,
}: SettingsPageProps) {
  const { theme, setTheme } = useTheme();
  const [form, setForm] = useState<UserSettings>(
    () => settings || buildFallbackSettings(user)
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    if (settings) {
      setForm(settings);
    } else {
      setForm(buildFallbackSettings(user));
    }
  }, [settings, user]);

  const updateField = <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (!form.full_name.trim()) errors.full_name = 'Full name is required.';
    if (form.portfolio_url.trim() && !getSafeExternalUrl(form.portfolio_url)) {
      errors.portfolio_url = 'Portfolio URL must start with http:// or https://.';
    }
    if (form.weekly_goal < 1 || form.weekly_goal > 100) {
      errors.weekly_goal = 'Weekly goal must be between 1 and 100.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSaving(true);
    try {
      const updated = await jobTrackApi.updateSettings({
        ...form,
        full_name: form.full_name.trim(),
        email: user.email,
        target_role: form.target_role.trim(),
        location: form.location.trim(),
        portfolio_url: form.portfolio_url.trim(),
      });
      onSettingsSaved(updated);
      onNotify(
        'success',
        'Settings saved',
        'Your profile and application preferences have been updated.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fieldErrors);
      }
      onNotify(
        'error',
        'Save failed',
        err instanceof Error ? err.message : 'Unable to save settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const rows = await jobTrackApi.listApplications({
        sortBy: 'application_date',
        sortOrder: 'desc',
      });
      const headers = [
        'ID',
        'Company Name',
        'Job Title',
        'Location',
        'Employment Type',
        'Salary Range',
        'Application Source',
        'Application Date',
        'Interview Date',
        'Status',
        'Job URL',
        'Notes',
      ];
      const lines = [
        headers.map(escapeCsvCell).join(','),
        ...rows.map((r) =>
          [
            r.id,
            r.company_name,
            r.job_title,
            r.location,
            r.employment_type,
            r.salary_range,
            r.application_source,
            r.application_date,
            r.interview_date || '',
            r.status,
            r.job_url,
            r.notes,
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ];

      const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `jobtrack-applications-${getTodayIsoDate()}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      onNotify(
        'success',
        'CSV exported',
        `Downloaded ${rows.length} job application records.`
      );
    } catch (err) {
      onNotify(
        'error',
        'Export failed',
        err instanceof Error ? err.message : 'Could not export CSV.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleRestoreSampleData = async () => {
    setRestoring(true);
    try {
      const res = await jobTrackApi.seedDemoData();
      setRestoreConfirmOpen(false);
      onDataMutated();
      onNotify('success', 'Demo dataset restored', res.message);
    } catch (err) {
      onNotify(
        'error',
        'Restore failed',
        err instanceof Error ? err.message : 'Unable to restore sample data.'
      );
    } finally {
      setRestoring(false);
    }
  };

  const inputClass = (field: string) =>
    `mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/15 dark:bg-[#10141C] dark:text-[#F3F5F8] ${
      fieldErrors[field]
        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15 dark:border-rose-500/70'
        : 'border-slate-200/90 focus:border-blue-500 dark:border-[#262E3F]'
    }`;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F3F5F8]">
            Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage workspace defaults, theme appearance, and data exports.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('account-settings')}
          className="btn-secondary-depth self-start whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:self-auto dark:border-[#2B3447] dark:bg-[#161B25] dark:text-slate-200 dark:hover:bg-[#1C2230]"
        >
          Manage Account & Security
        </button>
      </div>

      {/* Theme Appearance Card */}
      <section className="surface-card rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
          Appearance
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Switch between Light Mode and Dark Mode across all pages and charts
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`card-lift flex items-center justify-between rounded-lg border px-4 py-3 text-left text-sm transition-all ${
              theme === 'light'
                ? 'border-blue-600 bg-blue-50/50 text-slate-900 dark:border-blue-500 dark:bg-blue-500/14 dark:text-[#F3F5F8]'
                : 'border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#283042] dark:bg-[#10141C] dark:text-slate-300 dark:hover:bg-[#1A202D]'
            }`}
          >
            <span className="flex items-center gap-2.5 font-medium">
              <Sun className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Light Mode
            </span>
            {theme === 'light' && <Check className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
          </button>

          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`card-lift flex items-center justify-between rounded-lg border px-4 py-3 text-left text-sm transition-all ${
              theme === 'dark'
                ? 'border-blue-600 bg-blue-50/50 text-slate-900 dark:border-blue-500 dark:bg-blue-500/14 dark:text-[#F3F5F8]'
                : 'border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#283042] dark:bg-[#10141C] dark:text-slate-300 dark:hover:bg-[#1A202D]'
            }`}
          >
            <span className="flex items-center gap-2.5 font-medium">
              <Moon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Dark Mode
            </span>
            {theme === 'dark' && <Check className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
          </button>
        </div>
      </section>

      <form onSubmit={handleSave} noValidate className="space-y-6">
        {/* Profile Summary */}
        <section className="surface-card rounded-xl p-6">
          <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-[#242B3A]">
            <div className="flex items-center gap-4">
              <UserAvatar name={user.full_name} avatarUrl={user.avatar_url} size="lg" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
                  Candidate Profile Defaults
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Signed in as {user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('edit-profile')}
              className="btn-secondary-depth self-start whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:self-auto dark:border-[#2B3447] dark:bg-[#1C2230] dark:text-slate-200 dark:hover:bg-[#242C3D]"
            >
              Edit Full Profile
            </button>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="full_name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Full Name
              </label>
              <input
                id="full_name"
                type="text"
                value={form.full_name}
                onChange={(e) => updateField('full_name', e.target.value)}
                className={inputClass('full_name')}
              />
              {fieldErrors.full_name && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.full_name}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="target_role"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Target Job Title / Headline
              </label>
              <input
                id="target_role"
                type="text"
                value={form.target_role}
                onChange={(e) => updateField('target_role', e.target.value)}
                className={inputClass('target_role')}
              />
            </div>

            <div>
              <label
                htmlFor="location"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Preferred Location
              </label>
              <input
                id="location"
                type="text"
                value={form.location}
                onChange={(e) => updateField('location', e.target.value)}
                className={inputClass('location')}
              />
            </div>

            <div>
              <label
                htmlFor="weekly_goal"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Weekly Application Target
              </label>
              <input
                id="weekly_goal"
                type="number"
                min={1}
                max={100}
                value={form.weekly_goal}
                onChange={(e) =>
                  updateField('weekly_goal', Number.parseInt(e.target.value, 10) || 1)
                }
                className={`${inputClass('weekly_goal')} font-[var(--font-mono)] tabular-nums`}
              />
              {fieldErrors.weekly_goal && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.weekly_goal}
                </p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="portfolio_url"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Portfolio URL
              </label>
              <input
                id="portfolio_url"
                type="url"
                value={form.portfolio_url}
                onChange={(e) => updateField('portfolio_url', e.target.value)}
                placeholder="https://yourportfolio.dev"
                className={inputClass('portfolio_url')}
              />
              {fieldErrors.portfolio_url && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.portfolio_url}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Application Preferences */}
        <section className="surface-card rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
            Application Preferences
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Configure defaults automatically applied when creating new job applications
          </p>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="default_employment_type"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Default Employment Type
              </label>
              <select
                id="default_employment_type"
                value={form.default_employment_type}
                onChange={(e) =>
                  updateField('default_employment_type', e.target.value as EmploymentType)
                }
                className={inputClass('default_employment_type')}
              >
                {EMPLOYMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="default_source"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Default Application Source
              </label>
              <select
                id="default_source"
                value={form.default_source}
                onChange={(e) => updateField('default_source', e.target.value)}
                className={inputClass('default_source')}
              >
                {APPLICATION_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="currency_symbol"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Salary Currency Symbol
              </label>
              <select
                id="currency_symbol"
                value={form.currency_symbol}
                onChange={(e) => updateField('currency_symbol', e.target.value)}
                className={inputClass('currency_symbol')}
              >
                <option value="$">$ (USD)</option>
                <option value="€">€ (EUR)</option>
                <option value="£">£ (GBP)</option>
                <option value="₹">₹ (INR)</option>
                <option value="C$">C$ (CAD)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="reminder_days_before"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Interview Lead Notice (Days)
              </label>
              <input
                id="reminder_days_before"
                type="number"
                min={0}
                max={30}
                value={form.reminder_days_before}
                onChange={(e) =>
                  updateField(
                    'reminder_days_before',
                    Math.max(0, Number.parseInt(e.target.value, 10) || 0)
                  )
                }
                className={`${inputClass('reminder_days_before')} font-[var(--font-mono)] tabular-nums`}
              />
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between gap-4 border-t border-slate-100 pt-5 dark:border-[#242B3A]">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-[#F3F5F8]">
                Compact Table Density
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Reduce vertical row padding in My Applications to display more roles at once
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.compact_table}
              onClick={() => updateField('compact_table', !form.compact_table)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ${
                form.compact_table ? 'bg-blue-600' : 'bg-slate-200 dark:bg-[#2B3447]'
              }`}
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                  form.compact_table ? 'translate-x-5.5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="mt-6 flex justify-end border-t border-slate-100 pt-5 dark:border-[#242B3A]">
            <button
              type="submit"
              disabled={saving}
              className="btn-primary-depth inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </section>
      </form>

      {/* Workspace Data Tools */}
      <section className="surface-card rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
          Workspace Data
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Export your job applications or load the 12-record demonstration dataset into your account
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportCsv}
            className="btn-secondary-depth inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#2B3447] dark:bg-[#1C2230] dark:text-slate-200 dark:hover:bg-[#242C3D]"
          >
            <Download className="h-4 w-4" />
            <span>{exporting ? 'Exporting...' : 'Download CSV'}</span>
          </button>

          <button
            type="button"
            onClick={() => setRestoreConfirmOpen(true)}
            className="btn-secondary-depth inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#2B3447] dark:bg-[#1C2230] dark:text-slate-200 dark:hover:bg-[#242C3D]"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Restore Sample Demo Data</span>
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={restoreConfirmOpen}
        title="Restore sample demo applications?"
        description="This replaces your current application table with the curated 12-record demonstration dataset."
        confirmLabel="Restore Demo Data"
        busy={restoring}
        onConfirm={handleRestoreSampleData}
        onCancel={() => setRestoreConfirmOpen(false)}
      />
    </div>
  );
}
