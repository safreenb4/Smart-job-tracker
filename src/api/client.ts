import type {
  AnalyticsData,
  ApplicationStatus,
  AuthConfig,
  DashboardStats,
  InterviewsData,
  JobApplication,
  JobApplicationInput,
  ProfileUpdateInput,
  UserProfile,
  UserSettings,
} from '../types/jobtrack';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export interface ApiValidationError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string>;

  constructor(message: string, status: number, errors?: ApiValidationError[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fieldErrors = {};
    if (errors) {
      for (const err of errors) {
        if (err.field && !this.fieldErrors[err.field]) {
          this.fieldErrors[err.field] = err.message;
        }
      }
    }
  }
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'JobTrack',
      ...(init?.headers || {}),
    },
  });

  let payload: unknown = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    payload = await response.json();
  }

  if (!response.ok) {
    const obj = (payload && typeof payload === 'object' ? payload : {}) as {
      detail?: string;
      error?: string;
      errors?: ApiValidationError[];
    };
    throw new ApiError(
      obj.detail || obj.error || `Request failed with status ${response.status}`,
      response.status,
      Array.isArray(obj.errors) ? obj.errors : undefined
    );
  }

  return payload as T;
}

export interface ListApplicationsParams {
  search?: string;
  status?: ApplicationStatus | 'All';
  sortBy?: 'application_date' | 'interview_date' | 'company_name' | 'created_at';
  sortOrder?: 'asc' | 'desc';
}

export const jobTrackApi = {
  // Authentication & Account
  getAuthConfig(): Promise<AuthConfig> {
    return apiRequest<AuthConfig>('/api/auth/config');
  },

  getAuthStatus(): Promise<{ authenticated: boolean; user: UserProfile | null }> {
    return apiRequest<{ authenticated: boolean; user: UserProfile | null }>('/api/auth/status');
  },

  getMe(): Promise<UserProfile> {
    return apiRequest<UserProfile>('/api/auth/me');
  },

  register(data: {
    full_name: string;
    email: string;
    password: string;
    seed_sample_data?: boolean;
  }): Promise<UserProfile> {
    return apiRequest<UserProfile>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  login(data: { email: string; password: string }): Promise<UserProfile> {
    return apiRequest<UserProfile>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  logout(): Promise<{ message: string }> {
    return apiRequest<{ message: string }>('/api/auth/logout', {
      method: 'POST',
    });
  },

  getGoogleAuthUrl(): Promise<{ url: string }> {
    return apiRequest<{ url: string }>('/api/auth/google/url');
  },

  authenticateWithFirebaseGoogle(
    idToken: string,
    seedSampleData = false
  ): Promise<UserProfile & { is_new_user?: boolean }> {
    return apiRequest<UserProfile & { is_new_user?: boolean }>('/api/auth/google/firebase', {
      method: 'POST',
      body: JSON.stringify({
        id_token: idToken,
        seed_sample_data: seedSampleData,
      }),
    });
  },

  uploadProfileAvatar(imageData: string): Promise<{ avatar_url: string; user: UserProfile }> {
    return apiRequest<{ avatar_url: string; user: UserProfile }>('/api/profile/avatar', {
      method: 'POST',
      body: JSON.stringify({ image_data: imageData }),
    });
  },

  updateProfile(data: ProfileUpdateInput): Promise<UserProfile> {
    return apiRequest<UserProfile>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  changePassword(data: {
    current_password?: string;
    new_password: string;
  }): Promise<{ message: string; user?: UserProfile }> {
    return apiRequest<{ message: string; user?: UserProfile }>('/api/account/password', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteAccount(confirmation: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>('/api/account', {
      method: 'DELETE',
      body: JSON.stringify({ confirmation }),
    });
  },

  // Job Applications
  listApplications(params: ListApplicationsParams = {}): Promise<JobApplication[]> {
    const query = new URLSearchParams();
    if (params.search && params.search.trim()) query.set('search', params.search.trim());
    if (params.status && params.status !== 'All') query.set('status', params.status);
    if (params.sortBy) query.set('sort_by', params.sortBy);
    if (params.sortOrder) query.set('sort_order', params.sortOrder);
    const qs = query.toString();
    return apiRequest<JobApplication[]>(`/api/applications${qs ? `?${qs}` : ''}`);
  },

  getApplication(id: number): Promise<JobApplication> {
    return apiRequest<JobApplication>(`/api/applications/${id}`);
  },

  createApplication(data: JobApplicationInput): Promise<JobApplication> {
    return apiRequest<JobApplication>('/api/applications', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateApplication(
    id: number,
    data: Partial<JobApplicationInput>
  ): Promise<JobApplication> {
    return apiRequest<JobApplication>(`/api/applications/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteApplication(id: number): Promise<{ message: string; id: number }> {
    return apiRequest<{ message: string; id: number }>(`/api/applications/${id}`, {
      method: 'DELETE',
    });
  },

  seedDemoData(): Promise<{ message: string; count: number }> {
    return apiRequest<{ message: string; count: number }>('/api/applications/seed-demo', {
      method: 'POST',
    });
  },

  getDashboardStats(): Promise<DashboardStats> {
    return apiRequest<DashboardStats>('/api/dashboard/stats');
  },

  getAnalytics(): Promise<AnalyticsData> {
    return apiRequest<AnalyticsData>('/api/analytics');
  },

  getInterviews(status?: 'all' | 'upcoming' | 'completed'): Promise<InterviewsData> {
    const qs = status && status !== 'all' ? `?status=${status}` : '';
    return apiRequest<InterviewsData>(`/api/interviews${qs}`);
  },

  getSettings(): Promise<UserSettings> {
    return apiRequest<UserSettings>('/api/settings');
  },

  updateSettings(data: UserSettings): Promise<UserSettings> {
    return apiRequest<UserSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
};
