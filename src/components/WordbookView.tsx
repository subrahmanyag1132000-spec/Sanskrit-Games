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
import { NUMBER_RANGE_BUCKETS } from '../data/sanskritNumbersData';
import { getVocabAnimationAssetPath } from '../data/vocabAnimationPaths';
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
  createIdleSwipeState,
  endSwipeGesture,
  isInteractiveSwipeExclusion,
  updateSwipeGesture,
  type SwipeTrackerState,
} from '../utils/mobileSwipe';
import { InlineWordSuggestions } from './InlineWordSuggestions';
import { AutoFitDevanagariWord } from './ReferenceWordCard';
import { WordVisual } from './WordVisual';
import { AnimatedHeartButton, AnimatedSpeakerButton } from './WordCardActionButtons';
import { useDeveloperMode } from '../contexts/DeveloperModeContext';
import { DeveloperEditTrigger } from './developer/DeveloperEditTrigger';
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

interface PersistedDeckState {
  filter: DeckFilter;
  wordId: string;
}

const DECK_SESSION_STORAGE_KEY = 'shabdafun_wordbook_deck_state_v1';
const SWIPE_GUIDANCE_IDLE_MS = 5000;
const SWIPE_DEMO_DURATION_MS = 2050;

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
  'Kriyapadani',
  'Actions & Magic',
];

const WORD_CATEGORY_SANSKRIT: Record<WordCategory, string> = {
  'Animals & Birds': 'पशवः पक्षिणश्च',
  'Food & Fruits': 'खाद्यानि फलानि च',
  'Plants & Nature': 'वृक्षाः प्रकृतिश्च',
  'People & Professions': 'जनाः वृत्तयश्च',
  'House & Utensils': 'गृहं पात्राणि च',
  'Colors & Adjectives': 'वर्णाः विशेषणानि च',
  'Body Parts': 'शरीराङ्गानि',
  'Numbers & Fractions': 'सङ्ख्याः',
  'Education & Science': 'शिक्षा विज्ञानं च',
  'Clothes & Ornaments': 'वस्त्राणि आभूषणानि च',
  'Culture, Music & Play': 'संस्कृतिः सङ्गीतं क्रीडा च',
  'Transport & Space': 'वाहनानि अन्तरिक्षं च',
  'Tools & Crafts': 'उपकरणानि शिल्पानि च',
  'Plural Words': 'बहुवचनपदानि',
  'Kriyapadani': 'क्रियापदानि',
  'Actions & Magic': 'क्रियाः चमत्कारश्च',
};

