import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Briefcase,
  Calendar,
  CalendarClock,
  Plus,
  RefreshCw,
  Send,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { jobTrackApi } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import type { DashboardStats, JobApplication, NavPage } from '../types/jobtrack';
import {
  STATUS_BADGE_CLASS,
  STATUS_CHART_COLOR,
  formatDisplayDate,
} from '../types/jobtrack';

interface DashboardPageProps {
  refreshKey: number;
  onNavigate: (page: NavPage) => void;
  onStartNewApplication: () => void;
  onEditApplication: (app: JobApplication) => void;
}

function formatDaysUntil(days: number): string {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days > 1) return `In ${days} days`;
  return `${Math.abs(days)}d ago`;
}

export function DashboardPage({
  refreshKey,
  onNavigate,
  onStartNewApplication,
  onEditApplication,
}: DashboardPageProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredStatus, setHoveredStatus] = useState<string | null>(null);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await jobTrackApi.getDashboardStats();
      setStats(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard statistics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats, refreshKey]);

  const gridStroke = isDark ? '#242B3A' : '#E2E8F0';
  const axisTickColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#1C2230' : '#FFFFFF',
    borderColor: isDark ? '#2F384B' : '#E2E8F0',
    color: isDark ? '#F3F5F8' : '#0F172A',
    borderRadius: '12px',
    fontSize: '12px',
    boxShadow: isDark
      ? '0 12px 28px rgba(0, 0, 0, 0.5)'
      : '0 10px 24px rgba(15, 23, 42, 0.08)',
  };

  if (loading && !stats) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <div className="h-7 w-52 animate-pulse rounded-md bg-slate-200 dark:bg-[#1E2534]" />
          <div className="h-4 w-80 animate-pulse rounded-md bg-slate-200/70 dark:bg-[#1A202D]" />
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="surface-card h-30 animate-pulse rounded-xl p-5" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="surface-card h-80 animate-pulse rounded-xl lg:col-span-7" />
          <div className="surface-card h-80 animate-pulse rounded-xl lg:col-span-5" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="surface-card rounded-xl p-8 text-center">
        <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
          Could not load dashboard
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{error}</p>
        <button
          type="button"
          onClick={loadStats}
          className="btn-primary-depth mt-4 inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (!stats) return null;

  const nonZeroStatuses = stats.status_distribution.filter((item) => item.count > 0);

  const summaryCards = [
    {
      label: 'Total Applications',
      value: stats.total_applications,
      caption: `${stats.active_pipeline} active in pipeline`,
      accentClass: 'text-slate-900 dark:text-[#F3F5F8]',
      icon: Briefcase,
      iconTone: 'bg-slate-100 text-slate-600 dark:bg-[#222938] dark:text-slate-300',
    },
    {
      label: 'Applied',
      value: stats.applied,
      caption: `${stats.under_review} under review`,
      accentClass: 'text-blue-700 dark:text-blue-400',
      icon: Send,
      iconTone: 'bg-blue-50 text-blue-600 dark:bg-blue-500/14 dark:text-blue-400',
    },
    {
      label: 'Interviews',
      value: stats.interviews,
      caption: `${stats.upcoming_interviews.length} upcoming scheduled`,
      accentClass: 'text-indigo-700 dark:text-indigo-400',
      icon: CalendarClock,
      iconTone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/14 dark:text-indigo-400',
    },
    {
      label: 'Offers',
      value: stats.offers,
      caption: `${stats.offer_rate}% overall offer rate`,
      accentClass: 'text-emerald-700 dark:text-emerald-400',
      icon: Award,
      iconTone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/14 dark:text-emerald-400',
    },
    {
      label: 'Rejections',
      value: stats.rejections,
      caption: 'Closed opportunities',
      accentClass: 'text-rose-700 dark:text-rose-400',
      icon: XCircle,
      iconTone: 'bg-rose-50 text-rose-600 dark:bg-rose-500/14 dark:text-rose-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Intro */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F3F5F8]">
            Application Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Live recruitment metrics calculated directly from your application records.
          </p>
        </div>
        <button
          type="button"
          onClick={loadStats}
          disabled={loading}
          className="btn-secondary-depth inline-flex items-center gap-1.5 self-start whitespace-nowrap shrink-0 rounded-lg border border-slate-200/90 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:self-auto dark:border-[#283042] dark:bg-[#161B25] dark:text-slate-200 dark:hover:bg-[#1C2230]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* Empty state banner */}
      {stats.total_applications === 0 && (
        <div className="surface-card rounded-xl p-8 text-center">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-[#F3F5F8]">
            Start tracking your job search
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
            Log your first job application to unlock dynamic conversion metrics, monthly trends,
            and upcoming interview tracking.
          </p>
          <button
            type="button"
            onClick={onStartNewApplication}
            className="btn-primary-depth mt-5 inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            <span>Add First Application</span>
          </button>
        </div>
      )}

      {/* 5 Summary KPI Cards with subtle 3D elevation */}
      <section aria-label="Application summary statistics">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          {summaryCards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="surface-card card-3d rounded-xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {card.label}
                  </p>
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${card.iconTone}`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
                <p
                  className={`mt-3 font-[var(--font-mono)] text-3xl font-semibold tracking-tight tabular-nums ${card.accentClass}`}
                >
                  {card.value}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  {card.caption}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Application Success Statistics Bar */}
      <section aria-label="Application success rates" className="surface-card rounded-xl">
        <div className="grid divide-y divide-slate-200/80 sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4 dark:divide-[#242B3A]">
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Response Rate
            </p>
            <p className="mt-1.5 font-[var(--font-mono)] text-2xl font-semibold text-slate-900 tabular-nums dark:text-[#F3F5F8]">
              {stats.response_rate}%
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Applications moved past initial submission
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Interview Conversion
            </p>
            <p className="mt-1.5 font-[var(--font-mono)] text-2xl font-semibold text-blue-700 tabular-nums dark:text-blue-400">
              {stats.interview_rate}%
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Share of applications reaching interviews
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Offer Conversion
            </p>
            <p className="mt-1.5 font-[var(--font-mono)] text-2xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
              {stats.offer_rate}%
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Share of total applications resulting in offers
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Active Pipeline
            </p>
            <p className="mt-1.5 font-[var(--font-mono)] text-2xl font-semibold text-slate-900 tabular-nums dark:text-[#F3F5F8]">
              {stats.active_pipeline}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Open roles currently in consideration
            </p>
          </div>
        </div>
      </section>

      {/* Charts Row */}
      <section className="grid gap-6 lg:grid-cols-12">
        {/* Monthly Application Activity Chart */}
        <div className="surface-card card-lift rounded-xl p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
                Monthly Application Activity
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Applications submitted compared against interviews generated each month
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" aria-hidden="true" />
                Applications
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-sky-400" aria-hidden="true" />
                Interviews
              </span>
            </div>
          </div>

          <div className="mt-6 h-68 w-full">
            {stats.monthly_activity.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.monthly_activity}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  barGap={5}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisTickColor, fontSize: 12 }}
                    axisLine={{ stroke: gridStroke }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: axisTickColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.04)' }}
                    contentStyle={tooltipStyle}
                  />
                  <Bar
                    dataKey="applications"
                    name="Applications"
                    fill="#2563EB"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={30}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={650}
                    animationEasing="ease-out"
                  />
                  <Bar
                    dataKey="interviews"
                    name="Interviews"
                    fill={isDark ? '#38BDF8' : '#7DD3FC'}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={30}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={750}
                    animationEasing="ease-out"
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                No monthly activity recorded yet.
              </div>
            )}
          </div>
        </div>

        {/* Application Status Pie Chart */}
        <div className="surface-card card-lift rounded-xl p-6 lg:col-span-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
              Application Status Distribution
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Current breakdown across all recruitment stages
            </p>
          </div>

          {nonZeroStatuses.length > 0 ? (
            <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-center">
              <div className="h-56 w-56 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={nonZeroStatuses}
                      dataKey="count"
                      nameKey="status"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={86}
                      paddingAngle={2.5}
                      stroke={isDark ? '#161B25' : '#FFFFFF'}
                      strokeWidth={2}
                      isAnimationActive={!prefersReducedMotion}
                      animationDuration={680}
                      animationEasing="ease-out"
                      onMouseEnter={(_, idx) =>
                        setHoveredStatus(nonZeroStatuses[idx]?.status || null)
                      }
                      onMouseLeave={() => setHoveredStatus(null)}
                    >
                      {nonZeroStatuses.map((entry) => (
                        <Cell
                          key={entry.status}
                          fill={STATUS_CHART_COLOR[entry.status] || '#2563EB'}
                          fillOpacity={
                            hoveredStatus && hoveredStatus !== entry.status ? 0.45 : 1
                          }
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [
                        `${value ?? 0} apps`,
                        String(name ?? ''),
                      ]}
                      contentStyle={tooltipStyle}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="w-full flex-1 space-y-2">
                {nonZeroStatuses.map((item) => {
                  const dimmed = hoveredStatus !== null && hoveredStatus !== item.status;
                  return (
                    <div
                      key={item.status}
                      onMouseEnter={() => setHoveredStatus(item.status)}
                      onMouseLeave={() => setHoveredStatus(null)}
                      className={`flex cursor-default items-center justify-between gap-2 rounded-md px-1.5 py-1 text-xs transition-opacity ${
                        dimmed ? 'opacity-45' : 'opacity-100'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-xs"
                          style={{
                            backgroundColor: STATUS_CHART_COLOR[item.status] || '#2563EB',
                          }}
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                          {item.status}
                        </span>
                      </div>
                      <span className="font-[var(--font-mono)] text-slate-600 tabular-nums shrink-0 dark:text-slate-400">
                        {item.count} ({item.percentage}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
              No status records to visualize yet.
            </div>
          )}
        </div>
      </section>

      {/* Bottom Row: Recent Applications + Upcoming Interviews */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card overflow-hidden rounded-xl lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4 dark:border-[#242B3A]">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
                Recent Applications
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Latest roles logged in your workspace
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('applications')}
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {stats.recent_applications.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-[#202736]">
              {stats.recent_applications.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => onEditApplication(app)}
                  className="flex w-full items-center justify-between gap-4 px-6 py-3.5 text-left transition-colors hover:bg-slate-50/90 dark:hover:bg-[#1C2230]/75"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-[#F3F5F8]">
                      {app.company_name}
                      <span className="font-normal text-slate-400 dark:text-slate-500"> · </span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {app.job_title}
                      </span>
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {app.location}
                      {app.salary_range ? ` · ${app.salary_range}` : ''}
                      {' · '}
                      <span className="tabular-nums">
                        {formatDisplayDate(app.application_date)}
                      </span>
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                      STATUS_BADGE_CLASS[app.status]
                    }`}
                  >
                    {app.status}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No applications logged yet.
            </div>
          )}
        </div>

        <div className="surface-card overflow-hidden rounded-xl lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200/80 px-6 py-4 dark:border-[#242B3A]">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
                Upcoming Interviews
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Next scheduled conversations
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('interviews')}
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
            >
              <span>Interview tracker</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {stats.upcoming_interviews.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-[#202736]">
              {stats.upcoming_interviews.map((iv) => (
                <div
                  key={iv.id}
                  className="flex items-start justify-between gap-4 px-6 py-4 transition-colors hover:bg-slate-50/70 dark:hover:bg-[#1C2230]/55"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-[#F3F5F8]">
                      {iv.company_name}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-300">
                      {iv.job_title}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {iv.interview_type} ·{' '}
                      <span className="font-[var(--font-mono)] tabular-nums">
                        {formatDisplayDate(iv.interview_date)}
                      </span>
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`text-xs font-semibold tabular-nums ${
                        iv.days_until <= 2
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-blue-700 dark:text-blue-400'
                      }`}
                    >
                      {formatDaysUntil(iv.days_until)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {iv.application_status}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
              <Calendar className="h-5 w-5 text-slate-400 dark:text-slate-500" />
              <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                No upcoming interviews scheduled
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Add an interview date to any application to track it here.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
