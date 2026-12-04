import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
  fetchLearnerAttempts,
  fetchLearnerProfile,
  fetchLearnerRewards,
  flushOfflineAttemptQueue,
  loadOfflineQueue,
  updateLearnerProfileSettings,
} from '../services/learnerCloudService';
import type {
  ExerciseAttemptRecord,
  LearnerAgeGroup,
  LearnerProfile,
  LearnerRewardRecord,
} from '../../shared/learnerTypes';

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
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthModalTab>('login');

  const isAdmin = useMemo(() => {
    if (!firebaseUser) return false;
    if (
      firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
      firebaseUser.emailVerified
    ) {
      return true;
    }
    return profile?.role === 'admin';
  }, [firebaseUser, profile]);

  const needsEmailVerification = Boolean(firebaseUser && !firebaseUser.emailVerified);
  const needsOnboarding = Boolean(firebaseUser && firebaseUser.emailVerified && !profileLoading && !profile);

  const syncOfflineQueueCount = useCallback((uid?: string) => {
    const all = loadOfflineQueue();
    setPendingSyncCount(uid ? all.filter((i) => i.uid === uid).length : 0);
  }, []);

  const loadAccountData = useCallback(
    async (user: User) => {
      setProfileLoading(true);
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

        if (loadedProfile) {
          setProfile(loadedProfile);
          // Attempt flushing offline queue safely
          const flushed = await flushOfflineAttemptQueue(loadedProfile);
          if (flushed.syncedCount > 0) {
            loadedProfile = flushed.updatedProfile;
            setProfile(loadedProfile);
          }
          const [attPage, rewardList] = await Promise.all([
            fetchLearnerAttempts(user.uid, 40),
            fetchLearnerRewards(user.uid),
          ]);
          setAttempts(attPage.attempts);
          setRewards(rewardList);
        } else {
          setProfile(null);
          setAttempts([]);
          setRewards([]);
        }
        syncOfflineQueueCount(user.uid);
      } catch (err) {
        console.error('[LearnerAuth] Could not load profile:', err);
      } finally {
        setProfileLoading(false);
      }
    },
    [syncOfflineQueueCount],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        void loadAccountData(user);
      } else {
        setProfile(null);
        setAttempts([]);
        setRewards([]);
        setPendingSyncCount(0);
      }
    });
    return unsub;
  }, [loadAccountData]);

  // Auto-flush offline queue when connectivity returns
  useEffect(() => {
    const handleOnline = () => {
      if (firebaseUser && profile) {
        void flushOfflineAttemptQueue(profile).then((res) => {
          if (res.syncedCount > 0) {
            setProfile(res.updatedProfile);
            void loadAccountData(firebaseUser);
          }
          syncOfflineQueueCount(firebaseUser.uid);
        });
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [firebaseUser, profile, loadAccountData, syncOfflineQueueCount]);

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
      const created = await createLearnerProfile({
        uid: user.uid,
        email: user.email,
        ...input,
      });
      savePendingDraft(null);
      setProfile(created);
      setAuthModalOpen(false);
    },
    [],
  );

  const updateSettings = useCallback(async (input: PendingOnboardingDraft) => {
    const user = auth.currentUser;
    if (!user) throw new Error('Please sign in first.');
    const updated = await updateLearnerProfileSettings(user.uid, input);
    setProfile(updated);
    setAuthModalOpen(false);
  }, []);

  const signOutLearner = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setAttempts([]);
    setRewards([]);
    setAuthModalOpen(false);
  }, []);

  const refreshLearnerData = useCallback(async () => {
    if (auth.currentUser) {
      await loadAccountData(auth.currentUser);
    }
  }, [loadAccountData]);

  const value = useMemo<LearnerAuthContextValue>(
    () => ({
      firebaseUser,
      authReady,
      profile,
      profileLoading,
      attempts,
      rewards,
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
    }),
    [
      firebaseUser,
      authReady,
      profile,
      profileLoading,
      attempts,
      rewards,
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
