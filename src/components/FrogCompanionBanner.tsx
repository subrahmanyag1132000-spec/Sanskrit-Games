import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { MandukaFrog, type FrogPose } from './MandukaFrog';
import type { FrogFeedbackEmotion } from '../../shared/frogFeedbackEngine';

export type CompanionMood = 'idle' | 'correct' | 'wrong' | 'hopping';

interface FrogCompanionBannerProps {
  mood: CompanionMood;
  mouthOpen: number;
  emotion?: FrogFeedbackEmotion;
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
  emotion,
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
      ? 'bg-emerald-50/95 border-emerald-300/80 text-emerald-950 dark:bg-emerald-950/45 dark:border-emerald-500/40 dark:text-emerald-100'
      : mood === 'wrong'
        ? 'bg-rose-50/90 border-rose-200/90 text-rose-950 dark:bg-rose-950/35 dark:border-rose-500/35 dark:text-rose-100'
        : mood === 'hopping'
          ? 'bg-teal-50/95 border-teal-200/90 text-teal-950 dark:bg-teal-950/40 dark:border-teal-500/35 dark:text-teal-100'
          : 'bg-[#EFF6FF]/95 border-[#BFDBFE] text-slate-900 dark:bg-[#172554]/45 dark:border-[#3B82F6]/35 dark:text-slate-100';

  const titleColor =
    mood === 'correct'
      ? 'text-emerald-800 dark:text-emerald-300'
      : mood === 'wrong'
        ? 'text-rose-800 dark:text-rose-300'
        : mood === 'hopping'
          ? 'text-teal-800 dark:text-teal-300'
          : 'text-[#1D4ED8] dark:text-[#60A5FA]';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`bevel-highlight rounded-2xl border px-4 py-3 flex items-center gap-3.5 transition-colors shadow-[0_4px_12px_-4px_rgba(15,23,42,0.08)] dark:shadow-[0_6px_14px_-4px_rgba(0,0,0,0.38)] ${containerStyle}`}
    >
      {/* Animated Frog perched on a mini 3D pond lily pad */}
      <div className="relative flex flex-col items-center justify-end w-16 h-14 shrink-0">
        {/* Soft pond ripple */}
        <div
          aria-hidden="true"
          className="absolute bottom-0 w-16 h-3.5 rounded-full bg-teal-400/20 dark:bg-teal-400/10"
        />
        {/* 3D Mini lily pad */}
        <div
          aria-hidden="true"
          className="absolute bottom-0.5 w-14 h-3.5 rounded-full bg-gradient-to-b from-emerald-500 to-emerald-700 border border-emerald-300/80 dark:border-emerald-400/40 shadow-[0_2px_0_#064E3B]"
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
            emotion={emotion}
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
          <p className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
            {subtext}
          </p>
        )}
      </div>
    </div>
  );
};
