import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Heart,
  Mic,
  Search,
  Sparkles,
  Wifi,
  X,
} from 'lucide-react';
import {
  SANSKRIT_WORDS,
  type SanskritWord,
  type WordCategory,
} from '../data/sanskritData';
import { getVocabAnimationEntry } from '../data/vocabAnimationManifest';
import {
  loadCachedVocabAnimation,
  useVocabAnimationPlayback,
} from '../utils/vocabAnimationCache';
import {
  playPop,
  speakSanskrit,
  stopActiveSpeech,
} from '../utils/sound';
import {
  beginSwipeGesture,
  computeStackedCardMetrics,
  computeSwipeTransitionDurationMs,
  createIdleSwipeState,
  endSwipeGesture,
  isInteractiveSwipeExclusion,
  updateSwipeGesture,
  type SwipeTrackerState,
} from '../utils/mobileSwipe';
import { InlineWordSuggestions } from './InlineWordSuggestions';
import { AutoFitDevanagariWord, ReferenceWordCard } from './ReferenceWordCard';
import { AnimatedHeartButton, AnimatedSpeakerButton } from './WordCardActionButtons';
import { useDeveloperMode } from '../contexts/DeveloperModeContext';
import { VocabAnimationAuditModal } from './developer/VocabAnimationAuditModal';

interface WordbookViewProps {
  selectedCategory?: WordCategory | null;
  onSelectCategory?: (category: WordCategory | null) => void;
  onBackHome?: () => void;
  learnedWordIds: string[];
  favoriteWordIds?: string[];
  practicedWordIds?: string[];
  onToggleLearned: (wordId: string) => void;
  onToggleFavorite?: (wordId: string) => void;
  onPracticeWord?: (wordId: string) => void;
}

type DeckFilter = 'all' | 'favorites' | WordCategory;
type PeekDirection = 'next' | 'prev';

interface PersistedDeckState {
  filter: DeckFilter;
  wordId: string;
}

interface ExitingCardSnapshot {
  token: number;
  word: SanskritWord;
  direction: 1 | -1; // 1 = gliding left (next), -1 = gliding right (prev)
  startX: number;
  startY: number;
  startRotate: number;
  startOpacity: number;
  durationMs: number;
  stageWidth: number;
}

interface StackSlot {
  word: SanskritWord;
  layer: 'top' | 'behind' | 'third';
}

const DECK_SESSION_STORAGE_KEY = 'shabdafun_wordbook_deck_state_v1';

const DISPLAY_CATEGORY_ORDER: WordCategory[] = [
  'Animals & Birds',
  'Food & Fruits',
  'Plants & Nature',
  'People & Professions',
  'House & Utensils',
  'Colors & Adjectives',
  'Body Parts',
  'Numbers & Fractions',
  'Education & Science',
  'Clothes & Ornaments',
  'Culture, Music & Play',
  'Transport & Space',
  'Tools & Crafts',
  'Plural Words',
  'Actions & Magic',
];

const STACK_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

