import React, { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
  Info,
  RefreshCw,
  Star,
  Trophy,
  VolumeX,
} from 'lucide-react';
import {
  GAME_CATALOG,
  SANSKRIT_WORDS,
  type GameId,
  type SanskritWord,
} from './data/sanskritData';
import {
  ABHYASA_TOPIC_IDS,
  ABHYASA_TOPIC_SECTION_MAP,
  type AbhyasaExercise,
  type AbhyasaTopicId,
} from '../shared/abhyasaTypes';
import { mergeCloudArcadeProgress } from '../shared/learnerTypes';
import type { PronunciationAssessmentResult } from '../shared/sanskritPhonetics';
import { useLearnerAuth } from './contexts/LearnerAuthContext';
import { HomeHeroProgressDashboard } from './components/HomeHeroProgressDashboard';
import { MandukaFrog } from './components/MandukaFrog';
import { Header, type ActiveView } from './components/Header';
import type { ChitraMatchMode } from './components/games/ChitraDragMatchGame';
import { DeveloperEditTrigger } from './components/developer/DeveloperEditTrigger';
import { useDeveloperMode } from './contexts/DeveloperModeContext';
import { useStarEconomy } from './contexts/StarEconomyContext';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { PRONUNCIATION_STUDIO_ENABLED } from './utils/featureFlags';
import { PronunciationStudioComingSoon } from './components/PronunciationStudioComingSoon';

const ArcadeHubView = lazyWithRetry(() =>
  import('./components/ArcadeHubView').then((m) => ({ default: m.ArcadeHubView })),
);
const AbhyasaHubView = lazyWithRetry(() =>
  import('./components/abhyasa/AbhyasaHubView').then((m) => ({ default: m.AbhyasaHubView })),
);
const LearnerAuthModal = lazyWithRetry(() =>
  import('./components/auth/LearnerAuthModal').then((m) => ({ default: m.LearnerAuthModal })),
);
const MamaAdhyayanamDashboard = lazyWithRetry(() =>
  import('./components/dashboard/MamaAdhyayanamDashboard').then((m) => ({
    default: m.MamaAdhyayanamDashboard,
  })),
);
const LeaderboardChallengeView = lazyWithRetry(() =>
  import('./components/leaderboard/LeaderboardChallengeView').then((m) => ({
    default: m.LeaderboardChallengeView,
  })),
);
const MandukaHopGame = lazyWithRetry(() =>
  import('./components/games/MandukaHopGame').then((m) => ({ default: m.MandukaHopGame })),
);
const ChitraDragMatchGame = lazyWithRetry(() =>
  import('./components/games/ChitraDragMatchGame').then((m) => ({
    default: m.ChitraDragMatchGame,
  })),
);
const ShabdaBlocksGame = lazyWithRetry(() =>
  import('./components/games/ShabdaBlocksGame').then((m) => ({ default: m.ShabdaBlocksGame })),
);
const SmritiCardsGame = lazyWithRetry(() =>
  import('./components/games/SmritiCardsGame').then((m) => ({ default: m.SmritiCardsGame })),
);
const SandhiLabGame = lazyWithRetry(() =>
  import('./components/games/SandhiLabGame').then((m) => ({ default: m.SandhiLabGame })),
);
const WordSeekGame = lazyWithRetry(() =>
  import('./components/games/WordSeekGame').then((m) => ({ default: m.WordSeekGame })),
);
const WordbookView = lazyWithRetry(() =>
  import('./components/WordbookView').then((m) => ({ default: m.WordbookView })),
);
const StarsPassportView = lazyWithRetry(() =>
  import('./components/StarsPassportView').then((m) => ({ default: m.StarsPassportView })),
);
const AdventureMapView = lazyWithRetry(() =>
  import('./components/AdventureMapView').then((m) => ({ default: m.AdventureMapView })),
);
const PronunciationStudioView = lazyWithRetry(() =>
  import('./components/PronunciationStudioView').then((m) => ({
    default: m.PronunciationStudioView,
  })),
);
const DailyChallengeView = lazyWithRetry(() =>
  import('./components/DailyChallengeView').then((m) => ({ default: m.DailyChallengeView })),
);
const ContextualMediaSheet = lazyWithRetry(() =>
  import('./components/developer/ContextualMediaSheet').then((m) => ({
    default: m.ContextualMediaSheet,
  })),
);
const RecycleBinModal = lazyWithRetry(() =>
  import('./components/developer/RecycleBinModal').then((m) => ({ default: m.RecycleBinModal })),
);
const BulkAudioUploadModal = lazyWithRetry(() =>
  import('./components/developer/BulkAudioUploadModal').then((m) => ({
    default: m.BulkAudioUploadModal,
  })),
);
const TemporaryDeveloperWorkspaceModal = lazyWithRetry(() =>
  import('./components/developer/TemporaryDeveloperWorkspaceModal').then((m) => ({
    default: m.TemporaryDeveloperWorkspaceModal,
  })),
);
const OwnerApprovalDashboardModal = lazyWithRetry(() =>
  import('./components/developer/OwnerApprovalDashboardModal').then((m) => ({
    default: m.OwnerApprovalDashboardModal,
  })),
);
import type { PublicSiteConfigResponse } from '../shared/developerTypes';
import { StarConfettiOverlay, type CelebrationEvent } from './components/StarConfettiOverlay';
import { HomeWordSpotlightCard } from './components/HomeWordSpotlightCard';
import { HomeDailyPathCard } from './components/HomeDailyPathCard';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OfflineCenterModal } from './components/OfflineCenterModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { KriyapadaLoader } from './components/KriyapadaLoader';
import { PWAUpdateBanner } from './components/PWAUpdateBanner';
import { getPWASnapshot } from './utils/pwaManager';
import { getPublicAppVersion } from './utils/appVersion';
import {
  ARCADE_TILE_SPRING,
  EarnedStarsRow,
  GAME_TILE_THEMES,
  MINI_TILE_SPRING,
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
  classifyNavigationTransition,
  EXIT_CONFIRM_WINDOW_MS,
  getParentRoute,
  getRouteKey,
  getTransitionStageKey,
  HOME_ROUTE,
  normalizeRoute,
  parseRouteFromHash,
  resolveDeviceBackAction,
  resolveSlideDirection,
  type AppRouteState,
  type RouteTransitionMode,
  type ShabdaHistoryEntry,
  type SlideDirection,
  type SlideNavigationIntent,
} from './utils/navigationHistory';
import { pickNextHomeWord } from './utils/homeWordRotation';
import {
  playPop,
  playVictory,
  preloadCompanionVoices,
  subscribeStudioVoiceNotice,
  type StudioVoiceNotice,
} from './utils/sound';

