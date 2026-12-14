/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { signOut } from 'firebase/auth';
import { jobTrackApi } from './api/client';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SidebarLayout } from './components/SidebarLayout';
import { ToastContainer } from './components/ToastContainer';
import { ThemeProvider } from './context/ThemeContext';
import { auth } from './firebase';
import { AccountSettingsPage } from './pages/AccountSettingsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ApplicationFormPage } from './pages/ApplicationFormPage';
import { ApplicationsPage } from './pages/ApplicationsPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { InterviewsPage } from './pages/InterviewsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import {
  deleteAllUserFirestoreData,
  syncApplicationToFirestore,
  syncUserProfileToFirestore,
  syncUserSettingsToFirestore,
} from './services/firestoreSync';
import type {
  JobApplication,
  NavPage,
  ToastMessage,
  UserProfile,
  UserSettings,
} from './types/jobtrack';

function JobTrackShell() {
  const [authChecking, setAuthChecking] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [userSettings, setUserSettings] = useState<UserSettings | null>(null);

  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [editingApplication, setEditingApplication] = useState<JobApplication | null>(
    null
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastIdRef = useRef(1);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = toastIdRef.current++;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4200);
    },
    []
  );

  const loadSettingsForCurrentUser = useCallback(async () => {
    try {
      const settings = await jobTrackApi.getSettings();
      setUserSettings(settings);
    } catch {
      setUserSettings(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    jobTrackApi
      .getAuthStatus()
      .then(async (status) => {
        if (!active) return;
        if (status.authenticated && status.user) {
          setCurrentUser(status.user);
          await loadSettingsForCurrentUser();
        } else {
          setCurrentUser(null);
        }
      })
      .catch(() => {
        if (active) setCurrentUser(null);
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, [loadSettingsForCurrentUser]);

  const bumpData = useCallback(() => {
    setRefreshKey((prev) => prev + 1);
  }, []);

  const handleAuthenticated = useCallback(
    async (user: UserProfile, isNewSignup: boolean) => {
      setCurrentUser(user);
      setActivePage('dashboard');
      setEditingApplication(null);
      await loadSettingsForCurrentUser();
      bumpData();
      notify(
        'success',
        isNewSignup ? 'Welcome to JobTrack' : 'Signed in',
        `Signed in as ${user.full_name}.`
      );
    },
    [bumpData, loadSettingsForCurrentUser, notify]
  );

  const handleLogout = useCallback(async () => {
    try {
      await jobTrackApi.logout();
    } catch {
      // Clear local session state even if cookie was already expired
    }
    try {
      await signOut(auth);
    } catch {
      // Ignore if not signed into Firebase Auth
    }
    setCurrentUser(null);
    setUserSettings(null);
    setEditingApplication(null);
    setActivePage('dashboard');
    notify('info', 'Signed out', 'You have been logged out of JobTrack.');
  }, [notify]);

  const handleAccountDeleted = useCallback(async () => {
    try {
      await deleteAllUserFirestoreData();
    } catch (syncErr) {
      console.error('Firestore cleanup warning:', syncErr);
    }
    try {
      await signOut(auth);
    } catch {
      // Ignore if not signed into Firebase Auth
    }
    setCurrentUser(null);
    setUserSettings(null);
    setEditingApplication(null);
    setActivePage('dashboard');
    notify(
      'info',
      'Account deleted',
      'Your account and associated job applications have been removed.'
    );
  }, [notify]);

  const handleProfileUpdated = useCallback((updated: UserProfile) => {
    setCurrentUser(updated);
    setUserSettings((prev) =>
      prev
        ? {
            ...prev,
            full_name: updated.full_name,
            email: updated.email,
            target_role: updated.headline || prev.target_role,
            location: updated.location,
            portfolio_url: updated.portfolio_url,
          }
        : prev
    );
    void syncUserProfileToFirestore(updated).catch((err) => {
      console.error('Firestore profile sync warning:', err);
    });
  }, []);

  const handleSettingsSaved = useCallback((updated: UserSettings) => {
    setUserSettings(updated);
    setCurrentUser((prev) =>
      prev
        ? {
            ...prev,
            full_name: updated.full_name,
            headline: updated.target_role,
            location: updated.location,
            portfolio_url: updated.portfolio_url,
          }
        : prev
    );
    void syncUserSettingsToFirestore(updated).catch((err) => {
      console.error('Firestore settings sync warning:', err);
    });
  }, []);

  const handleNavigate = useCallback((page: NavPage) => {
    if (page !== 'add-application') {
      setEditingApplication(null);
    }
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleStartNewApplication = useCallback(() => {
    setEditingApplication(null);
    setActivePage('add-application');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleEditApplication = useCallback((app: JobApplication) => {
    setEditingApplication(app);
    setActivePage('add-application');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleEditApplicationById = useCallback(
    async (id: number) => {
      try {
        const record = await jobTrackApi.getApplication(id);
        setEditingApplication(record);
        setActivePage('add-application');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        notify(
          'error',
          'Could not open application',
          err instanceof Error ? err.message : 'Record not found.'
        );
      }
    },
    [notify]
  );

  const handleApplicationSaved = useCallback(
    (saved: JobApplication, isEdit: boolean) => {
      setEditingApplication(null);
      bumpData();
      setActivePage('applications');
      void syncApplicationToFirestore(saved).catch((err) => {
        console.error('Firestore application sync warning:', err);
      });
      notify(
        'success',
        isEdit ? 'Application updated' : 'Application added',
        `${saved.company_name} – ${saved.job_title} has been saved.`
      );
    },
    [bumpData, notify]
  );

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F9FC] dark:bg-[#0D1017]">
        <div className="space-y-3 text-center">
          <div className="btn-primary-depth mx-auto h-9 w-9 animate-pulse rounded-lg bg-blue-600" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Loading JobTrack...
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <AuthPage onAuthenticated={handleAuthenticated} onNotify={notify} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <SidebarLayout
        activePage={activePage}
        onNavigate={handleNavigate}
        onStartNewApplication={handleStartNewApplication}
        onLogout={handleLogout}
        isEditingApplication={Boolean(editingApplication)}
        user={currentUser}
      >
        {activePage === 'dashboard' && (
          <DashboardPage
            refreshKey={refreshKey}
            onNavigate={handleNavigate}
            onStartNewApplication={handleStartNewApplication}
            onEditApplication={handleEditApplication}
          />
        )}

        {activePage === 'applications' && (
          <ApplicationsPage
            refreshKey={refreshKey}
            compactTable={Boolean(userSettings?.compact_table)}
            onStartNewApplication={handleStartNewApplication}
            onEditApplication={handleEditApplication}
            onDataMutated={bumpData}
            onNotify={notify}
          />
        )}

        {activePage === 'add-application' && (
          <ApplicationFormPage
            editingApplication={editingApplication}
            userSettings={userSettings}
            onCancel={() => {
              setEditingApplication(null);
              setActivePage('applications');
            }}
            onSaved={handleApplicationSaved}
            onNotify={notify}
          />
        )}

        {activePage === 'interviews' && (
          <InterviewsPage
            refreshKey={refreshKey}
            onStartNewApplication={handleStartNewApplication}
            onEditApplicationById={handleEditApplicationById}
            onDataMutated={bumpData}
            onNotify={notify}
          />
        )}

        {activePage === 'analytics' && <AnalyticsPage refreshKey={refreshKey} />}

        {activePage === 'settings' && (
          <SettingsPage
            user={currentUser}
            settings={userSettings}
            onSettingsSaved={handleSettingsSaved}
            onNavigate={handleNavigate}
            onDataMutated={bumpData}
            onNotify={notify}
          />
        )}

        {(activePage === 'profile' || activePage === 'edit-profile') && (
          <ProfilePage
            user={currentUser}
            mode={activePage === 'edit-profile' ? 'edit' : 'view'}
            onModeChange={handleNavigate}
            onProfileUpdated={handleProfileUpdated}
            onNotify={notify}
          />
        )}

        {activePage === 'account-settings' && (
          <AccountSettingsPage
            user={currentUser}
            onUserUpdated={handleProfileUpdated}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
            onAccountDeleted={handleAccountDeleted}
            onNotify={notify}
          />
        )}
      </SidebarLayout>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <JobTrackShell />
      </ThemeProvider>
    </ErrorBoundary>
  );
}
