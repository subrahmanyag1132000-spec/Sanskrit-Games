import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  Coins,
  Compass,
  Gamepad2,
  RefreshCw,
  Sparkles,
  Star,
  Trophy,
  VolumeX,
} from 'lucide-react';
import {
  CATEGORIES,
  GAME_CATALOG,
  SANSKRIT_WORDS,
  type GameId,
  type SanskritWord,
} from './data/sanskritData';
import type { AbhyasaExercise, AbhyasaTopicId } from '../shared/abhyasaTypes';
import { createSeedAbhyasaExercises } from '../shared/abhyasaSeedData';
import { mergeCloudArcadeProgress } from '../shared/learnerTypes';
import type { PronunciationAssessmentResult } from '../shared/sanskritPhonetics';
import { useLearnerAuth } from './contexts/LearnerAuthContext';
import { Header, type ActiveView } from './components/Header';
import { SafeImage } from './components/SafeImage';
import { ArcadeHubView } from './components/ArcadeHubView';
import { AbhyasaHubView } from './components/abhyasa/AbhyasaHubView';
import { LearnerAuthModal } from './components/auth/LearnerAuthModal';
import { MamaAdhyayanamDashboard } from './components/dashboard/MamaAdhyayanamDashboard';
import { LeaderboardChallengeView } from './components/leaderboard/LeaderboardChallengeView';
import { MandukaHopGame } from './components/games/MandukaHopGame';
import {
  ChitraDragMatchGame,
  type ChitraMatchMode,
} from './components/games/ChitraDragMatchGame';
import { ShabdaBlocksGame } from './components/games/ShabdaBlocksGame';
import { SmritiCardsGame } from './components/games/SmritiCardsGame';
import { SandhiLabGame } from './components/games/SandhiLabGame';
import { WordSeekGame } from './components/games/WordSeekGame';
import { WordbookView } from './components/WordbookView';
import { StarsPassportView } from './components/StarsPassportView';
import { AdventureMapView } from './components/AdventureMapView';
import { PronunciationStudioView } from './components/PronunciationStudioView';
import { DailyChallengeView } from './components/DailyChallengeView';
import { ContextualMediaSheet } from './components/developer/ContextualMediaSheet';
import { RecycleBinModal } from './components/developer/RecycleBinModal';
import { DeveloperEditTrigger } from './components/developer/DeveloperEditTrigger';
import { useDeveloperMode } from './contexts/DeveloperModeContext';
import { useStarEconomy } from './contexts/StarEconomyContext';
import type { PublicSiteConfigResponse } from '../shared/developerTypes';
import { StarConfettiOverlay, type CelebrationEvent } from './components/StarConfettiOverlay';
import { WordVisual } from './components/WordVisual';
import { AudioSpeakerButton } from './components/AudioSpeakerButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
import {
  ARCADE_TILE_SPRING,
  EarnedStarsRow,
  GAME_TILE_THEMES,
  MINI_TILE_SPRING,
  PALETTE_STYLES,
  TileProgressBar,
  WORDBOOK_TILE_THEME,
} from './components/ArcadeTileElements';
import {
  computeDailyStreak,
  getDisplayDate,
  getLocalDateKey,
} from './utils/dailyChallenge';
import {
  ADVENTURE_REALMS,
  appendActivity,
  cloudProgressToPlayerProgress,
  computePlayerXp,
  DEFAULT_PROGRESS,
  getCurrentLearningLevelInfo,
  getEarnedStarsForGame,
  getMigratableGuestProgress,
  getUnmergedGuestFavoriteIds,
  hasSubstantiveProgress,
  loadProgress,
  markGuestFavoriteIdsMerged,
  markGuestProgressMigrated,
  playerProgressToCloudPayload,
  saveProgress,
  type AdventureRealm,
  type PlayerProgress,
} from './utils/progress';
import {
  buildHashUrl,
  buildIntermediateChain,
  classifyNavigationTransition,
  evaluateHomepageBackPress,
  EXIT_CONFIRM_WINDOW_MS,
  getParentRoute,
  getRouteKey,
  getTransitionStageKey,
  HOME_ROUTE,
  normalizeRoute,
  parseRouteFromHash,
  type AppRouteState,
  type RouteTransitionMode,
  type ShabdaHistoryEntry,
} from './utils/navigationHistory';
import {
  playPop,
  playVictory,
  preloadCompanionVoices,
  speakSanskrit,
  subscribeStudioVoiceNotice,
  type StudioVoiceNotice,
} from './utils/sound';

import {
  FLOATING_PANEL_VARIANTS,
  MOTION_DURATIONS,
  MOTION_EASE_SMOOTH,
} from './utils/motionTokens';

const HERO_IMAGE = '/src/assets/images/hero_sanskrit_playground_1795848750213.jpg';
const SEED_EXERCISES = createSeedAbhyasaExercises();
const GUEST_SESSION_STORAGE_KEY = 'shabdafun_guest_session_v1';
const NAV_DOUBLE_CLICK_GUARD_MS = 220;

interface StageVariantContext {
  mode: RouteTransitionMode;
  reduced: boolean;
}

const STAGE_VARIANTS = {
  initial: ({ mode, reduced }: StageVariantContext) => {
    if (reduced) {
      return { opacity: 0, scale: 1, y: 0 };
    }
    if (mode === 'enter-game') {
      return { opacity: 0, scale: 1.035, y: 6 };
    }
    if (mode === 'exit-game') {
      return { opacity: 0, scale: 0.965, y: 6 };
    }
    return { opacity: 0, scale: 0.992, y: 10 };
  },
  animate: ({ mode, reduced }: StageVariantContext) => ({
    opacity: 1,
    scale: 1,
    y: 0,
    pointerEvents: 'auto' as const,
    transition: reduced
      ? { duration: 0.01 }
      : mode === 'enter-game'
        ? { duration: MOTION_DURATIONS.gameEnter, ease: MOTION_EASE_SMOOTH }
        : mode === 'exit-game'
          ? { duration: MOTION_DURATIONS.gameReturnEnter, ease: MOTION_EASE_SMOOTH }
          : { duration: MOTION_DURATIONS.pageEnter, ease: MOTION_EASE_SMOOTH },
  }),
  exit: ({ mode, reduced }: StageVariantContext) => {
    if (reduced) {
      return { opacity: 0, scale: 1, y: 0, pointerEvents: 'none' as const, transition: { duration: 0.01 } };
    }
    if (mode === 'enter-game') {
      return {
        opacity: 0,
        scale: 0.965,
        y: -4,
        pointerEvents: 'none' as const,
        transition: { duration: MOTION_DURATIONS.gameExit, ease: MOTION_EASE_SMOOTH },
      };
    }
    if (mode === 'exit-game') {
      return {
        opacity: 0,
        scale: 1.03,
        y: -4,
        pointerEvents: 'none' as const,
        transition: { duration: MOTION_DURATIONS.gameReturnExit, ease: MOTION_EASE_SMOOTH },
      };
    }
    return {
      opacity: 0,
      scale: 0.995,
      y: -6,
      pointerEvents: 'none' as const,
      transition: { duration: MOTION_DURATIONS.pageExit, ease: MOTION_EASE_SMOOTH },
    };
  },
};

function formatFrontPageGoogleError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in window was closed. Tap Login with Google to try again, or Use as Guest right away.';
  }
  if (raw.includes('auth/popup-blocked')) {
    return 'Pop-up was blocked by your browser. Allow pop-ups for ShabdaFun or use the Sign In menu.';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'Unable to reach Google right now. Check your internet connection or play as Guest.';
  }
  return 'Could not sign in with Google right now. Try again or continue as Guest.';
}

function findExerciseSection(exerciseId: AbhyasaTopicId | null | undefined): 1 | 2 | 3 | 4 | null {
  if (!exerciseId) return null;
  const found = SEED_EXERCISES.find((e) => e.id === exerciseId);
  return found ? found.section : null;
}

