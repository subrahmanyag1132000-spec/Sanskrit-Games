import React from 'react';
import './wordReactions.css';

export type ReactionAnimalId =
  | 'cat'
  | 'cat-paw'
  | 'tiger'
  | 'lion'
  | 'frog'
  | 'elephant'
  | 'rabbit'
  | 'squirrel'
  | 'monkey'
  | 'deer'
  | 'bird'
  | 'panda';

export type WordReactionMode = 'like' | 'sound';

export const REACTION_ANIMALS: readonly ReactionAnimalId[] = [
  'cat',
  'cat-paw',
  'tiger',
  'lion',
  'frog',
  'elephant',
  'rabbit',
  'squirrel',
  'monkey',
  'deer',
  'bird',
  'panda',
] as const;

const ANIMAL_ARIA_LABELS: Record<ReactionAnimalId, string> = {
  cat: 'Cat',
  'cat-paw': 'Cat paw',
  tiger: 'Tiger',
  lion: 'Lion',
  frog: 'Frog',
  elephant: 'Elephant',
  rabbit: 'Rabbit',
  squirrel: 'Squirrel',
  monkey: 'Monkey',
  deer: 'Deer',
  bird: 'Bird',
  panda: 'Panda',
};

/**
 * Shuffle-bag non-repeating selector:
 * - Cycles through all 12 animal reactions cleanly before reshuffling.
 * - Guarantees zero immediate repeat for the same control AND never repeats
 *   the immediately preceding global reaction across Like and Sound.
 */
const bags: Record<WordReactionMode, ReactionAnimalId[]> = {
  like: [],
  sound: [],
};
const lastByMode: Record<WordReactionMode, ReactionAnimalId | null> = {
  like: null,
  sound: null,
};
let lastGlobalAnimal: ReactionAnimalId | null = null;

function buildShuffledBag(excludeA: ReactionAnimalId | null, excludeB: ReactionAnimalId | null): ReactionAnimalId[] {
  const pool = [...REACTION_ANIMALS];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  // Ensure the first popped element (end of array) never equals either excluded animal
  const lastIdx = pool.length - 1;
  if (pool[lastIdx] === excludeA || pool[lastIdx] === excludeB) {
    const swapIdx = pool.findIndex((id) => id !== excludeA && id !== excludeB);
    if (swapIdx >= 0) {
      const tmp = pool[lastIdx];
      pool[lastIdx] = pool[swapIdx];
      pool[swapIdx] = tmp;
    }
  }
  return pool;
}

export function pickNextReactionAnimal(mode: WordReactionMode): ReactionAnimalId {
  const excludeA = lastByMode[mode];
  const excludeB = lastGlobalAnimal;

  if (bags[mode].length === 0) {
    bags[mode] = buildShuffledBag(excludeA, excludeB);
  }

  let pick = bags[mode].pop() as ReactionAnimalId;
  if (pick === excludeA || pick === excludeB) {
    const altIdx = bags[mode].findIndex((id) => id !== excludeA && id !== excludeB);
    if (altIdx >= 0) {
      const alt = bags[mode][altIdx];
      bags[mode][altIdx] = pick;
      pick = alt;
    } else {
      const fresh = buildShuffledBag(excludeA, excludeB);
      pick = fresh.pop() as ReactionAnimalId;
      bags[mode] = fresh;
    }
  }

  lastByMode[mode] = pick;
  lastGlobalAnimal = pick;
  return pick;
}

interface AnimalArtworkProps {
  animal: ReactionAnimalId;
  mode: WordReactionMode;
}

/**
 * 12 lightweight bespoke editorial SVG animal illustrations.
 * Each character has distinct choreography for 'like' (warm celebration)
 * and 'sound' (attentive listening while Sanskrit audio plays).
 */
