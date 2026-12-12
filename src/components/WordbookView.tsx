import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
  BUTTON_MOTION_TRANSITION,
  MOTION_DURATIONS,
  MOTION_EASE_SMOOTH,
} from '../utils/motionTokens';
import {
  beginSwipeGesture,
  createIdleSwipeState,
  endSwipeGesture,
  isInteractiveSwipeExclusion,
  updateSwipeGesture,
  type SwipeTrackerState,
} from '../utils/mobileSwipe';
import { InlineWordSuggestions } from './InlineWordSuggestions';
import { ReferenceWordCard } from './ReferenceWordCard';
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

interface PersistedDeckState {
  filter: DeckFilter;
  wordId: string;
}

const DECK_SESSION_STORAGE_KEY = 'shabdafun_wordbook_deck_state_v1';

const CATEGORY_VISUALS: Record<WordCategory, { emoji: string; sanskrit: string }> = {
  'Animals & Birds': { emoji: '🐘', sanskrit: 'पशुपक्षिणः' },
  'Food & Fruits': { emoji: '🥭', sanskrit: 'फलानि भोजनम्' },
  'Colors & Adjectives': { emoji: '🎨', sanskrit: 'वर्णाः गुणाः' },
  'House & Utensils': { emoji: '🏡', sanskrit: 'गृहवस्तूनि' },
  'People & Professions': { emoji: '👨‍👩‍👧', sanskrit: 'जनाः बान्धवाः' },
  'Plants & Nature': { emoji: '🪷', sanskrit: 'प्रकृतिः वनस्पतिः' },
  'Body Parts': { emoji: '🖐️', sanskrit: 'शरीराङ्गानि' },
  'Clothes & Ornaments': { emoji: '👘', sanskrit: 'वस्त्राणि' },
  'Education & Science': { emoji: '📚', sanskrit: 'विद्या विज्ञानम्' },
  'Culture, Music & Play': { emoji: '🎵', sanskrit: 'सङ्गीतं क्रीडा' },
  'Transport & Space': { emoji: '🚀', sanskrit: 'यानानि आकाशः' },
  'Tools & Crafts': { emoji: '🛠️', sanskrit: 'उपकरणानि' },
  'Numbers & Fractions': { emoji: '🔢', sanskrit: 'सङ्ख्याः' },
  'Plural Words': { emoji: '✨', sanskrit: 'बहुवचनम्' },
  'Actions & Magic': { emoji: '⚡', sanskrit: 'क्रियापदानि' },
};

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
 * Instagram-style sliding dot indicator (renders at most 5 compact dots that shift smoothly).
 */
