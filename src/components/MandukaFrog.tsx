import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import type { FrogFeedbackEmotion } from '../../shared/frogFeedbackEngine';

export type FrogPose = 'idle' | 'jumping' | 'happy' | 'wrong' | 'splash';

interface MandukaFrogProps {
  pose?: FrogPose;
  /** 0..1 real-time mouth openness synchronized with speech narration */
  mouthOpen?: number;
  /** Optional selected feedback emotion so head-nod, head-shake, and gesture match the spoken Sanskrit phrase */
  emotion?: FrogFeedbackEmotion;
  /** Optional trigger key so head nod / head shake / sparkle animations replay crisply on each answer */
  reactionKey?: number | string;
  className?: string;
  flipX?: boolean;
}

const CELEBRATION_SPARKLES = [
  { id: 's1', x: -24, y: -22, delay: 0, color: '#FBBF24', size: 11 },
  { id: 's2', x: 26, y: -24, delay: 0.08, color: '#F59E0B', size: 10 },
  { id: 's3', x: -32, y: 2, delay: 0.14, color: '#34D399', size: 8 },
  { id: 's4', x: 32, y: 0, delay: 0.18, color: '#38BDF8', size: 9 },
  { id: 's5', x: 0, y: -32, delay: 0.04, color: '#FDE047', size: 12 },
] as const;

