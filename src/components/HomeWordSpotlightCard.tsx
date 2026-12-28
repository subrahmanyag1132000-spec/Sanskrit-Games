import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight } from 'lucide-react';
import type { SanskritWord } from '../data/sanskritData';
import { WordVisual } from './WordVisual';
import { AutoFitDevanagariWord } from './ReferenceWordCard';
import { AnimatedHeartButton, AnimatedSpeakerButton } from './WordCardActionButtons';
import { DeveloperEditTrigger } from './developer/DeveloperEditTrigger';
import { playPop, speakSanskrit } from '../utils/sound';
import { preloadUpcomingHomeWords } from '../utils/homeWordRotation';

interface HomeWordSpotlightCardProps {
  word: SanskritWord;
  isFavorite: boolean;
  onToggleFavorite: (wordId: string) => void;
  onNextWord: () => void;
}

/**
 * Prominent Home Screen "Word of the Moment" card showcasing the selected
 * Sanskrit vocabulary word's own large, full-frame animated visual (never an
 * unrelated decorative illustration), clear Devanagari + transliteration +
 * English meaning, the shared Words-section Like & Sound animated buttons,
 * and an accessible Next control.
 */
export const HomeWordSpotlightCard: React.FC<HomeWordSpotlightCardProps> = ({
  word,
  isFavorite,
  onToggleFavorite,
  onNextWord,
}) => {
  // Silently pre-warm the next 2 queued vocabulary animations for instant Next taps
  useEffect(() => {
    preloadUpcomingHomeWords(2);
  }, [word.id]);

  const handlePlayWord = () => {
    speakSanskrit(word.devanagari, word.phonetic, 'sanskrit', undefined, `word:${word.id}`);
  };

  return (
    <article
      aria-label={`Word of the Moment: ${word.devanagari} (${word.english})`}
      className="md:col-span-5 flex flex-col rounded-[24px] sm:rounded-[28px] border-2 border-teal-200/80 dark:border-teal-500/25 bg-white/90 dark:bg-[#152036]/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_5px_0_rgba(15,118,110,0.14),0_18px_36px_-18px_rgba(15,23,42,0.16)] overflow-visible relative"
    >
      {/* Large Prominent Animated Vocabulary Visual Stage (Main Attraction) */}
      <div
        role="button"
        tabIndex={0}
        onClick={handlePlayWord}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handlePlayWord();
          }
        }}
        aria-label={`Tap illustration to hear ${word.devanagari} (${word.english})`}
        className="relative w-full aspect-[4/3] sm:aspect-[16/10] md:aspect-auto md:flex-1 md:min-h-[200px] rounded-t-[22px] sm:rounded-t-[26px] bg-gradient-to-b from-[#F0FDFA] via-[#FFFDF7] to-[#EFF6FF]/90 dark:from-[#10262A] dark:via-[#121D30] dark:to-[#132238] flex flex-col cursor-pointer select-none overflow-hidden group focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0F766E]"
      >
        {/* Clean unboxed top metadata strip (zero pill badges) */}
        <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-3 pb-1 text-[11px] font-semibold">
          <p className="min-w-0 truncate text-[#0F766E] dark:text-teal-300">
            <span>Word of the Moment</span>
            <span aria-hidden="true" className="mx-1.5 opacity-45">
              ·
            </span>
            <span className="text-slate-500 dark:text-slate-400 font-medium">{word.category}</span>
          </p>
          <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
            <DeveloperEditTrigger
              size="xs"
              target={{
                itemKey: `word:${word.id}`,
                sectionLabel: 'Vocabulary',
                topicLabel: 'Word of the Moment',
                itemLabel: `${word.devanagari} (${word.english})`,
                sanskritText: word.devanagari,
                phoneticHint: word.phonetic,
                defaultEmoji: word.emoji,
              }}
            />
          </div>
        </div>

        {/* Full-frame, uncropped animated visual for the selected Sanskrit word */}
        <div className="relative flex-1 min-h-0 w-full flex items-center justify-center px-5 pb-4 pt-1 sm:px-7 sm:pb-5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={word.id}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="w-full h-full max-w-[260px] sm:max-w-[280px] max-h-[210px] sm:max-h-[225px] flex items-center justify-center transition-transform duration-200 group-hover:scale-[1.02]"
            >
              <WordVisual
                key={word.id}
                word={word}
                size="card"
                rounded={false}
                eager
                className="w-full h-full pointer-events-none"
              />
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Word Details & Action Controls (reuses Words-section Like & Sound animations) */}
      <div className="relative z-10 p-4 sm:p-4.5 rounded-b-[22px] sm:rounded-b-3xl bg-gradient-to-r from-[#EFF6FF]/60 via-white/75 to-amber-50/45 dark:from-[#162238]/75 dark:via-[#182030]/75 dark:to-[#1F2430]/75 border-t border-slate-900/[0.07] dark:border-white/[0.1] space-y-3">
        <div className="flex items-start justify-between gap-2.5 sm:gap-3">
          <div className="min-w-0 flex-1 space-y-0.5">
            <AutoFitDevanagariWord
              text={word.devanagari}
              maxFontPx={32}
              align="left"
              className="text-slate-900 dark:text-white leading-tight"
            />
            <div className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5 text-xs">
              <span className="font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                {word.phonetic}
              </span>
              {word.iast && word.iast.toLowerCase() !== word.phonetic.toLowerCase() && (
                <>
                  <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">
                    ·
                  </span>
                  <span className="font-medium text-slate-500 dark:text-slate-400">
                    {word.iast}
                  </span>
                </>
              )}
            </div>
            <p className="text-sm sm:text-[15px] font-bold text-slate-800 dark:text-slate-100 leading-snug pt-0.5">
              {word.english}
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 pt-0.5">
            <AnimatedHeartButton
              wordId={word.id}
              wordLabel={word.devanagari}
              isFavorite={isFavorite}
              onToggleFavorite={onToggleFavorite}
              size="md"
            />
            <AnimatedSpeakerButton
              wordId={word.id}
              devanagari={word.devanagari}
              phonetic={word.phonetic}
              size="md"
            />
            <button
              type="button"
              onClick={() => {
                playPop();
                onNextWord();
              }}
              aria-label="Show next Sanskrit word"
              className="glass-control arcade-press min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl inline-flex items-center justify-center gap-1 text-xs sm:text-[13px] font-bold text-slate-800 dark:text-slate-100 hover:text-[#0F766E] dark:hover:text-teal-300 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
