import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, RefreshCw, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useLearnerAuth } from '../contexts/LearnerAuthContext';
import { MOTION_EASE_SMOOTH } from '../utils/motionTokens';

interface PWAUpdateBannerProps {
  /** When true (e.g., learner is inside an active lesson or game), defer showing the popup until they finish. */
  deferPopup?: boolean;
}

/**
 * Safe ShabdaFun version update notification:
 * - Shows ONLY when a genuinely newer, non-dismissed version is available.
 * - Remembers "Update Later" in localStorage for the current version across refreshes/restarts.
 * - Does not interrupt an active lesson or game unless an update is already running.
 * - Shows a clear error + Retry option if updating fails, without spawning duplicate notifications.
 */
export const PWAUpdateBanner: React.FC<PWAUpdateBannerProps> = ({ deferPopup = false }) => {
  const {
    needRefresh,
    isUpdating,
    updateStatus,
    updateError,
    isOnline,
    latestVersion,
    latestReleaseTitle,
    latestReleaseNotes,
    applyUpdate,
    dismissUpdate,
  } = usePWAInstall();
  const { pendingSyncCount, refreshLearnerData } = useLearnerAuth();
  const prefersReducedMotion = useReducedMotion();
  const [syncingFirst, setSyncingFirst] = useState(false);

  const shouldShow = needRefresh && (!deferPopup || isUpdating || syncingFirst);

  useEffect(() => {
    if (!shouldShow || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isUpdating && !syncingFirst) {
        dismissUpdate();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [shouldShow, isUpdating, syncingFirst, dismissUpdate]);

  if (!shouldShow) return null;

  const isFailed = updateStatus === 'failed' || !isOnline;
  const hasUnsynced = pendingSyncCount > 0;

  const handlePrimaryUpdate = async () => {
    if (isUpdating || syncingFirst) return;
    if (hasUnsynced && isOnline) {
      setSyncingFirst(true);
      try {
        await refreshLearnerData();
      } catch {
        // If sync couldn't finish, still keep pending items safely stored in IndexedDB before asking user
      } finally {
        setSyncingFirst(false);
      }
    }
    await applyUpdate();
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="shabdafun-update-heading"
      aria-describedby="shabdafun-update-description"
      onClick={() => {
        if (!isUpdating && !syncingFirst) dismissUpdate();
      }}
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md overflow-y-auto"
    >
      <motion.div
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.42, ease: MOTION_EASE_SMOOTH }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md overflow-hidden rounded-3xl bg-[#FFFDF8] dark:bg-[#161E2E] border-2 border-amber-200/90 dark:border-amber-400/30 shadow-[0_28px_70px_-16px_rgba(15,23,42,0.55)] px-6 pt-8 pb-6 sm:px-8 sm:pt-9 sm:pb-7 text-center space-y-4 will-change-transform"
      >
        {/* Subtle Sanskrit gold-to-cobalt crown accent */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#1D4ED8]"
        />

        {!isUpdating && !syncingFirst && (
          <button
            type="button"
            onClick={dismissUpdate}
            aria-label="Update later"
            className="absolute top-3.5 right-3.5 min-w-[36px] min-h-[36px] rounded-xl bg-amber-50/90 dark:bg-[#212A3E] hover:bg-amber-100 dark:hover:bg-[#2A364F] text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Minimal Sanskrit manuscript-inspired ornament (no character, no circular badge) */}
        <div aria-hidden="true" className="flex items-center justify-center gap-3 pt-1">
          <span className="h-px w-12 bg-gradient-to-r from-transparent via-amber-400/80 to-amber-500/80 dark:via-amber-400/50 dark:to-amber-400/60" />
          <svg
            width="28"
            height="18"
            viewBox="0 0 28 18"
            fill="none"
            className="shrink-0 text-amber-600 dark:text-amber-400"
          >
            <path
              d="M14 2C15.8 5.2 17 8.4 14 14C11 8.4 12.2 5.2 14 2Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M14 14C10.8 11.4 7.4 9.5 4.2 10.2C6.4 12.8 9.8 14.2 14 14Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M14 14C17.2 11.4 20.6 9.5 23.8 10.2C21.6 12.8 18.2 14.2 14 14Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <circle cx="14" cy="16.2" r="1.2" fill="currentColor" />
          </svg>
          <span className="h-px w-12 bg-gradient-to-l from-transparent via-amber-400/80 to-amber-500/80 dark:via-amber-400/50 dark:to-amber-400/60" />
        </div>

        {/* Sanskrit Announcements + English Description */}
        <div className="space-y-2.5">
          <div className="space-y-1.5">
            <h1
              id="shabdafun-update-heading"
              lang="sa"
              className="text-2xl sm:text-[30px] font-extrabold tracking-tight text-center leading-relaxed text-balance"
            >
              <span className="sf-sanskrit-title">नूतनं संस्करणम् अस्ति!</span>
            </h1>
            <p
              lang="sa"
              className="font-devanagari text-lg sm:text-xl font-extrabold text-[#B45309] dark:text-amber-300 tracking-tight text-center leading-snug"
            >
              तिष्ठ! तिष्ठ! तिष्ठ!
            </p>
          </div>

          <div aria-hidden="true" className="mx-auto h-px w-16 bg-amber-300/75 dark:bg-amber-400/30" />

          <p
            id="shabdafun-update-description"
            className="text-sm sm:text-[15px] font-medium text-slate-600 dark:text-slate-300 leading-relaxed max-w-sm mx-auto"
          >
            {latestVersion ? `ShabdaFun v${latestVersion} is ready. ` : 'A new ShabdaFun version is ready. '}
            Your downloaded audio, lessons, and progress stay safely preserved during the update.
          </p>

          {(latestReleaseTitle || latestReleaseNotes) && (
            <div className="rounded-2xl bg-amber-50/75 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/25 px-3.5 py-2.5 text-left max-w-sm mx-auto space-y-0.5">
              {latestReleaseTitle && (
                <p className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                  {latestVersion ? `v${latestVersion} · ` : ''}
                  {latestReleaseTitle}
                </p>
              )}
              {latestReleaseNotes && (
                <p className="text-[11.5px] font-medium text-slate-600 dark:text-slate-300 leading-snug">
                  {latestReleaseNotes}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Unsynchronised offline progress protection notice */}
        {hasUnsynced && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300/90 dark:border-amber-500/35 px-4 py-3 text-left flex items-start gap-2.5 text-xs font-semibold text-amber-950 dark:text-amber-100"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-0.5 leading-snug">
              <p className="font-extrabold">
                {pendingSyncCount} unsynchronised offline item{pendingSyncCount === 1 ? '' : 's'} detected
              </p>
              <p className="opacity-90">
                We&apos;ll keep all pending progress safe in IndexedDB and sync before reloading when online.
              </p>
            </div>
          </div>
        )}

        {/* Network Failure Notice */}
        {isFailed && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-4 py-3 text-left flex items-start gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
            <p className="leading-snug">
              {updateError ||
                'Connect to the internet when you are ready to download the new version. You can keep learning offline right now!'}
            </p>
          </div>
        )}

        {(isUpdating || syncingFirst) && (
          <div role="status" aria-live="polite" className="space-y-1.5">
            <div className="h-2 w-full rounded-full bg-blue-100 dark:bg-blue-950/60 overflow-hidden">
              <motion.div
                initial={{ x: '-100%' }}
                animate={prefersReducedMotion ? { x: '0%' } : { x: ['-100%', '100%'] }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0.2 }
                    : { duration: 1.25, repeat: Infinity, ease: 'easeInOut' }
                }
                className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#1D4ED8] via-[#3B82F6] to-[#10B981] will-change-transform"
              />
            </div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {syncingFirst
                ? 'Syncing pending progress safely first…'
                : 'Downloading and activating the latest version…'}
            </p>
          </div>
        )}

        {/* Primary + Safe Defer Actions */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={isUpdating || syncingFirst || !isOnline}
            onClick={() => void handlePrimaryUpdate()}
            className="arcade-press w-full min-h-[54px] px-6 py-3 rounded-2xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_4px_0_#1E3A8A] cursor-pointer disabled:opacity-60 flex flex-col items-center justify-center gap-0.5"
          >
            <span className="inline-flex items-center justify-center gap-2 text-base font-extrabold leading-snug">
              <RefreshCw
                className={`w-4 h-4 shrink-0 ${isUpdating || syncingFirst ? 'animate-spin' : ''}`}
              />
              <span>
                {syncingFirst
                  ? 'Syncing Progress…'
                  : isUpdating
                    ? 'Updating ShabdaFun…'
                    : updateStatus === 'failed' && isOnline
                      ? 'Retry Update'
                      : hasUnsynced && isOnline
                        ? 'Sync & Update Now'
                        : 'Update Now'}
              </span>
            </span>
          </button>

          {!isUpdating && !syncingFirst && (
            <button
              type="button"
              onClick={dismissUpdate}
              className="w-full min-h-[44px] px-4 py-2 rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1F293D] hover:bg-slate-50 dark:hover:bg-[#27334A] text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold cursor-pointer"
            >
              Update Later (Keep Learning Safely)
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};
