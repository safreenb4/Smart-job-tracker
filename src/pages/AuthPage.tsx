import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { CalendarClock, CheckCircle2, Eye, EyeOff, Moon, Sun, TrendingUp } from 'lucide-react';
import { ApiError, jobTrackApi } from '../api/client';
import { GoogleAuthButton } from '../components/GoogleAuthButton';
import { useTheme } from '../context/ThemeContext';
import type { AuthConfig, UserProfile } from '../types/jobtrack';

interface AuthPageProps {
  onAuthenticated: (user: UserProfile, isNewSignup: boolean) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export function AuthPage({ onAuthenticated, onNotify }: AuthPageProps) {
  const { theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [authConfig, setAuthConfig] = useState<AuthConfig | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [seedSampleData, setSeedSampleData] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    jobTrackApi
      .getAuthConfig()
      .then(setAuthConfig)
      .catch(() => {
        // Non-blocking config check
      });
  }, []);

  const switchMode = (next: 'login' | 'signup') => {
    setMode(next);
    setFieldErrors({});
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const errors: Record<string, string> = {};

    if (mode === 'signup' && fullName.trim().length < 2) {
      errors.full_name = 'Full name must be at least 2 characters.';
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Enter a valid email address.';
    }
    if (mode === 'signup' && password.length < 8) {
      errors.password = 'Password must be at least 8 characters.';
    } else if (mode === 'login' && !password) {
      errors.password = 'Password is required.';
    }
    if (mode === 'signup' && password !== confirmPassword) {
      errors.confirm_password = 'Passwords do not match.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const user = await jobTrackApi.register({
          full_name: fullName.trim(),
          email: email.trim().toLowerCase(),
          password,
          seed_sample_data: seedSampleData,
        });
        onAuthenticated(user, true);
      } else {
        const user = await jobTrackApi.login({
          email: email.trim().toLowerCase(),
          password,
        });
        onAuthenticated(user, false);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fieldErrors);
        setFormError(err.message);
      } else {
        setFormError('Authentication failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = (field: string) =>
    `mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 dark:bg-[#10141C] dark:text-[#F3F5F8] dark:placeholder:text-slate-500 ${
      fieldErrors[field]
        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15 dark:border-rose-500/70'
        : 'border-slate-200/90 focus:border-blue-500 dark:border-[#262E3F] dark:focus:border-blue-500'
    }`;

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#F7F9FC] text-slate-900 transition-colors duration-200 dark:bg-[#0D1017] dark:text-[#F3F5F8]">
      {/* Subtle architectural ambient backdrop (zero heavy filters) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -top-32 right-[12%] h-80 w-80 rounded-full bg-blue-500/[0.06] blur-3xl dark:bg-blue-500/[0.08]" />
        <div className="absolute bottom-[-8rem] left-[6%] h-72 w-72 rounded-full bg-sky-400/[0.05] blur-3xl dark:bg-blue-400/[0.05]" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/85 px-5 backdrop-blur-md sm:px-8 dark:border-[#222836] dark:bg-[#11151E]/85">
        <div className="flex items-center gap-2.5">
          <span className="btn-primary-depth flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-4.5 w-4.5"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="7" width="18" height="13" rx="2.5" />
              <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              <path d="M9 14l2 2 4-4" />
            </svg>
          </span>
          <span className="font-[var(--font-display)] text-lg font-bold tracking-tight text-slate-900 dark:text-[#F3F5F8] whitespace-nowrap">
            JobTrack
          </span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="btn-secondary-depth inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#283042] dark:bg-[#161B25] dark:text-slate-200 dark:hover:bg-[#1C2230]"
        >
          {theme === 'dark' ? (
            <Sun className="h-3.5 w-3.5 text-blue-400" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-blue-600" />
          )}
          <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
        </button>
      </header>

      {/* Main Auth Grid */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid w-full items-center gap-12 lg:grid-cols-12">
          {/* Left Context Column with Subtle Floating Layered Preview */}
          <div className="space-y-8 lg:col-span-6">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-[#F3F5F8]">
                Manage every job application with clarity.
              </h1>
              <p className="mt-3.5 text-base leading-relaxed text-slate-600 dark:text-slate-400">
                Track roles from initial submission through technical interviews and offers, with
                private per-user records and live recruitment analytics.
              </p>
            </div>

            {/* Subtle Floating Layered Preview Cards (CSS-only, lightweight) */}
            <div className="relative hidden py-2 sm:block" aria-hidden="true">
              <div className="grid grid-cols-12 items-start gap-4">
                <div className="surface-card float-gentle col-span-7 rounded-2xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-[#F3F5F8]">
                      Pipeline Momentum
                    </span>
                    <TrendingUp className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2.5 border-t border-slate-100 pt-3 dark:border-[#242B3A]">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Active</p>
                      <p className="mt-0.5 font-[var(--font-mono)] text-lg font-semibold text-slate-900 tabular-nums dark:text-[#F3F5F8]">
                        12
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Interviews</p>
                      <p className="mt-0.5 font-[var(--font-mono)] text-lg font-semibold text-blue-600 tabular-nums dark:text-blue-400">
                        5
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Offers</p>
                      <p className="mt-0.5 font-[var(--font-mono)] text-lg font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                        2
                      </p>
                    </div>
                  </div>
                </div>

                <div className="surface-card float-gentle-alt col-span-5 mt-5 rounded-2xl p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-[#F3F5F8]">
                    <CalendarClock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <span>Next Round</span>
                  </div>
                  <p className="mt-2.5 truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                    Technical Panel
                  </p>
                  <p className="mt-0.5 font-[var(--font-mono)] text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    System Design · 2d
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-200/80 pt-6 text-sm text-slate-600 dark:border-[#222836] dark:text-slate-400">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                <p>
                  <span className="font-semibold text-slate-900 dark:text-[#F3F5F8]">
                    Private application workspace
                  </span>{' '}
                  — Applications, interview notes, and metrics remain strictly scoped to your
                  account.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                <p>
                  <span className="font-semibold text-slate-900 dark:text-[#F3F5F8]">
                    Google Sign-In & Email Auth
                  </span>{' '}
                  — Continue with your Google account or register with email and password.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                <p>
                  <span className="font-semibold text-slate-900 dark:text-[#F3F5F8]">
                    Live Funnel Insights
                  </span>{' '}
                  — Interactive charts, interview countdowns, and CSV export built right in.
                </p>
              </div>
            </div>
          </div>

          {/* Right Auth Card */}
          <div className="lg:col-span-6">
            <div className="surface-card panel-enter rounded-2xl p-6 sm:p-8">
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100/90 p-1 dark:bg-[#10141C]">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`whitespace-nowrap rounded-lg py-2 text-sm font-medium transition-all ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1D2433] dark:text-[#F3F5F8]'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`whitespace-nowrap rounded-lg py-2 text-sm font-medium transition-all ${
                    mode === 'signup'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1D2433] dark:text-[#F3F5F8]'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <div className="mt-6">
                <h2 className="text-xl font-bold text-slate-900 dark:text-[#F3F5F8]">
                  {mode === 'login' ? 'Welcome back' : 'Create your JobTrack account'}
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {mode === 'login'
                    ? 'Sign in with Google or your registered email address.'
                    : 'Get started with Google or create an email and password login.'}
                </p>
              </div>

              {/* Google OAuth Button */}
              <div className="mt-5">
                <GoogleAuthButton
                  label="Continue with Google"
                  seedSampleData={mode === 'signup' && seedSampleData}
                  onSuccess={(user, isNewUser) =>
                    onAuthenticated(user, Boolean(isNewUser ?? mode === 'signup'))
                  }
                  onError={(msg) => {
                    setFormError(msg);
                    onNotify('error', 'Google Sign-In', msg);
                  }}
                />
                {authConfig && !authConfig.google_configured && (
                  <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Google Sign-In is currently unavailable. Please configure OAuth credentials or
                    sign in with email and password.
                  </p>
                )}
              </div>

              {/* Divider */}
              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200/80 dark:bg-[#242B3A]" />
                <span className="text-xs text-slate-400 dark:text-slate-500">
                  or continue with email
                </span>
                <div className="h-px flex-1 bg-slate-200/80 dark:bg-[#242B3A]" />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/12 dark:text-rose-200"
                >
                  {formError}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {mode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-full-name"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Full Name
                    </label>
                    <input
                      id="auth-full-name"
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, full_name: '' }));
                      }}
                      placeholder="Alex Rivera"
                      className={inputClass('full_name')}
                    />
                    {fieldErrors.full_name && (
                      <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                        {fieldErrors.full_name}
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Email Address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, email: '' }));
                    }}
                    placeholder="you@example.com"
                    className={inputClass('email')}
                  />
                  {fieldErrors.email && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, password: '' }));
                      }}
                      placeholder={
                        mode === 'signup' ? 'At least 8 characters' : 'Enter your password'
                      }
                      className={`${inputClass('password')} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                      {fieldErrors.password}
                    </p>
                  )}
                </div>

                {mode === 'signup' && (
                  <>
                    <div>
                      <label
                        htmlFor="auth-confirm-password"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Confirm Password
                      </label>
                      <input
                        id="auth-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          setFieldErrors((prev) => ({ ...prev, confirm_password: '' }));
                        }}
                        placeholder="Re-enter your password"
                        className={inputClass('confirm_password')}
                      />
                      {fieldErrors.confirm_password && (
                        <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                          {fieldErrors.confirm_password}
                        </p>
                      )}
                    </div>

                    <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-xs text-slate-600 dark:text-slate-400">
                      <input
                        type="checkbox"
                        checked={seedSampleData}
                        onChange={(e) => setSeedSampleData(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-[#323C50] dark:bg-[#10141C]"
                      />
                      <span>
                        Preload 12 realistic sample job applications so you can explore the
                        dashboard and analytics immediately.
                      </span>
                    </label>
                  </>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary-depth w-full whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60"
                >
                  {submitting
                    ? mode === 'signup'
                      ? 'Creating account...'
                      : 'Signing in...'
                    : mode === 'signup'
                      ? 'Create Account'
                      : 'Sign In'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
