import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onIdTokenChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  googleProvider,
  TEMPORARY_DEVELOPER_EMAIL,
} from '../firebase';
import { useLearnerAuth } from './LearnerAuthContext';
import type {
  ContextualEditTarget,
  ContextualMediaManifestResponse,
  ContextualMediaOverride,
} from '../../shared/contextualMediaTypes';
import { refreshDevVoiceManifest } from '../utils/audioAssetManager';
import type { GlobalAudioSettings } from '../../shared/developerTypes';
import type {
  DeveloperRole,
  TempDeveloperAccessEvaluation,
} from '../../shared/tempDeveloperTypes';
import {
  applySavedGlobalAmbientSettings,
  setAmbientDeveloperWriteAuthorized,
} from '../utils/ambientAudio';
import {
  applySavedGlobalAudioMix,
  setSoundDeveloperWriteAuthorized,
} from '../utils/sound';

export const DEVELOPER_ACCESS_DENIED_MESSAGE =
  'Access denied. This Google account is not authorised for developer access.';

export type DeveloperSignInResult =
  | { ok: true; role: DeveloperRole }
  | { ok: false; error: string };

interface VerifiedDeveloperAccount {
  uid: string;
  email: string;
  role: DeveloperRole;
}

export interface DeveloperAudioNotification {
  id: string;
  eventType: string;
  title: string;
  message: string;
  sectionName: string | null;
  completionPct: number;
  timestamp: string;
  status: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
}

interface DeveloperModeContextValue {
  /** Strictly true ONLY after backend verifies Google Sign-In Firebase ID token for SUPER_ADMIN (subrahmanyag2000@gmail.com) */
  isDeveloperAuthenticated: boolean;
  /** Explicit alias for SUPER_ADMIN owner role */
  isSuperAdmin: boolean;
  /** Strictly true ONLY after backend verifies Google Sign-In Firebase ID token for TEMPORARY_DEVELOPER (rimpacsumsp@gmail.com) */
  isTemporaryDeveloper: boolean;
  /** Verified server role */
  developerRole: DeveloperRole | null;
  /** Live policy evaluation (active / revoked / expired / disabled) for Temporary Developer */
  tempAccessEvaluation: TempDeveloperAccessEvaluation | null;
  /** True while verifying the current Google Sign-In session against the backend */
  isVerifyingDeveloper: boolean;
  developerEmail: string | null;
  developerUid: string | null;
  recycleBinCount: number;
  pendingApprovalCount: number;
  overrides: Record<string, ContextualMediaOverride>;
  getItemOverride: (itemKey: string) => ContextualMediaOverride | null;
  editTarget: ContextualEditTarget | null;
  openItemEditor: (target: ContextualEditTarget) => void;
  closeItemEditor: () => void;
  showRecycleBinModal: boolean;
  openRecycleBin: () => void;
  closeRecycleBin: () => void;
  showBulkAudioModal: boolean;
  openBulkAudioUploader: () => void;
  closeBulkAudioUploader: () => void;
  showStagingWorkspace: boolean;
  openStagingWorkspace: () => void;
  closeStagingWorkspace: () => void;
  showOwnerApprovalDashboard: boolean;
  openOwnerApprovalDashboard: () => void;
  closeOwnerApprovalDashboard: () => void;
  showDeveloperLoginModal: boolean;
  openDeveloperLoginModal: () => void;
  closeDeveloperLoginModal: () => void;
  signInDeveloperWithGoogle: () => Promise<DeveloperSignInResult>;
  logoutDeveloper: () => Promise<void>;
  /** Auth headers strictly for SUPER_ADMIN routes */
  authHeaders: () => Record<string, string>;
  /** Auth headers for verified SUPER_ADMIN or TEMPORARY_DEVELOPER staging routes */
  stagingAuthHeaders: () => Record<string, string>;
  handleUnauthorized: () => void;
  applyOverrideUpdate: (
    itemKey: string,
    override: ContextualMediaOverride | null,
    nextRecycleCount?: number,
  ) => Promise<void>;
  refreshContextualMedia: () => Promise<void>;
  refreshRecycleBinCount: () => Promise<void>;
  refreshPendingApprovalCount: () => Promise<void>;
  refreshGlobalAudioSettings: () => Promise<void>;
  saveGlobalAudioSettings: (next: Omit<GlobalAudioSettings, 'updatedAt'>) => Promise<boolean>;
  // Developer-only audio background notifications (never populated for learners or temporary developers)
  audioNotifications: DeveloperAudioNotification[];
  unreadAudioNotifications: number;
  webPushConfigured: boolean;
  browserNotificationPermission: NotificationPermission | 'unsupported';
  refreshAudioNotifications: () => Promise<void>;
  markAudioNotificationsRead: (id?: string) => Promise<void>;
  clearAudioNotifications: () => Promise<void>;
  requestBrowserNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
}

