/**
 * Pure, axis-locking mobile touch & desktop drag swipe controller for the Words deck.
 *
 * Design guarantees:
 * - Completely ignores touches/pointers originating on interactive controls
 *   (Heart button, Speaker button, Devanagari word button, Developer Edit trigger).
 * - Locks strictly to vertical scroll when vertical movement dominates so native
 *   Android & iOS page scrolling stays buttery smooth.
 * - Locks to horizontal swipe only once horizontal intent is unambiguous
 *   (|dx| >= 8px and |dx| > |dy| * 1.15), preventing accidental page scroll or
 *   jitter during horizontal swipes.
 * - Follows the user's finger 1:1 across the card width with gentle rubber-band
 *   damping only past 92% of the card width (no artificial 168px ceiling).
 * - Tracks instantaneous recent flick velocity (EMA) rather than stale whole-gesture
 *   average velocity so both slow-start quick flicks and gentle drags feel natural.
 * - Computes momentum-matched settle durations (220ms–330ms) for consistent, silky motion.
 */

export type SwipeAxisLock = 'none' | 'horizontal' | 'vertical';

export interface SwipeTrackerState {
  active: boolean;
  startX: number;
  startY: number;
  startTime: number;
  lastX: number;
  lastY: number;
  lastTime: number;
  axisLock: SwipeAxisLock;
  offsetX: number;
  velocityX: number;
  cardWidth: number;
  movedHorizontally: boolean;
}

export type SwipeOutcome = 'next' | 'prev' | 'cancel';

export const SWIPE_COMMIT_DISTANCE_PX = 52;
export const SWIPE_FLICK_MIN_DISTANCE_PX = 20;
export const SWIPE_FLICK_VELOCITY_PX_PER_SEC = 280;
export const SWIPE_AXIS_THRESHOLD_PX = 8;
export const SWIPE_PAUSE_VELOCITY_RESET_MS = 115;
/** Tiny ghost-event guard only — never blocks fast intentional consecutive swipes */
export const SWIPE_COOLDOWN_MS = 40;

export function createIdleSwipeState(cardWidth = 360): SwipeTrackerState {
  return {
    active: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    axisLock: 'none',
    offsetX: 0,
    velocityX: 0,
    cardWidth: Math.max(240, cardWidth),
    movedHorizontally: false,
  };
}

/**
 * Returns true if the event target is inside an interactive control that must
 * NEVER be hijacked by swipe navigation (Heart, Speaker, Word tap, etc.).
 */
export function isInteractiveSwipeExclusion(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false;
  const el = target as Element;
  return Boolean(
    el.closest('[data-no-swipe="true"], button, a, input, textarea, select, [role="button"]'),
  );
}

export function beginSwipeGesture(
  clientX: number,
  clientY: number,
  nowMs: number,
  cardWidth = 360,
): SwipeTrackerState {
  return {
    active: true,
    startX: clientX,
    startY: clientY,
    startTime: nowMs,
    lastX: clientX,
    lastY: clientY,
    lastTime: nowMs,
    axisLock: 'none',
    offsetX: 0,
    velocityX: 0,
    cardWidth: Math.max(240, cardWidth),
    movedHorizontally: false,
  };
}

/**
 * Keeps true 1:1 finger tracking across the full card width and only applies
 * soft rubber-band resistance beyond 92% of the card width so the card never
 * drifts off into empty space on ultra-wide drags.
 */
function applySwipeResistance(dx: number, cardWidth: number): number {
  const limit = Math.max(240, cardWidth) * 0.92;
  const maxOffset = Math.max(260, cardWidth) * 1.12;
  const sign = dx < 0 ? -1 : 1;
  const abs = Math.abs(dx);
  if (abs <= limit) return dx;
  const extra = (abs - limit) * 0.28;
  return sign * Math.min(maxOffset, limit + extra);
}

export function updateSwipeGesture(
  state: SwipeTrackerState,
  clientX: number,
  clientY: number,
  nowMs: number,
): { nextState: SwipeTrackerState; shouldPreventScroll: boolean } {
  if (!state.active) {
    return { nextState: state, shouldPreventScroll: false };
  }

  const dx = clientX - state.startX;
  const dy = clientY - state.startY;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  let axisLock = state.axisLock;

  if (axisLock === 'none') {
    if (absDx < SWIPE_AXIS_THRESHOLD_PX && absDy < SWIPE_AXIS_THRESHOLD_PX) {
      return {
        nextState: { ...state, lastX: clientX, lastY: clientY, lastTime: nowMs },
        shouldPreventScroll: false,
      };
    }

    if (absDx > absDy * 1.15) {
      axisLock = 'horizontal';
    } else {
      axisLock = 'vertical';
    }
  }

  if (axisLock === 'vertical') {
    return {
      nextState: {
        ...state,
        axisLock: 'vertical',
        lastX: clientX,
        lastY: clientY,
        lastTime: nowMs,
        offsetX: 0,
        velocityX: 0,
      },
      shouldPreventScroll: false,
    };
  }

  // Compute instantaneous horizontal velocity smoothed via EMA so quick flicks feel crisp
  const stepDt = nowMs - state.lastTime;
  const stepDx = clientX - state.lastX;
  let velocityX = state.velocityX;
  if (stepDt > 0) {
    const clampedDt = Math.max(8, stepDt);
    const instantVel = (stepDx / clampedDt) * 1000;
    velocityX = state.movedHorizontally
      ? state.velocityX * 0.35 + instantVel * 0.65
      : instantVel;
  } else if (stepDx !== 0) {
    // Fallback when two events share the same ms timestamp
    const totalDt = Math.max(12, nowMs - state.startTime);
    velocityX = (dx / totalDt) * 1000;
  }

  // Horizontal lock active: track smooth 1:1 offset and block vertical scroll jitter
  const offsetX = applySwipeResistance(dx, state.cardWidth);
  return {
    nextState: {
      ...state,
      axisLock: 'horizontal',
      lastX: clientX,
      lastY: clientY,
      lastTime: nowMs,
      offsetX,
      velocityX,
      movedHorizontally: true,
    },
    shouldPreventScroll: true,
  };
}

