import React from 'react';
import {
  AlertCircle,
  BookOpen,
  BookOpenCheck,
  Cloud,
  CloudOff,
  Gamepad2,
  GraduationCap,
  LogIn,
  RefreshCw,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { AtmosphericAudioPanel } from './AtmosphericAudioPanel';
import { PWAInstallButton } from './PWAInstallButton';
import { useLearnerAuth } from '../contexts/LearnerAuthContext';

export type ActiveView =
  | 'home'
  | 'arcade'
  | 'abhyasa'
  | 'leaderboard'
  | 'map'
  | 'speak'
  | 'daily'
  | 'game'
  | 'wordbook'
  | 'stars'
  | 'admin-audio';

interface HeaderProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  navLabels?: Partial<Record<'arcade' | 'abhyasa' | 'leaderboard' | 'wordbook' | 'stars', string>>;
}

const AVATAR_EMBLEMS = ['🐸', '🪷', '☀️', '🦚', '🐘', '🌙', '⭐', '📚'];

const PRIMARY_NAV_TABS: {
  id: 'arcade' | 'abhyasa' | 'leaderboard' | 'wordbook' | 'stars';
  label: string;
  ariaLabel: string;
  Icon: React.FC<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'arcade', label: 'Arcade', ariaLabel: 'Arcade Games', Icon: Gamepad2 },
  { id: 'abhyasa', label: 'अभ्यासः', ariaLabel: 'अभ्यासः Exercises', Icon: BookOpenCheck },
  { id: 'leaderboard', label: 'Ranks', ariaLabel: 'Leaderboard and Ranks', Icon: Trophy },
  { id: 'wordbook', label: 'Words', ariaLabel: 'Picture Wordbook', Icon: BookOpen },
  { id: 'stars', label: 'Study', ariaLabel: 'Study Progress and Passport', Icon: GraduationCap },
];

