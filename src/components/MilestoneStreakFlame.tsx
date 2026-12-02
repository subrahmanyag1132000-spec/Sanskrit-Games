import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Flame } from 'lucide-react';

interface MilestoneStreakFlameProps {
  streak: number;
}

const EMBER_SPARKS = [
  { id: 'left', dx: -6, peakY: -13, delay: 0, duration: 1.05, size: 'w-1 h-1', color: 'bg-amber-400' },
  { id: 'center', dx: 1, peakY: -16, delay: 0.35, duration: 1.15, size: 'w-1.5 h-1.5', color: 'bg-orange-500' },
  { id: 'right', dx: 6, peakY: -12, delay: 0.65, duration: 0.95, size: 'w-1 h-1', color: 'bg-yellow-400' },
  { id: 'super', dx: -2, peakY: -18, delay: 0.2, duration: 1.25, size: 'w-1 h-1', color: 'bg-red-500' },
] as const;

export const MilestoneStreakFlame: React.FC<MilestoneStreakFlameProps> = ({ streak }) => {
  const prefersReducedMotion = useReducedMotion();
  const isMilestone = streak > 0 && streak % 5 === 0;
  const isSuperMilestone = streak > 0 && streak % 10 === 0;

  if (!isMilestone) {
    return (
      <span className="inline-flex items-center gap-1 tabular-nums">
        <Flame className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-hidden="true" />
        <span>{streak} day streak</span>
      </span>
    );
  }

  const activeEmbers = isSuperMilestone ? EMBER_SPARKS : EMBER_SPARKS.slice(0, 3);
  const shouldAnimate = !prefersReducedMotion;

  return (
    <span
      className="inline-flex items-center gap-1.5 tabular-nums"
      title={
        isSuperMilestone
          ? `${streak}-day super streak milestone!`
          : `${streak}-day streak milestone!`
      }
    >
      <span className="relative inline-flex items-center justify-center w-5 h-5 shrink-0" aria-hidden="true">
        {/* Soft warm fire aura */}
        <motion.span
          className={`pointer-events-none absolute inset-0 rounded-full blur-[3px] ${
            isSuperMilestone ? 'bg-orange-500/45' : 'bg-amber-400/40'
          }`}
          animate={
            shouldAnimate
              ? {
                  scale: isSuperMilestone ? [0.95, 1.45, 1.1, 1.55, 0.95] : [0.9, 1.3, 1.05, 1.35, 0.9],
                  opacity: [0.45, 0.85, 0.55, 0.9, 0.45],
                }
              : undefined
          }
          transition={
            shouldAnimate
              ? {
                  duration: isSuperMilestone ? 1.1 : 1.35,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }
              : undefined
          }
        />

        {/* Rising ember sparks */}
        {shouldAnimate &&
          activeEmbers.map((ember) => (
            <motion.span
              key={ember.id}
              className={`pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 rounded-full ${ember.size} ${ember.color}`}
              initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
              animate={{
                x: [0, ember.dx * 0.55, ember.dx],
                y: [0, ember.peakY * 0.55, ember.peakY],
                opacity: [0, 1, 0],
                scale: [0.4, 1.1, 0.2],
              }}
              transition={{
                duration: ember.duration,
                delay: ember.delay,
                repeat: Infinity,
                ease: 'easeOut',
              }}
            />
          ))}

        {/* Outer flickering flame */}
        <motion.span
          className="relative inline-flex items-center justify-center origin-bottom"
          animate={
            shouldAnimate
              ? {
                  scale: isSuperMilestone ? [1, 1.24, 1.06, 1.32, 1] : [1, 1.18, 1.04, 1.24, 1],
                  rotate: isSuperMilestone ? [0, -8, 6, -5, 0] : [0, -6, 4, -4, 0],
                  y: [0, -1.5, -0.5, -2, 0],
                }
              : undefined
          }
          transition={
            shouldAnimate
              ? {
                  duration: isSuperMilestone ? 0.9 : 1.1,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }
              : undefined
          }
        >
          <Flame
            className={`w-4 h-4 ${
              isSuperMilestone
                ? 'text-red-600 fill-orange-500'
                : 'text-orange-600 fill-amber-400'
            }`}
          />
        </motion.span>

        {/* Inner golden-yellow hot core */}
        <motion.span
          className="pointer-events-none absolute bottom-0.5 inline-flex items-center justify-center origin-bottom"
          animate={
            shouldAnimate
              ? {
                  scale: [0.85, 1.12, 0.92, 1.18, 0.85],
                  rotate: [0, 5, -4, 3, 0],
                  opacity: [0.85, 1, 0.8, 1, 0.85],
                }
              : undefined
          }
          transition={
            shouldAnimate
              ? {
                  duration: isSuperMilestone ? 0.72 : 0.88,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }
              : undefined
          }
        >
          <Flame className="w-2.5 h-2.5 text-amber-300 fill-yellow-200" />
        </motion.span>
      </span>

      <span className={isSuperMilestone ? 'font-extrabold text-red-700' : 'font-bold text-orange-700'}>
        {streak} day streak
      </span>
      <span aria-hidden="true" className="text-orange-400">
        ·
      </span>
      <span className={isSuperMilestone ? 'font-extrabold text-red-700' : 'font-bold text-orange-700'}>
        {isSuperMilestone ? 'Super Milestone!' : 'Milestone!'}
      </span>
    </span>
  );
};
