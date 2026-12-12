import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  getSpeechPlaybackState,
  isAudioPendingForText,
  speakSanskrit,
  subscribeSpeechPlaybackState,
  subscribeStudioVoiceNotice,
  type SpeechPlaybackState,
} from '../utils/sound';
import { isReducedMotionActive } from '../utils/vocabAnimationCache';

/* -------------------------------------------------------------------------- */
/*  Lightweight Inline Storybook Animal Micro-Sprites (GPU-only, 0 network)   */
/*  Consistent with ShabdaFun's dark-ink (#1E2430) pastel storybook aesthetic */
/* -------------------------------------------------------------------------- */

const MiniHappyRabbit: React.FC = () => (
  <svg
    viewBox="0 0 64 64"
    className="w-12 h-12 sm:w-[54px] sm:h-[54px] overflow-visible drop-shadow-[0_3px_6px_rgba(30,36,48,0.18)]"
    aria-hidden="true"
  >
    {/* Left & right perky rabbit ears */}
    <path
      d="M24 27C20 15 21 6 26 6C30 6 31 15 30 26Z"
      fill="#FFFDF9"
      stroke="#1E2430"
      strokeWidth="2.3"
      strokeLinejoin="round"
    />
    <path
      d="M25 23C23 15 24 10 26 10C28 10 28.5 15 28 22Z"
      fill="#FAD0DA"
    />
    <path
      d="M40 27C44 15 43 6 38 6C34 6 33 15 34 26Z"
      fill="#FFFDF9"
      stroke="#1E2430"
      strokeWidth="2.3"
      strokeLinejoin="round"
    />
    <path
      d="M39 23C41 15 40 10 38 10C36 10 35.5 15 36 22Z"
      fill="#FAD0DA"
    />
    {/* Round bunny head */}
    <ellipse
      cx="32"
      cy="38"
      rx="16"
      ry="14"
      fill="#FFFDF9"
      stroke="#1E2430"
      strokeWidth="2.4"
    />
    {/* Joyful squinting eyes */}
    <path
      d="M23 36C24.5 33.5 27.5 33.5 29 36"
      fill="none"
      stroke="#1E2430"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M35 36C36.5 33.5 39.5 33.5 41 36"
      fill="none"
      stroke="#1E2430"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    {/* Rosy cheeks */}
    <ellipse cx="21" cy="40.5" rx="3.4" ry="2.1" fill="#F7A7B8" opacity="0.8" />
    <ellipse cx="43" cy="40.5" rx="3.4" ry="2.1" fill="#F7A7B8" opacity="0.8" />
    {/* Cute pink nose & smile */}
    <ellipse cx="32" cy="39.5" rx="2.3" ry="1.6" fill="#F25C78" />
    <path
      d="M29.2 42.5C30.8 44.3 33.2 44.3 34.8 42.5"
      fill="none"
      stroke="#1E2430"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    {/* Tiny paws hugging a mini red heart */}
    <circle cx="24" cy="49.5" r="3.6" fill="#FFFDF9" stroke="#1E2430" strokeWidth="2" />
    <circle cx="40" cy="49.5" r="3.6" fill="#FFFDF9" stroke="#1E2430" strokeWidth="2" />
    <path
      d="M32 55.5C31.6 55.2 26 51.2 26 47.4C26 45.4 27.6 44 29.5 44C30.7 44 31.5 44.6 32 45.4C32.5 44.6 33.3 44 34.5 44C36.4 44 38 45.4 38 47.4C38 51.2 32.4 55.2 32 55.5Z"
      fill="#F23F4B"
      stroke="#1E2430"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
  </svg>
);

