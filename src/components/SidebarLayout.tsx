import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  BarChart3,
  Briefcase,
  CalendarClock,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  PlusCircle,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import type { NavPage, UserProfile } from '../types/jobtrack';
import { ProfileDropdown } from './ProfileDropdown';
import { UserAvatar } from './UserAvatar';

interface SidebarLayoutProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  onStartNewApplication: () => void;
  onLogout: () => void;
  isEditingApplication: boolean;
  user: UserProfile;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavPage;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'applications', label: 'My Applications', icon: Briefcase },
  { id: 'add-application', label: 'Add Application', icon: PlusCircle },
  { id: 'interviews', label: 'Interview Tracker', icon: CalendarClock },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const EXTRA_PAGE_TITLES: Partial<Record<NavPage, string>> = {
  profile: 'My Profile',
  'edit-profile': 'Edit Profile',
  'account-settings': 'Account Settings',
};

export function SidebarLayout({
  activePage,
  onNavigate,
  onStartNewApplication,
  onLogout,
  isEditingApplication,
  user,
  children,
}: SidebarLayoutProps) {
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const pageTitle =
    activePage === 'add-application'
      ? isEditingApplication
        ? 'Edit Application'
        : 'Add Application'
      : EXTRA_PAGE_TITLES[activePage] ||
        NAV_ITEMS.find((item) => item.id === activePage)?.label ||
        'Dashboard';

  const handleSelectNav = (page: NavPage) => {
    if (page === 'add-application') {
      onStartNewApplication();
    } else {
      onNavigate(page);
    }
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white transition-colors duration-200 dark:bg-[#11151E]">
      <div className="flex h-16 items-center justify-between border-b border-slate-200/80 px-5 dark:border-[#222836]">
        <button
          type="button"
          onClick={() => handleSelectNav('dashboard')}
          className="group flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-blue-600"
        >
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
          <span className="font-[var(--font-display)] text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-[#F3F5F8]">
            JobTrack
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden dark:text-slate-400 dark:hover:bg-[#1C2230] dark:hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="Primary" className="flex-1 space-y-1 px-3 py-5">
        <p className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
          Workspace
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-blue-600 ${
                isActive
                  ? 'bg-blue-50/90 text-blue-700 shadow-[inset_0_0_0_1px_rgba(37,99,235,0.14)] dark:bg-blue-500/14 dark:text-blue-300 dark:shadow-[inset_0_0_0_1px_rgba(59,130,246,0.22)]'
                  : 'text-slate-600 hover:bg-slate-100/75 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1A202D] dark:hover:text-[#F3F5F8]'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 transition-colors ${
                  isActive
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Theme Toggle & Profile Footer */}
      <div className="space-y-3 border-t border-slate-200/80 p-4 dark:border-[#222836]">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="btn-secondary-depth flex w-full items-center justify-between rounded-lg border border-slate-200/90 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-white dark:border-[#283042] dark:bg-[#161B25] dark:text-slate-200 dark:hover:bg-[#1C2230]"
        >
          <span className="flex items-center gap-2">
            {theme === 'dark' ? (
              <Moon className="h-3.5 w-3.5 text-blue-400" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-blue-600" />
            )}
            <span>{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</span>
          </span>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">Switch</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectNav('profile')}
          className="flex w-full items-center gap-3 rounded-xl border border-transparent p-2 text-left transition-all hover:border-slate-200/80 hover:bg-slate-50/80 focus-visible:outline-2 focus-visible:outline-blue-600 dark:hover:border-[#242B3A] dark:hover:bg-[#161B25]"
        >
          <UserAvatar name={user.full_name} avatarUrl={user.avatar_url} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-[#F3F5F8]">
              {user.full_name}
            </p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {user.headline || user.email}
            </p>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-slate-900 transition-colors duration-200 lg:flex dark:bg-[#0D1017] dark:text-[#F3F5F8]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 lg:border-r lg:border-slate-200/80 dark:lg:border-[#222836]">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="drawer-enter fixed inset-y-0 left-0 z-50 w-64 border-r border-slate-200/80 bg-white shadow-2xl dark:border-[#242B3A] dark:bg-[#11151E]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md transition-colors duration-200 sm:px-6 lg:px-8 dark:border-[#222836] dark:bg-[#11151E]/85">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden dark:text-slate-300 dark:hover:bg-[#1C2230] dark:hover:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-400 sm:inline dark:text-slate-500">
                JobTrack
              </span>
              <span
                className="hidden text-slate-300 sm:inline dark:text-slate-700"
                aria-hidden="true"
              >
                /
              </span>
              <span className="truncate font-semibold text-slate-900 dark:text-[#F3F5F8]">
                {pageTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activePage !== 'add-application' && (
              <button
                type="button"
                onClick={onStartNewApplication}
                className="btn-primary-depth inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:text-sm"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Add Application</span>
                <span className="sm:hidden">Add</span>
              </button>
            )}
            <ProfileDropdown user={user} onNavigate={onNavigate} onLogout={onLogout} />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div key={activePage} className="page-enter">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