const DeveloperModeContext = createContext<DeveloperModeContextValue | null>(null);

function isCandidateAuthorizedDeveloperUser(user: User | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  const email = user.email.trim().toLowerCase();
  const hasGoogleProvider = user.providerData.some((p) => p.providerId === 'google.com');
  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');

  if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return hasGoogleProvider || hasPasswordProvider;
  }
  if (email === TEMPORARY_DEVELOPER_EMAIL.toLowerCase()) {
    return hasGoogleProvider;
  }
  return false;
}

export const DeveloperModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { signOutLearner, setSuppressAutoOnboarding } = useLearnerAuth();

  // Security: Hold active Firebase ID token strictly in React memory — NEVER localStorage/sessionStorage
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | null>(null);
  const [verifiedDeveloper, setVerifiedDeveloper] = useState<VerifiedDeveloperAccount | null>(null);
  const [isVerifyingDeveloper, setIsVerifyingDeveloper] = useState<boolean>(false);
  const [showDeveloperLoginModal, setShowDeveloperLoginModal] = useState<boolean>(false);
  const [isDeveloperSigningIn, setIsDeveloperSigningIn] = useState<boolean>(false);

  const [overrides, setOverrides] = useState<Record<string, ContextualMediaOverride>>({});
  const [recycleBinCount, setRecycleBinCount] = useState<number>(0);
  const [pendingApprovalCount, setPendingApprovalCount] = useState<number>(0);
  const [tempAccessEvaluation, setTempAccessEvaluation] =
    useState<TempDeveloperAccessEvaluation | null>(null);

  const [editTarget, setEditTarget] = useState<ContextualEditTarget | null>(null);
  const [showRecycleBinModal, setShowRecycleBinModal] = useState<boolean>(false);
  const [showBulkAudioModal, setShowBulkAudioModal] = useState<boolean>(false);
  const [showStagingWorkspace, setShowStagingWorkspace] = useState<boolean>(false);
  const [showOwnerApprovalDashboard, setShowOwnerApprovalDashboard] = useState<boolean>(false);

  // Developer-only background audio notification state (NEVER active for learners or temporary developers)
  const [audioNotifications, setAudioNotifications] = useState<DeveloperAudioNotification[]>([]);
  const [unreadAudioNotifications, setUnreadAudioNotifications] = useState<number>(0);
  const [webPushConfigured, setWebPushConfigured] = useState<boolean>(false);
  const [activeDevToast, setActiveDevToast] = useState<DeveloperAudioNotification | null>(null);
  const [browserNotificationPermission, setBrowserNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'unsupported',
  );
  const seenNotificationIdsRef = useRef<Set<string>>(new Set());
  const initialNotifLoadDoneRef = useRef<boolean>(false);

  const verifySeqRef = useRef<number>(0);
  const isDeveloperSignInInFlightRef = useRef<boolean>(false);

  // CRITICAL: isDeveloperAuthenticated stays strictly SUPER_ADMIN ONLY so zero owner controls render for TEMPORARY_DEVELOPER
  const isSuperAdmin = Boolean(firebaseIdToken && verifiedDeveloper?.role === 'SUPER_ADMIN');
  const isDeveloperAuthenticated = isSuperAdmin;
  const isTemporaryDeveloper = Boolean(
    firebaseIdToken && verifiedDeveloper?.role === 'TEMPORARY_DEVELOPER',
  );
  const developerRole: DeveloperRole | null = verifiedDeveloper?.role ?? null;

  const clearDeveloperSession = useCallback(() => {
    setFirebaseIdToken(null);
    setVerifiedDeveloper(null);
    setTempAccessEvaluation(null);
    setIsVerifyingDeveloper(false);
    setRecycleBinCount(0);
    setPendingApprovalCount(0);
    setEditTarget(null);
    setShowRecycleBinModal(false);
    setShowBulkAudioModal(false);
    setShowStagingWorkspace(false);
    setShowOwnerApprovalDashboard(false);
    setAudioNotifications([]);
    setUnreadAudioNotifications(0);
    setActiveDevToast(null);
    seenNotificationIdsRef.current.clear();
    initialNotifLoadDoneRef.current = false;
  }, []);

  const authHeaders = useCallback((): Record<string, string> => {
    if (!firebaseIdToken || verifiedDeveloper?.role !== 'SUPER_ADMIN') return {};
    return { Authorization: `Bearer ${firebaseIdToken}` };
  }, [firebaseIdToken, verifiedDeveloper]);

  const stagingAuthHeaders = useCallback((): Record<string, string> => {
    if (!firebaseIdToken || !verifiedDeveloper) return {};
    return { Authorization: `Bearer ${firebaseIdToken}` };
  }, [firebaseIdToken, verifiedDeveloper]);

  const handleUnauthorized = useCallback(() => {
    clearDeveloperSession();
  }, [clearDeveloperSession]);

  // Bind developer authorization strictly to verified Firebase ID token checked on the backend
  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, (user) => {
      // Yield to the explicit Developer Login popup flow so token refreshes cannot supersede it
      if (isDeveloperSignInInFlightRef.current) {
        return;
      }

      const seq = ++verifySeqRef.current;

      if (!user || !isCandidateAuthorizedDeveloperUser(user)) {
        clearDeveloperSession();
        return;
      }

      setIsVerifyingDeveloper(true);
      void (async () => {
        try {
          const token = await user.getIdToken();
          if (verifySeqRef.current !== seq) return;

          const res = await fetch('/api/dev/auth/verify', {
            method: 'GET',
            cache: 'no-store',
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });

          if (verifySeqRef.current !== seq) return;

          if (!res.ok) {
            clearDeveloperSession();
            return;
          }

          const data = (await res.json()) as {
            authorized?: boolean;
            role?: DeveloperRole;
            uid?: string;
            email?: string;
            tempAccessEvaluation?: TempDeveloperAccessEvaluation;
          };

          if (
            data.authorized === true &&
            data.uid === user.uid &&
            typeof data.email === 'string' &&
            (data.role === 'SUPER_ADMIN' || data.role === 'TEMPORARY_DEVELOPER')
          ) {
            setFirebaseIdToken(token);
            setVerifiedDeveloper({ uid: data.uid, email: data.email, role: data.role });
            setTempAccessEvaluation(data.tempAccessEvaluation ?? null);
            setIsVerifyingDeveloper(false);
          } else {
            clearDeveloperSession();
          }
        } catch {
          if (verifySeqRef.current === seq) {
            clearDeveloperSession();
          }
        }
      })();
    });

    return () => {
      verifySeqRef.current += 1;
      unsubscribe();
    };
  }, [clearDeveloperSession]);

  // Prevent student onboarding modal from flashing during Developer Login Google Sign-In
  useEffect(() => {
    setSuppressAutoOnboarding(showDeveloperLoginModal || isDeveloperSigningIn);
    return () => {
      setSuppressAutoOnboarding(false);
    };
  }, [showDeveloperLoginModal, isDeveloperSigningIn, setSuppressAutoOnboarding]);

  const refreshContextualMedia = useCallback(async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 10_000) : null;
    try {
      const res = await fetch('/api/contextual-media/manifest', {
        cache: 'no-store',
        signal: controller?.signal,
      });
      if (res.ok) {
        const data = (await res.json()) as ContextualMediaManifestResponse;
        if (data && data.overrides && typeof data.overrides === 'object') {
          setOverrides(data.overrides);
        }
      }
    } catch {
      // Non-fatal offline/network fallback
    } finally {
      if (timer !== null) window.clearTimeout(timer);
    }
    await refreshDevVoiceManifest();
  }, []);

  const refreshRecycleBinCount = useCallback(async () => {
    if (!firebaseIdToken || verifiedDeveloper?.role !== 'SUPER_ADMIN') {
      setRecycleBinCount(0);
      return;
    }
    try {
      const res = await fetch('/api/dev/recycle-bin', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${firebaseIdToken}` },
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as { count?: number };
        setRecycleBinCount(typeof data.count === 'number' ? data.count : 0);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [firebaseIdToken, verifiedDeveloper, handleUnauthorized]);

  const refreshPendingApprovalCount = useCallback(async () => {
    if (!firebaseIdToken || verifiedDeveloper?.role !== 'SUPER_ADMIN') {
      setPendingApprovalCount(0);
      return;
    }
    try {
      const res = await fetch('/api/dev-staging/admin/dashboard?status=all', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${firebaseIdToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          summary?: { pendingApprovalCount?: number; approvedReadyCount?: number };
        };
        const pending = data.summary?.pendingApprovalCount ?? 0;
        const approved = data.summary?.approvedReadyCount ?? 0;
        setPendingApprovalCount(pending + approved);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [firebaseIdToken, verifiedDeveloper]);

  const applyServerAudioSettings = useCallback((settings: GlobalAudioSettings) => {
    applySavedGlobalAmbientSettings({
      tracks: settings.ambient.tracks,
      volume: settings.ambient.volume,
      muted: settings.ambient.muted,
    });
    applySavedGlobalAudioMix({
      voiceVolume: settings.voiceVolume,
      voiceMuted: settings.voiceMuted,
      sfxVolume: settings.sfxVolume,
      sfxMuted: settings.sfxMuted,
    });
  }, []);

  const refreshGlobalAudioSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/audio-settings', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as GlobalAudioSettings;
      if (data && data.ambient && data.ambient.tracks) {
        applyServerAudioSettings(data);
      }
    } catch {
      // Non-fatal offline/network fallback keeps defaults
    }
  }, [applyServerAudioSettings]);

  const saveGlobalAudioSettings = useCallback(
    async (next: Omit<GlobalAudioSettings, 'updatedAt'>): Promise<boolean> => {
      if (!firebaseIdToken || !verifiedDeveloper) {
        return false;
      }
      try {
        const res = await fetch('/api/dev/audio-settings', {
          method: 'PUT',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${firebaseIdToken}`,
          },
          body: JSON.stringify(next),
        });
        if (res.status === 401 || res.status === 403) {
          handleUnauthorized();
          void refreshGlobalAudioSettings();
          return false;
        }
        if (!res.ok) return false;
        const data = (await res.json()) as { ok?: boolean; settings?: GlobalAudioSettings };
        if (data.settings) {
          applyServerAudioSettings(data.settings);
        }
        return Boolean(data.ok);
      } catch {
        return false;
      }
    },
    [
      firebaseIdToken,
      verifiedDeveloper,
      handleUnauthorized,
      refreshGlobalAudioSettings,
      applyServerAudioSettings,
    ],
  );

  // Load published contextual media overrides & developer-saved global audio settings on mount for all learners
  useEffect(() => {
    void refreshContextualMedia();
    void refreshGlobalAudioSettings();
  }, [refreshContextualMedia, refreshGlobalAudioSettings]);

  const refreshAudioNotifications = useCallback(async () => {
    if (!firebaseIdToken || !verifiedDeveloper) {
      return;
    }
    try {
      const res = await fetch('/api/admin/audio/notifications?limit=60', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${firebaseIdToken}` },
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorized();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        notifications?: DeveloperAudioNotification[];
        unreadCount?: number;
        webPushConfigured?: boolean;
      };
      const list = Array.isArray(data.notifications) ? data.notifications : [];
      setAudioNotifications(list);
      setUnreadAudioNotifications(typeof data.unreadCount === 'number' ? data.unreadCount : 0);
      setWebPushConfigured(Boolean(data.webPushConfigured));

      if (!initialNotifLoadDoneRef.current) {
        for (const n of list) seenNotificationIdsRef.current.add(n.id);
        initialNotifLoadDoneRef.current = true;
      } else {
        const fresh = list.filter((n) => !seenNotificationIdsRef.current.has(n.id));
        for (const n of fresh) seenNotificationIdsRef.current.add(n.id);
        if (fresh.length > 0) {
          const newest = fresh[0];
          setActiveDevToast(newest);
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            window.Notification.permission === 'granted'
          ) {
            try {
              new window.Notification(`ShabdaFun Audio · ${newest.title}`, {
                body: newest.message,
                tag: newest.id,
              });
            } catch {
              // Ignore browser Notification constructor restrictions
            }
          }
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }, [firebaseIdToken, verifiedDeveloper, handleUnauthorized]);

  const markAudioNotificationsRead = useCallback(
    async (id?: string) => {
      if (!firebaseIdToken || !verifiedDeveloper) return;
      try {
        const res = await fetch('/api/admin/audio/notifications/read', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${firebaseIdToken}`,
          },
          body: JSON.stringify(id ? { id } : {}),
        });
        if (res.ok) {
          const data = (await res.json()) as { unreadCount?: number };
          setUnreadAudioNotifications(typeof data.unreadCount === 'number' ? data.unreadCount : 0);
          setAudioNotifications((prev) =>
            prev.map((n) => (!id || n.id === id ? { ...n, read: true } : n)),
          );
        }
      } catch {
        // Ignore transient network errors
      }
    },
    [firebaseIdToken, verifiedDeveloper],
  );

  const clearAudioNotifications = useCallback(async () => {
    if (!firebaseIdToken || !verifiedDeveloper) return;
    try {
      const res = await fetch('/api/admin/audio/notifications', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${firebaseIdToken}` },
      });
      if (res.ok) {
        setAudioNotifications([]);
        setUnreadAudioNotifications(0);
        setActiveDevToast(null);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [firebaseIdToken, verifiedDeveloper]);

  const requestBrowserNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserNotificationPermission('unsupported');
      return 'unsupported' as const;
    }
    try {
      const perm = await window.Notification.requestPermission();
      setBrowserNotificationPermission(perm);
      return perm;
    } catch {
      return window.Notification.permission;
    }
  }, []);

  // Synchronize client-side audio write locks, Recycle Bin count, pending approvals & developer-only notifications
  useEffect(() => {
    setAmbientDeveloperWriteAuthorized(isDeveloperAuthenticated);
    setSoundDeveloperWriteAuthorized(isDeveloperAuthenticated);
    if (isDeveloperAuthenticated) {
      void refreshRecycleBinCount();
      void refreshPendingApprovalCount();
      void refreshAudioNotifications();
      const timer = window.setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        void refreshAudioNotifications();
        void refreshPendingApprovalCount();
      }, 60_000);
      return () => window.clearInterval(timer);
    } else {
      setRecycleBinCount(0);
      setPendingApprovalCount(0);
      void refreshGlobalAudioSettings();
    }
  }, [
    isDeveloperAuthenticated,
    refreshRecycleBinCount,
    refreshPendingApprovalCount,
    refreshAudioNotifications,
    refreshGlobalAudioSettings,
  ]);

  useEffect(() => {
    if (!activeDevToast) return;
    const t = window.setTimeout(() => setActiveDevToast(null), 9000);
    return () => window.clearTimeout(t);
  }, [activeDevToast]);

  const logoutDeveloper = useCallback(async () => {
    const activeToken = firebaseIdToken;
    clearDeveloperSession();
    if (activeToken) {
      try {
        await fetch('/api/dev/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${activeToken}` },
        });
      } catch {
        // Ignore network error during sign-out audit log
      }
    }
    await signOutLearner();
  }, [firebaseIdToken, clearDeveloperSession, signOutLearner]);

  const applyOverrideUpdate = useCallback(
    async (
      itemKey: string,
      override: ContextualMediaOverride | null,
      nextRecycleCount?: number,
    ) => {
      setOverrides((prev) => {
        const copy = { ...prev };
        if (override) {
          copy[itemKey] = override;
        } else {
          delete copy[itemKey];
        }
        return copy;
      });
      if (typeof nextRecycleCount === 'number') {
        setRecycleBinCount(nextRecycleCount);
      }
      await refreshDevVoiceManifest();
    },
    [],
  );

  const getItemOverride = useCallback(
    (itemKey: string): ContextualMediaOverride | null => {
      return overrides[itemKey] ?? null;
    },
    [overrides],
  );

  const openItemEditor = useCallback(
    (target: ContextualEditTarget) => {
      if (!isDeveloperAuthenticated) return;
      setEditTarget(target);
    },
    [isDeveloperAuthenticated],
  );

  const closeItemEditor = useCallback(() => {
    setEditTarget(null);
  }, []);

  const openRecycleBin = useCallback(() => {
    if (!isDeveloperAuthenticated) return;
    setShowRecycleBinModal(true);
  }, [isDeveloperAuthenticated]);

  const closeRecycleBin = useCallback(() => {
    setShowRecycleBinModal(false);
  }, []);

  const openBulkAudioUploader = useCallback(() => {
    if (!isDeveloperAuthenticated) return;
    setShowBulkAudioModal(true);
  }, [isDeveloperAuthenticated]);

  const closeBulkAudioUploader = useCallback(() => {
    setShowBulkAudioModal(false);
  }, []);

  const openStagingWorkspace = useCallback(() => {
    if (!isTemporaryDeveloper && !isSuperAdmin) return;
    setShowStagingWorkspace(true);
  }, [isTemporaryDeveloper, isSuperAdmin]);

  const closeStagingWorkspace = useCallback(() => {
    setShowStagingWorkspace(false);
  }, []);

  const openOwnerApprovalDashboard = useCallback(() => {
    if (!isSuperAdmin) return;
    setShowOwnerApprovalDashboard(true);
  }, [isSuperAdmin]);

  const closeOwnerApprovalDashboard = useCallback(() => {
    setShowOwnerApprovalDashboard(false);
    void refreshPendingApprovalCount();
  }, [refreshPendingApprovalCount]);

  const openDeveloperLoginModal = useCallback(() => {
    setShowDeveloperLoginModal(true);
  }, []);

  const closeDeveloperLoginModal = useCallback(() => {
    setShowDeveloperLoginModal(false);
  }, []);

  const signInDeveloperWithGoogle = useCallback(async (): Promise<DeveloperSignInResult> => {
    isDeveloperSignInInFlightRef.current = true;
    setIsDeveloperSigningIn(true);
    setSuppressAutoOnboarding(true);
    try {
      // Cancel any older background token-verification call before starting popup sign-in
      const seq = ++verifySeqRef.current;
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;

      setIsVerifyingDeveloper(true);
      let token: string;
      try {
        token = await user.getIdToken(true);
      } catch {
        clearDeveloperSession();
        await signOut(auth).catch(() => {});
        return {
          ok: false,
          error: 'Could not verify your Google session. Please try again.',
        };
      }

      let res: Response;
      try {
        res = await fetch('/api/dev/auth/verify', {
          method: 'GET',
          cache: 'no-store',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      } catch {
        clearDeveloperSession();
        await signOut(auth).catch(() => {});
        return {
          ok: false,
          error: 'Could not reach the server to verify developer access. Please try again.',
        };
      }

      if (verifySeqRef.current !== seq) {
        return { ok: false, error: 'Verification was superseded. Please try again.' };
      }

      if (!res.ok) {
        clearDeveloperSession();
        await signOut(auth).catch(() => {});
        if (res.status === 403 || res.status === 401) {
          return { ok: false, error: DEVELOPER_ACCESS_DENIED_MESSAGE };
        }
        return {
          ok: false,
          error: 'Could not verify developer access right now. Please try again.',
        };
      }

      const data = (await res.json()) as {
        authorized?: boolean;
        role?: DeveloperRole;
        uid?: string;
        email?: string;
        tempAccessEvaluation?: TempDeveloperAccessEvaluation;
      };

      if (
        data.authorized !== true ||
        data.uid !== user.uid ||
        typeof data.email !== 'string' ||
        (data.role !== 'SUPER_ADMIN' && data.role !== 'TEMPORARY_DEVELOPER')
      ) {
        clearDeveloperSession();
        await signOut(auth).catch(() => {});
        return { ok: false, error: DEVELOPER_ACCESS_DENIED_MESSAGE };
      }

      setFirebaseIdToken(token);
      setVerifiedDeveloper({ uid: data.uid, email: data.email, role: data.role });
      setTempAccessEvaluation(data.tempAccessEvaluation ?? null);
      setIsVerifyingDeveloper(false);
      setShowDeveloperLoginModal(false);
      return { ok: true, role: data.role };
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return {
          ok: false,
          error: 'Google sign-in was cancelled. Click Continue with Google to try again.',
        };
      }
      if (code === 'auth/popup-blocked') {
        return {
          ok: false,
          error: 'Your browser blocked the sign-in popup. Please allow popups and try again.',
        };
      }
      if (code === 'auth/network-request-failed') {
        return {
          ok: false,
          error: 'Network error during Google sign-in. Check your connection and try again.',
        };
      }
      return {
        ok: false,
        error: 'Could not complete Google sign-in. Please try again.',
      };
    } finally {
      isDeveloperSignInInFlightRef.current = false;
      setIsVerifyingDeveloper(false);
      setIsDeveloperSigningIn(false);
    }
  }, [clearDeveloperSession, setSuppressAutoOnboarding]);

  const value = useMemo<DeveloperModeContextValue>(
    () => ({
      isDeveloperAuthenticated,
      isSuperAdmin,
      isTemporaryDeveloper,
      developerRole,
      tempAccessEvaluation,
      isVerifyingDeveloper,
      developerEmail: verifiedDeveloper?.email ?? null,
      developerUid: verifiedDeveloper?.uid ?? null,
      recycleBinCount,
      pendingApprovalCount,
      overrides,
      getItemOverride,
      editTarget,
      openItemEditor,
      closeItemEditor,
      showRecycleBinModal,
      openRecycleBin,
      closeRecycleBin,
      showBulkAudioModal,
      openBulkAudioUploader,
      closeBulkAudioUploader,
      showStagingWorkspace,
      openStagingWorkspace,
      closeStagingWorkspace,
      showOwnerApprovalDashboard,
      openOwnerApprovalDashboard,
      closeOwnerApprovalDashboard,
      showDeveloperLoginModal,
      openDeveloperLoginModal,
      closeDeveloperLoginModal,
      signInDeveloperWithGoogle,
      logoutDeveloper,
      authHeaders,
      stagingAuthHeaders,
      handleUnauthorized,
      applyOverrideUpdate,
      refreshContextualMedia,
      refreshRecycleBinCount,
      refreshPendingApprovalCount,
      refreshGlobalAudioSettings,
      saveGlobalAudioSettings,
      audioNotifications,
      unreadAudioNotifications,
      webPushConfigured,
      browserNotificationPermission,
      refreshAudioNotifications,
      markAudioNotificationsRead,
      clearAudioNotifications,
      requestBrowserNotificationPermission,
    }),
    [
      isDeveloperAuthenticated,
      isSuperAdmin,
      isTemporaryDeveloper,
      developerRole,
      tempAccessEvaluation,
      isVerifyingDeveloper,
      verifiedDeveloper,
      recycleBinCount,
      pendingApprovalCount,
      overrides,
      getItemOverride,
      editTarget,
      openItemEditor,
      closeItemEditor,
      showRecycleBinModal,
      openRecycleBin,
      closeRecycleBin,
      showBulkAudioModal,
      openBulkAudioUploader,
      closeBulkAudioUploader,
      showStagingWorkspace,
      openStagingWorkspace,
      closeStagingWorkspace,
      showOwnerApprovalDashboard,
      openOwnerApprovalDashboard,
      closeOwnerApprovalDashboard,
      showDeveloperLoginModal,
      openDeveloperLoginModal,
      closeDeveloperLoginModal,
      signInDeveloperWithGoogle,
      logoutDeveloper,
      authHeaders,
      stagingAuthHeaders,
      handleUnauthorized,
      applyOverrideUpdate,
      refreshContextualMedia,
      refreshRecycleBinCount,
      refreshPendingApprovalCount,
      refreshGlobalAudioSettings,
      saveGlobalAudioSettings,
      audioNotifications,
      unreadAudioNotifications,
      webPushConfigured,
      browserNotificationPermission,
      refreshAudioNotifications,
      markAudioNotificationsRead,
      clearAudioNotifications,
      requestBrowserNotificationPermission,
    ],
  );

  return (
    <DeveloperModeContext.Provider value={value}>
      {children}
      {isDeveloperAuthenticated && activeDevToast && (
        <div
          role="status"
          className={`fixed bottom-4 right-4 z-[90] max-w-sm rounded-2xl border shadow-xl px-4 py-3 text-xs backdrop-blur-md transition-all ${
            activeDevToast.status === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-50'
              : activeDevToast.status === 'error'
                ? 'bg-rose-950/95 border-rose-500/40 text-rose-50'
                : activeDevToast.status === 'warning'
                  ? 'bg-amber-950/95 border-amber-500/40 text-amber-50'
                  : 'bg-slate-900/95 border-indigo-400/40 text-white'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-extrabold text-[11px] uppercase tracking-wider opacity-80">
                Audio Background Alert · {activeDevToast.completionPct}%
              </div>
              <div className="font-bold text-xs mt-0.5">{activeDevToast.title}</div>
              <div className="opacity-90 mt-0.5 leading-snug">{activeDevToast.message}</div>
            </div>
            <button
              type="button"
              onClick={() => setActiveDevToast(null)}
              className="opacity-70 hover:opacity-100 font-bold text-xs px-1 cursor-pointer"
              aria-label="Dismiss notification"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </DeveloperModeContext.Provider>
  );
};

export function useDeveloperMode(): DeveloperModeContextValue {
  const ctx = useContext(DeveloperModeContext);
  if (!ctx) {
    throw new Error('useDeveloperMode must be used inside DeveloperModeProvider');
  }
  return ctx;
}
