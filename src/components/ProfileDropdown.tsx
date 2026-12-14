import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  LogOut,
  Moon,
  Pencil,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import type { NavPage, UserProfile } from '../types/jobtrack';
import { UserAvatar } from './UserAvatar';

interface ProfileDropdownProps {
  user: UserProfile;
  onNavigate: (page: NavPage) => void;
  onLogout: () => void;
}

export function ProfileDropdown({ user, onNavigate, onLogout }: ProfileDropdownProps) {
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelect = (page: NavPage) => {
    setOpen(false);
    onNavigate(page);
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="btn-secondary-depth flex items-center gap-2.5 rounded-lg border border-slate-200/90 bg-white py-1.5 pr-2.5 pl-1.5 text-left hover:bg-slate-50/90 focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-[#283042] dark:bg-[#161B25] dark:hover:bg-[#1C2230]"
      >
        <UserAvatar name={user.full_name} avatarUrl={user.avatar_url} size="sm" />
        <div className="hidden max-w-[140px] sm:block">
          <p className="truncate text-xs font-semibold text-slate-900 dark:text-[#F3F5F8]">
            {user.full_name}
          </p>
          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
            {user.email}
          </p>
        </div>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="surface-elevated panel-enter absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-xl"
        >
          {/* User Identity Header */}
          <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-[#262E3F]">
            <UserAvatar name={user.full_name} avatarUrl={user.avatar_url} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-[#F3F5F8]">
                {user.full_name}
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {user.email}
              </p>
            </div>
          </div>

          {/* Menu Items */}
          <div className="p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => handleSelect('profile')}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-[#252D3E] dark:hover:text-white"
            >
              <User className="h-4 w-4 text-slate-400" />
              <span>My Profile</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => handleSelect('edit-profile')}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-[#252D3E] dark:hover:text-white"
            >
              <Pencil className="h-4 w-4 text-slate-400" />
              <span>Edit Profile</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => handleSelect('account-settings')}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-[#252D3E] dark:hover:text-white"
            >
              <ShieldCheck className="h-4 w-4 text-slate-400" />
              <span>Account Settings</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-[#252D3E] dark:hover:text-white"
            >
              <span className="flex items-center gap-2.5">
                {theme === 'dark' ? (
                  <Moon className="h-4 w-4 text-blue-400" />
                ) : (
                  <Sun className="h-4 w-4 text-blue-600" />
                )}
                <span>Light/Dark Mode</span>
              </span>
              <span
                className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  theme === 'dark' ? 'bg-blue-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                    theme === 'dark' ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>
          </div>

          <div className="border-t border-slate-100 p-1.5 dark:border-[#262E3F]">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/12"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