const AnimalArtwork: React.FC<AnimalArtworkProps> = ({ animal, mode }) => {
  const isLike = mode === 'like';

  const soundArcs = !isLike ? (
    <g stroke="#0F766E" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity="0.82">
      <path d="M36.8 11.8 A4.2 4.2 0 0 1 38.4 16.4" className="wra-sound-arc-1" />
      <path d="M39.5 9.8 A7 7 0 0 1 41.8 17.6" className="wra-sound-arc-2" />
    </g>
  ) : null;

  switch (animal) {
    case 'cat':
      return (
        <svg viewBox="0 0 44 44" className="w-9 h-9 overflow-visible" aria-hidden="true">
          {soundArcs}
          <g className={isLike ? 'wra-part wra-like-tilt' : 'wra-part wra-sound-listen'}>
            {/* Left & Right Ears */}
            <g className={isLike ? '' : 'wra-origin-bottom wra-ear-perk-l'}>
              <path d="M11 19 L9.5 8.5 L18.5 14 Z" fill="#E59A54" stroke="#6E3F19" strokeWidth="1.3" strokeLinejoin="round" />
              <path d="M11.8 17 L11.1 11.4 L16 14.6 Z" fill="#F6B8B8" />
            </g>
            <g className={isLike ? '' : 'wra-origin-bottom wra-ear-perk-r'}>
              <path d="M33 19 L34.5 8.5 L25.5 14 Z" fill="#E59A54" stroke="#6E3F19" strokeWidth="1.3" strokeLinejoin="round" />
              <path d="M32.2 17 L32.9 11.4 L28 14.6 Z" fill="#F6B8B8" />
            </g>
            {/* Head */}
            <ellipse cx="22" cy="24.5" rx="12.5" ry="10.8" fill="#F2B471" stroke="#6E3F19" strokeWidth="1.3" />
            {/* Forehead tabby stripes */}
            <path d="M22 14.4 V17.4 M19.2 15 L20 17.4 M24.8 15 L24 17.4" stroke="#C57732" strokeWidth="1.4" strokeLinecap="round" />
            {/* Cream muzzle */}
            <ellipse cx="22" cy="28" rx="6.2" ry="4.4" fill="#FFF7EB" />
            {/* Eyes */}
            {isLike ? (
              <g className="wra-part wra-blink" stroke="#3B2412" strokeWidth="1.7" strokeLinecap="round" fill="none">
                <path d="M15.4 23.8 Q17.2 21.8 19 23.8" />
                <path d="M25 23.8 Q26.8 21.8 28.6 23.8" />
              </g>
            ) : (
              <g>
                <circle cx="17.2" cy="23.2" r="1.75" fill="#2E1C0E" />
                <circle cx="26.8" cy="23.2" r="1.75" fill="#2E1C0E" />
                <circle cx="17.7" cy="22.6" r="0.55" fill="#FFFFFF" />
                <circle cx="27.3" cy="22.6" r="0.55" fill="#FFFFFF" />
              </g>
            )}
            {/* Nose & smile */}
            <path d="M20.6 26.2 L23.4 26.2 L22 27.9 Z" fill="#E07A86" />
            <path d="M22 27.9 Q20.4 29.8 18.8 28.8 M22 27.9 Q23.6 29.8 25.2 28.8" stroke="#6E3F19" strokeWidth="1.2" strokeLinecap="round" fill="none" />
            {/* Blush & Whiskers */}
            <ellipse cx="14.2" cy="26.6" rx="2" ry="1.1" fill="#F48B9B" opacity="0.55" />
            <ellipse cx="29.8" cy="26.6" rx="2" ry="1.1" fill="#F48B9B" opacity="0.55" />
            <path d="M9 25.5 H13.2 M9.4 28 H13.4 M30.8 25.5 H35 M30.6 28 H34.6" stroke="#8C5932" strokeWidth="1" strokeLinecap="round" opacity="0.7" />
          </g>
        </svg>
      );

    case 'cat-paw':
      return (
        <svg viewBox="0 0 44 44" className="w-9 h-9 overflow-visible" aria-hidden="true">
          {soundArcs}
          <g className={isLike ? 'wra-origin-bottom wra-like-paw' : 'wra-origin-bottom wra-sound-paw'}>
            {/* Soft paw silhouette */}
            <path
              d="M14.5 36.5 C12.2 31.8 10.6 26.8 11.4 21.8 C12.1 17.5 16.5 14.5 22 14.5 C27.5 14.5 31.9 17.5 32.6 21.8 C33.4 26.8 31.8 31.8 29.5 36.5 Z"
              fill="#FBEAD6"
              stroke="#9C7A5B"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            {/* Toe bumps */}
            <circle cx="13.8" cy="18.2" r="3.6" fill="#FBEAD6" stroke="#9C7A5B" strokeWidth="1.25" />
            <circle cx="19.1" cy="14.4" r="3.8" fill="#FBEAD6" stroke="#9C7A5B" strokeWidth="1.25" />
            <circle cx="24.9" cy="14.4" r="3.8" fill="#FBEAD6" stroke="#9C7A5B" strokeWidth="1.25" />
            <circle cx="30.2" cy="18.2" r="3.6" fill="#FBEAD6" stroke="#9C7A5B" strokeWidth="1.25" />
            {/* Inner soft fill covering overlap */}
            <ellipse cx="22" cy="24.5" rx="9.4" ry="8.4" fill="#FBEAD6" />
            {/* Rose toe beans */}
            <ellipse cx="14.1" cy="18.4" rx="2.0" ry="2.4" transform="rotate(-14 14.1 18.4)" fill="#EA8FA0" />
            <ellipse cx="19.2" cy="14.8" rx="2.1" ry="2.5" transform="rotate(-5 19.2 14.8)" fill="#EA8FA0" />
            <ellipse cx="24.8" cy="14.8" rx="2.1" ry="2.5" transform="rotate(5 24.8 14.8)" fill="#EA8FA0" />
            <ellipse cx="29.9" cy="18.4" rx="2.0" ry="2.4" transform="rotate(14 29.9 18.4)" fill="#EA8FA0" />
            {/* Main heart-cushion pad */}
            <path
              d="M22 22.3 C24.6 22.3 27.6 24.8 27.3 27.8 C27.1 30.1 24.9 31.1 22 30.5 C19.1 31.1 16.9 30.1 16.7 27.8 C16.4 24.8 19.4 22.3 22 22.3 Z"
              fill="#E57A90"
            />
          </g>
        </svg>
      );

    case 'tiger':
      return (
        <svg viewBox="0 0 44 44" className="w-9 h-9 overflow-visible" aria-hidden="true">
          {soundArcs}
          <g className={isLike ? 'wra-part wra-like-nod' : 'wra-part wra-sound-listen'}>
            {/* Ears */}
            <g className={isLike ? '' : 'wra-origin-bottom wra-ear-perk-l'}>
              <circle cx="12.5" cy="14" r="4.5" fill="#EA8C34" stroke="#5A2F0C" strokeWidth="1.3" />
              <circle cx="12.5" cy="14.2" r="2.2" fill="#FCE5C4" />
            </g>
            <g className={isLike ? '' : 'wra-origin-bottom wra-ear-perk-r'}>
              <circle cx="31.5" cy="14" r="4.5" fill="#EA8C34" stroke="#5A2F0C" strokeWidth="1.3" />
              <circle cx="31.5" cy="14.2" r="2.2" fill="#FCE5C4" />
            </g>
            {/* Face */}
            <ellipse cx="22" cy="24.5" rx="12.5" ry="11.2" fill="#F29B3F" stroke="#5A2F0C" strokeWidth="1.3" />
            {/* Tiger stripes */}
            <path d="M22 13.8 V17.4 M18.6 14.5 L19.6 17.5 M25.4 14.5 L24.4 17.5" stroke="#5A2F0C" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M10.2 22.8 L13.4 23.6 M10.4 26 L13.2 25.8 M33.8 22.8 L30.6 23.6 M33.6 26 L30.8 25.8" stroke="#5A2F0C" strokeWidth="1.45" strokeLinecap="round" />
            {/* Cream chin & cheeks */}
            <ellipse cx="22" cy="28.6" rx="7.2" ry="5.2" fill="#FFF7E8" />
            {/* Eyes */}
            <circle cx="17" cy="22.8" r="1.7" fill="#2A1606" />
            <circle cx="27" cy="22.8" r="1.7" fill="#2A1606" />
            <circle cx="17.5" cy="22.2" r="0.55" fill="#FFFFFF" />
            <circle cx="27.5" cy="22.2" r="0.55" fill="#FFFFFF" />
            {/* Nose & warm grin */}
            <path d="M20.2 26 L23.8 26 L22 28.2 Z" fill="#C95944" />
            <path d="M22 28.2 Q20.3 30.2 18.6 29.2 M22 28.2 Q23.7 30.2 25.4 29.2" stroke="#5A2F0C" strokeWidth="1.25" strokeLinecap="round" fill="none" />
          </g>
        </svg>
      );

    case 'lion':
      return (
        <svg viewBox="0 0 44 44" className="w-9 h-9 overflow-visible" aria-hidden="true">
          {soundArcs}
          <g className={isLike ? 'wra-part wra-like-nod' : 'wra-part wra-sound-listen'}>
            {/* Warm scalloped mane */}
            <g className={isLike ? 'wra-part wra-mane-bloom' : ''}>
              <circle cx="22" cy="23.5" r="14.2" fill="#C7732A" stroke="#6B3710" strokeWidth="1.2" />
              <circle cx="13" cy="15.5" r="4.4" fill="#C7732A" />
              <circle cx="31" cy="15.5" r="4.4" fill="#C7732A" />
              <circle cx="22" cy="10.5" r="4.6" fill="#C7732A" />
              <circle cx="10.2" cy="24" r="4.4" fill="#C7732A" />
              <circle cx="33.8" cy="24" r="4.4" fill="#C7732A" />
              <circle cx="14.5" cy="33" r="4.3" fill="#C7732A" />
              <circle cx="29.5" cy="33" r="4.3" fill="#C7732A" />
              <circle cx="22" cy="35" r="4.2" fill="#C7732A" />
            </g>
            {/* Tufted ears */}
            <g className={isLike ? '' : 'wra-origin-bottom wra-ear-perk-l'}>
              <circle cx="14" cy="15.5" r="3.2" fill="#F2BE66" stroke="#6B3710" strokeWidth="1.15" />
            </g>
            <g className={isLike ? '' : 'wra-origin-bottom wra-ear-perk-r'}>
              <circle cx="30" cy="15.5" r="3.2" fill="#F2BE66" stroke="#6B3710" strokeWidth="1.15" />
            </g>
            {/* Golden face */}
            <circle cx="22" cy="24" r="10.2" fill="#F6C874" stroke="#6B3710" strokeWidth="1.2" />
            <ellipse cx="22" cy="27.4" rx="5.6" ry="3.8" fill="#FFF7E6" />
            {/* Eyes */}
            <circle cx="18" cy="22.4" r="1.6" fill="#3B2009" />
            <circle cx="26" cy="22.4" r="1.6" fill="#3B2009" />
            <circle cx="18.4" cy="21.9" r="0.5" fill="#FFFFFF" />
            <circle cx="26.4" cy="21.9" r="0.5" fill="#FFFFFF" />
            {/* Nose & smile */}
            <path d="M20.4 25.4 L23.6 25.4 L22 27.3 Z" fill="#9E4B23" />
            <path d="M22 27.3 Q20.5 29 19.2 28.2 M22 27.3 Q23.5 29 24.8 28.2" stroke="#6B3710" strokeWidth="1.2" strokeLinecap="round" fill="none" />
          </g>
        </svg>
      );

    case 'frog':
      return (
        <svg viewBox="0 0 44 44" className="w-9 h-9 overflow-visible" aria-hidden="true">
          {soundArcs}
          <g className={isLike ? 'wra-origin-bottom wra-like-hop' : 'wra-part'}>
            {/* Eye domes */}
            <circle cx="14.5" cy="16" r="5.2" fill="#5CB874" stroke="#1E5C34" strokeWidth="1.3" />
            <circle cx="29.5" cy="16" r="5.2" fill="#5CB874" stroke="#1E5C34" strokeWidth="1.3" />
            {/* Main head */}
            <ellipse cx="22" cy="25.5" rx="13.2" ry="9.8" fill="#5CB874" stroke="#1E5C34" strokeWidth="1.3" />
            {/* Soft cream belly/throat (pulses gently when listening) */}
            <ellipse
              cx="22"
              cy="30"
              rx="8.4"
              ry="4.5"
              fill="#DDF6DF"
              className={isLike ? '' : 'wra-part wra-frog-throat'}
            />
            {/* Bright eyes */}
            <circle cx="14.8" cy="15.8" r="3" fill="#FFFFFF" />
            <circle cx="29.2" cy="15.8" r="3" fill="#FFFFFF" />
            <g className={isLike ? 'wra-part wra-blink' : ''}>
              <circle cx="15.2" cy="15.8" r="1.65" fill="#173822" />
              <circle cx="28.8" cy="15.8" r="1.65" fill="#173822" />
              <circle cx="15.7" cy="15.2" r="0.55" fill="#FFFFFF" />
              <circle cx="29.3" cy="15.2" r="0.55" fill="#FFFFFF" />
            </g>
            {/* Rosy cheeks & gentle smile */}
            <ellipse cx="12.6" cy="25.6" rx="2.2" ry="1.25" fill="#F2959F" opacity="0.65" />
            <ellipse cx="31.4" cy="25.6" rx="2.2" ry="1.25" fill="#F2959F" opacity="0.65" />
            <path d="M16.5 26.2 Q22 30.2 27.5 26.2" stroke="#1E5C34" strokeWidth="1.45" strokeLinecap="round" fill="none" />
          </g>
        </svg>
      );

    case 'elephant':
      return (
        <svg viewBox="0 0 44 44" className="w-9 h-9 overflow-visible" aria-hidden="true">
          {soundArcs}
          <g className={isLike ? 'wra-part' : 'wra-part'}>
            {/* Big ears */}
            <g className={isLike ? '' : 'wra-origin-right wra-elephant-ear-l'}>
              <ellipse cx="10.2" cy="22.5" rx="6.6" ry="8.6" fill="#9BB1CC" stroke="#3F5573" strokeWidth="1.25" />
              <ellipse cx="10.8" cy="23.2" rx="3.8" ry="5.5" fill="#E6C3C9" />
            </g>
            <g className={isLike ? '' : 'wra-origin-left wra-elephant-ear-r'}>
              <ellipse cx="33.8" cy="22.5" rx="6.6" ry="8.6" fill="#9BB1CC" stroke="#3F5573" strokeWidth="1.25" />
              <ellipse cx="33.2" cy="23.2" rx="3.8" ry="5.5" fill="#E6C3C9" />
            </g>
            {/* Head */}
            <circle cx="22" cy="22.5" r="10.2" fill="#B2C5DC" stroke="#3F5573" strokeWidth="1.25" />
            {/* Eyes */}
            <circle cx="17.8" cy="20.8" r="1.6" fill="#1F2E42" />
            <circle cx="26.2" cy="20.8" r="1.6" fill="#1F2E42" />
            <circle cx="18.3" cy="20.2" r="0.5" fill="#FFFFFF" />
            <circle cx="26.7" cy="20.2" r="0.5" fill="#FFFFFF" />
            {/* Rosy cheeks */}
            <ellipse cx="15.2" cy="23.8" rx="1.8" ry="1" fill="#F09BA8" opacity="0.55" />
            <ellipse cx="28.8" cy="23.8" rx="1.8" ry="1" fill="#F09BA8" opacity="0.55" />
            {/* Animated Trunk */}
            <path
              d="M20.2 24.4 C20 29.8 20.6 34.4 24.4 34.8 C26.6 35 28 33.4 27.3 31.6 C26.7 30.2 24.8 31 24.6 32.1 C23.7 31.6 23.8 28.4 23.8 24.4"
              fill="#B2C5DC"
              stroke="#3F5573"
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={isLike ? 'wra-origin-top wra-trunk-curl' : ''}
            />
          </g>
        </svg>
      );

    case 'rabbit':
      return (
        <svg viewBox="0 0 44 44" className="w-9 h-9 overflow-visible" aria-hidden="true">
          {soundArcs}
          <g className={isLike ? 'wra-origin-bottom wra-like-hop' : 'wra-part'}>
            {/* Tall Rabbit Ears */}
            <g className={isLike ? '' : 'wra-origin-bottom wra-ear-perk-l'}>
              <ellipse cx="16.4" cy="12" rx="3.4" ry="8.6" transform="rotate(-8 16.4 12)" fill="#FAF5EC" stroke="#857463" strokeWidth="1.25" />
              <ellipse cx="16.5" cy="12.6" rx="1.6" ry="5.6" transform="rotate(-8 16.5 12.6)" fill="#F3B8C2" />
            </g>
            <g className={isLike ? '' : 'wra-origin-bottom wra-ear-perk-r'}>
              <ellipse cx="27.6" cy="12" rx="3.4" ry="8.6" transform="rotate(8 27.6 12)" fill="#FAF5EC" stroke="#857463" strokeWidth="1.25" />
              <ellipse cx="27.5" cy="12.6" rx="1.6" ry="5.6" transform="rotate(8 27.5 12.6)" fill="#F3B8C2" />
            </g>
            {/* Round Head */}
            <ellipse cx="22" cy="26.8" rx="11.2" ry="9.6" fill="#FFFBF4" stroke="#857463" strokeWidth="1.3" />
            {/* Eyes */}
            <circle cx="17.6" cy="25.2" r="1.6" fill="#3B2E26" />
            <circle cx="26.4" cy="25.2" r="1.6" fill="#3B2E26" />
            <circle cx="18.1" cy="24.7" r="0.55" fill="#FFFFFF" />
            <circle cx="26.9" cy="24.7" r="0.55" fill="#FFFFFF" />
            {/* Pink nose & sweet mouth */}
            <ellipse cx="22" cy="28" rx="1.8" ry="1.25" fill="#E88496" />
            <path d="M22 29.2 Q20.5 31 19 30.1 M22 29.2 Q23.5 31 25 30.1" stroke="#857463" strokeWidth="1.2" strokeLinecap="round" fill="none" />
            <ellipse cx="14.4" cy="28.2" rx="2" ry="1.15" fill="#F4A3B0" opacity="0.6" />
            <ellipse cx="29.6" cy="28.2" rx="2" ry="1.15" fill="#F4A3B0" opacity="0.6" />
          </g>
        </svg>
      );

    case 'squirrel':
      return (
        <svg viewBox="0 0 44 44" className="w-9 h-9 overflow-visible" aria-hidden="true">
          {soundArcs}
          <g className={isLike ? 'wra-origin-bottom wra-like-hop' : 'wra-part wra-sound-listen'}>
            {/* Fluffy curled tail */}
            <path
              d="M27.5 33 C35.5 33 38.5 23.5 35 16.5 C32.6 11.8 26.8 11.2 25.5 15.8 C24.6 19 28.4 20.5 29.5 18.6 C31.4 21.8 30.2 27.6 25.6 29.4 Z"
              fill="#C67438"
              stroke="#683513"
              strokeWidth="1.25"
              strokeLinejoin="round"
              className={isLike ? 'wra-origin-bottom wra-tail-fluff' : ''}
            />
            {/* Ears */}
            <g className={isLike ? '' : 'wra-origin-bottom wra-ear-perk-l'}>
              <ellipse cx="14" cy="14.2" rx="2.8" ry="4.2" transform="rotate(-14 14 14.2)" fill="#D28144" stroke="#683513" strokeWidth="1.2" />
            </g>
            <g className={isLike ? '' : 'wra-origin-bottom wra-ear-perk-r'}>
              <ellipse cx="23.5" cy="14.2" rx="2.8" ry="4.2" transform="rotate(14 23.5 14.2)" fill="#D28144" stroke="#683513" strokeWidth="1.2" />
            </g>
            {/* Head */}
            <ellipse cx="18.8" cy="24.2" rx="9.8" ry="9.2" fill="#DC8E50" stroke="#683513" strokeWidth="1.25" />
            {/* Cream belly/cheeks */}
            <ellipse cx="18.8" cy="27.8" rx="6.6" ry="4.4" fill="#FCECD8" />
            {/* Eyes */}
            <circle cx="15" cy="22.4" r="1.65" fill="#2A1508" />
            <circle cx="22.6" cy="22.4" r="1.65" fill="#2A1508" />
            <circle cx="15.5" cy="21.8" r="0.55" fill="#FFFFFF" />
            <circle cx="23.1" cy="21.8" r="0.55" fill="#FFFFFF" />
            {/* Nose & grin */}
            <ellipse cx="18.8" cy="25.5" rx="1.6" ry="1.15" fill="#5D2D10" />
            <path d="M16.6 27.9 Q18.8 29.6 21 27.9" stroke="#683513" strokeWidth="1.2" strokeLinecap="round" fill="none" />
          </g>
        </svg>
      );

    case 'monkey':
      return (
        <svg viewBox="0 0 44 44" className="w-9 h-9 overflow-visible" aria-hidden="true">
          {soundArcs}
          <g className={isLike ? 'wra-part wra-like-tilt' : 'wra-part wra-sound-listen'}>
            {/* Round ears */}
            <g className={isLike ? '' : 'wra-origin-right wra-ear-perk-l'}>
              <circle cx="10" cy="22.5" r="4.6" fill="#9E6236" stroke="#4F2D14" strokeWidth="1.25" />
              <circle cx="10.2" cy="22.6" r="2.4" fill="#F2CFA8" />
            </g>
            <g className={isLike ? '' : 'wra-origin-left wra-ear-perk-r'}>
              <circle cx="34" cy="22.5" r="4.6" fill="#9E6236" stroke="#4F2D14" strokeWidth="1.25" />
              <circle cx="33.8" cy="22.6" r="2.4" fill="#F2CFA8" />
            </g>
            {/* Head */}
            <circle cx="22" cy="23.2" r="11.2" fill="#9E6236" stroke="#4F2D14" strokeWidth="1.3" />
            {/* Face mask */}
            <circle cx="18.2" cy="21.2" r="5" fill="#F6D8B4" />
            <circle cx="25.8" cy="21.2" r="5" fill="#F6D8B4" />
            <ellipse cx="22" cy="27.2" rx="8.6" ry="5.8" fill="#F6D8B4" />
            {/* Eyes */}
            <circle cx="18.2" cy="21.2" r="1.65" fill="#2A1608" />
            <circle cx="25.8" cy="21.2" r="1.65" fill="#2A1608" />
            <circle cx="18.7" cy="20.6" r="0.55" fill="#FFFFFF" />
            <circle cx="26.3" cy="20.6" r="0.55" fill="#FFFFFF" />
            {/* Cute nostrils & smile */}
            <circle cx="20.7" cy="25.2" r="0.7" fill="#6D411E" />
            <circle cx="23.3" cy="25.2" r="0.7" fill="#6D411E" />
            <path d="M17.8 28 Q22 31.4 26.2 28" stroke="#5A3315" strokeWidth="1.35" strokeLinecap="round" fill="none" />
          </g>
        </svg>
      );

    case 'deer':
      return (
        <svg viewBox="0 0 44 44" className="w-9 h-9 overflow-visible" aria-hidden="true">
          {soundArcs}
          <g className={isLike ? 'wra-part wra-like-nod' : 'wra-part wra-sound-listen'}>
            {/* Delicate antlers */}
            <path d="M17.4 15.5 L15.2 8.8 M16.1 11.8 L13.4 10.6 M26.6 15.5 L28.8 8.8 M27.9 11.8 L30.6 10.6" stroke="#7A4C25" strokeWidth="1.5" strokeLinecap="round" />
            {/* Slender ears */}
            <g className={isLike ? '' : 'wra-origin-right wra-ear-perk-l'}>
              <ellipse cx="11.4" cy="18.8" rx="4.5" ry="2.4" transform="rotate(-24 11.4 18.8)" fill="#D99F66" stroke="#6E441F" strokeWidth="1.2" />
            </g>
            <g className={isLike ? '' : 'wra-origin-left wra-ear-perk-r'}>
              <ellipse cx="32.6" cy="18.8" rx="4.5" ry="2.4" transform="rotate(24 32.6 18.8)" fill="#D99F66" stroke="#6E441F" strokeWidth="1.2" />
            </g>
            {/* Fawn head */}
            <path
              d="M12.8 22.5 C12.8 16.5 16.8 14.2 22 14.2 C27.2 14.2 31.2 16.5 31.2 22.5 C31.2 28.8 26.6 34.4 22 34.4 C17.4 34.4 12.8 28.8 12.8 22.5 Z"
              fill="#DFAA72"
              stroke="#6E441F"
              strokeWidth="1.25"
            />
            {/* Forehead spots */}
            <circle cx="20" cy="17.5" r="0.9" fill="#FFF7EB" opacity="0.85" />
            <circle cx="24" cy="17.5" r="0.9" fill="#FFF7EB" opacity="0.85" />
            <circle cx="22" cy="19.2" r="0.75" fill="#FFF7EB" opacity="0.85" />
            {/* Cream muzzle */}
            <ellipse cx="22" cy="29.6" rx="5.2" ry="3.8" fill="#FFF6E8" />
            {/* Gentle eyes */}
            <circle cx="17.4" cy="23.5" r="1.6" fill="#2E1B0C" />
            <circle cx="26.6" cy="23.5" r="1.6" fill="#2E1B0C" />
            <circle cx="17.9" cy="23" r="0.55" fill="#FFFFFF" />
            <circle cx="27.1" cy="23" r="0.55" fill="#FFFFFF" />
            {/* Nose */}
            <ellipse cx="22" cy="28" rx="1.9" ry="1.35" fill="#4E2D14" />
            <path d="M20.2 30.8 Q22 32.1 23.8 30.8" stroke="#6E441F" strokeWidth="1.15" strokeLinecap="round" fill="none" />
          </g>
        </svg>
      );

    case 'bird':
      return (
        <svg viewBox="0 0 44 44" className="w-9 h-9 overflow-visible" aria-hidden="true">
          {soundArcs}
          <g className={isLike ? 'wra-origin-bottom wra-like-hop' : 'wra-part'}>
            {/* Tail feathers */}
            <path d="M12.5 27.5 L7.2 24.4 L9.2 30.2 Z" fill="#0F766E" stroke="#134E4A" strokeWidth="1.15" strokeLinejoin="round" />
            {/* Round songbird body */}
            <ellipse cx="22.4" cy="24.5" rx="11" ry="10.2" fill="#2AA198" stroke="#134E4A" strokeWidth="1.3" />
            {/* Soft cream breast */}
            <path d="M18 33.6 C24.5 34.4 31.2 30.6 32.4 25 C28.2 24.8 21.8 27.6 18 33.6 Z" fill="#EAF7F5" />
            {/* Animated Wing */}
            <path
              d="M14.6 24.2 C16.4 19.6 24.4 20.2 25.8 25.4 C24 28.6 17.6 28.8 14.6 24.2 Z"
              fill="#19827B"
              stroke="#134E4A"
              strokeWidth="1.2"
              strokeLinejoin="round"
              className={isLike ? 'wra-origin-left wra-wing-like' : 'wra-origin-left wra-wing-sound'}
            />
            {/* Beak */}
            <path d="M32.4 21.2 L37.2 22.8 L32.2 24.8 Z" fill="#F2A93B" stroke="#8F550B" strokeWidth="1.15" strokeLinejoin="round" />
            {/* Eye & blush */}
            <circle cx="27.8" cy="20.4" r="1.75" fill="#0F2C2A" />
            <circle cx="28.3" cy="19.8" r="0.6" fill="#FFFFFF" />
            <ellipse cx="29.4" cy="23.2" rx="1.6" ry="0.95" fill="#F49AA7" opacity="0.65" />
            {/* Tiny perch feet */}
            <path d="M20.2 34.5 V37 M24.6 34.5 V37" stroke="#8F550B" strokeWidth="1.35" strokeLinecap="round" />
          </g>
        </svg>
      );

    case 'panda':
    default:
      return (
        <svg viewBox="0 0 44 44" className="w-9 h-9 overflow-visible" aria-hidden="true">
          {soundArcs}
          <g className={isLike ? 'wra-part wra-like-nod' : 'wra-part wra-sound-listen'}>
            {/* Round dark ears */}
            <g className={isLike ? '' : 'wra-origin-bottom wra-ear-perk-l'}>
              <circle cx="12.5" cy="14" r="4.5" fill="#2A313C" />
            </g>
            <g className={isLike ? '' : 'wra-origin-bottom wra-ear-perk-r'}>
              <circle cx="31.5" cy="14" r="4.5" fill="#2A313C" />
            </g>
            {/* Cream head */}
            <ellipse cx="22" cy="24.4" rx="12.4" ry="10.8" fill="#FFFDF9" stroke="#334155" strokeWidth="1.3" />
            {/* Soft charcoal eye patches */}
            <ellipse cx="16.8" cy="23.4" rx="3.4" ry="2.7" transform="rotate(-18 16.8 23.4)" fill="#2A313C" />
            <ellipse cx="27.2" cy="23.4" rx="3.4" ry="2.7" transform="rotate(18 27.2 23.4)" fill="#2A313C" />
            {/* Eyes */}
            <circle cx="17.2" cy="23" r="1.2" fill="#FFFFFF" />
            <circle cx="26.8" cy="23" r="1.2" fill="#FFFFFF" />
            <circle cx="17.4" cy="23" r="0.6" fill="#0F172A" />
            <circle cx="26.6" cy="23" r="0.6" fill="#0F172A" />
            {/* Nose & gentle smile */}
            <ellipse cx="22" cy="26.8" rx="1.85" ry="1.25" fill="#2A313C" />
            <path d="M22 28 Q20.4 29.8 19 29 M22 28 Q23.6 29.8 25 29" stroke="#334155" strokeWidth="1.2" strokeLinecap="round" fill="none" />
            {/* Rosy cheeks */}
            <ellipse cx="13.8" cy="27.2" rx="1.9" ry="1.1" fill="#F497A6" opacity="0.55" />
            <ellipse cx="30.2" cy="27.2" rx="1.9" ry="1.1" fill="#F497A6" opacity="0.55" />
            {/* Cozy waving paw on Like */}
            {isLike && (
              <ellipse
                cx="32.5"
                cy="33.2"
                rx="3.4"
                ry="2.6"
                fill="#2A313C"
                className="wra-origin-left wra-like-paw"
              />
            )}
          </g>
        </svg>
      );
  }
};

