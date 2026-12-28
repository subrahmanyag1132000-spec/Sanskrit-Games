/**
 * Seamless 60 FPS skeletal kinematics solver for the ShabdaFun Update Dancing Bear.
 *
 * Uses pure C²-continuous trigonometric harmonics and raised-cosine phase envelopes
 * over a 6.4-second looping cycle so every joint moves fluidly with:
 * - Zero velocity jumps or resets at loop wraparound (`t = 0` === `t = CYCLE_SECONDS`)
 * - Coordinated 5-part choreography:
 *   1. Gentle body sway & soft rhythmic bounce
 *   2. Natural dual-arm shoulder + elbow/wrist follow-through
 *   3. Alternating small rhythmic foot steps with synced weight shift & floor shadow
 *   4. Expressive head bob/tilt, plush ear lag, natural eye blinks, and joyful smile
 *   5. Warm welcoming wave gesture in the closing phase of each cycle
 */

export const BEAR_DANCE_CYCLE_SECONDS = 6.4;

export interface BearDancePose {
  /** Root body translation & subtle rhythmic lean/breathing */
  bodyX: number;
  bodyY: number;
  bodyRotate: number;
  bodyScaleX: number;
  bodyScaleY: number;

  /** Synchronized floor shadow */
  shadowX: number;
  shadowScaleX: number;
  shadowOpacity: number;

  /** Head & secondary-motion ears */
  headX: number;
  headY: number;
  headRotate: number;
  leftEarRotate: number;
  rightEarRotate: number;

  /** Facial expression (blink 0 = open, 1 = closed; joy 0..1) */
  blinkAmount: number;
  browLiftY: number;
  smileScaleY: number;
  cheekOpacity: number;

  /** Left & right articulated arms (upper arm + forearm/paw follow-through) */
  leftArmRotate: number;
  leftForearmRotate: number;
  rightArmRotate: number;
  rightForearmRotate: number;

  /** Alternating rhythmic foot steps */
  leftLegY: number;
  leftLegRotate: number;
  rightLegY: number;
  rightLegRotate: number;

  /** Secondary motion for scarf tails & fluffy tail */
  scarfTail1Rotate: number;
  scarfTail2Rotate: number;
  tailRotate: number;

  /** Welcoming phase intensity (0..1) for celebratory sparkle bloom */
  welcomeIntensity: number;
}

const TAU = Math.PI * 2;

/**
 * Smooth C² raised-cosine bell envelope inside [start, end] on normalized cycle u in [0, 1).
 * Returns 0 outside [start, end], smoothly rises to 1 in the center, and returns to 0 with zero slope.
 */
function smoothBell(u: number, start: number, end: number): number {
  if (u <= start || u >= end) return 0;
  const local = (u - start) / (end - start);
  return 0.5 - 0.5 * Math.cos(TAU * local);
}

/**
 * Smooth plateau envelope that rises cleanly from 0->1 over [start, start+fade],
 * holds 1, and falls cleanly 1->0 over [end-fade, end].
 */
function smoothWindow(u: number, start: number, end: number, fade: number): number {
  if (u <= start || u >= end) return 0;
  if (u < start + fade) {
    const t = (u - start) / fade;
    return 0.5 - 0.5 * Math.cos(Math.PI * t);
  }
  if (u > end - fade) {
    const t = (end - u) / fade;
    return 0.5 - 0.5 * Math.cos(Math.PI * t);
  }
  return 1;
}

/**
 * Computes the complete articulated bear pose at any continuous time `elapsedSeconds`.
 * Pure & deterministic — zero allocations beyond the returned pose struct.
 */
