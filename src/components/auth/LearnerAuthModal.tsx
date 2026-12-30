import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useLearnerAuth, type AuthModalTab } from '../../contexts/LearnerAuthContext';
import { AGE_GROUP_LABELS, sanitizeNickname, type LearnerAgeGroup } from '../../../shared/learnerTypes';
import { MandukaFrog } from '../MandukaFrog';
import { PWAInstallButton } from '../PWAInstallButton';
import { MODAL_OVERLAY_VARIANTS, MODAL_PANEL_VARIANTS } from '../../utils/motionTokens';

const SANSKRIT_NICKNAME_PRESETS = [
  'सूर्यकिरणः',
  'कमलनेत्रा',
  'मण्डूकमित्रः',
  'हंसराजः',
  'ताराबाला',
  'विद्याधरः',
  'चन्द्रिका',
  'मयूरप्रियः',
];

const AVATAR_EMBLEMS = ['🐸', '🪷', '☀️', '🦚', '🐘', '🌙', '⭐', '📚'];

function formatFirebaseAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in your Firebase Console (Authentication → Sign-in method → Email/Password). Use Continue with Google right away, or enable Email/Password in Firebase Console.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Try signing in or resetting your password.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Email or password did not match. Double-check your details or use Forgot Password.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Please choose a stronger password (at least 6 characters).';
  }
  if (raw.includes('auth/popup-closed-by-user') || raw.includes('auth/cancelled-popup-request')) {
    return 'Sign-in window was closed before finishing. Tap Continue with Google to try again.';
  }
  if (raw.includes('auth/popup-blocked')) {
    return 'Your browser blocked the Google sign-in window. If you opened ShabdaFun inside WhatsApp or Instagram, open it in Google Chrome and try again.';
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return 'Google sign-in is not enabled on this preview domain. Please open the main ShabdaFun link in Chrome or sign in with Email.';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'Unable to reach Google right now. Please check your internet connection and try again.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Too many attempts right now. Please wait a minute and try again.';
  }
  return raw.replace(/^Firebase:\s*/i, '') || 'Could not complete sign-in. Please try again.';
}