export interface WordReactionBadgeProps {
  animal: ReactionAnimalId;
  mode: WordReactionMode;
  phase: 'active' | 'exiting';
  /** Horizontal alignment relative to anchor button so badges never collide or clip near edges */
  align?: 'left' | 'center' | 'right';
}

export const WordReactionBadge: React.FC<WordReactionBadgeProps> = React.memo(
  ({ animal, mode, phase, align = 'center' }) => {
    const positionClass =
      align === 'left'
        ? 'left-0'
        : align === 'right'
          ? 'right-0'
          : 'left-1/2 -translate-x-1/2';

    const stageAnimClass =
      mode === 'like'
        ? 'wra-stage-like'
        : phase === 'exiting'
          ? 'wra-stage-sound-exit'
          : 'wra-stage-sound-enter';

    const ringTone =
      mode === 'like'
        ? 'border-rose-300/75 dark:border-rose-400/35 bg-white/92 dark:bg-slate-900/92 shadow-[0_10px_24px_-8px_rgba(225,29,72,0.28)]'
        : 'border-teal-500/45 dark:border-teal-400/40 bg-white/92 dark:bg-slate-900/92 shadow-[0_10px_24px_-8px_rgba(15,118,110,0.28)]';

    return (
      <div
        aria-hidden="true"
        data-reaction-animal={animal}
        data-reaction-mode={mode}
        title={ANIMAL_ARIA_LABELS[animal]}
        className={`pointer-events-none absolute bottom-full mb-2 z-40 ${positionClass}`}
      >
        <div
          className={`wra-stage ${stageAnimClass} w-[48px] h-[48px] rounded-2xl border backdrop-blur-md flex items-center justify-center ${ringTone}`}
        >
          <AnimalArtwork animal={animal} mode={mode} />
        </div>
      </div>
    );
  },
);
WordReactionBadge.displayName = 'WordReactionBadge';
