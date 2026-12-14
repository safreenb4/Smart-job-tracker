export type ThemeMode = 'light' | 'dark';

export type ApplicationStatus =
  | 'Applied'
  | 'Under Review'
  | 'Interview Scheduled'
  | 'Technical Round'
  | 'HR Round'
  | 'Offered'
  | 'Rejected';

export type EmploymentType =
  | 'Full-time'
  | 'Part-time'
  | 'Contract'
  | 'Internship'
  | 'Freelance';

export type NavPage =
  | 'dashboard'
  | 'applications'
  | 'add-application'
  | 'interviews'
  | 'analytics'
  | 'settings'
  | 'profile'
  | 'edit-profile'
  | 'account-settings';

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  'Applied',
  'Under Review',
  'Interview Scheduled',
  'Technical Round',
  'HR Round',
  'Offered',
  'Rejected',
];

export const EMPLOYMENT_TYPES: EmploymentType[] = [
  'Full-time',
  'Part-time',
  'Contract',
  'Internship',
  'Freelance',
];

export const APPLICATION_SOURCES: string[] = [
  'LinkedIn',
  'Company Website',
  'Referral',
  'Recruiter',
  'Indeed',
  'Wellfound',
  'Glassdoor',
  'Other',
];

export const STATUS_TEXT_CLASS: Record<ApplicationStatus, string> = {
  Applied: 'text-slate-700 dark:text-slate-300',
  'Under Review': 'text-sky-700 dark:text-sky-400',
  'Interview Scheduled': 'text-blue-700 dark:text-blue-400',
  'Technical Round': 'text-indigo-700 dark:text-indigo-400',
  'HR Round': 'text-amber-700 dark:text-amber-400',
  Offered: 'text-emerald-700 dark:text-emerald-400',
  Rejected: 'text-rose-700 dark:text-rose-400',
};

export const STATUS_BADGE_CLASS: Record<ApplicationStatus, string> = {
  Applied:
    'border-slate-200/90 bg-slate-100/80 text-slate-700 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200',
  'Under Review':
    'border-sky-200/80 bg-sky-50/90 text-sky-700 dark:border-sky-500/25 dark:bg-sky-500/12 dark:text-sky-300',
  'Interview Scheduled':
    'border-blue-200/80 bg-blue-50/90 text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/14 dark:text-blue-300',
  'Technical Round':
    'border-indigo-200/80 bg-indigo-50/90 text-indigo-700 dark:border-indigo-500/25 dark:bg-indigo-500/14 dark:text-indigo-300',
  'HR Round':
    'border-amber-200/80 bg-amber-50/90 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/14 dark:text-amber-300',
  Offered:
    'border-emerald-200/80 bg-emerald-50/90 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/14 dark:text-emerald-300',
  Rejected:
    'border-rose-200/80 bg-rose-50/90 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/14 dark:text-rose-300',
};

export const STATUS_CHART_COLOR: Record<ApplicationStatus, string> = {
  Applied: '#64748B',
  'Under Review': '#0EA5E9',
  'Interview Scheduled': '#2563EB',
  'Technical Round': '#6366F1',
  'HR Round': '#F59E0B',
  Offered: '#10B981',
  Rejected: '#EF4444',
};

export interface UserProfile {
  id: number;
  email: string;
  full_name: string;
  avatar_url: string;
  phone: string;
  location: string;
  headline: string;
  linkedin_url: string;
  portfolio_url: string;
  auth_provider: string;
  has_password: boolean;
  google_connected: boolean;
  google_email: string | null;
  google_connected_at: string | null;
  created_at: string;
}

export interface ProfileUpdateInput {
  full_name: string;
  email?: string;
  avatar_url: string;
  phone: string;
  location: string;
  headline: string;
  linkedin_url: string;
  portfolio_url: string;
}

export interface AuthConfig {
  google_configured: boolean;
  firebase_google_enabled?: boolean;
  oauth_redirect_configured?: boolean;
  callback_url: string;
}

export interface JobApplication {
  id: number;
  user_id?: number;
  company_name: string;
  job_title: string;
  description: string;
  location: string;
  employment_type: EmploymentType;
  salary_range: string;
  job_url: string;
  application_source: string;
  application_date: string;
  interview_date: string | null;
  status: ApplicationStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface JobApplicationInput {
  company_name: string;
  job_title: string;
  description: string;
  location: string;
  employment_type: EmploymentType;
  salary_range: string;
  job_url: string;
  application_source: string;
  application_date: string;
  interview_date: string | null;
  status: ApplicationStatus;
  notes: string;
}

export interface StatusCount {
  status: ApplicationStatus;
  count: number;
  percentage: number;
}

export interface MonthlyActivityPoint {
  month: string;
  label: string;
  applications: number;
  interviews: number;
  offers: number;
}

export interface InterviewItem {
  id: number;
  company_name: string;
  job_title: string;
  location: string;
  salary_range: string;
  job_url: string;
  interview_date: string;
  interview_type: string;
  interview_notes: string;
  interview_status: 'Upcoming' | 'Completed';
  application_status: ApplicationStatus;
  days_until: number;
}

export interface DashboardStats {
  total_applications: number;
  applied: number;
  under_review: number;
  interviews: number;
  offers: number;
  rejections: number;
  active_pipeline: number;
  response_rate: number;
  interview_rate: number;
  offer_rate: number;
  status_distribution: StatusCount[];
  monthly_activity: MonthlyActivityPoint[];
  recent_applications: JobApplication[];
  upcoming_interviews: InterviewItem[];
}

export interface BreakdownMetric {
  name: string;
  total: number;
  interviews: number;
  offers: number;
  conversion_rate: number;
}

export interface AnalyticsData {
  total_applications: number;
  interview_conversion_rate: number;
  offer_conversion_rate: number;
  active_opportunities: number;
  avg_days_to_interview: number | null;
  monthly_trends: MonthlyActivityPoint[];
  status_distribution: StatusCount[];
  source_breakdown: BreakdownMetric[];
  employment_type_breakdown: BreakdownMetric[];
}

export interface InterviewsData {
  total: number;
  upcoming_count: number;
  completed_count: number;
  interviews: InterviewItem[];
}

export interface UserSettings {
  full_name: string;
  email: string;
  target_role: string;
  location: string;
  weekly_goal: number;
  portfolio_url: string;
  default_employment_type: EmploymentType;
  default_source: string;
  currency_symbol: string;
  reminder_days_before: number;
  compact_table: boolean;
}

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}

export function getSafeExternalUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function getSafeAvatarUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  const trimmed = rawUrl.trim();
  if (/^\/api\/uploads\/avatars\/[a-f0-9-]+\.(png|jpg|webp)$/.test(trimmed)) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  return getSafeExternalUrl(trimmed);
}

export function getUserInitials(name?: string | null): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'JT';
  return parts
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function formatDisplayDate(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
