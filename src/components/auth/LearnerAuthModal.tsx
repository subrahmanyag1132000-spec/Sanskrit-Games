import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useLearnerAuth, type AuthModalTab } from '../../contexts/LearnerAuthContext';
import { AGE_GROUP_LABELS, sanitizeNickname, type LearnerAgeGroup } from '../../../shared/learnerTypes';
import {
  getGuestProgressSummary,
  setGuestTransferPreference,
  shouldTransferGuestProgress,
  type GuestProgressSummary,
} from '../../utils/progress';
import {
  PASSWORD_RESET_GENERIC_CONFIRMATION,
  computeSafeModalShift,
  evaluatePasswordStrength,
  getAuthErrorCode,
  mapAuthErrorToFriendly,
  validateLoginForm,
  validateNewPasswordForm,
  validateProfileForm,
  validateRegisterForm,
  validateResetEmailField,
  type AuthFieldKey,
  type FieldErrors,
} from '../../utils/authValidation';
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

const TAB_PANEL_VARIANTS = {
  initial: { opacity: 0, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: 0.16, ease: [0.4, 0, 1, 1] as const },
  },
};

const ERROR_MSG_VARIANTS = {
  initial: { opacity: 0, y: -4 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const },
  },
  exit: {
    opacity: 0,
    y: -3,
    transition: { duration: 0.14, ease: [0.4, 0, 1, 1] as const },
  },
};

const FIELD_SHAKE_KEYFRAMES = [0, -7, 7, -4, 3, 0];
const FIELD_SHAKE_TRANSITION = { duration: 0.36, ease: [0.22, 1, 0.36, 1] as const };

