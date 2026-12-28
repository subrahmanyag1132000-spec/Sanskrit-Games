/**
 * Shared Motion Design Tokens for ShabdaFun.
 *
 * Calibrated for smooth, natural, unhurried transitions across desktop, tablet, and mobile:
 * - Button interactions: 240–280 ms
 * - Card hover & selection: 360–420 ms
 * - Modal & panel transitions: 440–500 ms
 * - Page & section horizontal glide: 440 ms (critically-damped native spring, zero bounce)
 * - Decorative ambient motion: 2.8–4.8 s
 *
 * All transitions favor GPU-composited properties (transform, opacity)
 * and automatically collapse when the user enables prefers-reduced-motion.
 */

export const MOTION_EASE_SMOOTH: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const MOTION_EASE_GENTLE: [number, number, number, number] = [0.25, 0.8, 0.25, 1];
export const MOTION_EASE_NATIVE_GLIDE: [number, number, number, number] = [0.32, 0.72, 0, 1];

export const SCREEN_SLIDE_DURATION = 0.44;

export const SCREEN_SLIDE_SPRING = {
  type: 'spring' as const,
  visualDuration: SCREEN_SLIDE_DURATION,
  bounce: 0,
};

export const SCREEN_SLIDE_TRANSITION = SCREEN_SLIDE_SPRING;

export const SCREEN_SLIDE_ENTER_TRANSITION = {
  x: SCREEN_SLIDE_SPRING,
  scale: { duration: 0.38, ease: MOTION_EASE_NATIVE_GLIDE },
  opacity: { duration: 0.24, ease: MOTION_EASE_SMOOTH },
} as const;

export const SCREEN_SLIDE_EXIT_TRANSITION = {
  x: {
    type: 'spring' as const,
    visualDuration: 0.42,
    bounce: 0,
  },
  scale: { duration: 0.36, ease: MOTION_EASE_NATIVE_GLIDE },
  opacity: { duration: 0.22, ease: [0.32, 0, 0.67, 0] as [number, number, number, number] },
} as const;

export const MOTION_DURATIONS = {
  button: 0.26,
  card: 0.38,
  cardMedia: 0.42,
  question: 0.4,
  modalEnter: 0.46,
  modalExit: 0.34,
  backdrop: 0.42,
  screenSlide: SCREEN_SLIDE_DURATION,
  pageEnter: SCREEN_SLIDE_DURATION,
  pageExit: 0.42,
  gameEnter: SCREEN_SLIDE_DURATION,
  gameExit: 0.42,
  gameReturnEnter: SCREEN_SLIDE_DURATION,
  gameReturnExit: 0.42,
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
