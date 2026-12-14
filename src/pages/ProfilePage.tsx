import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { ExternalLink, Pencil, Save, Trash2, Upload } from 'lucide-react';
import { ApiError, jobTrackApi } from '../api/client';
import { UserAvatar } from '../components/UserAvatar';
import { syncUserProfileToFirestore } from '../services/firestoreSync';
import type { NavPage, ProfileUpdateInput, UserProfile } from '../types/jobtrack';
import { formatDisplayDate, getSafeExternalUrl } from '../types/jobtrack';

interface ProfilePageProps {
  user: UserProfile;
  mode: 'view' | 'edit';
  onModeChange: (page: NavPage) => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const MAX_IMAGE_BYTES = 1_500_000;

export function ProfilePage({
  user,
  mode,
  onModeChange,
  onProfileUpdated,
  onNotify,
}: ProfilePageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [form, setForm] = useState<ProfileUpdateInput>({
    full_name: user.full_name,
    email: user.email,
    avatar_url: user.avatar_url || '',
    phone: user.phone || '',
    location: user.location || '',
    headline: user.headline || '',
    linkedin_url: user.linkedin_url || '',
    portfolio_url: user.portfolio_url || '',
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  useEffect(() => {
    setForm({
      full_name: user.full_name,
      email: user.email,
      avatar_url: user.avatar_url || '',
      phone: user.phone || '',
      location: user.location || '',
      headline: user.headline || '',
      linkedin_url: user.linkedin_url || '',
      portfolio_url: user.portfolio_url || '',
    });
    setFieldErrors({});
  }, [user, mode]);

  const updateField = <K extends keyof ProfileUpdateInput>(
    field: K,
    value: ProfileUpdateInput[K]
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleImageUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFieldErrors((prev) => ({
        ...prev,
        avatar_url: 'Please select a PNG, JPEG, or WebP image.',
      }));
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setFieldErrors((prev) => ({
        ...prev,
        avatar_url: 'Profile photo must be 1.5 MB or smaller.',
      }));
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      setUploadingPhoto(true);
      try {
        const uploaded = await jobTrackApi.uploadProfileAvatar(reader.result);
        updateField('avatar_url', uploaded.avatar_url);
        onProfileUpdated(uploaded.user);
        try {
          await syncUserProfileToFirestore(uploaded.user);
        } catch (syncErr) {
          console.error('Firestore avatar sync warning:', syncErr);
        }
        onNotify('success', 'Photo uploaded', 'Your new profile picture has been saved.');
      } catch (err) {
        if (err instanceof ApiError) {
          setFieldErrors((prev) => ({ ...prev, ...err.fieldErrors }));
        }
        onNotify(
          'error',
          'Upload failed',
          err instanceof Error ? err.message : 'Unable to upload profile picture.'
        );
      } finally {
        setUploadingPhoto(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const validateForm = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    if (form.full_name.trim().length < 2) {
      errors.full_name = 'Full name must be at least 2 characters.';
    }
    const emailValue = (form.email || '').trim().toLowerCase();
    if (!user.google_connected && (!emailValue || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue))) {
      errors.email = 'Enter a valid email address.';
    }
    if (form.phone.trim() && !/^[+\d\s().-]{7,48}$/.test(form.phone.trim())) {
      errors.phone = 'Enter a valid phone number.';
    }
    if (form.linkedin_url.trim() && !getSafeExternalUrl(form.linkedin_url)) {
      errors.linkedin_url = 'Enter a valid URL starting with http:// or https://.';
    }
    if (form.portfolio_url.trim() && !getSafeExternalUrl(form.portfolio_url)) {
      errors.portfolio_url = 'Enter a valid URL starting with http:// or https://.';
    }
    if (
      form.avatar_url.trim() &&
      !form.avatar_url.startsWith('/api/uploads/avatars/') &&
      !form.avatar_url.startsWith('data:image/') &&
      !getSafeExternalUrl(form.avatar_url)
    ) {
      errors.avatar_url = 'Enter a valid image URL starting with http:// or https://.';
    }
    return errors;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSaving(true);
    try {
      const updated = await jobTrackApi.updateProfile({
        full_name: form.full_name.trim(),
        email: user.google_connected ? user.email : (form.email || user.email).trim().toLowerCase(),
        avatar_url: form.avatar_url.trim(),
        phone: form.phone.trim(),
        location: form.location.trim(),
        headline: form.headline.trim(),
        linkedin_url: form.linkedin_url.trim(),
        portfolio_url: form.portfolio_url.trim(),
      });
      try {
        await syncUserProfileToFirestore(updated);
      } catch (syncErr) {
        console.error('Firestore profile sync warning:', syncErr);
      }
      onProfileUpdated(updated);
      onNotify(
        'success',
        'Profile updated',
        'Your profile details have been saved across JobTrack.'
      );
      onModeChange('profile');
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fieldErrors);
      }
      onNotify(
        'error',
        'Profile update failed',
        err instanceof Error ? err.message : 'Unable to save profile changes.'
      );
    } finally {
      setSaving(false);
    }
  };

  const safeLinkedin = getSafeExternalUrl(user.linkedin_url);
  const safePortfolio = getSafeExternalUrl(user.portfolio_url);

  const inputClass = (field: string) =>
    `mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/15 dark:bg-[#10141C] dark:text-[#F3F5F8] dark:placeholder:text-slate-500 ${
      fieldErrors[field]
        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15 dark:border-rose-500/70'
        : 'border-slate-200/90 focus:border-blue-500 dark:border-[#262E3F]'
    }`;

  if (mode === 'view') {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F3F5F8]">
              My Profile
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Your candidate identity and professional links used across JobTrack.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onModeChange('edit-profile')}
            className="btn-primary-depth inline-flex items-center gap-2 self-start whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 sm:self-auto"
          >
            <Pencil className="h-4 w-4" />
            <span>Edit Profile</span>
          </button>
        </div>

        <section className="surface-card rounded-xl p-6">
          <div className="flex flex-col gap-5 border-b border-slate-100 pb-6 sm:flex-row sm:items-center dark:border-[#242B3A]">
            <UserAvatar name={user.full_name} avatarUrl={user.avatar_url} size="xl" />
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-bold text-slate-900 dark:text-[#F3F5F8]">
                {user.full_name}
              </h2>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                {user.headline || 'Add a professional headline to summarize your target role'}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                {user.email}
                {user.location ? ` · ${user.location}` : ''}
                {' · '}
                Joined <span className="tabular-nums">{formatDisplayDate(user.created_at)}</span>
              </p>
            </div>
          </div>

          <dl className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2">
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
                Phone Number
              </dt>
              <dd className="mt-1 font-[var(--font-mono)] text-sm text-slate-900 tabular-nums dark:text-slate-100">
                {user.phone || 'Not added'}
              </dd>
            </div>

            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Location</dt>
              <dd className="mt-1 text-sm text-slate-900 dark:text-slate-100">
                {user.location || 'Not added'}
              </dd>
            </div>

            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Connected Google Account
              </dt>
              <dd className="mt-1 text-sm text-slate-900 dark:text-slate-100">
                {user.google_connected ? (
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">
                    Connected · {user.google_email || user.email}
                  </span>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">Not connected</span>
                )}
              </dd>
            </div>

            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                LinkedIn Profile
              </dt>
              <dd className="mt-1 text-sm">
                {safeLinkedin ? (
                  <a
                    href={safeLinkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    <span className="truncate">{safeLinkedin}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">Not added</span>
                )}
              </dd>
            </div>

            <div>
              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Portfolio Website
              </dt>
              <dd className="mt-1 text-sm">
                {safePortfolio ? (
                  <a
                    href={safePortfolio}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    <span className="truncate">{safePortfolio}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">Not added</span>
                )}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F3F5F8]">
          Edit Profile
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Update your profile picture, contact information, and professional links.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="surface-card rounded-xl">
        {/* Profile Picture Editor */}
        <div className="border-b border-slate-200/80 p-6 dark:border-[#242B3A]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F3F5F8]">
            Profile Picture
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Upload a PNG, JPG, or WebP photo (max 1.5 MB) or paste an image URL
          </p>

          <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
            <UserAvatar name={form.full_name || user.full_name} avatarUrl={form.avatar_url} size="xl" />
            <div className="flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-secondary-depth inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#2B3447] dark:bg-[#1C2230] dark:text-slate-200 dark:hover:bg-[#242C3D]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
                </button>
                {form.avatar_url && (
                  <button
                    type="button"
                    onClick={() => updateField('avatar_url', '')}
                    className="btn-secondary-depth inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:bg-[#1C2230] dark:text-rose-400 dark:hover:bg-rose-500/14"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>

              <div>
                <label
                  htmlFor="profile-avatar-url"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400"
                >
                  Or Image URL
                </label>
                <input
                  id="profile-avatar-url"
                  type="url"
                  value={
                    form.avatar_url.startsWith('data:image/') ||
                    form.avatar_url.startsWith('/api/uploads/avatars/')
                      ? ''
                      : form.avatar_url
                  }
                  onChange={(e) => updateField('avatar_url', e.target.value)}
                  placeholder="https://example.com/photo.jpg"
                  className={inputClass('avatar_url')}
                />
                {fieldErrors.avatar_url && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {fieldErrors.avatar_url}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Profile Fields */}
        <div className="p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Personal & Professional Information
          </h2>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-full-name"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Full Name <span className="text-rose-600">*</span>
              </label>
              <input
                id="profile-full-name"
                type="text"
                required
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
                htmlFor="profile-email"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Email Address {!user.google_connected && <span className="text-rose-600">*</span>}
              </label>
              <input
                id="profile-email"
                type="email"
                value={form.email || ''}
                disabled={user.google_connected}
                onChange={(e) => updateField('email', e.target.value)}
                className={`${inputClass('email')} ${
                  user.google_connected
                    ? 'cursor-not-allowed bg-slate-50 text-slate-500 dark:bg-[#131822] dark:text-slate-400'
                    : ''
                }`}
              />
              {user.google_connected ? (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Managed by your connected Google account.
                </p>
              ) : (
                fieldErrors.email && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {fieldErrors.email}
                  </p>
                )
              )}
            </div>

            <div>
              <label
                htmlFor="profile-phone"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Phone Number
              </label>
              <input
                id="profile-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => updateField('phone', e.target.value)}
                placeholder="+1 (415) 555-0192"
                className={inputClass('phone')}
              />
              {fieldErrors.phone && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.phone}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-location"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Location
              </label>
              <input
                id="profile-location"
                type="text"
                value={form.location}
                onChange={(e) => updateField('location', e.target.value)}
                placeholder="San Francisco, CA"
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
                htmlFor="profile-headline"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Professional Headline
              </label>
              <input
                id="profile-headline"
                type="text"
                value={form.headline}
                onChange={(e) => updateField('headline', e.target.value)}
                placeholder="Senior Full-Stack Engineer · React & Python"
                className={inputClass('headline')}
              />
              {fieldErrors.headline && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.headline}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-linkedin"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                LinkedIn Profile URL
              </label>
              <input
                id="profile-linkedin"
                type="url"
                value={form.linkedin_url}
                onChange={(e) => updateField('linkedin_url', e.target.value)}
                placeholder="https://linkedin.com/in/your-handle"
                className={inputClass('linkedin_url')}
              />
              {fieldErrors.linkedin_url && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {fieldErrors.linkedin_url}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-portfolio"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Portfolio URL
              </label>
              <input
                id="profile-portfolio"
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
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 rounded-b-xl border-t border-slate-200/80 bg-slate-50/75 px-6 py-4 dark:border-[#242B3A] dark:bg-[#121620]">
          <button
            type="button"
            disabled={saving}
            onClick={() => onModeChange('profile')}
            className="btn-secondary-depth whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#2B3447] dark:bg-[#1C2230] dark:text-slate-200 dark:hover:bg-[#242C3D]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="btn-primary-depth inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
