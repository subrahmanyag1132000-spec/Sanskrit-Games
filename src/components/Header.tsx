import React from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  BookOpen,
  BookOpenCheck,
  ClipboardCheck,
  Cloud,
  CloudOff,
  FolderUp,
  Gamepad2,
  HardDrive,
  LogIn,
  RefreshCw,
  Trophy,
  Upload,
  UserCheck,
} from 'lucide-react';
import { AtmosphericAudioPanel } from './AtmosphericAudioPanel';
import { PWAInstallButton } from './PWAInstallButton';
import { useLearnerAuth } from '../contexts/LearnerAuthContext';
import { useDeveloperMode } from '../contexts/DeveloperModeContext';
import { SCREEN_SLIDE_TRANSITION } from '../utils/motionTokens';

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
  onOpenOfflineCenter?: () => void;
  navLabels?: Partial<Record<'arcade' | 'abhyasa' | 'leaderboard' | 'wordbook' | 'stars', string>>;
}

const AVATAR_EMBLEMS = ['🐸', '🪷', '☀️', '🦚', '🐘', '🌙', '⭐', '📚'];

const PRIMARY_NAV_TABS: {
  id: 'arcade' | 'abhyasa' | 'leaderboard' | 'wordbook';
  label: string;
  ariaLabel: string;
  Icon: React.FC<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'arcade', label: 'क्रीडाङ्गणम्', ariaLabel: 'क्रीडाङ्गणम् — Arcade Games', Icon: Gamepad2 },
  { id: 'abhyasa', label: 'अभ्यासः', ariaLabel: 'अभ्यासः — Practice Exercises', Icon: BookOpenCheck },
  { id: 'leaderboard', label: 'अग्रणीसूची', ariaLabel: 'अग्रणीसूची — Leaderboard and Ranks', Icon: Trophy },
  { id: 'wordbook', label: 'चित्रपदकोशः', ariaLabel: 'चित्रपदकोशः — Picture Wordbook', Icon: BookOpen },
];

