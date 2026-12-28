import React, { useEffect, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  evaluateBearDancePose,
  getReducedMotionBearPose,
  type BearDancePose,
} from '../utils/bearDanceKinematics';

interface BearRigRefs {
  shadow: SVGEllipseElement | null;
  bodyRoot: SVGGElement | null;
  tail: SVGGElement | null;
  leftLeg: SVGGElement | null;
  rightLeg: SVGGElement | null;
  leftArm: SVGGElement | null;
  leftForearm: SVGGElement | null;
  rightArm: SVGGElement | null;
  rightForearm: SVGGElement | null;
  scarfTail1: SVGGElement | null;
  scarfTail2: SVGGElement | null;
  head: SVGGElement | null;
  leftEar: SVGGElement | null;
  rightEar: SVGGElement | null;
  leftLid: SVGGElement | null;
  rightLid: SVGGElement | null;
  leftBrow: SVGGElement | null;
  rightBrow: SVGGElement | null;
  cheeks: SVGGElement | null;
  mouth: SVGGElement | null;
  sparkles: SVGGElement | null;
}

function applyBearPoseToDom(refs: BearRigRefs, pose: BearDancePose, elapsedSec: number): void {
  if (refs.shadow) {
    refs.shadow.style.transform = `translate3d(${pose.shadowX.toFixed(2)}px, 0px, 0px) scale3d(${pose.shadowScaleX.toFixed(3)}, 1, 1)`;
    refs.shadow.style.opacity = pose.shadowOpacity.toFixed(3);
  }

  if (refs.bodyRoot) {
    refs.bodyRoot.style.transform = `translate3d(${pose.bodyX.toFixed(2)}px, ${pose.bodyY.toFixed(2)}px, 0px) rotate(${pose.bodyRotate.toFixed(2)}deg) scale3d(${pose.bodyScaleX.toFixed(4)}, ${pose.bodyScaleY.toFixed(4)}, 1)`;
  }

  if (refs.tail) {
    refs.tail.style.transform = `rotate(${pose.tailRotate.toFixed(2)}deg)`;
  }

  if (refs.leftLeg) {
    refs.leftLeg.style.transform = `translate3d(0px, ${pose.leftLegY.toFixed(2)}px, 0px) rotate(${pose.leftLegRotate.toFixed(2)}deg)`;
  }

  if (refs.rightLeg) {
    refs.rightLeg.style.transform = `translate3d(0px, ${pose.rightLegY.toFixed(2)}px, 0px) rotate(${pose.rightLegRotate.toFixed(2)}deg)`;
  }

  if (refs.leftArm) {
    refs.leftArm.style.transform = `rotate(${pose.leftArmRotate.toFixed(2)}deg)`;
  }

  if (refs.leftForearm) {
    refs.leftForearm.style.transform = `rotate(${pose.leftForearmRotate.toFixed(2)}deg)`;
  }

  if (refs.rightArm) {
    refs.rightArm.style.transform = `rotate(${pose.rightArmRotate.toFixed(2)}deg)`;
  }

  if (refs.rightForearm) {
    refs.rightForearm.style.transform = `rotate(${pose.rightForearmRotate.toFixed(2)}deg)`;
  }

  if (refs.scarfTail1) {
    refs.scarfTail1.style.transform = `rotate(${pose.scarfTail1Rotate.toFixed(2)}deg)`;
  }

  if (refs.scarfTail2) {
    refs.scarfTail2.style.transform = `rotate(${pose.scarfTail2Rotate.toFixed(2)}deg)`;
  }

  if (refs.head) {
    refs.head.style.transform = `translate3d(${pose.headX.toFixed(2)}px, ${pose.headY.toFixed(2)}px, 0px) rotate(${pose.headRotate.toFixed(2)}deg)`;
  }

  if (refs.leftEar) {
    refs.leftEar.style.transform = `rotate(${pose.leftEarRotate.toFixed(2)}deg)`;
  }

  if (refs.rightEar) {
    refs.rightEar.style.transform = `rotate(${pose.rightEarRotate.toFixed(2)}deg)`;
  }

  const lidScaleY = pose.blinkAmount;
  if (refs.leftLid) {
    refs.leftLid.style.transform = `scale3d(1, ${lidScaleY.toFixed(3)}, 1)`;
    refs.leftLid.style.opacity = lidScaleY > 0.02 ? '1' : '0';
  }
  if (refs.rightLid) {
    refs.rightLid.style.transform = `scale3d(1, ${lidScaleY.toFixed(3)}, 1)`;
    refs.rightLid.style.opacity = lidScaleY > 0.02 ? '1' : '0';
  }

  if (refs.leftBrow) {
    refs.leftBrow.style.transform = `translate3d(0px, ${pose.browLiftY.toFixed(2)}px, 0px)`;
  }
  if (refs.rightBrow) {
    refs.rightBrow.style.transform = `translate3d(0px, ${pose.browLiftY.toFixed(2)}px, 0px)`;
  }

  if (refs.cheeks) {
    refs.cheeks.style.opacity = pose.cheekOpacity.toFixed(3);
  }

  if (refs.mouth) {
    refs.mouth.style.transform = `scale3d(1, ${pose.smileScaleY.toFixed(3)}, 1)`;
  }

  if (refs.sparkles) {
    const floatY = Math.sin(elapsedSec * 2.4) * 3.5;
    const sparkleScale = 0.86 + pose.welcomeIntensity * 0.22;
    const sparkleOpacity = 0.35 + pose.welcomeIntensity * 0.65;
    refs.sparkles.style.transform = `translate3d(0px, ${floatY.toFixed(2)}px, 0px) scale3d(${sparkleScale.toFixed(3)}, ${sparkleScale.toFixed(3)}, 1)`;
    refs.sparkles.style.opacity = sparkleOpacity.toFixed(3);
  }
}