import {
  FLOATING_PANEL_VARIANTS,
  SCREEN_SLIDE_ENTER_TRANSITION,
  SCREEN_SLIDE_EXIT_TRANSITION,
} from './utils/motionTokens';

const GUEST_SESSION_STORAGE_KEY = 'shabdafun_guest_session_v1';
const NAV_DOUBLE_TAP_DEBOUNCE_MS = 85;
const PUBLIC_APP_VERSION = getPublicAppVersion();

function MobileViewLoader() {
  return <KriyapadaLoader />;
}

function scrollInstantTo(top: number) {
  if (typeof window === 'undefined') return;
  try {
    window.scrollTo({ top, left: 0, behavior: 'instant' as ScrollBehavior });
  } catch {
    window.scrollTo(0, top);
  }
}

interface StageVariantContext {
  direction: SlideDirection;
  reduced: boolean;
}

const STAGE_VARIANTS = {
  initial: ({ direction, reduced }: StageVariantContext) => {
    if (reduced) {
      return { x: 0, scale: 1, opacity: 0 };
    }
    return {
      x: direction > 0 ? '34%' : '-34%',
      scale: 1,
      opacity: 0.001,
    };
  },
  animate: ({ reduced }: StageVariantContext) => ({
    x: 0,
    scale: 1,
    opacity: 1,
    pointerEvents: 'auto' as const,
    transition: reduced ? { duration: 0.01 } : SCREEN_SLIDE_ENTER_TRANSITION,
  }),
  exit: ({ direction, reduced }: StageVariantContext) => {
    if (reduced) {
      return {
        x: 0,
        scale: 1,
        opacity: 0,
        pointerEvents: 'none' as const,
        transition: { duration: 0.01 },
      };
    }
    return {
      x: direction > 0 ? '-20%' : '20%',
      scale: 0.986,
      opacity: 0,
      zIndex: 0,
      pointerEvents: 'none' as const,
      transition: SCREEN_SLIDE_EXIT_TRANSITION,
    };
  },
};

function formatFrontPageGoogleError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (raw.includes('auth/popup-closed-by-user') || raw.includes('auth/cancelled-popup-request')) {
    return 'Google sign-in window was closed. Tap Login with Google to try again, or Use as Guest right away.';
  }
  if (raw.includes('auth/popup-blocked')) {
    return 'Pop-up was blocked by your browser. If you opened this inside WhatsApp or another app, open ShabdaFun in Chrome, or continue as Guest.';
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return 'Google sign-in is not enabled on this link yet. Please open the main ShabdaFun link in Chrome or continue as Guest.';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'Unable to reach Google right now. Check your internet connection or play as Guest.';
  }
  return 'Could not sign in with Google right now. Try again or continue as Guest.';
}

function findExerciseSection(exerciseId: AbhyasaTopicId | null | undefined): 1 | 2 | 3 | 4 | null {
  if (!exerciseId) return null;
  return ABHYASA_TOPIC_SECTION_MAP[exerciseId] ?? null;
}

