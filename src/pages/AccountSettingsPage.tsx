import { useState } from 'react';
import type { FormEvent } from 'react';
import { Check, KeyRound, LogOut, Moon, Sun, Trash2, X } from 'lucide-react';
import { ApiError, jobTrackApi } from '../api/client';
import { GoogleAuthButton } from '../components/GoogleAuthButton';
import { UserAvatar } from '../components/UserAvatar';
import { useTheme } from '../context/ThemeContext';
import type { NavPage, UserProfile } from '../types/jobtrack';
import { formatDisplayDate } from '../types/jobtrack';

interface AccountSettingsPageProps {
  user: UserProfile;
  onUserUpdated: (updated: UserProfile) => void;
  onNavigate: (page: NavPage) => void;
  onLogout: () => void;
  onAccountDeleted: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

export function AccountSettingsPage({
  user,
  onUserUpdated,
  onNavigate,
  onLogout,
  onAccountDeleted,
  onNotify,
}: AccountSettingsPageProps) {
  const { theme, setTheme } = useTheme();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({});
  const [savingPassword, setSavingPassword] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (user.has_password && !currentPassword) {
      errors.current_password = 'Enter your current password.';
    }
    if (newPassword.length < 8) {
      errors.new_password = 'New password must be at least 8 characters.';
    }
    if (newPassword !== confirmPassword) {
      errors.confirm_password = 'Passwords do not match.';
    }
    if (Object.keys(errors).length > 0) {
      setPwErrors(errors);
      return;
    }

    setSavingPassword(true);
    try {
      const res = await jobTrackApi.changePassword({
        current_password: user.has_password ? currentPassword : undefined,
        new_password: newPassword,
      });
      if (res.user) {
        onUserUpdated(res.user);
      } else {
        const refreshed = await jobTrackApi.getMe();
        onUserUpdated(refreshed);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwErrors({});
      onNotify(
        'success',
        user.has_password ? 'Password updated' : 'Password created',
        'You can use your new password on your next sign-in.'
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setPwErrors(err.fieldErrors);
      }
      onNotify(
        'error',
        'Password update failed',
        err instanceof Error ? err.message : 'Unable to update password.'
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setDeletingAccount(true);
    try {
      await jobTrackApi.deleteAccount(deleteConfirmText.trim());
      setDeleteModalOpen(false);
      onAccountDeleted();
    } catch (err) {
      onNotify(
        'error',
        'Deletion failed',
        err instanceof Error ? err.message : 'Could not delete your account.'
      );
    } finally {
      setDeletingAccount(false);
    }
  };

  const inputClass = (field: string) =>
    `mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 dark:bg-[#10141C] dark:text-[#F3F5F8] dark:placeholder:text-slate-500 ${
      pwErrors[field]
        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15 dark:border-rose-500/70'
        : 'border-slate-200/90 focus:border-blue-500 dark:border-[#262E3F]'
    }`;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F3F5F8]">
          Account Settings
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Manage your account credentials, Google sign-in connection, theme preference, and
          session security.
        </p>
      </div>

      {/* Account Information */}
      <section className="surface-card rounded-xl p-6">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between dark:border-[#242B3A]">
          <div className="flex items-center gap-4">
            <UserAvatar name={user.full_name} avatarUrl={user.avatar_url} size="lg" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
                Account Information
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Primary account details linked to your JobTrack workspace
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('edit-profile')}
            className="btn-secondary-depth self-start whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:self-auto dark:border-[#2B3447] dark:bg-[#1C2230] dark:text-slate-200 dark:hover:bg-[#242C3D]"
          >
            Edit Profile
          </button>
        </div>

        <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Full Name</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
              {user.full_name}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Email Address
            </dt>
            <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
              {user.email}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Authentication Methods
            </dt>
            <dd className="mt-1 text-sm text-slate-800 dark:text-slate-200">
              {user.has_password && user.google_connected
                ? 'Email & Password + Google OAuth'
                : user.google_connected
                  ? 'Google OAuth 2.0'
                  : 'Email & Password'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Account Created
            </dt>
            <dd className="mt-1 font-[var(--font-mono)] text-sm text-slate-800 tabular-nums dark:text-slate-200">
              {formatDisplayDate(user.created_at)}
            </dd>
          </div>
        </dl>
      </section>

      {/* Connected Google Account */}
      <section className="surface-card rounded-xl p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
              Connected Google Account
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Sign in seamlessly with Google OpenID Connect and keep your identity verified
            </p>
          </div>
          {user.google_connected && (
            <span className="inline-flex items-center rounded-md border border-emerald-200/80 bg-emerald-50/90 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/14 dark:text-emerald-300">
              Connected
            </span>
          )}
        </div>

        {user.google_connected ? (
          <div className="mt-5 flex flex-col gap-2 border-t border-slate-100 pt-4 text-sm sm:flex-row sm:items-center sm:justify-between dark:border-[#242B3A]">
            <div>
              <p className="font-medium text-slate-900 dark:text-[#F3F5F8]">
                {user.google_email || user.email}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Connected on{' '}
                <span className="tabular-nums">
                  {formatDisplayDate(user.google_connected_at || user.created_at)}
                </span>
              </p>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verified via Google OAuth 2.0
            </p>
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between dark:border-[#242B3A]">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No Google account is linked yet. Link your Google account to enable one-click
              Google Sign-In.
            </p>
            <div className="shrink-0">
              <GoogleAuthButton
                label="Connect Google Account"
                fullWidth={false}
                onSuccess={(updated) => {
                  onUserUpdated(updated);
                  onNotify(
                    'success',
                    'Google account linked',
                    `Connected ${updated.google_email || updated.email} to your JobTrack account.`
                  );
                }}
                onError={(msg) => onNotify('error', 'Google connection failed', msg)}
              />
            </div>
          </div>
        )}
      </section>

      {/* Theme Settings */}
      <section id="theme-settings" className="surface-card rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
          Theme Settings
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Choose your preferred interface appearance. Saved automatically in your browser.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`card-lift flex items-start justify-between rounded-xl border p-4 text-left transition-all ${
              theme === 'light'
                ? 'border-blue-600 bg-blue-50/50 dark:border-blue-500 dark:bg-blue-500/14'
                : 'border-slate-200/90 bg-white hover:bg-slate-50 dark:border-[#283042] dark:bg-[#10141C] dark:hover:bg-[#1A202D]'
            }`}
          >
            <div className="flex items-start gap-3">
              <Sun className="mt-0.5 h-5 w-5 text-blue-600 dark:text-blue-400" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-[#F3F5F8]">
                  Light Mode
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Soft white canvas with crisp white cards and royal blue accents
                </p>
              </div>
            </div>
            {theme === 'light' && (
              <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`card-lift flex items-start justify-between rounded-xl border p-4 text-left transition-all ${
              theme === 'dark'
                ? 'border-blue-600 bg-blue-50/50 dark:border-blue-500 dark:bg-blue-500/14'
                : 'border-slate-200/90 bg-white hover:bg-slate-50 dark:border-[#283042] dark:bg-[#10141C] dark:hover:bg-[#1A202D]'
            }`}
          >
            <div className="flex items-start gap-3">
              <Moon className="mt-0.5 h-5 w-5 text-blue-600 dark:text-blue-400" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-[#F3F5F8]">
                  Dark Mode
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Deep charcoal canvas with layered surfaces and comfortable contrast
                </p>
              </div>
            </div>
            {theme === 'dark' && (
              <Check className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
            )}
          </button>
        </div>
      </section>

      {/* Change Password */}
      <section className="surface-card rounded-xl p-6">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-slate-500 dark:text-slate-400" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
            {user.has_password ? 'Change Password' : 'Set Account Password'}
          </h2>
        </div>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {user.has_password
            ? 'Update the password used for email and password sign-in.'
            : 'Your account currently signs in with Google. Optionally add a password for email sign-in.'}
        </p>

        <form onSubmit={handlePasswordSubmit} noValidate className="mt-5 space-y-4">
          {user.has_password && (
            <div className="max-w-md">
              <label
                htmlFor="current-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Current Password
              </label>
              <input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  setPwErrors((prev) => ({ ...prev, current_password: '' }));
                }}
                className={inputClass('current_password')}
              />
              {pwErrors.current_password && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {pwErrors.current_password}
                </p>
              )}
            </div>
          )}

          <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                New Password
              </label>
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setPwErrors((prev) => ({ ...prev, new_password: '' }));
                }}
                placeholder="Minimum 8 characters"
                className={inputClass('new_password')}
              />
              {pwErrors.new_password && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {pwErrors.new_password}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="confirm-new-password"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Confirm New Password
              </label>
              <input
                id="confirm-new-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setPwErrors((prev) => ({ ...prev, confirm_password: '' }));
                }}
                placeholder="Re-enter new password"
                className={inputClass('confirm_password')}
              />
              {pwErrors.confirm_password && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {pwErrors.confirm_password}
                </p>
              )}
            </div>
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={savingPassword}
              className="btn-primary-depth whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {savingPassword
                ? 'Updating...'
                : user.has_password
                  ? 'Update Password'
                  : 'Create Password'}
            </button>
          </div>
        </form>
      </section>

      {/* Session & Danger Zone */}
      <section className="surface-card rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
          Session & Account Actions
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Sign out of this device or permanently delete your JobTrack account and data
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onLogout}
            className="btn-secondary-depth inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#2B3447] dark:bg-[#1C2230] dark:text-slate-200 dark:hover:bg-[#242C3D]"
          >
            <LogOut className="h-4 w-4" />
            <span>Log Out</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDeleteConfirmText('');
              setDeleteModalOpen(true);
            }}
            className="btn-secondary-depth inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-rose-200 bg-white px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:bg-[#1C2230] dark:text-rose-400 dark:hover:bg-rose-500/14"
          >
            <Trash2 className="h-4 w-4" />
            <span>Delete Account</span>
          </button>
        </div>
      </section>

      {/* Delete Account Confirmation Modal */}
      {deleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onClick={() => setDeleteModalOpen(false)}
        >
          <div
            className="surface-elevated panel-enter w-full max-w-md rounded-2xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3
                  id="delete-account-title"
                  className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]"
                >
                  Delete your JobTrack account?
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  This permanently deletes your account ({user.email}) and all saved job
                  applications and interview notes. This action cannot be undone.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#252D3E] dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              <label
                htmlFor="delete-confirm-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Type <span className="font-[var(--font-mono)] text-rose-600 dark:text-rose-400">DELETE</span> to confirm
              </label>
              <input
                id="delete-confirm-input"
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="mt-1.5 block w-full rounded-lg border border-slate-200/90 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none dark:border-[#2B3447] dark:bg-[#10141C] dark:text-[#F3F5F8]"
              />
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setDeleteModalOpen(false)}
                className="btn-secondary-depth whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#2B3447] dark:bg-[#222938] dark:text-slate-200 dark:hover:bg-[#2A3346]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingAccount || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                onClick={handleDeleteAccount}
                className="btn-primary-depth whitespace-nowrap rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-45"
              >
                {deletingAccount ? 'Deleting...' : 'Permanently Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
