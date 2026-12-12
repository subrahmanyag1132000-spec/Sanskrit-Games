import React from 'react';
import type { SanskritWord } from '../data/sanskritData';
import { WordVisual } from './WordVisual';
import { DeveloperEditTrigger } from './developer/DeveloperEditTrigger';
import {
  AnimatedHeartButton,
  AnimatedSpeakerButton,
} from './WordCardActionButtons';

export interface ReferenceWordCardProps {
  word: SanskritWord;
  isFavorite: boolean;
  onToggleFavorite: (wordId: string) => void;
  onToggleMeaning?: () => void;
  meaningVisible?: boolean;
  /** Optional callback fired when audio is missing/pending so parent can show a calm hint */
  onAudioNotice?: (message: string | null) => void;
  isDeveloperAuthenticated?: boolean;
}

/**
 * Balanced responsive Devanagari sizing so short words (गजः) look bold and joyful
 * while longer compound Sanskrit words fit cleanly on one row without squeezing buttons.
 */
function getDevanagariSizeClass(text: string): string {
  const len = Array.from(text.trim()).length;
  if (len <= 5) return 'text-[clamp(1.7rem,7.4vw,2.6rem)]';
  if (len <= 8) return 'text-[clamp(1.45rem,6.2vw,2.25rem)]';
  if (len <= 11) return 'text-[clamp(1.2rem,4.9vw,1.85rem)]';
  return 'text-[clamp(1.02rem,4.1vw,1.48rem)]';
}

/**
 * Memoized upper illustration picture frame.
 * Completely isolated from Heart & Speaker state updates so tapping either button
 * NEVER re-renders the vocabulary artwork or resets its animation.
 */
const WordCardIllustrationFrame = React.memo<{ word: SanskritWord }>(({ word }) => (
  <div className="px-3 sm:px-5 pt-3.5 sm:pt-6 pb-1.5 sm:pb-3">
    <div className="word-card-frame-aspect relative w-full aspect-[1/1.02] sm:aspect-[1/1.05] flex items-center justify-center">
      {/* Back Straight Picture Frame */}
      <div
        aria-hidden="true"
        className="absolute inset-x-[3.5%] inset-y-[2.5%] rounded-[3px] border-[2.5px] sm:border-[3px] border-[#1E2430] bg-gradient-to-br from-[#FCE2E8] via-[#F7EEF8] to-[#D6ECFA]"
      />

      {/* Front Slightly Tilted White-Mat Polaroid Picture Frame */}
      <div className="relative z-10 w-[93%] h-[93%] -rotate-[4.2deg] bg-white p-[7px] sm:p-[11px] rounded-[3px] border-[2.5px] sm:border-[3px] border-[#1E2430] shadow-[0_12px_26px_-14px_rgba(15,23,42,0.28)]">
        <div className="relative w-full h-full overflow-hidden border-[2.5px] sm:border-[3px] border-[#1E2430] bg-gradient-to-br from-[#FCE3E9] via-[#F7EFF8] to-[#D5ECFA] flex items-center justify-center p-2 sm:p-3">
          <WordVisual
            word={word}
            size="card"
            rounded={false}
            className="w-full h-full pointer-events-none"
          />
        </div>
      </div>
    </div>
  </div>
));
WordCardIllustrationFrame.displayName = 'WordCardIllustrationFrame';

/**
 * Exact reference-matched Vocabulary Flashcard (sole shared card across mobile, tablet & desktop):
 * - Clean, large rounded rectangular pure white card filling available mobile width cleanly
 * - Upper area (~78%) featuring slightly overlapping double picture frames
 * - Single clean bottom horizontal row:
 *   [ Animated Heart Button ] — [ Prominent Devanagari Word ] — [ Animated Speaker Button ]
 *
 * Notice: No `overflow-hidden` on <article> so the brief cute animal micro-animations
 * above the Heart & Speaker buttons rise cleanly without clipping while staying inside
 * the card's horizontal width.
 */
export const ReferenceWordCard: React.FC<ReferenceWordCardProps> = React.memo(
  ({
    word,
    isFavorite,
    onToggleFavorite,
    onToggleMeaning,
    meaningVisible = false,
    onAudioNotice,
    isDeveloperAuthenticated = false,
  }) => {
    return (
      <article
        aria-label={`${word.devanagari} vocabulary card`}
        className="word-card-shell relative w-full max-w-[min(416px,100%)] mx-auto bg-white rounded-[26px] sm:rounded-[32px] border border-slate-200/80 shadow-[0_22px_50px_-20px_rgba(15,23,42,0.18),0_6px_18px_-6px_rgba(15,23,42,0.08)] select-none"
      >
        {/* Developer inline edit button (visible strictly to authenticated developer only) */}
        {isDeveloperAuthenticated && (
          <div data-no-swipe="true" className="absolute top-3 right-3 z-20">
            <DeveloperEditTrigger
              size="xs"
              target={{
                itemKey: `word:${word.id}`,
                sectionLabel: 'Vocabulary',
                topicLabel: word.category,
                itemLabel: `${word.devanagari} (${word.english})`,
                sanskritText: word.devanagari,
                phoneticHint: word.phonetic,
                defaultEmoji: word.emoji,
              }}
            />
          </div>
        )}

        {/* Memoized Upper Illustration Area (Zero re-renders on Heart / Speaker taps) */}
        <WordCardIllustrationFrame word={word} />

        {/* Bottom Horizontal Row: Heart (Left) — Sanskrit Word (Centre) — Speaker (Right) */}
        <div
          data-no-swipe="true"
          className="relative z-20 px-2.5 sm:px-6 pt-1 sm:pt-2 pb-3.5 sm:pb-6 flex items-center justify-between gap-1 sm:gap-2"
        >
          {/* Left: Animated Heart Favourite Toggle */}
          <AnimatedHeartButton
            wordId={word.id}
            wordLabel={word.devanagari}
            isFavorite={isFavorite}
            onToggleFavorite={onToggleFavorite}
          />

          {/* Centre: Prominent Sanskrit Vocabulary Word in Devanagari */}
          <button
            type="button"
            data-no-swipe="true"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMeaning?.();
            }}
            aria-expanded={meaningVisible}
            aria-label={`${word.devanagari}. ${meaningVisible ? 'Hide' : 'Show'} English meaning`}
            title="Tap word to toggle meaning"
            className="flex-1 min-w-0 min-h-[48px] px-1 flex items-center justify-center rounded-xl cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <span
              lang="sa"
              className={`word-card-sanskrit tracking-tight text-center leading-tight break-keep truncate max-w-full ${getDevanagariSizeClass(
                word.devanagari,
              )}`}
            >
              {word.devanagari}
            </span>
          </button>

          {/* Right: Animated Working Speaker Button */}
          <AnimatedSpeakerButton
            wordId={word.id}
            devanagari={word.devanagari}
            phonetic={word.phonetic}
            onAudioNotice={onAudioNotice}
          />
        </div>
      </article>
    );
  },
);
ReferenceWordCard.displayName = 'ReferenceWordCard';
