import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Mic,
  Search,
  Star,
  Volume2,
} from 'lucide-react';
import {
  CATEGORIES,
  SANSKRIT_WORDS,
  type VachanaType,
  type WordCategory,
} from '../data/sanskritData';
import { playPop, speakSanskrit } from '../utils/sound';
import { AudioSpeakerButton } from './AudioSpeakerButton';
import { WordVisual } from './WordVisual';
import { DeveloperEditTrigger } from './developer/DeveloperEditTrigger';
import {
  ARCADE_TILE_SPRING,
  COUSIN_PALETTE_CYCLE,
  getCategoryPalette,
  MINI_TILE_SPRING,
  PALETTE_STYLES,
  TileProgressBar,
} from './ArcadeTileElements';

interface WordbookViewProps {
  selectedCategory?: WordCategory | null;
  onSelectCategory?: (category: WordCategory | null) => void;
  onBackHome?: () => void;
  learnedWordIds: string[];
  practicedWordIds?: string[];
  onToggleLearned: (wordId: string) => void;
  onPracticeWord?: (wordId: string) => void;
}

const PAGE_SIZE = 36;
const FEATURED_COUSIN_IDS = ['tara', 'mata', 'nama', 'sharkara', 'bhrata', 'trini'];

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
  'Colors & Adjectives',
  'House & Utensils',
  'People & Professions',
  'Plants & Nature',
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

