import React from 'react';
import { RefreshCw, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

/**
 * Non-intrusive, user-initiated PWA update notification.
 * Appears ONLY when a new Service Worker is waiting — prevents automatic reload loops
 * while ensuring learners can safely switch to the latest version with one tap.
 */
export const PWAUpdateBanner: React.FC = () => {
  const { needRefresh, isUpdating, applyUpdate, dismissUpdate } = usePWAInstall();

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[70px] right-3 left-3 sm:left-auto sm:max-w-sm z-50 rounded-2xl bg-white/98 dark:bg-[#182030]/98 backdrop-blur-md border-2 border-blue-200 dark:border-blue-500/40 shadow-[0_14px_34px_-10px_rgba(15,23,42,0.28)] p-3.5 flex items-center justify-between gap-3"
    >
      <div className="min-w-0">
        <div className="font-display text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
          New ShabdaFun update ready
        </div>
        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mt-0.5">
          Tap Update to load the latest words &amp; improvements.
        </p>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={isUpdating}
          onClick={() => void applyUpdate()}
          className="arcade-press min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-65"
        >
          <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isUpdating ? 'animate-spin' : ''}`} />
          <span>{isUpdating ? 'Updating…' : 'Update'}</span>
        </button>

        {!isUpdating && (
          <button
            type="button"
            onClick={dismissUpdate}
            aria-label="Dismiss update notification"
            className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
