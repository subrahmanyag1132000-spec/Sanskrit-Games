import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, googleProvider } from '../firebase';
import {
  createLearnerProfile,
  fetchCloudArcadeProgress,
  fetchLearnerAttempts,
  fetchLearnerProfile,
  fetchLearnerRewards,
  fetchPronunciationHistory,
  flushOfflineAttemptQueue,
  loadOfflineQueue,
  saveCloudArcadeProgressTransaction,
  savePronunciationAttemptRecord,
  subscribeCloudArcadeProgress,
  subscribeLearnerAttempts,
  subscribeLearnerProfile,
  subscribeLearnerRewards,
  subscribePronunciationHistory,
  updateLearnerProfileSettings,
  updateLearnerResumePosition,
  type ResumePositionPatch,
} from '../services/learnerCloudService';
import {
  resolveContinueLearningTarget,
  type CloudArcadeProgress,
  type CloudSyncStatus,
  type ContinueLearningTarget,
  type ExerciseAttemptRecord,
  type LearnerAgeGroup,
  type LearnerProfile,
  type LearnerRewardRecord,
  type PronunciationAttemptRecord,
} from '../../shared/learnerTypes';
import { createSeedAbhyasaExercises } from '../../shared/abhyasaSeedData';

export type AuthModalTab = 'login' | 'register' | 'reset' | 'onboarding' | 'settings';

interface PendingOnboardingDraft {
  nickname: string;
  ageGroup: LearnerAgeGroup;
  avatarSeed: number;
  parentConsentConfirmed: boolean;
  leaderboardOptIn: boolean;
}

interface LearnerAuthContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  profile: LearnerProfile | null;
  profileLoading: boolean;
  attempts: ExerciseAttemptRecord[];
  rewards: LearnerRewardRecord[];
  cloudArcadeProgress: CloudArcadeProgress | null;
  cloudArcadeLoaded: boolean;
  pronunciationHistory: PronunciationAttemptRecord[];
  continueTarget: ContinueLearningTarget | null;
  syncStatus: CloudSyncStatus;
  lastSyncedAtIso: string | null;
  syncError: string | null;
  pendingSyncCount: number;
  isAdmin: boolean;
  needsOnboarding: boolean;
  needsEmailVerification: boolean;
  authModalOpen: boolean;
  authModalTab: AuthModalTab;
  openAuthModal: (tab?: AuthModalTab) => void;
  closeAuthModal: () => void;
  signInWithGoogle: () => Promise<void>;
  registerWithEmail: (input: {
    email: string;
    password: string;
    nickname: string;
    ageGroup: LearnerAgeGroup;
    avatarSeed: number;
    parentConsentConfirmed: boolean;
    leaderboardOptIn: boolean;
  }) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  completeOnboarding: (input: PendingOnboardingDraft) => Promise<void>;
  updateSettings: (input: PendingOnboardingDraft) => Promise<void>;
  signOutLearner: () => Promise<void>;
  refreshLearnerData: () => Promise<void>;
  setProfileDirect: (next: LearnerProfile) => void;
  syncArcadeProgressToCloud: (
    localPayload: Omit<CloudArcadeProgress, 'uid' | 'syncVersion' | 'updatedAtIso'>,
  ) => Promise<CloudArcadeProgress | null>;
  recordPronunciationAttempt: (input: {
    wordId: string;
    devanagari: string;
    iast: string;
    english: string;
    score: number;
    transcriptionConfidence: number;
    passed: boolean;
    mastered: boolean;
    audioQuality: PronunciationAttemptRecord['audioQuality'];
    heardText: string;
    issues: string[];
    feedback: string;
  }) => Promise<void>;
  saveResumeCheckpoint: (patch: ResumePositionPatch) => Promise<void>;
}

const LearnerAuthContext = createContext<LearnerAuthContextValue | null>(null);

const DRAFT_STORAGE_KEY = 'shabdafun_onboarding_draft_v1';

function savePendingDraft(draft: PendingOnboardingDraft | null) {
  try {
    if (!draft) {
      window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    }
  } catch {
    // Ignore storage issues
  }
}

function loadPendingDraft(): PendingOnboardingDraft | null {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingOnboardingDraft;
  } catch {
    return null;
  }
}

