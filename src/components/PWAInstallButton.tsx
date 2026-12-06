import React, { useState } from 'react';
import { Check, Copy, Download, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isEmbedded, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Suppress button completely once running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="Install ShabdaFun app on your device"
        title="Install ShabdaFun on mobile or desktop"
        className="inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] px-2 sm:px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 active:scale-[0.97] border border-emerald-200/90 dark:border-emerald-400/25 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">Install</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="ShabdaFun App Icon"
                  className="w-12 h-12 rounded-2xl shadow-sm border border-sky-200/80 dark:border-white/10 shrink-0"
                />
                <div>
                  <h3
                    id="pwa-install-title"
                    className="font-display text-base font-extrabold text-slate-900 dark:text-white leading-tight"
                  >
                    Install ShabdaFun
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Add to your mobile home screen
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isEmbedded && (
              <div className="rounded-2xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200/80 dark:border-sky-400/20 p-3 text-xs text-sky-900 dark:text-sky-200 space-y-2">
                <p className="font-semibold">
                  Open ShabdaFun directly in your phone browser (Safari or Chrome) to install it as an app.
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#2C2C2E] border border-sky-200 dark:border-white/15 text-sky-700 dark:text-sky-300 font-bold text-xs hover:bg-sky-100/70 transition-colors cursor-pointer"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedUrl ? 'Link Copied!' : 'Copy App Link'}
                </button>
              </div>
            )}

            {isIOS ? (
              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-zinc-200">
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-sky-100 dark:bg-sky-500/20 text-[#007AFF] dark:text-[#0A84FF] font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Tap the <strong className="inline-flex items-center gap-1 text-slate-900 dark:text-white"><Share className="w-3.5 h-3.5 text-[#007AFF]" /> Share</strong> button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-sky-100 dark:bg-sky-500/20 text-[#007AFF] dark:text-[#0A84FF] font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Scroll down and tap <strong className="inline-flex items-center gap-1 text-slate-900 dark:text-white"><PlusSquare className="w-3.5 h-3.5 text-emerald-600" /> Add to Home Screen</strong>, then tap <strong>Add</strong>.
                  </span>
                </li>
              </ol>
            ) : isAndroid ? (
              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-zinc-200">
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Tap the browser menu <strong className="inline-flex items-center gap-0.5 text-slate-900 dark:text-white"><MoreVertical className="w-3.5 h-3.5" /></strong> in Chrome.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Tap <strong className="text-slate-900 dark:text-white">Install app</strong> or <strong className="text-slate-900 dark:text-white">Add to Home screen</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <div className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-zinc-200">
                <div className="flex items-start gap-2.5">
                  <Smartphone className="w-4 h-4 text-[#007AFF] shrink-0 mt-0.5" />
                  <p>
                    <strong>On Android (Chrome):</strong> Open ShabdaFun in Chrome, tap <strong>⋮</strong> → <strong>Install app</strong>.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <Share className="w-4 h-4 text-[#007AFF] shrink-0 mt-0.5" />
                  <p>
                    <strong>On iPhone / iPad (Safari):</strong> Tap <strong>Share</strong> → <strong>Add to Home Screen</strong>.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[42px] rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-sm font-bold transition-colors cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
