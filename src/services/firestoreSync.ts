import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { JobApplication, UserProfile, UserSettings } from '../types/jobtrack';

const clamp = (value: string | null | undefined, maxLen: number): string =>
  (value || '').trim().slice(0, maxLen);

/** Never persist large base64 data URIs into Firestore documents (keeps docs compact). */
const sanitizeFirestoreAvatarUrl = (raw?: string | null): string => {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.startsWith('data:')) return '';
  return trimmed.slice(0, 512);
};

function getVerifiedUid(): string | null {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  return user.uid;
}

export async function syncUserProfileToFirestore(profile: UserProfile): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid) return;

  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let existsAlready = false;
  try {
    const snap = await getDoc(userRef);
    existsAlready = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const fullName = clamp(profile.full_name, 160);
  const safeName = fullName.length >= 2 ? fullName : 'CareerTrack User';
  const email = clamp(profile.email || auth.currentUser?.email, 160);
  const avatarUrl = sanitizeFirestoreAvatarUrl(profile.avatar_url);
  const phone = clamp(profile.phone, 48);
  const location = clamp(profile.location, 160);
  const headline = clamp(profile.headline, 200);
  const linkedinUrl = clamp(profile.linkedin_url, 512);
  const portfolioUrl = clamp(profile.portfolio_url, 512);
  const authProvider =
    profile.auth_provider === 'google' ||
    profile.auth_provider === 'email' ||
    profile.auth_provider === 'both'
      ? profile.auth_provider
      : 'google';
  const googleEmail = clamp(profile.google_email || auth.currentUser?.email, 160);

  if (!existsAlready) {
    try {
      await setDoc(userRef, {
        uid,
        email,
        fullName: safeName,
        avatarUrl,
        phone,
        location,
        headline,
        linkedinUrl,
        portfolioUrl,
        authProvider,
        googleConnected: Boolean(profile.google_connected),
        googleEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
    return;
  }

  try {
    await updateDoc(userRef, {
      fullName: safeName,
      email,
      avatarUrl,
      phone,
      location,
      headline,
      linkedinUrl,
      portfolioUrl,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function syncUserSettingsToFirestore(settings: UserSettings): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid) return;

  const settingsPath = `users/${uid}/settings/preferences`;
  const settingsRef = doc(db, 'users', uid, 'settings', 'preferences');

  let existsAlready = false;
  try {
    const snap = await getDoc(settingsRef);
    existsAlready = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, settingsPath);
  }

  const payload = {
    uid,
    targetRole: clamp(settings.target_role, 160) || 'Full-Stack Software Engineer',
    weeklyGoal: Math.min(100, Math.max(1, Math.round(settings.weekly_goal || 8))),
    defaultEmploymentType: settings.default_employment_type || 'Full-time',
    defaultSource: clamp(settings.default_source, 80) || 'LinkedIn',
    currencySymbol: clamp(settings.currency_symbol, 8) || '$',
    reminderDaysBefore: Math.min(30, Math.max(0, Math.round(settings.reminder_days_before ?? 2))),
    compactTable: Boolean(settings.compact_table),
    updatedAt: serverTimestamp(),
  };

  if (!existsAlready) {
    try {
      await setDoc(settingsRef, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, settingsPath);
    }
  } else {
    try {
      await updateDoc(settingsRef, {
        targetRole: payload.targetRole,
        weeklyGoal: payload.weeklyGoal,
        defaultEmploymentType: payload.defaultEmploymentType,
        defaultSource: payload.defaultSource,
        currencySymbol: payload.currencySymbol,
        reminderDaysBefore: payload.reminderDaysBefore,
        compactTable: payload.compactTable,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, settingsPath);
    }
  }
}

export async function syncApplicationToFirestore(application: JobApplication): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid) return;

  const docId = `app_${application.id}`;
  const appPath = `users/${uid}/applications/${docId}`;
  const appRef = doc(db, 'users', uid, 'applications', docId);

  let existsAlready = false;
  try {
    const snap = await getDoc(appRef);
    existsAlready = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, appPath);
  }

  const fields = {
    companyName: clamp(application.company_name, 160) || 'Company',
    jobTitle: clamp(application.job_title, 160) || 'Role',
    description: clamp(application.description, 5000),
    location: clamp(application.location, 160),
    employmentType: application.employment_type || 'Full-time',
    salaryRange: clamp(application.salary_range, 120),
    jobUrl: clamp(application.job_url, 512),
    applicationSource: clamp(application.application_source, 80),
    applicationDate: clamp(application.application_date, 20),
    interviewDate: clamp(application.interview_date, 20),
    status: application.status,
    notes: clamp(application.notes, 5000),
  };

  if (!existsAlready) {
    try {
      await setDoc(appRef, {
        uid,
        localId: application.id,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, appPath);
    }
  } else {
    try {
      await updateDoc(appRef, {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, appPath);
    }
  }
}

export async function deleteApplicationFromFirestore(applicationId: number): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid) return;

  const docId = `app_${applicationId}`;
  const appPath = `users/${uid}/applications/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'applications', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, appPath);
  }
}

export async function deleteAllUserFirestoreData(): Promise<void> {
  const uid = getVerifiedUid();
  if (!uid) return;

  const appsPath = `users/${uid}/applications`;
  try {
    const appsQuery = query(
      collection(db, 'users', uid, 'applications'),
      where('uid', '==', uid),
      limit(200)
    );
    const snap = await getDocs(appsQuery);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, appsPath);
  }

  try {
    await deleteDoc(doc(db, 'users', uid, 'settings', 'preferences'));
  } catch {
    // Settings doc may not have been created yet
  }

  const userPath = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }
}