export function evaluateBearDancePose(elapsedSeconds: number): BearDancePose {
  const safeTime = Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0;
  const wrapped =
    ((safeTime % BEAR_DANCE_CYCLE_SECONDS) + BEAR_DANCE_CYCLE_SECONDS) %
    BEAR_DANCE_CYCLE_SECONDS;
  const u = wrapped / BEAR_DANCE_CYCLE_SECONDS; // normalized 0..1

  // Harmonic dance phases (all integer multiples of TAU so u=0 and u=1 match identically!)
  const p2 = u * TAU * 2; // 2 full left-right weight-shift phrases per cycle
  const p4 = u * TAU * 4; // 4 rhythmic step/bounce beats per cycle

  // Welcoming gesture window occupies the final ~34% of the cycle (u in 0.62 .. 0.98)
  const welcome = smoothWindow(u, 0.62, 0.98, 0.11);
  // Dance groove intensity smoothly yields to the grounded welcoming pose and resumes seamlessly
  const groove = 1 - welcome * 0.62;

  // 1. Body motion: gentle figure-8 hip sway + soft grounded rhythmic bounce
  const bodyX = Math.sin(p2) * 7.5 * groove + Math.sin(u * TAU) * 1.6 * welcome;
  const bounceWave = (1 - Math.cos(p4)) * 0.5; // 0 at ground contact, 1 at crest
  const bodyY = -bounceWave * 6.5 * groove - welcome * 2.2 * (0.5 - 0.5 * Math.cos(p4));
  const bodyRotate = Math.sin(p2 - 0.25) * 3.8 * groove - welcome * 2.4;

  // Ultra-subtle plush volume preservation (squash at foot contact, gentle stretch at lift)
  const squashDelta = (bounceWave - 0.5) * 0.028 * groove;
  const bodyScaleX = 1 - squashDelta;
  const bodyScaleY = 1 + squashDelta;

  // Floor shadow mirrors body horizontal center & lift height seamlessly
  const liftNorm = Math.min(1, Math.max(0, -bodyY / 8.5));
  const shadowX = bodyX * 0.88;
  const shadowScaleX = 1 - liftNorm * 0.13;
  const shadowOpacity = 0.24 - liftNorm * 0.07;

  // 2. Rhythmic alternating small foot steps (left step lifts when swaying right, right lifts when swaying left)
  const leftStepRaw = Math.max(0, Math.sin(p2)); // smooth half-sine pulse
  const rightStepRaw = Math.max(0, -Math.sin(p2));
  const leftStep = leftStepRaw * leftStepRaw * (1 - welcome * 0.85);
  const rightStep = rightStepRaw * rightStepRaw * (1 - welcome * 0.85);

  const leftLegY = -leftStep * 11.5;
  const leftLegRotate = leftStep * 12;
  const rightLegY = -rightStep * 11.5;
  const rightLegRotate = -rightStep * 12;

  // 3. Coordinated dual arms:
  //    - During dance groove: natural alternating shoulder sway + joyful forearm rhythm
  //    - During welcoming gesture: left arm opens warmly; right arm raises high for a friendly double-wave!
  const danceLeftArm = -10 + Math.sin(p2 + 0.35) * 17 + Math.sin(p4) * 5;
  const danceLeftForearm = -8 + Math.sin(p2 - 0.4) * 14;
  const welcomeLeftArm = -22 + Math.sin(p4) * 3;
  const welcomeLeftForearm = -16 + Math.sin(p4 - 0.5) * 4;

  const leftArmRotate = danceLeftArm * (1 - welcome) + welcomeLeftArm * welcome;
  const leftForearmRotate = danceLeftForearm * (1 - welcome) + welcomeLeftForearm * welcome;

  const danceRightArm = 10 + Math.sin(p2 + 0.35) * 17 - Math.sin(p4) * 5;
  const danceRightForearm = 8 + Math.sin(p2 - 0.4) * 14;

  // Friendly double-wave oscillation strictly inside the welcoming window
  const waveBell = smoothBell(u, 0.67, 0.95);
  const wavePhase = ((u - 0.67) / 0.28) * TAU * 2; // 2 cheerful waves
  const welcomeRightArm = -56 + Math.sin(wavePhase) * 9 * waveBell;
  const welcomeRightForearm = -24 + Math.sin(wavePhase - 0.55) * 20 * waveBell;

  const rightArmRotate = danceRightArm * (1 - welcome) + welcomeRightArm * welcome;
  const rightForearmRotate = danceRightForearm * (1 - welcome) + welcomeRightForearm * welcome;

  // 4. Head, ears & warm facial expressions
  const headX = Math.sin(p2 - 0.3) * 2.2 * groove;
  const headY = -bounceWave * 2.4 * groove - welcome * 1.4;
  const headRotate =
    Math.sin(p2 - 0.45) * 6.5 * groove + welcome * (4.5 + Math.sin(wavePhase) * 2.5 * waveBell);

  // Plush ear secondary follow-through (lags head tilt slightly)
  const earLag = Math.sin(p2 - 0.95) * 4.5 * groove + welcome * 3.5 * waveBell;
  const leftEarRotate = -earLag - bounceWave * 2.5 * groove;
  const rightEarRotate = earLag + bounceWave * 2.5 * groove;

  // Two natural soft blinks per 6.4s cycle (around u=0.31 and u=0.61 right before waving)
  const blink1 = smoothBell(u, 0.29, 0.33);
  const blink2 = smoothBell(u, 0.59, 0.63);
  const blinkAmount = Math.min(1, blink1 + blink2);

  // Expressive eyebrows, beaming smile & rosy cheek glow
  const browLiftY = -bounceWave * 1.1 * groove - welcome * 2.2;
  const smileScaleY = 1 + bounceWave * 0.08 * groove + welcome * 0.16;
  const cheekOpacity = 0.4 + welcome * 0.18 + bounceWave * 0.06;

  // 5. Scarf tails & fluffy tail secondary motion (lags body velocity)
  const swayVelocity = Math.cos(p2 - 0.55) * groove;
  const scarfTail1Rotate = -swayVelocity * 11 - welcome * 4 + Math.sin(p4 - 0.6) * 3;
  const scarfTail2Rotate = -swayVelocity * 15 - welcome * 6 + Math.sin(p4 - 1.1) * 4;
  const tailRotate = -Math.sin(p2 - 0.6) * 14 * groove + Math.sin(p4) * 5;

  return {
    bodyX,
    bodyY,
    bodyRotate,
    bodyScaleX,
    bodyScaleY,
    shadowX,
    shadowScaleX,
    shadowOpacity,
    headX,
    headY,
    headRotate,
    leftEarRotate,
    rightEarRotate,
    blinkAmount,
    browLiftY,
    smileScaleY,
    cheekOpacity,
    leftArmRotate,
    leftForearmRotate,
    rightArmRotate,
    rightForearmRotate,
    leftLegY,
    leftLegRotate,
    rightLegY,
    rightLegRotate,
    scarfTail1Rotate,
    scarfTail2Rotate,
    tailRotate,
    welcomeIntensity: welcome,
  };
}

/**
 * Calm, welcoming static pose used when `prefers-reduced-motion: reduce` is enabled.
 */
export function getReducedMotionBearPose(): BearDancePose {
  return {
    bodyX: 0,
    bodyY: 0,
    bodyRotate: -1.5,
    bodyScaleX: 1,
    bodyScaleY: 1,
    shadowX: 0,
    shadowScaleX: 1,
    shadowOpacity: 0.22,
    headX: 0,
    headY: 0,
    headRotate: 3.5,
    leftEarRotate: 0,
    rightEarRotate: 0,
    blinkAmount: 0,
    browLiftY: -1.5,
    smileScaleY: 1.12,
    cheekOpacity: 0.52,
    leftArmRotate: -18,
    leftForearmRotate: -12,
    rightArmRotate: -52,
    rightForearmRotate: -20,
    leftLegY: 0,
    leftLegRotate: 0,
    rightLegY: 0,
    rightLegRotate: 0,
    scarfTail1Rotate: -4,
    scarfTail2Rotate: -6,
    tailRotate: 0,
    welcomeIntensity: 0.8,
  };
}
