import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { jobTrackApi } from '../api/client';
import { auth, googleProvider } from '../firebase';
import { syncUserProfileToFirestore } from '../services/firestoreSync';
import type { UserProfile } from '../types/jobtrack';

interface GoogleAuthButtonProps {
  label?: string;
  fullWidth?: boolean;
  seedSampleData?: boolean;
  onSuccess: (user: UserProfile, isNewUser?: boolean) => void;
  onError: (message: string) => void;
}

export function GoogleAuthButton({
  label = 'Continue with Google',
  fullWidth = true,
  seedSampleData = false,
  onSuccess,
  onError,
}: GoogleAuthButtonProps) {
  const [connecting, setConnecting] = useState(false);

  const handleClick = async () => {
    setConnecting(true);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      const idToken = await credential.user.getIdToken();
      const verifiedUser = await jobTrackApi.authenticateWithFirebaseGoogle(
        idToken,
        seedSampleData
      );

      // Sync verified user profile to Cloud Firestore (non-blocking if offline)
      try {
        await syncUserProfileToFirestore(verifiedUser);
      } catch (syncErr) {
        console.error('Firestore profile sync warning:', syncErr);
      }

      setConnecting(false);
      onSuccess(verifiedUser, Boolean(verifiedUser.is_new_user));
    } catch (err: unknown) {
      setConnecting(false);
      const firebaseCode =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';

      if (
        firebaseCode === 'auth/popup-closed-by-user' ||
        firebaseCode === 'auth/cancelled-popup-request'
      ) {
        return;
      }

      if (firebaseCode === 'auth/popup-blocked') {
        onError('Popups were blocked by your browser. Please allow popups and try again.');
        return;
      }

      onError(
        err instanceof Error
          ? err.message
          : 'Could not complete Google Sign-In. Please try again.'
      );
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={connecting}
      className={`btn-secondary-depth inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60 dark:border-[#2B3447] dark:bg-[#1A202D] dark:text-[#F3F5F8] dark:hover:bg-[#222A3B] ${
        fullWidth ? 'w-full' : ''
      }`}
    >
      <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
        />
        <path
          fill="#34A853"
          d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
        />
        <path
          fill="#FBBC05"
          d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
        />
        <path
          fill="#EA4335"
          d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
        />
      </svg>
      <span>{connecting ? 'Connecting to Google...' : label}</span>
    </button>
  );
}
