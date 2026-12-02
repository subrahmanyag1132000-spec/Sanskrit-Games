import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { MandukaFrog, type FrogPose } from './MandukaFrog';

export type CompanionMood = 'idle' | 'correct' | 'wrong' | 'hopping';

interface FrogCompanionBannerProps {
  mood: CompanionMood;
  mouthOpen: number;
  reactionKey: number;
  message: string;
  subtext?: string;
}

/**
 * Friendly animated frog companion strip that gives immediate visual,
 * physical (excited hop + YES nod + sparkles / gentle NO head-shake + wagging hand / next-word hop),
 * and lip-synced speech feedback right inside learning games.
 */
export const FrogCompanionBanner: React.FC<FrogCompanionBannerProps> = ({
  mood,
  mouthOpen,
  reactionKey,
  message,
  subtext,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const frogPose: FrogPose =
    mood === 'correct'
      ? 'happy'
      : mood === 'wrong'
        ? 'wrong'
        : mood === 'hopping'
          ? 'jumping'
          : 'idle';

  const containerStyle =
    mood === 'correct'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
      : mood === 'wrong'
        ? 'bg-amber-50 border-amber-200 text-amber-950'
        : mood === 'hopping'
          ? 'bg-teal-50/90 border-teal-200 text-teal-950'
          : 'bg-sky-50/70 border-sky-200/80 text-slate-800';

  const titleColor =
    mood === 'correct'
      ? 'text-emerald-800'
      : mood === 'wrong'
        ? 'text-amber-800'
        : mood === 'hopping'
          ? 'text-teal-800'
          : 'text-sky-800';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-2xl border px-4 py-3 flex items-center gap-3.5 transition-colors ${containerStyle}`}
    >
      {/* Animated Frog perched on a mini pond lily pad */}
      <div className="relative flex flex-col items-center justify-end w-16 h-14 shrink-0">
        {/* Mini lily pad */}
        <div
          aria-hidden="true"
          className="absolute bottom-0.5 w-14 h-3.5 rounded-full bg-emerald-600/85 border border-emerald-300/80"
        />

        {/* Excited jump animation on correct answer or playful next-word hop */}
        <motion.div
          key={`companion-hop-${mood}-${reactionKey}`}
          className="relative z-10 -mb-0.5"
          animate={
            prefersReducedMotion
              ? { y: 0, scaleX: 1, scaleY: 1 }
              : mood === 'correct'
                ? {
                    y: [0, -18, 0, -10, 0],
                    scaleX: [1.12, 0.9, 1.08, 0.95, 1],
                    scaleY: [0.88, 1.14, 0.92, 1.06, 1],
                  }
                : mood === 'hopping'
                  ? {
                      y: [0, -14, 0],
                      scaleX: [1.08, 0.92, 1],
                      scaleY: [0.92, 1.12, 1],
                    }
                  : { y: 0, scaleX: 1, scaleY: 1 }
          }
          transition={
            mood === 'correct'
              ? { duration: 0.72, times: [0, 0.3, 0.56, 0.78, 1], ease: 'easeOut' }
              : mood === 'hopping'
                ? { duration: 0.44, times: [0, 0.45, 1], ease: 'easeOut' }
                : { duration: 0.2 }
          }
        >
          <MandukaFrog
            pose={frogPose}
            mouthOpen={mouthOpen}
            reactionKey={reactionKey}
            className="w-14 h-12"
          />
        </motion.div>
      </div>

      {/* Friendly Speech Bubble Text */}
      <div className="min-w-0 flex-1">
        <div className={`font-display text-sm sm:text-base font-extrabold leading-snug ${titleColor}`}>
          {message}
        </div>
        {subtext && (
          <p className="text-xs sm:text-sm font-medium text-slate-600 mt-0.5 leading-snug">
            {subtext}
          </p>
        )}
      </div>
    </div>
  );
};