export function endSwipeGesture(
  state: SwipeTrackerState,
  endTimeMs: number,
  canNavigate: boolean,
  lastCommitMs = 0,
): SwipeOutcome {
  if (!state.active || state.axisLock !== 'horizontal' || !canNavigate) {
    return 'cancel';
  }

  if (lastCommitMs > 0 && endTimeMs - lastCommitMs < SWIPE_COOLDOWN_MS) {
    return 'cancel';
  }

  const dx = state.lastX - state.startX;
  const pauseBeforeLiftMs = Math.max(0, endTimeMs - state.lastTime);

  // If the user paused their finger before lifting, rely on distance rather than stale flick velocity
  const recentVelocity =
    pauseBeforeLiftMs > SWIPE_PAUSE_VELOCITY_RESET_MS ? 0 : state.velocityX;

  // Responsive distance threshold (~16% of card width, clamped 44px–64px)
  const commitDistance = Math.max(
    44,
    Math.min(64, Math.round(state.cardWidth * 0.16)),
  );

  // If user dragged one way but flicked strongly back the opposite direction before release, cancel cleanly
  const strongReverseFlick =
    (dx < 0 && recentVelocity > SWIPE_FLICK_VELOCITY_PX_PER_SEC) ||
    (dx > 0 && recentVelocity < -SWIPE_FLICK_VELOCITY_PX_PER_SEC);
  if (strongReverseFlick && Math.abs(dx) < state.cardWidth * 0.48) {
    return 'cancel';
  }

  if (
    dx <= -commitDistance ||
    (dx <= -SWIPE_FLICK_MIN_DISTANCE_PX &&
      recentVelocity <= -SWIPE_FLICK_VELOCITY_PX_PER_SEC)
  ) {
    return 'next';
  }

  if (
    dx >= commitDistance ||
    (dx >= SWIPE_FLICK_MIN_DISTANCE_PX &&
      recentVelocity >= SWIPE_FLICK_VELOCITY_PX_PER_SEC)
  ) {
    return 'prev';
  }

  return 'cancel';
}

/**
 * Computes a natural, momentum-matched CSS transition duration (ms) for settling
 * a stacked card into its exit or promoted resting position (350ms–440ms).
 */
export function computeSwipeTransitionDurationMs(
  remainingDistancePx: number,
  velocityPxPerSec = 0,
): number {
  const absDist = Math.abs(remainingDistancePx);
  const absVel = Math.abs(velocityPxPerSec);
  if (absDist < 2) return 350;
  // Faster flicks settle near 350ms; gentle drags or button clicks glide naturally (~400–430ms)
  const velocityBoostMs = Math.min(60, (absVel / 1500) * 60);
  const baseMs = 380 + Math.min(55, (absDist / 380) * 55);
  return Math.round(Math.max(350, Math.min(440, baseMs - velocityBoostMs)));
}

export interface StackedCardVisualMetrics {
  progress: number;
  topRotateDeg: number;
  topOffsetY: number;
  topOpacity: number;
  behindScale: number;
  behindOffsetY: number;
  behindOpacity: number;
  thirdScale: number;
  thirdOffsetY: number;
  thirdOpacity: number;
}

/**
 * Computes GPU-friendly transforms for the 3 stacked cards based on horizontal drag offset.
 * - Top card glides horizontally with a subtle physical tilt and gentle upward arc.
 * - Underlying card (already mounted directly behind!) scales smoothly from 0.945 -> 1.0,
 *   rises from 12px -> 0px, and brightens from 0.80 -> 1.0 as the top card moves away.
 * - Third depth card quietly advances from layer 3 -> layer 2.
 */
export function computeStackedCardMetrics(
  offsetX: number,
  cardWidth: number,
  reducedMotion = false,
): StackedCardVisualMetrics {
  const safeWidth = Math.max(240, cardWidth);
  const progress = Math.min(1, Math.abs(offsetX) / (safeWidth * 0.58));

  const topRotateDeg = reducedMotion
    ? 0
    : Math.max(-8.5, Math.min(8.5, (offsetX / safeWidth) * 14));
  const topOffsetY = reducedMotion ? 0 : -Math.min(10, progress * 10);
  const topOpacity = Math.max(0.76, 1 - progress * 0.18);

  const behindScale = 0.945 + progress * 0.055;
  const behindOffsetY = (1 - progress) * 12;
  const behindOpacity = 0.80 + progress * 0.20;

  const thirdScale = 0.892 + progress * 0.053;
  const thirdOffsetY = 22 - progress * 10;
  const thirdOpacity = 0.44 + progress * 0.36;

  return {
    progress,
    topRotateDeg,
    topOffsetY,
    topOpacity,
    behindScale,
    behindOffsetY,
    behindOpacity,
    thirdScale,
    thirdOffsetY,
    thirdOpacity,
  };
}

