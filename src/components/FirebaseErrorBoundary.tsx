import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../firebase';

interface FirebaseErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class FirebaseErrorBoundary extends React.Component<
  { children: React.ReactNode },
  FirebaseErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuotaError: false };
  }

  static getDerivedStateFromError(error: Error): FirebaseErrorBoundaryState {
    const raw = error?.message || 'An unexpected error occurred.';
    const isQuotaError = /Quota exceeded/i.test(raw);
    return {
      hasError: true,
      message: raw,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error) {
    console.error('[ShabdaFun Boundary]', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const upgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen bg-[#F2F2F7] dark:bg-[#0B0F17] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/12 rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                {this.state.isQuotaError
                  ? 'Daily Free Database Quota Reached'
                  : 'Something went wrong'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Your saved progress remains safe in ShabdaFun.
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">
            {this.state.isQuotaError
              ? 'The free Firestore daily read quota has been reached for today. It resets automatically tomorrow, or you can view database limits in the Firebase Console.'
              : 'We hit a temporary issue loading this view. Tap Reload to continue learning with Manduka.'}
          </p>

          {this.state.isQuotaError && (
            <a
              href={upgradeUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-bold text-[#007AFF] dark:text-[#0A84FF] hover:underline"
            >
              Open Firestore database settings
            </a>
          )}

          <div className="pt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '', isQuotaError: false });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-sm font-bold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Reload ShabdaFun
            </button>
          </div>
        </div>
      </div>
    );
  }
}
