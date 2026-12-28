import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../firebase';
import { shouldDeleteCacheOnAppUpdate } from '../utils/appVersion';
import { isChunkLoadError } from '../utils/lazyWithRetry';

interface FirebaseErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
  isChunkError: boolean;
  reloading: boolean;
}

export class FirebaseErrorBoundary extends React.Component<
  { children: React.ReactNode },
  FirebaseErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isQuotaError: false,
      isChunkError: false,
      reloading: false,
    };
  }

  static getDerivedStateFromError(error: Error): FirebaseErrorBoundaryState {
    const raw = error?.message || 'An unexpected error occurred.';
    const isQuotaError = /Quota exceeded/i.test(raw);
    const isChunkError = isChunkLoadError(error);
    return {
      hasError: true,
      message: raw,
      isQuotaError,
      isChunkError,
      reloading: false,
    };
  }

  componentDidCatch(error: Error) {
    console.error('[ShabdaFun Boundary]', error);
  }

  private handleSafeReload = async () => {
    if (this.state.reloading) return;
    this.setState({ reloading: true });
    try {
      // Clear ONLY obsolete app-shell caches — never touch VEXYL audio, IndexedDB, Firebase Auth, or localStorage
      if (typeof window !== 'undefined' && 'caches' in window) {
        const names = await window.caches.keys();
        await Promise.all(
          names
            .filter((name) => shouldDeleteCacheOnAppUpdate(name))
            .map((name) => window.caches.delete(name).catch(() => false)),
        );
      }
    } catch {
      // Non-fatal
    }
    this.setState({
      hasError: false,
      message: '',
      isQuotaError: false,
      isChunkError: false,
      reloading: false,
    });
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const upgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    return (
      <div className="min-h-screen bg-[#FAF7F0] dark:bg-[#0E131D] flex items-center justify-center p-5 sm:p-6">
        <div className="max-w-lg w-full bg-white dark:bg-[#182030] border border-slate-200 dark:border-white/12 rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                {this.state.isQuotaError
                  ? 'Daily Free Database Quota Reached'
                  : this.state.isChunkError
                    ? isOffline
                      ? 'This screen needs an internet connection'
                      : 'ShabdaFun was just updated'
                    : 'Something went wrong'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Your saved progress and account remain safe in ShabdaFun.
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">
            {this.state.isQuotaError
              ? 'The free Firestore daily read quota has been reached for today. It resets automatically tomorrow, or you can view database limits in the Firebase Console.'
              : this.state.isChunkError
                ? isOffline
                  ? 'You appear to be offline and this section has not been cached on your device yet. Reconnect and tap Reload.'
                  : 'A newer version of ShabdaFun is ready or the connection dropped while loading this section. Tap Reload to load the latest files cleanly.'
                : 'We hit a temporary issue loading this screen. Tap Reload to continue learning with Manduka.'}
          </p>

          {this.state.isQuotaError && (
            <a
              href={upgradeUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-bold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline"
            >
              Open Firestore database settings
            </a>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={this.state.reloading}
              onClick={() => void this.handleSafeReload()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${this.state.reloading ? 'animate-spin' : ''}`} />
              {this.state.reloading ? 'Reloading…' : 'Reload ShabdaFun'}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
