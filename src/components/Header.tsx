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
import { useDeveloperMode } from '../contexts/DeveloperModeContext';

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
  const { isDeveloperAuthenticated } = useDeveloperMode();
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
            className="arcade-press font-display text-[18px] sm:text-xl md:text-[22px] font-extrabold tracking-tight text-[#1D4ED8] dark:text-[#60A5FA] hover:opacity-90 transition-all whitespace-nowrap shrink-0 min-h-[40px] px-0.5 flex items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8] rounded-lg cursor-pointer"
          >
            ShabdaFun
          </button>

          {/* Compact Utility Controls: Install App + Developer-Only Audio Controls + Sync Indicator + Learner Account + Daily Challenge */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton />
            {isDeveloperAuthenticated && <AtmosphericAudioPanel />}

            {firebaseUser && profile && (
              <button
                type="button"
                onClick={() => void refreshLearnerData()}
                aria-label={syncTitle}
                title={syncTitle}
                className={`arcade-press inline-flex items-center justify-center gap-1 min-w-[34px] min-h-[38px] px-2 py-1.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                  syncStatus === 'error'
                    ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300'
                    : syncStatus === 'offline'
                      ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35 text-amber-700 dark:text-amber-300'
                      : syncStatus === 'syncing'
                        ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/40 border-[#BFDBFE] dark:border-[#3B82F6]/35 text-[#1D4ED8] dark:text-[#60A5FA]'
                        : 'bg-emerald-50/85 dark:bg-emerald-500/12 border-emerald-200/80 dark:border-emerald-500/25 text-[#15803D] dark:text-emerald-300'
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
                className="arcade-press relative inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] max-w-[130px] px-2 sm:px-2.5 py-1.5 rounded-xl bg-[#F2EDE2]/90 dark:bg-[#212A3E] hover:bg-[#E7E0D0] dark:hover:bg-[#2B3650] border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-100 text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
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
                className="arcade-press inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] px-2 sm:px-2.5 py-1.5 rounded-xl bg-[#F2EDE2]/90 dark:bg-[#212A3E] hover:bg-[#E7E0D0] dark:hover:bg-[#2B3650] border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-100 text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA] shrink-0" />
                <span className="hidden sm:inline">Sign In</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('daily')}
              aria-current={activeView === 'daily' ? 'page' : undefined}
              aria-label="Open Daily Sanskrit Challenge"
              title="Daily Sanskrit Challenge"
              className={`arcade-press min-h-[38px] px-3 py-1.5 text-xs font-extrabold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] ${
                activeView === 'daily'
                  ? 'bg-[#D97706] dark:bg-[#F59E0B] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_2px_0_#92400E] ring-2 ring-amber-300/60'
                  : 'bg-[#EA580C] hover:bg-[#C2410C] dark:bg-[#F97316] dark:hover:bg-[#EA580C] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_0_#9A3412]'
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
        <div className="max-w-2xl mx-auto grid grid-cols-5 items-center h-[58px] md:h-[60px] px-1.5 sm:px-3 gap-1">
          {PRIMARY_NAV_TABS.map(({ id, label, ariaLabel, Icon }) => {
            const active = id === 'arcade' ? isArcadeActive : activeView === id;
            return (
              <button
                key={id}
                type="button"
                aria-label={ariaLabel}
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(id)}
                className={`arcade-press relative min-h-[44px] flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-2 px-1 md:px-3 py-1 rounded-xl transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                  active
                    ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/45 text-[#1D4ED8] dark:text-[#60A5FA] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 md:inset-x-4 h-[2.5px] rounded-full bg-[#1D4ED8] dark:bg-[#60A5FA]"
                  />
                )}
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