export const LearnerAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<LearnerProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [attempts, setAttempts] = useState<ExerciseAttemptRecord[]>([]);
  const [rewards, setRewards] = useState<LearnerRewardRecord[]>([]);
  const [cloudArcadeProgress, setCloudArcadeProgress] = useState<CloudArcadeProgress | null>(null);
  const [cloudArcadeLoaded, setCloudArcadeLoaded] = useState(false);
  const [pronunciationHistory, setPronunciationHistory] = useState<PronunciationAttemptRecord[]>([]);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('idle');
  const [lastSyncedAtIso, setLastSyncedAtIso] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthModalTab>('login');

  const seedExercises = useMemo(() => createSeedAbhyasaExercises(), []);
  const activeUidRef = useRef<string | null>(null);

  const isAdmin = useMemo(() => {
    if (!firebaseUser) return false;
    const isGoogleSignIn = firebaseUser.providerData.some((p) => p.providerId === 'google.com');
    return Boolean(
      isGoogleSignIn &&
        firebaseUser.emailVerified &&
        firebaseUser.email?.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase(),
    );
  }, [firebaseUser]);

  const needsEmailVerification = Boolean(firebaseUser && !firebaseUser.emailVerified);
  const needsOnboarding = Boolean(
    firebaseUser && firebaseUser.emailVerified && !profileLoading && !profile,
  );

  const continueTarget = useMemo<ContinueLearningTarget | null>(() => {
    if (!profile) return null;
    return resolveContinueLearningTarget(profile, attempts, seedExercises);
  }, [profile, attempts, seedExercises]);

  const syncOfflineQueueCount = useCallback((uid?: string) => {
    const all = loadOfflineQueue();
    setPendingSyncCount(uid ? all.filter((i) => i.uid === uid).length : 0);
  }, []);

  const markSyncedNow = useCallback(() => {
    setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced');
    setLastSyncedAtIso(new Date().toISOString());
    setSyncError(null);
  }, []);

  const loadAccountData = useCallback(
    async (user: User) => {
      setProfileLoading(true);
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        let loadedProfile = await fetchLearnerProfile(user.uid);
        if (!loadedProfile && user.emailVerified) {
          const draft = loadPendingDraft();
          if (draft) {
            loadedProfile = await createLearnerProfile({
              uid: user.uid,
              email: user.email,
              ...draft,
            });
            savePendingDraft(null);
          }
        }

        if (activeUidRef.current !== user.uid) return;

        if (loadedProfile) {
          setProfile(loadedProfile);
          const flushed = await flushOfflineAttemptQueue(loadedProfile);
          if (flushed.syncedCount > 0) {
            loadedProfile = flushed.updatedProfile;
            setProfile(loadedProfile);
          }
          const [attPage, rewardList, arcadeDoc, pronList] = await Promise.all([
            fetchLearnerAttempts(user.uid, 50),
            fetchLearnerRewards(user.uid),
            fetchCloudArcadeProgress(user.uid).catch(() => null),
            fetchPronunciationHistory(user.uid, 40).catch(() => []),
          ]);
          if (activeUidRef.current !== user.uid) return;
          setAttempts(attPage.attempts);
          setRewards(rewardList);
          setCloudArcadeProgress(arcadeDoc);
          setCloudArcadeLoaded(true);
          setPronunciationHistory(pronList);
          markSyncedNow();
        } else {
          setProfile(null);
          setAttempts([]);
          setRewards([]);
          setCloudArcadeProgress(null);
          setCloudArcadeLoaded(true);
          setPronunciationHistory([]);
          setSyncStatus('idle');
        }
        syncOfflineQueueCount(user.uid);
      } catch (err) {
        console.error('[LearnerAuth] Could not load profile:', err);
        setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
        setSyncError(err instanceof Error ? err.message : 'Cloud sync encountered an error.');
      } finally {
        setProfileLoading(false);
      }
    },
    [markSyncedNow, syncOfflineQueueCount],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      activeUidRef.current = user?.uid ?? null;
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setCloudArcadeLoaded(false);
        void loadAccountData(user);
      } else {
        setProfile(null);
        setAttempts([]);
        setRewards([]);
        setCloudArcadeProgress(null);
        setCloudArcadeLoaded(false);
        setPronunciationHistory([]);
        setPendingSyncCount(0);
        setSyncStatus('idle');
        setLastSyncedAtIso(null);
        setSyncError(null);
      }
    });
    return unsub;
  }, [loadAccountData]);

  // Real-time multi-device Firestore listeners (active only while signed in + verified + profile exists)
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.emailVerified || !profile?.uid) {
      return;
    }
    const uid = firebaseUser.uid;
    const handleListenerError = (err: Error) => {
      console.error('[LearnerAuth] Realtime listener error:', err);
      setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
      setSyncError('Live sync paused — tap Sync to reconnect.');
    };

    const unsubProfile = subscribeLearnerProfile(
      uid,
      (nextProfile) => {
        if (nextProfile) {
          setProfile(nextProfile);
          markSyncedNow();
        }
      },
      handleListenerError,
    );

    const unsubAttempts = subscribeLearnerAttempts(
      uid,
      (nextAttempts) => {
        setAttempts(nextAttempts);
        markSyncedNow();
      },
      handleListenerError,
      50,
    );

    const unsubRewards = subscribeLearnerRewards(
      uid,
      (nextRewards) => {
        setRewards(nextRewards);
      },
      handleListenerError,
    );

    const unsubArcade = subscribeCloudArcadeProgress(
      uid,
      (nextArcade) => {
        setCloudArcadeProgress(nextArcade);
        setCloudArcadeLoaded(true);
        markSyncedNow();
      },
      handleListenerError,
    );

    const unsubPron = subscribePronunciationHistory(
      uid,
      (nextHistory) => {
        setPronunciationHistory(nextHistory);
      },
      handleListenerError,
      40,
    );

    return () => {
      unsubProfile();
      unsubAttempts();
      unsubRewards();
      unsubArcade();
      unsubPron();
    };
  }, [authReady, firebaseUser, profile?.uid, markSyncedNow]);

  // Track online/offline state and flush offline queue when reconnected
  useEffect(() => {
    const handleOnline = () => {
      if (firebaseUser && profile) {
        setSyncStatus('syncing');
        void flushOfflineAttemptQueue(profile)
          .then((res) => {
            if (res.syncedCount > 0) {
              setProfile(res.updatedProfile);
            }
            syncOfflineQueueCount(firebaseUser.uid);
            markSyncedNow();
          })
          .catch(() => {
            setSyncStatus('error');
          });
      }
    };
    const handleOffline = () => {
      if (firebaseUser) {
        setSyncStatus('offline');
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [firebaseUser, profile, markSyncedNow, syncOfflineQueueCount]);

  // Automatically open onboarding modal when a verified user has no profile yet
  useEffect(() => {
    if (needsOnboarding && !authModalOpen) {
      setAuthModalTab('onboarding');
      setAuthModalOpen(true);
    }
  }, [needsOnboarding, authModalOpen]);

  const openAuthModal = useCallback(
    (tab?: AuthModalTab) => {
      if (tab) {
        setAuthModalTab(tab);
      } else if (firebaseUser && profile) {
        setAuthModalTab('settings');
      } else if (firebaseUser && !profile) {
        setAuthModalTab('onboarding');
      } else {
        setAuthModalTab('login');
      }
      setAuthModalOpen(true);
    },
    [firebaseUser, profile],
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    const existing = await fetchLearnerProfile(cred.user.uid);
    if (existing) {
      setAuthModalOpen(false);
    } else {
      setAuthModalTab('onboarding');
      setAuthModalOpen(true);
    }
  }, []);

  const registerWithEmail = useCallback(
    async (input: {
      email: string;
      password: string;
      nickname: string;
      ageGroup: LearnerAgeGroup;
      avatarSeed: number;
      parentConsentConfirmed: boolean;
      leaderboardOptIn: boolean;
    }) => {
      savePendingDraft({
        nickname: input.nickname,
        ageGroup: input.ageGroup,
        avatarSeed: input.avatarSeed,
        parentConsentConfirmed: input.parentConsentConfirmed,
        leaderboardOptIn: input.leaderboardOptIn,
      });
      const cred = await createUserWithEmailAndPassword(auth, input.email.trim(), input.password);
      await sendEmailVerification(cred.user);
      setAuthModalTab('onboarding');
    },
    [],
  );

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    if (cred.user.emailVerified) {
      const existing = await fetchLearnerProfile(cred.user.uid);
      if (existing) {
        setAuthModalOpen(false);
      } else {
        setAuthModalTab('onboarding');
      }
    } else {
      setAuthModalTab('onboarding');
    }
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Not signed in.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await reload(auth.currentUser);
    await auth.currentUser.getIdToken(true);
    setFirebaseUser(auth.currentUser);
    if (auth.currentUser.emailVerified) {
      await loadAccountData(auth.currentUser);
      return true;
    }
    return false;
  }, [loadAccountData]);

  const completeOnboarding = useCallback(
    async (input: PendingOnboardingDraft) => {
      const user = auth.currentUser;
      if (!user) throw new Error('Please sign in first.');
      if (!user.emailVerified) {
        throw new Error('Please verify your email address first, or sign in with Google.');
      }
      setSyncStatus('syncing');
      const created = await createLearnerProfile({
        uid: user.uid,
        email: user.email,
        ...input,
      });
      savePendingDraft(null);
      setProfile(created);
      setCloudArcadeLoaded(true);
      markSyncedNow();
      setAuthModalOpen(false);
    },
    [markSyncedNow],
  );

  const updateSettings = useCallback(
    async (input: PendingOnboardingDraft) => {
      const user = auth.currentUser;
      if (!user) throw new Error('Please sign in first.');
      setSyncStatus('syncing');
      const updated = await updateLearnerProfileSettings(user.uid, input);
      setProfile(updated);
      markSyncedNow();
      setAuthModalOpen(false);
    },
    [markSyncedNow],
  );

  const signOutLearner = useCallback(async () => {
    await signOut(auth);
    activeUidRef.current = null;
    setProfile(null);
    setAttempts([]);
    setRewards([]);
    setCloudArcadeProgress(null);
    setCloudArcadeLoaded(false);
    setPronunciationHistory([]);
    setSyncStatus('idle');
    setLastSyncedAtIso(null);
    setSyncError(null);
    setAuthModalOpen(false);
  }, []);

  const refreshLearnerData = useCallback(async () => {
    if (auth.currentUser) {
      await loadAccountData(auth.currentUser);
    }
  }, [loadAccountData]);

  const syncArcadeProgressToCloud = useCallback(
    async (
      localPayload: Omit<CloudArcadeProgress, 'uid' | 'syncVersion' | 'updatedAtIso'>,
    ): Promise<CloudArcadeProgress | null> => {
      const user = auth.currentUser;
      if (!user || !user.emailVerified || !profile) return null;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return null;
      }
      setSyncStatus('syncing');
      try {
        const merged = await saveCloudArcadeProgressTransaction(user.uid, localPayload);
        setCloudArcadeProgress(merged);
        markSyncedNow();
        return merged;
      } catch (err) {
        console.error('[LearnerAuth] Cloud arcade sync failed:', err);
        setSyncStatus('error');
        setSyncError('Could not save arcade progress to cloud — will retry.');
        return null;
      }
    },
    [profile, markSyncedNow],
  );

  const recordPronunciationAttempt = useCallback(
    async (input: {
      wordId: string;
      devanagari: string;
      iast: string;
      english: string;
      score: number;
      transcriptionConfidence: number;
      passed: boolean;
      mastered: boolean;
      audioQuality: PronunciationAttemptRecord['audioQuality'];
      heardText: string;
      issues: string[];
      feedback: string;
    }) => {
      const user = auth.currentUser;
      if (!user || !user.emailVerified || !profile) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      setSyncStatus('syncing');
      try {
        await savePronunciationAttemptRecord(user.uid, input);
        markSyncedNow();
      } catch (err) {
        console.error('[LearnerAuth] Pronunciation history save failed:', err);
        setSyncStatus('error');
        setSyncError('Could not save pronunciation record to cloud.');
      }
    },
    [profile, markSyncedNow],
  );

  const saveResumeCheckpoint = useCallback(
    async (patch: ResumePositionPatch) => {
      const user = auth.currentUser;
      if (!user || !user.emailVerified || !profile) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      try {
        await updateLearnerResumePosition(user.uid, patch);
        markSyncedNow();
      } catch (err) {
        console.error('[LearnerAuth] Resume checkpoint save failed:', err);
      }
    },
    [profile, markSyncedNow],
  );

  const value = useMemo<LearnerAuthContextValue>(
    () => ({
      firebaseUser,
      authReady,
      profile,
      profileLoading,
      attempts,
      rewards,
      cloudArcadeProgress,
      cloudArcadeLoaded,
      pronunciationHistory,
      continueTarget,
      syncStatus,
      lastSyncedAtIso,
      syncError,
      pendingSyncCount,
      isAdmin,
      needsOnboarding,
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
      setProfileDirect: setProfile,
      syncArcadeProgressToCloud,
      recordPronunciationAttempt,
      saveResumeCheckpoint,
    }),
    [
      firebaseUser,
      authReady,
      profile,
      profileLoading,
      attempts,
      rewards,
      cloudArcadeProgress,
      cloudArcadeLoaded,
      pronunciationHistory,
      continueTarget,
      syncStatus,
      lastSyncedAtIso,
      syncError,
      pendingSyncCount,
      isAdmin,
      needsOnboarding,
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
      syncArcadeProgressToCloud,
      recordPronunciationAttempt,
      saveResumeCheckpoint,
    ],
  );

  return <LearnerAuthContext.Provider value={value}>{children}</LearnerAuthContext.Provider>;
};

export function useLearnerAuth(): LearnerAuthContextValue {
  const ctx = useContext(LearnerAuthContext);
  if (!ctx) {
    throw new Error('useLearnerAuth must be used inside LearnerAuthProvider');
  }
  return ctx;
}
