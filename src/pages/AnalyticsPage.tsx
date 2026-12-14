import { useCallback, useEffect, useState } from 'react';
import { Award, Briefcase, Clock, RefreshCw, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { jobTrackApi } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import type { AnalyticsData } from '../types/jobtrack';
import { STATUS_CHART_COLOR } from '../types/jobtrack';

interface AnalyticsPageProps {
  refreshKey: number;
}

export function AnalyticsPage({ refreshKey }: AnalyticsPageProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await jobTrackApi.getAnalytics();
      setAnalytics(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics, refreshKey]);

  const gridStroke = isDark ? '#242B3A' : '#E2E8F0';
  const axisTickColor = isDark ? '#94A3B8' : '#64748B';
  const statusTickColor = isDark ? '#CBD5E1' : '#334155';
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

  if (loading && !analytics) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-48 animate-pulse rounded-md bg-slate-200 dark:bg-[#1E2534]" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="surface-card h-30 animate-pulse rounded-xl" />
          ))}
        </div>
        <div className="surface-card h-80 animate-pulse rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="surface-card rounded-xl p-8 text-center">
        <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
          Analytics unavailable
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{error}</p>
        <button
          type="button"
          onClick={loadAnalytics}
          className="btn-primary-depth mt-4 inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (!analytics) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F3F5F8]">
            Recruitment Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Conversion efficiency, monthly submission momentum, and channel performance.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAnalytics}
          disabled={loading}
          className="btn-secondary-depth inline-flex items-center gap-1.5 self-start whitespace-nowrap shrink-0 rounded-lg border border-slate-200/90 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:self-auto dark:border-[#283042] dark:bg-[#161B25] dark:text-slate-200 dark:hover:bg-[#1C2230]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Recalculate</span>
        </button>
      </div>

      {/* Primary KPI Row */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="surface-card card-3d rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Applications
            </p>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-[#222938] dark:text-slate-300">
              <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-[var(--font-mono)] text-3xl font-semibold text-slate-900 tabular-nums dark:text-[#F3F5F8]">
            {analytics.total_applications}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {analytics.active_opportunities} active opportunities
          </p>
        </div>
        <div className="surface-card card-3d rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Interview Conversion Rate
            </p>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/14 dark:text-blue-400">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-[var(--font-mono)] text-3xl font-semibold text-blue-700 tabular-nums dark:text-blue-400">
            {analytics.interview_conversion_rate}%
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Applications advancing to interviews
          </p>
        </div>
        <div className="surface-card card-3d rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Offer Conversion Rate
            </p>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/14 dark:text-emerald-400">
              <Award className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-[var(--font-mono)] text-3xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
            {analytics.offer_conversion_rate}%
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Applications converting into offers
          </p>
        </div>
        <div className="surface-card card-3d rounded-xl p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Avg. Time to Interview
            </p>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/14 dark:text-indigo-400">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-[var(--font-mono)] text-3xl font-semibold text-slate-900 tabular-nums dark:text-[#F3F5F8]">
            {analytics.avg_days_to_interview !== null
              ? `${analytics.avg_days_to_interview}d`
              : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Days from submission to scheduled interview
          </p>
        </div>
      </section>

      {/* Monthly Application Trends */}
      <section className="surface-card card-lift rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
              Monthly Application Trends
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Submission volume alongside interview and offer progression over time
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" aria-hidden="true" />
              Applications
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-indigo-500" aria-hidden="true" />
              Interviews
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" aria-hidden="true" />
              Offers
            </span>
          </div>
        </div>

        <div className="mt-6 h-72 w-full">
          {analytics.monthly_trends.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={analytics.monthly_trends}
                margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="fillApps" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="fillInterviews" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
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
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="applications"
                  name="Applications"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  fill="url(#fillApps)"
                  activeDot={{ r: 5, strokeWidth: 2 }}
                  isAnimationActive={!prefersReducedMotion}
                  animationDuration={650}
                  animationEasing="ease-out"
                />
                <Area
                  type="monotone"
                  dataKey="interviews"
                  name="Interviews"
                  stroke="#6366F1"
                  strokeWidth={2}
                  fill="url(#fillInterviews)"
                  activeDot={{ r: 5, strokeWidth: 2 }}
                  isAnimationActive={!prefersReducedMotion}
                  animationDuration={750}
                  animationEasing="ease-out"
                />
                <Area
                  type="monotone"
                  dataKey="offers"
                  name="Offers"
                  stroke="#10B981"
                  strokeWidth={2}
                  fillOpacity={0}
                  activeDot={{ r: 5, strokeWidth: 2 }}
                  isAnimationActive={!prefersReducedMotion}
                  animationDuration={850}
                  animationEasing="ease-out"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
              Add applications to view monthly trends.
            </div>
          )}
        </div>
      </section>

      {/* Status Distribution Chart + Breakdown */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card card-lift rounded-xl p-6 lg:col-span-7">
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
            Status Distribution
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Volume of applications across every defined recruitment stage
          </p>

          <div className="mt-6 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.status_distribution}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridStroke} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: axisTickColor, fontSize: 12 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="status"
                  width={132}
                  tick={{ fill: statusTickColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.04)' }}
                  formatter={(value) => [`${value ?? 0} applications`, 'Count']}
                  contentStyle={tooltipStyle}
                />
                <Bar
                  dataKey="count"
                  radius={[0, 6, 6, 0]}
                  maxBarSize={24}
                  isAnimationActive={!prefersReducedMotion}
                  animationDuration={680}
                  animationEasing="ease-out"
                >
                  {analytics.status_distribution.map((entry) => (
                    <Cell
                      key={entry.status}
                      fill={STATUS_CHART_COLOR[entry.status] || '#2563EB'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Source Channel Performance Table */}
        <div className="surface-card overflow-hidden rounded-xl lg:col-span-5">
          <div className="border-b border-slate-200/80 px-6 py-4 dark:border-[#242B3A]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
              Performance by Source
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Which application channels convert into interviews
            </p>
          </div>
          {analytics.source_breakdown.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/75 text-xs font-semibold text-slate-500 dark:border-[#242B3A] dark:bg-[#121620] dark:text-slate-400">
                    <th className="px-5 py-2.5">Source</th>
                    <th className="px-3 py-2.5 text-right">Apps</th>
                    <th className="px-3 py-2.5 text-right">Interviews</th>
                    <th className="px-5 py-2.5 text-right">Conv. Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#202736]">
                  {analytics.source_breakdown.map((row) => (
                    <tr
                      key={row.name}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-[#1C2230]/65"
                    >
                      <td className="px-5 py-3 font-medium text-slate-900 dark:text-[#F3F5F8]">
                        {row.name}
                      </td>
                      <td className="px-3 py-3 text-right font-[var(--font-mono)] text-xs text-slate-700 tabular-nums dark:text-slate-300">
                        {row.total}
                      </td>
                      <td className="px-3 py-3 text-right font-[var(--font-mono)] text-xs text-slate-700 tabular-nums dark:text-slate-300">
                        {row.interviews}
                      </td>
                      <td className="px-5 py-3 text-right font-[var(--font-mono)] text-xs font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                        {row.conversion_rate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No source data available yet.
            </div>
          )}
        </div>
      </section>

      {/* Employment Type Breakdown */}
      {analytics.employment_type_breakdown.length > 0 && (
        <section className="surface-card overflow-hidden rounded-xl">
          <div className="border-b border-slate-200/80 px-6 py-4 dark:border-[#242B3A]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
              Employment Type Breakdown
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Distribution of roles by contract or employment structure
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/75 text-xs font-semibold text-slate-500 dark:border-[#242B3A] dark:bg-[#121620] dark:text-slate-400">
                  <th className="px-6 py-2.5">Employment Type</th>
                  <th className="px-4 py-2.5 text-right">Total Applications</th>
                  <th className="px-4 py-2.5 text-right">Interviews</th>
                  <th className="px-4 py-2.5 text-right">Offers</th>
                  <th className="px-6 py-2.5 text-right">Interview Conversion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#202736]">
                {analytics.employment_type_breakdown.map((row) => (
                  <tr
                    key={row.name}
                    className="transition-colors hover:bg-slate-50/80 dark:hover:bg-[#1C2230]/65"
                  >
                    <td className="px-6 py-3 font-medium text-slate-900 dark:text-[#F3F5F8]">
                      {row.name}
                    </td>
                    <td className="px-4 py-3 text-right font-[var(--font-mono)] text-xs text-slate-700 tabular-nums dark:text-slate-300">
                      {row.total}
                    </td>
                    <td className="px-4 py-3 text-right font-[var(--font-mono)] text-xs text-slate-700 tabular-nums dark:text-slate-300">
                      {row.interviews}
                    </td>
                    <td className="px-4 py-3 text-right font-[var(--font-mono)] text-xs text-emerald-700 tabular-nums dark:text-emerald-400">
                      {row.offers}
                    </td>
                    <td className="px-6 py-3 text-right font-[var(--font-mono)] text-xs font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                      {row.conversion_rate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
