import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Loader2, ShieldCheck, X } from 'lucide-react';
import type { DeveloperRole } from '../../../shared/tempDeveloperTypes';
import { useDeveloperMode } from '../../contexts/DeveloperModeContext';

interface DeveloperLoginModalProps {
  onSuccess: (role: DeveloperRole) => void;
}

const GoogleMark: React.FC = () => (
  <svg
    className="w-5 h-5 shrink-0"
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24A7.19 7.19 0 0 1 4.9 12c0-.78.14-1.54.38-2.24V6.62H1.29A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

export const DeveloperLoginModal: React.FC<DeveloperLoginModalProps> = ({ onSuccess }) => {
  const {
    showDeveloperLoginModal,
    closeDeveloperLoginModal,
    signInDeveloperWithGoogle,
  } = useDeveloperMode();

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!showDeveloperLoginModal) {
      setErrorMsg(null);
      setSubmitting(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        closeDeveloperLoginModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showDeveloperLoginModal, submitting, closeDeveloperLoginModal]);

  const handleContinueWithGoogle = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    const result = await signInDeveloperWithGoogle();
    setSubmitting(false);
    if (result.ok) {
      onSuccess(result.role);
    } else {
      setErrorMsg(result.error);
    }
  };

  return (
    <AnimatePresence>
      {showDeveloperLoginModal && (
        <motion.div
          key="developer-login-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={() => {
            if (!submitting) closeDeveloperLoginModal();
          }}
          className="fixed inset-0 z-[85] flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
        >
          <motion.div
            key="developer-login-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="developer-login-title"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#141B29] border border-slate-200/80 dark:border-white/10 shadow-2xl p-6 sm:p-7 relative"
          >
            <button
              type="button"
              onClick={closeDeveloperLoginModal}
              disabled={submitting}
              aria-label="Close Developer Login"
              className="absolute top-4 right-4 w-9 h-9 rounded-xl inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/10 border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-slate-200 mb-4">
                <ShieldCheck className="w-6 h-6" aria-hidden="true" />
              </div>

              <h2
                id="developer-login-title"
                className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight"
              >
                Developer Login
              </h2>

              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xs">
                Exclusively for authorised developers. Sign in with your verified Google account to continue.
              </p>

              {errorMsg && (
                <div
                  role="alert"
                  className="mt-5 w-full rounded-2xl border border-rose-200 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/45 px-4 py-3 text-left flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="text-xs sm:text-[13px] font-semibold text-rose-800 dark:text-rose-200 leading-snug">
                    {errorMsg}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleContinueWithGoogle()}
                disabled={submitting}
                className="mt-6 w-full min-h-[48px] px-5 py-3 rounded-2xl bg-white dark:bg-[#1E273A] hover:bg-slate-50 dark:hover:bg-[#253048] border border-slate-300/90 dark:border-white/15 shadow-sm hover:shadow text-sm font-bold text-slate-800 dark:text-white inline-flex items-center justify-center gap-3 transition-all cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-slate-600 dark:text-slate-300" aria-hidden="true" />
                    <span>Verifying developer access…</span>
                  </>
                ) : (
                  <>
                    <GoogleMark />
                    <span>Continue with Google</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={closeDeveloperLoginModal}
                disabled={submitting}
                className="mt-4 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
              >
                Back to ShabdaFun
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