/**
 * Premium 3D-style furry articulated dancing bear for the ShabdaFun update announcement.
 * - Multi-layered volumetric shading, plush fur tufts, glossy expressive eyes, and knitted scarf.
 * - True hierarchical 60 FPS skeletal dance driven via direct GPU transforms (zero React re-renders per frame).
 * - Coordinated 5-part choreography: gentle body sway, dual articulated arms, rhythmic steps,
 *   natural head/ear/blink expressions, and a warm welcoming wave gesture.
 * - Zero image flicker, tiny footprint, automatically pauses when hidden, respects reduced motion.
 */
export const DancingUpdateBear: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const rigRefs = useRef<BearRigRefs>({
    shadow: null,
    bodyRoot: null,
    tail: null,
    leftLeg: null,
    rightLeg: null,
    leftArm: null,
    leftForearm: null,
    rightArm: null,
    rightForearm: null,
    scarfTail1: null,
    scarfTail2: null,
    head: null,
    leftEar: null,
    rightEar: null,
    leftLid: null,
    rightLid: null,
    leftBrow: null,
    rightBrow: null,
    cheeks: null,
    mouth: null,
    sparkles: null,
  });

  useEffect(() => {
    const refs = rigRefs.current;

    if (prefersReducedMotion) {
      applyBearPoseToDom(refs, getReducedMotionBearPose(), 0);
      return;
    }

    let rafId = 0;
    let lastTs: number | null = null;
    let elapsedSec = 0;
    let isRunning = true;

    const tick = (ts: number) => {
      if (!isRunning) return;
      if (lastTs !== null) {
        // Clamp frame delta to 50ms so returning from background never causes a visual jump
        const dtSec = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
        elapsedSec += dtSec;
      }
      lastTs = ts;

      const pose = evaluateBearDancePose(elapsedSec);
      applyBearPoseToDom(refs, pose, elapsedSec);

      rafId = window.requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        lastTs = null;
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      isRunning = false;
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [prefersReducedMotion]);

  return (
    <div
      className="relative mx-auto w-52 h-52 sm:w-60 sm:h-60 flex items-center justify-center select-none pointer-events-none"
      aria-hidden="true"
    >
      {/* Soft warm sunlit medallion backdrop behind the articulated 3D-style bear */}
      <div className="absolute inset-2 rounded-full bg-[radial-gradient(circle_at_38%_28%,#FFFDF7_0%,#FEF3D9_56%,#FDE6B8_100%)] dark:bg-[radial-gradient(circle_at_38%_28%,#24324E_0%,#1A253B_62%,#131C2E_100%)] border-2 border-amber-200/90 dark:border-amber-300/25 shadow-[0_18px_40px_-16px_rgba(180,83,9,0.28)]" />

      <svg
        viewBox="0 0 280 280"
        className="relative z-10 w-full h-full overflow-visible"
        role="img"
        aria-label="Cheerful furry 3D-style dancing bear"
      >
        <defs>
          {/* Rich 3D volumetric plush honey-caramel fur gradients */}
          <radialGradient id="sfBearTorso3D" cx="38%" cy="28%" r="72%" fx="34%" fy="22%">
            <stop offset="0%" stopColor="#F5BC7A" />
            <stop offset="42%" stopColor="#D8883E" />
            <stop offset="82%" stopColor="#A95B1E" />
            <stop offset="100%" stopColor="#7F3E10" />
          </radialGradient>

          <radialGradient id="sfBearHead3D" cx="38%" cy="30%" r="70%" fx="34%" fy="24%">
            <stop offset="0%" stopColor="#F9C98E" />
            <stop offset="46%" stopColor="#DC8E44" />
            <stop offset="84%" stopColor="#AE6022" />
            <stop offset="100%" stopColor="#854313" />
          </radialGradient>

          <radialGradient id="sfBearLimb3D" cx="35%" cy="25%" r="75%">
            <stop offset="0%" stopColor="#EEAE69" />
            <stop offset="52%" stopColor="#C97932" />
            <stop offset="100%" stopColor="#8B4816" />
          </radialGradient>

          <radialGradient id="sfBearBelly3D" cx="44%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#FFFBF0" />
            <stop offset="58%" stopColor="#F8E2BC" />
            <stop offset="100%" stopColor="#DFBA86" />
          </radialGradient>

          <radialGradient id="sfBearMuzzle3D" cx="45%" cy="30%" r="68%">
            <stop offset="0%" stopColor="#FFF9EC" />
            <stop offset="65%" stopColor="#F6DCBA" />
            <stop offset="100%" stopColor="#D9B182" />
          </radialGradient>

          <radialGradient id="sfBearEarInner3D" cx="45%" cy="42%" r="62%">
            <stop offset="0%" stopColor="#F9CEAB" />
            <stop offset="68%" stopColor="#DC9366" />
            <stop offset="100%" stopColor="#A85E33" />
          </radialGradient>

          <radialGradient id="sfBearNose3D" cx="35%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#6E3B23" />
            <stop offset="45%" stopColor="#3F1E0F" />
            <stop offset="100%" stopColor="#210E06" />
          </radialGradient>

          <radialGradient id="sfBearEyeIris3D" cx="42%" cy="38%" r="62%">
            <stop offset="0%" stopColor="#8B4B1E" />
            <stop offset="55%" stopColor="#4A220B" />
            <stop offset="100%" stopColor="#1D0B04" />
          </radialGradient>

          <linearGradient id="sfBearScarf3D" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="52%" stopColor="#1D4ED8" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </linearGradient>

          <linearGradient id="sfBearScarfTail3D" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </linearGradient>

          <radialGradient id="sfBearPad3D" cx="40%" cy="35%" r="68%">
            <stop offset="0%" stopColor="#9A5B37" />
            <stop offset="70%" stopColor="#6D3B1F" />
            <stop offset="100%" stopColor="#4F2813" />
          </radialGradient>

          <radialGradient id="sfBearCheekGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FB7185" stopOpacity="0.82" />
            <stop offset="68%" stopColor="#FB7185" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FB7185" stopOpacity="0" />
          </radialGradient>

          <radialGradient id="sfFloorShadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#7C2D12" stopOpacity="0.6" />
            <stop offset="65%" stopColor="#7C2D12" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#7C2D12" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Celebratory floating golden stars that bloom softly during welcoming wave */}
        <g
          ref={(el) => {
            rigRefs.current.sparkles = el;
          }}
          style={{ transformOrigin: '140px 100px', willChange: 'transform, opacity' }}
        >
          <path
            d="M224 44 L227 51 L234 54 L227 57 L224 64 L221 57 L214 54 L221 51 Z"
            fill="#F59E0B"
          />
          <path
            d="M244 82 L246 87 L251 89 L246 91 L244 96 L242 91 L237 89 L242 87 Z"
            fill="#3B82F6"
          />
          <path
            d="M46 66 L48.5 72 L54.5 74.5 L48.5 77 L46 83 L43.5 77 L37.5 74.5 L43.5 72 Z"
            fill="#10B981"
          />
          <circle cx="235" cy="116" r="3" fill="#FBBF24" />
          <circle cx="52" cy="112" r="2.6" fill="#F472B6" />
        </g>

        {/* Synchronized soft ground contact shadow */}
        <ellipse
          ref={(el) => {
            rigRefs.current.shadow = el;
          }}
          cx="140"
          cy="251"
          rx="62"
          ry="12"
          fill="url(#sfFloorShadow)"
          style={{ transformOrigin: '140px 251px', willChange: 'transform, opacity' }}
        />

        {/* ==================== ARTICULATED BEAR BODY ROOT ==================== */}
        <g
          ref={(el) => {
            rigRefs.current.bodyRoot = el;
          }}
          style={{ transformOrigin: '140px 212px', willChange: 'transform' }}
        >
          {/* Fluffy round tail behind body */}
          <g
            ref={(el) => {
              rigRefs.current.tail = el;
            }}
            style={{ transformOrigin: '104px 206px', willChange: 'transform' }}
          >
            <circle cx="94" cy="206" r="14.5" fill="url(#sfBearLimb3D)" />
            <circle cx="91" cy="202" r="5" fill="#F6C384" opacity="0.45" />
          </g>

          {/* Left articulated leg & stepping foot */}
          <g
            ref={(el) => {
              rigRefs.current.leftLeg = el;
            }}
            style={{ transformOrigin: '116px 206px', willChange: 'transform' }}
          >
            <path
              d="M99 198 C97 216 97 232 102 242 C108 250 126 250 132 241 C135 234 134 214 131 198 Z"
              fill="url(#sfBearLimb3D)"
            />
            {/* Plush foot cushion & cute paw pads */}
            <ellipse cx="115" cy="240" rx="17" ry="11.5" fill="url(#sfBearTorso3D)" />
            <ellipse cx="115" cy="242" rx="9" ry="5.5" fill="url(#sfBearPad3D)" />
            <circle cx="106" cy="235" r="2.7" fill="url(#sfBearPad3D)" />
            <circle cx="112" cy="233" r="2.8" fill="url(#sfBearPad3D)" />
            <circle cx="118.5" cy="233" r="2.8" fill="url(#sfBearPad3D)" />
            <circle cx="124" cy="235.5" r="2.5" fill="url(#sfBearPad3D)" />
          </g>

          {/* Right articulated leg & stepping foot */}
          <g
            ref={(el) => {
              rigRefs.current.rightLeg = el;
            }}
            style={{ transformOrigin: '164px 206px', willChange: 'transform' }}
          >
            <path
              d="M149 198 C146 214 145 234 148 241 C154 250 172 250 178 242 C183 232 183 216 181 198 Z"
              fill="url(#sfBearLimb3D)"
            />
            {/* Plush foot cushion & cute paw pads */}
            <ellipse cx="165" cy="240" rx="17" ry="11.5" fill="url(#sfBearTorso3D)" />
            <ellipse cx="165" cy="242" rx="9" ry="5.5" fill="url(#sfBearPad3D)" />
            <circle cx="156" cy="235.5" r="2.5" fill="url(#sfBearPad3D)" />
            <circle cx="161.5" cy="233" r="2.8" fill="url(#sfBearPad3D)" />
            <circle cx="168" cy="233" r="2.8" fill="url(#sfBearPad3D)" />
            <circle cx="174" cy="235" r="2.7" fill="url(#sfBearPad3D)" />
          </g>

          {/* Left 2-segment articulated arm (upper arm -> forearm + paw) */}
          <g
            ref={(el) => {
              rigRefs.current.leftArm = el;
            }}
            style={{ transformOrigin: '98px 150px', willChange: 'transform' }}
          >
            {/* Upper arm */}
            <path
              d="M104 140 C86 144 72 158 65 174 C60 184 72 192 82 184 C92 174 102 162 110 154 Z"
              fill="url(#sfBearLimb3D)"
            />
            {/* Elbow-pivoted forearm & open furry paw */}
            <g
              ref={(el) => {
                rigRefs.current.leftForearm = el;
              }}
              style={{ transformOrigin: '72px 176px', willChange: 'transform' }}
            >
              <path
                d="M77 167 C63 162 49 152 44 141 C40 132 52 124 62 133 C70 141 79 154 83 164 Z"
                fill="url(#sfBearLimb3D)"
              />
              {/* Round plush paw + soft caramel pads */}
              <circle cx="49" cy="133" r="14.5" fill="url(#sfBearTorso3D)" />
              <ellipse cx="49" cy="135.5" rx="7.2" ry="5.6" fill="url(#sfBearPad3D)" />
              <circle cx="41" cy="127" r="2.6" fill="url(#sfBearPad3D)" />
              <circle cx="46.5" cy="124" r="2.8" fill="url(#sfBearPad3D)" />
              <circle cx="52.5" cy="124.2" r="2.8" fill="url(#sfBearPad3D)" />
              <circle cx="57.5" cy="127.8" r="2.5" fill="url(#sfBearPad3D)" />
            </g>
          </g>

          {/* Right 2-segment articulated arm (upper arm -> forearm + cheerful waving paw) */}
          <g
            ref={(el) => {
              rigRefs.current.rightArm = el;
            }}
            style={{ transformOrigin: '182px 150px', willChange: 'transform' }}
          >
            {/* Upper arm */}
            <path
              d="M176 140 C194 144 208 158 215 174 C220 184 208 192 198 184 C188 174 178 162 170 154 Z"
              fill="url(#sfBearLimb3D)"
            />
            {/* Elbow-pivoted forearm & waving furry paw */}
            <g
              ref={(el) => {
                rigRefs.current.rightForearm = el;
              }}
              style={{ transformOrigin: '208px 176px', willChange: 'transform' }}
            >
              <path
                d="M203 167 C217 162 231 152 236 141 C240 132 228 124 218 133 C210 141 201 154 197 164 Z"
                fill="url(#sfBearLimb3D)"
              />
              {/* Round plush paw + soft caramel pads */}
              <circle cx="231" cy="133" r="14.5" fill="url(#sfBearTorso3D)" />
              <ellipse cx="231" cy="135.5" rx="7.2" ry="5.6" fill="url(#sfBearPad3D)" />
              <circle cx="222.5" cy="127.8" r="2.5" fill="url(#sfBearPad3D)" />
              <circle cx="227.5" cy="124.2" r="2.8" fill="url(#sfBearPad3D)" />
              <circle cx="233.5" cy="124" r="2.8" fill="url(#sfBearPad3D)" />
              <circle cx="239" cy="127" r="2.6" fill="url(#sfBearPad3D)" />
            </g>
          </g>

          {/* Plush 3D rounded furry torso */}
          <path
            d="M140 124 C172 124 192 148 192 180 C192 211 171 226 140 226 C109 226 88 211 88 180 C88 148 108 124 140 124 Z"
            fill="url(#sfBearTorso3D)"
          />
          {/* Soft scalloped plush fur side tufts on torso */}
          <path
            d="M90 172 C84 176 84 184 90 187 M190 172 C196 176 196 184 190 187"
            fill="none"
            stroke="#B66726"
            strokeWidth="4.5"
            strokeLinecap="round"
            opacity="0.55"
          />

          {/* Soft velvety cream belly patch */}
          <ellipse cx="140" cy="184" rx="33" ry="35" fill="url(#sfBearBelly3D)" />
          {/* Delicate plush fur texture arcs on belly */}
          <path
            d="M126 170 Q131 167 136 170 M145 174 Q150 171 154 174 M133 196 Q140 193 147 196"
            fill="none"
            stroke="#D9B17C"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.5"
          />

          {/* Knitted Royal-Blue ShabdaFun Scarf with dual fluttering tails */}
          <g
            ref={(el) => {
              rigRefs.current.scarfTail2 = el;
            }}
            style={{ transformOrigin: '164px 144px', willChange: 'transform' }}
          >
            <path
              d="M158 140 L172 138 L182 174 C183 177 180 180 177 180 L166 178 C163 177 161 174 161 171 Z"
              fill="url(#sfBearScarfTail3D)"
            />
            <path
              d="M166 178 L167 184 M171 179 L172 185 M176 179 L177 185"
              stroke="#1E3A8A"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
          <g
            ref={(el) => {
              rigRefs.current.scarfTail1 = el;
            }}
            style={{ transformOrigin: '154px 144px', willChange: 'transform' }}
          >
            <path
              d="M148 140 L163 141 L169 182 C169 185 166 188 163 188 L151 186 C148 185 146 182 146 179 Z"
              fill="url(#sfBearScarf3D)"
            />
            {/* Golden decorative stitch stripe on scarf */}
            <path d="M149 172 L166 174" stroke="#FBBF24" strokeWidth="2.4" strokeLinecap="round" />
            <path
              d="M150 186 L150 192 M155.5 187 L155.5 193 M161 187.5 L161 193.5"
              stroke="#1D4ED8"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>

          {/* Scarf neck wrap with 3D highlight & contact shadow */}
          <path
            d="M99 133 C114 146 166 146 181 133 C185 138 184 148 178 152 C160 163 120 163 102 152 C96 148 95 138 99 133 Z"
            fill="url(#sfBearScarf3D)"
          />
          <path
            d="M107 142 C125 151 155 151 173 142"
            fill="none"
            stroke="#93C5FD"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.55"
          />

          {/* ==================== ARTICULATED HEAD & EXPRESSIVE FACE ==================== */}
          <g
            ref={(el) => {
              rigRefs.current.head = el;
            }}
            style={{ transformOrigin: '140px 134px', willChange: 'transform' }}
          >
            {/* Left plush ear with independent follow-through */}
            <g
              ref={(el) => {
                rigRefs.current.leftEar = el;
              }}
              style={{ transformOrigin: '96px 66px', willChange: 'transform' }}
            >
              <circle cx="88" cy="54" r="22" fill="url(#sfBearHead3D)" />
              <circle cx="89" cy="55" r="12.5" fill="url(#sfBearEarInner3D)" />
            </g>

            {/* Right plush ear with independent follow-through */}
            <g
              ref={(el) => {
                rigRefs.current.rightEar = el;
              }}
              style={{ transformOrigin: '184px 66px', willChange: 'transform' }}
            >
              <circle cx="192" cy="54" r="22" fill="url(#sfBearHead3D)" />
              <circle cx="191" cy="55" r="12.5" fill="url(#sfBearEarInner3D)" />
            </g>

            {/* Soft chin drop shadow onto neck */}
            <ellipse cx="140" cy="137" rx="34" ry="8" fill="#5A280A" opacity="0.22" />

            {/* Fluffy rounded 3D bear head silhouette with plush cheek & crown tufts */}
            <path
              d="M140 36
                 C146 31 153 33 156 38
                 C179 42 195 62 195 88
                 C200 94 200 104 193 111
                 C186 129 166 139 140 139
                 C114 139 94 129 87 111
                 C80 104 80 94 85 88
                 C85 62 101 42 124 38
                 C128 31 136 30 140 36 Z"
              fill="url(#sfBearHead3D)"
            />

            {/* Soft sunlit fur highlight tuft on top of head */}
            <path
              d="M128 43 Q138 35 148 42 Q142 46 134 45 Z"
              fill="#FCD9A8"
              opacity="0.65"
            />
            {/* Plush fur accent strokes along brow & temples */}
            <path
              d="M95 80 Q91 84 94 89 M185 80 Q189 84 186 89"
              fill="none"
              stroke="#B26222"
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.45"
            />

            {/* Expressive furry eyebrows */}
            <g
              ref={(el) => {
                rigRefs.current.leftBrow = el;
              }}
              style={{ willChange: 'transform' }}
            >
              <path
                d="M107 69 Q116 63 125 67"
                fill="none"
                stroke="#6D3411"
                strokeWidth="3.6"
                strokeLinecap="round"
              />
            </g>
            <g
              ref={(el) => {
                rigRefs.current.rightBrow = el;
              }}
              style={{ willChange: 'transform' }}
            >
              <path
                d="M155 67 Q164 63 173 69"
                fill="none"
                stroke="#6D3411"
                strokeWidth="3.6"
                strokeLinecap="round"
              />
            </g>

            {/* Large, warm, glossy 3D eyes */}
            <g>
              {/* Left Eye */}
              <ellipse cx="117" cy="84" rx="11.2" ry="12.2" fill="#FFFFFF" />
              <circle cx="118.2" cy="84.5" r="8.4" fill="url(#sfBearEyeIris3D)" />
              <circle cx="118.4" cy="84.8" r="5" fill="#180A04" />
              {/* Dual glossy specular catchlights */}
              <circle cx="114.8" cy="80.2" r="2.9" fill="#FFFFFF" />
              <circle cx="121.6" cy="88.2" r="1.4" fill="#FFFFFF" opacity="0.9" />
              {/* Smooth blinking upper eyelid */}
              <g
                ref={(el) => {
                  rigRefs.current.leftLid = el;
                }}
                style={{ transformOrigin: '117px 71px', opacity: 0, willChange: 'transform, opacity' }}
              >
                <ellipse cx="117" cy="84" rx="12" ry="13" fill="#D98B42" />
                <path
                  d="M106 86 Q117 93 128 86"
                  fill="none"
                  stroke="#5C2A0D"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </g>

              {/* Right Eye */}
              <ellipse cx="163" cy="84" rx="11.2" ry="12.2" fill="#FFFFFF" />
              <circle cx="161.8" cy="84.5" r="8.4" fill="url(#sfBearEyeIris3D)" />
              <circle cx="161.6" cy="84.8" r="5" fill="#180A04" />
              {/* Dual glossy specular catchlights */}
              <circle cx="158.4" cy="80.2" r="2.9" fill="#FFFFFF" />
              <circle cx="165.2" cy="88.2" r="1.4" fill="#FFFFFF" opacity="0.9" />
              {/* Smooth blinking upper eyelid */}
              <g
                ref={(el) => {
                  rigRefs.current.rightLid = el;
                }}
                style={{ transformOrigin: '163px 71px', opacity: 0, willChange: 'transform, opacity' }}
              >
                <ellipse cx="163" cy="84" rx="12" ry="13" fill="#D98B42" />
                <path
                  d="M152 86 Q163 93 174 86"
                  fill="none"
                  stroke="#5C2A0D"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </g>
            </g>

            {/* Warm rosy cheeks */}
            <g
              ref={(el) => {
                rigRefs.current.cheeks = el;
              }}
              style={{ opacity: 0.45, willChange: 'opacity' }}
            >
              <ellipse cx="98" cy="100" rx="13" ry="8.5" fill="url(#sfBearCheekGlow)" />
              <ellipse cx="182" cy="100" rx="13" ry="8.5" fill="url(#sfBearCheekGlow)" />
            </g>

            {/* Soft 3D cream muzzle */}
            <ellipse cx="140" cy="108" rx="25" ry="19.5" fill="url(#sfBearMuzzle3D)" />

            {/* Glossy 3D button nose with soft specular highlight */}
            <path
              d="M130 98 C130 92.5 150 92.5 150 98 C150 103.5 144.5 107.5 140 107.5 C135.5 107.5 130 103.5 130 98 Z"
              fill="url(#sfBearNose3D)"
            />
            <ellipse cx="136.5" cy="96.5" rx="3.4" ry="1.8" transform="rotate(-14 136.5 96.5)" fill="#FFFFFF" opacity="0.6" />

            {/* Joyful expressive smiling mouth */}
            <g
              ref={(el) => {
                rigRefs.current.mouth = el;
              }}
              style={{ transformOrigin: '140px 111px', willChange: 'transform' }}
            >
              <path
                d="M140 107.2 L140 112"
                stroke="#4A220D"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
              {/* Open cheerful happy smile */}
              <path
                d="M126 111.5 Q140 126 154 111.5 Q140 115.5 126 111.5 Z"
                fill="#5A1C14"
              />
              {/* Cute rosy tongue */}
              <path
                d="M133 118.2 Q140 114.8 147 118.2 Q140 123 133 118.2 Z"
                fill="#FB7185"
              />
              {/* Crisp friendly upper lip curve */}
              <path
                d="M124 110.5 Q132 115 140 112 Q148 115 156 110.5"
                fill="none"
                stroke="#4A220D"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
};
