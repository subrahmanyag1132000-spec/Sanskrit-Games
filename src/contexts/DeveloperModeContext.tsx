import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onIdTokenChanged, type User } from 'firebase/auth';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL } from '../firebase';
import { useLearnerAuth } from './LearnerAuthContext';
import type {
  ContextualEditTarget,
  ContextualMediaManifestResponse,
  ContextualMediaOverride,
} from '../../shared/contextualMediaTypes';
import { refreshDevVoiceManifest } from '../utils/audioAssetManager';
import type { GlobalAudioSettings } from '../../shared/developerTypes';
import {
  applySavedGlobalAmbientSettings,
  setAmbientDeveloperWriteAuthorized,
} from '../utils/ambientAudio';
import {
  applySavedGlobalAudioMix,
  setSoundDeveloperWriteAuthorized,
} from '../utils/sound';

interface VerifiedDeveloperAccount {
  uid: string;
  email: string;
}

interface DeveloperModeContextValue {
  /** Strictly true ONLY after backend verifies Google Sign-In Firebase ID token for subrahmanyag2000@gmail.com */
  isDeveloperAuthenticated: boolean;
  /** True while verifying the current Google Sign-In session against the backend */
  isVerifyingDeveloper: boolean;
  developerEmail: string | null;
  developerUid: string | null;
  recycleBinCount: number;
  overrides: Record<string, ContextualMediaOverride>;
  getItemOverride: (itemKey: string) => ContextualMediaOverride | null;
  editTarget: ContextualEditTarget | null;
  openItemEditor: (target: ContextualEditTarget) => void;
  closeItemEditor: () => void;
  showRecycleBinModal: boolean;
  openRecycleBin: () => void;
  closeRecycleBin: () => void;
  logoutDeveloper: () => Promise<void>;
  authHeaders: () => Record<string, string>;
  handleUnauthorized: () => void;
  applyOverrideUpdate: (
    itemKey: string,
    override: ContextualMediaOverride | null,
    nextRecycleCount?: number,
  ) => Promise<void>;
  refreshContextualMedia: () => Promise<void>;
  refreshRecycleBinCount: () => Promise<void>;
  refreshGlobalAudioSettings: () => Promise<void>;
  saveGlobalAudioSettings: (next: Omit<GlobalAudioSettings, 'updatedAt'>) => Promise<boolean>;
}

const DeveloperModeContext = createContext<DeveloperModeContextValue | null>(null);

function isCandidateAuthorizedGoogleUser(user: User | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  const hasGoogleProvider = user.providerData.some((p) => p.providerId === 'google.com');
  return (
    hasGoogleProvider &&
    user.email.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
}

export const DeveloperModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { signOutLearner } = useLearnerAuth();

  // Security: Hold active Firebase ID token strictly in React memory — NEVER localStorage/sessionStorage
  const [firebaseIdToken, setFirebaseIdToken] = useState<string | null>(null);
  const [verifiedDeveloper, setVerifiedDeveloper] = useState<VerifiedDeveloperAccount | null>(null);
  const [isVerifyingDeveloper, setIsVerifyingDeveloper] = useState<boolean>(false);

  const [overrides, setOverrides] = useState<Record<string, ContextualMediaOverride>>({});
  const [recycleBinCount, setRecycleBinCount] = useState<number>(0);

  const [editTarget, setEditTarget] = useState<ContextualEditTarget | null>(null);
  const [showRecycleBinModal, setShowRecycleBinModal] = useState<boolean>(false);

  const verifySeqRef = useRef<number>(0);

  const isDeveloperAuthenticated = Boolean(firebaseIdToken && verifiedDeveloper);

  const clearDeveloperSession = useCallback(() => {
    setFirebaseIdToken(null);
    setVerifiedDeveloper(null);
    setIsVerifyingDeveloper(false);
    setRecycleBinCount(0);
    setEditTarget(null);
    setShowRecycleBinModal(false);
  }, []);

  const authHeaders = useCallback((): Record<string, string> => {
    if (!firebaseIdToken || !verifiedDeveloper) return {};
    return { Authorization: `Bearer ${firebaseIdToken}` };
  }, [firebaseIdToken, verifiedDeveloper]);

  const handleUnauthorized = useCallback(() => {
    clearDeveloperSession();
  }, [clearDeveloperSession]);

  // Bind developer authorization strictly to Firebase Google Sign-In ID token verified on the backend
  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, (user) => {
      const seq = ++verifySeqRef.current;

      if (!user || !isCandidateAuthorizedGoogleUser(user)) {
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
            uid?: string;
            email?: string;
          };

          if (data.authorized === true && data.uid === user.uid && typeof data.email === 'string') {
            setFirebaseIdToken(token);
            setVerifiedDeveloper({ uid: data.uid, email: data.email });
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

  const refreshContextualMedia = useCallback(async () => {
    try {
      const res = await fetch('/api/contextual-media/manifest', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as ContextualMediaManifestResponse;
        if (data && data.overrides && typeof data.overrides === 'object') {
          setOverrides(data.overrides);
        }
      }
    } catch {
      // Non-fatal offline/network fallback
    }
    await refreshDevVoiceManifest();
  }, []);

  const refreshRecycleBinCount = useCallback(async () => {
    if (!firebaseIdToken || !verifiedDeveloper) {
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

  // Synchronize client-side audio write locks and Recycle Bin badge count strictly with backend-verified developer auth
  useEffect(() => {
    setAmbientDeveloperWriteAuthorized(isDeveloperAuthenticated);
    setSoundDeveloperWriteAuthorized(isDeveloperAuthenticated);
    if (isDeveloperAuthenticated) {
      void refreshRecycleBinCount();
    } else {
      setRecycleBinCount(0);
      void refreshGlobalAudioSettings();
    }
  }, [isDeveloperAuthenticated, refreshRecycleBinCount, refreshGlobalAudioSettings]);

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

  const value = useMemo<DeveloperModeContextValue>(
    () => ({
      isDeveloperAuthenticated,
      isVerifyingDeveloper,
      developerEmail: verifiedDeveloper?.email ?? null,
      developerUid: verifiedDeveloper?.uid ?? null,
      recycleBinCount,
      overrides,
      getItemOverride,
      editTarget,
      openItemEditor,
      closeItemEditor,
      showRecycleBinModal,
      openRecycleBin,
      closeRecycleBin,
      logoutDeveloper,
      authHeaders,
      handleUnauthorized,
      applyOverrideUpdate,
      refreshContextualMedia,
      refreshRecycleBinCount,
      refreshGlobalAudioSettings,
      saveGlobalAudioSettings,
    }),
    [
      isDeveloperAuthenticated,
      isVerifyingDeveloper,
      verifiedDeveloper,
      recycleBinCount,
      overrides,
      getItemOverride,
      editTarget,
      openItemEditor,
      closeItemEditor,
      showRecycleBinModal,
      openRecycleBin,
      closeRecycleBin,
      logoutDeveloper,
      authHeaders,
      handleUnauthorized,
      applyOverrideUpdate,
      refreshContextualMedia,
      refreshRecycleBinCount,
      refreshGlobalAudioSettings,
      saveGlobalAudioSettings,
    ],
  );

  return <DeveloperModeContext.Provider value={value}>{children}</DeveloperModeContext.Provider>;
};

export function useDeveloperMode(): DeveloperModeContextValue {
  const ctx = useContext(DeveloperModeContext);
  if (!ctx) {
    throw new Error('useDeveloperMode must be used inside DeveloperModeProvider');
  }
  return ctx;
}