function readPersistedDeckState(): PersistedDeckState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(DECK_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedDeckState>;
    if (typeof parsed.filter === 'string' && typeof parsed.wordId === 'string') {
      return { filter: parsed.filter as DeckFilter, wordId: parsed.wordId };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writePersistedDeckState(state: PersistedDeckState): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(DECK_SESSION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

/**
 * Outgoing top-card ghost layer that glides smoothly off-stack from its exact
 * release position while the already-mounted underlying card rises into focus.
 */
const ExitingStackedCard: React.FC<{
  snapshot: ExitingCardSnapshot;
  reducedMotion: boolean;
}> = ({ snapshot, reducedMotion }) => {
  const [launched, setLaunched] = useState(false);

  useEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setLaunched(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [snapshot.token]);

  const exitX = reducedMotion
    ? 0
    : snapshot.direction === 1
      ? -Math.round(snapshot.stageWidth * 1.15)
      : Math.round(snapshot.stageWidth * 1.15);
  const exitY = reducedMotion ? 0 : -14;
  const exitRotate = reducedMotion ? 0 : snapshot.direction === 1 ? -9.5 : 9.5;
  const dur = reducedMotion ? 190 : snapshot.durationMs;

  const transform = launched
    ? `translate3d(${exitX}px, ${exitY}px, 0px) rotate(${exitRotate}deg)`
    : `translate3d(${snapshot.startX.toFixed(1)}px, ${snapshot.startY.toFixed(1)}px, 0px) rotate(${snapshot.startRotate.toFixed(2)}deg)`;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-40 will-change-transform"
      style={{
        transform,
        opacity: launched ? 0 : snapshot.startOpacity,
        transition: launched
          ? `transform ${dur}ms ${STACK_EASE}, opacity ${Math.round(dur * 0.88)}ms ${STACK_EASE}`
          : 'none',
      }}
    >
      <ReferenceWordCard word={snapshot.word} stackLayer="exiting" isPreview />
    </div>
  );
};

export const WordbookView: React.FC<WordbookViewProps> = ({
  selectedCategory = null,
  onSelectCategory,
  onBackHome,
  learnedWordIds,
  favoriteWordIds = [],
  practicedWordIds = [],
  onToggleLearned,
  onToggleFavorite,
  onPracticeWord,
}) => {
  const initialSaved = useMemo(() => readPersistedDeckState(), []);

  const [deckFilter, setDeckFilter] = useState<DeckFilter>(() => {
    if (selectedCategory) return selectedCategory;
    if (initialSaved?.filter) return initialSaved.filter;
    return 'all';
  });

  const [activeWordId, setActiveWordId] = useState<string>(() => {
    if (selectedCategory) {
      const firstInCat = SANSKRIT_WORDS.find((w) => w.category === selectedCategory);
      if (firstInCat) return firstInCat.id;
    }
    if (initialSaved?.wordId && SANSKRIT_WORDS.some((w) => w.id === initialSaved.wordId)) {
      return initialSaved.wordId;
    }
    return SANSKRIT_WORDS[0]?.id ?? 'gaja';
  });

  const [peekDirection, setPeekDirection] = useState<PeekDirection>('next');
  const [exitingCard, setExitingCard] = useState<ExitingCardSnapshot | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [showAnimationAudit, setShowAnimationAudit] = useState(false);

  // Direct DOM refs for zero-rerender 60fps stacked-card drag physics
  const swipeStageRef = useRef<HTMLDivElement | null>(null);
  const topCardElRef = useRef<HTMLDivElement | null>(null);
  const behindCardElRef = useRef<HTMLDivElement | null>(null);
  const thirdCardElRef = useRef<HTMLDivElement | null>(null);

  const swipeStateRef = useRef<SwipeTrackerState>(createIdleSwipeState());
  const mouseDraggingRef = useRef<boolean>(false);
  const peekDirRef = useRef<PeekDirection>('next');
  const lastSwipeCommitRef = useRef<number>(0);
  const suppressClickUntilRef = useRef<number>(0);
  const exitTokenRef = useRef<number>(0);
  const exitTimerRef = useRef<number | null>(null);

  const { animationsAllowed, reducedMotion, setPreference } = useVocabAnimationPlayback();
  const { isDeveloperAuthenticated, getItemOverride } = useDeveloperMode();

  const favoriteSet = useMemo(() => new Set(favoriteWordIds), [favoriteWordIds]);
  const learnedSet = useMemo(() => new Set(learnedWordIds), [learnedWordIds]);
  const practicedSet = useMemo(() => new Set(practicedWordIds), [practicedWordIds]);

  // Sync external selectedCategory prop if caller deep-links into a category
  const prevExternalCatRef = useRef<WordCategory | null>(selectedCategory);
  useEffect(() => {
    if (selectedCategory !== prevExternalCatRef.current) {
      prevExternalCatRef.current = selectedCategory;
      if (selectedCategory) {
        setDeckFilter(selectedCategory);
        const firstInCat = SANSKRIT_WORDS.find((w) => w.category === selectedCategory);
        if (firstInCat) {
          setActiveWordId(firstInCat.id);
        }
      }
    }
  }, [selectedCategory]);

  // Active filtered vocabulary deck
  const deckWords = useMemo<SanskritWord[]>(() => {
    if (deckFilter === 'all') return SANSKRIT_WORDS;
    if (deckFilter === 'favorites') {
      return SANSKRIT_WORDS.filter((w) => favoriteSet.has(w.id));
    }
    return SANSKRIT_WORDS.filter((w) => w.category === deckFilter);
  }, [deckFilter, favoriteSet]);

  const currentIndex = useMemo(() => {
    if (deckWords.length === 0) return -1;
    const found = deckWords.findIndex((w) => w.id === activeWordId);
    return found >= 0 ? found : 0;
  }, [deckWords, activeWordId]);

  const currentWord = currentIndex >= 0 ? deckWords[currentIndex] : null;

  // Keep activeWordId synchronized & persist deck position in sessionStorage
  useEffect(() => {
    if (currentWord) {
      if (currentWord.id !== activeWordId) {
        setActiveWordId(currentWord.id);
      }
      writePersistedDeckState({ filter: deckFilter, wordId: currentWord.id });
    }
  }, [currentWord, activeWordId, deckFilter]);

  // Compute the stacked visual cards (top + already-mounted behind + subtle 3rd depth layer)
  // Rendered as siblings keyed by word.id so promoting behind -> top reuses the EXACT DOM node!
  const stackSlots = useMemo<StackSlot[]>(() => {
    if (!currentWord || currentIndex < 0) return [];
    const n = deckWords.length;
    if (n === 1) {
      return [{ word: currentWord, layer: 'top' }];
    }

    const behindIdx =
      peekDirection === 'prev'
        ? (currentIndex - 1 + n) % n
        : (currentIndex + 1) % n;
    const thirdIdx =
      peekDirection === 'prev'
        ? (currentIndex - 2 + n) % n
        : (currentIndex + 2) % n;

    const behindWord = deckWords[behindIdx];
    const thirdWord = n >= 3 ? deckWords[thirdIdx] : null;

    const slots: StackSlot[] = [];
    const seen = new Set<string>();

    // Order back-to-front for natural DOM painting + explicit z-index
    if (thirdWord && thirdWord.id !== currentWord.id && thirdWord.id !== behindWord?.id) {
      slots.push({ word: thirdWord, layer: 'third' });
      seen.add(thirdWord.id);
    }
    if (behindWord && behindWord.id !== currentWord.id && !seen.has(behindWord.id)) {
      slots.push({ word: behindWord, layer: 'behind' });
      seen.add(behindWord.id);
    }
    slots.push({ word: currentWord, layer: 'top' });
    return slots;
  }, [currentWord, currentIndex, deckWords, peekDirection]);

  // Preload ONLY a small window of upcoming & adjacent cards (next, next+1, prev)
  useEffect(() => {
    if (deckWords.length <= 1 || currentIndex < 0) return;
    const n = deckWords.length;
    const windowIndices = new Set<number>([
      (currentIndex + 1) % n,
      (currentIndex + 2) % n,
      (currentIndex - 1 + n) % n,
    ]);

    for (const idx of windowIndices) {
      const item = deckWords[idx];
      if (!item || item.id === currentWord?.id) continue;

      if (animationsAllowed) {
        const entry = getVocabAnimationEntry(item.id);
        if (entry?.status === 'animated' && entry.assetPath) {
          void loadCachedVocabAnimation(entry.assetPath);
        }
      }

      const override = getItemOverride(`word:${item.id}`);
      if (override?.activeVisualMode === 'image' && override.image?.url) {
        const img = new Image();
        img.decoding = 'async';
        img.src = override.image.url;
      } else if (
        animationsAllowed &&
        override?.activeVisualMode === 'animation' &&
        override.animation?.url &&
        !override.animation.mimeType?.startsWith('video/')
      ) {
        void loadCachedVocabAnimation(override.animation.url);
      }
    }
  }, [animationsAllowed, currentIndex, currentWord?.id, deckWords, getItemOverride]);

  // Stop active voice & cleanup exit timer on unmount
  useEffect(() => {
    return () => {
      stopActiveSpeech();
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  /**
   * Applies resting or live-drag GPU transforms directly to the 3 stacked layers
   * without triggering React re-renders during touch/mouse movement.
   */
  const applyStackedDragTransforms = useCallback(
    (offsetX: number, animateReturn: boolean) => {
      const stageWidth = swipeStageRef.current?.clientWidth || 360;
      const metrics = computeStackedCardMetrics(offsetX, stageWidth, reducedMotion);

      const transitionVal = animateReturn
        ? `transform 360ms ${STACK_EASE}, opacity 320ms ${STACK_EASE}`
        : 'none';

      const topEl = topCardElRef.current;
      if (topEl) {
        topEl.style.transition = transitionVal;
        topEl.style.transform =
          offsetX === 0
            ? 'translate3d(0px, 0px, 0px) scale(1)'
            : `translate3d(${offsetX.toFixed(1)}px, ${metrics.topOffsetY.toFixed(1)}px, 0px) rotate(${metrics.topRotateDeg.toFixed(2)}deg)`;
        topEl.style.opacity = offsetX === 0 ? '1' : metrics.topOpacity.toFixed(3);
      }

      const behindEl = behindCardElRef.current;
      if (behindEl) {
        behindEl.style.transition = transitionVal;
        behindEl.style.transform = `translate3d(0px, ${metrics.behindOffsetY.toFixed(1)}px, 0px) scale(${metrics.behindScale.toFixed(4)})`;
        behindEl.style.opacity = metrics.behindOpacity.toFixed(3);
      }

      const thirdEl = thirdCardElRef.current;
      if (thirdEl) {
        thirdEl.style.transition = transitionVal;
        thirdEl.style.transform = `translate3d(0px, ${metrics.thirdOffsetY.toFixed(1)}px, 0px) scale(${metrics.thirdScale.toFixed(4)})`;
        thirdEl.style.opacity = metrics.thirdOpacity.toFixed(3);
      }
    },
    [reducedMotion],
  );

  // Keep CSS transitions armed on live stack layers whenever resting (never interrupt an active drag)
  useEffect(() => {
    if (swipeStateRef.current.active && swipeStateRef.current.axisLock === 'horizontal') {
      return;
    }
    const dur = reducedMotion ? '190ms' : '390ms';
    const easeRule = `transform ${dur} ${STACK_EASE}, opacity ${dur} ${STACK_EASE}`;
    for (const el of [topCardElRef.current, behindCardElRef.current, thirdCardElRef.current]) {
      if (el) {
        el.style.transition = easeRule;
      }
    }
  }, [activeWordId, deckFilter, peekDirection, reducedMotion]);

  const clearExitingCard = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    setExitingCard(null);
  }, []);

  /**
   * Commits a stacked-card transition:
   * - Spawns the outgoing top card at z-40 starting from its current release offset
   *   so it glides naturally off the deck over 350–440ms.
   * - Arms CSS transitions BEFORE React commits the state update so the already-mounted
   *   underlying card smoothly glides from its dragged/resting scale -> 1.0 with zero snap.
   */
  const commitStackedNavigation = useCallback(
    (dir: 1 | -1, releaseOffsetX = 0, releaseVelocityX = 0) => {
      if (deckWords.length <= 1 || currentIndex < 0 || !currentWord) return;
      const n = deckWords.length;
      const targetIdx = ((currentIndex + dir) % n + n) % n;
      const targetWord = deckWords[targetIdx];
      if (!targetWord) return;

      const stageWidth = swipeStageRef.current?.clientWidth || 360;
      const metrics = computeStackedCardMetrics(releaseOffsetX, stageWidth, reducedMotion);
      const remainingDist = Math.max(0, stageWidth * 1.15 - Math.abs(releaseOffsetX));
      const durationMs = computeSwipeTransitionDurationMs(remainingDist, releaseVelocityX);

      // Arm smooth promotion transitions on the underlying DOM nodes BEFORE React updates style props
      const promoteDur = reducedMotion ? 190 : durationMs;
      const promoteTransition = `transform ${promoteDur}ms ${STACK_EASE}, opacity ${promoteDur}ms ${STACK_EASE}`;
      if (behindCardElRef.current) {
        behindCardElRef.current.style.transition = promoteTransition;
      }
      if (thirdCardElRef.current) {
        thirdCardElRef.current.style.transition = promoteTransition;
      }
      if (topCardElRef.current) {
        topCardElRef.current.style.transition = promoteTransition;
      }

      stopActiveSpeech();
      setAudioNotice(null);

      // Spawn smooth outgoing ghost of the dismissed top card
      exitTokenRef.current += 1;
      const token = exitTokenRef.current;
      setExitingCard({
        token,
        word: currentWord,
        direction: dir,
        startX: releaseOffsetX,
        startY: metrics.topOffsetY,
        startRotate: metrics.topRotateDeg,
        startOpacity: releaseOffsetX === 0 ? 1 : metrics.topOpacity,
        durationMs,
        stageWidth,
      });

      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      exitTimerRef.current = window.setTimeout(() => {
        setExitingCard((prev) => (prev?.token === token ? null : prev));
        exitTimerRef.current = null;
      }, (reducedMotion ? 210 : durationMs) + 45);

      // Reset peek direction back to 'next' for the newly active card's resting stack
      peekDirRef.current = 'next';
      setPeekDirection('next');
      setActiveWordId(targetWord.id);
    },
    [currentIndex, currentWord, deckWords, reducedMotion],
  );

  const handleNext = useCallback(() => {
    commitStackedNavigation(1, 0, 0);
  }, [commitStackedNavigation]);

  const handlePrev = useCallback(() => {
    commitStackedNavigation(-1, 0, 0);
  }, [commitStackedNavigation]);

  // Keep latest navigation handlers in refs so native touch listeners attach once cleanly
  const navRef = useRef({
    canNavigate: deckWords.length > 1,
    commitStackedNavigation,
  });
  navRef.current = {
    canNavigate: deckWords.length > 1,
    commitStackedNavigation,
  };

  const hasCurrentWord = Boolean(currentWord);

  // Sync peek direction during drag so dragging right reveals the previous card underneath
  const syncPeekDirection = useCallback((offsetX: number) => {
    const desired: PeekDirection = offsetX > 6 ? 'prev' : 'next';
    if (desired !== peekDirRef.current) {
      peekDirRef.current = desired;
      setPeekDirection(desired);
    }
  }, []);

  // Native Android & iOS touch swipe listener with strict axis locking & smooth 1:1 stack physics
  useEffect(() => {
    const stage = swipeStageRef.current;
    if (!stage || !hasCurrentWord) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || !navRef.current.canNavigate) {
        swipeStateRef.current = createIdleSwipeState();
        applyStackedDragTransforms(0, true);
        return;
      }
      if (isInteractiveSwipeExclusion(e.target)) {
        swipeStateRef.current = createIdleSwipeState();
        return;
      }
      const touch = e.touches[0];
      const stageWidth = stage.clientWidth || 360;
      swipeStateRef.current = beginSwipeGesture(touch.clientX, touch.clientY, Date.now(), stageWidth);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!swipeStateRef.current.active) return;
      if (e.touches.length !== 1) {
        swipeStateRef.current = createIdleSwipeState();
        applyStackedDragTransforms(0, true);
        return;
      }
      const touch = e.touches[0];
      const { nextState, shouldPreventScroll } = updateSwipeGesture(
        swipeStateRef.current,
        touch.clientX,
        touch.clientY,
        Date.now(),
      );
      swipeStateRef.current = nextState;

      if (shouldPreventScroll) {
        if (e.cancelable) {
          e.preventDefault();
        }
        syncPeekDirection(nextState.offsetX);
        applyStackedDragTransforms(nextState.offsetX, false);
      }
    };

    const finishTouch = () => {
      const state = swipeStateRef.current;
      if (!state.active) return;
      const now = Date.now();
      const outcome = endSwipeGesture(
        state,
        now,
        navRef.current.canNavigate,
        lastSwipeCommitRef.current,
      );

      if (state.movedHorizontally) {
        suppressClickUntilRef.current = now + 260;
      }

      const releaseOffset = state.offsetX;
      const releaseVel = state.velocityX;
      swipeStateRef.current = createIdleSwipeState();

      if (outcome === 'next') {
        lastSwipeCommitRef.current = now;
        navRef.current.commitStackedNavigation(1, releaseOffset, releaseVel);
      } else if (outcome === 'prev') {
        lastSwipeCommitRef.current = now;
        navRef.current.commitStackedNavigation(-1, releaseOffset, releaseVel);
      } else {
        peekDirRef.current = 'next';
        setPeekDirection('next');
        applyStackedDragTransforms(0, true);
      }
    };

    const onTouchCancel = () => {
      if (!swipeStateRef.current.active) return;
      swipeStateRef.current = createIdleSwipeState();
      peekDirRef.current = 'next';
      setPeekDirection('next');
      applyStackedDragTransforms(0, true);
    };

    stage.addEventListener('touchstart', onTouchStart, { passive: true });
    // passive: false is required on iOS Safari & Android Chrome so horizontal swipe blocks vertical scroll jitter
    stage.addEventListener('touchmove', onTouchMove, { passive: false });
    stage.addEventListener('touchend', finishTouch, { passive: true });
    stage.addEventListener('touchcancel', onTouchCancel, { passive: true });

    return () => {
      stage.removeEventListener('touchstart', onTouchStart);
      stage.removeEventListener('touchmove', onTouchMove);
      stage.removeEventListener('touchend', finishTouch);
      stage.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [applyStackedDragTransforms, hasCurrentWord, syncPeekDirection]);

  // Desktop mouse drag support (strictly mouse pointers; touch uses the native handlers above)
  const handleMousePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || deckWords.length <= 1) return;
      if (isInteractiveSwipeExclusion(e.target)) return;
      mouseDraggingRef.current = true;
      const stageWidth = swipeStageRef.current?.clientWidth || 360;
      swipeStateRef.current = beginSwipeGesture(e.clientX, e.clientY, Date.now(), stageWidth);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    },
    [deckWords.length],
  );

  const handleMousePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!mouseDraggingRef.current || e.pointerType !== 'mouse') return;
      const { nextState, shouldPreventScroll } = updateSwipeGesture(
        swipeStateRef.current,
        e.clientX,
        e.clientY,
        Date.now(),
      );
      swipeStateRef.current = nextState;
      if (shouldPreventScroll) {
        syncPeekDirection(nextState.offsetX);
        applyStackedDragTransforms(nextState.offsetX, false);
      }
    },
    [applyStackedDragTransforms, syncPeekDirection],
  );

  const handleMousePointerUpOrCancel = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!mouseDraggingRef.current || e.pointerType !== 'mouse') return;
      mouseDraggingRef.current = false;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      const state = swipeStateRef.current;
      const now = Date.now();
      const outcome =
        e.type === 'pointercancel'
          ? 'cancel'
          : endSwipeGesture(state, now, deckWords.length > 1, lastSwipeCommitRef.current);

      if (state.movedHorizontally) {
        suppressClickUntilRef.current = now + 240;
      }

      const releaseOffset = state.offsetX;
      const releaseVel = state.velocityX;
      swipeStateRef.current = createIdleSwipeState();

      if (outcome === 'next') {
        lastSwipeCommitRef.current = now;
        commitStackedNavigation(1, releaseOffset, releaseVel);
      } else if (outcome === 'prev') {
        lastSwipeCommitRef.current = now;
        commitStackedNavigation(-1, releaseOffset, releaseVel);
      } else {
        peekDirRef.current = 'next';
        setPeekDirection('next');
        applyStackedDragTransforms(0, true);
      }
    },
    [applyStackedDragTransforms, commitStackedNavigation, deckWords.length],
  );

  // Desktop keyboard navigation (Left / Right arrows)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showAnimationAudit) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNext, handlePrev, showAnimationAudit]);

  // Select category or filter
  const handleSelectFilter = useCallback(
    (nextFilter: DeckFilter) => {
      playPop();
      stopActiveSpeech();
      setAudioNotice(null);
      clearExitingCard();
      swipeStateRef.current = createIdleSwipeState();
      peekDirRef.current = 'next';
      setPeekDirection('next');
      setDeckFilter(nextFilter);

      if (onSelectCategory) {
        onSelectCategory(
          nextFilter === 'all' || nextFilter === 'favorites' ? null : nextFilter,
        );
      }

      if (nextFilter === 'all') {
        if (!currentWord) {
          setActiveWordId(SANSKRIT_WORDS[0]?.id ?? 'gaja');
        }
      } else if (nextFilter === 'favorites') {
        const favs = SANSKRIT_WORDS.filter((w) => favoriteSet.has(w.id));
        if (favs.length > 0 && !favs.some((w) => w.id === activeWordId)) {
          setActiveWordId(favs[0].id);
        }
      } else {
        const inCat = SANSKRIT_WORDS.filter((w) => w.category === nextFilter);
        if (inCat.length > 0 && !inCat.some((w) => w.id === activeWordId)) {
          setActiveWordId(inCat[0].id);
        }
      }
    },
    [activeWordId, clearExitingCard, currentWord, favoriteSet, onSelectCategory],
  );

  // Jump directly to a word chosen from InlineWordSuggestions
  const handleSelectSuggestedWord = useCallback(
    (word: SanskritWord) => {
      playPop();
      stopActiveSpeech();
      setAudioNotice(null);
      setSearchQuery('');
      setMobileSearchOpen(false);
      clearExitingCard();
      swipeStateRef.current = createIdleSwipeState();
      peekDirRef.current = 'next';
      setPeekDirection('next');

      const inCurrentDeck = deckWords.some((w) => w.id === word.id);
      if (!inCurrentDeck) {
        setDeckFilter('all');
        onSelectCategory?.(null);
      }
      setActiveWordId(word.id);
      speakSanskrit(word.devanagari, word.phonetic, 'sanskrit', undefined, `word:${word.id}`);
    },
    [clearExitingCard, deckWords, onSelectCategory],
  );

  const heartCtxRef = useRef({
    deckFilter,
    favoriteSet,
    deckWords,
    currentIndex,
    onToggleFavorite,
  });
  heartCtxRef.current = {
    deckFilter,
    favoriteSet,
    deckWords,
    currentIndex,
    onToggleFavorite,
  };

  const handleHeartToggle = useCallback((wordId: string) => {
    const ctx = heartCtxRef.current;
    if (ctx.deckFilter === 'favorites' && ctx.favoriteSet.has(wordId) && ctx.deckWords.length > 1) {
      const nextFav = ctx.deckWords[(ctx.currentIndex + 1) % ctx.deckWords.length];
      if (nextFav && nextFav.id !== wordId) {
        setActiveWordId(nextFav.id);
      }
    }
    ctx.onToggleFavorite?.(wordId);
  }, []);

  const handleAudioNotice = useCallback((message: string | null) => {
    setAudioNotice(message);
  }, []);

  const handleVisualTap = useCallback(() => {
    if (Date.now() < suppressClickUntilRef.current) return;
    if (!currentWord) return;
    speakSanskrit(
      currentWord.devanagari,
      currentWord.phonetic,
      'sanskrit',
      undefined,
      `word:${currentWord.id}`,
    );
  }, [currentWord]);

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<WordCategory, number>> = {};
    for (const word of SANSKRIT_WORDS) {
      counts[word.category] = (counts[word.category] ?? 0) + 1;
    }
    return counts;
  }, []);

  const isCurrentLearned = currentWord ? learnedSet.has(currentWord.id) : false;
  const isCurrentPracticed = currentWord ? practicedSet.has(currentWord.id) : false;
  const isCurrentFavorite = currentWord ? favoriteSet.has(currentWord.id) : false;
  const deckProgressPct =
    deckWords.length > 0 && currentIndex >= 0
      ? Math.round(((currentIndex + 1) / deckWords.length) * 100)
      : 0;

  return (
    <section className="w-full max-w-[1060px] mx-auto overflow-x-clip space-y-3 sm:space-y-5 pb-6">
      {/* Editorial Top Header */}
      <header className="space-y-2.5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            {onBackHome && (
              <button
                type="button"
                onClick={() => {
                  playPop();
                  stopActiveSpeech();
                  onBackHome();
                }}
                aria-label="Back to Home"
                className="glass-control inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-2.5 sm:px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0 active:scale-[0.97]"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Home</span>
              </button>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] sm:text-xs font-medium text-[#0F766E] dark:text-teal-300">
                <span lang="sa" className="font-devanagari font-semibold">
                  चित्रपदकोशः
                </span>
                <span aria-hidden="true" className="opacity-45">
                  ·
                </span>
                <span className="tabular-nums text-slate-500 dark:text-slate-400">
                  {learnedWordIds.length} of {SANSKRIT_WORDS.length} learned
                </span>
              </div>
              <h1 className="font-display text-lg sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight truncate">
                Words
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Desktop & Tablet Glass Search Bar */}
            <div className="hidden md:block w-72 lg:w-80">
              <InlineWordSuggestions
                value={searchQuery}
                onChange={setSearchQuery}
                onSelectWord={handleSelectSuggestedWord}
                placeholder="Search Sanskrit or English…"
                ariaLabel="Search and jump to a Sanskrit word"
                className="w-full"
              />
            </div>

            {/* Mobile Search Toggle */}
            <button
              type="button"
              onClick={() => {
                playPop();
                setMobileSearchOpen((prev) => !prev);
              }}
              aria-expanded={mobileSearchOpen}
              aria-label={mobileSearchOpen ? 'Close word search' : 'Search Sanskrit words'}
              className={`md:hidden min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-xl inline-flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                mobileSearchOpen || searchQuery.trim().length > 0
                  ? 'bg-[#0F766E] dark:bg-teal-500 text-white dark:text-slate-950 border border-[#0F766E]'
                  : 'glass-control text-slate-700 dark:text-slate-200'
              }`}
            >
              {mobileSearchOpen ? (
                <X className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
            </button>

            {/* Motion / Data Saver Toggle */}
            {!reducedMotion && (
              <button
                type="button"
                onClick={() => {
                  playPop();
                  setPreference(animationsAllowed ? 'saver' : 'enabled');
                }}
                aria-pressed={!animationsAllowed}
                aria-label={
                  animationsAllowed
                    ? 'Animations on — switch to Data Saver'
                    : 'Data Saver on — enable animations'
                }
                title={
                  animationsAllowed
                    ? 'Animated visuals active. Switch to Data Saver.'
                    : 'Data Saver active. Enable animated visuals.'
                }
                className={`glass-control min-h-[44px] min-w-[44px] px-2.5 sm:px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 ${
                  animationsAllowed
                    ? 'text-[#0F766E] dark:text-teal-300'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {animationsAllowed ? (
                  <>
                    <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">Motion</span>
                  </>
                ) : (
                  <>
                    <Wifi className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">Data Saver</span>
                  </>
                )}
              </button>
            )}

            {/* Developer Audit Button (Strictly authenticated developer only) */}
            {isDeveloperAuthenticated && (
              <button
                type="button"
                onClick={() => setShowAnimationAudit(true)}
                className="glass-control min-h-[44px] min-w-[44px] px-2.5 sm:px-3 py-2 rounded-xl border-amber-400/50 text-amber-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
                title="Developer-only: Audit all vocabulary animations"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Audit</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Expandable Search */}
        {mobileSearchOpen && (
          <div className="md:hidden">
            <InlineWordSuggestions
              value={searchQuery}
              onChange={setSearchQuery}
              onSelectWord={handleSelectSuggestedWord}
              placeholder="Search Sanskrit or English…"
              ariaLabel="Search and jump to a Sanskrit word"
              className="w-full"
            />
          </div>
        )}
      </header>

      {isDeveloperAuthenticated && (
        <VocabAnimationAuditModal
          open={showAnimationAudit}
          onClose={() => setShowAnimationAudit(false)}
        />
      )}

      {/* Refined Translucent Category Navigation Bar (Zero emoji spam, single-line smooth scroll) */}
      <nav
        aria-label="Vocabulary categories"
        className="glass-inset w-full max-w-full rounded-2xl p-1 flex items-center gap-1 overflow-x-auto no-scrollbar"
      >
        <button
          type="button"
          onClick={() => handleSelectFilter('all')}
          aria-pressed={deckFilter === 'all'}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
            deckFilter === 'all'
              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-white/6'
          }`}
        >
          All · {SANSKRIT_WORDS.length}
        </button>

        <button
          type="button"
          onClick={() => handleSelectFilter('favorites')}
          aria-pressed={deckFilter === 'favorites'}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer shrink-0 inline-flex items-center gap-1.5 ${
            deckFilter === 'favorites'
              ? 'bg-rose-600 dark:bg-rose-500 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-300 hover:bg-white/50 dark:hover:bg-white/6'
          }`}
        >
          <Heart
            className={`w-3.5 h-3.5 shrink-0 ${
              deckFilter === 'favorites' || favoriteWordIds.length > 0 ? 'fill-current' : ''
            }`}
            aria-hidden="true"
          />
          <span>Favourites · {favoriteWordIds.length}</span>
        </button>

        <span
          aria-hidden="true"
          className="h-4 w-px bg-slate-900/10 dark:bg-white/12 mx-0.5 shrink-0"
        />

        {DISPLAY_CATEGORY_ORDER.filter((cat) => (categoryCounts[cat] ?? 0) > 0).map((cat) => {
          const isSelected = deckFilter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => handleSelectFilter(cat)}
              aria-pressed={isSelected}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                isSelected
                  ? 'bg-[#0F766E] dark:bg-teal-500 text-white dark:text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-white/6'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </nav>

      {/* Main Editorial Workspace */}
      {!currentWord ? (
        <div className="glass-panel w-full max-w-[440px] mx-auto rounded-[28px] p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/10 dark:bg-rose-400/15 flex items-center justify-center text-rose-600 dark:text-rose-400">
            <Heart className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              No saved favourites yet
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Tap the heart beside any Sanskrit word to build your personal study deck.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleSelectFilter('all')}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D655E] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-sm font-semibold cursor-pointer transition-colors"
          >
            Browse All Words
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-[minmax(300px,360px)_1fr] lg:grid-cols-[minmax(380px,436px)_1fr] gap-5 md:gap-7 lg:gap-10 items-start">
          {/* LEFT / TOP COLUMN: Natural Stacked-Card Image Deck + Quiet Deck Controls */}
          <div className="w-full flex flex-col items-center gap-3.5 sm:gap-4">
            {/* Stacked Image Stage — NO slide-in carousel! Next card is already behind the top card */}
            <div
              ref={swipeStageRef}
              onPointerDown={handleMousePointerDown}
              onPointerMove={handleMousePointerMove}
              onPointerUp={handleMousePointerUpOrCancel}
              onPointerCancel={handleMousePointerUpOrCancel}
              data-testid="words-stacked-deck"
              className={`words-deck-stage relative w-full max-w-[344px] sm:max-w-[384px] md:max-w-full pb-6 touch-pan-y select-none ${
                deckWords.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
            >
              <div className="relative w-full aspect-[1/0.95] sm:aspect-square">
                {/* Live Stacked Cards (keyed strictly by word.id so behind -> top promotes seamlessly) */}
                {stackSlots.map((slot) => {
                  const isTop = slot.layer === 'top';
                  const isBehind = slot.layer === 'behind';

                  const zClass = isTop ? 'z-30' : isBehind ? 'z-20' : 'z-10';
                  const initialTransform = isTop
                    ? 'translate3d(0px, 0px, 0px) scale(1)'
                    : isBehind
                      ? 'translate3d(0px, 12px, 0px) scale(0.945)'
                      : 'translate3d(0px, 22px, 0px) scale(0.892)';
                  const initialOpacity = isTop ? 1 : isBehind ? 0.8 : 0.44;

                  return (
                    <div
                      key={slot.word.id}
                      ref={
                        isTop
                          ? topCardElRef
                          : isBehind
                            ? behindCardElRef
                            : thirdCardElRef
                      }
                      data-stack-layer={slot.layer}
                      data-word-id={slot.word.id}
                      className={`absolute inset-0 ${zClass} will-change-transform ${
                        !isTop ? 'pointer-events-none' : ''
                      }`}
                      style={{
                        transform: initialTransform,
                        opacity: initialOpacity,
                      }}
                    >
                      <ReferenceWordCard
                        word={slot.word}
                        stackLayer={slot.layer}
                        isPreview={!isTop}
                        isDeveloperAuthenticated={isDeveloperAuthenticated}
                        onVisualTap={isTop ? handleVisualTap : undefined}
                      />
                    </div>
                  );
                })}

                {/* Outgoing Top Card Ghost (glides cleanly away while underlying card rises in place) */}
                {exitingCard && (
                  <ExitingStackedCard
                    key={exitingCard.token}
                    snapshot={exitingCard}
                    reducedMotion={reducedMotion}
                  />
                )}
              </div>
            </div>

            {/* Quiet Navigation & Progress Strip */}
            <div className="w-full max-w-[344px] sm:max-w-[384px] md:max-w-full flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handlePrev}
                disabled={deckWords.length <= 1}
                aria-label="Previous word"
                title="Previous word (Left arrow)"
                className="glass-control min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-[#0F766E] dark:hover:text-teal-300 active:scale-[0.96] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div className="flex-1 min-w-0 flex flex-col items-center gap-1.5 px-2">
                <div className="w-full max-w-[168px] h-1 rounded-full bg-slate-900/10 dark:bg-white/12 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0F766E] dark:bg-teal-400 transition-[width] duration-300 ease-out"
                    style={{ width: `${deckProgressPct}%` }}
                  />
                </div>
                <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>
                    {currentIndex + 1} / {deckWords.length}
                  </span>
                  <span aria-hidden="true" className="opacity-45">
                    ·
                  </span>
                  <span className="truncate">Swipe card</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleNext}
                disabled={deckWords.length <= 1}
                aria-label="Next word"
                title="Next word (Right arrow)"
                className="glass-control min-w-[44px] min-h-[44px] w-11 h-11 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-[#0F766E] dark:hover:text-teal-300 active:scale-[0.96] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* RIGHT / BOTTOM COLUMN: Editorial ~50% Glass Sanskrit Reading & Learning Panel */}
          <div className="glass-panel w-full rounded-[24px] sm:rounded-[28px] p-5 sm:p-7 lg:p-8 flex flex-col gap-5">
            {/* Quiet Editorial Category & Grammatical Number Metadata */}
            <div className="hidden md:flex items-center justify-between gap-3 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{currentWord.category}</span>
              <span lang="sa" className="font-devanagari text-slate-500 dark:text-slate-400">
                {currentWord.vachana === 'bahuvachana' ? 'बहुवचनम् · Plural' : 'एकवचनम् · Singular'}
              </span>
            </div>

            {/* Primary Focus: Crisp Complete Devanagari Sanskrit Word + Audio & Favourite Controls */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <AutoFitDevanagariWord
                  text={currentWord.devanagari}
                  maxFontPx={48}
                  align="left"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <AnimatedSpeakerButton
                  wordId={currentWord.id}
                  devanagari={currentWord.devanagari}
                  phonetic={currentWord.phonetic}
                  onAudioNotice={handleAudioNotice}
                  size="lg"
                />
                <AnimatedHeartButton
                  wordId={currentWord.id}
                  wordLabel={currentWord.devanagari}
                  isFavorite={isCurrentFavorite}
                  onToggleFavorite={handleHeartToggle}
                  size="lg"
                />
              </div>
            </div>

            {/* Calm Audio Status Notice (Only if an audio file is pending) */}
            {audioNotice && (
              <p
                role="status"
                className="text-xs font-medium text-amber-800 dark:text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3.5 py-2"
              >
                {audioNotice}
              </p>
            )}

            {/* Hairline Divider */}
            <div className="h-px w-full bg-slate-900/[0.08] dark:bg-white/[0.09]" />

            {/* Core Reading Grid: Meaning & Pronunciation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-slate-500 dark:text-slate-400">
                  Meaning
                </p>
                <p className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50 leading-snug">
                  {currentWord.english}
                </p>
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-slate-500 dark:text-slate-400">
                  Pronunciation
                </p>
                <p className="text-sm sm:text-[15px] font-semibold text-[#0F766E] dark:text-teal-300 leading-snug">
                  {currentWord.phonetic}
                </p>
                {currentWord.iast && (
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {currentWord.iast}
                  </p>
                )}
              </div>
            </div>

            {/* Mobile Details Expander Trigger (Desktop/Tablet always shows full details cleanly) */}
            <button
              type="button"
              onClick={() => {
                playPop();
                setMobileDetailsOpen((prev) => !prev);
              }}
              aria-expanded={mobileDetailsOpen}
              className="md:hidden -mx-1 px-2 py-2 min-h-[44px] rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-white/45 dark:hover:bg-white/5 flex items-center justify-between transition-colors cursor-pointer"
            >
              <span>
                {mobileDetailsOpen ? 'Hide syllables & practice' : 'Syllables, note & practice'}
              </span>
              {mobileDetailsOpen ? (
                <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
            </button>

            {/* Syllables, Learning Note & Study Actions */}
            <div
              className={`${
                mobileDetailsOpen ? 'flex' : 'hidden md:flex'
              } flex-col gap-4`}
            >
              {currentWord.syllables.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-slate-500 dark:text-slate-400">
                    Syllables
                  </p>
                  <div className="flex items-baseline flex-wrap gap-x-2 gap-y-1">
                    {currentWord.syllables.map((syl, idx) => (
                      <React.Fragment key={`${currentWord.id}-syl-${idx}`}>
                        {idx > 0 && (
                          <span
                            aria-hidden="true"
                            className="text-slate-400 dark:text-slate-500 text-xs"
                          >
                            ·
                          </span>
                        )}
                        <span className="inline-flex items-baseline gap-1">
                          <span
                            lang="sa"
                            className="font-devanagari text-base font-bold text-slate-900 dark:text-slate-100"
                          >
                            {syl.dev}
                          </span>
                          {syl.rom && (
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              ({syl.rom})
                            </span>
                          )}
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}

              {currentWord.funFact && (
                <div className="rounded-2xl bg-white/45 dark:bg-slate-900/35 border border-slate-900/[0.06] dark:border-white/[0.08] px-4 py-3 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-slate-500 dark:text-slate-400">
                    Word Note
                  </p>
                  <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                    {currentWord.funFact}
                  </p>
                </div>
              )}

              {/* Bottom Study Action Row */}
              <div className="pt-2 border-t border-slate-900/[0.07] dark:border-white/[0.08] flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    playPop();
                    onToggleLearned(currentWord.id);
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all cursor-pointer active:scale-[0.98] ${
                    isCurrentLearned
                      ? 'bg-emerald-600/12 dark:bg-emerald-400/15 text-[#15803D] dark:text-emerald-300 border border-emerald-600/25 dark:border-emerald-400/30'
                      : 'glass-control text-slate-700 dark:text-slate-200 hover:text-[#0F766E] dark:hover:text-teal-300'
                  }`}
                >
                  {isCurrentLearned ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Learned</span>
                    </>
                  ) : (
                    <>
                      <Circle className="w-4 h-4 shrink-0" />
                      <span>Mark Learned</span>
                    </>
                  )}
                </button>

                {onPracticeWord && (
                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      stopActiveSpeech();
                      onPracticeWord(currentWord.id);
                    }}
                    className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all cursor-pointer active:scale-[0.98] ${
                      isCurrentPracticed
                        ? 'bg-emerald-600/12 dark:bg-emerald-400/15 text-[#15803D] dark:text-emerald-300 border border-emerald-600/25 dark:border-emerald-400/30'
                        : 'glass-control text-slate-800 dark:text-slate-100 hover:border-[#0F766E]/40 hover:text-[#0F766E] dark:hover:text-teal-300'
                    }`}
                  >
                    <Mic className="w-4 h-4 shrink-0" />
                    <span>{isCurrentPracticed ? 'Practice Again' : 'Practice Speaking'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