export default function App() {
  const {
    firebaseUser,
    profile,
    profileLoadError,
    cloudArcadeProgress,
    cloudArcadeLoaded,
    cloudArcadeLoadError,
    continueTarget,
    syncStatus,
    syncError,
    pendingSyncCount,
    pendingArcadeSync,
    openAuthModal,
    signInWithGoogle,
    refreshLearnerData,
    syncArcadeProgressToCloud,
    recordPronunciationAttempt,
    saveResumeCheckpoint,
  } = useLearnerAuth();
  const prefersReducedMotion = useReducedMotion();
  const {
    isDeveloperAuthenticated,
    isVerifyingDeveloper,
    developerEmail,
    recycleBinCount,
    openRecycleBin,
    logoutDeveloper,
    getItemOverride,
  } = useDeveloperMode();
  const {
    wallet: starWallet,
    walletLoaded: starWalletLoaded,
    cloudWalletAuthoritative,
    syncLegacyStarsOnce,
    recordEarnedStars,
  } = useStarEconomy();

  const [route, setRoute] = useState<AppRouteState>(() => {
    if (typeof window === 'undefined') return HOME_ROUTE;
    if (
      /^\/(admin|developer|dev|admin-audio|settings|audio-settings|controls|audio-controls|appearance)(\/|$)/i.test(
        window.location.pathname,
      )
    ) {
      return { view: 'admin-audio' };
    }
    const parsed = parseRouteFromHash(window.location.hash);
    if (parsed.view === 'abhyasa' && parsed.abhyasaExerciseId && !parsed.abhyasaSection) {
      return normalizeRoute({
        ...parsed,
        abhyasaSection: findExerciseSection(parsed.abhyasaExerciseId),
      });
    }
    return parsed;
  });

  const activeView = route.view;
  const activeArcadeCategory = route.arcadeCategory ?? 'all';
  const activeGameId = route.gameId ?? null;
  const chitraMode: ChitraMatchMode = route.chitraMode ?? 'picture-match';
  const activeRealmId = route.realmId ?? null;
  const abhyasaSection = route.abhyasaSection ?? null;
  const abhyasaExerciseId = route.abhyasaExerciseId ?? null;
  const activeWordCategory = route.wordCategory ?? null;
  const speakWordId = route.speakWordId ?? null;
  const dashboardSubTab = route.dashboardSubTab ?? 'study';

  const [, setLeaderboardVersion] = useState(0);
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress(null));
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [voiceNotice, setVoiceNotice] = useState<StudioVoiceNotice | null>(null);
  const [showExitPrompt, setShowExitPrompt] = useState(false);
  const [siteConfig, setSiteConfig] = useState<PublicSiteConfigResponse | null>(null);
  const [dismissedAnnouncementKey, setDismissedAnnouncementKey] = useState<string | null>(null);
  const [transitionMode, setTransitionMode] = useState<RouteTransitionMode>('default');
  const [homeGoogleBusy, setHomeGoogleBusy] = useState(false);
  const [homeGoogleError, setHomeGoogleError] = useState<string | null>(null);
  const [guestSessionActive, setGuestSessionActive] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.sessionStorage.getItem(GUEST_SESSION_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const refreshSiteConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/site-config', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as PublicSiteConfigResponse;
      setSiteConfig(data);
    } catch {
      // Non-blocking: default static ShabdaFun copy and layout continue seamlessly offline
    }
  }, []);

  useEffect(() => {
    void refreshSiteConfig();
  }, [refreshSiteConfig]);

  useEffect(() => {
    if (firebaseUser) {
      setHomeGoogleError(null);
      setGuestSessionActive(false);
      try {
        window.sessionStorage.removeItem(GUEST_SESSION_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
    }
  }, [firebaseUser]);

  const routeRef = useRef<AppRouteState>(route);
  const exitArmedUntilRef = useRef<number | null>(null);
  const exitPromptTimerRef = useRef<number | null>(null);
  const historyInitializedRef = useRef<boolean>(false);
  const voiceNoticeTimerRef = useRef<number | null>(null);
  const scrollPositionsRef = useRef<Map<string, number>>(new Map());
  const navLockUntilRef = useRef<number>(0);
  const hydratedUidRef = useRef<string | null>(null);
  const previewUidRef = useRef<string | null>(null);
  const lastAppliedCloudVersionRef = useRef<number>(-1);
  const suppressCloudPushRef = useRef<boolean>(false);
  const cloudPushTimerRef = useRef<number | null>(null);
  const lastSyncedLevelRef = useRef<number | null>(null);
  const learnedWordIdsRef = useRef<string[]>(progress.learnedWordIds);
  const completedDailyDatesRef = useRef<string[]>(progress.completedDailyDates);
  const latestProgressRef = useRef<PlayerProgress>(progress);
  const pendingCloudFlushRef = useRef<boolean>(false);
  const lastMirroredWalletRef = useRef<{ uid: string; balance: number; lifetimeSpent: number } | null>(null);

  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  useEffect(() => {
    latestProgressRef.current = progress;
    learnedWordIdsRef.current = progress.learnedWordIds;
    completedDailyDatesRef.current = progress.completedDailyDates;
  }, [progress]);

  const clearExitConfirmation = useCallback(() => {
    exitArmedUntilRef.current = null;
    setShowExitPrompt(false);
    if (exitPromptTimerRef.current !== null) {
      window.clearTimeout(exitPromptTimerRef.current);
      exitPromptTimerRef.current = null;
    }
  }, []);

  const restoreScrollForRoute = useCallback((target: AppRouteState) => {
    if (typeof window === 'undefined') return;
    const savedY = scrollPositionsRef.current.get(getRouteKey(target)) ?? 0;
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: savedY, behavior: 'auto' });
    });
  }, []);

  const navigateTo = useCallback(
    (nextInput: AppRouteState, opts?: { replace?: boolean; skipScroll?: boolean }) => {
      const normalized = normalizeRoute(
        nextInput.view === 'abhyasa' && nextInput.abhyasaExerciseId && !nextInput.abhyasaSection
          ? { ...nextInput, abhyasaSection: findExerciseSection(nextInput.abhyasaExerciseId) }
          : nextInput,
      );
      const currentKey = getRouteKey(routeRef.current);
      const nextKey = getRouteKey(normalized);

      if (currentKey === nextKey) {
        return;
      }

      const currentStageKey = getTransitionStageKey(routeRef.current);
      const nextStageKey = getTransitionStageKey(normalized);
      const nowMs = Date.now();
      if (currentStageKey !== nextStageKey && nowMs < navLockUntilRef.current) {
        return;
      }

      clearExitConfirmation();

      if (typeof window !== 'undefined') {
        scrollPositionsRef.current.set(currentKey, window.scrollY);
      }

      const nextTransition = classifyNavigationTransition(routeRef.current, normalized);
      if (currentStageKey !== nextStageKey) {
        navLockUntilRef.current = nowMs + NAV_DOUBLE_CLICK_GUARD_MS;
      }

      if (typeof window !== 'undefined' && window.history) {
        if (opts?.replace) {
          const entry: ShabdaHistoryEntry = {
            __sf: 'route',
            key: nextKey,
            route: normalized,
          };
          window.history.replaceState(entry, '', buildHashUrl(normalized));
        } else {
          // Push intermediate parents when deep-jumping (e.g. Home -> Exercise 3.4 pushes Section 3 first)
          const chain = buildIntermediateChain(routeRef.current, normalized);
          for (const step of chain) {
            const stepKey = getRouteKey(step);
            const entry: ShabdaHistoryEntry = {
              __sf: 'route',
              key: stepKey,
              route: step,
            };
            window.history.pushState(entry, '', buildHashUrl(step));
          }
        }
      }

      routeRef.current = normalized;
      setTransitionMode(nextTransition);
      setRoute(normalized);

      if (!opts?.skipScroll && typeof window !== 'undefined') {
        if (nextTransition === 'exit-game') {
          restoreScrollForRoute(normalized);
        } else {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
      }
    },
    [clearExitConfirmation, restoreScrollForRoute],
  );

  const navigateBack = useCallback(() => {
    const parent = getParentRoute(routeRef.current);
    if (!parent) {
      return;
    }
    const nowMs = Date.now();
    if (nowMs < navLockUntilRef.current) {
      return;
    }
    navLockUntilRef.current = nowMs + NAV_DOUBLE_CLICK_GUARD_MS;
    clearExitConfirmation();
    if (typeof window !== 'undefined' && window.history && window.history.length > 1) {
      window.history.back();
      return;
    }
    navigateTo(parent, { replace: true });
  }, [clearExitConfirmation, navigateTo]);

  // Initialize browser history sentinel + popstate & mobile backbutton handlers
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (!historyInitializedRef.current) {
      historyInitializedRef.current = true;
      const existingState = window.history.state as ShabdaHistoryEntry | null;
      const initialRoute = normalizeRoute(routeRef.current);

      if (!existingState || existingState.__sf !== 'route') {
        // Place an exit-sentinel behind Home so 1st Back on Home never closes the app abruptly
        const sentinel: ShabdaHistoryEntry = { __sf: 'exit-sentinel' };
        window.history.replaceState(sentinel, '', '#/');

        const homeEntry: ShabdaHistoryEntry = {
          __sf: 'route',
          key: 'home',
          route: HOME_ROUTE,
        };
        window.history.pushState(homeEntry, '', '#/');

        if (getRouteKey(initialRoute) !== 'home') {
          const chain = buildIntermediateChain(HOME_ROUTE, initialRoute);
          for (const step of chain) {
            const stepEntry: ShabdaHistoryEntry = {
              __sf: 'route',
              key: getRouteKey(step),
              route: step,
            };
            window.history.pushState(stepEntry, '', buildHashUrl(step));
          }
        }
      }
    }

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as ShabdaHistoryEntry | null;

      if (state && state.__sf === 'route' && state.route) {
        clearExitConfirmation();
        const prevRoute = routeRef.current;
        const restored = normalizeRoute(state.route);
        const nextTransition = classifyNavigationTransition(prevRoute, restored);
        scrollPositionsRef.current.set(getRouteKey(prevRoute), window.scrollY);
        routeRef.current = restored;
        setTransitionMode(nextTransition);
        setRoute(restored);
        restoreScrollForRoute(restored);
        return;
      }

      // Reached the exit-sentinel (or untagged root entry) when pressing Back from Homepage
      if (routeRef.current.view === 'home') {
        const decision = evaluateHomepageBackPress(
          Date.now(),
          exitArmedUntilRef.current,
          EXIT_CONFIRM_WINDOW_MS,
        );

        if (decision.shouldAllowExit) {
          clearExitConfirmation();
          // Allow the browser or OS/PWA to perform normal exit on the 2nd Back press
          window.history.back();
          return;
        }

        // First Back press on Homepage: keep app open, re-push Home, show 2-second confirmation toast
        exitArmedUntilRef.current = decision.armedUntilMs;
        setShowExitPrompt(true);
        const homeEntry: ShabdaHistoryEntry = {
          __sf: 'route',
          key: 'home',
          route: HOME_ROUTE,
        };
        window.history.pushState(homeEntry, '', '#/');

        if (exitPromptTimerRef.current !== null) {
          window.clearTimeout(exitPromptTimerRef.current);
        }
        exitPromptTimerRef.current = window.setTimeout(() => {
          exitArmedUntilRef.current = null;
          setShowExitPrompt(false);
          exitPromptTimerRef.current = null;
        }, EXIT_CONFIRM_WINDOW_MS);
        return;
      }

      // Safety fallback: if an unexpected external state fires while on an internal view, navigate to parent
      const prevRoute = routeRef.current;
      const parent = getParentRoute(prevRoute) ?? HOME_ROUTE;
      const nextTransition = classifyNavigationTransition(prevRoute, parent);
      const parentEntry: ShabdaHistoryEntry = {
        __sf: 'route',
        key: getRouteKey(parent),
        route: parent,
      };
      window.history.pushState(parentEntry, '', buildHashUrl(parent));
      routeRef.current = parent;
      setTransitionMode(nextTransition);
      setRoute(parent);
      restoreScrollForRoute(parent);
    };

    // Hybrid mobile wrapper (Cordova / Capacitor / Android WebView) hardware Back support
    const handleHardwareBackButton = (event: Event) => {
      if (routeRef.current.view !== 'home') {
        event.preventDefault();
        navigateBack();
        return;
      }
      const decision = evaluateHomepageBackPress(
        Date.now(),
        exitArmedUntilRef.current,
        EXIT_CONFIRM_WINDOW_MS,
      );
      if (decision.shouldAllowExit) {
        clearExitConfirmation();
        const navWithApp = navigator as Navigator & { app?: { exitApp?: () => void } };
        if (typeof navWithApp.app?.exitApp === 'function') {
          navWithApp.app.exitApp();
        } else {
          window.history.back();
        }
        return;
      }
      event.preventDefault();
      exitArmedUntilRef.current = decision.armedUntilMs;
      setShowExitPrompt(true);
      if (exitPromptTimerRef.current !== null) {
        window.clearTimeout(exitPromptTimerRef.current);
      }
      exitPromptTimerRef.current = window.setTimeout(() => {
        exitArmedUntilRef.current = null;
        setShowExitPrompt(false);
        exitPromptTimerRef.current = null;
      }, EXIT_CONFIRM_WINDOW_MS);
    };

    window.addEventListener('popstate', handlePopState);
    document.addEventListener('backbutton', handleHardwareBackButton, false);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      document.removeEventListener('backbutton', handleHardwareBackButton, false);
      if (exitPromptTimerRef.current !== null) {
        window.clearTimeout(exitPromptTimerRef.current);
      }
    };
  }, [clearExitConfirmation, navigateBack, restoreScrollForRoute]);

  const handleFrontPageGoogleLogin = useCallback(async () => {
    if (homeGoogleBusy) return;
    playPop();
    setHomeGoogleError(null);
    setHomeGoogleBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setHomeGoogleError(formatFrontPageGoogleError(err));
    } finally {
      setHomeGoogleBusy(false);
    }
  }, [homeGoogleBusy, signInWithGoogle]);

  const handleUseAsGuest = useCallback(() => {
    playPop();
    setHomeGoogleError(null);
    setGuestSessionActive(true);
    try {
      window.sessionStorage.setItem(GUEST_SESSION_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
    navigateTo({ view: 'arcade', arcadeCategory: 'all' });
  }, [navigateTo]);

  useEffect(() => {
    void preloadCompanionVoices();
    const unsubNotice = subscribeStudioVoiceNotice((notice) => {
      setVoiceNotice(notice);
      if (voiceNoticeTimerRef.current !== null) {
        window.clearTimeout(voiceNoticeTimerRef.current);
      }
      voiceNoticeTimerRef.current = window.setTimeout(() => {
        setVoiceNotice(null);
      }, 7500);
    });
    return () => {
      unsubNotice();
      if (voiceNoticeTimerRef.current !== null) {
        window.clearTimeout(voiceNoticeTimerRef.current);
      }
    };
  }, []);

  const spotlightWords = useMemo(
    () =>
      SANSKRIT_WORDS.filter((w) =>
        [
          'gaja',
          'surya',
          'kamala',
          'mayura',
          'chandra',
          'manduka',
          'amra',
          'shashaka',
          'namaste',
          'dipa',
          'nadi',
          'hamsa',
        ].includes(w.id),
      ),
    [],
  );
  const currentSpotlight = spotlightWords[spotlightIndex % spotlightWords.length] ?? SANSKRIT_WORDS[0];

  // Hydrate UID-isolated arcade progress from Firestore (and safely migrate guest progress once)
  useEffect(() => {
    const authUid = firebaseUser?.uid ?? null;

    // Signed out: isolate immediately back to guest storage so signed-in data never leaks
    if (!authUid) {
      if (cloudPushTimerRef.current !== null) {
        window.clearTimeout(cloudPushTimerRef.current);
        cloudPushTimerRef.current = null;
      }
      if (hydratedUidRef.current !== null || previewUidRef.current !== null) {
        hydratedUidRef.current = null;
        previewUidRef.current = null;
        lastAppliedCloudVersionRef.current = -1;
        lastSyncedLevelRef.current = null;
        suppressCloudPushRef.current = true;
        setProgress(loadProgress(null));
      }
      return;
    }

    if (!profile || profile.uid !== authUid) {
      // Immediately clear previous user's view while new profile loads
      if (previewUidRef.current !== authUid) {
        previewUidRef.current = authUid;
        hydratedUidRef.current = null;
        lastAppliedCloudVersionRef.current = -1;
        lastSyncedLevelRef.current = null;
        suppressCloudPushRef.current = true;
        setProgress(loadProgress(authUid));
      }
      return;
    }

    // While waiting for Firestore initial snapshot (or if cloud arcade read failed),
    // keep the UID-scoped local cache intact and NEVER overwrite with empty DEFAULT_PROGRESS!
    if (!cloudArcadeLoaded || cloudArcadeLoadError) {
      if (previewUidRef.current !== profile.uid) {
        previewUidRef.current = profile.uid;
        const cached = loadProgress(profile.uid);
        suppressCloudPushRef.current = true;
        setProgress({ ...cached, studentName: profile.nickname });
      }
      return;
    }

    const isFirstHydrationForUid = hydratedUidRef.current !== profile.uid;

    if (cloudArcadeProgress) {
      if (!isFirstHydrationForUid && lastAppliedCloudVersionRef.current === cloudArcadeProgress.syncVersion) {
        return;
      }

      let effectiveCloud = cloudArcadeProgress;
      let needsConflictPush = false;

      if (isFirstHydrationForUid) {
        const localUidCache = loadProgress(profile.uid);
        if (hasSubstantiveProgress(localUidCache)) {
          const localPayload = playerProgressToCloudPayload(localUidCache);
          const merged = mergeCloudArcadeProgress(
            cloudArcadeProgress,
            {
              ...localPayload,
              uid: profile.uid,
            },
            undefined,
            { unionFavorites: true },
          );
          const addedData =
            merged.stars > cloudArcadeProgress.stars ||
            merged.gamesCompleted > cloudArcadeProgress.gamesCompleted ||
            merged.learnedWordIds.length > cloudArcadeProgress.learnedWordIds.length ||
            (merged.favoriteWordIds?.length ?? 0) > (cloudArcadeProgress.favoriteWordIds?.length ?? 0) ||
            merged.practicedPronunciationIds.length > cloudArcadeProgress.practicedPronunciationIds.length ||
            merged.completedDailyDates.length > cloudArcadeProgress.completedDailyDates.length ||
            merged.completedRealmIds.length > cloudArcadeProgress.completedRealmIds.length;
          if (addedData) {
            effectiveCloud = merged;
            needsConflictPush = true;
          }
        }

        // Safely union-merge any unclaimed guest favourite words into this signed-in account
        // without overwriting existing cloud progress or re-adding words removed later.
        const unmergedGuestFavs = getUnmergedGuestFavoriteIds(profile.uid);
        if (unmergedGuestFavs.length > 0) {
          const combinedFavs = Array.from(
            new Set([...(effectiveCloud.favoriteWordIds ?? []), ...unmergedGuestFavs]),
          ).slice(0, 900);
          markGuestFavoriteIdsMerged(profile.uid, unmergedGuestFavs);
          if (combinedFavs.length > (effectiveCloud.favoriteWordIds?.length ?? 0)) {
            effectiveCloud = {
              ...effectiveCloud,
              favoriteWordIds: combinedFavs,
            };
            needsConflictPush = true;
          }
        }
      }

      hydratedUidRef.current = profile.uid;
      previewUidRef.current = profile.uid;
      lastAppliedCloudVersionRef.current = cloudArcadeProgress.syncVersion;

      const hydrated = cloudProgressToPlayerProgress(effectiveCloud, profile.nickname);
      suppressCloudPushRef.current = true;
      saveProgress(hydrated, profile.uid);
      setProgress(hydrated);

      if (needsConflictPush) {
        void syncArcadeProgressToCloud(playerProgressToCloudPayload(hydrated)).then((saved) => {
          if (saved) {
            lastAppliedCloudVersionRef.current = saved.syncVersion;
          }
        });
      }
      return;
    }

    // Cloud doc confirmed missing for this UID (cloudArcadeLoaded === true && !cloudArcadeLoadError): initialize safely on first hydration
    if (isFirstHydrationForUid) {
      hydratedUidRef.current = profile.uid;
      previewUidRef.current = profile.uid;
      lastAppliedCloudVersionRef.current = 0;

      const localUidCache = loadProgress(profile.uid);
      let initialProgress: PlayerProgress;
      if (hasSubstantiveProgress(localUidCache)) {
        initialProgress = { ...localUidCache, studentName: profile.nickname };
      } else {
        const migratableGuest = getMigratableGuestProgress(profile.uid);
        if (migratableGuest) {
          markGuestProgressMigrated(profile.uid);
          if (migratableGuest.favoriteWordIds.length > 0) {
            markGuestFavoriteIdsMerged(profile.uid, migratableGuest.favoriteWordIds);
          }
          initialProgress = { ...migratableGuest, studentName: profile.nickname };
        } else {
          const unmergedGuestFavs = getUnmergedGuestFavoriteIds(profile.uid);
          if (unmergedGuestFavs.length > 0) {
            markGuestFavoriteIdsMerged(profile.uid, unmergedGuestFavs);
          }
          initialProgress = {
            ...DEFAULT_PROGRESS,
            favoriteWordIds: unmergedGuestFavs,
            studentName: profile.nickname,
          };
        }
      }

      suppressCloudPushRef.current = true;
      saveProgress(initialProgress, profile.uid);
      setProgress(initialProgress);
      void syncArcadeProgressToCloud(playerProgressToCloudPayload(initialProgress)).then((saved) => {
        if (saved) {
          lastAppliedCloudVersionRef.current = saved.syncVersion;
        }
      });
    }
  }, [firebaseUser?.uid, profile, cloudArcadeLoaded, cloudArcadeLoadError, cloudArcadeProgress, syncArcadeProgressToCloud]);

  // One-time import of existing learner earned stars into the authoritative cloud star ledger
  useEffect(() => {
    const authUid = firebaseUser?.uid ?? null;
    if (!authUid || !cloudArcadeLoaded || !starWalletLoaded || !starWallet) return;

    const existingEarnedStars = Math.max(
      progress.stars,
      cloudArcadeProgress?.stars ?? 0,
      profile?.totalStars ?? 0,
    );
    if (
      existingEarnedStars > 0 &&
      (!starWallet.legacyMigrated ||
        (!cloudWalletAuthoritative && starWallet.balance < existingEarnedStars && starWallet.lifetimeSpent === 0))
    ) {
      void syncLegacyStarsOnce(existingEarnedStars);
    }
  }, [
    firebaseUser?.uid,
    cloudArcadeLoaded,
    starWalletLoaded,
    cloudWalletAuthoritative,
    starWallet,
    progress.stars,
    cloudArcadeProgress?.stars,
    profile?.totalStars,
    syncLegacyStarsOnce,
  ]);

  // Keep visible spendable star count mirrored to the Firestore-backed star wallet when signed in.
  // CRITICAL SAFETY GUARD: Never allow an un-reconciled ephemeral server restart (balance: 0) or
  // an in-flight earn request to decrease learner stars; only lower stars on an authoritative clue spend!
  useEffect(() => {
    const authUid = firebaseUser?.uid ?? null;
    if (!authUid || !starWalletLoaded || !starWallet) {
      if (!authUid) {
        lastMirroredWalletRef.current = null;
      }
      return;
    }

    const prevMirrored = lastMirroredWalletRef.current;
    const isSameWalletState =
      prevMirrored &&
      prevMirrored.uid === authUid &&
      prevMirrored.balance === starWallet.balance &&
      prevMirrored.lifetimeSpent === starWallet.lifetimeSpent;
    if (isSameWalletState) return;

    const spentIncreased =
      prevMirrored !== null &&
      prevMirrored.uid === authUid &&
      starWallet.lifetimeSpent > prevMirrored.lifetimeSpent;

    lastMirroredWalletRef.current = {
      uid: authUid,
      balance: starWallet.balance,
      lifetimeSpent: starWallet.lifetimeSpent,
    };

    setProgress((prev) => {
      if (prev.stars === starWallet.balance) return prev;
      const wouldDecreaseStars = starWallet.balance < prev.stars;
      if (wouldDecreaseStars && !(cloudWalletAuthoritative && (spentIncreased || starWallet.lifetimeSpent > 0))) {
        return prev;
      }
      suppressCloudPushRef.current = true;
      const updated: PlayerProgress = { ...prev, stars: starWallet.balance };
      saveProgress(updated, authUid);
      return updated;
    });
  }, [
    firebaseUser?.uid,
    starWalletLoaded,
    cloudWalletAuthoritative,
    starWallet?.balance,
    starWallet?.lifetimeSpent,
  ]);

  // Persist local cache under UID (or guest) and schedule durable cloud sync that is NEVER cancelled by profile snapshots
  useEffect(() => {
    const authUid = firebaseUser?.uid ?? null;
    if (!authUid) {
      if (suppressCloudPushRef.current) {
        suppressCloudPushRef.current = false;
        return;
      }
      saveProgress(progress, null);
      return;
    }

    // Always persist UID-scoped local backup once preview/hydration has initialized for this UID
    if (previewUidRef.current === authUid || hydratedUidRef.current === authUid) {
      saveProgress(progress, authUid);
    }

    if (suppressCloudPushRef.current) {
      suppressCloudPushRef.current = false;
      return;
    }

    if (!profile || hydratedUidRef.current !== profile.uid) {
      return;
    }

    pendingCloudFlushRef.current = true;
    if (cloudPushTimerRef.current !== null) {
      window.clearTimeout(cloudPushTimerRef.current);
    }
    cloudPushTimerRef.current = window.setTimeout(() => {
      cloudPushTimerRef.current = null;
      pendingCloudFlushRef.current = false;
      void syncArcadeProgressToCloud(playerProgressToCloudPayload(latestProgressRef.current)).then((saved) => {
        if (saved) {
          lastAppliedCloudVersionRef.current = saved.syncVersion;
        }
      });
    }, 250);
  }, [progress, firebaseUser?.uid, profile?.uid, syncArcadeProgressToCloud]);

  // Flush any pending arcade cloud write immediately when tab hides, closes, or navigates away
  useEffect(() => {
    const flushPendingNow = () => {
      if (!pendingCloudFlushRef.current) return;
      if (cloudPushTimerRef.current !== null) {
        window.clearTimeout(cloudPushTimerRef.current);
        cloudPushTimerRef.current = null;
      }
      pendingCloudFlushRef.current = false;
      void syncArcadeProgressToCloud(playerProgressToCloudPayload(latestProgressRef.current)).then((saved) => {
        if (saved) {
          lastAppliedCloudVersionRef.current = saved.syncVersion;
        }
      });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingNow();
      }
    };

    window.addEventListener('pagehide', flushPendingNow);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushPendingNow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [syncArcadeProgressToCloud]);

  const launchGame = useCallback(
    (
      id: GameId,
      opts?: {
        chitraInitialMode?: ChitraMatchMode;
        realmId?: string | null;
        returnToView?: ActiveView;
        replace?: boolean;
      },
    ) => {
      playPop();
      navigateTo(
        {
          view: 'game',
          gameId: id,
          chitraMode: id === 'chitra-match' ? (opts?.chitraInitialMode ?? 'picture-match') : undefined,
          realmId: opts?.realmId ?? null,
          arcadeCategory: routeRef.current.arcadeCategory ?? 'all',
          returnToView: opts?.returnToView ?? (opts?.realmId ? 'map' : 'arcade'),
        },
        { replace: opts?.replace },
      );
    },
    [navigateTo],
  );

  const handleEnterRealm = useCallback(
    (realm: AdventureRealm) => {
      playPop();
      if (realm.target.type === 'game') {
        launchGame(realm.target.gameId, {
          chitraInitialMode: realm.target.chitraMode,
          realmId: realm.id,
          returnToView: 'map',
        });
      } else if (realm.target.type === 'speak') {
        navigateTo({ view: 'speak', speakWordId: null, returnToView: 'map' });
      } else {
        navigateTo({ view: 'wordbook', wordCategory: null });
      }
    },
    [launchGame, navigateTo],
  );

  const handleUnlockRealmWithCoins = useCallback((realm: AdventureRealm) => {
    setProgress((prev) => {
      if (prev.unlockedRealmIds.includes(realm.id) || prev.coins < realm.unlockCoinsCost) {
        return prev;
      }
      playVictory();
      return {
        ...prev,
        coins: prev.coins - realm.unlockCoinsCost,
        unlockedRealmIds: [...prev.unlockedRealmIds, realm.id],
        activityHistory: appendActivity(prev.activityHistory, {
          title: `Unlocked ${realm.title} (${realm.sanskritName})`,
          kind: 'realm',
          starsEarned: 0,
          coinsEarned: 0,
        }),
      };
    });
  }, []);

  const handleGameComplete = useCallback(
    (gameId: GameId, score: number, starsEarned: number) => {
      const gameMeta = GAME_CATALOG.find((g) => g.id === gameId);
      const coinsEarned = starsEarned * 20 + Math.round(score / 40);

      setCelebration({
        id: Date.now(),
        starsEarned,
        title: gameMeta?.title ?? 'Game Complete',
        subtitle: `Score: ${score} · +${coinsEarned} Coins`,
      });

      setProgress((prev) => {
        const prevBest = prev.bestScores[gameId] ?? 0;
        const prevBestStars = prev.bestStars?.[gameId] ?? 0;
        const playedIds = prev.gamesPlayedIds.includes(gameId)
          ? prev.gamesPlayedIds
          : [...prev.gamesPlayedIds, gameId];

        let realmBonusCoins = 0;
        let nextCompletedRealms = prev.completedRealmIds;
        if (activeRealmId && !prev.completedRealmIds.includes(activeRealmId)) {
          const realm = ADVENTURE_REALMS.find((r) => r.id === activeRealmId);
          if (realm) {
            realmBonusCoins = realm.rewardCoins;
            nextCompletedRealms = [...prev.completedRealmIds, activeRealmId];
          }
        }

        const totalCoinsEarned = coinsEarned + realmBonusCoins;
        const nextStars = prev.stars + starsEarned;
        const nextGamesCompleted = prev.gamesCompleted + 1;

        const nextState: PlayerProgress = {
          ...prev,
          stars: nextStars,
          coins: prev.coins + totalCoinsEarned,
          gamesCompleted: nextGamesCompleted,
          bestScores: {
            ...prev.bestScores,
            [gameId]: Math.max(prevBest, score),
          },
          bestStars: {
            ...prev.bestStars,
            [gameId]: Math.max(prevBestStars, starsEarned),
          },
          gamesPlayedIds: playedIds,
          completedRealmIds: nextCompletedRealms,
          activityHistory: appendActivity(prev.activityHistory, {
            title: gameMeta?.title ?? 'Sanskrit Game',
            kind: 'game',
            score,
            starsEarned,
            coinsEarned: totalCoinsEarned,
          }),
        };
        nextState.xp = computePlayerXp(nextState);
        return nextState;
      });

      if (firebaseUser?.uid && starsEarned > 0) {
        void recordEarnedStars({
          activity: gameId,
          stars: starsEarned,
          reason: `Completed ${gameMeta?.title ?? gameId} (Score ${score})`,
          eventId: `game:${gameId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
        });
      }
    },
    [activeRealmId, firebaseUser?.uid, recordEarnedStars],
  );

  const handleToggleLearned = useCallback(
    (wordId: string) => {
      const wasAlreadyLearned = learnedWordIdsRef.current.includes(wordId);
      setProgress((prev) => {
        const exists = prev.learnedWordIds.includes(wordId);
        const nextLearned = exists
          ? prev.learnedWordIds.filter((id) => id !== wordId)
          : [...prev.learnedWordIds, wordId];
        const nextState: PlayerProgress = {
          ...prev,
          learnedWordIds: nextLearned,
          stars: exists ? prev.stars : prev.stars + 1,
          coins: exists ? prev.coins : prev.coins + 10,
        };
        nextState.xp = computePlayerXp(nextState);
        return nextState;
      });
      if (!wasAlreadyLearned && firebaseUser?.uid) {
        const word = SANSKRIT_WORDS.find((w) => w.id === wordId);
        void recordEarnedStars({
          activity: 'wordbook',
          stars: 1,
          reason: word
            ? `Learned word ${word.devanagari} (${word.english})`
            : `Learned vocabulary word ${wordId}`,
          eventId: `wordbook:${wordId}`,
        });
      }
    },
    [firebaseUser?.uid, recordEarnedStars],
  );

  const handleToggleFavorite = useCallback((wordId: string) => {
    if (!wordId) return;
    setProgress((prev) => {
      const current = Array.isArray(prev.favoriteWordIds) ? prev.favoriteWordIds : [];
      const exists = current.includes(wordId);
      const nextFavorites = exists
        ? current.filter((id) => id !== wordId)
        : [...current, wordId].slice(0, 900);
      return {
        ...prev,
        favoriteWordIds: nextFavorites,
      };
    });
  }, []);

  const handlePronunciationAttempt = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      pronunciationAttempts: prev.pronunciationAttempts + 1,
    }));
  }, []);

  const handlePronunciationSuccess = useCallback(
    (word: SanskritWord, score: number, isFirstTime: boolean) => {
      const starsEarned = isFirstTime ? 1 : 0;
      const coinsEarned = isFirstTime ? 25 : 10;

      if (isFirstTime) {
        setCelebration({
          id: Date.now(),
          starsEarned: 1,
          title: `Spoke ${word.devanagari} Clearly!`,
          subtitle: `${score}% Pronunciation · +${coinsEarned} Coins`,
        });
      }

      setProgress((prev) => {
        const practicedIds = prev.practicedPronunciationIds.includes(word.id)
          ? prev.practicedPronunciationIds
          : [...prev.practicedPronunciationIds, word.id];
        const nextCompletedRealms =
          practicedIds.length >= 3 && !prev.completedRealmIds.includes('voice-grove')
            ? [...prev.completedRealmIds, 'voice-grove']
            : prev.completedRealmIds;

        const nextState: PlayerProgress = {
          ...prev,
          stars: prev.stars + starsEarned,
          coins: prev.coins + coinsEarned,
          practicedPronunciationIds: practicedIds,
          completedRealmIds: nextCompletedRealms,
          activityHistory: appendActivity(prev.activityHistory, {
            title: `Pronounced ${word.devanagari} (${word.english})`,
            kind: 'pronunciation',
            score,
            starsEarned,
            coinsEarned,
          }),
        };
        nextState.xp = computePlayerXp(nextState);
        return nextState;
      });

      if (firebaseUser?.uid && starsEarned > 0) {
        void recordEarnedStars({
          activity: 'pronunciation-studio',
          stars: starsEarned,
          reason: `Mastered pronunciation of ${word.devanagari} (${word.english})`,
          eventId: `pronunciation:${word.id}`,
        });
      }
    },
    [firebaseUser?.uid, recordEarnedStars],
  );

  const handlePronunciationResult = useCallback(
    (word: SanskritWord, result: PronunciationAssessmentResult) => {
      if (!profile) return;
      const mappedAudioQuality =
        result.audioQuality === 'clear'
          ? 'good'
          : result.audioQuality === 'noisy' || result.audioQuality === 'clipped'
            ? 'fair'
            : result.audioQuality === 'silence'
              ? 'no_speech'
              : result.audioQuality === 'too_quiet'
                ? 'too_quiet'
                : 'unclear';
      void recordPronunciationAttempt({
        wordId: word.id,
        devanagari: word.devanagari,
        iast: word.iast,
        english: word.english,
        score: result.score,
        transcriptionConfidence: result.transcriptionConfidence,
        passed: result.passed,
        mastered: result.mastered,
        audioQuality: mappedAudioQuality,
        heardText: result.heardText,
        issues: result.issues,
        feedback: result.feedback,
      });
    },
    [profile, recordPronunciationAttempt],
  );

  const handleUpdateStudentName = useCallback((studentName: string) => {
    setProgress((prev) => ({ ...prev, studentName }));
  }, []);

  const todayDateKey = useMemo(() => getLocalDateKey(), []);
  const todayDisplayDate = useMemo(() => getDisplayDate(), []);
  const isDailyDoneToday = progress.completedDailyDates.includes(todayDateKey);
  const dailyStreak = useMemo(
    () => computeDailyStreak(progress.completedDailyDates),
    [progress.completedDailyDates],
  );
  const levelInfo = useMemo(() => getCurrentLearningLevelInfo(progress), [progress]);

  // Keep learner profile learningLevel synced to cloud when learner levels up
  useEffect(() => {
    if (!profile || hydratedUidRef.current !== profile.uid) return;
    const currentLevel = levelInfo.current.level;
    if (
      currentLevel > (profile.learningLevel ?? 0) &&
      lastSyncedLevelRef.current !== currentLevel
    ) {
      lastSyncedLevelRef.current = currentLevel;
      void saveResumeCheckpoint({ learningLevel: currentLevel });
    }
  }, [levelInfo.current.level, profile, saveResumeCheckpoint]);

  const realmsCompletedCount = useMemo(
    () => ADVENTURE_REALMS.filter((r) => r.isCompleted(progress)).length,
    [progress],
  );

  const handleCompleteDaily = useCallback(
    (dateKey: string, score: number, total: number, bonusStarsEarned: number) => {
      const alreadyDone = completedDailyDatesRef.current.includes(dateKey);
      const coinsEarned = bonusStarsEarned * 15 + score * 10;
      setCelebration({
        id: Date.now(),
        starsEarned: bonusStarsEarned,
        title: 'Daily Sanskrit Challenge',
        subtitle: `${score}/${total} Correct · +${coinsEarned} Coins`,
      });

      setProgress((prev) => {
        if (prev.completedDailyDates.includes(dateKey)) {
          return prev;
        }
        const nextState: PlayerProgress = {
          ...prev,
          stars: prev.stars + bonusStarsEarned,
          coins: prev.coins + coinsEarned,
          completedDailyDates: [...prev.completedDailyDates, dateKey],
          dailyResults: {
            ...prev.dailyResults,
            [dateKey]: { score, total, bonusStarsEarned },
          },
          activityHistory: appendActivity(prev.activityHistory, {
            title: `Daily Sanskrit Quiz (${score}/${total})`,
            kind: 'daily',
            score,
            starsEarned: bonusStarsEarned,
            coinsEarned,
          }),
        };
        nextState.xp = computePlayerXp(nextState);
        return nextState;
      });

      if (!alreadyDone && firebaseUser?.uid && bonusStarsEarned > 0) {
        void recordEarnedStars({
          activity: 'daily-challenge',
          stars: bonusStarsEarned,
          reason: `Daily Sanskrit Challenge ${dateKey} (${score}/${total})`,
          eventId: `daily:${dateKey}`,
        });
      }
    },
    [firebaseUser?.uid, recordEarnedStars],
  );

  const handleResetProgress = useCallback(() => {
    // Never wipe permanently persisted cloud account progress from a single button tap
    if (firebaseUser) return;
    setProgress(DEFAULT_PROGRESS);
  }, [firebaseUser]);

  const handleAbhyasaReward = useCallback(
    (exercise: AbhyasaExercise, score: number, total: number) => {
      const pct = total > 0 ? Math.round((score / total) * 100) : 0;
      const starsEarned = pct >= 85 ? 3 : pct >= 60 ? 2 : 1;
      const coinsEarned = starsEarned * 25 + score * 4;

      setCelebration({
        id: Date.now(),
        starsEarned,
        title: `अभ्यासः ${exercise.number}: ${exercise.titleDevanagari}`,
        subtitle: `${score}/${total} Correct · +${coinsEarned} Coins`,
      });

      setProgress((prev) => {
        const nextState: PlayerProgress = {
          ...prev,
          stars: prev.stars + starsEarned,
          coins: prev.coins + coinsEarned,
          gamesCompleted: prev.gamesCompleted + 1,
          activityHistory: appendActivity(prev.activityHistory, {
            title: `अभ्यासः ${exercise.number}: ${exercise.titleDevanagari} (${score}/${total})`,
            kind: 'game',
            score,
            starsEarned,
            coinsEarned,
          }),
        };
        nextState.xp = computePlayerXp(nextState);
        return nextState;
      });

      if (firebaseUser?.uid && starsEarned > 0) {
        void recordEarnedStars({
          activity: 'abhyasa',
          stars: starsEarned,
          reason: `Completed अभ्यासः ${exercise.number}: ${exercise.titleDevanagari} (${score}/${total})`,
          eventId: `abhyasa:${exercise.id}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
        });
      }
    },
    [firebaseUser?.uid, recordEarnedStars],
  );

  const currentQuestGameId = useMemo<GameId | null>(() => {
    const nextUnplayed = GAME_CATALOG.find((g) => !progress.gamesPlayedIds.includes(g.id));
    return nextUnplayed?.id ?? null;
  }, [progress.gamesPlayedIds]);

  const activeGameMeta = useMemo(
    () => GAME_CATALOG.find((g) => g.id === activeGameId) ?? null,
    [activeGameId],
  );

  const publishedTopicsCount = useMemo(
    () => SEED_EXERCISES.filter((e) => e.status === 'published').length,
    [],
  );

  const completedAbhyasaCount = useMemo(() => {
    if (!profile?.exerciseSummaries) return 0;
    return Object.values(profile.exerciseSummaries).filter((s) => s?.status === 'completed').length;
  }, [profile?.exerciseSummaries]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col shabdafun-canvas text-slate-900 dark:text-[#F8FAFC] mb-tabbar-safe transition-colors">
        <LearnerAuthModal />
        <ContextualMediaSheet />
        <RecycleBinModal />
        <StarConfettiOverlay event={celebration} onDone={() => setCelebration(null)} />
        <AnimatePresence>
          {voiceNotice && activeView !== 'admin-audio' && (
            <motion.div
              key="voice-notice-toast"
              role="status"
              aria-live="polite"
              variants={FLOATING_PANEL_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="fixed bottom-[74px] left-4 z-40 max-w-sm glass-hud rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-left"
            >
              <VolumeX className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300 flex-1 leading-snug">
                {voiceNotice.code === 'AUDIO_PENDING'
                  ? 'Audio for this word is being prepared — keep playing!'
                  : 'Audio is resting right now — you can keep playing!'}
              </p>
              <button
                type="button"
                onClick={() => setVoiceNotice(null)}
                aria-label="Dismiss audio notice"
                className="text-xs font-bold text-slate-400 hover:text-slate-700 dark:hover:text-white px-1 py-0.5 transition-colors duration-200 cursor-pointer"
              >
                ✕
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Two-Press Homepage Exit Confirmation Toast */}
        <AnimatePresence>
          {showExitPrompt && (
            <motion.div
              key="exit-prompt-toast"
              role="status"
              aria-live="polite"
              variants={FLOATING_PANEL_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="fixed bottom-[76px] left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-slate-900/75 dark:bg-slate-100/85 backdrop-blur-md border border-white/15 dark:border-slate-900/10 text-white dark:text-slate-900 text-xs sm:text-sm font-bold shadow-lg whitespace-nowrap pointer-events-none"
            >
              Press Back again to exit ShabdaFun.
            </motion.div>
          )}
        </AnimatePresence>

        <Header
          activeView={activeView}
          navLabels={siteConfig?.settings.navLabels}
          onNavigate={(view) => {
            playPop();
            if (view === 'home') {
              navigateTo(HOME_ROUTE);
            } else if (view === 'arcade') {
              navigateTo({ view: 'arcade', arcadeCategory: 'all' });
            } else if (view === 'abhyasa') {
              navigateTo({ view: 'abhyasa', abhyasaSection: null, abhyasaExerciseId: null });
            } else if (view === 'wordbook') {
              navigateTo({ view: 'wordbook', wordCategory: null });
            } else if (view === 'stars') {
              navigateTo({ view: 'stars', dashboardSubTab: 'study' });
            } else if (view === 'daily') {
              navigateTo({ view: 'daily', returnToView: activeView === 'arcade' ? 'arcade' : 'home' });
            } else {
              navigateTo({ view });
            }
          }}
        />

        <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-5 lg:px-6 py-3 sm:py-5">
          {firebaseUser &&
            (syncStatus === 'error' ||
              Boolean(profileLoadError) ||
              Boolean(cloudArcadeLoadError) ||
              ((pendingArcadeSync || pendingSyncCount > 0) && syncStatus === 'offline')) && (
              <div
                role="alert"
                className={`mb-4 rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm font-bold ${
                  syncStatus === 'offline'
                    ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35 text-amber-950 dark:text-amber-200'
                    : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-950 dark:text-rose-200'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0 leading-snug">
                    <div>
                      {profileLoadError ||
                        cloudArcadeLoadError ||
                        syncError ||
                        'Some progress has not been saved to the cloud yet.'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshLearnerData()}
                  className={`arcade-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white text-xs font-extrabold cursor-pointer shrink-0 ${
                    syncStatus === 'offline'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Retry Cloud Sync
                </button>
              </div>
            )}
          <div
            className="relative min-h-[60vh] overflow-x-clip"
            data-transition-mode={transitionMode}
          >
            <AnimatePresence
              mode="popLayout"
              initial={false}
              custom={{ mode: transitionMode, reduced: Boolean(prefersReducedMotion) }}
            >
              <motion.div
                key={getTransitionStageKey(route)}
                custom={{ mode: transitionMode, reduced: Boolean(prefersReducedMotion) }}
                variants={STAGE_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full origin-[50%_26vh] will-change-transform"
              >
          {activeView === 'home' && (() => {
            const siteSettings = siteConfig?.settings;
            const tileMap = new Map(
              (siteSettings?.categoryTiles ?? []).map((t) => [t.id, t]),
            );
            const isTileVisible = (id: 'abhyasa' | 'arcade' | 'wordbook' | 'map' | 'leaderboard') =>
              tileMap.get(id)?.visible ?? true;
            const visibleTileCount = (
              ['arcade', 'abhyasa', 'wordbook', 'map', 'leaderboard'] as const
            ).filter(isTileVisible).length;
            const announcement = siteSettings?.announcement;
            const announcementKey = announcement
              ? `${announcement.title}:${announcement.message}:${announcement.tone}`
              : '';
            const showAnnouncement = Boolean(
              announcement?.enabled &&
                (announcement.title.trim() || announcement.message.trim()) &&
                dismissedAnnouncementKey !== announcementKey,
            );

            return (
            <div className="space-y-4 sm:space-y-6">
              {showAnnouncement && announcement && (
                <div
                  role="status"
                  className={`rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm ${
                    announcement.tone === 'celebration'
                      ? 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-200 dark:border-amber-700/60 text-amber-950 dark:text-amber-100'
                      : announcement.tone === 'update'
                        ? 'bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-700/60 text-emerald-950 dark:text-emerald-100'
                        : 'bg-sky-50/90 dark:bg-sky-950/30 border-sky-200 dark:border-sky-700/60 text-sky-950 dark:text-sky-100'
                  }`}
                >
                  <div className="min-w-0">
                    {announcement.title && (
                      <span className="font-extrabold mr-1.5">{announcement.title}</span>
                    )}
                    <span className="font-medium opacity-90">{announcement.message}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDismissedAnnouncementKey(announcementKey)}
                    aria-label="Dismiss announcement"
                    className="shrink-0 px-1.5 py-0.5 text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Compact Welcome Hero + Word of the Moment */}
              <section className="grid grid-cols-1 md:grid-cols-12 gap-3.5 sm:gap-4 items-stretch">
                <div className="glass-panel md:col-span-7 flex flex-col justify-between rounded-[22px] sm:rounded-3xl p-4 sm:p-5 lg:p-6">
                  <div className="space-y-1.5">
                    <p className="text-[11px] sm:text-xs font-bold text-[#1D4ED8] dark:text-[#60A5FA] leading-snug">
                      {siteSettings?.homepageKicker || (
                        <>
                          Sanskrit Learning Arcade <span aria-hidden="true">·</span> Ages 5–14{' '}
                          <span aria-hidden="true">·</span>{' '}
                          <span className="font-devanagari">एकवचनम् &amp; बहुवचनम्</span>
                        </>
                      )}
                    </p>
                    <h1 className="font-display text-[1.3rem] sm:text-[1.6rem] lg:text-[1.9rem] font-extrabold text-slate-900 dark:text-white leading-[1.16] tracking-tight text-balance">
                      {siteSettings?.homepageHeadline || 'Play, speak, and practise Sanskrit with Manduka.'}
                    </h1>
                  </div>

                  <div className="pt-3.5 space-y-2.5">
                    {profile && continueTarget ? (
                      <button
                        type="button"
                        onClick={() => {
                          playPop();
                          const targetSection =
                            findExerciseSection(continueTarget.topicId) ??
                            (continueTarget.section as 1 | 2 | 3 | 4);
                          navigateTo({
                            view: 'abhyasa',
                            abhyasaSection: targetSection,
                            abhyasaExerciseId: continueTarget.topicId,
                          });
                        }}
                        className="arcade-press w-full inline-flex items-center justify-between gap-2 min-h-[50px] px-4 py-2.5 bg-[#1D4ED8] hover:bg-[#1E40AF] text-white rounded-xl sm:rounded-2xl transition-all cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_4px_0_#1E3A8A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] text-left"
                      >
                        <span className="min-w-0 flex items-center gap-2.5">
                          <BookOpenCheck className="w-4 h-4 shrink-0" />
                          <span className="min-w-0 flex flex-col">
                            <span className="text-[13px] sm:text-sm font-extrabold leading-tight truncate">
                              Continue Learning · Sec {continueTarget.section} ({continueTarget.topicCode})
                            </span>
                            <span className="text-[11px] font-medium text-blue-100 leading-tight truncate">
                              <span className="font-devanagari">{continueTarget.titleDevanagari}</span>
                              {continueTarget.kind === 'resume_attempt' && continueTarget.nextQuestionNumber
                                ? ` · Resume at Q${continueTarget.nextQuestionNumber}/${continueTarget.totalQuestions ?? 25}`
                                : continueTarget.kind === 'review_topic'
                                  ? ' · Review mastered topic'
                                  : ' · Up next'}
                            </span>
                          </span>
                        </span>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </button>
                    ) : !firebaseUser ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                          <motion.button
                            type="button"
                            disabled={homeGoogleBusy}
                            onClick={() => void handleFrontPageGoogleLogin()}
                            whileHover={homeGoogleBusy ? undefined : { y: -2, scale: 1.01 }}
                            whileTap={homeGoogleBusy ? undefined : { y: 2, scale: 0.98 }}
                            transition={MINI_TILE_SPRING}
                            aria-label="Login with Google to save progress across devices"
                            className="w-full min-h-[60px] px-3.5 py-2.5 rounded-2xl bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] hover:from-[#1D4ED8] hover:to-[#1E40AF] disabled:opacity-65 text-white border border-blue-400/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_4px_0_#1E3A8A,0_10px_20px_-10px_rgba(29,78,216,0.45)] active:shadow-[0_2px_0_#1E3A8A] flex items-center gap-3 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                          >
                            <span
                              className="w-9 h-9 rounded-xl bg-white shadow-xs flex items-center justify-center shrink-0"
                              aria-hidden="true"
                            >
                              <svg className="w-4.5 h-4.5" viewBox="0 0 24 24">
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
                            <span className="min-w-0 flex-1 flex flex-col">
                              <span className="font-display text-sm sm:text-[15px] font-extrabold leading-tight whitespace-nowrap truncate">
                                {homeGoogleBusy ? 'Connecting…' : 'Login with Google'}
                              </span>
                              <span className="text-[11px] font-semibold text-blue-100 leading-tight truncate mt-0.5">
                                Save progress across devices
                              </span>
                            </span>
                          </motion.button>

                          <motion.button
                            type="button"
                            onClick={handleUseAsGuest}
                            whileHover={{ y: -2, scale: 1.01 }}
                            whileTap={{ y: 2, scale: 0.98 }}
                            transition={MINI_TILE_SPRING}
                            aria-label="Use as Guest to start playing immediately without signing in"
                            className="w-full min-h-[60px] px-3.5 py-2.5 rounded-2xl bg-gradient-to-b from-[#F97316] to-[#EA580C] hover:from-[#EA580C] hover:to-[#C2410C] text-white border border-orange-300/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_4px_0_#9A3412,0_10px_20px_-10px_rgba(234,88,12,0.42)] active:shadow-[0_2px_0_#9A3412] flex items-center gap-3 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C]"
                          >
                            <span
                              className="w-9 h-9 rounded-xl bg-white/20 border border-white/25 flex items-center justify-center shrink-0"
                              aria-hidden="true"
                            >
                              <Gamepad2 className="w-5 h-5 text-white" />
                            </span>
                            <span className="min-w-0 flex-1 flex flex-col">
                              <span className="font-display text-sm sm:text-[15px] font-extrabold leading-tight whitespace-nowrap truncate">
                                Use as Guest
                              </span>
                              <span className="text-[11px] font-semibold text-orange-100 leading-tight truncate mt-0.5">
                                Start playing right away
                              </span>
                            </span>
                          </motion.button>
                        </div>

                        {homeGoogleError && (
                          <div
                            role="alert"
                            className="rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-rose-800 dark:text-rose-200"
                          >
                            <span>{homeGoogleError}</span>
                            <button
                              type="button"
                              onClick={() => openAuthModal('login')}
                              className="font-extrabold underline whitespace-nowrap cursor-pointer"
                            >
                              More sign-in options
                            </button>
                          </div>
                        )}

                        {guestSessionActive && !homeGoogleError && (
                          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            Playing in Guest mode · Login with Google anytime to save your progress across devices.
                          </p>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          playPop();
                          navigateTo({ view: 'arcade', arcadeCategory: 'all' });
                        }}
                        className="arcade-press w-full inline-flex items-center justify-between gap-2 min-h-[50px] px-4 py-2.5 bg-gradient-to-b from-[#F97316] to-[#EA580C] hover:from-[#EA580C] hover:to-[#C2410C] text-white rounded-xl sm:rounded-2xl transition-all cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_4px_0_#9A3412] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] text-left"
                      >
                        <span className="min-w-0 flex items-center gap-2.5">
                          <Gamepad2 className="w-4 h-4 shrink-0" />
                          <span className="min-w-0 flex flex-col">
                            <span className="text-[13px] sm:text-sm font-extrabold leading-tight truncate">
                              Play Sanskrit Arcade Games
                            </span>
                            <span className="text-[11px] font-medium text-orange-100 leading-tight truncate">
                              {GAME_CATALOG.length} interactive games · Progress synced to your account
                            </span>
                          </span>
                        </span>
                        <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                      </button>
                    )}

                    {/* Compact Clickable Progress Summary Row */}
                    <div
                      aria-label="Learner progress summary"
                      className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-200/60 dark:border-white/10 tabular-nums"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          playPop();
                          navigateTo({ view: 'stars', dashboardSubTab: 'study' });
                        }}
                        className="arcade-press min-w-0 min-h-[42px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#EFF6FF]/55 dark:bg-[#1E3A8A]/35 backdrop-blur-sm border border-[#BFDBFE]/80 dark:border-[#3B82F6]/30 text-left hover:bg-[#EFF6FF]/80 dark:hover:bg-[#1E3A8A]/50 hover:border-[#60A5FA] cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA] shrink-0" />
                        <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                          Lvl {levelInfo.current.level}{' '}
                          <span className="font-devanagari text-[#1D4ED8] dark:text-[#60A5FA]">
                            {levelInfo.current.sanskritTitle}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playPop();
                          navigateTo({ view: 'stars', dashboardSubTab: 'passport' });
                        }}
                        className="arcade-press min-w-0 min-h-[42px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50/55 dark:bg-amber-950/38 backdrop-blur-sm border border-amber-200/80 dark:border-amber-500/30 text-left hover:bg-amber-50/80 dark:hover:bg-amber-950/55 hover:border-amber-400 cursor-pointer"
                      >
                        <Star className="w-3.5 h-3.5 text-[#D97706] fill-amber-400 shrink-0" />
                        <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                          {progress.stars} Stars
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          playPop();
                          navigateTo({ view: 'map' });
                        }}
                        className="arcade-press min-w-0 min-h-[42px] flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-orange-50/55 dark:bg-orange-950/38 backdrop-blur-sm border border-orange-200/80 dark:border-orange-500/30 text-left hover:bg-orange-50/80 dark:hover:bg-orange-950/55 hover:border-orange-400 cursor-pointer"
                      >
                        <Coins className="w-3.5 h-3.5 text-[#EA580C] dark:text-orange-400 shrink-0" />
                        <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                          {progress.coins} Coins
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Word of the Moment Interactive Card */}
                <div className="glass-panel md:col-span-5 flex flex-col rounded-[22px] sm:rounded-3xl overflow-hidden">
                  {(() => {
                    const heroOv = getItemOverride('home:hero');
                    return (
                      <div className="relative w-full aspect-[16/8] md:aspect-auto md:flex-1 md:min-h-[128px] bg-[#E0F2FE] dark:bg-[#0E1729] overflow-hidden">
                        {heroOv?.activeVisualMode === 'video' && heroOv.video?.url ? (
                          <video
                            src={heroOv.video.url}
                            autoPlay
                            loop
                            muted
                            playsInline
                            className="w-full h-full object-cover object-center"
                          />
                        ) : (
                          <SafeImage
                            src={
                              heroOv?.activeVisualMode === 'image' && heroOv.image?.url
                                ? heroOv.image.url
                                : HERO_IMAGE
                            }
                            alt="ShabdaFun playful Sanskrit world with frog, elephant, peacock, and lotus pond"
                            fallbackTitle="ShabdaFun Sanskrit Playground"
                            fallbackAccent="#1D4ED8"
                            priority
                            className="w-full h-full object-cover object-center"
                          />
                        )}
                        <div className="absolute top-2 right-2 z-10">
                          <DeveloperEditTrigger
                            size="xs"
                            target={{
                              itemKey: 'home:hero',
                              sectionLabel: 'Home',
                              topicLabel: 'Hero Banner',
                              itemLabel: 'Homepage Hero Visual',
                              defaultImageUrl: HERO_IMAGE,
                              supportsVisual: true,
                              supportsAudio: false,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })()}

                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      speakSanskrit(
                        currentSpotlight.devanagari,
                        currentSpotlight.phonetic,
                        'sanskrit',
                        undefined,
                        `word:${currentSpotlight.id}`,
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        speakSanskrit(
                          currentSpotlight.devanagari,
                          currentSpotlight.phonetic,
                          'sanskrit',
                          undefined,
                          `word:${currentSpotlight.id}`,
                        );
                      }
                    }}
                    aria-label={`Hear Word of the Moment: ${currentSpotlight.devanagari} (${currentSpotlight.english})`}
                    className="p-3.5 bg-gradient-to-r from-[#EFF6FF]/55 via-white/50 to-amber-50/50 dark:from-[#162238]/55 dark:via-[#182030]/50 dark:to-[#242018]/50 border-t border-white/60 dark:border-white/10 cursor-pointer hover:from-[#EFF6FF]/75 hover:via-white/68 hover:to-amber-50/70 transition-colors duration-300"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold text-[#0F766E] dark:text-teal-300 truncate">
                        Word of the Moment <span aria-hidden="true">·</span> Tap to hear
                      </p>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          playPop();
                          setSpotlightIndex((i) => i + 1);
                        }}
                        className="glass-control arcade-press min-h-[34px] px-2.5 py-1 text-slate-700 dark:text-slate-200 text-[11px] font-bold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Next →
                      </button>
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="font-devanagari text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight">
                            {currentSpotlight.devanagari}
                          </span>
                          <span className="text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                            {currentSpotlight.phonetic}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                          <WordVisual word={currentSpotlight} size="xs" />
                          <span className="truncate">{currentSpotlight.english}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <DeveloperEditTrigger
                          size="xs"
                          target={{
                            itemKey: `word:${currentSpotlight.id}`,
                            sectionLabel: 'Vocabulary',
                            topicLabel: 'Word of the Moment',
                            itemLabel: `${currentSpotlight.devanagari} (${currentSpotlight.english})`,
                            sanskritText: currentSpotlight.devanagari,
                            phoneticHint: currentSpotlight.phonetic,
                            defaultEmoji: currentSpotlight.emoji,
                          }}
                        />
                        <AudioSpeakerButton
                          text={currentSpotlight.devanagari}
                          phoneticHint={currentSpotlight.phonetic}
                          audioItemKey={`word:${currentSpotlight.id}`}
                          size="md"
                          variant="solid-sky"
                          ariaLabel={`Listen to ${currentSpotlight.devanagari} (${currentSpotlight.english})`}
                          title={`Listen to ${currentSpotlight.devanagari}`}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* 5 Primary Learning Zones — Purposefully Color-Coded, Balanced Zero-Empty-Space Grid */}
              <section aria-label="Main Learning Categories" className="space-y-2.5 sm:space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-display text-base sm:text-xl font-extrabold text-slate-900 dark:text-white">
                    Choose Where to Start
                  </h2>
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {visibleTileCount} learning zones
                  </span>
                </div>

                <div
                  className={
                    visibleTileCount === 5
                      ? 'grid grid-cols-2 sm:grid-cols-6 gap-3 sm:gap-3.5 lg:gap-4'
                      : 'grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-3.5 lg:gap-4'
                  }
                >
                  {/* 1. Arcade – Games (Warm Orange: enthusiasm & exploration) */}
                  {isTileVisible('arcade') && (
                  <motion.button
                    type="button"
                    onClick={() => {
                      playPop();
                      navigateTo({ view: 'arcade', arcadeCategory: 'all' });
                    }}
                    whileHover={{ y: -3, scale: 1.01 }}
                    whileTap={{ y: 2, scale: 0.975 }}
                    transition={ARCADE_TILE_SPRING}
                    className={`group text-left h-full rounded-[20px] sm:rounded-[24px] border-2 p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] ${
                      visibleTileCount === 5 ? 'col-span-2 sm:col-span-3' : ''
                    } ${PALETTE_STYLES.orange.surface} ${PALETTE_STYLES.orange.border} ${PALETTE_STYLES.orange.shadow3D}`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-orange-100 dark:bg-orange-950/80 border-2 border-orange-200 dark:border-orange-700/70 flex items-center justify-center text-[#EA580C] dark:text-orange-300 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] dark:shadow-none">
                          <Gamepad2 className="w-5 h-5" />
                        </span>
                        <span className="font-devanagari text-[11px] font-bold text-[#C2410C] dark:text-orange-300 truncate">
                          {tileMap.get('arcade')?.sanskritLabel || 'क्रीडाङ्गणम्'}
                        </span>
                      </div>
                      <div>
                        <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                          {tileMap.get('arcade')?.title || 'Arcade – Games'}
                        </h3>
                        <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-snug line-clamp-1">
                          {tileMap.get('arcade')?.subtitle || `${GAME_CATALOG.length} Games · Speaking & Daily Quiz`}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <TileProgressBar
                        current={progress.gamesPlayedIds.length}
                        target={GAME_CATALOG.length}
                        trackClass="bg-orange-100 dark:bg-orange-950/70"
                        fillClass="bg-gradient-to-r from-[#EA580C] to-[#F59E0B]"
                        statusText="Played"
                        rightText={`${progress.gamesPlayedIds.length}/${GAME_CATALOG.length}`}
                      />
                      <div className="flex items-center justify-between text-xs font-extrabold text-[#C2410C] dark:text-orange-300">
                        <span>{tileMap.get('arcade')?.ctaLabel || 'Play Games'}</span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  </motion.button>
                  )}

                  {/* 2. अभ्यासः – Practice (Deep Royal Blue: focus & foundational learning) */}
                  {isTileVisible('abhyasa') && (
                  <motion.button
                    type="button"
                    onClick={() => {
                      playPop();
                      navigateTo({ view: 'abhyasa', abhyasaSection: null, abhyasaExerciseId: null });
                    }}
                    whileHover={{ y: -3, scale: 1.01 }}
                    whileTap={{ y: 2, scale: 0.975 }}
                    transition={ARCADE_TILE_SPRING}
                    className={`group text-left h-full rounded-[20px] sm:rounded-[24px] border-2 p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                      visibleTileCount === 5 ? 'col-span-1 sm:col-span-3' : ''
                    } ${PALETTE_STYLES.sky.surface} ${PALETTE_STYLES.sky.border} ${PALETTE_STYLES.sky.shadow3D}`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#DBEAFE] dark:bg-[#1E3A8A]/70 border-2 border-[#BFDBFE] dark:border-[#3B82F6]/50 flex items-center justify-center text-[#1D4ED8] dark:text-[#60A5FA] shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] dark:shadow-none">
                          <BookOpenCheck className="w-5 h-5" />
                        </span>
                        <span className="font-devanagari text-[11px] font-bold text-[#1D4ED8] dark:text-[#60A5FA] truncate">
                          {tileMap.get('abhyasa')?.sanskritLabel || 'अभ्यासः'}
                        </span>
                      </div>
                      <div>
                        <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                          {tileMap.get('abhyasa')?.title || (
                            <>
                              <span className="font-devanagari">अभ्यासः</span> – Practice
                            </>
                          )}
                        </h3>
                        <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-snug line-clamp-1">
                          {tileMap.get('abhyasa')?.subtitle || `4 Sections · ${publishedTopicsCount} Visual Topics`}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <TileProgressBar
                        current={completedAbhyasaCount}
                        target={Math.max(1, publishedTopicsCount)}
                        trackClass="bg-[#DBEAFE] dark:bg-[#1E3A8A]/50"
                        fillClass="bg-gradient-to-r from-[#1D4ED8] to-[#3B82F6]"
                        statusText="Topics"
                        rightText={`${completedAbhyasaCount}/${publishedTopicsCount}`}
                      />
                      <div className="flex items-center justify-between text-xs font-extrabold text-[#1D4ED8] dark:text-[#60A5FA]">
                        <span>{tileMap.get('abhyasa')?.ctaLabel || 'Open Lessons'}</span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  </motion.button>
                  )}

                  {/* 3. Words – Vocabulary (Calm Teal: clarity & comprehension) */}
                  {isTileVisible('wordbook') && (
                  <motion.button
                    type="button"
                    onClick={() => {
                      playPop();
                      navigateTo({ view: 'wordbook', wordCategory: null });
                    }}
                    whileHover={{ y: -3, scale: 1.01 }}
                    whileTap={{ y: 2, scale: 0.975 }}
                    transition={ARCADE_TILE_SPRING}
                    className={`group text-left h-full rounded-[20px] sm:rounded-[24px] border-2 p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] ${
                      visibleTileCount === 5 ? 'col-span-1 sm:col-span-2' : ''
                    } ${WORDBOOK_TILE_THEME.surface} ${WORDBOOK_TILE_THEME.border} ${WORDBOOK_TILE_THEME.shadow3D}`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-teal-100 dark:bg-teal-950/80 border-2 border-teal-200 dark:border-teal-700/70 flex items-center justify-center text-[#0F766E] dark:text-teal-300 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] dark:shadow-none">
                          <BookOpen className="w-5 h-5" />
                        </span>
                        <span className="font-devanagari text-[11px] font-bold text-[#0F766E] dark:text-teal-300 truncate">
                          {tileMap.get('wordbook')?.sanskritLabel || 'चित्रपदकोशः'}
                        </span>
                      </div>
                      <div>
                        <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                          {tileMap.get('wordbook')?.title || 'Words – Vocabulary'}
                        </h3>
                        <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-snug line-clamp-1">
                          {tileMap.get('wordbook')?.subtitle || `${CATEGORIES.length} Topics · ${SANSKRIT_WORDS.length} Words`}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <TileProgressBar
                        current={progress.learnedWordIds.length}
                        target={SANSKRIT_WORDS.length}
                        trackClass={WORDBOOK_TILE_THEME.progressTrack}
                        fillClass={WORDBOOK_TILE_THEME.progressFill}
                        statusText="Learned"
                        rightText={`${progress.learnedWordIds.length}/${SANSKRIT_WORDS.length}`}
                      />
                      <div className="flex items-center justify-between text-xs font-extrabold text-[#0F766E] dark:text-teal-300">
                        <span>{tileMap.get('wordbook')?.ctaLabel || 'Explore Words'}</span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  </motion.button>
                  )}

                  {/* 4. Adventure Map (Fresh Green: progress & growth) */}
                  {isTileVisible('map') && (
                  <motion.button
                    type="button"
                    onClick={() => {
                      playPop();
                      navigateTo({ view: 'map' });
                    }}
                    whileHover={{ y: -3, scale: 1.01 }}
                    whileTap={{ y: 2, scale: 0.975 }}
                    transition={ARCADE_TILE_SPRING}
                    className={`group text-left h-full rounded-[20px] sm:rounded-[24px] border-2 p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] ${
                      visibleTileCount === 5 ? 'col-span-1 sm:col-span-2' : ''
                    } ${PALETTE_STYLES.emerald.surface} ${PALETTE_STYLES.emerald.border} ${PALETTE_STYLES.emerald.shadow3D}`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-emerald-100 dark:bg-emerald-950/80 border-2 border-emerald-200 dark:border-emerald-700/70 flex items-center justify-center text-[#15803D] dark:text-emerald-300 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] dark:shadow-none">
                          <Compass className="w-5 h-5" />
                        </span>
                        <span className="font-devanagari text-[11px] font-bold text-[#15803D] dark:text-emerald-300 truncate">
                          {tileMap.get('map')?.sanskritLabel || 'साहस-मानचित्रम्'}
                        </span>
                      </div>
                      <div>
                        <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                          {tileMap.get('map')?.title || 'Adventure Map'}
                        </h3>
                        <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-snug line-clamp-1">
                          {tileMap.get('map')?.subtitle || `Unlock ${ADVENTURE_REALMS.length} Sanskrit Realms`}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <TileProgressBar
                        current={realmsCompletedCount}
                        target={ADVENTURE_REALMS.length}
                        trackClass="bg-emerald-100 dark:bg-emerald-950/70"
                        fillClass="bg-gradient-to-r from-[#15803D] to-[#10B981]"
                        statusText="Realms"
                        rightText={`${realmsCompletedCount}/${ADVENTURE_REALMS.length}`}
                      />
                      <div className="flex items-center justify-between text-xs font-extrabold text-[#15803D] dark:text-emerald-300">
                        <span>{tileMap.get('map')?.ctaLabel || 'Open Map'}</span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  </motion.button>
                  )}

                  {/* 5. Ranks – Leaderboard and Challenges (Creative Violet: special challenges) */}
                  {isTileVisible('leaderboard') && (
                  <motion.button
                    type="button"
                    onClick={() => {
                      playPop();
                      navigateTo({ view: 'leaderboard' });
                    }}
                    whileHover={{ y: -3, scale: 1.01 }}
                    whileTap={{ y: 2, scale: 0.975 }}
                    transition={ARCADE_TILE_SPRING}
                    className={`group text-left h-full rounded-[20px] sm:rounded-[24px] border-2 p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9] ${
                      visibleTileCount === 5 ? 'col-span-1 sm:col-span-2' : ''
                    } ${PALETTE_STYLES.violet.surface} ${PALETTE_STYLES.violet.border} ${PALETTE_STYLES.violet.shadow3D}`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-violet-100 dark:bg-violet-950/80 border-2 border-violet-200 dark:border-violet-700/70 flex items-center justify-center text-[#6D28D9] dark:text-violet-300 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] dark:shadow-none">
                          <Trophy className="w-5 h-5" />
                        </span>
                        <span className="font-devanagari text-[11px] font-bold text-[#6D28D9] dark:text-violet-300 truncate">
                          {tileMap.get('leaderboard')?.sanskritLabel || 'अग्रणीसूची'}
                        </span>
                      </div>
                      <div>
                        <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                          {tileMap.get('leaderboard')?.title || 'Ranks – Challenges'}
                        </h3>
                        <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-snug line-clamp-1">
                          {tileMap.get('leaderboard')?.subtitle || 'Leaderboards & 1v1 Matches'}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <TileProgressBar
                        current={profile?.challengeWins ?? 0}
                        target={5}
                        trackClass="bg-violet-100 dark:bg-violet-950/70"
                        fillClass="bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6]"
                        statusText="Points"
                        rightText={`${profile?.totalPoints ?? progress.xp} pts`}
                      />
                      <div className="flex items-center justify-between text-xs font-extrabold text-[#6D28D9] dark:text-violet-300">
                        <span>{tileMap.get('leaderboard')?.ctaLabel || 'View Ranks'}</span>
                        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  </motion.button>
                  )}
                </div>
              </section>

              {/* Visible Install ShabdaFun Mobile App Option (auto-hides once installed) */}
              <PWAInstallButton variant="card" />
            </div>
            );
          })()}

          {/* Dedicated Arcade – Games Hub View (Home -> Arcade -> Subcategory -> Game) */}
          {activeView === 'arcade' && (
            <ArcadeHubView
              progress={progress}
              activeCategory={activeArcadeCategory}
              currentQuestGameId={currentQuestGameId}
              dailyStreak={dailyStreak}
              isDailyDoneToday={isDailyDoneToday}
              todayDisplayDate={todayDisplayDate}
              onSelectCategory={(category) => {
                if (category === 'all' && activeArcadeCategory !== 'all') {
                  navigateBack();
                  return;
                }
                navigateTo(
                  { view: 'arcade', arcadeCategory: category },
                  { replace: activeArcadeCategory !== 'all' && category !== 'all' },
                );
              }}
              onLaunchGame={(id) => launchGame(id, { returnToView: 'arcade' })}
              onOpenSpeak={() => {
                navigateTo({ view: 'speak', speakWordId: null, returnToView: 'arcade' });
              }}
              onOpenDaily={() => {
                navigateTo({ view: 'daily', returnToView: 'arcade' });
              }}
              onBack={navigateBack}
            />
          )}

          {/* Complete Visual Sanskrit Abhyāsa View (Home -> अभ्यासः -> Section -> Topic) */}
          {activeView === 'abhyasa' && (
            <AbhyasaHubView
              selectedSection={abhyasaSection}
              activeExerciseId={abhyasaExerciseId}
              onSelectSection={(sec) => {
                if (sec === null && abhyasaSection !== null && !abhyasaExerciseId) {
                  navigateBack();
                  return;
                }
                navigateTo(
                  {
                    view: 'abhyasa',
                    abhyasaSection: sec,
                    abhyasaExerciseId: null,
                  },
                  { replace: sec !== null && abhyasaSection !== null && !abhyasaExerciseId },
                );
              }}
              onSelectExercise={(exerciseId, sec) => {
                navigateTo({
                  view: 'abhyasa',
                  abhyasaSection: sec,
                  abhyasaExerciseId: exerciseId,
                });
              }}
              onExitExercise={() => {
                navigateBack();
              }}
              onBackHome={navigateBack}
              onExerciseReward={handleAbhyasaReward}
              onOpenDashboard={() => {
                playPop();
                navigateTo({ view: 'stars', dashboardSubTab: 'study' });
              }}
            />
          )}

          {/* Global Leaderboard & Challenge Arena View */}
          {activeView === 'leaderboard' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  playPop();
                  navigateBack();
                }}
                className="glass-control inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl active:scale-[0.97] text-xs sm:text-sm font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                Home
              </button>
              <LeaderboardChallengeView
                onOpenAbhyasa={(exerciseId) => {
                  const sec = findExerciseSection(exerciseId);
                  navigateTo({
                    view: 'abhyasa',
                    abhyasaSection: sec,
                    abhyasaExerciseId: exerciseId ?? null,
                  });
                }}
                onOpenDashboard={() => {
                  navigateTo({ view: 'stars', dashboardSubTab: 'study' });
                }}
              />
            </div>
          )}

          {/* Adventure Map View */}
          {activeView === 'map' && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  playPop();
                  navigateBack();
                }}
                className="glass-control inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl active:scale-[0.97] text-xs sm:text-sm font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                Home
              </button>
              <AdventureMapView
                progress={progress}
                onEnterRealm={handleEnterRealm}
                onUnlockRealmWithCoins={handleUnlockRealmWithCoins}
                onOpenDashboard={() => {
                  playPop();
                  navigateTo({ view: 'stars', dashboardSubTab: 'study' });
                }}
              />
            </div>
          )}

          {/* Pronunciation Practice Studio View */}
          {activeView === 'speak' && (
            <PronunciationStudioView
              initialWordId={speakWordId}
              practicedWordIds={progress.practicedPronunciationIds}
              onPronunciationSuccess={handlePronunciationSuccess}
              onPronunciationAttempt={handlePronunciationAttempt}
              onPronunciationResult={handlePronunciationResult}
              onBackHome={navigateBack}
            />
          )}

          {/* Active Game Stage View */}
          {activeView === 'game' && activeGameId && activeGameMeta && (
            <div className="space-y-4 sm:space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-white/10">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      navigateBack();
                    }}
                    className="glass-control inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-sm font-semibold text-slate-700 dark:text-zinc-200 rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    {activeRealmId ? 'Adventure Map' : 'Arcade Games'}
                  </button>

                  <div>
                    <h1 className="font-display text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight">
                      {activeGameMeta.title}{' '}
                      <span className="font-devanagari text-sm sm:text-lg font-semibold text-slate-500 dark:text-zinc-400 ml-1">
                        {activeGameMeta.sanskritTitle}
                      </span>
                    </h1>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigateTo({ view: 'stars', dashboardSubTab: 'study' })}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-bold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-700/60 rounded-xl cursor-pointer tabular-nums whitespace-nowrap"
                >
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  {progress.stars}
                  <span className="text-amber-400 mx-0.5">·</span>
                  <Coins className="w-3.5 h-3.5 text-orange-500" />
                  {progress.coins}
                </button>
              </div>

              <div>
                {activeGameId === 'manduka-hop' && (
                  <MandukaHopGame
                    onComplete={(score, stars) => handleGameComplete('manduka-hop', score, stars)}
                  />
                )}
                {activeGameId === 'chitra-match' && (
                  <ChitraDragMatchGame
                    initialMode={chitraMode}
                    onComplete={(score, stars) => handleGameComplete('chitra-match', score, stars)}
                  />
                )}
                {activeGameId === 'shabda-blocks' && (
                  <ShabdaBlocksGame
                    onComplete={(score, stars) => handleGameComplete('shabda-blocks', score, stars)}
                  />
                )}
                {activeGameId === 'smriti-cards' && (
                  <SmritiCardsGame
                    onComplete={(score, stars) => handleGameComplete('smriti-cards', score, stars)}
                  />
                )}
                {activeGameId === 'sandhi-lab' && (
                  <SandhiLabGame
                    onComplete={(score, stars) => handleGameComplete('sandhi-lab', score, stars)}
                  />
                )}
                {activeGameId === 'word-seek' && (
                  <WordSeekGame
                    onComplete={(score, stars) => handleGameComplete('word-seek', score, stars)}
                  />
                )}
              </div>

              {/* Quick Switcher to Other Games */}
              <div className="pt-5 border-t border-slate-200 dark:border-white/10">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                    Try Another Game
                  </h2>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
                  {GAME_CATALOG.filter((g) => g.id !== activeGameId).map((g) => {
                    const theme = GAME_TILE_THEMES[g.id];
                    const earned = getEarnedStarsForGame(progress, g.id);
                    return (
                      <motion.button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          launchGame(g.id, {
                            realmId: activeRealmId,
                            returnToView: activeRealmId ? 'map' : 'arcade',
                            replace: true,
                          })
                        }
                        whileHover={{ y: -3, scale: 1.015 }}
                        whileTap={{ y: 2, scale: 0.98 }}
                        transition={MINI_TILE_SPRING}
                        className={`text-left p-2.5 sm:p-3 rounded-[16px] sm:rounded-[20px] border-2 flex items-center justify-between gap-2 cursor-pointer transition-shadow ${theme.surface} ${theme.border} ${theme.shadow3D}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl border-2 flex items-center justify-center text-base sm:text-lg shrink-0 ${theme.medallionBg}`}
                          >
                            {theme.mascotEmoji}
                          </span>
                          <div className="min-w-0">
                            <div className="font-display text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                              {g.title}
                            </div>
                            <div className={`font-devanagari text-[11px] font-bold truncate ${theme.sanskritText}`}>
                              {g.sanskritTitle}
                            </div>
                          </div>
                        </div>
                        <div className="hidden sm:block shrink-0">
                          <EarnedStarsRow earned={earned} size="sm" />
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Daily Sanskrit Challenge View */}
          {activeView === 'daily' && (
            <DailyChallengeView
              progress={progress}
              onCompleteDaily={handleCompleteDaily}
              onLeaderboardChange={() => setLeaderboardVersion((v) => v + 1)}
              onToggleLearned={handleToggleLearned}
              onBackHome={navigateBack}
            />
          )}

          {/* Wordbook View (Home -> Words -> Swipeable Reference Flashcards) */}
          {activeView === 'wordbook' && (
            <WordbookView
              selectedCategory={activeWordCategory}
              onSelectCategory={(cat) => {
                if (cat === null && activeWordCategory !== null) {
                  navigateBack();
                  return;
                }
                navigateTo(
                  { view: 'wordbook', wordCategory: cat },
                  { replace: cat !== null && activeWordCategory !== null },
                );
              }}
              onBackHome={navigateBack}
              learnedWordIds={progress.learnedWordIds}
              favoriteWordIds={progress.favoriteWordIds}
              practicedWordIds={progress.practicedPronunciationIds}
              onToggleLearned={handleToggleLearned}
              onToggleFavorite={handleToggleFavorite}
              onPracticeWord={(wordId) => {
                navigateTo({ view: 'speak', speakWordId: wordId, returnToView: 'wordbook' });
              }}
            />
          )}

          {/* मम अध्ययनम् (Study — Personal Learner Progress Dashboard + Arcade Passport) */}
          {activeView === 'stars' && (
            <div className="space-y-4 sm:space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playPop();
                    navigateBack();
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/12 hover:bg-slate-50 dark:hover:bg-[#2C2C2E] active:scale-[0.97] text-xs sm:text-sm font-bold text-slate-700 dark:text-zinc-200 transition-all cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  Home
                </button>

                <div
                  role="tablist"
                  aria-label="Learner dashboard mode"
                  className="inline-flex p-1 rounded-2xl bg-[#EAE3D2] dark:bg-[#212A3E] gap-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={dashboardSubTab === 'study'}
                    onClick={() => {
                      playPop();
                      navigateTo({ view: 'stars', dashboardSubTab: 'study' }, { replace: true });
                    }}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                      dashboardSubTab === 'study'
                        ? 'bg-white dark:bg-[#182030] text-[#1D4ED8] dark:text-[#60A5FA] shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span className="font-devanagari">मम अध्ययनम्</span> · Progress
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={dashboardSubTab === 'passport'}
                    onClick={() => {
                      playPop();
                      navigateTo({ view: 'stars', dashboardSubTab: 'passport' }, { replace: true });
                    }}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                      dashboardSubTab === 'passport'
                        ? 'bg-white dark:bg-[#182030] text-[#B45309] dark:text-amber-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Badges &amp; Passport
                  </button>
                </div>
              </div>

              {dashboardSubTab === 'study' ? (
                <MamaAdhyayanamDashboard
                  onOpenExercise={(exerciseId) => {
                    playPop();
                    navigateTo({
                      view: 'abhyasa',
                      abhyasaSection: findExerciseSection(exerciseId),
                      abhyasaExerciseId: exerciseId,
                    });
                  }}
                  onOpenLeaderboard={() => {
                    playPop();
                    navigateTo({ view: 'leaderboard' });
                  }}
                  onOpenArcadePassport={() => {
                    playPop();
                    navigateTo({ view: 'stars', dashboardSubTab: 'passport' }, { replace: true });
                  }}
                />
              ) : (
                <StarsPassportView
                  progress={progress}
                  onLaunchGame={(id) => launchGame(id, { returnToView: 'arcade' })}
                  onUpdateStudentName={handleUpdateStudentName}
                  onOpenSpeak={() => {
                    playPop();
                    navigateTo({ view: 'speak', speakWordId: null, returnToView: 'stars' });
                  }}
                  onOpenMap={() => {
                    playPop();
                    navigateTo({ view: 'map' });
                  }}
                  onResetProgress={firebaseUser ? undefined : handleResetProgress}
                />
              )}
            </div>
          )}

          {/* Direct Developer URL Guard — No separate dashboard; strictly denied for all other accounts */}
          {activeView === 'admin-audio' && (
            <section
              aria-label="Developer Access Guard"
              className="max-w-lg mx-auto my-8 bg-white dark:bg-[#182030] rounded-3xl border border-slate-200 dark:border-white/10 shadow-sm p-6 sm:p-8 text-center space-y-4"
            >
              {isVerifyingDeveloper ? (
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  Verifying account permissions…
                </p>
              ) : isDeveloperAuthenticated ? (
                <>
                  <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                    Inline Developer Mode Active
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Signed in as <span className="font-bold text-amber-700 dark:text-amber-400">{developerEmail}</span>.
                    Open any question, answer option, word, or game to use the inline Edit button directly inside that item.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => navigateTo({ view: 'abhyasa', abhyasaSection: 1, abhyasaExerciseId: 'sah-kah' })}
                      className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold transition-colors cursor-pointer"
                    >
                      Open सः कः?
                    </button>
                    <button
                      type="button"
                      onClick={openRecycleBin}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#212A3E] text-sm font-bold transition-colors cursor-pointer"
                    >
                      Recycle Bin{recycleBinCount > 0 ? ` (${recycleBinCount})` : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTo(HOME_ROUTE, { replace: true })}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#212A3E] text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Back to Home
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="text-xl font-extrabold text-rose-700 dark:text-rose-400">
                    Access Denied
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Developer controls are restricted to the authorized owner account only. Ordinary learner accounts do not have permission to edit content or media.
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => navigateTo(HOME_ROUTE, { replace: true })}
                      className="px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold transition-colors cursor-pointer"
                    >
                      Return to ShabdaFun Home
                    </button>
                  </div>
                </>
              )}
            </section>
          )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        <footer className="apple-chrome border-t border-white/60 dark:border-white/10 mt-8">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="font-semibold text-slate-700 dark:text-slate-200 text-center sm:text-left">
              ShabdaFun{' '}
              <span className="font-normal text-slate-500 dark:text-slate-400">
                · Interactive Sanskrit Learning Arcade &amp; Visual अभ्यासः (एकवचनम् &amp; बहुवचनम्)
              </span>
            </div>
            {isDeveloperAuthenticated ? (
              <div className="flex items-center gap-2 flex-wrap justify-center">
                <span className="font-bold text-amber-700 dark:text-amber-400">
                  Developer Mode
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={openRecycleBin}
                  className="min-h-[32px] px-2 rounded-lg font-semibold text-slate-700 dark:text-slate-200 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-[#212A3E] transition-colors cursor-pointer"
                >
                  Recycle Bin{recycleBinCount > 0 ? ` (${recycleBinCount})` : ''}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => void logoutDeveloper()}
                  className="min-h-[32px] px-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            ) : null}
          </div>
        </footer>
        <PWAUpdateBanner />
        <OfflineIndicator />
      </div>
    </MotionConfig>
  );
}
