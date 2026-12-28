import React, { useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { DancingUpdateBear } from './DancingUpdateBear';
import { MOTION_EASE_SMOOTH } from '../utils/motionTokens';

/**
 * Mandatory full-screen centered ShabdaFun version update announcement.
 * - Automatically appears whenever a genuinely newer production build is detected.
 * - Features the articulated 3D-style furry dancing bear dancing smoothly above the text
 *   without covering any text or interfering with update controls.
 * - Displays exact Sanskrit announcements (`नूतनं संस्करणम् अस्ति!` and `तिष्ठ! तिष्ठ! तिष्ठ!`)
 *   and English description with ONE mandatory Update Now action.
 * - Strictly non-dismissible: no Cancel/Close/X controls, no outside-tap dismiss,
 *   no Escape dismiss, and Android Back button is blocked in App.tsx until updated.
 */
export const PWAUpdateBanner: React.FC = () => {
  const {
    needRefresh,
    isUpdating,
    updateStatus,
    updateError,
    isOnline,
    applyUpdate,
  } = usePWAInstall();
  const prefersReducedMotion = useReducedMotion();

  // Lock page scroll and intercept Escape key while mandatory update screen is active
  useEffect(() => {
    if (!needRefresh || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const blockEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', blockEscape, true);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', blockEscape, true);
    };
  }, [needRefresh]);

  if (!needRefresh) return null;

  const isFailed = updateStatus === 'failed' || !isOnline;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="shabdafun-update-heading"
      aria-describedby="shabdafun-update-description"
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md overflow-y-auto"
    >
      <motion.div
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.42, ease: MOTION_EASE_SMOOTH }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-3xl bg-[#FFFDF8] dark:bg-[#161E2E] border-2 border-amber-200/90 dark:border-amber-400/30 shadow-[0_28px_70px_-16px_rgba(15,23,42,0.55)] p-6 sm:p-8 text-center space-y-5 will-change-transform"
      >
        {/* Articulated 3D-Style Furry Dancing Bear — cleanly above announcement text */}
        <div className="pt-1">
          <DancingUpdateBear />
        </div>

        {/* Exact Sanskrit Announcements + English Description */}
        <div className="space-y-2">
          <h1
            id="shabdafun-update-heading"
            lang="sa"
            className="text-2xl sm:text-3xl font-extrabold tracking-tight text-center leading-relaxed text-balance"
          >
            <span className="sf-sanskrit-title">नूतनं संस्करणम् अस्ति!</span>
          </h1>
          <p className="font-devanagari text-lg sm:text-xl font-extrabold text-[#B45309] dark:text-amber-300 tracking-tight text-center leading-snug">
            तिष्ठ! तिष्ठ! तिष्ठ!
          </p>
          <p
            id="shabdafun-update-description"
            className="text-sm sm:text-[15px] font-medium text-slate-600 dark:text-slate-300 leading-relaxed max-w-sm mx-auto pt-1"
          >
            A new and improved ShabdaFun version is ready. Update now to enjoy the latest learning
            experience!
          </p>
        </div>

        {/* Network Failure Notice — retains announcement & offers Retry */}
        {isFailed && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300/80 dark:border-amber-500/35 px-4 py-3 text-left flex items-start gap-2.5 text-xs sm:text-sm font-semibold text-amber-950 dark:text-amber-100"
          >
            <WifiOff className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-0.5 leading-snug">
              <p>
                {updateError ||
                  'An internet connection is required to download the latest version of ShabdaFun.'}
              </p>
              <p className="text-[11px] font-medium opacity-85">
                Your progress, stars, and login stay completely safe. ShabdaFun will check
                automatically when internet returns.
              </p>
            </div>
          </div>
        )}

        {/* Smooth GPU loading bar while downloading & activating the new version */}
        {isUpdating && (
          <div
            role="status"
            aria-live="polite"
            className="space-y-1.5"
          >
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
              Downloading and preparing the latest ShabdaFun version…
            </p>
          </div>
        )}

        {/* Single Mandatory Primary Action Button (No Cancel / Close / X option) */}
        <div className="pt-1">
          <button
            type="button"
            disabled={isUpdating}
            onClick={() => void applyUpdate()}
            className="arcade-press w-full min-h-[58px] px-6 py-3.5 rounded-2xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_4px_0_#1E3A8A] cursor-pointer disabled:opacity-80 disabled:cursor-wait flex flex-col items-center justify-center gap-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            <span className="inline-flex items-center justify-center gap-2 text-base sm:text-lg font-extrabold leading-snug">
              <RefreshCw className={`w-4 h-4 shrink-0 ${isUpdating ? 'animate-spin' : ''}`} />
              <span>
                {isUpdating ? 'Updating ShabdaFun…' : isFailed ? 'Retry' : 'Update Now'}
              </span>
            </span>
            <span className="font-devanagari text-xs font-bold text-blue-100">
              {isUpdating
                ? 'अद्यतनं प्रचलति…'
                : isFailed
                  ? 'पुनः प्रयत्नं करोतु'
                  : 'नूतनं संस्करणम् अद्यतनं करोतु'}
            </span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
