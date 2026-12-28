import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export interface PWAInstallButtonProps {
  variant?: 'header' | 'card' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isEmbedded,
    isInAppBrowser,
    installStatus,
    install,
  } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // In header and home card variants, hide cleanly once running as an installed app
  if (isInstalled && variant !== 'settings') {
    return null;
  }

  const isBusy = installStatus === 'prompting' || installStatus === 'accepted-pending';
  const appOriginUrl = typeof window !== 'undefined' ? window.location.origin : '/';

  const handleInstallAction = async () => {
    if (isInstalled || isBusy) return;
    if (isInstallable) {
      const outcome = await install();
      // If browser prompt could not open, fall back honestly to manual instructions
      if (outcome === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    if (typeof window === 'undefined') return;
    const url = window.location.origin;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const input = document.createElement('input');
        input.value = url;
        input.setAttribute('readonly', '');
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        copied = document.execCommand('copy');
        document.body.removeChild(input);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    }
  };

  const renderGuideModal = () => {
    if (!showGuide) return null;
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pwa-install-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
        onClick={() => setShowGuide(false)}
      >
        <div
          className="bevel-highlight w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-3xl bg-white dark:bg-[#182030] border-2 border-slate-200/90 dark:border-slate-700/80 p-5 shadow-2xl space-y-4 text-left"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/pwa-192x192.png"
                alt="ShabdaFun App Icon"
                className="w-12 h-12 rounded-2xl shadow-sm border border-blue-200/80 dark:border-white/10 shrink-0"
              />
              <div>
                <h3
                  id="pwa-install-title"
                  className="font-display text-base font-extrabold text-slate-900 dark:text-white leading-tight"
                >
                  Install ShabdaFun
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Use ShabdaFun like a full-screen mobile app
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              aria-label="Close install instructions"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {(isEmbedded || isInAppBrowser) && (
            <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/35 border border-blue-200/80 dark:border-blue-500/30 p-3 text-xs text-blue-900 dark:text-blue-200 space-y-2.5">
              <p className="font-semibold leading-relaxed">
                {isInAppBrowser
                  ? 'You opened ShabdaFun inside an in-app browser (such as WhatsApp or Instagram). Tap ⋮ → Open in Chrome (Android) or Safari (iPhone), or copy the link below to install.'
                  : 'Apps cannot be installed from inside a preview frame. Open ShabdaFun directly in Chrome (Android) or Safari (iPhone) first, then install it.'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {isEmbedded && (
                  <a
                    href={appOriginUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="arcade-press inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-xs transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open in Browser
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="arcade-press inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#212A3E] border border-blue-200 dark:border-white/15 text-[#1D4ED8] dark:text-[#60A5FA] font-bold text-xs hover:bg-blue-50 transition-colors cursor-pointer"
                >
                  {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedUrl ? 'Link Copied!' : 'Copy App Link'}
                </button>
              </div>
            </div>
          )}

          {isIOS ? (
            <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              <li className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-500/20 text-[#1D4ED8] dark:text-[#60A5FA] font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Open ShabdaFun in <strong>Safari</strong> and tap the{' '}
                  <strong className="inline-flex items-center gap-1 text-slate-900 dark:text-white">
                    <Share className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" /> Share
                  </strong>{' '}
                  button.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-500/20 text-[#1D4ED8] dark:text-[#60A5FA] font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Scroll down and tap{' '}
                  <strong className="inline-flex items-center gap-1 text-slate-900 dark:text-white">
                    <PlusSquare className="w-3.5 h-3.5 text-emerald-600" /> Add to Home Screen
                  </strong>
                  , then tap <strong>Add</strong>.
                </span>
              </li>
            </ol>
          ) : isAndroid ? (
            <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              <li className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Open ShabdaFun in <strong>Google Chrome</strong> and tap the{' '}
                  <strong className="inline-flex items-center gap-0.5 text-slate-900 dark:text-white">
                    <MoreVertical className="w-3.5 h-3.5" />
                  </strong>{' '}
                  menu in the top-right corner.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Tap <strong className="text-slate-900 dark:text-white">Install app</strong> (or{' '}
                  <strong className="text-slate-900 dark:text-white">Add to Home screen</strong>)
                  and confirm <strong>Install</strong>.
                </span>
              </li>
            </ol>
          ) : (
            <div className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              <div className="flex items-start gap-2.5">
                <Smartphone className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                <p>
                  <strong>On Android (Chrome):</strong> Tap the <strong>⋮</strong> menu →{' '}
                  <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <Share className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                <p>
                  <strong>On iPhone / iPad (Safari):</strong> Tap <strong>Share</strong> →{' '}
                  <strong>Add to Home Screen</strong>.
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowGuide(false)}
            className="arcade-press w-full min-h-[44px] rounded-xl bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white text-sm font-bold shadow-[0_3px_0_#1E3A8A] transition-all cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    );
  };

  /* 1. Account Settings Variant */
  if (variant === 'settings') {
    return (
      <>
        <div className="rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-500/25 p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="ShabdaFun"
              className="w-9 h-9 rounded-xl border border-blue-200/80 dark:border-white/15 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                ShabdaFun Mobile App
              </div>
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                {isInstalled
                  ? 'Installed & running in app mode'
                  : isBusy
                    ? 'Waiting for browser installation…'
                    : 'Full-screen play & quick home screen launch'}
              </div>
            </div>
          </div>

          {isInstalled ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-100/90 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              Installed
            </span>
          ) : (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleInstallAction()}
              className="arcade-press min-h-[40px] px-3 py-1.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-65"
            >
              {isBusy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  Installing…
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  {isInstallable ? 'Install App' : 'Install Guide'}
                </>
              )}
            </button>
          )}
        </div>
        {renderGuideModal()}
      </>
    );
  }

  /* 2. Prominent Home Screen Install Card Variant */
  if (variant === 'card') {
    return (
      <>
        <section
          aria-label="Install ShabdaFun App"
          className="glass-panel rounded-[22px] sm:rounded-3xl p-3.5 sm:p-4 border border-blue-200/80 dark:border-blue-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="ShabdaFun App Icon"
              className="w-12 h-12 sm:w-13 sm:h-13 rounded-2xl shadow-sm border border-blue-200/90 dark:border-white/15 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                Install ShabdaFun on Your Phone
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                {isBusy
                  ? 'Confirm installation in your browser prompt to add ShabdaFun.'
                  : isInstallable
                    ? 'Add to your home screen for quick full-screen launch and offline access to cached screens.'
                    : isInAppBrowser
                      ? 'Open in Chrome (Android) or Safari (iPhone) to install ShabdaFun on your home screen.'
                      : isIOS
                        ? 'Add to your iPhone or iPad Home Screen via Safari Share.'
                        : 'Add ShabdaFun to your home screen for a fast, full-screen app experience.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleInstallAction()}
            className="arcade-press w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-2xl bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_3px_0_#1E3A8A] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            {isBusy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Installing…</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4 shrink-0" />
                <span>{isInstallable ? 'Install ShabdaFun' : 'How to Install'}</span>
              </>
            )}
          </button>
        </section>
        {renderGuideModal()}
      </>
    );
  }

  /* 3. Compact Top Header Variant */
  return (
    <>
      <button
        type="button"
        disabled={isBusy}
        onClick={() => void handleInstallAction()}
        aria-label="Install ShabdaFun app on your device"
        title="Install ShabdaFun on mobile or desktop"
        className="inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] px-2 sm:px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 active:scale-[0.97] border border-emerald-200/90 dark:border-emerald-400/25 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        {isBusy ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        ) : (
          <Download className="w-4 h-4 shrink-0" />
        )}
        <span className="hidden sm:inline">{isBusy ? 'Installing…' : 'Install'}</span>
      </button>
      {renderGuideModal()}
    </>
  );
};