export const WordbookView: React.FC<WordbookViewProps> = ({
  selectedCategory = null,
  onSelectCategory,
  onBackHome,
  learnedWordIds,
  practicedWordIds = [],
  onToggleLearned,
  onPracticeWord,
}) => {
  const [localCategory, setLocalCategory] = useState<WordCategory | null>(selectedCategory);
  const [browseAllMode, setBrowseAllMode] = useState(false);
  const [vachanaFilter, setVachanaFilter] = useState<'all' | VachanaType>('all');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [justLearnedId, setJustLearnedId] = useState<string | null>(null);
  const [activeCousinId, setActiveCousinId] = useState<string | null>(null);
  const learnedTimerRef = useRef<number | null>(null);
  const cousinTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setLocalCategory(selectedCategory);
    if (selectedCategory !== null) {
      setBrowseAllMode(false);
      setVisibleCount(PAGE_SIZE);
    }
  }, [selectedCategory]);

  useEffect(() => {
    return () => {
      if (learnedTimerRef.current !== null) window.clearTimeout(learnedTimerRef.current);
      if (cousinTimerRef.current !== null) window.clearTimeout(cousinTimerRef.current);
    };
  }, []);

  const currentCategory = onSelectCategory ? selectedCategory : localCategory;

  const chooseCategory = (cat: WordCategory | null) => {
    playPop();
    setBrowseAllMode(false);
    setVisibleCount(PAGE_SIZE);
    if (onSelectCategory) {
      onSelectCategory(cat);
    } else {
      setLocalCategory(cat);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleWord = useCallback(
    (wordId: string, wasLearned: boolean) => {
      playPop();
      onToggleLearned(wordId);
      if (!wasLearned) {
        setJustLearnedId(wordId);
        if (learnedTimerRef.current !== null) window.clearTimeout(learnedTimerRef.current);
        learnedTimerRef.current = window.setTimeout(() => {
          setJustLearnedId(null);
        }, 1200);
      }
    },
    [onToggleLearned],
  );

  const handleTapCousinWord = useCallback((wordId: string, devanagari: string, phonetic: string) => {
    speakSanskrit(devanagari, phonetic, 'sanskrit', undefined, `word:${wordId}`);
    setActiveCousinId(wordId);
    if (cousinTimerRef.current !== null) {
      window.clearTimeout(cousinTimerRef.current);
    }
    cousinTimerRef.current = window.setTimeout(() => {
      setActiveCousinId(null);
    }, 1250);
  }, []);

  const learnedSet = useMemo(() => new Set(learnedWordIds), [learnedWordIds]);

  const categoryStats = useMemo(() => {
    const counts: Record<string, { total: number; learned: number }> = {};
    for (const cat of CATEGORIES) {
      counts[cat] = { total: 0, learned: 0 };
    }
    for (const word of SANSKRIT_WORDS) {
      const bucket = counts[word.category] ?? (counts[word.category] = { total: 0, learned: 0 });
      bucket.total += 1;
      if (learnedSet.has(word.id)) {
        bucket.learned += 1;
      }
    }
    return counts;
  }, [learnedSet]);

  const cousinWords = useMemo(
    () => SANSKRIT_WORDS.filter((w) => FEATURED_COUSIN_IDS.includes(w.id)),
    [],
  );

  const isShowingCategoryGrid = currentCategory === null && !browseAllMode && query.trim().length === 0;

  const filteredWords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SANSKRIT_WORDS.filter((word) => {
      const catOk = currentCategory === null || word.category === currentCategory;
      const vachanaOk = vachanaFilter === 'all' || word.vachana === vachanaFilter;
      const queryOk =
        !q ||
        word.english.toLowerCase().includes(q) ||
        word.phonetic.toLowerCase().includes(q) ||
        word.iast.toLowerCase().includes(q) ||
        word.romanSearch.toLowerCase().includes(q) ||
        word.devanagari.includes(q) ||
        (word.bookRef?.toLowerCase().includes(q) ?? false);
      return catOk && vachanaOk && queryOk;
    });
  }, [currentCategory, vachanaFilter, query]);

  const visibleWords = useMemo(
    () => filteredWords.slice(0, visibleCount),
    [filteredWords, visibleCount],
  );

  const remaining = Math.max(0, filteredWords.length - visibleWords.length);

  return (
    <section className="space-y-4 sm:space-y-5">
      {/* Compact Parent Breadcrumb, Header & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              playPop();
              if (!isShowingCategoryGrid) {
                setQuery('');
                setVachanaFilter('all');
                chooseCategory(null);
              } else {
                onBackHome?.();
              }
            }}
            className="arcade-press inline-flex items-center gap-1.5 min-h-[42px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#182030] border border-slate-200 dark:border-white/12 hover:bg-slate-50 dark:hover:bg-[#212A3E] text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 transition-all cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{isShowingCategoryGrid ? 'Home' : 'All Categories'}</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0F766E] dark:text-teal-300">
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="font-devanagari">
                {currentCategory ? CATEGORY_VISUALS[currentCategory].sanskrit : 'चित्रपदकोशः'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {learnedWordIds.length}/{SANSKRIT_WORDS.length} learned
              </span>
            </div>
            <h1 className="font-display text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight truncate">
              {currentCategory ?? (browseAllMode ? 'All Sanskrit Words' : 'Words — Vocabulary')}
            </h1>
          </div>
        </div>

        <div className="relative w-full md:w-72 lg:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder="Search English or Sanskrit word..."
            aria-label="Search Sanskrit words"
            className="w-full min-h-[42px] pl-10 pr-4 py-2 bg-white dark:bg-[#182030] border-2 border-slate-200 dark:border-white/12 rounded-xl text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0F766E] dark:focus:border-teal-400 shadow-xs"
          />
        </div>
      </div>

      {/* LEVEL 1: Compact Fully Clickable Vocabulary Category Tiles */}
      {isShowingCategoryGrid ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
            {DISPLAY_CATEGORY_ORDER.filter((cat) => (categoryStats[cat]?.total ?? 0) > 0).map((cat) => {
              const style = getCategoryPalette(cat);
              const meta = CATEGORY_VISUALS[cat];
              const stat = categoryStats[cat] ?? { total: 0, learned: 0 };

              return (
                <motion.button
                  key={cat}
                  type="button"
                  onClick={() => chooseCategory(cat)}
                  whileHover={{ y: -3, scale: 1.01 }}
                  whileTap={{ y: 2, scale: 0.975 }}
                  transition={ARCADE_TILE_SPRING}
                  className={`group text-left h-full rounded-[18px] sm:rounded-[22px] border-2 p-3 sm:p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007AFF] ${style.surface} ${style.border} ${style.shadow3D}`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border-2 flex items-center justify-center text-lg sm:text-xl shrink-0 shadow-xs ${style.medallion}`}
                      >
                        {meta.emoji}
                      </span>
                      <span className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 tabular-nums">
                        {stat.total} words
                      </span>
                    </div>

                    <div>
                      <div className={`font-devanagari text-[11px] font-bold truncate ${style.accentText}`}>
                        {meta.sanskrit}
                      </div>
                      <h2 className="font-display text-sm sm:text-[15px] font-extrabold text-slate-900 dark:text-white leading-tight line-clamp-2 mt-0.5">
                        {cat}
                      </h2>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <TileProgressBar
                      current={stat.learned}
                      target={Math.max(1, stat.total)}
                      trackClass="bg-slate-200/75 dark:bg-[#212A3E]"
                      fillClass="bg-gradient-to-r from-[#0F766E] to-[#10B981]"
                      statusText="Learned"
                      rightText={`${stat.learned}/${stat.total}`}
                    />
                    <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-700 dark:text-slate-300 group-hover:text-[#0F766E] dark:group-hover:text-teal-300 transition-colors">
                      <span>Explore</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>

          {/* Quick Browse All Action */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                playPop();
                setBrowseAllMode(true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="arcade-press min-h-[44px] px-5 py-2 rounded-xl bg-white dark:bg-[#182030] border-2 border-teal-200 dark:border-teal-500/35 hover:border-[#0F766E] text-xs sm:text-sm font-extrabold text-[#0F766E] dark:text-teal-300 cursor-pointer transition-all shadow-[0_3px_0_rgba(15,118,110,0.16)]"
            >
              Browse All {SANSKRIT_WORDS.length} Words Together →
            </button>
          </div>

          {/* Interactive Sanskrit Word Cousins Strip (Preserved Inside Words Category) */}
          <div className="bevel-highlight bg-white dark:bg-[#182030] border-2 border-slate-200/90 dark:border-white/10 rounded-[20px] sm:rounded-[24px] p-3.5 sm:p-4 space-y-3 shadow-[0_4px_0_rgba(15,23,42,0.05)] dark:shadow-[0_4px_0_rgba(0,0,0,0.35)]">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                Surprising Sanskrit Word Cousins
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                Tap any tile to hear ancient Sanskrit words related to everyday English.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
              {cousinWords.map((word, idx) => {
                const paletteKey = COUSIN_PALETTE_CYCLE[idx % COUSIN_PALETTE_CYCLE.length];
                const style = PALETTE_STYLES[paletteKey];
                const isActive = activeCousinId === word.id;

                return (
                  <motion.div
                    key={word.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleTapCousinWord(word.id, word.devanagari, word.phonetic)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleTapCousinWord(word.id, word.devanagari, word.phonetic);
                      }
                    }}
                    whileHover={{ y: -2, scale: 1.01 }}
                    whileTap={{ y: 2, scale: 0.98 }}
                    transition={MINI_TILE_SPRING}
                    className={`group text-left h-full p-2.5 sm:p-3 rounded-[16px] border-2 transition-shadow flex flex-col justify-between gap-2 cursor-pointer ${style.surface} ${style.border} ${style.shadow3D} ${
                      isActive ? style.activeGlow : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-xl border-2 flex items-center justify-center shrink-0 ${style.medallion}`}
                        >
                          <WordVisual word={word} size="xs" />
                        </span>
                        <span className="font-devanagari text-base font-extrabold text-slate-900 dark:text-white truncate">
                          {word.devanagari}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <DeveloperEditTrigger
                          size="xs"
                          target={{
                            itemKey: `word:${word.id}`,
                            sectionLabel: 'Vocabulary',
                            topicLabel: word.category,
                            itemLabel: `${word.devanagari} (${word.english})`,
                            sanskritText: word.devanagari,
                            phoneticHint: word.phonetic,
                            defaultEmoji: word.emoji,
                          }}
                        />
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${style.speakBtn}`}
                        >
                          <Volume2 className={`w-3.5 h-3.5 ${isActive ? 'animate-pulse' : ''}`} />
                        </span>
                      </div>
                    </div>

                    <div>
                      <div className={`text-xs font-extrabold truncate ${style.accentText}`}>
                        {word.phonetic} → {word.english}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug line-clamp-2 mt-0.5">
                        {word.funFact}
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* LEVEL 2: Word Tiles Inside Selected Category (or Live Search Results) */
        <div className="space-y-3.5">
          {/* Vachana (Singular / Plural) Filter Bar */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div
              role="group"
              aria-label="Filter by grammatical number"
              className="flex items-center p-1 bg-[#EAE3D2] dark:bg-[#212A3E] rounded-xl gap-1 overflow-x-auto no-scrollbar max-w-full"
            >
              {(
                [
                  { id: 'all', label: `All (${filteredWords.length})` },
                  { id: 'ekavachana', label: 'एकवचनम् · Singular' },
                  { id: 'bahuvachana', label: 'बहुवचनम् · Plural' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    playPop();
                    setVachanaFilter(tab.id);
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    vachanaFilter === tab.id
                      ? 'bg-white dark:bg-[#182030] text-[#0F766E] dark:text-teal-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {(query || vachanaFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setVachanaFilter('all');
                  setVisibleCount(PAGE_SIZE);
                }}
                className="min-h-[36px] text-xs font-bold text-[#0F766E] dark:text-teal-300 hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>

          {filteredWords.length === 0 ? (
            <div className="bg-white dark:bg-[#182030] border-2 border-slate-200 dark:border-white/10 rounded-2xl p-8 text-center">
              <p className="text-slate-600 dark:text-slate-300 font-semibold">
                No Sanskrit words matched your filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setVachanaFilter('all');
                  chooseCategory(null);
                }}
                className="mt-3 min-h-[40px] px-4 py-2 text-sm font-bold text-[#0F766E] dark:text-teal-300 hover:underline cursor-pointer"
              >
                Back to Vocabulary Categories
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                {visibleWords.map((word) => {
                  const isLearned = learnedSet.has(word.id);
                  const isSpoken = practicedWordIds.includes(word.id);
                  const isCelebrating = justLearnedId === word.id;
                  const style = isLearned ? PALETTE_STYLES.emerald : getCategoryPalette(word.category);

                  return (
                    <motion.div
                      key={word.id}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        speakSanskrit(
                          word.devanagari,
                          word.phonetic,
                          'sanskrit',
                          undefined,
                          `word:${word.id}`,
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          speakSanskrit(
                            word.devanagari,
                            word.phonetic,
                            'sanskrit',
                            undefined,
                            `word:${word.id}`,
                          );
                        }
                      }}
                      whileHover={{ y: -3, scale: 1.01 }}
                      whileTap={{ y: 2, scale: 0.98 }}
                      transition={MINI_TILE_SPRING}
                      aria-label={`Hear ${word.english} (${word.devanagari}) in Sanskrit`}
                      className={`relative h-full rounded-[18px] sm:rounded-[22px] border-2 p-2.5 sm:p-3.5 flex flex-col justify-between gap-2.5 transition-shadow will-change-transform cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007AFF] ${style.surface} ${style.border} ${style.shadow3D} ${
                        isCelebrating ? style.activeGlow : ''
                      }`}
                    >
                      <AnimatePresence>
                        {isCelebrating && (
                          <motion.div
                            initial={{ opacity: 0, y: 8, scale: 0.7 }}
                            animate={{ opacity: 1, y: -10, scale: 1.05 }}
                            exit={{ opacity: 0, y: -22, scale: 0.9 }}
                            transition={{ duration: 0.45 }}
                            className="pointer-events-none absolute -top-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-xl bg-amber-400 text-amber-950 text-[10px] sm:text-xs font-extrabold shadow-md"
                          >
                            <Star className="w-3 h-3 fill-amber-950" />
                            +1 ⭐
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          <span className="font-devanagari text-slate-600 dark:text-slate-300 truncate">
                            {word.vachana === 'bahuvachana' ? 'बहुवचनम्' : 'एकवचनम्'}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleWord(word.id, isLearned);
                            }}
                            aria-label={isLearned ? `Unmark ${word.english} as learned` : `Mark ${word.english} as learned`}
                            className={`inline-flex items-center gap-1 min-h-[32px] px-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors shrink-0 ${
                              isLearned
                                ? 'text-[#15803D] bg-emerald-50/90 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {isLearned ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" />
                                <span className="hidden sm:inline">Learned</span>
                              </>
                            ) : (
                              <>
                                <Circle className="w-3.5 h-3.5 text-slate-400" />
                                <span className="hidden sm:inline">Learn</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="flex items-start gap-2 min-w-0">
                          <div
                            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border-2 flex items-center justify-center shrink-0 shadow-xs ${style.medallion}`}
                          >
                            <WordVisual word={word} size="sm" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <h2 className="font-devanagari text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-tight break-words">
                              {word.devanagari}
                            </h2>
                            <p className={`text-[11px] sm:text-xs font-bold mt-0.5 break-words ${style.accentText}`}>
                              {word.phonetic}
                            </p>
                            <p className="font-display text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100 mt-0.5 leading-snug line-clamp-2">
                              {word.english}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div
                        className="pt-2 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="font-devanagari text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate">
                          {word.syllables.map((s) => s.dev).join(' + ')}
                        </span>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <DeveloperEditTrigger
                            size="xs"
                            target={{
                              itemKey: `word:${word.id}`,
                              sectionLabel: 'Vocabulary',
                              topicLabel: word.category,
                              itemLabel: `${word.devanagari} (${word.english})`,
                              sanskritText: word.devanagari,
                              phoneticHint: word.phonetic,
                              defaultEmoji: word.emoji,
                            }}
                          />
                          <AudioSpeakerButton
                            text={word.devanagari}
                            phoneticHint={word.phonetic}
                            audioItemKey={`word:${word.id}`}
                            size="sm"
                            variant="teal"
                            ariaLabel={`Listen to ${word.english} (${word.devanagari}) in Sanskrit`}
                            title="Hear pronunciation"
                          />

                          {onPracticeWord && (
                            <motion.button
                              type="button"
                              whileHover={{ scale: 1.06 }}
                              whileTap={{ y: 2, scale: 0.94 }}
                              transition={MINI_TILE_SPRING}
                              onClick={() => {
                                playPop();
                                onPracticeWord(word.id);
                              }}
                              className={`min-w-[38px] min-h-[38px] w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                                isSpoken
                                  ? 'bg-emerald-100 dark:bg-emerald-950/70 text-[#15803D] dark:text-emerald-300 shadow-[0_2px_0_#10B981]'
                                  : 'bg-white dark:bg-[#212A3E] hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[#E11D48] dark:text-rose-300 border border-rose-200 dark:border-rose-500/35 shadow-[0_2px_0_#FB7185]'
                              }`}
                              aria-label={`Practice speaking ${word.english} with microphone`}
                              title="Practice speaking with microphone"
                            >
                              <Mic className="w-4 h-4" />
                            </motion.button>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {remaining > 0 && (
                <div className="flex justify-center pt-2">
                  <motion.button
                    type="button"
                    whileHover={{ y: -2, scale: 1.02 }}
                    whileTap={{ y: 2, scale: 0.98 }}
                    transition={MINI_TILE_SPRING}
                    onClick={() => {
                      playPop();
                      setVisibleCount((prev) => prev + PAGE_SIZE);
                    }}
                    className="min-h-[44px] px-6 py-2.5 bg-white dark:bg-[#182030] border-2 border-teal-300 dark:border-teal-500/40 hover:border-[#0F766E] text-[#0F766E] dark:text-teal-300 text-sm font-extrabold rounded-2xl shadow-[0_3px_0_#0F766E] transition-all cursor-pointer tabular-nums"
                  >
                    Show More Words ({remaining} remaining)
                  </motion.button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
};
