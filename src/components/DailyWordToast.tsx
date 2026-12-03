import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BookOpen, Volume2, X } from 'lucide-react';
import type { SanskritWord } from '../data/sanskritData';
import { getWordTopicLabel } from '../utils/quizOptions';
import { playPop, speakSanskrit } from '../utils/sound';
import { WordVisual } from './WordVisual';

interface DailyWordToastProps {
  word: SanskritWord | null;
  visible: boolean;
  onDismiss: () => void;
  onOpenWordbook: () => void;
}

const AUTO_DISMISS_MS = 10000;

/**
 * Compact, non-intrusive 'Daily Word' toast shown when the user first opens ShabdaFun,
 * highlighting a random Sanskrit word from the database with spoken audio and quick dismissal.
 */
export const DailyWordToast: React.FC<DailyWordToastProps> = ({
  word,
  visible,
  onDismiss,
  onOpenWordbook,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [isPaused, setIsPaused] = useState(false);
  const [remainingMs, setRemainingMs] = useState(AUTO_DISMISS_MS);

  // Reset countdown whenever a new word toast appears
  useEffect(() => {
    if (visible && word) {
      setRemainingMs(AUTO_DISMISS_MS);
    }
  }, [visible, word?.id]);

  // Smooth auto-dismiss countdown that pauses cleanly on hover or keyboard focus
  useEffect(() => {
    if (!visible || !word || isPaused) return;
    const tickMs = 100;
    const interval = window.setInterval(() => {
      setRemainingMs((prev) => Math.max(0, prev - tickMs));
    }, tickMs);
    return () => window.clearInterval(interval);
  }, [visible, word, isPaused]);

  // Dismiss cleanly in an effect once countdown reaches 0 (never inside a state updater)
  useEffect(() => {
    if (visible && word && remainingMs === 0) {
      onDismiss();
    }
  }, [visible, word, remainingMs, onDismiss]);

  // Allow Escape key to dismiss cleanly
  useEffect(() => {
    if (!visible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [visible, onDismiss]);

  const progressRatio = Math.max(0, Math.min(1, remainingMs / AUTO_DISMISS_MS));

  return (
    <AnimatePresence>
      {visible && word && (
        <motion.aside
          key={`daily-word-toast-${word.id}`}
          role="status"
          aria-live="polite"
          aria-label={`Daily Sanskrit Word: ${word.devanagari}, meaning ${word.english}`}
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 360, damping: 26 }}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onFocusCapture={() => setIsPaused(true)}
          onBlurCapture={() => setIsPaused(false)}
          className="fixed bottom-[74px] md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:w-[360px] z-40 rounded-[22px] border-2 border-amber-300/90 dark:border-amber-500/40 bg-gradient-to-b from-amber-50/95 via-white to-orange-50/90 dark:from-[#262118]/95 dark:via-[#1C1C1E]/95 dark:to-[#1C1C1E]/95 shadow-[0_6px_0_rgba(217,119,6,0.26),0_20px_32px_-12px_rgba(15,23,42,0.28)] overflow-hidden backdrop-blur-md"
        >
          {/* Subtle top glossy sheen matching arcade tiles */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 top-0 h-3 rounded-b-full bg-white/75 dark:bg-white/5"
          />

          <div className="relative p-4 space-y-3">
            {/* Quiet unboxed kicker + close button */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300 min-w-0 truncate">
                <span>Daily Word</span>
                <span aria-hidden="true" className="text-amber-400">
                  ·
                </span>
                <span className="font-semibold text-slate-600 dark:text-zinc-400 truncate">
                  {getWordTopicLabel(word)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  playPop();
                  onDismiss();
                }}
                aria-label="Dismiss daily word notification"
                className="w-8 h-8 -mr-1 -mt-1 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-amber-100/70 dark:hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Word highlight row */}
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-white dark:bg-[#2C2C2E] border-2 border-amber-200/90 dark:border-amber-500/30 shadow-xs flex items-center justify-center shrink-0">
                <WordVisual word={word} size="md" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="font-devanagari text-2xl font-extrabold text-slate-900 dark:text-white leading-tight">
                    {word.devanagari}
                  </span>
                  <span className="text-xs font-semibold text-amber-800/90 dark:text-amber-300">
                    {word.phonetic}
                  </span>
                </div>
                <div className="font-display text-base font-extrabold text-slate-800 dark:text-zinc-100 leading-snug mt-0.5 truncate">
                  {word.english}
                </div>
                {word.funFact && (
                  <p className="text-xs text-slate-600 dark:text-zinc-400 leading-snug line-clamp-2 mt-1">
                    {word.funFact}
                  </p>
                )}
              </div>
            </div>

            {/* Compact interactive actions */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setRemainingMs(AUTO_DISMISS_MS);
                  speakSanskrit(word.devanagari, word.phonetic);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.98] rounded-xl shadow-[0_3px_0_#0051A8] transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007AFF]"
              >
                <Volume2 className="w-3.5 h-3.5" />
                Listen
              </button>

              <button
                type="button"
                onClick={() => {
                  playPop();
                  onDismiss();
                  onOpenWordbook();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-amber-900 dark:text-amber-300 hover:text-amber-950 dark:hover:text-amber-200 hover:bg-amber-100/80 dark:hover:bg-amber-500/15 rounded-xl transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
              >
                <BookOpen className="w-3.5 h-3.5" />
                Wordbook
              </button>
            </div>
          </div>

          {/* Subtle auto-dismiss timer bar */}
          <div aria-hidden="true" className="h-1 w-full bg-amber-100 dark:bg-amber-950/60">
            <div
              className="h-full bg-amber-400 transition-[width] duration-100 ease-linear"
              style={{ width: `${progressRatio * 100}%` }}
            />
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