const SlidingDotIndicator: React.FC<{ current: number; total: number }> = ({ current, total }) => {
  if (total <= 1) return null;
  const maxDots = Math.min(5, total);
  let start = 0;
  if (total > maxDots) {
    start = Math.max(0, Math.min(total - maxDots, current - Math.floor(maxDots / 2)));
  }

  return (
    <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
      {Array.from({ length: maxDots }, (_, idx) => {
        const dotIndex = start + idx;
        const isCurrent = dotIndex === current;
        const dist = Math.abs(dotIndex - current);
        const isEdge =
          total > maxDots &&
          ((idx === 0 && start > 0) || (idx === maxDots - 1 && start + maxDots < total));

        return (
          <span
            key={dotIndex}
            className={`rounded-full transition-all duration-300 ${
              isCurrent
                ? 'w-5 h-2 bg-[#0F766E] dark:bg-teal-400'
                : isEdge
                  ? 'w-1.5 h-1.5 bg-slate-300/80 dark:bg-slate-600/80'
                  : dist === 1
                    ? 'w-2 h-2 bg-slate-300 dark:bg-slate-600'
                    : 'w-1.5 h-1.5 bg-slate-300/90 dark:bg-slate-600'
            }`}
          />
        );
      })}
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

  const [direction, setDirection] = useState<number>(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [showMeaning, setShowMeaning] = useState(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const [showAnimationAudit, setShowAnimationAudit] = useState(false);

  // Live horizontal swipe tracking (pure GPU transform via DOM ref for 60fps mobile response
  // with ZERO React re-renders during finger movement!)
  const swipeStageRef = useRef<HTMLDivElement | null>(null);
  const swipeTrackRef = useRef<HTMLDivElement | null>(null);
  const swipeStateRef = useRef<SwipeTrackerState>(createIdleSwipeState());
  const mouseDraggingRef = useRef<boolean>(false);
  const lastSwipeCommitRef = useRef<number>(0);
  const suppressClickUntilRef = useRef<number>(0);

  const { animationsAllowed, reducedMotion, setPreference } = useVocabAnimationPlayback();
  const { isDeveloperAuthenticated } = useDeveloperMode();

  const favoriteSet = useMemo(() => new Set(favoriteWordIds), [favoriteWordIds]);
  const learnedSet = useMemo(() => new Set(learnedWordIds), [learnedWordIds]);
  const practicedSet = useMemo(() => new Set(practicedWordIds), [practicedWordIds]);

  // Sync external selectedCategory prop if caller deep-links into a specific category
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

  // Build current active card deck based on selected filter
  const deckWords = useMemo<SanskritWord[]>(() => {
    if (deckFilter === 'all') return SANSKRIT_WORDS;
    if (deckFilter === 'favorites') {
      return SANSKRIT_WORDS.filter((w) => favoriteSet.has(w.id));
    }
    return SANSKRIT_WORDS.filter((w) => w.category === deckFilter);
  }, [deckFilter, favoriteSet]);

  // Resolve current index safely (never breaks if a favourite is removed while viewing Favourites)
  const currentIndex = useMemo(() => {
    if (deckWords.length === 0) return -1;
    const found = deckWords.findIndex((w) => w.id === activeWordId);
    return found >= 0 ? found : 0;
  }, [deckWords, activeWordId]);

  const currentWord = currentIndex >= 0 ? deckWords[currentIndex] : null;

  // Keep activeWordId synchronized with resolved currentWord & persist position in sessionStorage
  useEffect(() => {
    if (currentWord) {
      if (currentWord.id !== activeWordId) {
        setActiveWordId(currentWord.id);
      }
      writePersistedDeckState({ filter: deckFilter, wordId: currentWord.id });
    }
  }, [currentWord, activeWordId, deckFilter]);

  // Warm adjacent (previous & next) vocabulary animations quietly in Cache API for instant swipes
  useEffect(() => {
    if (!animationsAllowed || deckWords.length <= 1 || currentIndex < 0) return;
    const nextIdx = (currentIndex + 1) % deckWords.length;
    const prevIdx = (currentIndex - 1 + deckWords.length) % deckWords.length;
    const candidates = [deckWords[nextIdx], deckWords[prevIdx]];

    for (const item of candidates) {
      if (!item) continue;
      const entry = getVocabAnimationEntry(item.id);
      if (entry?.status === 'animated' && entry.assetPath) {
        void loadCachedVocabAnimation(entry.assetPath);
      }
    }
  }, [animationsAllowed, deckWords, currentIndex]);

  // Stop any playing voice when leaving the Words view
  useEffect(() => {
    return () => {
      stopActiveSpeech();
    };
  }, []);

  const applyTrackTransform = useCallback(
    (offsetX: number, animateReturn: boolean) => {
      const track = swipeTrackRef.current;
      if (!track) return;
      const rotateDeg = reducedMotion ? 0 : Math.max(-4.5, Math.min(4.5, offsetX * 0.028));
      track.style.transition = animateReturn
        ? 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)'
        : 'none';
      track.style.transform =
        offsetX === 0
          ? 'translate3d(0px, 0px, 0px)'
          : `translate3d(${offsetX.toFixed(1)}px, 0px, 0px) rotate(${rotateDeg.toFixed(2)}deg)`;
    },
    [reducedMotion],
  );

  const resetSwipeTrackImmediately = useCallback(() => {
    swipeStateRef.current = createIdleSwipeState();
    mouseDraggingRef.current = false;
    applyTrackTransform(0, false);
  }, [applyTrackTransform]);

  const goToIndex = useCallback(
    (nextIndex: number, dir: number) => {
      if (deckWords.length <= 1) return;
      const wrapped = ((nextIndex % deckWords.length) + deckWords.length) % deckWords.length;
      const target = deckWords[wrapped];
      if (!target) return;
      stopActiveSpeech();
      setAudioNotice(null);
      resetSwipeTrackImmediately();
      setDirection(dir);
      setActiveWordId(target.id);
    },
    [deckWords, resetSwipeTrackImmediately],
  );

  const handleNext = useCallback(() => {
    if (currentIndex < 0 || deckWords.length <= 1) return;
    goToIndex(currentIndex + 1, 1);
  }, [currentIndex, deckWords.length, goToIndex]);

  const handlePrev = useCallback(() => {
    if (currentIndex < 0 || deckWords.length <= 1) return;
    goToIndex(currentIndex - 1, -1);
  }, [currentIndex, deckWords.length, goToIndex]);

  // Keep latest navigation callbacks in refs so native touch listeners attach once cleanly
  const navRef = useRef({
    canNavigate: deckWords.length > 1,
    handleNext,
    handlePrev,
  });
  navRef.current = {
    canNavigate: deckWords.length > 1,
    handleNext,
    handlePrev,
  };

  const hasCurrentWord = Boolean(currentWord);

  // Native Android & iOS touch swipe listener with strict axis locking & button isolation
  useEffect(() => {
    const stage = swipeStageRef.current;
    if (!stage || !hasCurrentWord) return;

    const onTouchStart = (e: TouchEvent) => {
      // Ignore multi-touch (pinch-zoom) or single-word deck
      if (e.touches.length !== 1 || !navRef.current.canNavigate) {
        swipeStateRef.current = createIdleSwipeState();
        applyTrackTransform(0, true);
        return;
      }
      // CRITICAL: Never hijack taps starting on Heart, Speaker, Devanagari word, or Dev Edit
      if (isInteractiveSwipeExclusion(e.target)) {
        swipeStateRef.current = createIdleSwipeState();
        return;
      }
      const touch = e.touches[0];
      swipeStateRef.current = beginSwipeGesture(touch.clientX, touch.clientY, Date.now());
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!swipeStateRef.current.active) return;
      if (e.touches.length !== 1) {
        swipeStateRef.current = createIdleSwipeState();
        applyTrackTransform(0, true);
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
        // Only prevent default once horizontal swipe is unambiguously locked
        // so vertical page scrolling remains 100% native and smooth!
        if (e.cancelable) {
          e.preventDefault();
        }
        applyTrackTransform(nextState.offsetX, false);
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

      swipeStateRef.current = createIdleSwipeState();

      if (outcome === 'next') {
        lastSwipeCommitRef.current = now;
        navRef.current.handleNext();
      } else if (outcome === 'prev') {
        lastSwipeCommitRef.current = now;
        navRef.current.handlePrev();
      } else {
        applyTrackTransform(0, true);
      }
    };

    const onTouchCancel = () => {
      if (!swipeStateRef.current.active) return;
      swipeStateRef.current = createIdleSwipeState();
      applyTrackTransform(0, true);
    };

    stage.addEventListener('touchstart', onTouchStart, { passive: true });
    // passive: false is REQUIRED on iOS Safari & Android Chrome so horizontal swipe can prevent vertical scroll jitter
    stage.addEventListener('touchmove', onTouchMove, { passive: false });
    stage.addEventListener('touchend', finishTouch, { passive: true });
    stage.addEventListener('touchcancel', onTouchCancel, { passive: true });

    return () => {
      stage.removeEventListener('touchstart', onTouchStart);
      stage.removeEventListener('touchmove', onTouchMove);
      stage.removeEventListener('touchend', finishTouch);
      stage.removeEventListener('touchcancel', onTouchCancel);
    };
  }, [applyTrackTransform, hasCurrentWord]);

  // Desktop mouse drag support (strictly mouse pointers; touch is handled cleanly above)
  const handleMousePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || deckWords.length <= 1) return;
      if (isInteractiveSwipeExclusion(e.target)) return;
      mouseDraggingRef.current = true;
      swipeStateRef.current = beginSwipeGesture(e.clientX, e.clientY, Date.now());
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture failures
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
        applyTrackTransform(nextState.offsetX, false);
      }
    },
    [applyTrackTransform],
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

      if (outcome === 'next') {
        lastSwipeCommitRef.current = now;
        handleNext();
      } else if (outcome === 'prev') {
        lastSwipeCommitRef.current = now;
        handlePrev();
      } else {
        applyTrackTransform(0, true);
      }
    },
    [applyTrackTransform, deckWords.length, handleNext, handlePrev],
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

  // Choose filter (All, Favourites, or Category)
  const handleSelectFilter = useCallback(
    (nextFilter: DeckFilter) => {
      playPop();
      stopActiveSpeech();
      setAudioNotice(null);
      resetSwipeTrackImmediately();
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
    [activeWordId, currentWord, favoriteSet, onSelectCategory, resetSwipeTrackImmediately],
  );

  // Jump directly to a word chosen from InlineWordSuggestions
  const handleSelectSuggestedWord = useCallback(
    (word: SanskritWord) => {
      playPop();
      stopActiveSpeech();
      setAudioNotice(null);
      setSearchQuery('');
      setMobileSearchOpen(false);
      resetSwipeTrackImmediately();

      const inCurrentDeck = deckWords.some((w) => w.id === word.id);
      if (!inCurrentDeck) {
        setDeckFilter('all');
        onSelectCategory?.(null);
      }
      setDirection(1);
      setActiveWordId(word.id);
      speakSanskrit(word.devanagari, word.phonetic, 'sanskrit', undefined, `word:${word.id}`);
    },
    [deckWords, onSelectCategory, resetSwipeTrackImmediately],
  );

  // Stable callback ref so tapping Heart NEVER changes card props unnecessarily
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

  const handleToggleMeaning = useCallback(() => {
    if (Date.now() < suppressClickUntilRef.current) return;
    playPop();
    setShowMeaning((prev) => !prev);
  }, []);

  const handleAudioNotice = useCallback((message: string | null) => {
    setAudioNotice(message);
  }, []);

  // Category counts for the compact filter strip
  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<WordCategory, number>> = {};
    for (const word of SANSKRIT_WORDS) {
      counts[word.category] = (counts[word.category] ?? 0) + 1;
    }
    return counts;
  }, []);

  // Smooth, unhurried card slide transition variants (GPU transform + opacity only)
  const cardVariants = useMemo(
    () => ({
      enter: (dir: number) =>
        reducedMotion
          ? { opacity: 0 }
          : {
              x: dir > 0 ? 150 : -150,
              opacity: 0,
              scale: 0.965,
            },
      center: {
        x: 0,
        opacity: 1,
        scale: 1,
        transition: {
          duration: reducedMotion ? 0.16 : MOTION_DURATIONS.card,
          ease: MOTION_EASE_SMOOTH,
        },
      },
      exit: (dir: number) =>
        reducedMotion
          ? { opacity: 0, transition: { duration: 0.14 } }
          : {
              x: dir > 0 ? -150 : 150,
              opacity: 0,
              scale: 0.965,
              transition: {
                duration: 0.3,
                ease: MOTION_EASE_SMOOTH,
              },
            },
    }),
    [reducedMotion],
  );

  const isCurrentLearned = currentWord ? learnedSet.has(currentWord.id) : false;
  const isCurrentPracticed = currentWord ? practicedSet.has(currentWord.id) : false;

  return (
    <section className="w-full max-w-full overflow-x-clip space-y-2.5 sm:space-y-4 pb-4">
      {/* Compact Single-Row Top Bar on Mobile so the Large Vocabulary Card is Immediately Hero Above the Fold */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {onBackHome && (
              <button
                type="button"
                onClick={() => {
                  playPop();
                  stopActiveSpeech();
                  onBackHome();
                }}
                aria-label="Back to Home"
                className="arcade-press inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-2.5 sm:px-3.5 py-2 rounded-xl bg-white dark:bg-[#182030] border border-slate-200 dark:border-white/12 hover:bg-slate-50 dark:hover:bg-[#212A3E] text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Home</span>
              </button>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0F766E] dark:text-teal-300">
                <span className="font-devanagari">चित्रपदकोशः</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {learnedWordIds.length}/{SANSKRIT_WORDS.length}
                </span>
              </div>
              <h1 className="font-display text-base sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                Words
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Desktop & Tablet Inline Word Search */}
            <div className="hidden md:block w-72 lg:w-80">
              <InlineWordSuggestions
                value={searchQuery}
                onChange={setSearchQuery}
                onSelectWord={handleSelectSuggestedWord}
                placeholder="Search Sanskrit or English word..."
                ariaLabel="Search and jump to a Sanskrit word"
                className="w-full"
              />
            </div>

            {/* Mobile Compact Search Toggle (keeps the big vocabulary card front-and-center on mobile) */}
            <button
              type="button"
              onClick={() => {
                playPop();
                setMobileSearchOpen((prev) => !prev);
              }}
              aria-expanded={mobileSearchOpen}
              aria-label={mobileSearchOpen ? 'Close word search' : 'Search Sanskrit words'}
              className={`md:hidden arcade-press min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-xl border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                mobileSearchOpen || searchQuery.trim().length > 0
                  ? 'bg-[#0F766E] border-[#0F766E] text-white'
                  : 'bg-white dark:bg-[#182030] border-slate-200 dark:border-white/14 text-slate-700 dark:text-slate-200'
              }`}
            >
              {mobileSearchOpen ? (
                <X className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
            </button>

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
                    ? 'Animations on — tap to switch to Data Saver'
                    : 'Data Saver on — tap to enable animations'
                }
                title={
                  animationsAllowed
                    ? 'Moving illustrations active. Tap for Data Saver mode.'
                    : 'Data Saver active. Tap to enable moving illustrations.'
                }
                className={`arcade-press min-h-[44px] min-w-[44px] px-2.5 sm:px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                  animationsAllowed
                    ? 'bg-teal-50/90 dark:bg-teal-950/45 border-teal-200 dark:border-teal-500/35 text-[#0F766E] dark:text-teal-300'
                    : 'bg-white dark:bg-[#182030] border-slate-200 dark:border-white/14 text-slate-600 dark:text-slate-300'
                }`}
              >
                {animationsAllowed ? (
                  <>
                    <Sparkles className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">Motion On</span>
                  </>
                ) : (
                  <>
                    <Wifi className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">Data Saver</span>
                  </>
                )}
              </button>
            )}

            {isDeveloperAuthenticated && (
              <button
                type="button"
                onClick={() => setShowAnimationAudit(true)}
                className="arcade-press min-h-[44px] min-w-[44px] px-2.5 sm:px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors shrink-0"
                title="Developer-only: Audit all vocabulary animations"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Audit</span>
              </button>
            )}
          </div>
        </div>

        {/* Expandable Mobile Search Bar (only shown when tapped on mobile) */}
        {mobileSearchOpen && (
          <div className="md:hidden">
            <InlineWordSuggestions
              value={searchQuery}
              onChange={setSearchQuery}
              onSelectWord={handleSelectSuggestedWord}
              placeholder="Search Sanskrit or English word..."
              ariaLabel="Search and jump to a Sanskrit word"
              className="w-full"
            />
          </div>
        )}
      </div>

      {isDeveloperAuthenticated && (
        <VocabAnimationAuditModal
          open={showAnimationAudit}
          onClose={() => setShowAnimationAudit(false)}
        />
      )}

      {/* Clean Horizontal Category & Favourites Strip (Zero horizontal page overflow) */}
      <nav
        aria-label="Filter vocabulary deck"
        className="w-full max-w-full flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 px-0.5"
      >
        <button
          type="button"
          onClick={() => handleSelectFilter('all')}
          aria-pressed={deckFilter === 'all'}
          className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer shrink-0 border ${
            deckFilter === 'all'
              ? 'bg-[#0F766E] text-white border-[#0F766E] shadow-xs'
              : 'bg-white dark:bg-[#182030] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/12 hover:border-teal-300'
          }`}
        >
          All Words ({SANSKRIT_WORDS.length})
        </button>

        <button
          type="button"
          onClick={() => handleSelectFilter('favorites')}
          aria-pressed={deckFilter === 'favorites'}
          className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer shrink-0 inline-flex items-center gap-1.5 border ${
            deckFilter === 'favorites'
              ? 'bg-[#F23F4B] text-white border-[#F23F4B] shadow-xs'
              : 'bg-white dark:bg-[#182030] text-rose-700 dark:text-rose-300 border-rose-200/90 dark:border-rose-500/30 hover:bg-rose-50/70 dark:hover:bg-rose-950/30'
          }`}
        >
          <Heart
            className={`w-3.5 h-3.5 shrink-0 ${
              deckFilter === 'favorites' || favoriteWordIds.length > 0 ? 'fill-current' : ''
            }`}
            aria-hidden="true"
          />
          <span>Favourites ({favoriteWordIds.length})</span>
        </button>

        {DISPLAY_CATEGORY_ORDER.filter((cat) => (categoryCounts[cat] ?? 0) > 0).map((cat) => {
          const isSelected = deckFilter === cat;
          const visual = CATEGORY_VISUALS[cat];
          return (
            <button
              key={cat}
              type="button"
              onClick={() => handleSelectFilter(cat)}
              aria-pressed={isSelected}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 inline-flex items-center gap-1.5 border ${
                isSelected
                  ? 'bg-slate-900 dark:bg-teal-500 text-white dark:text-slate-950 border-slate-900 dark:border-teal-500 shadow-xs'
                  : 'bg-white dark:bg-[#182030] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/12 hover:border-slate-300 dark:hover:border-white/25'
              }`}
            >
              <span aria-hidden="true">{visual.emoji}</span>
              <span>{cat}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Single-Card Stage (Sole Shared Reference Design Across Mobile, Tablet & Desktop) */}
      {!currentWord ? (
        <div className="w-full max-w-[min(416px,100%)] mx-auto bg-white dark:bg-[#182030] rounded-[28px] border border-slate-200 dark:border-white/12 p-7 sm:p-8 text-center space-y-4 shadow-[0_18px_40px_-20px_rgba(15,23,42,0.16)]">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/40 flex items-center justify-center text-[#F23F4B]">
            <Heart className="w-8 h-8" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              No favourite words yet
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Tap the heart on any word card to save your favourite Sanskrit words here.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleSelectFilter('all')}
            className="arcade-press min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D655E] text-white text-sm font-extrabold cursor-pointer transition-colors"
          >
            Explore All Words
          </button>
        </div>
      ) : (
        <div className="w-full flex flex-col items-center gap-3 sm:gap-4">
          {/* Swipeable Card + Flanking Desktop Prev/Next Controls */}
          <div className="relative w-full max-w-[568px] flex items-center justify-center gap-3 sm:gap-5">
            {/* Desktop/Tablet Previous Button */}
            <motion.button
              type="button"
              onClick={handlePrev}
              disabled={deckWords.length <= 1}
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              transition={BUTTON_MOTION_TRANSITION}
              aria-label="Previous word"
              title="Previous word (Left arrow)"
              className="hidden sm:flex min-w-[48px] min-h-[48px] w-12 h-12 rounded-full items-center justify-center bg-white dark:bg-[#182030] border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:border-[#0F766E] hover:text-[#0F766E] dark:hover:text-teal-300 shadow-sm cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0 transition-colors"
            >
              <ChevronLeft className="w-6 h-6" />
            </motion.button>

            {/* Single-Card Touch/Pointer Swipe Viewport */}
            <div
              ref={swipeStageRef}
              onPointerDown={handleMousePointerDown}
              onPointerMove={handleMousePointerMove}
              onPointerUp={handleMousePointerUpOrCancel}
              onPointerCancel={handleMousePointerUpOrCancel}
              className={`relative w-full max-w-[min(416px,100%)] py-0.5 touch-pan-y ${
                deckWords.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
            >
              <div ref={swipeTrackRef} className="relative w-full will-change-transform">
                <AnimatePresence initial={false} custom={direction} mode="popLayout">
                  <motion.div
                    key={currentWord.id}
                    custom={direction}
                    variants={cardVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="w-full"
                  >
                    <ReferenceWordCard
                      word={currentWord}
                      isFavorite={favoriteSet.has(currentWord.id)}
                      onToggleFavorite={handleHeartToggle}
                      meaningVisible={showMeaning}
                      onToggleMeaning={handleToggleMeaning}
                      onAudioNotice={handleAudioNotice}
                      isDeveloperAuthenticated={isDeveloperAuthenticated}
                    />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Desktop/Tablet Next Button */}
            <motion.button
              type="button"
              onClick={handleNext}
              disabled={deckWords.length <= 1}
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              transition={BUTTON_MOTION_TRANSITION}
              aria-label="Next word"
              title="Next word (Right arrow)"
              className="hidden sm:flex min-w-[48px] min-h-[48px] w-12 h-12 rounded-full items-center justify-center bg-white dark:bg-[#182030] border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:border-[#0F766E] hover:text-[#0F766E] dark:hover:text-teal-300 shadow-sm cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shrink-0 transition-colors"
            >
              <ChevronRight className="w-6 h-6" />
            </motion.button>
          </div>

          {/* Calm Audio Notice (Shown only if audio is missing/pending) */}
          {audioNotice && (
            <p
              role="status"
              className="text-xs font-semibold text-amber-800 dark:text-amber-200 text-center max-w-[416px] px-3"
            >
              {audioNotice}
            </p>
          )}

          {/* Instagram-Style Navigation Row (Comfortable >=44px Mobile Arrows + Dots + Counter) */}
          <div className="w-full max-w-[min(416px,100%)] flex items-center justify-between gap-3 px-0.5">
            <button
              type="button"
              onClick={handlePrev}
              disabled={deckWords.length <= 1}
              aria-label="Previous word"
              className="sm:hidden min-w-[48px] min-h-[48px] w-12 h-12 rounded-full bg-white dark:bg-[#182030] border border-slate-200 dark:border-white/14 flex items-center justify-center text-slate-700 dark:text-slate-200 active:scale-95 transition-transform disabled:opacity-35 cursor-pointer shadow-xs shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex-1 min-w-0 flex flex-col items-center gap-1">
              <SlidingDotIndicator current={currentIndex} total={deckWords.length} />
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                <span>
                  {currentIndex + 1} / {deckWords.length}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">Swipe left or right</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleNext}
              disabled={deckWords.length <= 1}
              aria-label="Next word"
              className="sm:hidden min-w-[48px] min-h-[48px] w-12 h-12 rounded-full bg-white dark:bg-[#182030] border border-slate-200 dark:border-white/14 flex items-center justify-center text-slate-700 dark:text-slate-200 active:scale-95 transition-transform disabled:opacity-35 cursor-pointer shadow-xs shrink-0"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Optional On-Demand Meaning & Practice Toggle (Keeps the Main Card Pure) */}
          <div className="w-full max-w-[min(416px,100%)] flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleMeaning}
              aria-expanded={showMeaning}
              className="min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/80 dark:hover:bg-white/6 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>{showMeaning ? 'Hide meaning & details' : 'Show meaning & details'}</span>
              {showMeaning ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <AnimatePresence initial={false}>
              {showMeaning && (
                <motion.div
                  key={`details-${currentWord.id}`}
                  initial={{ opacity: 0, y: -6 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    transition: { duration: 0.28, ease: MOTION_EASE_SMOOTH },
                  }}
                  exit={{ opacity: 0, y: -6, transition: { duration: 0.2 } }}
                  className="w-full bg-white/95 dark:bg-[#182030]/95 border border-slate-200/90 dark:border-white/12 rounded-2xl p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-display text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                        {currentWord.english}
                      </p>
                      <p className="text-xs font-bold text-[#0F766E] dark:text-teal-300 mt-0.5">
                        {currentWord.phonetic}
                        {currentWord.iast ? ` · ${currentWord.iast}` : ''}
                      </p>
                    </div>
                    <span className="font-devanagari text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">
                      {currentWord.vachana === 'bahuvachana' ? 'बहुवचनम्' : 'एकवचनम्'}
                    </span>
                  </div>

                  {currentWord.syllables.length > 0 && (
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-500 dark:text-slate-400">
                        Syllables:{' '}
                      </span>
                      <span className="font-devanagari font-bold text-slate-800 dark:text-slate-100">
                        {currentWord.syllables.map((s) => s.dev).join(' + ')}
                      </span>
                    </div>
                  )}

                  {currentWord.funFact && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {currentWord.funFact}
                    </p>
                  )}

                  <div className="pt-2 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        playPop();
                        onToggleLearned(currentWord.id);
                      }}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isCurrentLearned
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-[#15803D] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35'
                          : 'bg-slate-50 dark:bg-[#212A3E] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/12 hover:border-teal-300'
                      }`}
                    >
                      {isCurrentLearned ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Learned</span>
                        </>
                      ) : (
                        <>
                          <Circle className="w-4 h-4" />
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
                        className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          isCurrentPracticed
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-[#15803D] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/35'
                            : 'bg-rose-50 dark:bg-rose-950/40 text-[#E11D48] dark:text-rose-300 border border-rose-200 dark:border-rose-500/35 hover:bg-rose-100/80'
                        }`}
                      >
                        <Mic className="w-4 h-4" />
                        <span>{isCurrentPracticed ? 'Practice Again' : 'Practice Speaking'}</span>
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}
    </section>
  );
};