const MiniHappyElephant: React.FC<{ variant: 'heart' | 'speaker' }> = ({ variant }) => (
  <svg
    viewBox="0 0 64 64"
    className="w-12 h-12 sm:w-[54px] sm:h-[54px] overflow-visible drop-shadow-[0_3px_6px_rgba(30,36,48,0.18)]"
    aria-hidden="true"
  >
    {/* Cute pink-lined elephant ears */}
    <path
      d="M20 26C11 22 6 29 9 38C11 43 17 44 21 40Z"
      fill="#B8CCE0"
      stroke="#1E2430"
      strokeWidth="2.3"
      strokeLinejoin="round"
    />
    <path d="M18 29C13 27 10 31 12 36C13.5 39 17 39.5 19 37Z" fill="#FAD0DA" />
    <path
      d="M44 26C53 22 58 29 55 38C53 43 47 44 43 40Z"
      fill="#B8CCE0"
      stroke="#1E2430"
      strokeWidth="2.3"
      strokeLinejoin="round"
    />
    <path d="M46 29C51 27 54 31 52 36C50.5 39 47 39.5 45 37Z" fill="#FAD0DA" />
    {/* Head */}
    <circle cx="32" cy="35" r="15" fill="#B8CCE0" stroke="#1E2430" strokeWidth="2.4" />
    {/* Happy crinkled eyes */}
    <path
      d="M23.5 33C25 30.5 27.5 30.5 29 33"
      fill="none"
      stroke="#1E2430"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M35 33C36.5 30.5 39 30.5 40.5 33"
      fill="none"
      stroke="#1E2430"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    {/* Blush cheeks */}
    <ellipse cx="22.5" cy="38" rx="3.2" ry="2" fill="#F7A7B8" opacity="0.85" />
    <ellipse cx="41.5" cy="38" rx="3.2" ry="2" fill="#F7A7B8" opacity="0.85" />
    {/* Raised cheerful trunk */}
    <path
      d="M31 39C31 45 36 47 42 44C46 42 47 37 44 35C42 33.8 40 35.8 41 37.5C41.5 38.6 40 40.5 37.5 40.5C35.5 40.5 34.5 39 34.5 37.5"
      fill="#B8CCE0"
      stroke="#1E2430"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {variant === 'heart' ? (
      /* Tiny floating heart above trunk */
      <path
        d="M46 21C45.7 20.8 41.5 17.8 41.5 15C41.5 13.5 42.7 12.4 44.1 12.4C45 12.4 45.6 12.9 46 13.5C46.4 12.9 47 12.4 47.9 12.4C49.3 12.4 50.5 13.5 50.5 15C50.5 17.8 46.3 20.8 46 21Z"
        fill="#F23F4B"
        stroke="#1E2430"
        strokeWidth="1.6"
      />
    ) : (
      /* Tiny joyful sound arcs by trunk */
      <g fill="none" stroke="#0EA5E9" strokeWidth="2.2" strokeLinecap="round">
        <path d="M47 17C50 18.8 51.2 22 50 25" />
        <path d="M51.5 14C55.5 16.5 57 21.2 55.2 26" />
      </g>
    )}
  </svg>
);

const MiniSingingBird: React.FC = () => (
  <svg
    viewBox="0 0 64 64"
    className="w-12 h-12 sm:w-[54px] sm:h-[54px] overflow-visible drop-shadow-[0_3px_6px_rgba(30,36,48,0.18)]"
    aria-hidden="true"
  >
    {/* Animated tiny singing sound arcs */}
    <g fill="none" stroke="#0284C7" strokeWidth="2.2" strokeLinecap="round">
      <path d="M12 22C9 25 9 30 12 33" />
      <path d="M7.5 19C3.5 23.5 3.5 31.5 7.5 36" />
    </g>
    {/* Tail */}
    <path
      d="M47 41L57 45L50 51Z"
      fill="#26A65B"
      stroke="#1E2430"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    {/* Plump storybook parrot/bird body */}
    <ellipse
      cx="34"
      cy="37"
      rx="15"
      ry="14"
      fill="#62D26F"
      stroke="#1E2430"
      strokeWidth="2.4"
    />
    {/* Soft sunlit belly */}
    <ellipse cx="30" cy="41" rx="9" ry="7.5" fill="#C7F7A6" />
    {/* Cute crest feathers */}
    <path
      d="M32 23C32 18 35 15 38 17C38 19 37 21 35 23"
      fill="#FACC15"
      stroke="#1E2430"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    {/* Perked wing */}
    <path
      d="M36 33C44 30 51 35 48 43C43 45 37 43 35 38Z"
      fill="#38B764"
      stroke="#1E2430"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    {/* Happy open singing beak */}
    <path
      d="M21 31L13 33.5L21 36.5Z"
      fill="#F59E0B"
      stroke="#1E2430"
      strokeWidth="2.1"
      strokeLinejoin="round"
    />
    <path
      d="M21 36.5L15.5 39L22 40Z"
      fill="#EA580C"
      stroke="#1E2430"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    {/* Sparkly eye & blush */}
    <circle cx="27.5" cy="31.5" r="3.4" fill="#FFFFFF" stroke="#1E2430" strokeWidth="1.8" />
    <circle cx="26.8" cy="31.5" r="1.8" fill="#1E2430" />
    <circle cx="26.2" cy="30.6" r="0.7" fill="#FFFFFF" />
    <ellipse cx="29" cy="37.5" rx="3" ry="1.8" fill="#F7A7B8" opacity="0.8" />
  </svg>
);

