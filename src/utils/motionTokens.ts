/**
 * Shared Motion Design Tokens for ShabdaFun.
 *
 * Calibrated for smooth, natural, unhurried transitions across desktop, tablet, and mobile:
 * - Button interactions: 240–280 ms
 * - Card hover & selection: 360–420 ms
 * - Modal & panel transitions: 440–500 ms
 * - Page & game transitions: 580–680 ms
 * - Decorative ambient motion: 2.8–4.8 s
 *
 * All transitions favor GPU-composited properties (transform, opacity)
 * and automatically collapse when the user enables prefers-reduced-motion.
 */

export const MOTION_EASE_SMOOTH: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const MOTION_EASE_GENTLE: [number, number, number, number] = [0.25, 0.8, 0.25, 1];

export const MOTION_DURATIONS = {
  button: 0.26,
  card: 0.38,
  cardMedia: 0.42,
  question: 0.4,
  modalEnter: 0.46,
  modalExit: 0.34,
  backdrop: 0.42,
  pageEnter: 0.58,
  pageExit: 0.4,
  gameEnter: 0.66,
  gameExit: 0.46,
  gameReturnEnter: 0.62,
  gameReturnExit: 0.44,
  progressBar: 0.62,
  decorativeBreathing: 3.4,
} as const;

export const BUTTON_MOTION_TRANSITION = {
  duration: MOTION_DURATIONS.button,
  ease: MOTION_EASE_SMOOTH,
} as const;

export const CARD_MOTION_TRANSITION = {
  duration: MOTION_DURATIONS.card,
  ease: MOTION_EASE_SMOOTH,
} as const;

export const QUESTION_STAGE_TRANSITION = {
  duration: MOTION_DURATIONS.question,
  ease: MOTION_EASE_SMOOTH,
} as const;

export const MODAL_BACKDROP_TRANSITION = {
  duration: MOTION_DURATIONS.backdrop,
  ease: MOTION_EASE_GENTLE,
} as const;

export const MODAL_PANEL_TRANSITION = {
  duration: MOTION_DURATIONS.modalEnter,
  ease: MOTION_EASE_SMOOTH,
} as const;

export const MODAL_EXIT_TRANSITION = {
  duration: MOTION_DURATIONS.modalExit,
  ease: MOTION_EASE_GENTLE,
} as const;

export const PROGRESS_BAR_TRANSITION = {
  duration: MOTION_DURATIONS.progressBar,
  ease: MOTION_EASE_SMOOTH,
} as const;

export const MODAL_OVERLAY_VARIANTS = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: MODAL_BACKDROP_TRANSITION,
  },
  exit: {
    opacity: 0,
    transition: { duration: MOTION_DURATIONS.modalExit, ease: MOTION_EASE_GENTLE },
  },
};

export const MODAL_PANEL_VARIANTS = {
  initial: { opacity: 0, scale: 0.96, y: 14 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: MODAL_PANEL_TRANSITION,
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 10,
    transition: MODAL_EXIT_TRANSITION,
  },
};

export const FLOATING_PANEL_VARIANTS = {
  initial: { opacity: 0, scale: 0.96, y: 18 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: MODAL_PANEL_TRANSITION,
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 12,
    transition: MODAL_EXIT_TRANSITION,
  },
};

export function cardEntranceTransition(index: number, baseDelay = 0.04) {
  return {
    duration: MOTION_DURATIONS.card,
    delay: Math.min(index, 8) * baseDelay,
    ease: MOTION_EASE_SMOOTH,
  };
}
