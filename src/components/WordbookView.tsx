import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Volume2, Search, CheckCircle2, Circle, Star, Mic } from 'lucide-react';
import {
  CATEGORIES,
  SANSKRIT_WORDS,
  type VachanaType,
  type WordCategory,
} from '../data/sanskritData';
import { playPop, speakSanskrit } from '../utils/sound';
import { WordVisual } from './WordVisual';
import {
  getCategoryPalette,
  MINI_TILE_SPRING,
  PALETTE_STYLES,
} from './ArcadeTileElements';

interface WordbookViewProps {
  learnedWordIds: string[];
  practicedWordIds?: string[];
  onToggleLearned: (wordId: string) => void;
  onPracticeWord?: (wordId: string) => void;
}

const PAGE_SIZE = 36;

export const WordbookView: React.FC<WordbookViewProps> = ({
  learnedWordIds,
  practicedWordIds = [],
  onToggleLearned,
  onPracticeWord,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<WordCategory | 'All'>('All');
  const [vachanaFilter, setVachanaFilter] = useState<'all' | VachanaType>('all');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [speakingWordId, setSpeakingWordId] = useState<string | null>(null);
  const [justLearnedId, setJustLearnedId] = useState<string | null>(null);
  const speakTimerRef = useRef<number | null>(null);
  const learnedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (speakTimerRef.current !== null) window.clearTimeout(speakTimerRef.current);
      if (learnedTimerRef.current !== null) window.clearTimeout(learnedTimerRef.current);
    };
  }, []);

  const handleListenWord = useCallback((wordId: string, devanagari: string, phonetic: string) => {
    speakSanskrit(devanagari, phonetic);
    setSpeakingWordId(wordId);
    if (speakTimerRef.current !== null) window.clearTimeout(speakTimerRef.current);
    speakTimerRef.current = window.setTimeout(() => {
      setSpeakingWordId(null);
    }, 1250);
  }, []);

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

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: SANSKRIT_WORDS.length };
    for (const word of SANSKRIT_WORDS) {
      counts[word.category] = (counts[word.category] ?? 0) + 1;
    }
    return counts;
  }, []);

  const vachanaCounts = useMemo(() => {
    let ekavachana = 0;
    let bahuvachana = 0;
    for (const w of SANSKRIT_WORDS) {
      if (w.vachana === 'bahuvachana') bahuvachana++;
      else ekavachana++;
    }
    return { ekavachana, bahuvachana };
  }, []);

  const filteredWords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SANSKRIT_WORDS.filter((word) => {
      const catOk = selectedCategory === 'All' || word.category === selectedCategory;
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
  }, [selectedCategory, vachanaFilter, query]);

  const visibleWords = useMemo(
    () => filteredWords.slice(0, visibleCount),
    [filteredWords, visibleCount],
  );

  const remaining = Math.max(0, filteredWords.length - visibleWords.length);

  return (
    <section className="space-y-6">
      {/* Header & Search */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div>
          <p className="text-sm font-bold text-teal-700">
            संस्कृत चित्रपदकोशः <span aria-hidden="true">·</span> {learnedWordIds.length} of {SANSKRIT_WORDS.length} words learned{' '}
            <span aria-hidden="true">·</span> एकवचनम् & बहुवचनम्
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 mt-1 text-balance">
            Sanskrit Picture Wordbook
          </h1>
          <p className="text-slate-600 mt-2 max-w-2xl">
            Explore all {SANSKRIT_WORDS.length} verified Singular (एकवचनम्) and Plural (बहुवचनम्) words across {CATEGORIES.length} chapters. Tap any tile to hear studio audio, practice speaking into your mic, or mark words learned!
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder="Search English, Sanskrit, or #1–1056..."
            aria-label="Search Sanskrit words"
            className="w-full pl-10 pr-4 py-2.5 bg-white border-2 border-slate-200 rounded-2xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-500 shadow-sm"
          />
        </div>
      </div>

      {/* Vachana (Singular / Plural) Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter by grammatical number"
          className="inline-flex items-center p-1 bg-slate-200/75 rounded-2xl gap-1"
        >
          {(
            [
              { id: 'all', label: `All Forms (${SANSKRIT_WORDS.length})` },
              { id: 'ekavachana', label: `एकवचनम् · Singular (${vachanaCounts.ekavachana})` },
              { id: 'bahuvachana', label: `बहुवचनम् · Plural (${vachanaCounts.bahuvachana})` },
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
              className={`px-3.5 py-1.5 text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap tabular-nums ${
                vachanaFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {(query || selectedCategory !== 'All' || vachanaFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedCategory('All');
              setVachanaFilter('all');
              setVisibleCount(PAGE_SIZE);
            }}
            className="text-xs font-bold text-sky-700 hover:underline cursor-pointer"
          >
            Reset all filters
          </button>
        )}
      </div>

      {/* Chapter Filter Strip */}
      <div className="flex items-center gap-1.5 flex-wrap p-1.5 bg-slate-200/70 rounded-2xl">
        {(['All', ...CATEGORIES] as const).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => {
              playPop();
              setSelectedCategory(cat);
              setVisibleCount(PAGE_SIZE);
            }}
            className={`px-3 py-1.5 text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap tabular-nums ${
              selectedCategory === cat
                ? 'bg-white text-slate-900 shadow-[0_2px_0_rgba(148,163,184,0.35)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {cat} <span className="text-slate-400 font-normal">({categoryCounts[cat] ?? 0})</span>
          </button>
        ))}
      </div>

      {/* Results Count Summary */}
      <div className="flex items-center justify-between text-xs font-bold text-slate-500 tabular-nums">
        <span>
          Showing {visibleWords.length} of {filteredWords.length}{' '}
          {selectedCategory === 'All' ? 'words' : `${selectedCategory} words`}
        </span>
      </div>

      {/* 3D Illustrated Word Tiles Grid */}
      {filteredWords.length === 0 ? (
        <div className="bg-white border-2 border-slate-200 rounded-[24px] p-10 text-center shadow-[0_5px_0_rgba(148,163,184,0.22)]">
          <p className="text-slate-600 font-semibold">No Sanskrit words matched your filter.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedCategory('All');
              setVachanaFilter('all');
              setVisibleCount(PAGE_SIZE);
            }}
            className="mt-3 px-4 py-2 text-sm font-bold text-sky-700 hover:underline cursor-pointer"
          >
            Show all {SANSKRIT_WORDS.length} words
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleWords.map((word) => {
              const isLearned = learnedWordIds.includes(word.id);
              const isSpoken = practicedWordIds.includes(word.id);
              const isSpeaking = speakingWordId === word.id;
              const isCelebrating = justLearnedId === word.id;
              const style = isLearned ? PALETTE_STYLES.emerald : getCategoryPalette(word.category);

              return (
                <motion.article
                  key={word.id}
                  whileHover={{ y: -5, scale: 1.015 }}
                  transition={MINI_TILE_SPRING}
                  className={`relative h-full rounded-[24px] border-2 p-5 flex flex-col justify-between gap-4 transition-shadow will-change-transform ${style.surface} ${style.border} ${style.shadow3D} ${
                    isSpeaking || isCelebrating ? style.activeGlow : ''
                  }`}
                >
                  {/* Glossy inner highlight */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-5 top-1.5 h-2 rounded-full bg-white/80 blur-[1px]"
                  />

                  {/* Mini Star Celebration Pop when marked learned */}
                  <AnimatePresence>
                    {isCelebrating && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.7 }}
                        animate={{ opacity: 1, y: -10, scale: 1.05 }}
                        exit={{ opacity: 0, y: -22, scale: 0.9 }}
                        transition={{ duration: 0.45 }}
                        className="pointer-events-none absolute -top-2 right-4 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-400 text-amber-950 text-xs font-extrabold shadow-md"
                      >
                        <Star className="w-3.5 h-3.5 fill-amber-950" />
                        +1 Star · +10 Coins!
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="space-y-3.5">
                    {/* Top row: chapter & vachana metadata + interactive Learned toggle */}
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-500">
                      <span className="truncate">
                        {word.category} <span aria-hidden="true">·</span>{' '}
                        <span className="font-devanagari text-slate-700">
                          {word.vachana === 'bahuvachana' ? 'बहुवचनम्' : 'एकवचनम्'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleWord(word.id, isLearned)}
                        className={`inline-flex items-center gap-1.5 text-xs font-extrabold cursor-pointer transition-colors shrink-0 ${
                          isLearned ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {isLearned ? (
                          <>
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            Learned
                          </>
                        ) : (
                          <>
                            <Circle className="w-4 h-4 text-slate-400" />
                            Mark Learned
                          </>
                        )}
                      </button>
                    </div>

                    {/* Main Word Display + Glossy Illustration Medallion */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-14 h-14 rounded-2xl border-2 flex items-center justify-center shrink-0 shadow-sm ${style.medallion}`}
                        >
                          <WordVisual word={word} size="md" />
                        </div>
                        <div className="min-w-0">
                          <h2 className="font-devanagari text-2xl sm:text-[1.75rem] font-extrabold text-slate-900 leading-tight break-words">
                            {word.devanagari}
                          </h2>
                          <p className={`text-sm font-bold mt-0.5 break-words ${style.accentText}`}>
                            {word.phonetic}{' '}
                            <span className="text-slate-400 font-medium text-xs">({word.iast})</span>
                          </p>
                          <p className="font-display text-lg font-extrabold text-slate-900 mt-0.5 leading-snug">
                            {word.english}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 shrink-0">
                        <motion.button
                          type="button"
                          whileHover={{ scale: 1.08 }}
                          whileTap={{ y: 2, scale: 0.94 }}
                          transition={MINI_TILE_SPRING}
                          onClick={() => handleListenWord(word.id, word.devanagari, word.phonetic)}
                          className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${style.speakBtn}`}
                          aria-label={`Listen to ${word.english} in Sanskrit`}
                          title="Hear pronunciation"
                        >
                          <Volume2 className={`w-4 h-4 ${isSpeaking ? 'animate-pulse' : ''}`} />
                        </motion.button>

                        {onPracticeWord && (
                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.08 }}
                            whileTap={{ y: 2, scale: 0.94 }}
                            transition={MINI_TILE_SPRING}
                            onClick={() => {
                              playPop();
                              onPracticeWord(word.id);
                            }}
                            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                              isSpoken
                                ? 'bg-emerald-100 text-emerald-800 shadow-[0_2px_0_#10B981]'
                                : 'bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 shadow-[0_2px_0_#FB7185]'
                            }`}
                            aria-label={`Practice speaking ${word.english} with microphone`}
                            title="Practice speaking with microphone"
                          >
                            <Mic className="w-4 h-4" />
                          </motion.button>
                        )}
                      </div>
                    </div>

                    {/* Syllable breakdown */}
                    <div className="flex items-center gap-2 text-xs text-slate-600 pt-1 flex-wrap">
                      <span className="font-bold text-slate-400">Syllables:</span>
                      <span className="font-devanagari font-bold text-slate-800">
                        {word.syllables.map((s) => s.dev).join(' + ')}
                      </span>
                    </div>
                  </div>

                  {/* Book citation or kid-friendly fun fact */}
                  <p className="text-xs leading-relaxed text-slate-600 pt-3 border-t border-slate-200/70">
                    {word.funFact}
                  </p>
                </motion.article>
              );
            })}
          </div>

          {remaining > 0 && (
            <div className="flex justify-center pt-3">
              <motion.button
                type="button"
                whileHover={{ y: -3, scale: 1.02 }}
                whileTap={{ y: 2, scale: 0.98 }}
                transition={MINI_TILE_SPRING}
                onClick={() => {
                  playPop();
                  setVisibleCount((prev) => prev + PAGE_SIZE);
                }}
                className="px-7 py-3.5 bg-gradient-to-b from-white to-sky-50 border-2 border-sky-300 hover:border-sky-400 text-sky-900 text-sm font-extrabold rounded-2xl shadow-[0_5px_0_#0284C7] transition-all cursor-pointer tabular-nums"
              >
                Show More Words ({remaining} remaining)
              </motion.button>
            </div>
          )}
        </>
      )}
    </section>
  );
};