/* -------------------------------------------------------------------------- */
/*  1. AnimatedHeartButton (Isolated state -> never rerenders card visual!)   */
/* -------------------------------------------------------------------------- */

export interface AnimatedHeartButtonProps {
  wordId: string;
  wordLabel: string;
  isFavorite: boolean;
  onToggleFavorite: (wordId: string) => void;
}

const HEART_PARTICLES = [
  { id: 0, dx: '-22px', dy: '-38px', delay: '0ms', scale: 0.78, color: '#F23F4B' },
  { id: 1, dx: '-10px', dy: '-50px', delay: '50ms', scale: 0.92, color: '#FB7185' },
  { id: 2, dx: '8px', dy: '-54px', delay: '90ms', scale: 0.85, color: '#F43F5E' },
  { id: 3, dx: '24px', dy: '-40px', delay: '40ms', scale: 0.72, color: '#FDA4AF' },
  { id: 4, dx: '-28px', dy: '-22px', delay: '110ms', scale: 0.66, color: '#FB7185' },
  { id: 5, dx: '28px', dy: '-24px', delay: '130ms', scale: 0.68, color: '#F23F4B' },
] as const;

export const AnimatedHeartButton: React.FC<AnimatedHeartButtonProps> = React.memo(
  ({ wordId, wordLabel, isFavorite, onToggleFavorite }) => {
    const [celebrationId, setCelebrationId] = useState<number>(0);
    const [heartAnimState, setHeartAnimState] = useState<'idle' | 'like' | 'unlike'>('idle');
    const [animalVariant, setAnimalVariant] = useState<'rabbit' | 'elephant'>('rabbit');
    const lastTapRef = useRef<number>(0);
    const celebrationTimerRef = useRef<number | null>(null);
    const heartTimerRef = useRef<number | null>(null);

    // Clear any transient burst if the card word changes
    useEffect(() => {
      setCelebrationId(0);
      setHeartAnimState('idle');
    }, [wordId]);

    useEffect(() => {
      return () => {
        if (celebrationTimerRef.current !== null) window.clearTimeout(celebrationTimerRef.current);
        if (heartTimerRef.current !== null) window.clearTimeout(heartTimerRef.current);
      };
    }, []);

    const handleClick = useCallback(
      (e: React.MouseEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        const now = Date.now();
        // Guard against accidental mobile double-tap bounce
        if (now - lastTapRef.current < 160) return;
        lastTapRef.current = now;

        const willBeFavorite = !isFavorite;
        const reduced = isReducedMotionActive();

        if (heartTimerRef.current !== null) window.clearTimeout(heartTimerRef.current);
        if (celebrationTimerRef.current !== null) window.clearTimeout(celebrationTimerRef.current);

        if (willBeFavorite) {
          if (!reduced) {
            setHeartAnimState('like');
            setAnimalVariant((prev) => (prev === 'rabbit' ? 'elephant' : 'rabbit'));
            setCelebrationId((prev) => prev + 1);
            heartTimerRef.current = window.setTimeout(() => setHeartAnimState('idle'), 620);
            celebrationTimerRef.current = window.setTimeout(() => setCelebrationId(0), 1050);
          }
        } else {
          // Smooth unlike return without celebration animation
          setCelebrationId(0);
          if (!reduced) {
            setHeartAnimState('unlike');
            heartTimerRef.current = window.setTimeout(() => setHeartAnimState('idle'), 420);
          }
        }

        // No unwanted sound effect on heart tap
        onToggleFavorite(wordId);
      },
      [isFavorite, onToggleFavorite, wordId],
    );

    return (
      <div
        data-no-swipe="true"
        className="relative shrink-0 flex items-center justify-center"
      >
        {/* Brief pop-out animal & floating heart particles (strictly transient on LIKE) */}
        {celebrationId > 0 && (
          <div
            key={celebrationId}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 bottom-[calc(100%-2px)] z-30 flex items-end justify-center w-14 h-14"
          >
            {/* Floating heart particle burst */}
            {HEART_PARTICLES.map((p) => (
              <svg
                key={p.id}
                viewBox="0 0 20 20"
                style={
                  {
                    '--hx': p.dx,
                    '--hy': p.dy,
                    '--hs': p.scale,
                    animationDelay: p.delay,
                  } as React.CSSProperties
                }
                className="heart-burst-particle absolute bottom-1 left-5 w-3.5 h-3.5 overflow-visible"
              >
                <path
                  d="M10 17.5C9.6 17.2 2.4 12.2 2.4 7.2C2.4 4.7 4.4 2.8 6.8 2.8C8.3 2.8 9.4 3.5 10 4.5C10.6 3.5 11.7 2.8 13.2 2.8C15.6 2.8 17.6 4.7 17.6 7.2C17.6 12.2 10.4 17.2 10 17.5Z"
                  fill={p.color}
                  stroke="#1E2430"
                  strokeWidth="1.5"
                />
              </svg>
            ))}

            {/* Cute tiny storybook animal popping out happily and disappearing */}
            <div className="animal-popout-like">
              {animalVariant === 'rabbit' ? (
                <MiniHappyRabbit />
              ) : (
                <MiniHappyElephant variant="heart" />
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          data-no-swipe="true"
          onClick={handleClick}
          aria-pressed={isFavorite}
          aria-label={
            isFavorite
              ? `Remove ${wordLabel} from favourites`
              : `Add ${wordLabel} to favourites`
          }
          title={isFavorite ? 'Remove from favourites' : 'Save to favourites'}
          className="relative z-10 min-w-[48px] min-h-[48px] w-12 h-12 sm:w-[52px] sm:h-[52px] flex items-center justify-center rounded-2xl cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 active:scale-95 hover:bg-rose-50/75 transition-colors"
        >
          <svg
            viewBox="0 0 36 36"
            className={`w-9 h-9 sm:w-10 sm:h-10 overflow-visible will-change-transform ${
              heartAnimState === 'like'
                ? 'heart-like-spring'
                : heartAnimState === 'unlike'
                  ? 'heart-unlike-ease'
                  : ''
            }`}
            aria-hidden="true"
          >
            <path
              d="M18 30.8C17.4 30.3 5.2 21.7 5.2 13.1C5.2 8.7 8.6 5.4 12.8 5.4C15.2 5.4 17 6.6 18 8.3C19 6.6 20.8 5.4 23.2 5.4C27.4 5.4 30.8 8.7 30.8 13.1C30.8 21.7 18.6 30.3 18 30.8Z"
              fill={isFavorite ? '#F23F4B' : 'rgba(242, 63, 75, 0)'}
              stroke="#1E2430"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="transition-[fill] duration-[420ms] ease-out"
            />
            <path
              d="M10.4 11.4C10.9 9.7 12.3 8.8 14 8.8"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
              className={`transition-opacity duration-[420ms] ${
                isFavorite ? 'opacity-70' : 'opacity-0'
              }`}
            />
          </svg>
        </button>
      </div>
    );
  },
);
AnimatedHeartButton.displayName = 'AnimatedHeartButton';

/* -------------------------------------------------------------------------- */
/*  2. AnimatedSpeakerButton (Isolated audio subscription -> 0 card rerender) */
/* -------------------------------------------------------------------------- */

export interface AnimatedSpeakerButtonProps {
  wordId: string;
  devanagari: string;
  phonetic: string;
  onAudioNotice?: (message: string | null) => void;
}

export const AnimatedSpeakerButton: React.FC<AnimatedSpeakerButtonProps> = React.memo(
  ({ wordId, devanagari, phonetic, onAudioNotice }) => {
    const controlId = useId();
    const cleanText = devanagari.trim();

    const [playback, setPlayback] = useState<SpeechPlaybackState>(() => getSpeechPlaybackState());
    const [isPendingAudio, setIsPendingAudio] = useState<boolean>(() =>
      isAudioPendingForText(cleanText),
    );
    const [tapPopId, setTapPopId] = useState<number>(0);
    const [speakerBounce, setSpeakerBounce] = useState<boolean>(false);
    const [animalVariant, setAnimalVariant] = useState<'bird' | 'elephant'>('bird');

    const lastTapRef = useRef<number>(0);
    const popTimerRef = useRef<number | null>(null);
    const bounceTimerRef = useRef<number | null>(null);

    useEffect(() => {
      setIsPendingAudio(isAudioPendingForText(cleanText));
      setTapPopId(0);
      setSpeakerBounce(false);
      onAudioNotice?.(null);
    }, [cleanText, onAudioNotice]);

    useEffect(() => {
      const unsubState = subscribeSpeechPlaybackState((next) => {
        setPlayback(next);
        if (next.status === 'playing' && next.activeControlId === controlId) {
          setIsPendingAudio(false);
          onAudioNotice?.(null);
        }
      });
      const unsubNotice = subscribeStudioVoiceNotice((notice) => {
        if (notice.text && notice.text.trim() === cleanText) {
          setIsPendingAudio(true);
          onAudioNotice?.('Audio for this word is being prepared — you can keep exploring!');
        }
      });
      return () => {
        unsubState();
        unsubNotice();
      };
    }, [cleanText, controlId, onAudioNotice]);

    useEffect(() => {
      return () => {
        if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);
        if (bounceTimerRef.current !== null) window.clearTimeout(bounceTimerRef.current);
      };
    }, []);

    const isThisControl = playback.activeControlId === controlId;
    const isLoadingAudio = isThisControl && playback.status === 'loading';
    const isPlayingAudio = isThisControl && playback.status === 'playing';

    const handleClick = useCallback(
      (e: React.MouseEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        const now = Date.now();
        // Prevent unintended rapid double-tap jitter while still allowing intentional replay
        if (now - lastTapRef.current < 150) return;
        lastTapRef.current = now;

        const reduced = isReducedMotionActive();
        if (!reduced) {
          if (bounceTimerRef.current !== null) window.clearTimeout(bounceTimerRef.current);
          if (popTimerRef.current !== null) window.clearTimeout(popTimerRef.current);

          setSpeakerBounce(false);
          // Re-trigger CSS spring cleanly on consecutive taps
          window.requestAnimationFrame(() => {
            setSpeakerBounce(true);
          });
          setAnimalVariant((prev) => (prev === 'bird' ? 'elephant' : 'bird'));
          setTapPopId((prev) => prev + 1);

          bounceTimerRef.current = window.setTimeout(() => setSpeakerBounce(false), 560);
          popTimerRef.current = window.setTimeout(() => setTapPopId(0), 1040);
        }

        // Exclusively plays ShabdaFun's stored canonical Sanskrit audio (never browser TTS)
        speakSanskrit(cleanText, phonetic, 'sanskrit', controlId, `word:${wordId}`);
      },
      [cleanText, controlId, phonetic, wordId],
    );

    return (
      <div
        data-no-swipe="true"
        className="relative shrink-0 flex items-center justify-center"
      >
        {/* Brief storybook animal pop-out reacting to the Sanskrit word */}
        {tapPopId > 0 && !isPendingAudio && (
          <div
            key={tapPopId}
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bottom-[calc(100%-2px)] z-30 flex items-end justify-center w-14 h-14"
          >
            <div className="animal-popout-speak">
              {animalVariant === 'bird' ? (
                <MiniSingingBird />
              ) : (
                <MiniHappyElephant variant="speaker" />
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          data-no-swipe="true"
          onClick={handleClick}
          aria-busy={isLoadingAudio}
          aria-pressed={isPlayingAudio}
          aria-label={
            isLoadingAudio
              ? `Loading audio for ${cleanText}`
              : isPlayingAudio
                ? `Playing ${cleanText}, tap to replay`
                : `Listen to ${cleanText}`
          }
          title={
            isLoadingAudio
              ? 'Loading audio…'
              : isPlayingAudio
                ? 'Playing — tap to replay'
                : isPendingAudio
                  ? 'Audio unavailable yet'
                  : `Listen to ${cleanText}`
          }
          className={`relative z-10 min-w-[48px] min-h-[48px] w-12 h-12 sm:w-[52px] sm:h-[52px] flex items-center justify-center rounded-2xl cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 active:scale-95 transition-colors duration-300 ${
            isPlayingAudio
              ? 'bg-sky-100/85'
              : isPendingAudio
                ? 'opacity-65 hover:bg-slate-100/80'
                : 'hover:bg-sky-50/85'
          }`}
        >
          {/* Soft expanding sound ring while Sanskrit audio is actively playing */}
          {isPlayingAudio && (
            <span
              aria-hidden="true"
              className="speaker-playing-ring pointer-events-none absolute inset-1 rounded-2xl border-2 border-sky-400/75"
            />
          )}

          <svg
            viewBox="0 0 40 36"
            className={`w-10 h-9 sm:w-11 sm:h-10 overflow-visible will-change-transform ${
              speakerBounce ? 'speaker-tap-spring' : ''
            } ${isLoadingAudio ? 'animate-pulse' : ''}`}
            aria-hidden="true"
          >
            {/* Speaker Tail Block (Coral-Red matching reference) */}
            <path
              d="M4.5 13.5H10.5V22.5H4.5C3.4 22.5 2.5 21.6 2.5 20.5V15.5C2.5 14.4 3.4 13.5 4.5 13.5Z"
              fill={isPendingAudio ? '#CBD5E1' : '#F25C62'}
              stroke="#1E2430"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Speaker Horn Cone (Sky-Blue matching reference) */}
            <path
              d="M10.5 13.5L21 6.5C21.8 6 22.8 6.5 22.8 7.5V28.5C22.8 29.5 21.8 30 21 29.5L10.5 22.5V13.5Z"
              fill={isPendingAudio ? '#E2E8F0' : '#8DC6F7'}
              stroke="#1E2430"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Three Curved Sound Waves — smoothly animated during active playback */}
            <path
              d="M27.2 13.2C29.1 15.8 29.1 20.2 27.2 22.8"
              fill="none"
              stroke={isPlayingAudio ? '#0284C7' : '#1E2430'}
              strokeWidth="2.4"
              strokeLinecap="round"
              className={`transition-colors duration-300 ${
                isPlayingAudio || speakerBounce ? 'speaker-wave-1' : ''
              }`}
            />
            <path
              d="M31.2 10.2C34 14.5 34 21.5 31.2 25.8"
              fill="none"
              stroke={isPlayingAudio ? '#0284C7' : '#1E2430'}
              strokeWidth="2.4"
              strokeLinecap="round"
              className={`transition-colors duration-300 ${
                isPlayingAudio || speakerBounce ? 'speaker-wave-2' : ''
              }`}
            />
            <path
              d="M35.2 7.5C38.8 13.4 38.8 22.6 35.2 28.5"
              fill="none"
              stroke={isPlayingAudio ? '#0284C7' : '#1E2430'}
              strokeWidth="2.4"
              strokeLinecap="round"
              className={`transition-colors duration-300 ${
                isPlayingAudio || speakerBounce ? 'speaker-wave-3' : ''
              }`}
            />
          </svg>
        </button>
      </div>
    );
  },
);
AnimatedSpeakerButton.displayName = 'AnimatedSpeakerButton';
