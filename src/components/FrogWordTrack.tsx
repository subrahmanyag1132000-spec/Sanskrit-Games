import React, { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { MandukaFrog, type FrogPose } from './MandukaFrog';
import { MOTION_EASE_SMOOTH } from '../utils/motionTokens';

export interface FrogTrackWord {
  id: string;
  devanagari: string;
  english: string;
}

interface FrogWordTrackProps {
  words: FrogTrackWord[];
  /** Index of the lily pad the frog is currently perched on (0..words.length) */
  frogIndex: number;
  /** Result per answered word index: true = correct, false = wrong */
  results: boolean[];
  /** Optional goal label at the end of the pond */
  goalEmoji?: string;
}

/**
 * Compact pond stepping-stone track where Manduka visibly leaps in a parabolic arc
 * from one Sanskrit word lily pad to the next as the player answers.
 */
export const FrogWordTrack: React.FC<FrogWordTrackProps> = ({
  words,
  frogIndex,
  results,
  goalEmoji = '🪷',
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [prevIndex, setPrevIndex] = useState(frogIndex);
  const [isHopping, setIsHopping] = useState(false);

  const totalStops = words.length + 1; // Word pads + final Golden Lotus pad
  const clampedIndex = Math.max(0, Math.min(frogIndex, words.length));

  useEffect(() => {
    if (clampedIndex !== prevIndex) {
      setIsHopping(true);
      setPrevIndex(clampedIndex);
      const timer = window.setTimeout(() => {
        setIsHopping(false);
      }, 520);
      return () => window.clearTimeout(timer);
    }
  }, [clampedIndex, prevIndex]);

  // Center percentage for each stepping stone in a flex-1 row
  const frogLeftPercent = ((clampedIndex + 0.5) / totalStops) * 100;
  const lastAnswerResult = clampedIndex > 0 ? results[clampedIndex - 1] : undefined;

  const frogPose: FrogPose = isHopping
    ? 'jumping'
    : lastAnswerResult === false
      ? 'splash'
      : clampedIndex > 0
        ? 'happy'
        : 'idle';

  return (
    <div
      className="relative rounded-xl bg-gradient-to-b from-[#DCF3FF] to-[#B7E6F7] border border-sky-200/90 px-2 sm:px-3 pt-9 pb-3 overflow-hidden"
      aria-label={`Frog is on word ${Math.min(clampedIndex + 1, words.length)} of ${words.length}`}
    >
      {/* Subtle pond ripple accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-1/2 h-px bg-white/45 rounded-full"
      />

      {/* Animated Frog leaping from word to word */}
      <motion.div
        className="pointer-events-none absolute top-1 z-20 -translate-x-1/2"
        initial={false}
        animate={{
          left: `${frogLeftPercent}%`,
        }}
        transition={
          prefersReducedMotion
            ? { duration: 0.15 }
            : {
                duration: 0.52,
                ease: MOTION_EASE_SMOOTH,
              }
        }
      >
        {/* Parabolic vertical arc on each hop */}
        <motion.div
          key={`hop-${clampedIndex}`}
          initial={false}
          animate={
            prefersReducedMotion || clampedIndex === 0
              ? { y: 0, scaleY: 1, scaleX: 1, rotate: 0 }
              : {
                  y: [0, -24, -4, 0],
                  scaleY: [0.82, 1.16, 0.88, 1],
                  scaleX: [1.14, 0.9, 1.08, 1],
                  rotate: [0, 10, -4, 0],
                }
          }
          transition={{ duration: 0.56, times: [0, 0.45, 0.82, 1], ease: MOTION_EASE_SMOOTH }}
        >
          <MandukaFrog pose={frogPose} className="w-10 h-9" />
        </motion.div>
      </motion.div>

      {/* Lily Pad Stepping Stones */}
      <div className="relative z-10 flex items-center justify-between gap-1.5 sm:gap-2">
        {words.map((word, idx) => {
          const isCompleted = idx < results.length;
          const wasCorrect = results[idx] === true;
          const isCurrentPad = idx === clampedIndex;
          const showWordText = isCompleted;

          return (
            <div key={word.id} className="flex-1 min-w-0 flex flex-col items-center">
              <div
                className={`relative w-full min-h-[34px] px-1.5 py-1 rounded-full border-2 flex items-center justify-center text-center transition-all ${
                  isCurrentPad
                    ? 'bg-emerald-600 border-emerald-300 text-white shadow-sm scale-[1.03]'
                    : isCompleted && wasCorrect
                      ? 'bg-emerald-700/90 border-emerald-400/80 text-emerald-50'
                      : isCompleted && !wasCorrect
                        ? 'bg-amber-600/90 border-amber-300 text-white'
                        : 'bg-[#15803D]/70 border-[#86EFAC]/60 text-emerald-100'
                }`}
              >
                {/* Landing ripple ring when frog arrives */}
                {isCurrentPad && isHopping && !prefersReducedMotion && (
                  <motion.span
                    key={`ripple-${clampedIndex}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-1 rounded-full border-2 border-white/80"
                    initial={{ scale: 0.75, opacity: 0.9 }}
                    animate={{ scale: 1.35, opacity: 0 }}
                    transition={{ duration: 0.5, ease: 'easeOut' }}
                  />
                )}
                <span className="font-devanagari text-xs sm:text-sm font-bold truncate leading-tight">
                  {showWordText ? word.devanagari : `${idx + 1}`}
                </span>
              </div>
            </div>
          );
        })}

        {/* Final Golden Lotus Goal Pad */}
        <div className="flex-1 min-w-0 flex flex-col items-center">
          <div
            className={`relative w-full min-h-[34px] px-1.5 py-1 rounded-full border-2 flex items-center justify-center transition-all ${
              clampedIndex >= words.length
                ? 'bg-amber-400 border-amber-200 text-amber-950 shadow-sm scale-[1.05]'
                : 'bg-white/75 border-amber-300/80 text-amber-800'
            }`}
            title="Finish!"
          >
            <span className="text-base leading-none" role="img" aria-label="Golden Lotus Goal">
              {goalEmoji}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