export const LearnerAuthModal: React.FC = () => {
  const {
    firebaseUser,
    profile,
    syncStatus,
    lastSyncedAtIso,
    needsEmailVerification,
    authModalOpen,
    authModalTab,
    openAuthModal,
    closeAuthModal,
    signInWithGoogle,
    registerWithEmail,
    signInWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshVerificationStatus,
    completeOnboarding,
    updateSettings,
    signOutLearner,
    refreshLearnerData,
  } = useLearnerAuth();

  const [tab, setTab] = useState<AuthModalTab>(authModalTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Child-safe educational profile fields (no public PII)
  const [nickname, setNickname] = useState('');
  const [ageGroup, setAgeGroup] = useState<LearnerAgeGroup>('8-10');
  const [avatarSeed, setAvatarSeed] = useState(0);
  const [parentConsentConfirmed, setParentConsentConfirmed] = useState(false);
  const [leaderboardOptIn, setLeaderboardOptIn] = useState(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setTab(authModalTab);
    setError(null);
    setNotice(null);
    if (profile) {
      setNickname(profile.nickname);
      setAgeGroup(profile.ageGroup);
      setAvatarSeed(profile.avatarSeed % AVATAR_EMBLEMS.length);
      setParentConsentConfirmed(profile.parentConsentConfirmed);
      setLeaderboardOptIn(profile.leaderboardOptIn);
    } else if (firebaseUser && !nickname) {
      const suggestion =
        SANSKRIT_NICKNAME_PRESETS[Math.floor(Math.random() * SANSKRIT_NICKNAME_PRESETS.length)];
      setNickname(suggestion);
    }
  }, [authModalTab, authModalOpen, profile, firebaseUser]);

  // Rendered inside AnimatePresence below for smooth 460ms open/close transitions

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await signInWithEmail(email, password);
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const cleanNick = sanitizeNickname(nickname);
    if (cleanNick.length < 2) {
      setError('Please pick a nickname (2–32 characters) for your Sanskrit profile.');
      return;
    }
    if (!parentConsentConfirmed) {
      setError('Please confirm parent or guardian permission for creating a child learner account.');
      return;
    }
    setBusy(true);
    try {
      await registerWithEmail({
        email,
        password,
        nickname: cleanNick,
        ageGroup,
        avatarSeed,
        parentConsentConfirmed,
        leaderboardOptIn,
      });
      setNotice('Account created! Please check your inbox and verify your email to unlock cloud saving.');
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError('Enter the email address linked to your account.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setNotice('Password reset link sent! Check your email inbox (and spam folder).');
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const cleanNick = sanitizeNickname(nickname);
    if (cleanNick.length < 2) {
      setError('Please enter a nickname between 2 and 32 characters (never use your real full name).');
      return;
    }
    if (!parentConsentConfirmed) {
      setError('Parent or guardian consent is required to save child learner progress.');
      return;
    }
    setBusy(true);
    try {
      if (profile) {
        await updateSettings({
          nickname: cleanNick,
          ageGroup,
          avatarSeed,
          parentConsentConfirmed,
          leaderboardOptIn,
        });
      } else {
        await completeOnboarding({
          nickname: cleanNick,
          ageGroup,
          avatarSeed,
          parentConsentConfirmed,
          leaderboardOptIn,
        });
      }
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {authModalOpen && (
        <motion.div
          key="learner-auth-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Learner Account & Privacy"
          variants={MODAL_OVERLAY_VARIANTS}
          initial="initial"
          animate="animate"
          exit="exit"
          onClick={closeAuthModal}
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[6px] flex items-center justify-center p-4 overflow-y-auto"
        >
          <motion.div
            key="learner-auth-panel"
            variants={MODAL_PANEL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="glass-modal relative w-full max-w-lg rounded-3xl overflow-hidden my-auto"
          >
            {/* Top Modal Header */}
            <div className="px-6 pt-6 pb-4 border-b border-slate-900/[0.08] dark:border-white/10 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-50/75 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30 flex items-center justify-center shrink-0">
              <MandukaFrog pose="happy" className="w-10 h-9" />
            </div>
            <div>
              <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white leading-tight">
                {tab === 'settings'
                  ? 'Learner Account & Privacy'
                  : tab === 'onboarding'
                    ? 'Set Up Your Sanskrit Profile'
                    : tab === 'reset'
                      ? 'Reset Password'
                      : tab === 'register'
                        ? 'Create Learner Account'
                        : 'Sign In to ShabdaFun'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Permanent cloud scores across devices · Child-safe nicknames only
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close account modal"
            className="glass-control arcade-press w-9 h-9 rounded-xl text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[82dvh] overflow-y-auto">
          {error && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 px-4 py-3 text-xs font-semibold text-rose-800 dark:text-rose-200 leading-relaxed">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200 leading-relaxed">
              {notice}
            </div>
          )}

          {/* Email Verification Gate for newly registered Email/Password accounts */}
          {firebaseUser && needsEmailVerification && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-extrabold text-amber-900 dark:text-amber-200">
                  <MailCheck className="w-4 h-4" />
                  Verify Your Email Address
                </div>
                <p className="text-xs text-amber-800 dark:text-amber-200/90 leading-relaxed">
                  We sent a verification link to <strong>{firebaseUser.email}</strong>. Click the link in your email to activate permanent cloud score saving, then tap the button below.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError(null);
                    try {
                      const ok = await refreshVerificationStatus();
                      if (!ok) {
                        setError('Email is not verified yet. Please click the link in your inbox first.');
                      } else {
                        setNotice('Email verified! Setting up your Sanskrit profile...');
                      }
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="arcade-press flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white text-sm font-bold shadow-[0_3px_0_#1E3A8A] cursor-pointer"
                >
                  I Verified My Email
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await resendVerificationEmail();
                      setNotice('Verification email resent!');
                    } catch (err) {
                      setError(formatFirebaseAuthError(err));
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#29344D] text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Resend Link
                </button>
              </div>
              <button
                type="button"
                onClick={() => void signOutLearner()}
                className="w-full text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                Sign out and choose another account
              </button>
            </div>
          )}

          {/* Unauthenticated Login / Register / Reset Views */}
          {!firebaseUser && (
            <>
              {/* Primary Google Sign-In for Instant Cross-Device Sync */}
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleSignIn()}
                  className="arcade-press w-full min-h-[50px] px-4 py-3 rounded-2xl bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] disabled:opacity-60 text-white text-sm font-extrabold flex items-center justify-center gap-2.5 shadow-[0_4px_0_#1E3A8A] transition-all cursor-pointer"
                >
                  <span
                    className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0"
                    aria-hidden="true"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                      />
                    </svg>
                  </span>
                  {busy ? 'Connecting to Google...' : 'Sign in with Google'}
                </button>
                <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                  Syncs your exact lesson, scores, stars, and pronunciation history across phone, tablet, and laptop.
                </p>
              </div>

              <div className="flex items-center gap-3 text-[11px] font-bold text-slate-400">
                <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                <span>OR USE EMAIL &amp; PASSWORD</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
              </div>

              {/* Segmented Auth Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-[#212A3E] text-xs font-bold">
                {(
                  [
                    { id: 'login', label: 'Sign In' },
                    { id: 'register', label: 'Create Account' },
                    { id: 'reset', label: 'Forgot Password' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setError(null);
                      setNotice(null);
                    }}
                    className={`min-h-[38px] rounded-xl transition-colors cursor-pointer ${
                      tab === item.id
                        ? 'bg-white dark:bg-[#182030] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {tab === 'login' && (
                <form onSubmit={handleEmailLogin} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      placeholder="parent-or-learner@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#212A3E] text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        placeholder="Enter password"
                        className="w-full px-3.5 py-2.5 pr-11 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#212A3E] text-sm text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="arcade-press w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-bold hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Signing in...' : 'Sign In'}
                  </button>
                </form>
              )}

              {tab === 'register' && (
                <form onSubmit={handleEmailRegister} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Email (Private)
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                        placeholder="parent@example.com"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#212A3E] text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Password (6+ chars)
                      </label>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="new-password"
                        placeholder="Create password"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#212A3E] text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Sanskrit Nickname (Public — never use your real full name)
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={32}
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder="e.g., सूर्यकिरणः or MandukaStar"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#212A3E] text-sm font-devanagari text-slate-900 dark:text-white"
                    />
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {SANSKRIT_NICKNAME_PRESETS.slice(0, 4).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setNickname(preset)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#212A3E] hover:bg-blue-50 dark:hover:bg-blue-500/20 text-xs font-devanagari font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      Age Group (Matches fair competition group)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['5-7', '8-10', '11-14'] as LearnerAgeGroup[]).map((grp) => (
                        <button
                          key={grp}
                          type="button"
                          onClick={() => setAgeGroup(grp)}
                          className={`p-2.5 rounded-xl border text-center cursor-pointer transition-all ${
                            ageGroup === grp
                              ? 'bg-blue-50 dark:bg-blue-500/20 border-[#1D4ED8] text-[#1D4ED8] dark:text-[#60A5FA]'
                              : 'bg-white dark:bg-[#212A3E] border-slate-200 dark:border-white/12 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div className="text-xs font-extrabold">{AGE_GROUP_LABELS[grp].label}</div>
                          <div className="font-devanagari text-[11px] opacity-80">
                            {AGE_GROUP_LABELS[grp].sanskrit}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={parentConsentConfirmed}
                      onChange={(e) => setParentConsentConfirmed(e.target.checked)}
                      className="mt-0.5 rounded"
                    />
                    <span>
                      I confirm a parent or guardian approves this learner account. Only my chosen nickname is ever shown; email stays private.
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={leaderboardOptIn}
                      onChange={(e) => setLeaderboardOptIn(e.target.checked)}
                      className="mt-0.5 rounded"
                    />
                    <span>Show my nickname on the age-group Global Leaderboard &amp; allow Challenges</span>
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="arcade-press w-full min-h-[44px] rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white text-sm font-bold shadow-[0_3px_0_#047857] disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Creating Account...' : 'Create Learner Account'}
                  </button>
                </form>
              )}

              {tab === 'reset' && (
                <form onSubmit={handlePasswordReset} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Account Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="parent-or-learner@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#212A3E] text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="arcade-press w-full min-h-[44px] rounded-xl bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white text-sm font-bold shadow-[0_3px_0_#1E3A8A] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    {busy ? 'Sending...' : 'Send Password Reset Email'}
                  </button>
                </form>
              )}
            </>
          )}

          {/* Verified User Onboarding OR Account Settings */}
          {firebaseUser && !needsEmailVerification && (tab === 'onboarding' || tab === 'settings') && (
            <form onSubmit={handleProfileSave} className="space-y-4">
              {profile && (
                <div className="rounded-2xl bg-slate-50 dark:bg-[#212A3E]/90 border border-slate-200/80 dark:border-white/10 p-3.5 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-500 dark:text-slate-400">Learner ID</div>
                    <div className="font-mono font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                      {profile.uid.slice(0, 12)}…
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-slate-500 dark:text-slate-400">Member Since</div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                      {new Date(profile.createdAtIso).toLocaleDateString()}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Choose Your Sanskrit Nickname (Never use your real full name or email)
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={32}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="e.g., मण्डूकमित्रः"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#212A3E] text-base font-devanagari font-bold text-slate-900 dark:text-white"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {SANSKRIT_NICKNAME_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setNickname(preset)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#212A3E] hover:bg-blue-50 dark:hover:bg-blue-500/20 text-xs font-devanagari font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Choose Avatar Emblem
                </label>
                <div className="grid grid-cols-8 gap-1.5">
                  {AVATAR_EMBLEMS.map((emblem, idx) => (
                    <button
                      key={emblem}
                      type="button"
                      onClick={() => setAvatarSeed(idx)}
                      className={`h-10 rounded-xl border text-lg flex items-center justify-center cursor-pointer transition-all ${
                        avatarSeed === idx
                          ? 'bg-blue-50 dark:bg-blue-500/20 border-[#1D4ED8] scale-105'
                          : 'bg-white dark:bg-[#212A3E] border-slate-200 dark:border-white/10'
                      }`}
                    >
                      {emblem}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Age Group (For fair age-grouped competition)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['5-7', '8-10', '11-14'] as LearnerAgeGroup[]).map((grp) => (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setAgeGroup(grp)}
                      className={`p-3 rounded-xl border text-center cursor-pointer transition-all ${
                        ageGroup === grp
                          ? 'bg-blue-50 dark:bg-blue-500/20 border-[#1D4ED8] text-[#1D4ED8] dark:text-[#60A5FA]'
                          : 'bg-white dark:bg-[#212A3E] border-slate-200 dark:border-white/12 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="text-xs font-extrabold">{AGE_GROUP_LABELS[grp].label}</div>
                      <div className="font-devanagari text-xs opacity-80 mt-0.5">
                        {AGE_GROUP_LABELS[grp].sanskrit}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-[#212A3E]/80 border border-slate-200/80 dark:border-white/10 p-3.5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-slate-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Child Privacy &amp; Safety Controls
                </div>

                <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={parentConsentConfirmed}
                    onChange={(e) => setParentConsentConfirmed(e.target.checked)}
                    className="mt-0.5 rounded"
                  />
                  <span>
                    Parent/guardian permission confirmed for storing educational exercise scores under this nickname.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={leaderboardOptIn}
                    onChange={(e) => setLeaderboardOptIn(e.target.checked)}
                    className="mt-0.5 rounded"
                  />
                  <span>
                    Participate in the Global Leaderboard &amp; Challenge Mode (displays only my nickname and age group — never email or real name). Turn off at any time to hide from rankings.
                  </span>
                </label>
              </div>

              {tab === 'settings' && (
                <div className="space-y-2">
                  <PWAInstallButton variant="settings" />
                  <button
                    type="button"
                    onClick={() => {
                      window.dispatchEvent(new CustomEvent('shabdafun:open-offline-center'));
                    }}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl border border-sky-200 dark:border-sky-500/35 bg-sky-50 dark:bg-sky-950/35 hover:bg-sky-100 dark:hover:bg-sky-900/45 text-[#1D4ED8] dark:text-sky-300 text-xs sm:text-sm font-extrabold cursor-pointer"
                  >
                    Manage Offline Lessons, Audio &amp; Storage
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={busy}
                  className="arcade-press flex-1 min-h-[46px] px-5 py-2.5 rounded-2xl bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_3px_0_#1E3A8A] disabled:opacity-60 cursor-pointer"
                >
                  {profile ? <CheckCircle2 className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                  {busy
                    ? 'Saving...'
                    : profile
                      ? 'Save Account Settings'
                      : 'Start Learning with Cloud Sync'}
                </button>

                {profile && (
                  <button
                    type="button"
                    onClick={() => void signOutLearner()}
                    className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-[#212A3E] hover:bg-rose-50 dark:hover:bg-rose-500/15 text-slate-700 dark:text-slate-200 hover:text-rose-700 dark:hover:text-rose-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                )}
              </div>

              {profile && (
                <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-2">
                  <div className="rounded-xl bg-slate-50 dark:bg-[#212A3E]/80 border border-slate-200/70 dark:border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                      {syncStatus === 'offline' ? (
                        <CloudOff className="w-3.5 h-3.5 text-amber-500" />
                      ) : (
                        <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      )}
                      {syncStatus === 'syncing'
                        ? 'Syncing cloud progress…'
                        : syncStatus === 'offline'
                          ? 'Offline — changes queued'
                          : lastSyncedAtIso
                            ? `Synced · ${new Date(lastSyncedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                            : 'Cloud sync active'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void refreshLearnerData()}
                      className="inline-flex items-center gap-1 font-bold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                      Sync Now
                    </button>
                  </div>
                  {firebaseUser.email && (
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="truncate">Google account (private): {firebaseUser.email}</span>
                      <button
                        type="button"
                        onClick={() => openAuthModal('reset')}
                        className="font-bold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer shrink-0 ml-2"
                      >
                        Reset Password
                      </button>
                    </div>
                  )}
                </div>
              )}
            </form>
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
