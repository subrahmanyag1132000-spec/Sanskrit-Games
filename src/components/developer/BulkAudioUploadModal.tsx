import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { useDeveloperMode } from '../../contexts/DeveloperModeContext';
import { AdminBulkAudioUploader } from '../admin/AdminBulkAudioUploader';
import { refreshDevVoiceManifest } from '../../utils/audioAssetManager';

export const BulkAudioUploadModal: React.FC = () => {
  const {
    isDeveloperAuthenticated,
    showBulkAudioModal,
    closeBulkAudioUploader,
    authHeaders,
    refreshContextualMedia,
  } = useDeveloperMode();

  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!showBulkAudioModal) {
      setToast(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeBulkAudioUploader();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showBulkAudioModal, closeBulkAudioUploader]);

  if (!isDeveloperAuthenticated || !showBulkAudioModal) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bulk Audio Uploader"
      className="fixed inset-0 z-[85] bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-2 sm:p-5 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeBulkAudioUploader();
        }
      }}
    >
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col my-auto rounded-2xl bg-white dark:bg-[#1C1C1E] border border-teal-200 dark:border-teal-500/30 shadow-2xl overflow-hidden">
        {/* Always-visible sticky top close bar */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 bg-slate-50 dark:bg-[#242426] border-b border-slate-200 dark:border-white/10">
          <span className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-zinc-100">
            Developer Bulk Audio Uploader
          </span>
          <button
            type="button"
            onClick={closeBulkAudioUploader}
            aria-label="Close Bulk Audio Uploader"
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#323236] border border-slate-300 dark:border-white/15 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 dark:hover:bg-rose-950/50 dark:hover:text-rose-300 text-slate-700 dark:text-zinc-100 text-xs font-bold transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 shrink-0" />
            Close
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 space-y-3">
          {toast && (
            <div
              role="status"
              className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 border shadow-sm ${
                toast.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/90 border-emerald-200 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-100'
                  : 'bg-rose-50 dark:bg-rose-950/90 border-rose-200 dark:border-rose-500/40 text-rose-900 dark:text-rose-100'
              }`}
            >
              <span className="flex items-center gap-2">
                {toast.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                {toast.message}
              </span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-xs opacity-70 hover:opacity-100 px-1 cursor-pointer"
                aria-label="Dismiss message"
              >
                ✕
              </button>
            </div>
          )}

          <AdminBulkAudioUploader
            authHeaders={authHeaders}
            onClose={closeBulkAudioUploader}
            onComplete={async () => {
              await Promise.allSettled([refreshDevVoiceManifest(), refreshContextualMedia()]);
            }}
            onToast={(type, message) => setToast({ type, message })}
          />
        </div>

        {/* Always-visible bottom close footer */}
        <div className="shrink-0 flex items-center justify-end gap-2 px-4 sm:px-5 py-2.5 bg-slate-50 dark:bg-[#242426] border-t border-slate-200 dark:border-white/10">
          <button
            type="button"
            onClick={closeBulkAudioUploader}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-4 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 text-xs font-bold transition-opacity cursor-pointer"
          >
            Done &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
};