export const Header: React.FC<HeaderProps> = ({ activeView, onNavigate, navLabels }) => {
  const {
    firebaseUser,
    profile,
    syncStatus,
    syncError,
    lastSyncedAtIso,
    needsOnboarding,
    needsEmailVerification,
    openAuthModal,
    refreshLearnerData,
  } = useLearnerAuth();
  const isArcadeActive = activeView === 'arcade' || activeView === 'game' || activeView === 'speak';

  const syncTitle =
    syncStatus === 'syncing'
      ? 'Syncing progress to cloud…'
      : syncStatus === 'synced'
        ? `Cloud synced${lastSyncedAtIso ? ` · ${new Date(lastSyncedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`
        : syncStatus === 'offline'
          ? 'Offline — changes will sync automatically when reconnected'
          : syncStatus === 'error'
            ? syncError || 'Cloud sync paused — tap to retry'
            : 'Cloud sync ready';

  return (
    <>
      {/* Clean Compact Top Header — Brand Wordmark + Essential Utility Controls Only (Zero Hamburger / Zero Duplicate Nav) */}
      <header className="sticky top-0 z-40 apple-chrome border-b border-slate-900/[0.08] dark:border-white/[0.11] pt-safe">
        <div className="max-w-6xl mx-auto px-3 sm:px-5 lg:px-6 h-[46px] md:h-[52px] flex items-center justify-between gap-2">
          {/* Brand Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            aria-label="ShabdaFun Home"
            className="font-display text-[18px] sm:text-xl md:text-[22px] font-extrabold tracking-tight text-[#007AFF] dark:text-[#0A84FF] hover:opacity-85 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 min-h-[40px] px-0.5 flex items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#007AFF] rounded-lg cursor-pointer"
          >
            ShabdaFun
          </button>

          {/* Compact Utility Controls: Install App + Sound/Appearance + Sync Indicator + Learner Account + Daily Challenge */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton />
            <AtmosphericAudioPanel />

            {firebaseUser && profile && (
              <button
                type="button"
                onClick={() => void refreshLearnerData()}
                aria-label={syncTitle}
                title={syncTitle}
                className={`inline-flex items-center justify-center gap-1 min-w-[34px] min-h-[38px] px-2 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                  syncStatus === 'error'
                    ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300'
                    : syncStatus === 'offline'
                      ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35 text-amber-700 dark:text-amber-300'
                      : syncStatus === 'syncing'
                        ? 'bg-sky-50 dark:bg-sky-500/15 border-sky-200 dark:border-sky-500/35 text-[#007AFF] dark:text-[#0A84FF]'
                        : 'bg-emerald-50/80 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {syncStatus === 'syncing' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : syncStatus === 'offline' ? (
                  <CloudOff className="w-3.5 h-3.5 shrink-0" />
                ) : syncStatus === 'error' ? (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Cloud className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden md:inline">
                  {syncStatus === 'syncing'
                    ? 'Syncing'
                    : syncStatus === 'offline'
                      ? 'Offline'
                      : syncStatus === 'error'
                        ? 'Retry'
                        : 'Synced'}
                </span>
              </button>
            )}

            {firebaseUser ? (
              <button
                type="button"
                onClick={() =>
                  openAuthModal(needsOnboarding ? 'onboarding' : 'settings')
                }
                aria-label="Learner account settings"
                title={profile?.nickname ? `${profile.nickname} — Account & Sign Out` : 'Learner account settings'}
                className="relative inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] max-w-[130px] px-2 sm:px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-slate-200 dark:hover:bg-[#3A3A3C] active:scale-[0.97] border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-zinc-100 text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
              >
                <span className="text-sm leading-none shrink-0" aria-hidden="true">
                  {profile
                    ? AVATAR_EMBLEMS[profile.avatarSeed % AVATAR_EMBLEMS.length]
                    : '🐸'}
                </span>
                <span className="truncate hidden sm:inline">
                  {profile?.nickname || 'Profile'}
                </span>
                {!profile && <UserCheck className="w-3.5 h-3.5 sm:hidden" />}
                {(needsOnboarding || needsEmailVerification) && (
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                  />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                aria-label="Sign in with Google to save progress"
                title="Sign in with Google to sync progress across devices"
                className="inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] px-2 sm:px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] hover:bg-slate-200 dark:hover:bg-[#3A3A3C] active:scale-[0.97] border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-zinc-100 text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-4 h-4 text-[#007AFF] dark:text-[#0A84FF] shrink-0" />
                <span className="hidden sm:inline">Sign In</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('daily')}
              aria-current={activeView === 'daily' ? 'page' : undefined}
              aria-label="Open Daily Sanskrit Challenge"
              title="Daily Sanskrit Challenge"
              className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007AFF] ${
                activeView === 'daily'
                  ? 'bg-[#FF9500] dark:bg-[#FF9F0A] text-white shadow-sm'
                  : 'bg-[#007AFF] hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#389BFF] text-white shadow-xs'
              }`}
            >
              Daily
            </button>
          </div>
        </div>
      </header>

      {/* Unified Fixed Bottom Navigation Bar — Sole Primary Navigation Across Mobile, Tablet & Desktop */}
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-0 inset-x-0 z-40 apple-chrome border-t border-slate-900/[0.08] dark:border-white/[0.11] pb-safe shadow-[0_-4px_16px_-6px_rgba(15,23,42,0.08)] dark:shadow-[0_-4px_18px_-6px_rgba(0,0,0,0.45)]"
      >
        <div className="max-w-2xl mx-auto grid grid-cols-5 items-center h-[56px] md:h-[58px] px-1.5 sm:px-3 gap-1">
          {PRIMARY_NAV_TABS.map(({ id, label, ariaLabel, Icon }) => {
            const active = id === 'arcade' ? isArcadeActive : activeView === id;
            return (
              <button
                key={id}
                type="button"
                aria-label={ariaLabel}
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(id)}
                className={`min-h-[44px] flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-2 px-1 md:px-3 py-1 rounded-xl transition-all cursor-pointer active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007AFF] ${
                  active
                    ? 'bg-sky-500/12 dark:bg-sky-400/15 text-[#007AFF] dark:text-[#0A84FF]'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                <Icon
                  className="w-[20px] h-[20px] md:w-[18px] md:h-[18px] shrink-0"
                  strokeWidth={active ? 2.4 : 1.9}
                />
                <span
                  className={`text-[10px] sm:text-[11px] md:text-[13px] leading-none whitespace-nowrap ${
                    id === 'abhyasa' ? 'font-devanagari ' : ''
                  }${active ? 'font-extrabold' : 'font-semibold'}`}
                >
                  {navLabels?.[id]?.trim() || label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
