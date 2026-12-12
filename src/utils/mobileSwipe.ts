/**
 * Pure, axis-locking mobile touch & desktop drag swipe controller for the Words deck.
 *
 * Design guarantees:
 * - Completely ignores touches/pointers originating on interactive controls
 *   (Heart button, Speaker button, Devanagari word button, Developer Edit trigger).
 * - Locks strictly to vertical scroll when vertical movement dominates so native
 *   Android & iOS page scrolling stays buttery smooth.
 * - Locks to horizontal swipe only once horizontal intent is unambiguous
 *   (|dx| > 10px and |dx| > |dy| * 1.15), preventing accidental page scroll or
 *   edge-swipe jitter during horizontal swiping.
 * - Supports both velocity flicks and deliberate drags.
 * - Guards against accidental double-swipes via a short commit cooldown.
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
  movedHorizontally: boolean;
}

export type SwipeOutcome = 'next' | 'prev' | 'cancel';

export const SWIPE_COMMIT_DISTANCE_PX = 48;
export const SWIPE_FLICK_MIN_DISTANCE_PX = 24;
export const SWIPE_FLICK_VELOCITY_PX_PER_SEC = 320;
export const SWIPE_AXIS_THRESHOLD_PX = 10;
export const SWIPE_MAX_OFFSET_PX = 168;
export const SWIPE_COOLDOWN_MS = 260;

export function createIdleSwipeState(): SwipeTrackerState {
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
    movedHorizontally: false,
  };
}

/**
 * Applies gentle rubber-band resistance beyond 115px so swiping feels tactile and
 * never pushes content weirdly far off-screen.
 */
function applySwipeResistance(dx: number): number {
  const sign = dx < 0 ? -1 : 1;
  const abs = Math.abs(dx);
  if (abs <= 115) return dx;
  const extra = (abs - 115) * 0.35;
  return sign * Math.min(SWIPE_MAX_OFFSET_PX, 115 + extra);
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
      },
      shouldPreventScroll: false,
    };
  }

  // Horizontal lock active: track smooth offset and block vertical scroll jitter
  const offsetX = applySwipeResistance(dx);
  return {
    nextState: {
      ...state,
      axisLock: 'horizontal',
      lastX: clientX,
      lastY: clientY,
      lastTime: nowMs,
      offsetX,
      movedHorizontally: true,
    },
    shouldPreventScroll: true,
  };
}

export function endSwipeGesture(
  state: SwipeTrackerState,
  endTimeMs: number,
  canNavigate: boolean,
  lastCommitMs: number,
): SwipeOutcome {
  if (!state.active || state.axisLock !== 'horizontal' || !canNavigate) {
    return 'cancel';
  }

  if (endTimeMs - lastCommitMs < SWIPE_COOLDOWN_MS) {
    return 'cancel';
  }

  const dx = state.lastX - state.startX;
  const dt = Math.max(16, endTimeMs - state.startTime);
  const velocity = (dx / dt) * 1000;

  if (
    dx <= -SWIPE_COMMIT_DISTANCE_PX ||
    (dx <= -SWIPE_FLICK_MIN_DISTANCE_PX && velocity <= -SWIPE_FLICK_VELOCITY_PX_PER_SEC)
  ) {
    return 'next';
  }

  if (
    dx >= SWIPE_COMMIT_DISTANCE_PX ||
    (dx >= SWIPE_FLICK_MIN_DISTANCE_PX && velocity >= SWIPE_FLICK_VELOCITY_PX_PER_SEC)
  ) {
    return 'prev';
  }

  return 'cancel';
}