function getInputClassName(hasError: boolean, isValid: boolean, extra = ''): string {
  const base =
    'w-full px-3.5 py-2.5 rounded-xl border text-sm text-slate-900 dark:text-white transition-[border-color,background-color,box-shadow] duration-200 focus:outline-none focus:ring-2';
  const state = hasError
    ? 'border-rose-500 dark:border-rose-400 bg-rose-50/75 dark:bg-rose-500/12 focus:border-rose-500 focus:ring-rose-500/20'
    : isValid
      ? 'border-emerald-400/85 dark:border-emerald-500/55 bg-emerald-50/35 dark:bg-emerald-500/8 focus:border-emerald-500 focus:ring-emerald-500/20'
      : 'border-slate-300 dark:border-white/15 bg-white dark:bg-[#212A3E] focus:border-[#1D4ED8] focus:ring-blue-500/20';
  return `${base} ${state} ${extra}`.trim();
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
    passwordResetCode,
    authModalNotice,
    clearAuthModalNotice,
    clearPasswordResetCode,
    openAuthModal,
    closeAuthModal,
    registerWithEmail,
    signInWithEmail,
    sendPasswordReset,
    verifyResetCode,
    confirmResetPassword,
    resendVerificationEmail,
    refreshVerificationStatus,
    completeOnboarding,
    updateSettings,
    signOutLearner,
    refreshLearnerData,
  } = useLearnerAuth();

  const prefersReducedMotion = useReducedMotion();

  const [tab, setTab] = useState<AuthModalTab>(authModalTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Forgot-password & Firebase reset-link confirmation states (in memory only)
  const [resetSent, setResetSent] = useState(false);
  const [confirmResetStatus, setConfirmResetStatus] = useState<
    'verifying' | 'ready' | 'expired' | 'invalid' | 'success'
  >('verifying');
  const [confirmResetEmail, setConfirmResetEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);

  // Child-safe educational profile fields (no public PII)
  const [nickname, setNickname] = useState('');
  const [ageGroup, setAgeGroup] = useState<LearnerAgeGroup>('8-10');
  const [avatarSeed, setAvatarSeed] = useState(0);
  const [parentConsentConfirmed, setParentConsentConfirmed] = useState(false);
  const [leaderboardOptIn, setLeaderboardOptIn] = useState(true);

  // Guest progress transfer option for newly registered accounts
  const [guestSummary, setGuestSummary] = useState<GuestProgressSummary | null>(null);
  const [transferGuestData, setTransferGuestData] = useState(true);

  // Validation & feedback state
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorHint, setErrorHint] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<Partial<Record<AuthFieldKey, boolean>>>({});
  const [notice, setNotice] = useState<string | null>(null);

  // Smooth GPU-friendly error animations
  const [modalShiftX, setModalShiftX] = useState(0);
  const [modalNudgeDir, setModalNudgeDir] = useState<1 | -1>(1);
  const [fieldShakeNonce, setFieldShakeNonce] = useState(0);
  const [shakingFields, setShakingFields] = useState<Partial<Record<AuthFieldKey, boolean>>>({});

  const modalPanelRef = useRef<HTMLDivElement | null>(null);
  const modalShiftTimerRef = useRef<number | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const confirmPasswordRef = useRef<HTMLInputElement | null>(null);
  const nicknameRef = useRef<HTMLInputElement | null>(null);
  const consentRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTab(authModalTab);
    setError(null);
    setErrorHint(null);
    setFieldErrors({});
    setTouched({});
    setShakingFields({});
    setModalShiftX(0);
    setResetSent(false);
    if (authModalOpen && authModalTab === 'reset' && firebaseUser?.email) {
      setEmail((prev) => prev || firebaseUser.email || '');
    }
    if (authModalOpen && !firebaseUser) {
      setGuestSummary(getGuestProgressSummary());
      setTransferGuestData(shouldTransferGuestProgress());
    }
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

  useEffect(() => {
    if (authModalOpen && authModalNotice) {
      setNotice(authModalNotice);
      clearAuthModalNotice();
    }
  }, [authModalOpen, authModalNotice, clearAuthModalNotice]);

  // Verify incoming Firebase password reset action code (never logged or persisted)
  useEffect(() => {
    if (!authModalOpen || tab !== 'confirm-reset') return;
    let cancelled = false;
    setError(null);
    setErrorHint(null);
    setFieldErrors({});
    setTouched({});
    setNewPassword('');
    setConfirmNewPassword('');
    setShowNewPassword(false);
    setShowConfirmNewPassword(false);

    if (!passwordResetCode || passwordResetCode.trim().length < 6) {
      setConfirmResetStatus('invalid');
      setError('This password reset link is missing or invalid. Please request a new reset link.');
      return;
    }

    setConfirmResetStatus('verifying');
    void verifyResetCode(passwordResetCode)
      .then((verifiedEmail) => {
        if (cancelled) return;
        setConfirmResetEmail(verifiedEmail);
        setEmail(verifiedEmail);
        setConfirmResetStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        const code = getAuthErrorCode(err);
        const friendly = mapAuthErrorToFriendly(err, 'confirm-reset');
        setConfirmResetStatus(code === 'auth/expired-action-code' ? 'expired' : 'invalid');
        setError(friendly.message);
      });

    return () => {
      cancelled = true;
    };
  }, [authModalOpen, tab, passwordResetCode, verifyResetCode]);

  useEffect(() => {
    return () => {
      if (modalShiftTimerRef.current !== null) {
        window.clearTimeout(modalShiftTimerRef.current);
      }
    };
  }, []);

  const passwordStrength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const newPasswordStrength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);

  // Live validity booleans for subtle green success indicators on valid touched fields
  const isEmailFormatValid = useMemo(() => {
    const trimmed = email.trim();
    return Boolean(trimmed && !validateLoginForm(trimmed, 'placeholder1').email);
  }, [email]);

  const isPasswordReqMet = password.length >= 6;
  const isConfirmMatch = Boolean(confirmPassword) && confirmPassword === password;
  const isNewPasswordReqMet = newPassword.length >= 6;
  const isNewConfirmMatch = Boolean(confirmNewPassword) && confirmNewPassword === newPassword;
  const isNicknameValid = sanitizeNickname(nickname).length >= 2;

  const isRegisterReady = useMemo(
    () =>
      Object.keys(
        validateRegisterForm({
          email,
          password,
          confirmPassword,
          nickname,
          parentConsentConfirmed,
        }),
      ).length === 0,
    [email, password, confirmPassword, nickname, parentConsentConfirmed],
  );

  const triggerModalErrorNudge = () => {
    if (prefersReducedMotion) return;
    const panel = modalPanelRef.current;
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    const nextDir: 1 | -1 = modalNudgeDir === 1 ? -1 : 1;
    setModalNudgeDir(nextDir);
    const shift = computeSafeModalShift(rect, window.innerWidth, nextDir, 22, 16);
    if (shift === 0) {
      // Narrow mobile screen: gentle in-place settle instead of lateral overflow
      setModalShiftX(nextDir * 6);
    } else {
      setModalShiftX(shift);
    }
    if (modalShiftTimerRef.current !== null) {
      window.clearTimeout(modalShiftTimerRef.current);
    }
    modalShiftTimerRef.current = window.setTimeout(() => {
      setModalShiftX(0);
      modalShiftTimerRef.current = null;
    }, 520);
  };

  const triggerFieldShake = (fields: AuthFieldKey[]) => {
    if (prefersReducedMotion || fields.length === 0) return;
    const nextMap: Partial<Record<AuthFieldKey, boolean>> = {};
    for (const key of fields) nextMap[key] = true;
    setShakingFields(nextMap);
    setFieldShakeNonce((n) => n + 1);
  };

  const syncLiveFieldError = (field: AuthFieldKey, nextErr: string | undefined) => {
    setFieldErrors((prev) => {
      if (prev[field] === nextErr) return prev;
      const next = { ...prev };
      if (nextErr) next[field] = nextErr;
      else delete next[field];
      return next;
    });
  };

  const validateSingleLive = (
    field: AuthFieldKey,
    overrides?: Partial<{
      email: string;
      password: string;
      confirmPassword: string;
      nickname: string;
      parentConsentConfirmed: boolean;
    }>,
  ) => {
    const valEmail = overrides?.email ?? email;
    const valPassword = overrides?.password ?? password;
    const valConfirm = overrides?.confirmPassword ?? confirmPassword;
    const valNickname = overrides?.nickname ?? nickname;
    const valConsent = overrides?.parentConsentConfirmed ?? parentConsentConfirmed;

    if (tab === 'login') {
      const errs = validateLoginForm(valEmail, valPassword);
      syncLiveFieldError(field, errs[field]);
      return;
    }
    if (tab === 'register') {
      const errs = validateRegisterForm({
        email: valEmail,
        password: valPassword,
        confirmPassword: valConfirm,
        nickname: valNickname,
        parentConsentConfirmed: valConsent,
      });
      syncLiveFieldError(field, errs[field]);
      if (field === 'password' && touched.confirmPassword) {
        syncLiveFieldError('confirmPassword', errs.confirmPassword);
      }
      return;
    }
    if (tab === 'reset' && field === 'email') {
      const errs = validateResetEmailField(valEmail);
      syncLiveFieldError('email', errs.email);
      return;
    }
    if (tab === 'confirm-reset') {
      const errs = validateNewPasswordForm(valPassword, valConfirm);
      syncLiveFieldError(field, errs[field]);
      if (field === 'password' && touched.confirmPassword) {
        syncLiveFieldError('confirmPassword', errs.confirmPassword);
      }
      return;
    }
    if (tab === 'onboarding' || tab === 'settings') {
      const errs = validateProfileForm(valNickname, valConsent);
      syncLiveFieldError(field, errs[field]);
    }
  };

  const markTouchedAndValidate = (field: AuthFieldKey) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    validateSingleLive(field);
  };

  const focusFirstInvalidField = (errors: FieldErrors, order: AuthFieldKey[]) => {
    const first = order.find((key) => Boolean(errors[key]));
    if (!first) return;
    const refMap: Record<AuthFieldKey, React.RefObject<HTMLInputElement | null>> = {
      email: emailRef,
      password: passwordRef,
      confirmPassword: confirmPasswordRef,
      nickname: nicknameRef,
      parentConsent: consentRef,
    };
    const el = refMap[first].current;
    if (el) {
      el.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
      window.setTimeout(() => {
        el.focus({ preventScroll: true });
      }, 60);
    }
  };

  const renderFieldLabel = (
    htmlFor: string,
    label: string,
    field: AuthFieldKey,
    showSuccess = false,
  ) => (
    <label
      htmlFor={htmlFor}
      className={`flex items-center gap-1.5 text-xs font-bold mb-1 transition-colors duration-200 ${
        fieldErrors[field]
          ? 'text-rose-700 dark:text-rose-300'
          : showSuccess
            ? 'text-emerald-700 dark:text-emerald-300'
            : 'text-slate-700 dark:text-slate-300'
      }`}
    >
      <span>{label}</span>
      {fieldErrors[field] ? (
        <AlertCircle
          className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400 shrink-0"
          aria-hidden="true"
        />
      ) : showSuccess ? (
        <CheckCircle2
          className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400 shrink-0"
          aria-hidden="true"
        />
      ) : null}
    </label>
  );

  const renderFieldError = (field: AuthFieldKey, id: string) => (
    <AnimatePresence initial={false}>
      {fieldErrors[field] && (
        <motion.p
          key={`${field}-err`}
          id={id}
          role="alert"
          variants={prefersReducedMotion ? undefined : ERROR_MSG_VARIANTS}
          initial={prefersReducedMotion ? false : 'initial'}
          animate="animate"
          exit={prefersReducedMotion ? undefined : 'exit'}
          className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 flex items-start gap-1 leading-snug"
        >
          <AlertCircle className="w-3 h-3 mt-0.5 shrink-0" aria-hidden="true" />
          <span>{fieldErrors[field]}</span>
        </motion.p>
      )}
    </AnimatePresence>
  );

  const fieldShakeAnim = (field: AuthFieldKey) =>
    shakingFields[field] && !prefersReducedMotion
      ? { x: FIELD_SHAKE_KEYFRAMES }
      : { x: 0 };

  const handleExplicitClose = () => {
    setError(null);
    setErrorHint(null);
    setFieldErrors({});
    setShakingFields({});
    setModalShiftX(0);
    setNotice(null);
    setResetSent(false);
    setNewPassword('');
    setConfirmNewPassword('');
    closeAuthModal();
  };

  const handleTabSwitch = (nextTab: AuthModalTab, keepNotice?: string) => {
    setTab(nextTab);
    setError(null);
    setErrorHint(null);
    setFieldErrors({});
    setTouched({});
    setShakingFields({});
    setModalShiftX(0);
    setResetSent(false);
    setNotice(keepNotice ?? null);
    if (nextTab !== 'confirm-reset') {
      clearPasswordResetCode();
      setNewPassword('');
      setConfirmNewPassword('');
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setErrorHint(null);
    setNotice(null);

    const nextErrors = validateLoginForm(email, password);
    setTouched((prev) => ({ ...prev, email: true, password: true }));
    setFieldErrors(nextErrors);
    const invalidKeys = (['email', 'password'] as AuthFieldKey[]).filter((k) => nextErrors[k]);
    if (invalidKeys.length > 0) {
      triggerFieldShake(invalidKeys);
      triggerModalErrorNudge();
      focusFirstInvalidField(nextErrors, ['email', 'password']);
      return;
    }

    setBusy(true);
    try {
      await signInWithEmail(email.trim(), password);
    } catch (err) {
      const friendly = mapAuthErrorToFriendly(err, 'login');
      setError(friendly.message);
      setErrorHint(friendly.hint ?? null);
      if (friendly.field) {
        const mapped: FieldErrors = { [friendly.field]: friendly.message };
        setFieldErrors(mapped);
        triggerFieldShake([friendly.field]);
        focusFirstInvalidField(mapped, [friendly.field]);
      }
      if (friendly.isWrongPassword || friendly.field === 'email') {
        triggerModalErrorNudge();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setErrorHint(null);
    setNotice(null);

    const nextErrors = validateRegisterForm({
      email,
      password,
      confirmPassword,
      nickname,
      parentConsentConfirmed,
    });
    setTouched({
      email: true,
      password: true,
      confirmPassword: true,
      nickname: true,
      parentConsent: true,
    });
    setFieldErrors(nextErrors);

    const order: AuthFieldKey[] = [
      'email',
      'password',
      'confirmPassword',
      'nickname',
      'parentConsent',
    ];
    const invalidKeys = order.filter((k) => nextErrors[k]);
    if (invalidKeys.length > 0) {
      triggerFieldShake(invalidKeys);
      focusFirstInvalidField(nextErrors, order);
      return;
    }

    if (guestSummary) {
      setGuestTransferPreference(transferGuestData);
    }

    setBusy(true);
    try {
      await registerWithEmail({
        email: email.trim(),
        password,
        nickname: sanitizeNickname(nickname),
        ageGroup,
        avatarSeed,
        parentConsentConfirmed,
        leaderboardOptIn,
      });
      setNotice(
        'Account created! Please check your inbox and verify your email to unlock cloud saving.',
      );
    } catch (err) {
      const friendly = mapAuthErrorToFriendly(err, 'register');
      setError(friendly.message);
      setErrorHint(friendly.hint ?? null);
      if (friendly.field) {
        const mapped: FieldErrors = { [friendly.field]: friendly.message };
        setFieldErrors(mapped);
        triggerFieldShake([friendly.field]);
        focusFirstInvalidField(mapped, [friendly.field]);
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setErrorHint(null);
    setNotice(null);

    const nextErrors = validateResetEmailField(email);
    setTouched((prev) => ({ ...prev, email: true }));
    setFieldErrors(nextErrors);
    if (nextErrors.email) {
      triggerFieldShake(['email']);
      focusFirstInvalidField(nextErrors, ['email']);
      return;
    }

    setBusy(true);
    try {
      await sendPasswordReset(email.trim());
      setResetSent(true);
      setNotice(PASSWORD_RESET_GENERIC_CONFIRMATION);
    } catch (err) {
      const code = getAuthErrorCode(err);
      // Anti-enumeration guarantee: never disclose whether an email is registered
      if (code === 'auth/user-not-found' || code === 'auth/user-disabled') {
        setResetSent(true);
        setNotice(PASSWORD_RESET_GENERIC_CONFIRMATION);
        return;
      }
      const friendly = mapAuthErrorToFriendly(err, 'reset');
      setError(friendly.message);
      if (friendly.field) {
        setFieldErrors({ [friendly.field]: friendly.message });
        triggerFieldShake([friendly.field]);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setErrorHint(null);
    setNotice(null);

    const nextErrors = validateNewPasswordForm(newPassword, confirmNewPassword);
    setTouched({ password: true, confirmPassword: true });
    setFieldErrors(nextErrors);
    const invalidKeys = (['password', 'confirmPassword'] as AuthFieldKey[]).filter(
      (k) => nextErrors[k],
    );
    if (invalidKeys.length > 0) {
      triggerFieldShake(invalidKeys);
      focusFirstInvalidField(nextErrors, ['password', 'confirmPassword']);
      return;
    }

    if (!passwordResetCode) {
      setConfirmResetStatus('invalid');
      setError('This password reset link is invalid or has expired. Please request a new reset link.');
      return;
    }

    setBusy(true);
    try {
      await confirmResetPassword(passwordResetCode, newPassword);
      setNewPassword('');
      setConfirmNewPassword('');
      setPassword('');
      setConfirmResetStatus('success');
      setNotice('Your password has been updated. You can now sign in with your new password.');
    } catch (err) {
      const code = getAuthErrorCode(err);
      const friendly = mapAuthErrorToFriendly(err, 'confirm-reset');
      if (code === 'auth/expired-action-code') {
        setConfirmResetStatus('expired');
      } else if (code === 'auth/invalid-action-code') {
        setConfirmResetStatus('invalid');
      }
      setError(friendly.message);
      if (friendly.field) {
        setFieldErrors({ [friendly.field]: friendly.message });
        triggerFieldShake([friendly.field]);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setErrorHint(null);
    setNotice(null);

    const nextErrors = validateProfileForm(nickname, parentConsentConfirmed);
    setTouched((prev) => ({ ...prev, nickname: true, parentConsent: true }));
    setFieldErrors(nextErrors);
    const invalidKeys = (['nickname', 'parentConsent'] as AuthFieldKey[]).filter(
      (k) => nextErrors[k],
    );
    if (invalidKeys.length > 0) {
      triggerFieldShake(invalidKeys);
      focusFirstInvalidField(nextErrors, ['nickname', 'parentConsent']);
      return;
    }

    setBusy(true);
    try {
      const cleanNick = sanitizeNickname(nickname);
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
      setError(mapAuthErrorToFriendly(err, 'general').message);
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
          /* Backdrop clicks intentionally do NOT dismiss this modal so entered details are never lost */
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[4px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <motion.div
            ref={modalPanelRef}
            key="learner-auth-panel"
            variants={MODAL_PANEL_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg my-auto will-change-transform"
          >
            <motion.div
              animate={prefersReducedMotion ? { x: 0 } : { x: modalShiftX }}
              transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.8 }}
              className="glass-modal relative w-full rounded-3xl overflow-hidden will-change-transform"
            >
              {/* Top Modal Header */}
              <div className="px-5 sm:px-6 pt-5 sm:pt-6 pb-4 border-b border-slate-900/[0.08] dark:border-white/10 flex items-start justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-blue-50/75 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30 flex items-center justify-center shrink-0">
                    <MandukaFrog pose="happy" className="w-9 h-8 sm:w-10 sm:h-9" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-tight">
                      {tab === 'settings'
                        ? 'Learner Account & Privacy'
                        : tab === 'onboarding'
                          ? 'Set Up Your Sanskrit Profile'
                          : tab === 'confirm-reset'
                            ? 'Set a New Password'
                            : tab === 'reset'
                              ? 'Reset Password'
                              : tab === 'register'
                                ? 'Create Learner Account'
                                : 'Sign In to ShabdaFun'}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Save scores across devices · Child-safe nicknames only
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleExplicitClose}
                  aria-label="Close account modal"
                  className="glass-control arcade-press w-9 h-9 rounded-xl text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-6 space-y-4 max-h-[82dvh] overflow-y-auto scroll-smooth">
                <AnimatePresence initial={false}>
                  {error && (
                    <motion.div
                      key="auth-error-banner"
                      role="alert"
                      variants={prefersReducedMotion ? undefined : ERROR_MSG_VARIANTS}
                      initial={prefersReducedMotion ? false : 'initial'}
                      animate="animate"
                      exit={prefersReducedMotion ? undefined : 'exit'}
                      className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-500/40 px-4 py-3 text-xs font-semibold text-rose-800 dark:text-rose-200 leading-relaxed flex items-start gap-2"
                    >
                      <AlertCircle
                        className="w-4 h-4 shrink-0 mt-0.5 text-rose-500"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p>{error}</p>
                        {errorHint && (
                          <p className="mt-0.5 text-[11px] font-medium text-rose-700/85 dark:text-rose-300/85">
                            {errorHint}
                          </p>
                        )}
                      </div>
                    </motion.div>
                  )}
                  {notice && (
                    <motion.div
                      key="auth-notice-banner"
                      role="status"
                      variants={prefersReducedMotion ? undefined : ERROR_MSG_VARIANTS}
                      initial={prefersReducedMotion ? false : 'initial'}
                      animate="animate"
                      exit={prefersReducedMotion ? undefined : 'exit'}
                      className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200 leading-relaxed"
                    >
                      {notice}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Incoming Firebase Password Reset Link Handler (works signed in or signed out) */}
                {tab === 'confirm-reset' && (
                  <AnimatePresence mode="wait" initial={false}>
                    {confirmResetStatus === 'verifying' && (
                      <motion.div
                        key="confirm-reset-verifying"
                        variants={prefersReducedMotion ? undefined : TAB_PANEL_VARIANTS}
                        initial={prefersReducedMotion ? false : 'initial'}
                        animate="animate"
                        exit={prefersReducedMotion ? undefined : 'exit'}
                        className="py-8 flex flex-col items-center justify-center gap-3 text-center"
                      >
                        <Loader2
                          className="w-8 h-8 text-[#1D4ED8] dark:text-[#60A5FA] animate-spin"
                          aria-hidden="true"
                        />
                        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                          Checking your secure reset link...
                        </p>
                      </motion.div>
                    )}

                    {(confirmResetStatus === 'expired' || confirmResetStatus === 'invalid') && (
                      <motion.div
                        key="confirm-reset-invalid"
                        variants={prefersReducedMotion ? undefined : TAB_PANEL_VARIANTS}
                        initial={prefersReducedMotion ? false : 'initial'}
                        animate="animate"
                        exit={prefersReducedMotion ? undefined : 'exit'}
                        className="space-y-4"
                      >
                        <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 p-4 space-y-1.5">
                          <div className="text-sm font-extrabold text-amber-900 dark:text-amber-200">
                            {confirmResetStatus === 'expired'
                              ? 'Reset Link Expired'
                              : 'Reset Link Not Valid'}
                          </div>
                          <p className="text-xs text-amber-800 dark:text-amber-200/90 leading-relaxed">
                            {confirmResetStatus === 'expired'
                              ? 'For your safety, password reset links expire after a short time. Ask for a fresh link below.'
                              : 'This link may have already been used or copied incorrectly. You can request a fresh link right away.'}
                          </p>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleTabSwitch('reset')}
                            className="arcade-press flex-1 min-h-[46px] px-4 rounded-xl bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white text-sm font-extrabold shadow-[0_3px_0_#1E3A8A] inline-flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <KeyRound className="w-4 h-4" />
                            Request a New Reset Link
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTabSwitch(firebaseUser ? 'settings' : 'login')}
                            className="min-h-[46px] px-4 rounded-xl bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#29344D] text-slate-700 dark:text-slate-200 text-sm font-bold transition-colors cursor-pointer"
                          >
                            {firebaseUser ? 'Back to Account' : 'Back to Sign In'}
                          </button>
                        </div>
                      </motion.div>
                    )}

                    {confirmResetStatus === 'ready' && (
                      <motion.form
                        key="confirm-reset-form"
                        variants={prefersReducedMotion ? undefined : TAB_PANEL_VARIANTS}
                        initial={prefersReducedMotion ? false : 'initial'}
                        animate="animate"
                        exit={prefersReducedMotion ? undefined : 'exit'}
                        onSubmit={handleConfirmPasswordReset}
                        noValidate
                        className="space-y-3.5"
                      >
                        <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-500/35 px-3.5 py-2.5 text-xs text-sky-900 dark:text-sky-200">
                          Choose a new password for{' '}
                          <strong className="break-all">{confirmResetEmail || 'your account'}</strong>.
                        </div>

                        <motion.div
                          key={`new-pw-${fieldShakeNonce}`}
                          animate={fieldShakeAnim('password')}
                          transition={FIELD_SHAKE_TRANSITION}
                        >
                          {renderFieldLabel(
                            'sf-new-password',
                            'New Password (6+ chars)',
                            'password',
                            Boolean(isNewPasswordReqMet && !fieldErrors.password),
                          )}
                          <div className="relative">
                            <input
                              ref={passwordRef}
                              id="sf-new-password"
                              type={showNewPassword ? 'text' : 'password'}
                              value={newPassword}
                              onChange={(e) => {
                                const next = e.target.value;
                                setNewPassword(next);
                                setError(null);
                                if (!touched.password) {
                                  setTouched((prev) => ({ ...prev, password: true }));
                                }
                                validateSingleLive('password', {
                                  password: next,
                                  confirmPassword: confirmNewPassword,
                                });
                              }}
                              onBlur={() => {
                                setTouched((prev) => ({ ...prev, password: true }));
                                validateSingleLive('password', {
                                  password: newPassword,
                                  confirmPassword: confirmNewPassword,
                                });
                              }}
                              autoComplete="new-password"
                              aria-invalid={Boolean(fieldErrors.password)}
                              aria-describedby={
                                fieldErrors.password ? 'sf-new-password-err' : undefined
                              }
                              placeholder="Enter a new password"
                              className={getInputClassName(
                                Boolean(fieldErrors.password),
                                Boolean(isNewPasswordReqMet && !fieldErrors.password),
                                'pr-11',
                              )}
                            />
                            <button
                              type="button"
                              onClick={() => setShowNewPassword((v) => !v)}
                              aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                            >
                              {showNewPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                          {newPassword && (
                            <div className="mt-1.5 flex items-center gap-2">
                              <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                                <motion.div
                                  initial={false}
                                  animate={{ scaleX: newPasswordStrength.score / 3 }}
                                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                                  style={{ transformOrigin: 'left center' }}
                                  className={`h-full w-full rounded-full transition-colors duration-200 ${
                                    newPasswordStrength.score === 1
                                      ? 'bg-rose-500'
                                      : newPasswordStrength.score === 2
                                        ? 'bg-amber-500'
                                        : 'bg-emerald-500'
                                  }`}
                                />
                              </div>
                              <span
                                className={`text-[10px] font-bold ${
                                  newPasswordStrength.score === 1
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : newPasswordStrength.score === 2
                                      ? 'text-amber-700 dark:text-amber-300'
                                      : 'text-emerald-700 dark:text-emerald-300'
                                }`}
                              >
                                {newPasswordStrength.label}
                              </span>
                            </div>
                          )}
                          {renderFieldError('password', 'sf-new-password-err')}
                        </motion.div>

                        <motion.div
                          key={`new-cpw-${fieldShakeNonce}`}
                          animate={fieldShakeAnim('confirmPassword')}
                          transition={FIELD_SHAKE_TRANSITION}
                        >
                          {renderFieldLabel(
                            'sf-confirm-new-password',
                            'Confirm New Password',
                            'confirmPassword',
                            Boolean(isNewConfirmMatch && !fieldErrors.confirmPassword),
                          )}
                          <div className="relative">
                            <input
                              ref={confirmPasswordRef}
                              id="sf-confirm-new-password"
                              type={showConfirmNewPassword ? 'text' : 'password'}
                              value={confirmNewPassword}
                              onChange={(e) => {
                                const next = e.target.value;
                                setConfirmNewPassword(next);
                                setError(null);
                                if (!touched.confirmPassword) {
                                  setTouched((prev) => ({ ...prev, confirmPassword: true }));
                                }
                                validateSingleLive('confirmPassword', {
                                  password: newPassword,
                                  confirmPassword: next,
                                });
                              }}
                              onBlur={() => {
                                setTouched((prev) => ({ ...prev, confirmPassword: true }));
                                validateSingleLive('confirmPassword', {
                                  password: newPassword,
                                  confirmPassword: confirmNewPassword,
                                });
                              }}
                              autoComplete="new-password"
                              aria-invalid={Boolean(fieldErrors.confirmPassword)}
                              aria-describedby={
                                fieldErrors.confirmPassword ? 'sf-confirm-new-password-err' : undefined
                              }
                              placeholder="Re-enter your new password"
                              className={getInputClassName(
                                Boolean(fieldErrors.confirmPassword),
                                Boolean(isNewConfirmMatch && !fieldErrors.confirmPassword),
                                'pr-11',
                              )}
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmNewPassword((v) => !v)}
                              aria-label={
                                showConfirmNewPassword
                                  ? 'Hide confirm password'
                                  : 'Show confirm password'
                              }
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                            >
                              {showConfirmNewPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                          {renderFieldError('confirmPassword', 'sf-confirm-new-password-err')}
                        </motion.div>

                        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                          <motion.button
                            type="submit"
                            disabled={busy}
                            whileTap={busy || prefersReducedMotion ? undefined : { scale: 0.98 }}
                            className="arcade-press flex-1 min-h-[46px] px-4 rounded-xl bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white text-sm font-extrabold shadow-[0_3px_0_#047857] inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                          >
                            {busy ? (
                              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            ) : (
                              <KeyRound className="w-4 h-4" />
                            )}
                            {busy ? 'Updating Password...' : 'Save New Password'}
                          </motion.button>
                          <button
                            type="button"
                            onClick={() => handleTabSwitch(firebaseUser ? 'settings' : 'login')}
                            className="min-h-[46px] px-4 rounded-xl bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#29344D] text-slate-700 dark:text-slate-200 text-sm font-bold transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </motion.form>
                    )}

                    {confirmResetStatus === 'success' && (
                      <motion.div
                        key="confirm-reset-success"
                        variants={prefersReducedMotion ? undefined : TAB_PANEL_VARIANTS}
                        initial={prefersReducedMotion ? false : 'initial'}
                        animate="animate"
                        exit={prefersReducedMotion ? undefined : 'exit'}
                        className="space-y-4 text-center py-2"
                      >
                        <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 flex items-center justify-center">
                          <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <div className="space-y-1">
                          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                            Password Updated!
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            Your new password is ready. Sign in below to keep learning Sanskrit!
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleTabSwitch(
                              firebaseUser ? 'settings' : 'login',
                              'Your password has been updated. You can now sign in with your new password.',
                            )
                          }
                          className="arcade-press w-full min-h-[46px] px-4 rounded-xl bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white text-sm font-extrabold shadow-[0_3px_0_#1E3A8A] inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                          {firebaseUser ? 'Back to Account Settings' : 'Sign In with New Password'}
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                )}

                {/* Signed-in user clicking "Reset Password" inside Account Settings */}
                {firebaseUser && tab === 'reset' && (
                  <motion.form
                    key="auth-signedin-reset"
                    variants={prefersReducedMotion ? undefined : TAB_PANEL_VARIANTS}
                    initial={prefersReducedMotion ? false : 'initial'}
                    animate="animate"
                    exit={prefersReducedMotion ? undefined : 'exit'}
                    onSubmit={handlePasswordReset}
                    noValidate
                    className="space-y-3.5"
                  >
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Enter your registered email address and we will send a secure link to choose a new password.
                    </p>
                    <motion.div
                      key={`si-reset-email-${fieldShakeNonce}`}
                      animate={fieldShakeAnim('email')}
                      transition={FIELD_SHAKE_TRANSITION}
                    >
                      {renderFieldLabel(
                        'sf-si-reset-email',
                        'Registered Email Address',
                        'email',
                        Boolean(touched.email && isEmailFormatValid && !fieldErrors.email),
                      )}
                      <input
                        ref={emailRef}
                        id="sf-si-reset-email"
                        type="email"
                        value={email}
                        onChange={(e) => {
                          const next = e.target.value;
                          setEmail(next);
                          setError(null);
                          setResetSent(false);
                          if (!touched.email) setTouched((prev) => ({ ...prev, email: true }));
                          validateSingleLive('email', { email: next });
                        }}
                        onBlur={() => markTouchedAndValidate('email')}
                        autoComplete="email"
                        aria-invalid={Boolean(fieldErrors.email)}
                        aria-describedby={fieldErrors.email ? 'sf-si-reset-email-err' : undefined}
                        placeholder="parent-or-learner@example.com"
                        className={getInputClassName(
                          Boolean(fieldErrors.email),
                          Boolean(touched.email && isEmailFormatValid && !fieldErrors.email),
                        )}
                      />
                      {renderFieldError('email', 'sf-si-reset-email-err')}
                    </motion.div>
                    <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                      <motion.button
                        type="submit"
                        disabled={busy}
                        whileTap={busy || prefersReducedMotion ? undefined : { scale: 0.98 }}
                        className="arcade-press flex-1 min-h-[46px] px-4 rounded-xl bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white text-sm font-extrabold shadow-[0_3px_0_#1E3A8A] inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                      >
                        {busy ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <KeyRound className="w-4 h-4" />
                        )}
                        {busy ? 'Sending...' : resetSent ? 'Send Again' : 'Send Reset Link'}
                      </motion.button>
                      <button
                        type="button"
                        onClick={() => handleTabSwitch('settings')}
                        className="min-h-[46px] px-4 rounded-xl bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#29344D] text-slate-700 dark:text-slate-200 text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        Back
                      </button>
                    </div>
                  </motion.form>
                )}

                {/* Email Verification Gate for newly registered Email/Password accounts */}
                {firebaseUser && needsEmailVerification && tab !== 'confirm-reset' && tab !== 'reset' && (
                  <div className="space-y-4">
                    <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-sm font-extrabold text-amber-900 dark:text-amber-200">
                        <MailCheck className="w-4 h-4" />
                        Verify Your Email Address
                      </div>
                      <p className="text-xs text-amber-800 dark:text-amber-200/90 leading-relaxed">
                        We sent a verification link to <strong>{firebaseUser.email}</strong>. Click
                        the link in your email to activate permanent cloud score saving, then tap
                        the button below.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setError(null);
                          setErrorHint(null);
                          try {
                            const ok = await refreshVerificationStatus();
                            if (!ok) {
                              setError(
                                'Email is not verified yet. Please click the link in your inbox first.',
                              );
                            } else {
                              setNotice('Email verified! Setting up your Sanskrit profile...');
                            }
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="arcade-press flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white text-sm font-bold shadow-[0_3px_0_#1E3A8A] inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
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
                            setError(mapAuthErrorToFriendly(err, 'general').message);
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

                {/* Unauthenticated Login / Sign Up / Reset Views */}
                {!firebaseUser && tab !== 'confirm-reset' && (
                  <>
                    {/* Segmented Auth Tabs with sliding indicator */}
                    <div className="relative grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-[#212A3E] text-xs font-bold">
                      {(
                        [
                          { id: 'login', label: 'Sign In' },
                          { id: 'register', label: 'Sign Up' },
                          { id: 'reset', label: 'Forgot Password' },
                        ] as const
                      ).map((item) => {
                        const active = tab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleTabSwitch(item.id)}
                            className={`relative min-h-[38px] rounded-xl transition-colors cursor-pointer z-10 ${
                              active
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId="sf-auth-tab-pill"
                                transition={
                                  prefersReducedMotion
                                    ? { duration: 0 }
                                    : { type: 'spring', stiffness: 460, damping: 34 }
                                }
                                className="absolute inset-0 rounded-xl bg-white dark:bg-[#182030] shadow-xs -z-10"
                                aria-hidden="true"
                              />
                            )}
                            {item.label}
                          </button>
                        );
                      })}
                    </div>

                    <AnimatePresence mode="wait" initial={false}>
                      {tab === 'login' && (
                        <motion.form
                          key="auth-tab-login"
                          variants={prefersReducedMotion ? undefined : TAB_PANEL_VARIANTS}
                          initial={prefersReducedMotion ? false : 'initial'}
                          animate="animate"
                          exit={prefersReducedMotion ? undefined : 'exit'}
                          onSubmit={handleEmailLogin}
                          noValidate
                          className="space-y-3.5"
                        >
                          <motion.div
                            key={`login-email-${fieldShakeNonce}`}
                            animate={fieldShakeAnim('email')}
                            transition={FIELD_SHAKE_TRANSITION}
                          >
                            {renderFieldLabel(
                              'sf-login-email',
                              'Email Address',
                              'email',
                              Boolean(touched.email && isEmailFormatValid && !fieldErrors.email),
                            )}
                            <input
                              ref={emailRef}
                              id="sf-login-email"
                              type="email"
                              value={email}
                              onChange={(e) => {
                                const next = e.target.value;
                                setEmail(next);
                                setError(null);
                                setErrorHint(null);
                                if (touched.email || fieldErrors.email) {
                                  validateSingleLive('email', { email: next });
                                }
                              }}
                              onBlur={() => markTouchedAndValidate('email')}
                              autoComplete="email"
                              aria-invalid={Boolean(fieldErrors.email)}
                              aria-describedby={fieldErrors.email ? 'sf-login-email-err' : undefined}
                              placeholder="parent-or-learner@example.com"
                              className={getInputClassName(
                                Boolean(fieldErrors.email),
                                Boolean(touched.email && isEmailFormatValid && !fieldErrors.email),
                              )}
                            />
                            {renderFieldError('email', 'sf-login-email-err')}
                          </motion.div>

                          <motion.div
                            key={`login-pw-${fieldShakeNonce}`}
                            animate={fieldShakeAnim('password')}
                            transition={FIELD_SHAKE_TRANSITION}
                          >
                            {renderFieldLabel('sf-login-password', 'Password', 'password')}
                            <div className="relative">
                              <input
                                ref={passwordRef}
                                id="sf-login-password"
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => {
                                  const next = e.target.value;
                                  setPassword(next);
                                  setError(null);
                                  setErrorHint(null);
                                  if (touched.password || fieldErrors.password) {
                                    validateSingleLive('password', { password: next });
                                  }
                                }}
                                onBlur={() => {
                                  if (password) markTouchedAndValidate('password');
                                }}
                                autoComplete="current-password"
                                aria-invalid={Boolean(fieldErrors.password)}
                                aria-describedby={
                                  fieldErrors.password ? 'sf-login-password-err' : undefined
                                }
                                placeholder="Enter your password"
                                className={getInputClassName(
                                  Boolean(fieldErrors.password),
                                  false,
                                  'pr-11',
                                )}
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                              >
                                {showPassword ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                            {renderFieldError('password', 'sf-login-password-err')}
                            {!fieldErrors.password && password.length > 0 && password.length < 6 && (
                              <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Enter at least 6 characters. Your password is verified securely when you tap Sign In.
                              </p>
                            )}
                            <div className="mt-1.5 flex justify-end">
                              <button
                                type="button"
                                onClick={() => handleTabSwitch('reset')}
                                className="inline-flex items-center gap-1 text-xs font-bold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 rounded-md px-1 py-0.5 cursor-pointer"
                              >
                                Forgot Password?
                              </button>
                            </div>
                          </motion.div>

                          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                            <motion.button
                              type="submit"
                              disabled={busy}
                              whileTap={busy || prefersReducedMotion ? undefined : { scale: 0.98 }}
                              className="arcade-press flex-1 min-h-[46px] px-4 rounded-xl bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white text-sm font-extrabold shadow-[0_3px_0_#1E3A8A] inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-opacity cursor-pointer"
                            >
                              {busy && (
                                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              )}
                              {busy ? 'Checking credentials...' : 'Sign In'}
                            </motion.button>
                            <button
                              type="button"
                              onClick={handleExplicitClose}
                              className="min-h-[46px] px-4 rounded-xl bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#29344D] text-slate-700 dark:text-slate-200 text-sm font-bold transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </motion.form>
                      )}

                      {tab === 'register' && (
                        <motion.form
                          key="auth-tab-register"
                          variants={prefersReducedMotion ? undefined : TAB_PANEL_VARIANTS}
                          initial={prefersReducedMotion ? false : 'initial'}
                          animate="animate"
                          exit={prefersReducedMotion ? undefined : 'exit'}
                          onSubmit={handleEmailRegister}
                          noValidate
                          className="space-y-3.5"
                        >
                          <motion.div
                            key={`reg-email-${fieldShakeNonce}`}
                            animate={fieldShakeAnim('email')}
                            transition={FIELD_SHAKE_TRANSITION}
                          >
                            {renderFieldLabel(
                              'sf-reg-email',
                              'Email Address (Private)',
                              'email',
                              Boolean(touched.email && isEmailFormatValid && !fieldErrors.email),
                            )}
                            <input
                              ref={emailRef}
                              id="sf-reg-email"
                              type="email"
                              value={email}
                              onChange={(e) => {
                                const next = e.target.value;
                                setEmail(next);
                                setError(null);
                                if (!touched.email) {
                                  setTouched((prev) => ({ ...prev, email: true }));
                                }
                                validateSingleLive('email', { email: next });
                              }}
                              onBlur={() => markTouchedAndValidate('email')}
                              autoComplete="email"
                              aria-invalid={Boolean(fieldErrors.email)}
                              aria-describedby={fieldErrors.email ? 'sf-reg-email-err' : undefined}
                              placeholder="parent-or-learner@example.com"
                              className={getInputClassName(
                                Boolean(fieldErrors.email),
                                Boolean(touched.email && isEmailFormatValid && !fieldErrors.email),
                              )}
                            />
                            {renderFieldError('email', 'sf-reg-email-err')}
                          </motion.div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <motion.div
                              key={`reg-pw-${fieldShakeNonce}`}
                              animate={fieldShakeAnim('password')}
                              transition={FIELD_SHAKE_TRANSITION}
                            >
                              {renderFieldLabel(
                                'sf-reg-password',
                                'Password (6+ chars)',
                                'password',
                                Boolean(isPasswordReqMet && !fieldErrors.password),
                              )}
                              <div className="relative">
                                <input
                                  ref={passwordRef}
                                  id="sf-reg-password"
                                  type={showPassword ? 'text' : 'password'}
                                  value={password}
                                  onChange={(e) => {
                                    const next = e.target.value;
                                    setPassword(next);
                                    setError(null);
                                    if (!touched.password) {
                                      setTouched((prev) => ({ ...prev, password: true }));
                                    }
                                    validateSingleLive('password', { password: next });
                                  }}
                                  onBlur={() => markTouchedAndValidate('password')}
                                  autoComplete="new-password"
                                  aria-invalid={Boolean(fieldErrors.password)}
                                  aria-describedby={
                                    fieldErrors.password ? 'sf-reg-password-err' : undefined
                                  }
                                  placeholder="Create password"
                                  className={getInputClassName(
                                    Boolean(fieldErrors.password),
                                    Boolean(isPasswordReqMet && !fieldErrors.password),
                                    'pr-10',
                                  )}
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowPassword((v) => !v)}
                                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                                >
                                  {showPassword ? (
                                    <EyeOff className="w-4 h-4" />
                                  ) : (
                                    <Eye className="w-4 h-4" />
                                  )}
                                </button>
                              </div>
                              {password && (
                                <div className="mt-1.5 flex items-center gap-2">
                                  <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                                    <motion.div
                                      initial={false}
                                      animate={{
                                        scaleX: passwordStrength.score / 3,
                                      }}
                                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                                      style={{ transformOrigin: 'left center' }}
                                      className={`h-full w-full rounded-full transition-colors duration-200 ${
                                        passwordStrength.score === 1
                                          ? 'bg-rose-500'
                                          : passwordStrength.score === 2
                                            ? 'bg-amber-500'
                                            : 'bg-emerald-500'
                                      }`}
                                    />
                                  </div>
                                  <span
                                    className={`text-[10px] font-bold ${
                                      passwordStrength.score === 1
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : passwordStrength.score === 2
                                          ? 'text-amber-700 dark:text-amber-300'
                                          : 'text-emerald-700 dark:text-emerald-300'
                                    }`}
                                  >
                                    {passwordStrength.label}
                                  </span>
                                </div>
                              )}
                              {renderFieldError('password', 'sf-reg-password-err')}
                            </motion.div>

                            <motion.div
                              key={`reg-cpw-${fieldShakeNonce}`}
                              animate={fieldShakeAnim('confirmPassword')}
                              transition={FIELD_SHAKE_TRANSITION}
                            >
                              {renderFieldLabel(
                                'sf-reg-confirm-password',
                                'Confirm Password',
                                'confirmPassword',
                                Boolean(isConfirmMatch && !fieldErrors.confirmPassword),
                              )}
                              <div className="relative">
                                <input
                                  ref={confirmPasswordRef}
                                  id="sf-reg-confirm-password"
                                  type={showConfirmPassword ? 'text' : 'password'}
                                  value={confirmPassword}
                                  onChange={(e) => {
                                    const next = e.target.value;
                                    setConfirmPassword(next);
                                    if (!touched.confirmPassword) {
                                      setTouched((prev) => ({ ...prev, confirmPassword: true }));
                                    }
                                    validateSingleLive('confirmPassword', {
                                      confirmPassword: next,
                                    });
                                  }}
                                  onBlur={() => markTouchedAndValidate('confirmPassword')}
                                  autoComplete="new-password"
                                  aria-invalid={Boolean(fieldErrors.confirmPassword)}
                                  aria-describedby={
                                    fieldErrors.confirmPassword
                                      ? 'sf-reg-confirm-password-err'
                                      : undefined
                                  }
                                  placeholder="Re-enter password"
                                  className={getInputClassName(
                                    Boolean(fieldErrors.confirmPassword),
                                    Boolean(isConfirmMatch && !fieldErrors.confirmPassword),
                                    'pr-10',
                                  )}
                                />
                                <button
                                  type="button"
                                  onClick={() => setShowConfirmPassword((v) => !v)}
                                  aria-label={
                                    showConfirmPassword
                                      ? 'Hide confirm password'
                                      : 'Show confirm password'
                                  }
                                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                                >
                                  {showConfirmPassword ? (
                                    <EyeOff className="w-4 h-4" />
                                  ) : (
                                    <Eye className="w-4 h-4" />
                                  )}
                                </button>
                              </div>
                              {renderFieldError('confirmPassword', 'sf-reg-confirm-password-err')}
                            </motion.div>
                          </div>

                          <motion.div
                            key={`reg-nick-${fieldShakeNonce}`}
                            animate={fieldShakeAnim('nickname')}
                            transition={FIELD_SHAKE_TRANSITION}
                          >
                            {renderFieldLabel(
                              'sf-reg-nickname',
                              'Sanskrit Nickname (Public — never use your real full name)',
                              'nickname',
                              Boolean(touched.nickname && isNicknameValid && !fieldErrors.nickname),
                            )}
                            <input
                              ref={nicknameRef}
                              id="sf-reg-nickname"
                              type="text"
                              maxLength={32}
                              value={nickname}
                              onChange={(e) => {
                                const next = e.target.value;
                                setNickname(next);
                                if (!touched.nickname) {
                                  setTouched((prev) => ({ ...prev, nickname: true }));
                                }
                                validateSingleLive('nickname', { nickname: next });
                              }}
                              onBlur={() => markTouchedAndValidate('nickname')}
                              aria-invalid={Boolean(fieldErrors.nickname)}
                              aria-describedby={
                                fieldErrors.nickname ? 'sf-reg-nickname-err' : undefined
                              }
                              placeholder="e.g., सूर्यकिरणः or MandukaStar"
                              className={getInputClassName(
                                Boolean(fieldErrors.nickname),
                                Boolean(
                                  touched.nickname && isNicknameValid && !fieldErrors.nickname,
                                ),
                                'font-devanagari',
                              )}
                            />
                            {renderFieldError('nickname', 'sf-reg-nickname-err')}
                            <div className="flex flex-wrap gap-1.5 mt-2">
                              {SANSKRIT_NICKNAME_PRESETS.slice(0, 4).map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => {
                                    setNickname(preset);
                                    setTouched((prev) => ({ ...prev, nickname: true }));
                                    validateSingleLive('nickname', { nickname: preset });
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#212A3E] hover:bg-blue-50 dark:hover:bg-blue-500/20 text-xs font-devanagari font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          </motion.div>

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
                                  className={`p-2.5 rounded-xl border text-center cursor-pointer transition-all duration-200 ${
                                    ageGroup === grp
                                      ? 'bg-blue-50 dark:bg-blue-500/20 border-[#1D4ED8] text-[#1D4ED8] dark:text-[#60A5FA]'
                                      : 'bg-white dark:bg-[#212A3E] border-slate-200 dark:border-white/12 text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  <div className="text-xs font-extrabold">
                                    {AGE_GROUP_LABELS[grp].label}
                                  </div>
                                  <div className="font-devanagari text-[11px] opacity-80">
                                    {AGE_GROUP_LABELS[grp].sanskrit}
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>

                          <motion.div
                            key={`reg-consent-${fieldShakeNonce}`}
                            animate={fieldShakeAnim('parentConsent')}
                            transition={FIELD_SHAKE_TRANSITION}
                          >
                            <label
                              className={`flex items-start gap-2.5 text-xs cursor-pointer rounded-xl p-2.5 border transition-colors duration-200 ${
                                fieldErrors.parentConsent
                                  ? 'border-rose-500 bg-rose-50/75 dark:bg-rose-500/12 text-rose-800 dark:text-rose-200'
                                  : parentConsentConfirmed
                                    ? 'border-emerald-300/80 dark:border-emerald-500/40 bg-emerald-50/35 dark:bg-emerald-500/8 text-slate-700 dark:text-slate-200'
                                    : 'border-transparent text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <input
                                ref={consentRef}
                                type="checkbox"
                                checked={parentConsentConfirmed}
                                onChange={(e) => {
                                  const next = e.target.checked;
                                  setParentConsentConfirmed(next);
                                  setTouched((prev) => ({ ...prev, parentConsent: true }));
                                  validateSingleLive('parentConsent', {
                                    parentConsentConfirmed: next,
                                  });
                                }}
                                aria-invalid={Boolean(fieldErrors.parentConsent)}
                                aria-describedby={
                                  fieldErrors.parentConsent ? 'sf-reg-consent-err' : undefined
                                }
                                className="mt-0.5 rounded"
                              />
                              <span className="flex-1">
                                I confirm a parent or guardian approves this learner account. Only my chosen nickname is ever shown; email stays private.
                              </span>
                              {fieldErrors.parentConsent ? (
                                <AlertCircle
                                  className="w-4 h-4 text-rose-500 shrink-0 mt-0.5"
                                  aria-hidden="true"
                                />
                              ) : parentConsentConfirmed ? (
                                <CheckCircle2
                                  className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </label>
                            {renderFieldError('parentConsent', 'sf-reg-consent-err')}
                          </motion.div>

                          <label className="flex items-start gap-2.5 px-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={leaderboardOptIn}
                              onChange={(e) => setLeaderboardOptIn(e.target.checked)}
                              className="mt-0.5 rounded"
                            />
                            <span>
                              Show my nickname on the age-group Global Leaderboard &amp; allow Challenges
                            </span>
                          </label>

                          {guestSummary && (
                            <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-500/35 p-3 space-y-1.5">
                              <div className="text-xs font-extrabold text-sky-900 dark:text-sky-200">
                                Guest progress found on this device ({guestSummary.stars} stars ·{' '}
                                {guestSummary.gamesCompleted} games)
                              </div>
                              <label className="flex items-start gap-2 text-[11px] text-sky-800 dark:text-sky-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={transferGuestData}
                                  onChange={(e) => setTransferGuestData(e.target.checked)}
                                  className="mt-0.5 rounded"
                                />
                                <span>
                                  Transfer my guest progress into this new account (never overwrites existing registered accounts).
                                </span>
                              </label>
                            </div>
                          )}

                          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                            <motion.button
                              type="submit"
                              disabled={busy}
                              whileTap={busy || prefersReducedMotion ? undefined : { scale: 0.98 }}
                              className={`arcade-press flex-1 min-h-[46px] px-4 rounded-xl text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-[opacity,filter] duration-200 cursor-pointer ${
                                isRegisterReady
                                  ? 'bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 shadow-[0_3px_0_#047857]'
                                  : 'bg-gradient-to-b from-emerald-500/80 to-emerald-600/80 shadow-[0_3px_0_#047857]/80'
                              } disabled:opacity-60`}
                            >
                              {busy && (
                                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              )}
                              {busy ? 'Creating Account...' : 'Create Account'}
                            </motion.button>
                            <button
                              type="button"
                              onClick={handleExplicitClose}
                              className="min-h-[46px] px-4 rounded-xl bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#29344D] text-slate-700 dark:text-slate-200 text-sm font-bold transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </motion.form>
                      )}

                      {tab === 'reset' && (
                        <motion.form
                          key="auth-tab-reset"
                          variants={prefersReducedMotion ? undefined : TAB_PANEL_VARIANTS}
                          initial={prefersReducedMotion ? false : 'initial'}
                          animate="animate"
                          exit={prefersReducedMotion ? undefined : 'exit'}
                          onSubmit={handlePasswordReset}
                          noValidate
                          className="space-y-3.5"
                        >
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            Enter your registered email address. If an account exists, we will send a secure link to reset your password.
                          </p>
                          <motion.div
                            key={`reset-email-${fieldShakeNonce}`}
                            animate={fieldShakeAnim('email')}
                            transition={FIELD_SHAKE_TRANSITION}
                          >
                            {renderFieldLabel(
                              'sf-reset-email',
                              'Account Email Address',
                              'email',
                              Boolean(touched.email && isEmailFormatValid && !fieldErrors.email),
                            )}
                            <input
                              ref={emailRef}
                              id="sf-reset-email"
                              type="email"
                              value={email}
                              onChange={(e) => {
                                const next = e.target.value;
                                setEmail(next);
                                setError(null);
                                setResetSent(false);
                                if (!touched.email) {
                                  setTouched((prev) => ({ ...prev, email: true }));
                                }
                                validateSingleLive('email', { email: next });
                              }}
                              onBlur={() => markTouchedAndValidate('email')}
                              autoComplete="email"
                              aria-invalid={Boolean(fieldErrors.email)}
                              aria-describedby={
                                fieldErrors.email ? 'sf-reset-email-err' : undefined
                              }
                              placeholder="parent-or-learner@example.com"
                              className={getInputClassName(
                                Boolean(fieldErrors.email),
                                Boolean(touched.email && isEmailFormatValid && !fieldErrors.email),
                              )}
                            />
                            {renderFieldError('email', 'sf-reset-email-err')}
                          </motion.div>
                          {resetSent && (
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-snug">
                              Check your inbox and spam or junk folder for the link.
                            </p>
                          )}
                          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                            <motion.button
                              type="submit"
                              disabled={busy}
                              whileTap={busy || prefersReducedMotion ? undefined : { scale: 0.98 }}
                              className="arcade-press flex-1 min-h-[46px] px-4 rounded-xl bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] text-white text-sm font-extrabold shadow-[0_3px_0_#1E3A8A] inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                            >
                              {busy ? (
                                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              ) : (
                                <KeyRound className="w-4 h-4" />
                              )}
                              {busy ? 'Sending...' : resetSent ? 'Send Reset Link Again' : 'Send Password Reset Email'}
                            </motion.button>
                            <button
                              type="button"
                              onClick={() => handleTabSwitch('login')}
                              className="min-h-[46px] px-4 rounded-xl bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#29344D] text-slate-700 dark:text-slate-200 text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <ArrowLeft className="w-4 h-4" />
                              Back to Sign In
                            </button>
                          </div>
                        </motion.form>
                      )}
                    </AnimatePresence>
                  </>
                )}

                {/* Verified User Onboarding OR Account Settings */}
                {firebaseUser &&
                  !needsEmailVerification &&
                  (tab === 'onboarding' || tab === 'settings') && (
                    <form onSubmit={handleProfileSave} noValidate className="space-y-4">
                      {profile && (
                        <div className="rounded-2xl bg-slate-50 dark:bg-[#212A3E]/90 border border-slate-200/80 dark:border-white/10 p-3.5 flex items-center justify-between gap-3 text-xs">
                          <div>
                            <div className="font-bold text-slate-500 dark:text-slate-400">
                              Learner ID
                            </div>
                            <div className="font-mono font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                              {profile.uid.slice(0, 12)}…
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-slate-500 dark:text-slate-400">
                              Member Since
                            </div>
                            <div className="font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                              {new Date(profile.createdAtIso).toLocaleDateString()}
                            </div>
                          </div>
                        </div>
                      )}

                      <motion.div
                        key={`profile-nick-${fieldShakeNonce}`}
                        animate={fieldShakeAnim('nickname')}
                        transition={FIELD_SHAKE_TRANSITION}
                      >
                        {renderFieldLabel(
                          'sf-profile-nickname',
                          'Choose Your Sanskrit Nickname (Never use your real full name or email)',
                          'nickname',
                          Boolean(touched.nickname && isNicknameValid && !fieldErrors.nickname),
                        )}
                        <input
                          ref={nicknameRef}
                          id="sf-profile-nickname"
                          type="text"
                          maxLength={32}
                          value={nickname}
                          onChange={(e) => {
                            const next = e.target.value;
                            setNickname(next);
                            if (!touched.nickname) {
                              setTouched((prev) => ({ ...prev, nickname: true }));
                            }
                            validateSingleLive('nickname', { nickname: next });
                          }}
                          aria-invalid={Boolean(fieldErrors.nickname)}
                          aria-describedby={
                            fieldErrors.nickname ? 'sf-profile-nickname-err' : undefined
                          }
                          placeholder="e.g., मण्डूकमित्रः"
                          className={getInputClassName(
                            Boolean(fieldErrors.nickname),
                            Boolean(touched.nickname && isNicknameValid && !fieldErrors.nickname),
                            'text-base font-devanagari font-bold',
                          )}
                        />
                        {renderFieldError('nickname', 'sf-profile-nickname-err')}
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {SANSKRIT_NICKNAME_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => {
                                setNickname(preset);
                                setTouched((prev) => ({ ...prev, nickname: true }));
                                validateSingleLive('nickname', { nickname: preset });
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#212A3E] hover:bg-blue-50 dark:hover:bg-blue-500/20 text-xs font-devanagari font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </motion.div>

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
                              className={`h-10 rounded-xl border text-lg flex items-center justify-center cursor-pointer transition-all duration-200 ${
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
                              className={`p-3 rounded-xl border text-center cursor-pointer transition-all duration-200 ${
                                ageGroup === grp
                                  ? 'bg-blue-50 dark:bg-blue-500/20 border-[#1D4ED8] text-[#1D4ED8] dark:text-[#60A5FA]'
                                  : 'bg-white dark:bg-[#212A3E] border-slate-200 dark:border-white/12 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <div className="text-xs font-extrabold">
                                {AGE_GROUP_LABELS[grp].label}
                              </div>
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

                        <motion.div
                          key={`profile-consent-${fieldShakeNonce}`}
                          animate={fieldShakeAnim('parentConsent')}
                          transition={FIELD_SHAKE_TRANSITION}
                        >
                          <label
                            className={`flex items-start gap-2.5 text-xs cursor-pointer rounded-xl p-1.5 border transition-colors duration-200 ${
                              fieldErrors.parentConsent
                                ? 'border-rose-500 bg-rose-50/75 dark:bg-rose-500/12 text-rose-800 dark:text-rose-200'
                                : 'border-transparent text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <input
                              ref={consentRef}
                              type="checkbox"
                              checked={parentConsentConfirmed}
                              onChange={(e) => {
                                const next = e.target.checked;
                                setParentConsentConfirmed(next);
                                setTouched((prev) => ({ ...prev, parentConsent: true }));
                                validateSingleLive('parentConsent', {
                                  parentConsentConfirmed: next,
                                });
                              }}
                              aria-invalid={Boolean(fieldErrors.parentConsent)}
                              className="mt-0.5 rounded"
                            />
                            <span>
                              Parent/guardian permission confirmed for storing educational exercise scores under this nickname.
                            </span>
                          </label>
                          {renderFieldError('parentConsent', 'sf-profile-consent-err')}
                        </motion.div>

                        <label className="flex items-start gap-2.5 px-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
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
                            className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl border border-sky-200 dark:border-sky-500/35 bg-sky-50 dark:bg-sky-950/35 hover:bg-sky-100 dark:hover:bg-sky-900/45 text-[#1D4ED8] dark:text-sky-300 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer"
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
                          {busy ? (
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          ) : profile ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <Sparkles className="w-4 h-4" />
                          )}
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
                            className="min-h-[46px] px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-[#212A3E] hover:bg-rose-50 dark:hover:bg-rose-500/15 text-slate-700 dark:text-slate-200 hover:text-rose-700 dark:hover:text-rose-300 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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
                                    ? `Synced · ${new Date(lastSyncedAtIso).toLocaleTimeString([], {
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })}`
                                    : 'Cloud sync active'}
                            </span>
                            <button
                              type="button"
                              onClick={() => void refreshLearnerData()}
                              className="inline-flex items-center gap-1 font-bold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                            >
                              <RefreshCw
                                className={`w-3 h-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                              />
                              Sync Now
                            </button>
                          </div>
                          {firebaseUser.email && (
                            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="truncate">
                                Account email (private): {firebaseUser.email}
                              </span>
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
        </motion.div>
      )}
    </AnimatePresence>
  );
};