export default function App() {
  const {
    firebaseUser,
    profile,
    profileLoading,
    profileLoadError,
    rewards,
    cloudArcadeProgress,
    cloudArcadeLoaded,
    cloudArcadeLoadError,
    continueTarget,
    syncStatus,
    syncError,
    pendingSyncCount,
    pendingArcadeSync,
    authModalOpen,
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
    isTemporaryDeveloper,
    isVerifyingDeveloper,
    developerEmail,
    recycleBinCount,
    pendingApprovalCount,
    openRecycleBin,
    openBulkAudioUploader,
    openStagingWorkspace,
    openOwnerApprovalDashboard,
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
  const [currentSpotlight, setCurrentSpotlight] = useState<SanskritWord>(() => pickNextHomeWord());
  const [voiceNotice, setVoiceNotice] = useState<StudioVoiceNotice | null>(null);
  const [showExitPrompt, setShowExitPrompt] = useState(false);
  const [siteConfig, setSiteConfig] = useState<PublicSiteConfigResponse | null>(null);
  const [dismissedAnnouncementKey, setDismissedAnnouncementKey] = useState<string | null>(null);
  const [transitionMode, setTransitionMode] = useState<RouteTransitionMode>('default');
  const [transitionDirection, setTransitionDirection] = useState<SlideDirection>(1);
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
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 10_000) : null;
    try {
      const res = await fetch('/api/site-config', {
        cache: 'no-store',
        signal: controller?.signal,
      });
      if (!res.ok) return;
      const data = (await res.json()) as PublicSiteConfigResponse;
      setSiteConfig(data);
    } catch {
      // Non-blocking: default static ShabdaFun copy and layout continue seamlessly offline
    } finally {
      if (timer !== null) window.clearTimeout(timer);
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
  const prevActiveViewRef = useRef<ActiveView>(route.view);
  const exitArmedUntilRef = useRef<number | null>(null);
  const exitPromptTimerRef = useRef<number | null>(null);
  const historyInitializedRef = useRef<boolean>(false);
  const stackDepthRef = useRef<1 | 2>(1);
  const programmaticPopRef = useRef<boolean>(false);
  const isExitingAppRef = useRef<boolean>(false);
  const voiceNoticeTimerRef = useRef<number | null>(null);
  const scrollPositionsRef = useRef<Map<string, number>>(new Map());
  const pendingScrollYRef = useRef<number | null>(null);
  const stageSurfaceRef = useRef<HTMLDivElement | null>(null);
  const stageGpuTimerRef = useRef<number | null>(null);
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

  const stageKey = getTransitionStageKey(route);

  const [offlineCenterOpen, setOfflineCenterOpen] = useState(false);

  const [wordbookVisitedToday, setWordbookVisitedToday] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('shabdafun_daily_wordbook_visit_v1') === getLocalDateKey();
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const openHandler = () => setOfflineCenterOpen(true);
    window.addEventListener('shabdafun:open-offline-center', openHandler);
    return () => window.removeEventListener('shabdafun:open-offline-center', openHandler);
  }, []);

  useEffect(() => {
    routeRef.current = route;
    if (route.view === 'wordbook') {
      try {
        window.localStorage.setItem('shabdafun_daily_wordbook_visit_v1', getLocalDateKey());
      } catch {
        // ignore storage errors
      }
      setWordbookVisitedToday(true);
    }
  }, [route]);

  // Synchronize scroll position before the browser paints Frame 1 of the incoming screen slide
  useLayoutEffect(() => {
    if (pendingScrollYRef.current === null) return;
    const targetY = pendingScrollYRef.current;
    pendingScrollYRef.current = null;
    scrollInstantTo(targetY);
  }, [stageKey]);

  const promoteStageGpuLayer = useCallback(
    (definition?: unknown) => {
      if (prefersReducedMotion || definition !== 'animate') return;
      const el = stageSurfaceRef.current;
      if (!el) return;
      el.style.willChange = 'transform, opacity';
      el.style.backfaceVisibility = 'hidden';
      el.style.zIndex = '2';
      if (stageGpuTimerRef.current !== null) {
        window.clearTimeout(stageGpuTimerRef.current);
      }
      stageGpuTimerRef.current = window.setTimeout(() => {
        if (stageSurfaceRef.current) {
          stageSurfaceRef.current.style.willChange = 'auto';
          stageSurfaceRef.current.style.backfaceVisibility = '';
          stageSurfaceRef.current.style.zIndex = '';
        }
        stageGpuTimerRef.current = null;
      }, 560);
    },
    [prefersReducedMotion],
  );

  const releaseStageGpuLayer = useCallback((definition?: unknown) => {
    if (definition !== 'animate') return;
    if (stageGpuTimerRef.current !== null) {
      window.clearTimeout(stageGpuTimerRef.current);
      stageGpuTimerRef.current = null;
    }
    const el = stageSurfaceRef.current;
    if (!el) return;
    el.style.willChange = 'auto';
    el.style.backfaceVisibility = '';
    el.style.zIndex = '';
  }, []);

  useEffect(() => {
    return () => {
      if (stageGpuTimerRef.current !== null) {
        window.clearTimeout(stageGpuTimerRef.current);
        stageGpuTimerRef.current = null;
      }
    };
  }, []);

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

  const navigateTo = useCallback(
    (
      nextInput: AppRouteState,
      opts?: { replace?: boolean; skipScroll?: boolean; intent?: SlideNavigationIntent },
    ) => {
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
      const nextDirection = resolveSlideDirection(
        routeRef.current,
        normalized,
        opts?.intent ?? 'auto',
      );
      if (currentStageKey !== nextStageKey) {
        navLockUntilRef.current = nowMs + NAV_DOUBLE_TAP_DEBOUNCE_MS;
      }

      if (typeof window !== 'undefined' && window.history) {
        const entry: ShabdaHistoryEntry = {
          __sf: 'route',
          key: nextKey,
          route: normalized,
        };

        if (normalized.view === 'home') {
          if (stackDepthRef.current === 2) {
            // Pop cleanly from Slot 2 (internal) back to Slot 1 (Home) — zero duplicate entries
            programmaticPopRef.current = true;
            stackDepthRef.current = 1;
            window.history.back();
          } else {
            stackDepthRef.current = 1;
            window.history.replaceState(entry, '', '#/');
          }
        } else if (stackDepthRef.current === 1 && !opts?.replace) {
          // Leaving Home -> push Slot 2 so a single Device/Browser Back always lands directly on Home
          window.history.pushState(entry, '', buildHashUrl(normalized));
          stackDepthRef.current = 2;
        } else {
          // Moving between internal screens -> replace Slot 2 so stack stays [sentinel, home, current]
          window.history.replaceState(entry, '', buildHashUrl(normalized));
          stackDepthRef.current = 2;
        }
      }

      if (!opts?.skipScroll && typeof window !== 'undefined' && currentStageKey !== nextStageKey) {
        if (nextDirection < 0 || nextTransition === 'exit-game') {
          pendingScrollYRef.current = scrollPositionsRef.current.get(nextKey) ?? 0;
        } else {
          pendingScrollYRef.current = 0;
        }
      }

      routeRef.current = normalized;
      setTransitionDirection(nextDirection);
      setTransitionMode(nextTransition);
      setRoute(normalized);
    },
    [clearExitConfirmation],
  );

  // In-app UI Back buttons walk cleanly to the screen's logical parent without fighting browser popstate
  const navigateBack = useCallback(() => {
    const parent = getParentRoute(routeRef.current);
    if (!parent) {
      return;
    }
    navigateTo(parent, { intent: 'backward' });
  }, [navigateTo]);

  // Initialize deterministic 3-slot browser history stack + popstate & Android hardware back handlers:
  //   Slot 0: exit-sentinel (#/)
  //   Slot 1: Home Screen (#/)
  //   Slot 2: Active internal screen (#/...) — present only when not on Home
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const homeEntry: ShabdaHistoryEntry = {
      __sf: 'route',
      key: 'home',
      route: HOME_ROUTE,
    };

    if (!historyInitializedRef.current) {
      historyInitializedRef.current = true;
      const initialRoute = normalizeRoute(routeRef.current);

      const sentinel: ShabdaHistoryEntry = { __sf: 'exit-sentinel' };
      window.history.replaceState(sentinel, '', '#/');
      window.history.pushState(homeEntry, '', '#/');
      stackDepthRef.current = 1;

      if (initialRoute.view !== 'home') {
        const internalEntry: ShabdaHistoryEntry = {
          __sf: 'route',
          key: getRouteKey(initialRoute),
          route: initialRoute,
        };
        window.history.pushState(internalEntry, '', buildHashUrl(initialRoute));
        stackDepthRef.current = 2;
      }
    }

    const armHomeExitPrompt = (armedUntilMs: number) => {
      exitArmedUntilRef.current = armedUntilMs;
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

    const performAppExit = () => {
      clearExitConfirmation();
      isExitingAppRef.current = true;
      const navWithApp = navigator as Navigator & { app?: { exitApp?: () => void } };
      if (typeof navWithApp.app?.exitApp === 'function') {
        navWithApp.app.exitApp();
        return;
      }
      // Step past the exit-sentinel so Android Chrome / installed PWA closes or leaves cleanly
      window.history.back();
    };

    const handlePopState = (event: PopStateEvent) => {
      if (isExitingAppRef.current) return;

      if (programmaticPopRef.current) {
        programmaticPopRef.current = false;
        stackDepthRef.current = routeRef.current.view === 'home' ? 1 : 2;
        return;
      }

      const state = event.state as ShabdaHistoryEntry | null;
      const prevRoute = routeRef.current;
      const action = resolveDeviceBackAction(
        prevRoute,
        Date.now(),
        exitArmedUntilRef.current,
        EXIT_CONFIRM_WINDOW_MS,
      );

      if (action.type === 'go-home') {
        clearExitConfirmation();
        navLockUntilRef.current = 0;
        scrollPositionsRef.current.set(getRouteKey(prevRoute), window.scrollY);
        const nextTransition = classifyNavigationTransition(prevRoute, HOME_ROUTE);
        const nextDirection = resolveSlideDirection(prevRoute, HOME_ROUTE, 'backward');

        // If browser stepped onto sentinel or untagged state, re-anchor Slot 1 at Home
        if (!state || state.__sf !== 'route' || state.route?.view !== 'home') {
          window.history.pushState(homeEntry, '', '#/');
        }
        stackDepthRef.current = 1;
        pendingScrollYRef.current = scrollPositionsRef.current.get(getRouteKey(HOME_ROUTE)) ?? 0;
        routeRef.current = HOME_ROUTE;
        setTransitionDirection(nextDirection);
        setTransitionMode(nextTransition);
        setRoute(HOME_ROUTE);
        return;
      }

      if (action.type === 'exit-app') {
        performAppExit();
        return;
      }

      // First Back press while already on Home Screen: stay on Home, re-push Slot 1, show exit toast
      armHomeExitPrompt(action.armedUntilMs);
      window.history.pushState(homeEntry, '', '#/');
      stackDepthRef.current = 1;
    };

    // Hybrid mobile wrapper (Cordova / Capacitor / Android WebView) hardware Back support
    const handleHardwareBackButton = (event: Event) => {
      const action = resolveDeviceBackAction(
        routeRef.current,
        Date.now(),
        exitArmedUntilRef.current,
        EXIT_CONFIRM_WINDOW_MS,
      );

      if (action.type === 'go-home') {
        event.preventDefault();
        navLockUntilRef.current = 0;
        navigateTo(HOME_ROUTE, { intent: 'backward' });
        return;
      }

      if (action.type === 'exit-app') {
        performAppExit();
        return;
      }

      event.preventDefault();
      armHomeExitPrompt(action.armedUntilMs);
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
  }, [clearExitConfirmation, navigateTo]);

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
    navigateTo({ view: 'arcade' });
  }, [navigateTo]);

  useEffect(() => {
    let preloadTriggered = false;
    let idleId: number | null = null;
    let timeoutId: ReturnType<typeof globalThis.setTimeout> | null = null;

    const triggerPreload = () => {
      if (preloadTriggered) return;
      preloadTriggered = true;
      window.removeEventListener('pointerdown', triggerPreload);
      window.removeEventListener('keydown', triggerPreload);
      if (timeoutId !== null) {
        globalThis.clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (idleId !== null && 'cancelIdleCallback' in window) {
        (window as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleId);
        idleId = null;
      }
      void preloadCompanionVoices();
    };

    window.addEventListener('pointerdown', triggerPreload, { passive: true, once: true });
    window.addEventListener('keydown', triggerPreload, { passive: true, once: true });

    if ('requestIdleCallback' in window) {
      idleId = (
        window as Window & {
          requestIdleCallback: (cb: () => void, opts?: { timeout?: number }) => number;
        }
      ).requestIdleCallback(triggerPreload, { timeout: 2500 });
    } else {
      timeoutId = globalThis.setTimeout(triggerPreload, 2500);
    }

    const unsubNotice = subscribeStudioVoiceNotice((notice) => {
      // Never show unwanted on-screen word notifications in Words or Home Screen
      if (routeRef.current.view === 'wordbook' || routeRef.current.view === 'home') {
        return;
      }
      setVoiceNotice(notice);
      if (voiceNoticeTimerRef.current !== null) {
        window.clearTimeout(voiceNoticeTimerRef.current);
      }
      voiceNoticeTimerRef.current = window.setTimeout(() => {
        setVoiceNotice(null);
      }, 7500);
    });
    return () => {
      window.removeEventListener('pointerdown', triggerPreload);
      window.removeEventListener('keydown', triggerPreload);
      if (timeoutId !== null) globalThis.clearTimeout(timeoutId);
      if (idleId !== null && 'cancelIdleCallback' in window) {
        (window as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleId);
      }
      unsubNotice();
      if (voiceNoticeTimerRef.current !== null) {
        window.clearTimeout(voiceNoticeTimerRef.current);
      }
    };
  }, []);

  // Rotate to a fresh Sanskrit word whenever the Home Screen is revisited, and clear any lingering word notices
  useEffect(() => {
    if (activeView === 'wordbook' || activeView === 'home') {
      setVoiceNotice(null);
    }
    const prevView = prevActiveViewRef.current;
    prevActiveViewRef.current = activeView;
    if (activeView === 'home' && prevView !== 'home') {
      setCurrentSpotlight((prev) => pickNextHomeWord(prev.id));
    }
  }, [activeView]);

  const handleNextSpotlight = useCallback(() => {
    setCurrentSpotlight((prev) => pickNextHomeWord(prev.id));
  }, []);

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
        if (!PRONUNCIATION_STUDIO_ENABLED) return;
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

  const publishedTopicsCount = ABHYASA_TOPIC_IDS.length;

  const completedAbhyasaCount = useMemo(() => {
    if (!profile?.exerciseSummaries) return 0;
    return Object.values(profile.exerciseSummaries).filter((s) => s?.status === 'completed').length;
  }, [profile?.exerciseSummaries]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col shabdafun-canvas text-slate-900 dark:text-[#F8FAFC] mb-tabbar-safe transition-colors">
        {authModalOpen && (
          <Suspense fallback={null}>
            <LearnerAuthModal />
          </Suspense>
        )}
        {isDeveloperAuthenticated && (
          <Suspense fallback={null}>
            <ContextualMediaSheet />
            <RecycleBinModal />
            <BulkAudioUploadModal />
            <OwnerApprovalDashboardModal />
          </Suspense>
        )}
        {(isTemporaryDeveloper || isDeveloperAuthenticated) && (
          <Suspense fallback={null}>
            <TemporaryDeveloperWorkspaceModal />
          </Suspense>
        )}
        <StarConfettiOverlay event={celebration} onDone={() => setCelebration(null)} />
        <AnimatePresence>
          {voiceNotice &&
            activeView !== 'admin-audio' &&
            activeView !== 'wordbook' &&
            activeView !== 'home' && (
            <motion.div
              key="voice-notice-toast"
              role="status"
              aria-live="polite"
              variants={FLOATING_PANEL_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="fixed bottom-[calc(74px+env(safe-area-inset-bottom,0px))] left-3 sm:left-4 z-40 max-w-[calc(100vw-24px)] sm:max-w-sm glass-hud rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-left"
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
              className="fixed bottom-[calc(76px+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-32px)] px-4 py-2.5 rounded-2xl bg-slate-900/85 dark:bg-slate-100/95 border border-white/15 dark:border-slate-900/10 text-white dark:text-slate-900 text-xs sm:text-sm font-bold shadow-lg whitespace-nowrap pointer-events-none"
            >
              Press back again to exit
            </motion.div>
          )}
        </AnimatePresence>

        <Header
          activeView={activeView}
          navLabels={siteConfig?.settings.navLabels}
          onOpenOfflineCenter={() => setOfflineCenterOpen(true)}
          onNavigate={(view) => {
            playPop();
            if (view === 'home') {
              navigateTo(HOME_ROUTE);
            } else if (view === 'arcade') {
              navigateTo({ view: 'arcade' });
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
            className="-mx-3 px-3 sm:-mx-5 sm:px-5 lg:-mx-6 lg:px-6 overflow-x-clip"
            data-transition-mode={transitionMode}
            data-transition-direction={transitionDirection > 0 ? 'forward' : 'backward'}
          >
            <div className="relative min-h-[65vh]">
              <AnimatePresence
                mode="popLayout"
                initial={false}
                custom={{
                  direction: transitionDirection,
                  reduced: Boolean(prefersReducedMotion),
                }}
              >
                <motion.div
                  key={stageKey}
                  ref={stageSurfaceRef}
                  custom={{
                    direction: transitionDirection,
                    reduced: Boolean(prefersReducedMotion),
                  }}
                  variants={STAGE_VARIANTS}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  onAnimationStart={promoteStageGpuLayer}
                  onAnimationComplete={releaseStageGpuLayer}
                  className="w-full origin-top"
                >
          {activeView === 'home' && (() => {
            const siteSettings = siteConfig?.settings;
            const tileMap = new Map(
              (siteSettings?.categoryTiles ?? []).map((t) => [t.id, t]),
            );
            const isTileVisible = (id: 'abhyasa' | 'arcade' | 'wordbook' | 'map' | 'leaderboard') =>
              tileMap.get(id)?.visible ?? true;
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
            <div className="space-y-3 sm:space-y-5">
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

              {/* Compact Cheerful Welcome Hero + Word of the Moment */}
              <section className="grid grid-cols-1 md:grid-cols-12 gap-3.5 sm:gap-4 items-stretch">
                <div className="md:col-span-7 flex flex-col justify-between rounded-[24px] sm:rounded-[28px] border-2 border-blue-200/75 dark:border-blue-500/25 bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFF9EE] dark:from-[#152036] dark:via-[#141F32] dark:to-[#192334] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_5px_0_rgba(29,78,216,0.12),0_18px_36px_-18px_rgba(15,23,42,0.16)] p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-[11px] sm:text-xs font-bold text-[#0F766E] dark:text-teal-300 leading-snug truncate">
                        {siteSettings?.homepageKicker || (
                          <>
                            ShabdaFun <span aria-hidden="true">·</span> Ages 5–14{' '}
                            <span aria-hidden="true">·</span>{' '}
                            <span className="font-devanagari">संस्कृतम्</span>
                          </>
                        )}
                      </p>
                      <h1 className="font-display text-[1.45rem] sm:text-[1.75rem] lg:text-[1.95rem] font-extrabold text-slate-900 dark:text-white leading-[1.18] tracking-tight text-balance">
                        {profile?.nickname ? (
                          <>
                            <span lang="sa" className="font-devanagari text-[#1D4ED8] dark:text-[#60A5FA]">
                              नमस्ते,
                            </span>{' '}
                            <span className="truncate">{profile.nickname}!</span>
                          </>
                        ) : (
                          <span lang="sa" className="font-devanagari">
                            सुस्वागतम्!
                          </span>
                        )}
                      </h1>
                      <p className="text-xs sm:text-[13px] font-medium text-slate-600 dark:text-slate-300 leading-snug">
                        {siteSettings?.homepageHeadline || 'Play, speak, and learn Sanskrit with Manduka.'}
                      </p>
                    </div>

                    {/* Small cheerful animated learning illustration */}
                    <div
                      aria-hidden="true"
                      className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-[#CCFBF1] via-[#FEF9C3] to-[#DBEAFE] dark:from-[#134E4A]/70 dark:via-[#1E3A8A]/60 dark:to-[#1E293B] border-2 border-white/90 dark:border-teal-400/30 shadow-[0_3px_0_rgba(15,118,110,0.2)] flex items-center justify-center shrink-0 sf-gentle-hop"
                    >
                      <MandukaFrog pose="idle" className="w-12 h-11 sm:w-14 sm:h-12" />
                    </div>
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
                        className="group arcade-press w-full inline-flex items-center justify-between gap-2 min-h-[54px] px-4 py-2.5 bg-gradient-to-r from-[#2563EB] via-[#1D4ED8] to-[#0D9488] hover:from-[#1D4ED8] hover:to-[#0F766E] text-white rounded-2xl transition-all cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_4px_0_#1E3A8A,0_12px_22px_-12px_rgba(29,78,216,0.5)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] text-left"
                      >
                        <span className="min-w-0 flex items-center gap-3">
                          <span
                            aria-hidden="true"
                            className="w-9 h-9 rounded-xl bg-white/18 border border-white/25 flex items-center justify-center shrink-0"
                          >
                            <BookOpenCheck className="w-4.5 h-4.5 shrink-0" />
                          </span>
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
                        <ArrowRight className="w-4.5 h-4.5 shrink-0 sf-arrow-nudge" aria-hidden="true" />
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
                          navigateTo({ view: 'arcade' });
                        }}
                        className="group arcade-press w-full inline-flex items-center justify-between gap-2 min-h-[54px] px-4 py-2.5 bg-gradient-to-r from-[#2563EB] via-[#1D4ED8] to-[#0D9488] hover:from-[#1D4ED8] hover:to-[#0F766E] text-white rounded-2xl transition-all cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_4px_0_#1E3A8A,0_12px_22px_-12px_rgba(29,78,216,0.5)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] text-left"
                      >
                        <span className="min-w-0 flex items-center gap-3">
                          <span
                            aria-hidden="true"
                            className="w-9 h-9 rounded-xl bg-white/18 border border-white/25 flex items-center justify-center shrink-0"
                          >
                            <Gamepad2 className="w-4.5 h-4.5 shrink-0" />
                          </span>
                          <span className="min-w-0 flex flex-col">
                            <span className="text-[13px] sm:text-sm font-extrabold leading-tight truncate">
                              Continue Learning · Explore Games
                            </span>
                            <span className="text-[11px] font-medium text-blue-100 leading-tight truncate">
                              {GAME_CATALOG.length} colourful games · Progress synced to your account
                            </span>
                          </span>
                        </span>
                        <ArrowRight className="w-4.5 h-4.5 shrink-0 sf-arrow-nudge" aria-hidden="true" />
                      </button>
                    )}

                    {/* Complete Compact Learner Progress Dashboard inside the existing Home hero panel */}
                    <HomeHeroProgressDashboard
                      isSignedIn={Boolean(firebaseUser)}
                      profile={profile}
                      profileLoading={profileLoading}
                      rewards={rewards}
                      progress={progress}
                      levelInfo={levelInfo}
                      dailyStreak={dailyStreak}
                      onOpenStudyDashboard={() => {
                        navigateTo({ view: 'stars', dashboardSubTab: 'study' });
                      }}
                      onOpenPassport={() => {
                        navigateTo({ view: 'stars', dashboardSubTab: 'passport' });
                      }}
                      onOpenMap={() => {
                        navigateTo({ view: 'map' });
                      }}
                      onOpenRanks={() => {
                        navigateTo({ view: 'leaderboard' });
                      }}
                      onOpenSection={(section) => {
                        navigateTo({
                          view: 'abhyasa',
                          abhyasaSection: section,
                          abhyasaExerciseId: null,
                        });
                      }}
                    />
                  </div>
                </div>

                {/* Word of the Moment Interactive Card with Large Animated Vocabulary Visual */}
                <HomeWordSpotlightCard
                  word={currentSpotlight}
                  isFavorite={progress.favoriteWordIds.includes(currentSpotlight.id)}
                  onToggleFavorite={handleToggleFavorite}
                  onNextWord={handleNextSpotlight}
                />
              </section>

              {/* Compact App Development Notice (सूचना) */}
              <aside
                aria-label="Development Notice"
                className="rounded-2xl border border-amber-200/90 dark:border-amber-500/35 bg-gradient-to-r from-[#FFFBEB] via-[#FFF7ED] to-[#F0F9FF] dark:from-[#2B2113]/85 dark:via-[#261D17]/85 dark:to-[#132234]/85 px-3.5 py-3 sm:px-4 sm:py-3.5 shadow-[0_6px_18px_-12px_rgba(217,119,6,0.28)] flex items-start gap-3"
              >
                <span
                  aria-hidden="true"
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#EA580C] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_2px_0_#B45309] flex items-center justify-center shrink-0 mt-0.5"
                >
                  <Info className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <h2
                    lang="sa"
                    className="font-devanagari text-sm sm:text-[15px] font-extrabold text-[#B45309] dark:text-amber-300 leading-snug"
                  >
                    सूचना
                  </h2>
                  <p className="text-xs sm:text-[13px] font-medium text-slate-700 dark:text-slate-200 leading-relaxed">
                    ShabdaFun is currently under development. Some features may not work as expected, and you may occasionally experience errors. We are working to improve your learning experience. Thank you for your patience!
                  </p>
                </div>
              </aside>

              {/* Guided Daily Learning Path (अद्यतनः पाठः · Today's Path) */}
              {(() => {
                const summaries = Object.values(profile?.exerciseSummaries ?? {});
                const lessonStepDone = summaries.some(
                  (s) =>
                    s?.status === 'completed' &&
                    typeof s.lastAttemptAtIso === 'string' &&
                    s.lastAttemptAtIso.startsWith(todayDateKey),
                );
                const lessonStepLabel = continueTarget
                  ? continueTarget.titleDevanagari
                  : 'Start an Abhyāsa';
                const lessonStepSub = continueTarget
                  ? continueTarget.kind === 'resume_attempt' && continueTarget.nextQuestionNumber
                    ? `Resume Q${continueTarget.nextQuestionNumber}/${continueTarget.totalQuestions ?? 25}`
                    : continueTarget.titleEnglish
                  : `${completedAbhyasaCount}/${publishedTopicsCount} completed`;

                return (
                  <HomeDailyPathCard
                    lessonStepDone={lessonStepDone}
                    lessonStepLabel={lessonStepLabel}
                    lessonStepSub={lessonStepSub}
                    wordsStepDone={wordbookVisitedToday}
                    learnedWordCount={progress.learnedWordIds.length}
                    dailyQuizDone={isDailyDoneToday}
                    dailyStreak={dailyStreak}
                    onStartLesson={() => {
                      if (continueTarget) {
                        const targetSection =
                          findExerciseSection(continueTarget.topicId) ??
                          (continueTarget.section as 1 | 2 | 3 | 4);
                        navigateTo({
                          view: 'abhyasa',
                          abhyasaSection: targetSection,
                          abhyasaExerciseId: continueTarget.topicId,
                        });
                      } else {
                        navigateTo({
                          view: 'abhyasa',
                          abhyasaSection: null,
                          abhyasaExerciseId: null,
                        });
                      }
                    }}
                    onExploreWords={() => {
                      navigateTo({ view: 'wordbook', wordCategory: null });
                    }}
                    onStartDailyQuiz={() => {
                      navigateTo({ view: 'daily', returnToView: 'home' });
                    }}
                  />
                );
              })()}

              {/* Quick Access — Clean 4-Tile Colourful Hub (अभ्यासः, क्रीडाङ्गणम्, शब्दाः, श्रेणीः) */}
              <section aria-label="Quick Access" className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2 px-0.5">
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-relaxed">
                    <span lang="sa" className="sf-sanskrit-title-sm">त्वरित-प्रवेशः</span>
                  </h2>
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Quick access
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {/* 1. अभ्यासः – Practice (Royal Blue) */}
                  {isTileVisible('abhyasa') && (
                    <motion.button
                      type="button"
                      onClick={() => {
                        playPop();
                        navigateTo({ view: 'abhyasa', abhyasaSection: null, abhyasaExerciseId: null });
                      }}
                      whileHover={prefersReducedMotion ? undefined : { y: -3, scale: 1.015 }}
                      whileTap={prefersReducedMotion ? undefined : { y: 2, scale: 0.975 }}
                      transition={ARCADE_TILE_SPRING}
                      className="group text-left rounded-[22px] border-2 border-blue-200/90 dark:border-blue-500/35 bg-gradient-to-b from-[#EFF6FF] to-white dark:from-[#17294A]/80 dark:to-[#151F33] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_0_rgba(29,78,216,0.28)] p-3.5 sm:p-4 flex flex-col items-start gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                    >
                      <span
                        aria-hidden="true"
                        className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_3px_0_#1E3A8A] flex items-center justify-center transition-transform group-hover:-translate-y-0.5"
                      >
                        <BookOpenCheck className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 w-full">
                        <h3 className="text-base font-extrabold leading-snug text-slate-900 dark:text-white truncate">
                          <span lang="sa" className="font-devanagari">
                            {tileMap.get('abhyasa')?.sanskritLabel || 'अभ्यासः'}
                          </span>
                        </h3>
                        <p className="text-[11px] font-semibold text-[#1D4ED8] dark:text-[#60A5FA] tabular-nums truncate">
                          Lessons · {completedAbhyasaCount}/{publishedTopicsCount}
                        </p>
                      </div>
                    </motion.button>
                  )}

                  {/* 2. क्रीडाङ्गणम् – Arcade (Coral Orange) */}
                  {isTileVisible('arcade') && (
                    <motion.button
                      type="button"
                      onClick={() => {
                        playPop();
                        navigateTo({ view: 'arcade' });
                      }}
                      whileHover={prefersReducedMotion ? undefined : { y: -3, scale: 1.015 }}
                      whileTap={prefersReducedMotion ? undefined : { y: 2, scale: 0.975 }}
                      transition={ARCADE_TILE_SPRING}
                      className="group text-left rounded-[22px] border-2 border-orange-200/90 dark:border-orange-500/35 bg-gradient-to-b from-[#FFF7ED] to-white dark:from-[#332016]/80 dark:to-[#1B1D2C] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_0_rgba(234,88,12,0.28)] p-3.5 sm:p-4 flex flex-col items-start gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C]"
                    >
                      <span
                        aria-hidden="true"
                        className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FB923C] to-[#EA580C] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_3px_0_#9A3412] flex items-center justify-center transition-transform group-hover:-translate-y-0.5"
                      >
                        <Gamepad2 className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 w-full">
                        <h3 className="text-base font-extrabold leading-snug text-slate-900 dark:text-white truncate">
                          <span lang="sa" className="font-devanagari">
                            {tileMap.get('arcade')?.sanskritLabel || 'क्रीडाङ्गणम्'}
                          </span>
                        </h3>
                        <p className="text-[11px] font-semibold text-[#C2410C] dark:text-orange-300 tabular-nums truncate">
                          Games · {progress.gamesPlayedIds.length}/{GAME_CATALOG.length}
                        </p>
                      </div>
                    </motion.button>
                  )}

                  {/* 3. शब्दाः – Picture Wordbook (Turquoise) */}
                  {isTileVisible('wordbook') && (
                    <motion.button
                      type="button"
                      onClick={() => {
                        playPop();
                        navigateTo({ view: 'wordbook', wordCategory: null });
                      }}
                      whileHover={prefersReducedMotion ? undefined : { y: -3, scale: 1.015 }}
                      whileTap={prefersReducedMotion ? undefined : { y: 2, scale: 0.975 }}
                      transition={ARCADE_TILE_SPRING}
                      className="group text-left rounded-[22px] border-2 border-teal-200/90 dark:border-teal-500/35 bg-gradient-to-b from-[#F0FDFA] to-white dark:from-[#122E2F]/80 dark:to-[#141F2B] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_0_rgba(15,118,110,0.28)] p-3.5 sm:p-4 flex flex-col items-start gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
                    >
                      <span
                        aria-hidden="true"
                        className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#2DD4BF] to-[#0F766E] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_3px_0_#134E4A] flex items-center justify-center transition-transform group-hover:-translate-y-0.5"
                      >
                        <BookOpen className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 w-full">
                        <h3 className="text-base font-extrabold leading-snug text-slate-900 dark:text-white truncate">
                          <span lang="sa" className="font-devanagari">शब्दाः</span>
                        </h3>
                        <p className="text-[11px] font-semibold text-[#0F766E] dark:text-teal-300 tabular-nums truncate">
                          Words · {SANSKRIT_WORDS.length}
                        </p>
                      </div>
                    </motion.button>
                  )}

                  {/* 4. श्रेणीः – Ranks & Challenges (Soft Purple) */}
                  {isTileVisible('leaderboard') && (
                    <motion.button
                      type="button"
                      onClick={() => {
                        playPop();
                        navigateTo({ view: 'leaderboard' });
                      }}
                      whileHover={prefersReducedMotion ? undefined : { y: -3, scale: 1.015 }}
                      whileTap={prefersReducedMotion ? undefined : { y: 2, scale: 0.975 }}
                      transition={ARCADE_TILE_SPRING}
                      className="group text-left rounded-[22px] border-2 border-violet-200/90 dark:border-violet-500/35 bg-gradient-to-b from-[#F5F3FF] to-white dark:from-[#261D40]/80 dark:to-[#181B2F] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_0_rgba(109,40,217,0.28)] p-3.5 sm:p-4 flex flex-col items-start gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6D28D9]"
                    >
                      <span
                        aria-hidden="true"
                        className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#A78BFA] to-[#6D28D9] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_3px_0_#4C1D95] flex items-center justify-center transition-transform group-hover:-translate-y-0.5"
                      >
                        <Trophy className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 w-full">
                        <h3 className="text-base font-extrabold leading-snug text-slate-900 dark:text-white truncate">
                          <span lang="sa" className="font-devanagari">श्रेणीः</span>
                        </h3>
                        <p className="text-[11px] font-semibold text-[#6D28D9] dark:text-violet-300 tabular-nums truncate">
                          Ranks · {profile?.totalPoints ?? progress.xp} pts
                        </p>
                      </div>
                    </motion.button>
                  )}
                </div>

                {/* Compact single-line Adventure Map shortcut so existing route remains accessible without clutter */}
                {isTileVisible('map') && (
                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      navigateTo({ view: 'map' });
                    }}
                    className="group arcade-press w-full rounded-2xl border border-emerald-200/90 dark:border-emerald-500/30 bg-gradient-to-r from-[#ECFDF5]/90 via-white/85 to-[#FEFCE8]/85 dark:from-[#132C24]/75 dark:via-[#152032]/75 dark:to-[#1F2426]/75 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer hover:border-emerald-300 dark:hover:border-emerald-400/50 transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-8 h-8 rounded-xl bg-[#15803D] text-white flex items-center justify-center shrink-0"
                      >
                        <Compass className="w-4 h-4" />
                      </span>
                      <span className="text-xs sm:text-[13px] font-extrabold text-slate-800 dark:text-slate-100 truncate">
                        <span lang="sa" className="font-devanagari">
                          {tileMap.get('map')?.sanskritLabel || 'साहसमानचित्रम्'}
                        </span>
                        <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                        <span className="font-semibold text-[#15803D] dark:text-emerald-300 tabular-nums">
                          {realmsCompletedCount}/{ADVENTURE_REALMS.length} Realms
                        </span>
                      </span>
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#15803D] dark:text-emerald-300 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </button>
                )}
              </section>

              {/* Visible Install ShabdaFun Mobile App Option (auto-hides once installed) */}
              <PWAInstallButton variant="card" />
            </div>
            );
          })()}

          {/* Dedicated Arcade – Games Hub View */}
          <Suspense fallback={<MobileViewLoader />}>
          {activeView === 'arcade' && (
            <ArcadeHubView
              progress={progress}
              currentQuestGameId={currentQuestGameId}
              dailyStreak={dailyStreak}
              isDailyDoneToday={isDailyDoneToday}
              todayDisplayDate={todayDisplayDate}
              onLaunchGame={(id) => launchGame(id, { returnToView: 'arcade' })}
              onOpenSpeak={() => {
                navigateTo({ view: 'speak', speakWordId: null, returnToView: 'arcade' });
              }}
              onOpenDaily={() => {
                navigateTo({ view: 'daily', returnToView: 'arcade' });
              }}
              onOpenRanks={() => {
                navigateTo({ view: 'leaderboard' });
              }}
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
          {activeView === 'speak' &&
            (PRONUNCIATION_STUDIO_ENABLED ? (
              <PronunciationStudioView
                initialWordId={speakWordId}
                practicedWordIds={progress.practicedPronunciationIds}
                onPronunciationSuccess={handlePronunciationSuccess}
                onPronunciationAttempt={handlePronunciationAttempt}
                onPronunciationResult={handlePronunciationResult}
                onBackHome={navigateBack}
              />
            ) : (
              <PronunciationStudioComingSoon variant="page" onBack={navigateBack} />
            ))}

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
                    <h1 className="text-lg sm:text-2xl font-extrabold leading-relaxed flex flex-wrap items-baseline gap-2">
                      <span lang="sa" className="sf-sanskrit-title">
                        {activeGameMeta.sanskritTitle}
                      </span>
                      <span className="font-display text-xs sm:text-sm font-semibold text-slate-500 dark:text-zinc-400">
                        {activeGameMeta.title}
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
              onPracticeWord={
                PRONUNCIATION_STUDIO_ENABLED
                  ? (wordId) => {
                      navigateTo({ view: 'speak', speakWordId: wordId, returnToView: 'wordbook' });
                    }
                  : undefined
              }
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
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-devanagari text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                      dashboardSubTab === 'study'
                        ? 'bg-white dark:bg-[#182030] text-[#1D4ED8] dark:text-[#60A5FA] shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span lang="sa">मम अध्ययनम्</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={dashboardSubTab === 'passport'}
                    onClick={() => {
                      playPop();
                      navigateTo({ view: 'stars', dashboardSubTab: 'passport' }, { replace: true });
                    }}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-devanagari text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                      dashboardSubTab === 'passport'
                        ? 'bg-white dark:bg-[#182030] text-[#B45309] dark:text-amber-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span lang="sa">छात्रप्रगतिपत्रम्</span>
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
                  onOpenSpeak={
                    PRONUNCIATION_STUDIO_ENABLED
                      ? () => {
                          playPop();
                          navigateTo({ view: 'speak', speakWordId: null, returnToView: 'stars' });
                        }
                      : undefined
                  }
                  onOpenMap={() => {
                    playPop();
                    navigateTo({ view: 'map' });
                  }}
                  onResetProgress={firebaseUser ? undefined : handleResetProgress}
                />
              )}
            </div>
          )}
          </Suspense>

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
                      onClick={openOwnerApprovalDashboard}
                      className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold transition-colors cursor-pointer"
                    >
                      Daily Approval{pendingApprovalCount > 0 ? ` (${pendingApprovalCount})` : ''}
                    </button>
                    <button
                      type="button"
                      onClick={openBulkAudioUploader}
                      className="px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white text-sm font-bold transition-colors cursor-pointer"
                    >
                      Bulk Upload Audio (WAV / ZIP)
                    </button>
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
              ) : isTemporaryDeveloper ? (
                <>
                  <h2 className="text-xl font-extrabold text-indigo-700 dark:text-indigo-300">
                    Temporary Developer Staging Mode
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Signed in as <span className="font-bold text-indigo-700 dark:text-indigo-300">{developerEmail}</span>.
                    You can stage new Sanskrit audio, images, animations, and content proposals in your private staging workspace for owner review.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={openStagingWorkspace}
                      className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition-colors cursor-pointer"
                    >
                      Open Staging Studio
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
                  Owner Mode
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={openOwnerApprovalDashboard}
                  className="min-h-[32px] px-2 rounded-lg font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/60 transition-colors cursor-pointer"
                >
                  Daily Approval{pendingApprovalCount > 0 ? ` (${pendingApprovalCount})` : ''}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={openBulkAudioUploader}
                  className="min-h-[32px] px-2 rounded-lg font-semibold text-[#0F766E] dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/60 transition-colors cursor-pointer"
                >
                  Bulk Audio Upload
                </button>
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
            ) : isTemporaryDeveloper ? (
              <div className="flex items-center gap-2 flex-wrap justify-center">
                <span className="font-bold text-indigo-700 dark:text-indigo-300">
                  Temporary Developer
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={openStagingWorkspace}
                  className="min-h-[32px] px-2 rounded-lg font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 transition-colors cursor-pointer"
                >
                  Staging Studio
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
          {/* PROTECTED CREATOR ATTRIBUTION: Do not remove or modify without explicit permission from Subrahmanya G. */}
          <div className="border-t border-slate-900/[0.05] dark:border-white/[0.06] px-4 sm:px-6 py-3 text-center text-[10.5px] leading-[1.55] font-normal tracking-[0.01em] text-slate-500/85 dark:text-slate-400/75">
            <p>Designed and built by Subrahmanya G</p>
            <p>Course Coordinator</p>
            <p>Mukta Swadhyaya Peetham, CSU</p>
            <p className="mt-1 text-[10px] leading-[1.4] tracking-[0.02em] text-slate-500/70 dark:text-slate-400/60 tabular-nums">
              Version {PUBLIC_APP_VERSION}
            </p>
          </div>
        </footer>
        <PWAUpdateBanner
          deferPopup={
            (activeView === 'abhyasa' && Boolean(abhyasaExerciseId)) ||
            (activeView === 'game' && Boolean(activeGameId)) ||
            activeView === 'daily' ||
            activeView === 'speak'
          }
        />
        <OfflineIndicator onOpenOfflineCenter={() => setOfflineCenterOpen(true)} />
        <OfflineCenterModal
          open={offlineCenterOpen}
          onClose={() => setOfflineCenterOpen(false)}
        />
      </div>
    </MotionConfig>
  );
}
