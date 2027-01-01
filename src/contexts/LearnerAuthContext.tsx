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
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  verifyPasswordResetCode,
  type User,
} from 'firebase/auth';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, googleProvider } from '../firebase';
import {
  clearPendingArcadeSync,
  createLearnerProfile,
  fetchCloudArcadeProgress,
  fetchLearnerAttempts,
  fetchLearnerProfile,
  fetchLearnerRewards,
  fetchPronunciationHistory,
  fetchWordRecognitionHistory,
  flushOfflineAttemptQueue,
  loadOfflineQueue,
  loadPendingArcadeSync,
  saveCloudArcadeProgressTransaction,
  savePendingArcadeSync,
  savePronunciationAttemptRecord,
  saveWordRecognitionHistoryTransaction,
  subscribeCloudArcadeProgress,
  subscribeLearnerAttempts,
  subscribeLearnerProfile,
  subscribeLearnerRewards,
  subscribePronunciationHistory,
  subscribeWordRecognitionHistory,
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
import {
  boundWordHistoryMap,
  createEmptyWordRecognitionHistory,
  mergeWordRecognitionHistories,
  recordShownWordsInHistory,
  type WordRecognitionHistoryState,
} from '../../shared/wordRecognitionHistory';
import type { AbhyasaExercise } from '../../shared/abhyasaTypes';

export type AuthModalTab =
  | 'login'
  | 'register'
  | 'reset'
  | 'confirm-reset'
  | 'onboarding'
  | 'settings';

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
  profileLoadError: string | null;
  attempts: ExerciseAttemptRecord[];
  rewards: LearnerRewardRecord[];
  cloudArcadeProgress: CloudArcadeProgress | null;
  cloudArcadeLoaded: boolean;
  cloudArcadeLoadError: string | null;
  wordRecognitionHistory: WordRecognitionHistoryState;
  wordRecognitionLoaded: boolean;
  pronunciationHistory: PronunciationAttemptRecord[];
  continueTarget: ContinueLearningTarget | null;
  syncStatus: CloudSyncStatus;
  lastSyncedAtIso: string | null;
  syncError: string | null;
  pendingSyncCount: number;
  pendingArcadeSync: boolean;
  isAdmin: boolean;
  needsOnboarding: boolean;
  needsEmailVerification: boolean;
  authModalOpen: boolean;
  authModalTab: AuthModalTab;
  passwordResetCode: string | null;
  authModalNotice: string | null;
  clearAuthModalNotice: () => void;
  clearPasswordResetCode: () => void;
  setSuppressAutoOnboarding: (suppress: boolean) => void;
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
  verifyResetCode: (oobCode: string) => Promise<string>;
  confirmResetPassword: (oobCode: string, newPassword: string) => Promise<void>;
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
  recordRecognizedWords: (wordIds: string | readonly string[]) => void;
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
const WORD_RECOG_STORAGE_PREFIX = 'shabdafun_word_recog_v1_';

function getWordRecogStorageKey(uid: string | null): string {
  return `${WORD_RECOG_STORAGE_PREFIX}${uid || 'guest'}`;
}

function loadLocalWordRecogHistory(uid: string | null): WordRecognitionHistoryState {
  const effectiveUid = uid || 'guest';
  try {
    if (typeof window === 'undefined') return createEmptyWordRecognitionHistory(effectiveUid);
    const raw = window.localStorage.getItem(getWordRecogStorageKey(uid));
    if (!raw) return createEmptyWordRecognitionHistory(effectiveUid);
    const parsed = JSON.parse(raw) as Partial<WordRecognitionHistoryState>;
    return {
      uid: effectiveUid,
      seenAtMs: boundWordHistoryMap(parsed.seenAtMs),
      lastWordId: typeof parsed.lastWordId === 'string' ? parsed.lastWordId : null,
      syncVersion: typeof parsed.syncVersion === 'number' ? parsed.syncVersion : 0,
      updatedAtIso:
        typeof parsed.updatedAtIso === 'string' ? parsed.updatedAtIso : new Date().toISOString(),
    };
  } catch {
    return createEmptyWordRecognitionHistory(effectiveUid);
  }
}

function saveLocalWordRecogHistory(uid: string | null, history: WordRecognitionHistoryState) {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(getWordRecogStorageKey(uid), JSON.stringify(history));
  } catch {
    // Ignore storage quota errors
  }
}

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
  const [profileConfirmedMissing, setProfileConfirmedMissing] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<ExerciseAttemptRecord[]>([]);
  const [rewards, setRewards] = useState<LearnerRewardRecord[]>([]);
  const [cloudArcadeProgress, setCloudArcadeProgress] = useState<CloudArcadeProgress | null>(null);
  const [cloudArcadeLoaded, setCloudArcadeLoaded] = useState(false);
  const [cloudArcadeLoadError, setCloudArcadeLoadError] = useState<string | null>(null);
  const [wordRecognitionHistory, setWordRecognitionHistory] = useState<WordRecognitionHistoryState>(
    () => loadLocalWordRecogHistory(null),
  );
  const [wordRecognitionLoaded, setWordRecognitionLoaded] = useState(true);
  const [pronunciationHistory, setPronunciationHistory] = useState<PronunciationAttemptRecord[]>([]);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('idle');
  const [lastSyncedAtIso, setLastSyncedAtIso] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [pendingArcadeSync, setPendingArcadeSync] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthModalTab>('login');

  const [seedExercises, setSeedExercises] = useState<AbhyasaExercise[]>([]);
  const activeUidRef = useRef<string | null>(null);
  const profileRef = useRef<LearnerProfile | null>(null);
  const wordRecogHistoryRef = useRef<WordRecognitionHistoryState>(wordRecognitionHistory);
  const wordRecogPushTimerRef = useRef<number | null>(null);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    wordRecogHistoryRef.current = wordRecognitionHistory;
  }, [wordRecognitionHistory]);

  const isAdmin = useMemo(() => {
    if (!firebaseUser) return false;
    const hasAllowedProvider = firebaseUser.providerData.some(
      (p) => p.providerId === 'google.com' || p.providerId === 'password',
    );
    return Boolean(
      hasAllowedProvider &&
        firebaseUser.emailVerified &&
        firebaseUser.email?.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase(),
    );
  }, [firebaseUser]);

  const needsEmailVerification = Boolean(firebaseUser && !firebaseUser.emailVerified);
  // CRITICAL: Only prompt onboarding when Firestore explicitly confirmed the profile document does NOT exist.
  // Never prompt onboarding when fetchLearnerProfile failed due to a network/Firestore error!
  const needsOnboarding = Boolean(
    firebaseUser &&
      firebaseUser.emailVerified &&
      !profileLoading &&
      !profile &&
      profileConfirmedMissing &&
      !profileLoadError,
  );

  // Lazy-load Abhyāsa curriculum metadata strictly for signed-in learners (never bloats guest/Home startup)
  useEffect(() => {
    if (!profile || seedExercises.length > 0) return;
    let cancelled = false;
    void import('../../shared/abhyasaSeedData')
      .then((mod) => {
        if (!cancelled) {
          setSeedExercises(mod.createSeedAbhyasaExercises());
        }
      })
      .catch(() => {
        // Non-critical fallback: continueTarget resolves safely without seed metadata
      });
    return () => {
      cancelled = true;
    };
  }, [profile, seedExercises.length]);

  const continueTarget = useMemo<ContinueLearningTarget | null>(() => {
    if (!profile || seedExercises.length === 0) return null;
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
    async (user: User, options?: { skipInitialListFetch?: boolean }) => {
      setProfileLoading(true);
      setProfileLoadError(null);
      setCloudArcadeLoadError(null);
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
          setProfileConfirmedMissing(false);
          setProfileLoadError(null);
          setProfile(loadedProfile);
          const flushed = await flushOfflineAttemptQueue(loadedProfile);
          if (flushed.syncedCount > 0) {
            loadedProfile = flushed.updatedProfile;
            setProfile(loadedProfile);
          }

          // Load word recognition history (and optionally attempts/rewards/pronunciation on explicit refresh).
          // On initial auth boot, real-time onSnapshot listeners attach immediately after setProfile(),
          // so skipping the duplicate getDocs saves up to ~150 Firestore read units per login.
          let arcadeDoc: CloudArcadeProgress | null = null;
          let arcadeFailed = false;
          const skipLists = Boolean(options?.skipInitialListFetch);
          const [attPage, rewardList, pronList, wordRecogDoc] = await Promise.all([
            skipLists ? Promise.resolve(null) : fetchLearnerAttempts(user.uid, 50),
            skipLists ? Promise.resolve(null) : fetchLearnerRewards(user.uid),
            skipLists
              ? Promise.resolve(null)
              : fetchPronunciationHistory(user.uid, 40).catch((err) => {
                  console.warn('[LearnerAuth] Pronunciation history read failed:', err);
                  return [] as PronunciationAttemptRecord[];
                }),
            fetchWordRecognitionHistory(user.uid).catch((err) => {
              console.warn('[LearnerAuth] Word recognition read failed:', err);
              return null;
            }),
          ]);

          try {
            arcadeDoc = await fetchCloudArcadeProgress(user.uid);
            // If there is a pending local arcade write queued from a previous offline/failed save, flush it now!
            const pendingArcade = loadPendingArcadeSync(user.uid);
            if (pendingArcade) {
              try {
                const mergedSaved = await saveCloudArcadeProgressTransaction(user.uid, pendingArcade);
                arcadeDoc = mergedSaved;
                clearPendingArcadeSync(user.uid);
                setPendingArcadeSync(false);
              } catch (flushErr) {
                console.error('[LearnerAuth] Pending arcade sync flush failed:', flushErr);
                setPendingArcadeSync(true);
                arcadeFailed = true;
                setCloudArcadeLoadError(
                  'Your unsaved arcade progress is safely queued on this device, but cloud sync failed. Tap Retry Sync.',
                );
              }
            } else {
              setPendingArcadeSync(false);
            }
          } catch (arcadeErr) {
            console.error('[LearnerAuth] Could not load cloud arcade progress:', arcadeErr);
            arcadeFailed = true;
            setCloudArcadeLoadError(
              'Could not load your saved arcade progress from the cloud. Keeping your device backup safe until connection returns.',
            );
          }

          if (activeUidRef.current !== user.uid) return;
          if (attPage) setAttempts(attPage.attempts);
          if (rewardList) setRewards(rewardList);
          if (!arcadeFailed) {
            setCloudArcadeProgress(arcadeDoc);
            setCloudArcadeLoaded(true);
            setCloudArcadeLoadError(null);
          }
          if (pronList) setPronunciationHistory(pronList);
          const localUidHistory = loadLocalWordRecogHistory(user.uid);
          const mergedWordRecog = mergeWordRecognitionHistories(
            wordRecogDoc,
            localUidHistory,
            user.uid,
          );
          saveLocalWordRecogHistory(user.uid, mergedWordRecog);
          setWordRecognitionHistory(mergedWordRecog);
          setWordRecognitionLoaded(true);
          // Push local offline entries up to cloud if local had newer stamps
          if (
            Object.keys(localUidHistory.seenAtMs).some(
              (wid) => (localUidHistory.seenAtMs[wid] ?? 0) > (wordRecogDoc?.seenAtMs?.[wid] ?? 0),
            )
          ) {
            void saveWordRecognitionHistoryTransaction(user.uid, mergedWordRecog).catch(() => {});
          }

          if (arcadeFailed) {
            setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
            setSyncError('Could not complete cloud sync — tap Retry Sync so your latest progress is saved.');
          } else {
            markSyncedNow();
          }
        } else {
          setProfileConfirmedMissing(true);
          setProfileLoadError(null);
          setProfile(null);
          setAttempts([]);
          setRewards([]);
          setCloudArcadeProgress(null);
          setCloudArcadeLoaded(true);
          setCloudArcadeLoadError(null);
          setWordRecognitionHistory(loadLocalWordRecogHistory(user.uid));
          setWordRecognitionLoaded(true);
          setPronunciationHistory([]);
          setPendingArcadeSync(Boolean(loadPendingArcadeSync(user.uid)));
          setSyncStatus('idle');
        }
        syncOfflineQueueCount(user.uid);
      } catch (err) {
        console.error('[LearnerAuth] Could not load profile:', err);
        const message =
          'Could not connect to your cloud account right now. Your saved data has NOT been reset — please tap Retry Sync.';
        setProfileConfirmedMissing(false);
        setProfileLoadError(message);
        setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
        setSyncError(message);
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
        setProfileConfirmedMissing(false);
        setProfileLoadError(null);
        setCloudArcadeLoadError(null);
        setCloudArcadeLoaded(false);
        setWordRecognitionLoaded(false);
        setWordRecognitionHistory(loadLocalWordRecogHistory(user.uid));
        setPendingArcadeSync(Boolean(loadPendingArcadeSync(user.uid)));
        void loadAccountData(user, { skipInitialListFetch: user.emailVerified });
      } else {
        setProfile(null);
        setProfileConfirmedMissing(false);
        setProfileLoadError(null);
        setAttempts([]);
        setRewards([]);
        setCloudArcadeProgress(null);
        setCloudArcadeLoaded(false);
        setCloudArcadeLoadError(null);
        setWordRecognitionHistory(loadLocalWordRecogHistory(null));
        setWordRecognitionLoaded(true);
        setPronunciationHistory([]);
        setPendingSyncCount(0);
        setPendingArcadeSync(false);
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

    const unsubWordRecog = subscribeWordRecognitionHistory(
      uid,
      (remoteHistory) => {
        if (!remoteHistory) return;
        setWordRecognitionHistory((prev) => {
          const merged = mergeWordRecognitionHistories(remoteHistory, prev, uid);
          saveLocalWordRecogHistory(uid, merged);
          return merged;
        });
        setWordRecognitionLoaded(true);
      },
      handleListenerError,
    );

    return () => {
      unsubProfile();
      unsubAttempts();
      unsubRewards();
      unsubArcade();
      unsubPron();
      unsubWordRecog();
    };
  }, [authReady, firebaseUser, profile?.uid, markSyncedNow]);

  // Track online/offline state and flush ALL pending offline queues (attempts + arcade progress) when reconnected
  useEffect(() => {
    const handleOnline = () => {
      if (!firebaseUser) return;
      if (!profile) {
        void loadAccountData(firebaseUser);
        return;
      }
      setSyncStatus('syncing');
      void (async () => {
        try {
          const res = await flushOfflineAttemptQueue(profile);
          if (res.syncedCount > 0) {
            setProfile(res.updatedProfile);
          }
          syncOfflineQueueCount(firebaseUser.uid);

          const pendingArcade = loadPendingArcadeSync(firebaseUser.uid);
          if (pendingArcade) {
            const merged = await saveCloudArcadeProgressTransaction(firebaseUser.uid, pendingArcade);
            clearPendingArcadeSync(firebaseUser.uid);
            setPendingArcadeSync(false);
            setCloudArcadeProgress(merged);
            setCloudArcadeLoaded(true);
            setCloudArcadeLoadError(null);
          }
          if (res.failedCount > 0) {
            setSyncStatus('error');
            setSyncError(
              res.lastError ||
                `${res.failedCount} offline item(s) could not sync yet — tap Sync to retry.`,
            );
          } else {
            markSyncedNow();
          }
        } catch (err) {
          console.error('[LearnerAuth] Online reconnect sync failed:', err);
          setSyncStatus('error');
          setSyncError('Reconnect sync failed — tap Retry Sync to save your queued progress.');
        }
      })();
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
  }, [firebaseUser, profile, loadAccountData, markSyncedNow, syncOfflineQueueCount]);

  // Password reset action code held strictly in React memory (never persisted or logged)
  const [passwordResetCode, setPasswordResetCode] = useState<string | null>(null);
  const [authModalNotice, setAuthModalNotice] = useState<string | null>(null);

  const clearAuthModalNotice = useCallback(() => {
    setAuthModalNotice(null);
  }, []);

  const clearPasswordResetCode = useCallback(() => {
    setPasswordResetCode(null);
  }, []);

  // Intercept Firebase password-reset links (?mode=resetPassword&oobCode=...) or return redirect (?reset=done)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const mode = url.searchParams.get('mode');
    const resetFlag = url.searchParams.get('reset');

    if (mode === 'resetPassword') {
      const code = url.searchParams.get('oobCode') ?? '';
      // Remove sensitive action parameters from the address bar and browser history immediately
      ['mode', 'oobCode', 'apiKey', 'continueUrl', 'lang'].forEach((k) => url.searchParams.delete(k));
      const cleanPath = url.pathname === '/reset-password' ? '/' : url.pathname;
      const cleanUrl = `${cleanPath}${url.search}${url.hash}`;
      window.history.replaceState({}, document.title, cleanUrl);
      setPasswordResetCode(code);
      setAuthModalNotice(null);
      setAuthModalTab('confirm-reset');
      setAuthModalOpen(true);
      return;
    }

    if (resetFlag === 'done') {
      url.searchParams.delete('reset');
      const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, document.title, cleanUrl);
      setAuthModalNotice(
        'Your password has been updated. You can now sign in with your new password.',
      );
      setAuthModalTab('login');
      setAuthModalOpen(true);
    }
  }, []);

  // Suppress auto-opening student onboarding while dedicated Developer Login flow is active
  const [suppressAutoOnboarding, setSuppressAutoOnboarding] = useState<boolean>(false);

  // Automatically open onboarding modal when a verified user has no profile yet
  useEffect(() => {
    if (
      needsOnboarding &&
      !authModalOpen &&
      authModalTab !== 'confirm-reset' &&
      !suppressAutoOnboarding
    ) {
      setAuthModalTab('onboarding');
      setAuthModalOpen(true);
    }
  }, [needsOnboarding, authModalOpen, authModalTab, suppressAutoOnboarding]);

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
    setPasswordResetCode(null);
    setAuthModalNotice(null);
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
    const trimmed = email.trim();
    const canUseContinueUrl =
      typeof window !== 'undefined' &&
      /^https?:\/\//.test(window.location.origin);

    try {
      if (canUseContinueUrl) {
        try {
          await sendPasswordResetEmail(auth, trimmed, {
            url: `${window.location.origin}/?reset=done`,
            handleCodeInApp: false,
          });
          return;
        } catch (err) {
          const code =
            err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
              ? err.code.toLowerCase()
              : '';
          // If the current preview/host domain isn't allowlisted in Firebase Auth yet,
          // fall back cleanly to Firebase's default hosted action link.
          if (
            code === 'auth/unauthorized-continue-uri' ||
            code === 'auth/invalid-continue-uri' ||
            code === 'auth/missing-continue-uri'
          ) {
            await sendPasswordResetEmail(auth, trimmed);
            return;
          }
          throw err;
        }
      }
      await sendPasswordResetEmail(auth, trimmed);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
          ? err.code.toLowerCase()
          : '';
      // Never reveal whether an email address is registered or disabled.
      if (code === 'auth/user-not-found' || code === 'auth/user-disabled') {
        return;
      }
      throw err;
    }
  }, []);

  const verifyResetCode = useCallback(async (oobCode: string): Promise<string> => {
    return verifyPasswordResetCode(auth, oobCode);
  }, []);

  const confirmResetPassword = useCallback(
    async (oobCode: string, newPassword: string): Promise<void> => {
      await confirmPasswordReset(auth, oobCode, newPassword);
      setPasswordResetCode(null);
    },
    [],
  );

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
      setProfileConfirmedMissing(false);
      setProfileLoadError(null);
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
    // Best-effort flush of any pending arcade progress before signing out so nothing is ever lost on logout
    const currentUser = auth.currentUser;
    if (currentUser && currentUser.emailVerified && profileRef.current) {
      const pendingArcade = loadPendingArcadeSync(currentUser.uid);
      if (pendingArcade && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          await saveCloudArcadeProgressTransaction(currentUser.uid, pendingArcade);
          clearPendingArcadeSync(currentUser.uid);
        } catch (err) {
          // Keep pending queue safely under this UID in localStorage so it syncs next time this user signs in!
          console.warn('[LearnerAuth] Could not flush pending arcade sync before sign-out:', err);
        }
      }
    }
    await signOut(auth);
    activeUidRef.current = null;
    profileRef.current = null;
    setProfile(null);
    setProfileConfirmedMissing(false);
    setProfileLoadError(null);
    setAttempts([]);
    setRewards([]);
    setCloudArcadeProgress(null);
    setCloudArcadeLoaded(false);
    setCloudArcadeLoadError(null);
    setPronunciationHistory([]);
    setPendingArcadeSync(false);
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

  // Stable function reference (reads profile via profileRef) so realtime profile snapshots never cancel pending cloud writes!
  const syncArcadeProgressToCloud = useCallback(
    async (
      localPayload: Omit<CloudArcadeProgress, 'uid' | 'syncVersion' | 'updatedAtIso'>,
    ): Promise<CloudArcadeProgress | null> => {
      const user = auth.currentUser;
      if (!user || !user.emailVerified) return null;

      // Always queue the latest payload durably under this UID BEFORE attempting network write
      savePendingArcadeSync(user.uid, localPayload);
      setPendingArcadeSync(true);

      if (!profileRef.current) {
        // Profile not created/loaded yet; pending queue stays safely stored and will auto-flush once profile exists
        return null;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        setSyncError('Offline — your latest progress is saved on this device and will sync when internet returns.');
        return null;
      }

      setSyncStatus('syncing');
      try {
        const merged = await saveCloudArcadeProgressTransaction(user.uid, localPayload);
        clearPendingArcadeSync(user.uid);
        setPendingArcadeSync(false);
        setCloudArcadeProgress(merged);
        setCloudArcadeLoaded(true);
        setCloudArcadeLoadError(null);
        markSyncedNow();
        return merged;
      } catch (err) {
        console.error('[LearnerAuth] Cloud arcade sync failed:', err);
        setSyncStatus('error');
        setSyncError(
          'Your latest game/daily progress has NOT saved to the cloud yet. It is safely queued on this device — tap Retry Sync.',
        );
        return null;
      }
    },
    [markSyncedNow],
  );

  const recordRecognizedWords = useCallback(
    (wordIds: string | readonly string[]) => {
      const uid = auth.currentUser?.uid ?? null;
      const effectiveUid = uid || 'guest';
      const next = recordShownWordsInHistory(wordRecogHistoryRef.current, effectiveUid, wordIds);
      wordRecogHistoryRef.current = next;
      saveLocalWordRecogHistory(uid, next);
      setWordRecognitionHistory(next);

      const user = auth.currentUser;
      if (!user || !user.emailVerified || !profile) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      if (wordRecogPushTimerRef.current !== null) {
        window.clearTimeout(wordRecogPushTimerRef.current);
      }
      wordRecogPushTimerRef.current = window.setTimeout(() => {
        wordRecogPushTimerRef.current = null;
        void saveWordRecognitionHistoryTransaction(user.uid, wordRecogHistoryRef.current)
          .then((saved) => {
            if (activeUidRef.current === user.uid) {
              saveLocalWordRecogHistory(user.uid, saved);
              setWordRecognitionHistory(saved);
              markSyncedNow();
            }
          })
          .catch((err) => {
            console.error('[LearnerAuth] Word recognition history sync failed:', err);
          });
      }, 350);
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
      profileLoadError,
      attempts,
      rewards,
      cloudArcadeProgress,
      cloudArcadeLoaded,
      cloudArcadeLoadError,
      wordRecognitionHistory,
      wordRecognitionLoaded,
      pronunciationHistory,
      continueTarget,
      syncStatus,
      lastSyncedAtIso,
      syncError,
      pendingSyncCount,
      pendingArcadeSync,
      isAdmin,
      needsOnboarding,
      needsEmailVerification,
      authModalOpen,
      authModalTab,
      passwordResetCode,
      authModalNotice,
      clearAuthModalNotice,
      clearPasswordResetCode,
      setSuppressAutoOnboarding,
      openAuthModal,
      closeAuthModal,
      signInWithGoogle,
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
      setProfileDirect: setProfile,
      syncArcadeProgressToCloud,
      recordRecognizedWords,
      recordPronunciationAttempt,
      saveResumeCheckpoint,
    }),
    [
      firebaseUser,
      authReady,
      profile,
      profileLoading,
      profileLoadError,
      attempts,
      rewards,
      cloudArcadeProgress,
      cloudArcadeLoaded,
      cloudArcadeLoadError,
      wordRecognitionHistory,
      wordRecognitionLoaded,
      pronunciationHistory,
      continueTarget,
      syncStatus,
      lastSyncedAtIso,
      syncError,
      pendingSyncCount,
      pendingArcadeSync,
      isAdmin,
      needsOnboarding,
      needsEmailVerification,
      authModalOpen,
      authModalTab,
      passwordResetCode,
      authModalNotice,
      clearAuthModalNotice,
      clearPasswordResetCode,
      setSuppressAutoOnboarding,
      openAuthModal,
      closeAuthModal,
      signInWithGoogle,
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
      syncArcadeProgressToCloud,
      recordRecognizedWords,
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