export const Header: React.FC<HeaderProps> = ({
  activeView,
  onNavigate,
  onOpenOfflineCenter,
  navLabels,
}) => {
  const {
    firebaseUser,
    profile,
    profileLoadError,
    cloudArcadeLoadError,
    syncStatus,
    syncError,
    lastSyncedAtIso,
    needsOnboarding,
    needsEmailVerification,
    openAuthModal,
    refreshLearnerData,
  } = useLearnerAuth();
  const {
    isDeveloperAuthenticated,
    isTemporaryDeveloper,
    pendingApprovalCount,
    openBulkAudioUploader,
    openOwnerApprovalDashboard,
    openStagingWorkspace,
  } = useDeveloperMode();
  const isArcadeActive = activeView === 'arcade' || activeView === 'game' || activeView === 'speak';
  const hasSyncError = syncStatus === 'error' || Boolean(profileLoadError) || Boolean(cloudArcadeLoadError);

  const syncTitle =
    syncStatus === 'syncing'
      ? 'Syncing progress to cloud…'
      : hasSyncError
        ? profileLoadError || cloudArcadeLoadError || syncError || 'Cloud sync paused — tap to retry'
        : syncStatus === 'offline'
          ? 'Offline — changes are queued safely and will sync automatically when reconnected'
          : syncStatus === 'synced'
            ? `Cloud synced${lastSyncedAtIso ? ` · ${new Date(lastSyncedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`
            : 'Cloud sync ready';

  return (
    <>
      {/* Clean Compact Top Header — Brand Wordmark + Essential Utility Controls Only (Zero Hamburger / Zero Duplicate Nav) */}
      <header className="sticky top-0 z-40 apple-chrome border-b border-slate-900/[0.08] dark:border-white/[0.11] pt-safe overflow-x-clip">
        <div className="max-w-6xl mx-auto px-3 sm:px-5 lg:px-6 h-[46px] md:h-[52px] flex items-center justify-between gap-2 min-w-0">
          {/* Compact Brand Emblem + Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            aria-label="ShabdaFun Home"
            className="arcade-press inline-flex items-center gap-2 font-display text-[17px] sm:text-xl md:text-[22px] font-extrabold tracking-tight text-[#1D4ED8] dark:text-[#60A5FA] hover:opacity-90 transition-all whitespace-nowrap shrink-0 min-h-[40px] px-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8] rounded-xl cursor-pointer"
          >
            <span
              aria-hidden="true"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gradient-to-br from-[#2563EB] via-[#1D4ED8] to-[#0D9488] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_2px_0_#1E3A8A] flex items-center justify-center shrink-0"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-4.5 sm:h-4.5" fill="none">
                <path
                  d="M12 4.2C9.8 6.8 8.4 9.5 8.4 11.8c0 2.1 1.6 3.8 3.6 3.8s3.6-1.7 3.6-3.8c0-2.3-1.4-5-3.6-7.6Z"
                  fill="#FDE047"
                />
                <path
                  d="M5.2 12.2c2.2 0.2 4.2 1.3 5.5 3.1-2.1 0.8-4.4 0.3-5.9-1.2-.3-.3-.4-.8-.3-1.2.1-.4.4-.7.7-.7ZM18.8 12.2c-2.2 0.2-4.2 1.3-5.5 3.1 2.1 0.8 4.4 0.3 5.9-1.2.3-.3.4-.8.3-1.2-.1-.4-.4-.7-.7-.7Z"
                  fill="#FFFFFF"
                  fillOpacity="0.92"
                />
                <rect x="8.5" y="17.2" width="7" height="2" rx="1" fill="#FDE68A" />
              </svg>
            </span>
            <span>ShabdaFun</span>
          </button>

          {/* Compact Utility Controls: Install App + Developer-Only Audio Controls + Sync Indicator + Learner Account + Daily Challenge */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0 min-w-0">
            <PWAInstallButton />
            {onOpenOfflineCenter && (
              <button
                type="button"
                onClick={onOpenOfflineCenter}
                aria-label="Offline downloads and storage"
                title="Offline downloads and storage"
                className="glass-control arcade-press inline-flex items-center justify-center gap-1 min-w-[34px] min-h-[38px] px-2 py-1.5 rounded-xl text-slate-700 dark:text-slate-200 hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] text-[11px] font-bold cursor-pointer whitespace-nowrap"
              >
                <HardDrive className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden lg:inline">Offline</span>
              </button>
            )}
            {isDeveloperAuthenticated && (
              <>
                <button
                  type="button"
                  onClick={openOwnerApprovalDashboard}
                  aria-label="Developer Submissions – Daily Approval"
                  title="Developer Submissions – Daily Approval"
                  className="arcade-press relative inline-flex items-center justify-center gap-1.5 min-w-[34px] min-h-[38px] px-2.5 py-1.5 rounded-xl border border-amber-300/80 dark:border-amber-500/40 bg-amber-50/85 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/70 text-amber-800 dark:text-amber-300 text-[11px] font-bold cursor-pointer whitespace-nowrap backdrop-blur-sm transition-colors"
                >
                  <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Daily Approval</span>
                  {pendingApprovalCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-amber-600 text-white text-[10px] font-extrabold leading-4">
                      {pendingApprovalCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={openBulkAudioUploader}
                  aria-label="Bulk Upload Audio (WAV / ZIP)"
                  title="Bulk Upload Audio (WAV / ZIP)"
                  className="arcade-press inline-flex items-center justify-center gap-1.5 min-w-[34px] min-h-[38px] px-2.5 py-1.5 rounded-xl border border-teal-300/80 dark:border-teal-500/40 bg-teal-50/85 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/70 text-[#0F766E] dark:text-teal-300 text-[11px] font-bold cursor-pointer whitespace-nowrap backdrop-blur-sm transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Bulk Audio</span>
                </button>
              </>
            )}
            {isTemporaryDeveloper && (
              <button
                type="button"
                onClick={openStagingWorkspace}
                aria-label="Temporary Developer Staging Studio"
                title="Temporary Developer Staging Studio"
                className="arcade-press inline-flex items-center justify-center gap-1.5 min-w-[34px] min-h-[38px] px-2.5 py-1.5 rounded-xl border border-indigo-300/80 dark:border-indigo-500/40 bg-indigo-50/90 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-800 dark:text-indigo-200 text-[11px] font-bold cursor-pointer whitespace-nowrap backdrop-blur-sm transition-colors"
              >
                <FolderUp className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Staging Studio</span>
              </button>
            )}
            {isDeveloperAuthenticated && <AtmosphericAudioPanel />}

            {firebaseUser && (
              <button
                type="button"
                onClick={() => void refreshLearnerData()}
                aria-label={syncTitle}
                title={syncTitle}
                className={`arcade-press inline-flex items-center justify-center gap-1 min-w-[34px] min-h-[38px] px-2 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer whitespace-nowrap backdrop-blur-sm ${
                  hasSyncError
                    ? 'bg-rose-50/55 dark:bg-rose-500/20 border-rose-200/80 dark:border-rose-500/35 text-rose-700 dark:text-rose-300'
                    : syncStatus === 'offline'
                      ? 'bg-amber-50/55 dark:bg-amber-500/20 border-amber-200/80 dark:border-amber-500/35 text-amber-700 dark:text-amber-300'
                      : syncStatus === 'syncing'
                        ? 'bg-[#EFF6FF]/55 dark:bg-[#1E3A8A]/40 border-[#BFDBFE]/80 dark:border-[#3B82F6]/35 text-[#1D4ED8] dark:text-[#60A5FA]'
                        : 'bg-emerald-50/55 dark:bg-emerald-500/15 border-emerald-200/80 dark:border-emerald-500/28 text-[#15803D] dark:text-emerald-300'
                }`}
              >
                {syncStatus === 'syncing' ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : syncStatus === 'offline' ? (
                  <CloudOff className="w-3.5 h-3.5 shrink-0" />
                ) : hasSyncError ? (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Cloud className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="hidden md:inline">
                  {syncStatus === 'syncing'
                    ? 'Syncing'
                    : syncStatus === 'offline'
                      ? 'Offline'
                      : hasSyncError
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
                className="glass-control arcade-press relative inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] max-w-[130px] px-2 sm:px-2.5 py-1.5 rounded-xl text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer whitespace-nowrap"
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
                className="glass-control arcade-press inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] px-2 sm:px-2.5 py-1.5 rounded-xl text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer whitespace-nowrap"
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
              className={`arcade-press font-devanagari min-h-[38px] px-3 py-1.5 text-xs font-extrabold rounded-xl whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] ${
                activeView === 'daily'
                  ? 'bg-[#D97706] dark:bg-[#F59E0B] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_2px_0_#92400E] ring-2 ring-amber-300/60'
                  : 'bg-[#EA580C] hover:bg-[#C2410C] dark:bg-[#F97316] dark:hover:bg-[#EA580C] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_0_#9A3412]'
              }`}
            >
              दैनिकम्
            </button>
          </div>
        </div>
      </header>

      {/* Unified Fixed Bottom Navigation Bar — Sole Primary Navigation Across Mobile, Tablet & Desktop */}
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-0 inset-x-0 z-40 apple-chrome border-t border-white/60 dark:border-white/[0.13] pb-safe shadow-[0_-6px_22px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_-6px_24px_-10px_rgba(0,0,0,0.5)]"
      >
        <div className="max-w-xl mx-auto grid grid-cols-4 items-center h-[58px] md:h-[60px] px-2 sm:px-3 gap-1.5">
          {PRIMARY_NAV_TABS.map(({ id, label, ariaLabel, Icon }) => {
            const active = id === 'arcade' ? isArcadeActive : activeView === id;
            return (
              <button
                key={id}
                type="button"
                aria-label={ariaLabel}
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(id)}
                className={`arcade-press relative min-h-[44px] flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-2 px-1 md:px-3 py-1 rounded-xl cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                  active
                    ? 'bg-blue-50/55 dark:bg-[#1E3A8A]/45 border border-blue-200/75 dark:border-blue-400/28 text-[#1D4ED8] dark:text-[#60A5FA] shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_2px_10px_-4px_rgba(29,78,216,0.22)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-white/[0.08]'
                }`}
              >
                {active && (
                  <motion.span
                    layout="position"
                    layoutId="primary-nav-active-indicator"
                    transition={SCREEN_SLIDE_TRANSITION}
                    aria-hidden="true"
                    className="absolute top-0 inset-x-3 md:inset-x-4 h-[2.5px] rounded-full bg-[#1D4ED8] dark:bg-[#60A5FA]"
                  />
                )}
                <Icon
                  className="w-[20px] h-[20px] md:w-[18px] md:h-[18px] shrink-0 transition-transform duration-300"
                  strokeWidth={active ? 2.4 : 1.9}
                />
                <span
                  lang="sa"
                  className={`font-devanagari text-[10px] sm:text-[11px] md:text-[13px] leading-snug whitespace-nowrap ${
                    active ? 'font-extrabold' : 'font-semibold'
                  }`}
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