const SLIDE_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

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

  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [showAnimationAudit, setShowAnimationAudit] = useState(false);
  // Track which displayed word key currently has guidance visible so old timers never leak across words
  const [guidanceWordKey, setGuidanceWordKey] = useState<string | null>(null);
  const [guidanceDemoActive, setGuidanceDemoActive] = useState<boolean>(false);

  // Direct DOM refs for zero-rerender 60fps single-card swipe & slide physics
  const swipeStageRef = useRef<HTMLDivElement | null>(null);
  const activeCardElRef = useRef<HTMLElement | null>(null);

  const swipeStateRef = useRef<SwipeTrackerState>(createIdleSwipeState());
  const mouseDraggingRef = useRef<boolean>(false);
  const wheelAccumRef = useRef<number>(0);
  const wheelResetTimerRef = useRef<number | null>(null);
  const wheelLockUntilRef = useRef<number>(0);
  const lastSwipeCommitRef = useRef<number>(0);
  const suppressClickUntilRef = useRef<number>(0);
  const slideOutTimerRef = useRef<number | null>(null);
  const slideInRafRef = useRef<number | null>(null);
  const idleGuidanceTimerRef = useRef<number | null>(null);
  const guidanceDemoEndTimerRef = useRef<number | null>(null);
  const guidanceGenRef = useRef<number>(0);
  const lastNavCommitRef = useRef<number>(0);
  const transitioningRef = useRef<boolean>(false);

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

  // Lazy-preload ONLY the immediate adjacent words (next and prev) to stay fast on slow networks
  useEffect(() => {
    if (deckWords.length <= 1 || currentIndex < 0) return;
    const neighborIndices: number[] = [];
    if (currentIndex + 1 < deckWords.length) neighborIndices.push(currentIndex + 1);
    if (currentIndex - 1 >= 0) neighborIndices.push(currentIndex - 1);

    for (const idx of neighborIndices) {
      const item = deckWords[idx];
      if (!item || item.id === currentWord?.id) continue;

      if (animationsAllowed) {
        const assetPath = getVocabAnimationAssetPath(item.id);
        if (assetPath) {
          void loadCachedVocabAnimation(assetPath);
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

  const clearIdleGuidanceTimers = useCallback(() => {
    if (idleGuidanceTimerRef.current !== null) {
      window.clearTimeout(idleGuidanceTimerRef.current);
      idleGuidanceTimerRef.current = null;
    }
    if (guidanceDemoEndTimerRef.current !== null) {
      window.clearTimeout(guidanceDemoEndTimerRef.current);
      guidanceDemoEndTimerRef.current = null;
    }
  }, []);

  // Stop only the currently running demonstration animation immediately on interaction,
  // without disabling the 5-second countdown for future words (or before it fires on this word).
  const stopGuidanceDemo = useCallback(() => {
    if (guidanceDemoEndTimerRef.current !== null) {
      window.clearTimeout(guidanceDemoEndTimerRef.current);
      guidanceDemoEndTimerRef.current = null;
    }
    setGuidanceDemoActive(false);
  }, []);

  // Reset guidance & cancel any pending timer immediately (used on word transitions & unmount)
  const resetSwipeGuidance = useCallback(() => {
    guidanceGenRef.current += 1;
    clearIdleGuidanceTimers();
    setGuidanceWordKey(null);
    setGuidanceDemoActive(false);
  }, [clearIdleGuidanceTimers]);

  // Cleanup timers & active speech on unmount
  useEffect(() => {
    return () => {
      guidanceGenRef.current += 1;
      stopActiveSpeech();
      clearIdleGuidanceTimers();
      if (slideOutTimerRef.current !== null) window.clearTimeout(slideOutTimerRef.current);
      if (slideInRafRef.current !== null) window.cancelAnimationFrame(slideInRafRef.current);
      if (wheelResetTimerRef.current !== null) window.clearTimeout(wheelResetTimerRef.current);
    };
  }, [clearIdleGuidanceTimers]);

  const canGoPrev = currentIndex > 0;
  const canGoNext = currentIndex >= 0 && currentIndex < deckWords.length - 1;
  const currentWordKey = currentWord ? `${deckFilter}:${currentWord.id}:${currentIndex}` : null;
  const showIdleGuidance = Boolean(currentWordKey && guidanceWordKey === currentWordKey);

  // Fresh 5-second timer for EVERY newly displayed word.
  // Clears immediately on word change or unmount and guards with a generation token
  // so stale timers can never trigger guidance on a different word.
  useEffect(() => {
    guidanceGenRef.current += 1;
    const gen = guidanceGenRef.current;
    clearIdleGuidanceTimers();
    setGuidanceWordKey(null);
    setGuidanceDemoActive(false);

    if (!currentWordKey || deckWords.length <= 1 || showAnimationAudit) {
      return;
    }

    idleGuidanceTimerRef.current = window.setTimeout(() => {
      idleGuidanceTimerRef.current = null;
      if (guidanceGenRef.current !== gen) return;

      setGuidanceWordKey(currentWordKey);

      if (!reducedMotion) {
        setGuidanceDemoActive(true);
        guidanceDemoEndTimerRef.current = window.setTimeout(() => {
          guidanceDemoEndTimerRef.current = null;
          if (guidanceGenRef.current !== gen) return;
          setGuidanceDemoActive(false);
        }, SWIPE_DEMO_DURATION_MS);
      }
    }, SWIPE_GUIDANCE_IDLE_MS);

    return () => {
      guidanceGenRef.current += 1;
      clearIdleGuidanceTimers();
    };
  }, [
    clearIdleGuidanceTimers,
    currentWordKey,
    deckWords.length,
    reducedMotion,
    showAnimationAudit,
  ]);

  /**
   * Direct DOM transform for the single active card during live drag or snap-back.
   * Applies soft rubber-band resistance at deck boundaries (first/last word).
   */
  const applyCardDragTransform = useCallback(
    (rawOffsetX: number, animateReturn: boolean) => {
      const cardEl = activeCardElRef.current;
      if (!cardEl) return;

      let offsetX = rawOffsetX;
      if (!animateReturn) {
        if ((offsetX > 0 && !canGoPrev) || (offsetX < 0 && !canGoNext)) {
          offsetX = rawOffsetX * 0.22;
        }
      }

      const stageWidth = swipeStageRef.current?.clientWidth || 420;
      const ratio = Math.min(1, Math.abs(offsetX) / stageWidth);
      const rotateDeg = reducedMotion ? 0 : Math.max(-4.5, Math.min(4.5, (offsetX / stageWidth) * 6.5));
      const opacity = offsetX === 0 ? 1 : Math.max(0.76, 1 - ratio * 0.22);

      cardEl.style.animation = 'none';
      cardEl.style.transition = animateReturn
        ? `transform ${reducedMotion ? 160 : 280}ms ${SLIDE_EASE}, opacity ${reducedMotion ? 160 : 240}ms ${SLIDE_EASE}`
        : 'none';
      cardEl.style.transform =
        offsetX === 0
          ? 'translate3d(0px, 0px, 0px) rotate(0deg)'
          : `translate3d(${offsetX.toFixed(1)}px, 0px, 0px) rotate(${rotateDeg.toFixed(2)}deg)`;
      cardEl.style.opacity = opacity.toFixed(3);
    },
    [canGoNext, canGoPrev, reducedMotion],
  );

  /**
   * Unified single-card navigation handler shared by swipe left/right, mouse drag,
   * trackpad, keyboard arrows, and Previous (पूर्वपदम्) / Next (अग्रिमपदम्) buttons.
   * Prevents duplicate navigation from a single gesture and never wraps past deck ends.
   */
  const navigateWord = useCallback(
    (dir: 1 | -1) => {
      const now = Date.now();
      if (transitioningRef.current || currentIndex < 0 || now - lastNavCommitRef.current < 160) {
        return;
      }
      const targetIdx = currentIndex + dir;
      if (targetIdx < 0 || targetIdx >= deckWords.length) {
        applyCardDragTransform(0, true);
        return;
      }

      const targetWord = deckWords[targetIdx];
      if (!targetWord) return;

      lastNavCommitRef.current = now;
      resetSwipeGuidance();
      stopActiveSpeech();
      transitioningRef.current = true;

      const cardEl = activeCardElRef.current;
      const slideOutMs = reducedMotion ? 90 : 140;
      const slideInMs = reducedMotion ? 150 : 260;
      const exitX = reducedMotion ? 0 : dir === 1 ? -46 : 46;
      const enterX = reducedMotion ? 0 : dir === 1 ? 42 : -42;

      if (cardEl) {
        cardEl.style.animation = 'none';
        cardEl.style.transition = `transform ${slideOutMs}ms ${SLIDE_EASE}, opacity ${slideOutMs}ms ${SLIDE_EASE}`;
        cardEl.style.transform = `translate3d(${exitX}px, 0px, 0px) rotate(${reducedMotion ? 0 : dir === 1 ? -1.4 : 1.4}deg)`;
        cardEl.style.opacity = '0';
      }

      if (slideOutTimerRef.current !== null) window.clearTimeout(slideOutTimerRef.current);
      slideOutTimerRef.current = window.setTimeout(() => {
        setActiveWordId(targetWord.id);
        slideOutTimerRef.current = null;

        // Place incoming single card slightly offset and glide smoothly into rest position
        const nextCard = activeCardElRef.current;
        if (nextCard) {
          nextCard.style.animation = '';
          nextCard.style.transition = 'none';
          nextCard.style.transform = `translate3d(${enterX}px, 0px, 0px) rotate(0deg)`;
          nextCard.style.opacity = '0';
        }

        if (slideInRafRef.current !== null) window.cancelAnimationFrame(slideInRafRef.current);
        slideInRafRef.current = window.requestAnimationFrame(() => {
          slideInRafRef.current = window.requestAnimationFrame(() => {
            const el = activeCardElRef.current;
            if (el) {
              el.style.transition = `transform ${slideInMs}ms ${SLIDE_EASE}, opacity ${slideInMs}ms ${SLIDE_EASE}`;
              el.style.transform = 'translate3d(0px, 0px, 0px) rotate(0deg)';
              el.style.opacity = '1';
            }
            transitioningRef.current = false;
            slideInRafRef.current = null;
          });
        });
      }, slideOutMs);
    },
    [
      applyCardDragTransform,
      currentIndex,
      deckWords,
      reducedMotion,
      resetSwipeGuidance,
    ],
  );

  const handleNext = useCallback(() => {
    playPop();
    navigateWord(1);
  }, [navigateWord]);

  const handlePrev = useCallback(() => {
    playPop();
    navigateWord(-1);
  }, [navigateWord]);

  // Keep latest navigation handlers in refs so native touch listeners attach once cleanly
  const navRef = useRef({
    canGoPrev,
    canGoNext,
    canSwipe: deckWords.length > 1,
    navigateWord,
  });
  navRef.current = {
    canGoPrev,
    canGoNext,
    canSwipe: deckWords.length > 1,
    navigateWord,
  };

  const hasCurrentWord = Boolean(currentWord);

  // Native Android & iOS touch swipe listener with strict horizontal axis locking
  useEffect(() => {
    const stage = swipeStageRef.current;
    if (!stage || !hasCurrentWord) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || !navRef.current.canSwipe) {
        swipeStateRef.current = createIdleSwipeState();
        applyCardDragTransform(0, true);
        return;
      }
      stopGuidanceDemo();
      if (isInteractiveSwipeExclusion(e.target)) {
        swipeStateRef.current = createIdleSwipeState();
        return;
      }
      const touch = e.touches[0];
      const stageWidth = stage.clientWidth || 420;
      swipeStateRef.current = beginSwipeGesture(touch.clientX, touch.clientY, Date.now(), stageWidth);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!swipeStateRef.current.active) return;
      if (e.touches.length !== 1) {
        swipeStateRef.current = createIdleSwipeState();
        applyCardDragTransform(0, true);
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
        applyCardDragTransform(nextState.offsetX, false);
      }
    };

    const finishTouch = () => {
      const state = swipeStateRef.current;
      if (!state.active) return;
      const now = Date.now();
      const outcome = endSwipeGesture(
        state,
        now,
        navRef.current.canSwipe,
        lastSwipeCommitRef.current,
      );

      if (state.movedHorizontally) {
        suppressClickUntilRef.current = now + 260;
      }

      swipeStateRef.current = createIdleSwipeState();

      if (outcome === 'next' && navRef.current.canGoNext) {
        lastSwipeCommitRef.current = now;
        navRef.current.navigateWord(1);
      } else if (outcome === 'prev' && navRef.current.canGoPrev) {
        lastSwipeCommitRef.current = now;
        navRef.current.navigateWord(-1);
      } else {
        applyCardDragTransform(0, true);
      }
    };

    const onTouchCancel = () => {
      if (!swipeStateRef.current.active) return;
      swipeStateRef.current = createIdleSwipeState();
      applyCardDragTransform(0, true);
    };

    stage.addEventListener('touchstart', onTouchStart, { passive: true });
    // passive: false prevents vertical page scrolling while the learner swipes horizontally
    stage.addEventListener('touchmove', onTouchMove, { passive: false });
    stage.addEventListener('touchend', finishTouch, { passive: true });
    stage.addEventListener('touchcancel', onTouchCancel, { passive: true });

    return () => {
      stage.removeEventListener('touchstart', onTouchStart);
      stage.removeEventListener('touchmove', onTouchMove);
      stage.removeEventListener('touchend', finishTouch);
      stage.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [applyCardDragTransform, hasCurrentWord, stopGuidanceDemo]);

  // Desktop mouse drag support (touch uses the native handlers above)
  const handleMousePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || deckWords.length <= 1) return;
      stopGuidanceDemo();
      if (isInteractiveSwipeExclusion(e.target)) return;
      mouseDraggingRef.current = true;
      const stageWidth = swipeStageRef.current?.clientWidth || 420;
      swipeStateRef.current = beginSwipeGesture(e.clientX, e.clientY, Date.now(), stageWidth);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    },
    [deckWords.length, stopGuidanceDemo],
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
        applyCardDragTransform(nextState.offsetX, false);
      }
    },
    [applyCardDragTransform],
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

      swipeStateRef.current = createIdleSwipeState();

      if (outcome === 'next' && canGoNext) {
        lastSwipeCommitRef.current = now;
        navigateWord(1);
      } else if (outcome === 'prev' && canGoPrev) {
        lastSwipeCommitRef.current = now;
        navigateWord(-1);
      } else {
        applyCardDragTransform(0, true);
      }
    },
    [applyCardDragTransform, canGoNext, canGoPrev, deckWords.length, navigateWord],
  );

  // Trackpad two-finger horizontal swipe navigation
  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (deckWords.length <= 1) return;
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.25) return;
      stopGuidanceDemo();
      const now = Date.now();
      if (now < wheelLockUntilRef.current) return;

      wheelAccumRef.current += e.deltaX;
      if (wheelResetTimerRef.current !== null) window.clearTimeout(wheelResetTimerRef.current);
      wheelResetTimerRef.current = window.setTimeout(() => {
        wheelAccumRef.current = 0;
        wheelResetTimerRef.current = null;
      }, 180);

      if (wheelAccumRef.current >= 58 && canGoNext) {
        wheelAccumRef.current = 0;
        wheelLockUntilRef.current = now + 420;
        navigateWord(1);
      } else if (wheelAccumRef.current <= -58 && canGoPrev) {
        wheelAccumRef.current = 0;
        wheelLockUntilRef.current = now + 420;
        navigateWord(-1);
      }
    },
    [canGoNext, canGoPrev, deckWords.length, navigateWord, stopGuidanceDemo],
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
      if (e.key === 'ArrowRight' && canGoNext) {
        e.preventDefault();
        navigateWord(1);
      } else if (e.key === 'ArrowLeft' && canGoPrev) {
        e.preventDefault();
        navigateWord(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canGoNext, canGoPrev, navigateWord, showAnimationAudit]);

  // Select category or filter
  const handleSelectFilter = useCallback(
    (nextFilter: DeckFilter) => {
      playPop();
      stopActiveSpeech();
      swipeStateRef.current = createIdleSwipeState();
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
    [activeWordId, currentWord, favoriteSet, onSelectCategory],
  );

  // Jump directly to a word chosen from InlineWordSuggestions
  const handleSelectSuggestedWord = useCallback(
    (word: SanskritWord) => {
      playPop();
      stopActiveSpeech();
      setSearchQuery('');
      setMobileSearchOpen(false);
      swipeStateRef.current = createIdleSwipeState();

      const inCurrentDeck = deckWords.some((w) => w.id === word.id);
      if (!inCurrentDeck) {
        setDeckFilter('all');
        onSelectCategory?.(null);
      }
      setActiveWordId(word.id);
      speakSanskrit(word.devanagari, word.phonetic, 'sanskrit', undefined, `word:${word.id}`);
    },
    [deckWords, onSelectCategory],
  );

  // Jump cleanly to the start of a number decade/milestone bucket (1–10, 11–20, ..., 200–1000)
  const handleJumpToNumberRange = useCallback(
    (firstValue: number) => {
      const target = deckWords.find((w) => w.numericValue === firstValue);
      if (!target) return;
      playPop();
      stopActiveSpeech();
      swipeStateRef.current = createIdleSwipeState();
      setActiveWordId(target.id);
    },
    [deckWords],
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

  const handleVisualTap = useCallback(() => {
    if (Date.now() < suppressClickUntilRef.current) return;
    if (!currentWord) return;
    stopGuidanceDemo();
    speakSanskrit(
      currentWord.devanagari,
      currentWord.phonetic,
      'sanskrit',
      undefined,
      `word:${currentWord.id}`,
    );
  }, [currentWord, stopGuidanceDemo]);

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
                <span>Picture Wordbook</span>
                <span aria-hidden="true" className="opacity-45">
                  ·
                </span>
                <span className="tabular-nums text-slate-500 dark:text-slate-400">
                  {learnedWordIds.length} of {SANSKRIT_WORDS.length} learned
                </span>
              </div>
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight leading-relaxed mt-0.5">
                <span lang="sa" className="sf-sanskrit-title">
                  चित्रपदकोशः
                </span>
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
          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-devanagari text-xs font-semibold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
            deckFilter === 'all'
              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-white/6'
          }`}
        >
          <span lang="sa">सर्वाणि</span> · {SANSKRIT_WORDS.length}
        </button>

        <button
          type="button"
          onClick={() => handleSelectFilter('favorites')}
          aria-pressed={deckFilter === 'favorites'}
          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-devanagari text-xs font-semibold whitespace-nowrap transition-all cursor-pointer shrink-0 inline-flex items-center gap-1.5 ${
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
          <span><span lang="sa">प्रियपदानि</span> · {favoriteWordIds.length}</span>
        </button>

        <span
          aria-hidden="true"
          className="h-4 w-px bg-slate-900/10 dark:bg-white/12 mx-0.5 shrink-0"
        />

        {DISPLAY_CATEGORY_ORDER.filter((cat) => (categoryCounts[cat] ?? 0) > 0).map((cat) => {
          const isSelected = deckFilter === cat;
          const catLabel = WORD_CATEGORY_SANSKRIT[cat];
          return (
            <button
              key={cat}
              type="button"
              onClick={() => handleSelectFilter(cat)}
              aria-pressed={isSelected}
              title={cat}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl font-devanagari text-xs font-semibold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                isSelected
                  ? 'bg-[#0F766E] dark:bg-teal-500 text-white dark:text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-white/6'
              }`}
            >
              <span lang="sa">{catLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Quick Decade & Milestone Jumper strictly when exploring the Numbers section */}
      {deckFilter === 'Numbers & Fractions' && (
        <nav
          aria-label="Jump to number range"
          className="glass-inset w-full max-w-full rounded-2xl p-1 flex items-center gap-1 overflow-x-auto no-scrollbar"
        >
          {NUMBER_RANGE_BUCKETS.map((bucket) => {
            const currentVal = currentWord?.numericValue ?? 0;
            const isBucketActive =
              currentVal >= bucket.minValue && currentVal <= bucket.maxValue;
            return (
              <button
                key={bucket.id}
                type="button"
                onClick={() => handleJumpToNumberRange(bucket.firstValue)}
                aria-pressed={isBucketActive}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer shrink-0 tabular-nums ${
                  isBucketActive
                    ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-slate-950 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/55 dark:hover:bg-white/8'
                }`}
              >
                <span lang="sa" className="font-devanagari mr-1">
                  {bucket.devLabel}
                </span>
                <span className="opacity-75 text-[11px]">({bucket.label})</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Main Editorial Workspace */}
      {!currentWord ? (
        <div className="glass-panel w-full max-w-[440px] mx-auto rounded-[28px] p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/10 dark:bg-rose-400/15 flex items-center justify-center text-rose-600 dark:text-rose-400">
            <Heart className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold leading-relaxed">
              <span lang="sa" className="sf-sanskrit-title-sm">प्रियपदानि न सन्ति</span>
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
        <div className="w-full max-w-[600px] lg:max-w-[660px] mx-auto flex flex-col gap-3.5 sm:gap-4">
          {/* Unified Swipe Stage containing ONE Single Large Word Card */}
          <div
            ref={swipeStageRef}
            onPointerDown={handleMousePointerDown}
            onPointerMove={handleMousePointerMove}
            onPointerUp={handleMousePointerUpOrCancel}
            onPointerCancel={handleMousePointerUpOrCancel}
            onWheel={handleWheel}
            data-testid="words-single-card-stage"
            className={`relative w-full touch-pan-y select-none ${
              deckWords.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''
            }`}
          >
            <article
              ref={activeCardElRef}
              data-word-id={currentWord.id}
              aria-label={`${currentWord.devanagariNumeral ? `${currentWord.devanagariNumeral} ` : ''}${currentWord.devanagari} — ${currentWord.english}`}
              className="words-glass-plate relative w-full rounded-[26px] sm:rounded-[30px] p-3.5 sm:p-6 flex flex-col gap-4 sm:gap-5 will-change-transform"
            >
              {/* Top Quiet Category, Grammatical Form & Developer Edit Strip */}
              <div className="flex items-center justify-between gap-2 min-h-[26px]">
                <span
                  lang="sa"
                  title={currentWord.category}
                  className="font-devanagari text-xs font-semibold text-slate-600 dark:text-slate-300 truncate"
                >
                  {WORD_CATEGORY_SANSKRIT[currentWord.category]}
                </span>

                <div className="flex items-center gap-2 shrink-0">
                  {currentWord.devanagariNumeral ? (
                    <span lang="sa" className="font-devanagari text-xs font-bold text-[#0F766E] dark:text-teal-300 tabular-nums">
                      सङ्ख्या · {currentWord.devanagariNumeral} ({currentWord.numericValue?.toLocaleString('en-IN')})
                    </span>
                  ) : currentWord.dhatu ? (
                    <span lang="sa" className="font-devanagari text-xs font-semibold text-[#0284C7] dark:text-sky-300">
                      धातुः · {currentWord.dhatu}
                    </span>
                  ) : (
                    <span lang="sa" className="font-devanagari text-xs font-medium text-slate-500 dark:text-slate-400">
                      {currentWord.vachana === 'bahuvachana' ? 'बहुवचनम्' : 'एकवचनम्'}
                    </span>
                  )}

                  {isDeveloperAuthenticated && (
                    <div data-no-swipe="true" className="shrink-0">
                      <DeveloperEditTrigger
                        size="xs"
                        target={{
                          itemKey: `word:${currentWord.id}`,
                          sectionLabel: 'Vocabulary',
                          topicLabel: currentWord.category,
                          itemLabel: `${currentWord.devanagari} (${currentWord.english})`,
                          sanskritText: currentWord.devanagari,
                          phoneticHint: currentWord.phonetic,
                          defaultEmoji: currentWord.emoji,
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Image Row: compact rounded side arrows vertically centered beside the artwork (never covering the image) */}
              <div className="flex items-center gap-1.5 sm:gap-2.5 w-full">
                {/* Left Side Arrow (Previous word) — fades in after 5s on every word */}
                <button
                  type="button"
                  data-no-swipe="true"
                  data-testid="image-side-prev"
                  onClick={handlePrev}
                  disabled={!canGoPrev || !showIdleGuidance}
                  aria-label="Previous word (पूर्वपदम्)"
                  title="Previous word"
                  className={`w-8 h-10 sm:w-10 sm:h-10 rounded-full shrink-0 inline-flex items-center justify-center bg-white/85 dark:bg-slate-800/85 border border-slate-900/10 dark:border-white/14 shadow-[0_4px_12px_-6px_rgba(15,23,42,0.28)] text-slate-700 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-700 hover:text-[#0F766E] dark:hover:text-teal-300 active:scale-[0.92] transition-[opacity,transform,background-color,color] duration-300 ${
                    showIdleGuidance && deckWords.length > 1
                      ? canGoPrev
                        ? `opacity-100 scale-100 pointer-events-auto cursor-pointer ${
                            guidanceDemoActive && !reducedMotion ? 'sf-side-arrow-left' : ''
                          }`
                        : 'opacity-30 scale-100 pointer-events-none cursor-not-allowed'
                      : 'opacity-0 scale-90 pointer-events-none'
                  }`}
                >
                  <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                </button>

                {/* Large Prominent Artwork / Animation Mat — tap to hear pronunciation */}
                <div
                  onClick={handleVisualTap}
                  role="presentation"
                  className={`words-artwork-mat relative flex-1 min-w-0 h-[230px] sm:h-[296px] lg:h-[328px] rounded-[20px] sm:rounded-[22px] overflow-hidden flex items-center justify-center ${
                    currentWord.devanagariNumeral ? 'p-3 sm:p-5' : 'p-4 sm:p-6'
                  }`}
                >
                  {/* Inner wrapper slides gently leftward and returns once after 5s without affecting card drag transforms */}
                  <div
                    className={`w-full h-full flex items-center justify-center will-change-transform ${
                      guidanceDemoActive && canGoNext && !reducedMotion
                        ? 'sf-image-swipe-demo'
                        : ''
                    }`}
                  >
                    <WordVisual
                      word={currentWord}
                      size="card"
                      rounded={false}
                      eager
                      className="w-full h-full pointer-events-none"
                    />
                  </div>

                  {/* Animated index-finger swipe-left demonstration overlay (appears once after 5s on every word with a next word) */}
                  {guidanceDemoActive && canGoNext && !reducedMotion && (
                    <div
                      aria-hidden="true"
                      data-testid="swipe-guidance-overlay"
                      className="pointer-events-none absolute inset-x-0 bottom-2.5 flex items-center justify-center sf-swipe-hint-fade-in"
                    >
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/75 dark:bg-slate-950/85 backdrop-blur-sm px-3 py-1.5 text-white shadow-md">
                        <ArrowLeft className="w-3.5 h-3.5 shrink-0 text-teal-300 sf-swipe-arrow-left" />
                        <span className="inline-flex items-center justify-center text-amber-200 sf-swipe-hand-left">
                          <svg
                            viewBox="0 0 24 24"
                            className="w-5 h-5"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M10 11V4.5a1.5 1.5 0 0 1 3 0V11" />
                            <path d="M13 10.5a1.5 1.5 0 0 1 3 0V12" />
                            <path d="M16 11.5a1.5 1.5 0 0 1 3 0v3.5a6 6 0 0 1-6 6h-2.2a5 5 0 0 1-3.9-1.85L4.4 16.1a1.5 1.5 0 0 1 2.2-2.03L9 16.5V11" />
                          </svg>
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Side Arrow (Next word) — fades in after 5s on every word */}
                <button
                  type="button"
                  data-no-swipe="true"
                  data-testid="image-side-next"
                  onClick={handleNext}
                  disabled={!canGoNext || !showIdleGuidance}
                  aria-label="Next word (अग्रिमपदम्)"
                  title="Next word"
                  className={`w-8 h-10 sm:w-10 sm:h-10 rounded-full shrink-0 inline-flex items-center justify-center bg-[#0F766E]/92 dark:bg-teal-500/92 border border-[#0D655E]/25 dark:border-teal-300/35 shadow-[0_6px_16px_-8px_rgba(15,118,110,0.55)] text-white dark:text-slate-950 hover:bg-[#0D655E] dark:hover:bg-teal-400 active:scale-[0.92] transition-[opacity,transform,background-color] duration-300 ${
                    showIdleGuidance && deckWords.length > 1
                      ? canGoNext
                        ? `opacity-100 scale-100 pointer-events-auto cursor-pointer ${
                            guidanceDemoActive && !reducedMotion ? 'sf-side-arrow-right' : ''
                          }`
                        : 'opacity-30 scale-100 pointer-events-none cursor-not-allowed'
                      : 'opacity-0 scale-90 pointer-events-none'
                  }`}
                >
                  <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                </button>
              </div>

              {/* Primary Focus: Complete Devanagari Sanskrit Word + Speaker & Favourite Controls */}
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1 flex items-center gap-3">
                  {currentWord.devanagariNumeral && (
                    <div
                      lang="sa"
                      aria-label={`Devanagari numeral ${currentWord.devanagariNumeral}`}
                      className="shrink-0 min-w-[52px] sm:min-w-[60px] px-3 py-1.5 rounded-2xl bg-amber-500/12 dark:bg-amber-400/15 border border-amber-600/20 dark:border-amber-400/25 flex flex-col items-center justify-center"
                    >
                      <span className="font-devanagari text-2xl sm:text-3xl font-extrabold leading-none text-amber-800 dark:text-amber-300 tabular-nums">
                        {currentWord.devanagariNumeral}
                      </span>
                      <span className="text-[10px] font-bold text-amber-700/80 dark:text-amber-200/80 tabular-nums mt-0.5">
                        {currentWord.numericValue?.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <AutoFitDevanagariWord
                      text={currentWord.devanagari}
                      maxFontPx={52}
                      align="left"
                    />
                  </div>
                </div>

                <div data-no-swipe="true" className="flex items-center gap-2 shrink-0">
                  <AnimatedSpeakerButton
                    wordId={currentWord.id}
                    devanagari={currentWord.devanagari}
                    phonetic={currentWord.phonetic}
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

              {/* Meaning & Pronunciation inside the SAME unified card */}
              <div className="pt-3 border-t border-slate-900/[0.08] dark:border-white/[0.09] grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div className="space-y-0.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-slate-500 dark:text-slate-400">
                    Meaning
                  </p>
                  <p className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50 leading-snug">
                    {currentWord.english}
                  </p>
                </div>

                <div className="space-y-0.5">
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

              {/* Per-word 5-second swipe instruction — appears after 5s on every word that has a next word */}
              {showIdleGuidance && canGoNext && (
                <div
                  aria-live="polite"
                  data-testid="swipe-guidance-banner"
                  className="sf-swipe-hint-fade-in flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-2xl bg-[#0F766E]/[0.07] dark:bg-teal-400/[0.1] border border-[#0F766E]/20 dark:border-teal-400/25 px-3.5 py-2 text-center"
                >
                  <ArrowLeft
                    className={`w-4 h-4 shrink-0 text-[#0F766E] dark:text-teal-300 ${
                      guidanceDemoActive && !reducedMotion ? 'sf-swipe-arrow-left' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    lang="sa"
                    className="font-devanagari text-sm font-bold text-slate-900 dark:text-slate-100"
                  >
                    अग्रिमं पदं द्रष्टुं सर्पतु।
                  </span>
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    Swipe left for the next word
                  </span>
                </div>
              )}

              {/* Mobile Details Expander Trigger (Desktop/Tablet always shows full details cleanly) */}
              <button
                type="button"
                data-no-swipe="true"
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
                data-no-swipe="true"
                className={`${
                  mobileDetailsOpen ? 'flex' : 'hidden md:flex'
                } flex-col gap-3.5 pt-2 border-t border-slate-900/[0.07] dark:border-white/[0.08]`}
              >
                {currentWord.syllables.length > 0 && (
                  <div className="space-y-1">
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
                  <div className="rounded-2xl bg-white/45 dark:bg-slate-900/35 border border-slate-900/[0.06] dark:border-white/[0.08] px-4 py-2.5 space-y-0.5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-slate-500 dark:text-slate-400">
                      Word Note
                    </p>
                    <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                      {currentWord.funFact}
                    </p>
                  </div>
                )}

                {/* Study Action Row */}
                <div className="flex items-center gap-2.5 flex-wrap">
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
            </article>
          </div>

          {/* Redesigned Compact Rounded Navigation Controls Directly Below the Word Card */}
          <nav
            aria-label="Word navigation"
            data-testid="word-card-navigation"
            className="w-full flex items-center justify-between gap-2 sm:gap-4 pt-1 px-0.5"
          >
            <button
              type="button"
              onClick={handlePrev}
              disabled={!canGoPrev}
              aria-label="Previous word (पूर्वपदम्)"
              title="Previous word (Left arrow)"
              className="group min-h-[48px] pl-2 pr-4 sm:pl-2.5 sm:pr-5 rounded-full inline-flex items-center justify-center gap-2 bg-white/85 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-800 border border-slate-900/10 dark:border-white/12 shadow-[0_6px_18px_-10px_rgba(15,23,42,0.28)] hover:shadow-[0_10px_22px_-12px_rgba(15,23,42,0.34)] text-slate-800 dark:text-slate-100 transition-[transform,box-shadow,background-color,opacity] duration-200 active:scale-[0.95] active:shadow-[0_2px_8px_-4px_rgba(15,23,42,0.24)] disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.09] group-hover:bg-[#0F766E]/10 dark:group-hover:bg-teal-400/15 flex items-center justify-center transition-colors shrink-0">
                <ChevronLeft
                  className="w-4 h-4 text-slate-700 dark:text-slate-200 group-hover:text-[#0F766E] dark:group-hover:text-teal-300 transition-transform duration-200 group-hover:-translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
              <span lang="sa" className="font-devanagari text-[13px] sm:text-sm font-bold leading-none pt-0.5">
                पूर्वपदम्
              </span>
            </button>

            <div className="flex-1 min-w-[68px] flex flex-col items-center gap-1.5 px-1">
              <div className="flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                <span>{currentIndex + 1}</span>
                <span aria-hidden="true" className="text-slate-400 dark:text-slate-500 font-normal">
                  /
                </span>
                <span className="text-slate-500 dark:text-slate-400">{deckWords.length}</span>
              </div>
              <div className="w-full max-w-[110px] sm:max-w-[164px] h-1.5 rounded-full bg-slate-900/10 dark:bg-white/12 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0F766E] dark:bg-teal-400 transition-[width] duration-300 ease-out"
                  style={{ width: `${deckProgressPct}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleNext}
              disabled={!canGoNext}
              aria-label="Next word (अग्रिमपदम्)"
              title="Next word (Right arrow)"
              className="group min-h-[48px] pl-4 pr-2 sm:pl-5 sm:pr-2.5 rounded-full inline-flex items-center justify-center gap-2 bg-[#0F766E] hover:bg-[#0D655E] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 border border-[#0D655E]/25 dark:border-teal-300/35 shadow-[0_10px_24px_-10px_rgba(15,118,110,0.58)] hover:shadow-[0_14px_26px_-12px_rgba(15,118,110,0.68)] transition-[transform,box-shadow,background-color,opacity] duration-200 active:scale-[0.95] active:shadow-[0_4px_12px_-6px_rgba(15,118,110,0.52)] disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
            >
              <span lang="sa" className="font-devanagari text-[13px] sm:text-sm font-bold leading-none pt-0.5">
                अग्रिमपदम्
              </span>
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/18 dark:bg-slate-950/15 flex items-center justify-center shrink-0">
                <ChevronRight
                  className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </button>
          </nav>
        </div>
      )}
    </section>
  );
};
