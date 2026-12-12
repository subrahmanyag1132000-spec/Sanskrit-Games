import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Film,
  Image as ImageIcon,
  RotateCcw,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { ContextualMediaKind, RecycleBinEntry } from '../../../shared/contextualMediaTypes';
import { useDeveloperMode } from '../../contexts/DeveloperModeContext';

interface AuthenticatedPreviewProps {
  entry: RecycleBinEntry;
  authHeaders: () => Record<string, string>;
}

const AuthenticatedBinPreview: React.FC<AuthenticatedPreviewProps> = ({ entry, authHeaders }) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    fetch(`/api/dev/recycle-bin/${encodeURIComponent(entry.id)}/file`, {
      headers: authHeaders(),
      cache: 'no-store',
    })
      .then((res) => {
        if (!res.ok) throw new Error('missing');
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [entry.id, authHeaders]);

  if (failed) {
    return (
      <div className="w-full h-24 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
        Preview unavailable
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div className="w-full h-20 rounded-xl bg-slate-100 animate-pulse flex items-center justify-center text-xs text-slate-400">
        Loading preview…
      </div>
    );
  }

  if (entry.kind === 'image' || entry.kind === 'animation') {
    const isVideoAnim =
      entry.kind === 'animation' &&
      (entry.mimeType === 'video/webm' || entry.mimeType === 'video/mp4');
    if (isVideoAnim) {
      return (
        <video
          src={blobUrl}
          autoPlay
          loop
          muted
          playsInline
          controls
          className="w-full h-32 rounded-xl object-contain border border-slate-200 bg-slate-900"
        />
      );
    }
    return (
      <img
        src={blobUrl}
        alt={entry.itemLabel}
        className={`w-full h-28 rounded-xl border border-slate-200 bg-slate-100 ${
          entry.kind === 'animation' ? 'object-contain p-2' : 'object-cover'
        }`}
      />
    );
  }

  if (entry.kind === 'video') {
    return (
      <video
        src={blobUrl}
        controls
        playsInline
        className="w-full h-32 rounded-xl object-cover border border-slate-200 bg-black"
      />
    );
  }

  return (
    <audio
      src={blobUrl}
      controls
      className="w-full h-9"
    />
  );
};

function daysRemaining(retainUntilIso: string): number {
  const ms = new Date(retainUntilIso).getTime() - Date.now();
  return Math.max(1, Math.ceil(ms / (24 * 60 * 60 * 1000)));
}

export const RecycleBinModal: React.FC = () => {
  const {
    isDeveloperAuthenticated,
    showRecycleBinModal,
    closeRecycleBin,
    authHeaders,
    handleUnauthorized,
    refreshContextualMedia,
    refreshRecycleBinCount,
  } = useDeveloperMode();

  const [items, setItems] = useState<RecycleBinEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | ContextualMediaKind>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadBin = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/dev/recycle-bin', {
        headers: authHeaders(),
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as { items?: RecycleBinEntry[] };
        setItems(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      setFeedback('Could not load Recycle Bin right now.');
    } finally {
      setLoading(false);
    }
  }, [authHeaders, handleUnauthorized]);

  useEffect(() => {
    if (showRecycleBinModal && isDeveloperAuthenticated) {
      setFeedback(null);
      setConfirmDeleteId(null);
      void loadBin();
    }
  }, [showRecycleBinModal, isDeveloperAuthenticated, loadBin]);

  if (!showRecycleBinModal || !isDeveloperAuthenticated) return null;

  const filtered = filter === 'all' ? items : items.filter((i) => i.kind === filter);

  const handleRestoreOne = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/dev/recycle-bin/${encodeURIComponent(id)}/restore`, {
        method: 'POST',
        headers: authHeaders(),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setFeedback(data.error || 'Could not restore this item.');
        return;
      }
      await Promise.all([loadBin(), refreshContextualMedia(), refreshRecycleBinCount()]);
      setFeedback('Restored back to its original learning item.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRestoreAll = async () => {
    setBusyId('restore-all');
    setFeedback(null);
    try {
      const res = await fetch('/api/dev/recycle-bin/restore-all', {
        method: 'POST',
        headers: authHeaders(),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      if (res.ok) {
        await Promise.all([loadBin(), refreshContextualMedia(), refreshRecycleBinCount()]);
        setFeedback('All Recycle Bin items restored to their original learning items.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handlePermanentDelete = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/dev/recycle-bin/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({ confirm: true }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      if (res.ok) {
        setConfirmDeleteId(null);
        await Promise.all([loadBin(), refreshRecycleBinCount()]);
        setFeedback('Item permanently deleted.');
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Developer Recycle Bin"
      onClick={closeRecycleBin}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-r from-amber-50 to-orange-50/70 border-b border-amber-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-amber-600 text-white flex items-center justify-center">
              <Trash2 className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Media Recycle Bin
              </h2>
              <p className="text-xs text-slate-600">
                Deleted animations, audio, images &amp; videos stay recoverable for at least 30 days
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => void handleRestoreAll()}
                disabled={busyId !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore All
              </button>
            )}
            <button
              type="button"
              onClick={closeRecycleBin}
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-white transition-colors"
              aria-label="Close Recycle Bin"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 px-5 py-2.5 border-b border-slate-100 bg-slate-50/60 overflow-x-auto">
          {(
            [
              { id: 'all', label: `All (${items.length})` },
              {
                id: 'animation',
                label: `Animations (${items.filter((i) => i.kind === 'animation').length})`,
              },
              {
                id: 'image',
                label: `Images (${items.filter((i) => i.kind === 'image').length})`,
              },
              {
                id: 'video',
                label: `Videos (${items.filter((i) => i.kind === 'video').length})`,
              },
              {
                id: 'audio',
                label: `Audio (${items.filter((i) => i.kind === 'audio').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                filter === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {feedback && (
          <div className="mx-5 mt-3 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-900">
            {feedback}
          </div>
        )}

        {/* Item List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500 font-medium">
              Loading Recycle Bin…
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Trash2 className="w-8 h-8 mx-auto text-slate-300" />
              <p className="text-sm font-bold text-slate-600">Recycle Bin is empty</p>
              <p className="text-xs text-slate-400">
                Any deleted or replaced custom media appears here automatically for 30 days.
              </p>
            </div>
          ) : (
            filtered.map((entry) => {
              const daysLeft = daysRemaining(entry.retainUntil);
              const isConfirming = confirmDeleteId === entry.id;
              return (
                <div
                  key={entry.id}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-700">
                        {entry.kind === 'image' ? (
                          <ImageIcon className="w-3.5 h-3.5" />
                        ) : entry.kind === 'video' ? (
                          <Film className="w-3.5 h-3.5" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        <span className="uppercase">{entry.kind}</span>
                        <span>·</span>
                        <span className="truncate text-slate-500">
                          {entry.sectionLabel} › {entry.topicLabel}
                        </span>
                      </div>
                      <div className="text-sm font-extrabold text-slate-900 truncate mt-0.5">
                        {entry.sanskritText || entry.itemLabel}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Deleted {new Date(entry.deletedAt).toLocaleString()} · Protected {daysLeft}{' '}
                        more day{daysLeft === 1 ? '' : 's'}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleRestoreOne(entry.id)}
                        disabled={busyId !== null}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restore
                      </button>

                      {!isConfirming ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(entry.id)}
                          disabled={busyId !== null}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete Forever
                        </button>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handlePermanentDelete(entry.id)}
                            disabled={busyId !== null}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <AuthenticatedBinPreview entry={entry} authHeaders={authHeaders} />
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
