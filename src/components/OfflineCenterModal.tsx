import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  HardDrive,
  Image as ImageIcon,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  downloadAllEssentialOfflineContent,
  downloadOfflinePack,
  formatStorageBytes,
  getOfflineStorageSummary,
  inspectOfflinePacks,
  removeDownloadedOfflineMedia,
  requestPersistentOfflineStorage,
  type OfflineDownloadProgress,
  type OfflinePackDefinition,
  type OfflineStorageSummary,
} from '../utils/offlinePackManager';
import { listSyncQueueEntries, type OfflineSyncQueueEntry } from '../utils/offlineDb';
import { useLearnerAuth } from '../contexts/LearnerAuthContext';
import { useOnlineStatus } from './OfflineIndicator';
import { PWAInstallButton } from './PWAInstallButton';
import { playPop } from '../utils/sound';

interface OfflineCenterModalProps {
  open: boolean;
  onClose: () => void;
}

export const OfflineCenterModal: React.FC<OfflineCenterModalProps> = ({ open, onClose }) => {
  const isOnline = useOnlineStatus();
  const {
    firebaseUser,
    profile,
    syncStatus,
    syncError,
    pendingSyncCount,
    refreshLearnerData,
  } = useLearnerAuth();

  const [packs, setPacks] = useState<OfflinePackDefinition[]>([]);
  const [summary, setSummary] = useState<OfflineStorageSummary | null>(null);
  const [queueEntries, setQueueEntries] = useState<OfflineSyncQueueEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadProgress, setDownloadProgress] = useState<OfflineDownloadProgress | null>(null);
  const [activePackId, setActivePackId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmClearMedia, setConfirmClearMedia] = useState(false);
  const [persisting, setPersisting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  const refreshState = useCallback(async () => {
    setLoading(true);
    try {
      const [nextPacks, nextSummary, nextQueue] = await Promise.all([
        inspectOfflinePacks(),
        getOfflineStorageSummary(),
        listSyncQueueEntries(profile?.uid),
      ]);
      setPacks(nextPacks);
      setSummary(nextSummary);
      setQueueEntries(nextQueue);
    } finally {
      setLoading(false);
    }
  }, [profile?.uid]);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      setConfirmClearMedia(false);
      return;
    }
    setStatusMessage(null);
    void refreshState();
  }, [open, refreshState]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !activePackId) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, activePackId]);

  if (!open) return null;

  const isBusyDownloading = activePackId !== null;
  const essentialPacks = packs.filter((p) => p.essential);
  const allEssentialComplete =
    essentialPacks.length > 0 && essentialPacks.every((p) => p.status === 'complete');

  const handleDownloadAllEssential = async () => {
    if (isBusyDownloading) return;
    playPop();
    setStatusMessage(null);
    setConfirmClearMedia(false);
    const controller = new AbortController();
    abortRef.current = controller;
    setActivePackId('all-essential');
    try {
      const res = await downloadAllEssentialOfflineContent(packs, {
        signal: controller.signal,
        onProgress: (p) => setDownloadProgress(p),
      });
      if (res.error) {
        setStatusMessage(res.error);
      } else if (controller.signal.aborted) {
        setStatusMessage('Download paused. Completed files stay saved on this device.');
      } else if (res.failedCount > 0) {
        setStatusMessage(
          `Downloaded essential content (${res.failedCount} item${res.failedCount === 1 ? '' : 's'} unavailable right now).`,
        );
      } else {
        setStatusMessage(
          'All essential lessons, animations, and approved VEXYL audio are ready for offline play!',
        );
      }
    } finally {
      abortRef.current = null;
      setActivePackId(null);
      setDownloadProgress(null);
      await refreshState();
    }
  };

  const handleDownloadSinglePack = async (pack: OfflinePackDefinition) => {
    if (isBusyDownloading) return;
    playPop();
    setStatusMessage(null);
    const controller = new AbortController();
    abortRef.current = controller;
    setActivePackId(pack.id);
    try {
      const res = await downloadOfflinePack(pack, {
        signal: controller.signal,
        onProgress: (p) => setDownloadProgress(p),
      });
      if (res.error) {
        setStatusMessage(res.error);
      } else if (!controller.signal.aborted) {
        setStatusMessage(
          res.failedCount > 0
            ? `${pack.title} saved (${res.failedCount} file${res.failedCount === 1 ? '' : 's'} skipped).`
            : `${pack.title} is now ready offline!`,
        );
      }
    } finally {
      abortRef.current = null;
      setActivePackId(null);
      setDownloadProgress(null);
      await refreshState();
    }
  };

  const handleCancelDownload = () => {
    abortRef.current?.abort();
  };

  const handleRequestPersist = async () => {
    setPersisting(true);
    try {
      const ok = await requestPersistentOfflineStorage();
      setStatusMessage(
        ok
          ? 'Persistent storage enabled! Your browser will protect saved offline audio and lessons.'
          : 'Browser keeps offline data automatically, though strict persistent pinning was not granted.',
      );
      await refreshState();
    } finally {
      setPersisting(false);
    }
  };

  const handleRemoveMedia = async () => {
    setClearing(true);
    setConfirmClearMedia(false);
    try {
      await removeDownloadedOfflineMedia();
      setStatusMessage(
        'Downloaded audio and images removed. All your scores, stars, coins, and lessons remain safe.',
      );
      await refreshState();
    } finally {
      setClearing(false);
    }
  };

  const handleSyncNow = async () => {
    if (!isOnline || !firebaseUser) return;
    setSyncing(true);
    try {
      await refreshLearnerData();
      await refreshState();
    } finally {
      setSyncing(false);
    }
  };

  const renderPackIcon = (category: OfflinePackDefinition['category']) => {
    if (category === 'audio') return <Volume2 className="w-4 h-4" />;
    if (category === 'lessons') return <BookOpenCheck className="w-4 h-4" />;
    return <ImageIcon className="w-4 h-4" />;
  };

  const progressPct =
    downloadProgress && downloadProgress.total > 0
      ? Math.min(100, Math.round((downloadProgress.completed / downloadProgress.total) * 100))
      : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-center-title"
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-sm"
      onClick={() => {
        if (!isBusyDownloading) onClose();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88dvh] overflow-y-auto rounded-3xl bg-[#FFFDF8] dark:bg-[#141B29] border-2 border-sky-200/80 dark:border-sky-500/30 shadow-2xl p-4 sm:p-6 space-y-4"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1D4ED8] dark:text-[#60A5FA]">
              <HardDrive className="w-4 h-4 shrink-0" />
              <span lang="sa" className="font-devanagari">अन्तर्जाल-रहितः</span>
              <span aria-hidden="true">·</span>
              <span>Offline &amp; Storage</span>
            </div>
            <h2
              id="offline-center-title"
              className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white mt-0.5"
            >
              Download Lessons &amp; Sanskrit Audio
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Uses only approved VEXYL audio — never calls Google TTS or browser speech.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusyDownloading}
            aria-label="Close Offline & Storage Manager"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#2C3752] text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Connectivity & Install Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-slate-50 dark:bg-[#1B2436] border border-slate-200/80 dark:border-white/10 p-3">
          <div className="flex items-center gap-2 text-xs font-bold">
            {isOnline ? (
              <>
                <Wifi className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-700 dark:text-emerald-300">Online — Ready to download &amp; sync</span>
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span className="text-amber-700 dark:text-amber-300">Offline — Playing saved content</span>
              </>
            )}
          </div>
          {pendingSyncCount > 0 && (
            <span className="text-[11px] font-extrabold text-amber-700 dark:text-amber-300 tabular-nums">
              {pendingSyncCount} pending sync
            </span>
          )}
        </div>

        {/* Install Prompt */}
        <PWAInstallButton variant="settings" />

        {/* Storage Usage Meter */}
        <div className="rounded-2xl bg-white dark:bg-[#182030] border border-slate-200/90 dark:border-white/10 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-slate-900 dark:text-white">
              Device Storage Used
            </span>
            <span className="font-bold text-slate-600 dark:text-slate-300 tabular-nums">
              {summary?.usageBytes !== null && summary?.usageBytes !== undefined
                ? formatStorageBytes(summary.usageBytes)
                : formatStorageBytes(summary?.estimatedMediaBytes ?? 0)}
              {summary?.quotaBytes ? ` / ${formatStorageBytes(summary.quotaBytes)}` : ''}
            </span>
          </div>

          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2563EB] via-[#0D9488] to-[#10B981] transition-all duration-300"
              style={{
                width: `${Math.max(
                  summary && (summary.audioClipsCached > 0 || summary.lessonsCount > 0) ? 4 : 0,
                  summary?.usagePercent ?? 0,
                )}%`,
              }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              {summary?.lessonsCount ?? 0} lessons · {summary?.audioClipsCached ?? 0} audio ·{' '}
              {summary?.imagesCached ?? 0} images · {summary?.animsCached ?? 0} animations
            </span>
            {summary?.isPersisted ? (
              <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                Protected
              </span>
            ) : (
              <button
                type="button"
                disabled={persisting}
                onClick={() => void handleRequestPersist()}
                className="font-bold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer disabled:opacity-60"
              >
                {persisting ? 'Enabling…' : 'Protect Storage'}
              </button>
            )}
          </div>
        </div>

        {/* Status Feedback Banner */}
        {statusMessage && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-500/35 px-3.5 py-2.5 text-xs font-semibold text-sky-950 dark:text-sky-100 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-[#0284C7] dark:text-sky-400 shrink-0 mt-0.5" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Active Download Progress */}
        {downloadProgress && (
          <div className="rounded-2xl bg-blue-50/90 dark:bg-blue-950/35 border border-blue-200 dark:border-blue-500/35 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-blue-950 dark:text-blue-100">
              <span className="truncate">{downloadProgress.label}</span>
              <span className="tabular-nums shrink-0">{progressPct}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-white dark:bg-slate-900/70 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#10B981] transition-all duration-200"
                style={{ width: `${Math.max(4, progressPct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-blue-900/80 dark:text-blue-200/80 tabular-nums">
              <span>
                {downloadProgress.completed}/{downloadProgress.total} items ·{' '}
                {formatStorageBytes(downloadProgress.bytesDownloaded)} new
                {downloadProgress.skippedExisting > 0
                  ? ` · ${downloadProgress.skippedExisting} already saved`
                  : ''}
              </span>
              <button
                type="button"
                onClick={handleCancelDownload}
                className="font-extrabold text-rose-700 dark:text-rose-300 cursor-pointer hover:underline"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* One-Tap Download All Essential Content */}
        <button
          type="button"
          disabled={!isOnline || isBusyDownloading || loading}
          onClick={() => void handleDownloadAllEssential()}
          className="arcade-press w-full min-h-[50px] px-4 py-3 rounded-2xl bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_3px_0_#1E3A8A] disabled:opacity-60 cursor-pointer"
        >
          {activePackId === 'all-essential' ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin" />
              Downloading Essential Offline Pack…
            </>
          ) : allEssentialComplete ? (
            <>
              <CheckCircle2 className="w-4 h-4" />
              All Essential Content Saved Offline (Re-verify)
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              Download All Essential Lessons &amp; Audio
            </>
          )}
        </button>

        {/* Lesson-wise Packs */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Lesson-wise Offline Packs
            </h3>
            <button
              type="button"
              disabled={loading || isBusyDownloading}
              onClick={() => void refreshState()}
              className="text-[11px] font-bold text-[#1D4ED8] dark:text-[#60A5FA] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          <div className="space-y-2">
            {packs.map((pack) => {
              const pct =
                pack.itemCount > 0
                  ? Math.min(100, Math.round((pack.downloadedCount / pack.itemCount) * 100))
                  : 0;
              const isThisDownloading = activePackId === pack.id;
              return (
                <div
                  key={pack.id}
                  className="rounded-2xl bg-white dark:bg-[#182030] border border-slate-200/90 dark:border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span
                      aria-hidden="true"
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        pack.status === 'complete'
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-sky-100 dark:bg-sky-500/20 text-[#1D4ED8] dark:text-sky-300'
                      }`}
                    >
                      {pack.status === 'complete' ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        renderPackIcon(pack.category)
                      )}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {pack.title}
                        </span>
                        <span lang="sa" className="font-devanagari text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          {pack.sanskritTitle}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {pack.description}
                      </p>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 max-w-[160px] rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pack.status === 'complete' ? 'bg-emerald-500' : 'bg-[#2563EB]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                          {pack.downloadedCount}/{pack.itemCount} · ~{formatStorageBytes(pack.estimatedBytes)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!isOnline || isBusyDownloading}
                    onClick={() => void handleDownloadSinglePack(pack)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-55 ${
                      pack.status === 'complete'
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                        : 'bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/35 text-[#1D4ED8] dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-500/25'
                    }`}
                  >
                    {isThisDownloading ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Saving…
                      </>
                    ) : pack.status === 'complete' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Saved
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        {pack.status === 'partial' ? 'Finish' : 'Download'}
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pending Offline Sync Queue */}
        {firebaseUser && (
          <div className="rounded-2xl bg-slate-50 dark:bg-[#1B2436] border border-slate-200/80 dark:border-white/10 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                {syncStatus === 'offline' ? (
                  <CloudOff className="w-4 h-4 text-amber-500" />
                ) : (
                  <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                )}
                Pending Cloud Sync Queue ({queueEntries.length})
              </div>
              <button
                type="button"
                disabled={!isOnline || syncing}
                onClick={() => void handleSyncNow()}
                className="min-h-[36px] px-3 py-1 rounded-xl bg-white dark:bg-[#182030] border border-slate-200 dark:border-white/15 text-xs font-bold text-[#1D4ED8] dark:text-[#60A5FA] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                Sync Now
              </button>
            </div>

            {queueEntries.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                All completed offline lessons and scores are synced safely to your account.
              </p>
            ) : (
              <div className="space-y-1.5">
                {queueEntries.slice(0, 6).map((q) => (
                  <div
                    key={q.activityId}
                    className="rounded-xl bg-white dark:bg-[#141B29] border border-slate-200/70 dark:border-white/10 px-3 py-2 text-[11px] flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                        {q.type === 'abhyasa_attempt' ? 'Abhyāsa Lesson Score' : 'Arcade Progress'}
                      </div>
                      {q.lastError && (
                        <div className="text-rose-600 dark:text-rose-400 mt-0.5 leading-snug">
                          {q.lastError}
                        </div>
                      )}
                    </div>
                    <span
                      className={`font-extrabold shrink-0 ${
                        q.status === 'error'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {q.status === 'error' ? 'Retry needed' : 'Queued'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {syncError && (
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                {syncError}
              </p>
            )}
          </div>
        )}

        {/* Safe Media Cleanup (preserves scores, stars, progress & accounts) */}
        <div className="pt-2 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-md">
            Removing downloaded audio &amp; images frees storage while keeping your scores, stars, coins, achievements, and account completely safe.
          </p>

          {confirmClearMedia ? (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmClearMedia(false)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#212A3E] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={() => void handleRemoveMedia()}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                {clearing ? 'Removing…' : 'Confirm Remove'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isBusyDownloading || clearing}
              onClick={() => setConfirmClearMedia(true)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove Downloaded Media
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