export const MandukaFrog: React.FC<MandukaFrogProps> = ({
  pose = 'idle',
  mouthOpen = 0,
  emotion,
  reactionKey = 0,
  className = 'w-16 h-14',
  flipX = false,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const isJumping = pose === 'jumping';
  const isHappy = pose === 'happy';
  const isWrong = pose === 'wrong';
  const isSplash = pose === 'splash';
  const isSpeaking = mouthOpen > 0.08;
  const isPlayfulWrong = isWrong && (emotion === 'playful-wrong' || !emotion);
  const isShortWrong = isWrong && emotion === 'short-wrong';
  const isExcitedHappy = isHappy && emotion === 'happy-excited';

  // Head animation synchronized with emotion & speaking state:
  // - Happy: cheerful YES nod (extra joyful on अत्युत्तमम्!)
  // - Wrong: playful rhythmic shake on न न न!, brisk quick shake on न!, gentle reassuring tilt on पुनः प्रयत्नं करोतु।
  const headAnimate = prefersReducedMotion
    ? { x: 0, y: 0, rotate: 0 }
    : isHappy
      ? {
          y: isExcitedHappy ? [0, -7, 3.5, -6.5, 3, -4, 0] : [0, -5.5, 3, -5, 2.5, -3, 0],
          rotate: [0, -3.5, 2.5, -3, 2, -1.5, 0],
          x: 0,
        }
      : isWrong
        ? isShortWrong
          ? {
              x: [0, -5, 5, -2.5, 0],
              rotate: [0, -7, 7, -3, 0],
              y: 0,
            }
          : isPlayfulWrong
            ? {
                x: [0, -5, 5, -4.5, 4.5, -4, 4, -2, 0],
                rotate: [0, -7, 7, -6.5, 6.5, -5.5, 5.5, -2.5, 0],
                y: 0,
              }
            : {
                // Gentle encouraging head shake for पुनः प्रयत्नं करोतु!
                x: [0, -3.5, 3.5, -3, 3, -1.5, 0],
                rotate: [0, -4.5, 4.5, -4, 4, -2, 0],
                y: 0,
              }
        : { x: 0, y: 0, rotate: 0 };

  const headTransition = isHappy
    ? {
        duration: isSpeaking ? 1.15 : 1.05,
        times: [0, 0.18, 0.36, 0.54, 0.72, 0.88, 1],
        ease: 'easeInOut' as const,
      }
    : isWrong
      ? isShortWrong
        ? { duration: 0.62, times: [0, 0.25, 0.55, 0.8, 1], ease: 'easeInOut' as const }
        : isPlayfulWrong
          ? {
              duration: 1.35,
              times: [0, 0.13, 0.26, 0.4, 0.54, 0.68, 0.82, 0.92, 1],
              ease: 'easeInOut' as const,
            }
          : {
              duration: 1.2,
              times: [0, 0.18, 0.36, 0.54, 0.72, 0.88, 1],
              ease: 'easeInOut' as const,
            }
      : { duration: 0.22 };

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none pointer-events-none ${className}`}
    >
      {/* Animated Celebration Stars & Sparkles on Correct Answer */}
      <AnimatePresence>
        {isHappy && !prefersReducedMotion && (
          <div
            key={`sparkles-${reactionKey}`}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
          >
            {CELEBRATION_SPARKLES.map((sp) => (
              <motion.svg
                key={sp.id}
                viewBox="0 0 24 24"
                width={sp.size}
                height={sp.size}
                className="absolute"
                initial={{ x: 0, y: 4, scale: 0.2, opacity: 0, rotate: -30 }}
                animate={{
                  x: [0, sp.x * 0.85, sp.x],
                  y: [4, sp.y * 0.85, sp.y - 6],
                  scale: [0.2, 1.2, 0.75],
                  opacity: [0, 1, 0],
                  rotate: [0, 45, 90],
                }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.95, delay: sp.delay, ease: 'easeOut' }}
              >
                <path
                  d="M12 1 L14.6 8.6 L22.5 9.2 L16.2 14.1 L18.2 22 L12 17.5 L5.8 22 L7.8 14.1 L1.5 9.2 L9.4 8.6 Z"
                  fill={sp.color}
                />
              </motion.svg>
            ))}
          </div>
        )}
      </AnimatePresence>

      <motion.div
        className="w-full h-full flex items-center justify-center"
        animate={
          !prefersReducedMotion && pose === 'idle'
            ? {
                scaleY: [1, 1.03, 1],
                scaleX: [1, 0.985, 1],
              }
            : { scaleY: 1, scaleX: 1 }
        }
        transition={
          !prefersReducedMotion && pose === 'idle'
            ? { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
            : { duration: 0.3 }
        }
        style={{ transformOrigin: '50% 88%' }}
      >
        <svg
          viewBox="0 0 112 92"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`w-full h-full overflow-visible drop-shadow-[0_4px_6px_rgba(6,78,59,0.26)] ${
            flipX ? '-scale-x-100' : ''
          }`}
          aria-hidden="true"
        >
          {/* Back legs — stretched down when jumping, tucked neatly when sitting */}
          {isJumping ? (
            <>
              <path
                d="M34 59 C22 67, 18 77, 22 83 C26 87, 33 82, 35 75 L41 63 Z"
                fill="#15803D"
                stroke="#14532D"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <path
                d="M74 59 C86 67, 90 77, 86 83 C82 87, 75 82, 73 75 L67 63 Z"
                fill="#15803D"
                stroke="#14532D"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <path d="M18 84 L24 80 L29 85" stroke="#14532D" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M90 84 L84 80 L79 85" stroke="#14532D" strokeWidth="2.2" strokeLinecap="round" />
            </>
          ) : (
            <>
              <ellipse
                cx="28"
                cy="65"
                rx="14"
                ry="11"
                fill="#15803D"
                stroke="#14532D"
                strokeWidth="2.4"
              />
              <ellipse
                cx="80"
                cy="65"
                rx="14"
                ry="11"
                fill="#15803D"
                stroke="#14532D"
                strokeWidth="2.4"
              />
              <path
                d="M17 74 C21 71, 28 72, 32 75"
                stroke="#14532D"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M91 74 C87 71, 80 72, 76 75"
                stroke="#14532D"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </>
          )}

          {/* Lower plump body & cream belly */}
          <ellipse
            cx="54"
            cy={isJumping ? '53' : '57'}
            rx={isJumping ? '24' : '27'}
            ry={isJumping ? '20' : '21'}
            fill="#22C55E"
            stroke="#14532D"
            strokeWidth="2.6"
          />
          <ellipse
            cx="47"
            cy={isJumping ? '45' : '49'}
            rx="14"
            ry="6.5"
            fill="#86EFAC"
            opacity="0.32"
          />
          <ellipse
            cx="54"
            cy={isJumping ? '57' : '62'}
            rx="15.5"
            ry="11.5"
            fill="#FEF9C3"
            opacity="0.96"
          />

          {/* Left front paw */}
          {isJumping || isHappy ? (
            <path
              d="M33 50 C23 42, 20 34, 25 30"
              stroke="#15803D"
              strokeWidth="6"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M38 60 C36 68, 37 73, 41 74"
              stroke="#14532D"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          )}

          {/* Right front paw — raised with playful wagging finger on playful/short NO, relaxed encouraging posture on gentle retry */}
          {isPlayfulWrong || isShortWrong ? (
            <motion.g
              key={`wag-hand-${reactionKey}`}
              style={{ transformOrigin: '78px 56px' }}
              animate={
                prefersReducedMotion
                  ? { rotate: 0 }
                  : isShortWrong
                    ? { rotate: [0, -18, 18, -8, 0] }
                    : { rotate: [0, -20, 20, -18, 18, -16, 16, -8, 0] }
              }
              transition={
                isShortWrong
                  ? { duration: 0.62, times: [0, 0.25, 0.55, 0.8, 1], ease: 'easeInOut' }
                  : { duration: 1.35, times: [0, 0.13, 0.26, 0.4, 0.54, 0.68, 0.82, 0.92, 1], ease: 'easeInOut' }
              }
            >
              {/* Raised arm */}
              <path
                d="M75 56 C86 50, 92 40, 92 31"
                stroke="#15803D"
                strokeWidth="6.5"
                strokeLinecap="round"
              />
              {/* Cute rounded frog palm */}
              <circle cx="92" cy="29" r="5.5" fill="#22C55E" stroke="#14532D" strokeWidth="2.1" />
              {/* Friendly raised index finger wagging NO */}
              <path
                d="M92 25 L92 14"
                stroke="#22C55E"
                strokeWidth="5.2"
                strokeLinecap="round"
              />
              <path
                d="M92 25 L92 14"
                stroke="#14532D"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="92" cy="13.5" r="2.6" fill="#22C55E" stroke="#14532D" strokeWidth="1.8" />
              {/* Subtle motion arcs beside wagging finger */}
              {!prefersReducedMotion && (
                <>
                  <path d="M82 15 C80 18, 80 21, 82 23" stroke="#0EA5E9" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
                  <path d="M102 15 C104 18, 104 21, 102 23" stroke="#0EA5E9" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
                </>
              )}
            </motion.g>
          ) : isJumping || isHappy ? (
            <path
              d="M75 50 C85 42, 88 34, 83 30"
              stroke="#15803D"
              strokeWidth="6"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M70 60 C72 68, 71 73, 67 74"
              stroke="#14532D"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          )}

          {/* Articulated Head Group — nods YES on happy, gently shakes NO on wrong */}
          <motion.g
            key={`head-${pose}-${reactionKey}`}
            style={{ transformOrigin: '54px 44px' }}
            animate={headAnimate}
            transition={headTransition}
          >
            {/* Head crown */}
            <ellipse
              cx="54"
              cy={isJumping ? '42' : '44'}
              rx="25"
              ry="17"
              fill="#22C55E"
              stroke="#14532D"
              strokeWidth="2.5"
            />
            <ellipse
              cx="54"
              cy={isJumping ? '35' : '37'}
              rx="15"
              ry="5"
              fill="#86EFAC"
              opacity="0.3"
            />

            {/* Eye bumps */}
            <circle cx="39" cy="27" r="12" fill="#22C55E" stroke="#14532D" strokeWidth="2.6" />
            <circle cx="69" cy="27" r="12" fill="#22C55E" stroke="#14532D" strokeWidth="2.6" />

            {/* Eye whites */}
            <circle cx="39" cy="27" r="8.2" fill="#FFFFFF" />
            <circle cx="69" cy="27" r="8.2" fill="#FFFFFF" />

            {/* Expressive Eyes based on pose */}
            {isHappy ? (
              <>
                <path
                  d="M34 28 C36.5 23, 41.5 23, 44 28"
                  stroke="#0F172A"
                  strokeWidth="2.9"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d="M64 28 C66.5 23, 71.5 23, 74 28"
                  stroke="#0F172A"
                  strokeWidth="2.9"
                  strokeLinecap="round"
                  fill="none"
                />
              </>
            ) : isWrong ? (
              <>
                {/* Gentle, warm empathetic eyes with soft encouraging brows (never angry!) */}
                <circle cx="39" cy="28" r="3.9" fill="#0F172A" />
                <circle cx="69" cy="28" r="3.9" fill="#0F172A" />
                <circle cx="37.4" cy="26.2" r="1.5" fill="#FFFFFF" />
                <circle cx="67.4" cy="26.2" r="1.5" fill="#FFFFFF" />
                {/* Soft worried/encouraging upturned inner eyebrows */}
                <path
                  d="M31 20 C34 18, 39 17.5, 43 19.5"
                  stroke="#14532D"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                <path
                  d="M77 20 C74 18, 69 17.5, 65 19.5"
                  stroke="#14532D"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              </>
            ) : isSplash ? (
              <>
                <circle cx="39" cy="27" r="3.2" fill="none" stroke="#0F172A" strokeWidth="2.4" />
                <circle cx="69" cy="27" r="3.2" fill="none" stroke="#0F172A" strokeWidth="2.4" />
              </>
            ) : (
              <>
                <circle cx={isJumping ? '40' : '39.5'} cy={isJumping ? '25.5' : '27'} r="4.2" fill="#0F172A" />
                <circle cx={isJumping ? '70' : '69.5'} cy={isJumping ? '25.5' : '27'} r="4.2" fill="#0F172A" />
                <circle cx="37.8" cy="24.8" r="1.6" fill="#FFFFFF" />
                <circle cx="67.8" cy="24.8" r="1.6" fill="#FFFFFF" />
                <circle cx="41.4" cy="29" r="0.8" fill="#FFFFFF" opacity="0.7" />
                <circle cx="71.4" cy="29" r="0.8" fill="#FFFFFF" opacity="0.7" />
                {!prefersReducedMotion && pose === 'idle' && (
                  <g className="animate-frog-blink" style={{ transformOrigin: '54px 27px' }}>
                    <circle cx="39" cy="27" r="8.4" fill="#22C55E" />
                    <path
                      d="M31 27.5 C34.5 29.8, 43.5 29.8, 47 27.5"
                      stroke="#14532D"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      fill="none"
                    />
                    <circle cx="69" cy="27" r="8.4" fill="#22C55E" />
                    <path
                      d="M61 27.5 C64.5 29.8, 73.5 29.8, 77 27.5"
                      stroke="#14532D"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </g>
                )}
              </>
            )}

            {/* Cute golden tilak dot on forehead */}
            <path
              d="M54 28 C55.5 30.5, 55.5 33, 54 34.5 C52.5 33, 52.5 30.5, 54 28 Z"
              fill="#F59E0B"
            />

            {/* Rosy cheeks */}
            <ellipse cx="33" cy="43" rx="4.5" ry="2.6" fill="#FB7185" opacity={isHappy ? '0.72' : '0.5'} />
            <ellipse cx="75" cy="43" rx="4.5" ry="2.6" fill="#FB7185" opacity={isHappy ? '0.72' : '0.5'} />

            {/* Speech-synchronized Mouth */}
            {isSpeaking ? (
              <g>
                <ellipse
                  cx="54"
                  cy="45"
                  rx={isHappy ? 9.5 : 7.5}
                  ry={Math.max(2.6, 2.6 + mouthOpen * 5.8)}
                  fill="#9F1239"
                  stroke="#14532D"
                  strokeWidth="2.2"
                />
                {/* Cute pink tongue peeking inside open talking mouth */}
                {mouthOpen > 0.35 && (
                  <ellipse
                    cx="54"
                    cy={46 + mouthOpen * 2.2}
                    rx={isHappy ? 5.2 : 4}
                    ry={Math.max(1.5, mouthOpen * 2.6)}
                    fill="#FB7185"
                  />
                )}
              </g>
            ) : isSplash ? (
              <ellipse cx="54" cy="45" rx="4" ry="3.2" fill="#0F172A" />
            ) : isWrong ? (
              /* Gentle, friendly little "oops" wavy smile — never angry or harsh */
              <path
                d="M46 46 C49.5 43.2, 58.5 43.2, 62 46"
                stroke="#14532D"
                strokeWidth="2.5"
                strokeLinecap="round"
                fill="none"
              />
            ) : isHappy || isJumping ? (
              /* Big joyful celebratory smile */
              <path
                d="M41 42 C46.5 52, 61.5 52, 67 42 Z"
                fill="#F43F5E"
                fillOpacity="0.28"
                stroke="#14532D"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
            ) : (
              /* Friendly warm resting smile */
              <path
                d="M43 44 C48 49, 60 49, 65 44"
                stroke="#14532D"
                strokeWidth="2.6"
                strokeLinecap="round"
                fill="none"
              />
            )}

            {/* Static small stars on reduced-motion happy */}
            {isHappy && prefersReducedMotion && (
              <>
                <path d="M18 19 L20 14 L22 19 L27 21 L22 23 L20 28 L18 23 L13 21 Z" fill="#FBBF24" />
                <path d="M88 17 L89.5 13 L91 17 L95 18.5 L91 20 L89.5 24 L88 20 L84 18.5 Z" fill="#FBBF24" />
              </>
            )}

            {/* Playful water splash drops */}
            {isSplash && (
              <>
                <path d="M18 25 C16 20, 20 17, 22 22 C23 24, 20 27, 18 25 Z" fill="#38BDF8" />
                <path d="M89 23 C91 18, 87 15, 85 20 C84 22, 87 25, 89 23 Z" fill="#38BDF8" />
              </>
            )}
          </motion.g>
        </svg>
      </motion.div>
    </div>
  );
};
