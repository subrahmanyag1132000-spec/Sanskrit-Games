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
/*  1. AnimatedHeartButton (Refined glass favourite control, >= 44x44 touch)  */
/* -------------------------------------------------------------------------- */

export interface AnimatedHeartButtonProps {
  wordId: string;
  wordLabel: string;
  isFavorite: boolean;
  onToggleFavorite: (wordId: string) => void;
  /** True when rendered on non-interactive stacked preview cards */
  isPreview?: boolean;
  size?: 'md' | 'lg';
}

export const AnimatedHeartButton: React.FC<AnimatedHeartButtonProps> = React.memo(
  ({ wordId, wordLabel, isFavorite, onToggleFavorite, isPreview = false, size = 'md' }) => {
    const [heartAnimState, setHeartAnimState] = useState<'idle' | 'like' | 'unlike'>('idle');
    const lastTapRef = useRef<number>(0);
    const heartTimerRef = useRef<number | null>(null);

    useEffect(() => {
      setHeartAnimState('idle');
    }, [wordId]);

    useEffect(() => {
      return () => {
        if (heartTimerRef.current !== null) window.clearTimeout(heartTimerRef.current);
      };
    }, []);

    const handleClick = useCallback(
      (e: React.MouseEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        const now = Date.now();
        if (now - lastTapRef.current < 160) return;
        lastTapRef.current = now;

        const willBeFavorite = !isFavorite;
        const reduced = isReducedMotionActive();

        if (heartTimerRef.current !== null) window.clearTimeout(heartTimerRef.current);

        if (!reduced) {
          setHeartAnimState(willBeFavorite ? 'like' : 'unlike');
          heartTimerRef.current = window.setTimeout(
            () => setHeartAnimState('idle'),
            willBeFavorite ? 420 : 300,
          );
        }

        onToggleFavorite(wordId);
      },
      [isFavorite, onToggleFavorite, wordId],
    );

    const dims =
      size === 'lg'
        ? 'min-w-[46px] min-h-[46px] w-[46px] h-[46px]'
        : 'min-w-[44px] min-h-[44px] w-11 h-11';

    return (
      <div data-no-swipe="true" className="relative shrink-0 flex items-center justify-center">
        <button
          type="button"
          data-no-swipe="true"
          tabIndex={isPreview ? -1 : undefined}
          onClick={isPreview ? undefined : handleClick}
          aria-pressed={isFavorite}
          aria-label={
            isFavorite
              ? `Remove ${wordLabel} from favourites`
              : `Add ${wordLabel} to favourites`
          }
          title={isFavorite ? 'Remove from favourites' : 'Save to favourites'}
          className={`glass-control relative z-10 ${dims} flex items-center justify-center rounded-xl cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 active:scale-[0.95] transition-all duration-200 ${
            isFavorite
              ? 'border-rose-300/80 dark:border-rose-400/35 bg-rose-50/70 dark:bg-rose-950/45 text-rose-600 dark:text-rose-400'
              : 'text-slate-500 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400'
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            className={`w-[21px] h-[21px] overflow-visible will-change-transform ${
              heartAnimState === 'like'
                ? 'heart-like-spring'
                : heartAnimState === 'unlike'
                  ? 'heart-unlike-ease'
                  : ''
            }`}
            aria-hidden="true"
          >
            <path
              d="M12 20.25C11.65 19.95 4 14.3 4 8.75C4 5.95 6.18 3.75 8.85 3.75C10.42 3.75 11.44 4.5 12 5.45C12.56 4.5 13.58 3.75 15.15 3.75C17.82 3.75 20 5.95 20 8.75C20 14.3 12.35 19.95 12 20.25Z"
              fill={isFavorite ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="1.85"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="transition-[fill] duration-300 ease-out"
            />
          </svg>
        </button>
      </div>
    );
  },
);
AnimatedHeartButton.displayName = 'AnimatedHeartButton';

/* -------------------------------------------------------------------------- */
/*  2. AnimatedSpeakerButton (Refined canonical Sanskrit audio control)       */
/* -------------------------------------------------------------------------- */

export interface AnimatedSpeakerButtonProps {
  wordId: string;
  devanagari: string;
  phonetic: string;
  onAudioNotice?: (message: string | null) => void;
  /** True when rendered on non-interactive stacked preview cards */
  isPreview?: boolean;
  /** Optional text label shown next to the speaker icon (e.g., "Listen" on desktop) */
  showLabel?: boolean;
  size?: 'md' | 'lg';
}

export const AnimatedSpeakerButton: React.FC<AnimatedSpeakerButtonProps> = React.memo(
  ({
    wordId,
    devanagari,
    phonetic,
    onAudioNotice,
    isPreview = false,
    showLabel = false,
    size = 'md',
  }) => {
    const controlId = useId();
    const cleanText = devanagari.trim();

    const [playback, setPlayback] = useState<SpeechPlaybackState>(() => getSpeechPlaybackState());
    const [isPendingAudio, setIsPendingAudio] = useState<boolean>(() =>
      isAudioPendingForText(cleanText),
    );
    const lastTapRef = useRef<number>(0);

    useEffect(() => {
      if (isPreview) return;
      setIsPendingAudio(isAudioPendingForText(cleanText));
      onAudioNotice?.(null);
    }, [cleanText, isPreview, onAudioNotice]);

    useEffect(() => {
      if (isPreview) return;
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
          onAudioNotice?.('Audio for this word is being prepared — you can keep exploring.');
        }
      });
      return () => {
        unsubState();
        unsubNotice();
      };
    }, [cleanText, controlId, isPreview, onAudioNotice]);

    const isThisControl = playback.activeControlId === controlId;
    const isLoadingAudio = isThisControl && playback.status === 'loading';
    const isPlayingAudio = isThisControl && playback.status === 'playing';

    const handleClick = useCallback(
      (e: React.MouseEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        const now = Date.now();
        if (now - lastTapRef.current < 150) return;
        lastTapRef.current = now;

        // Exclusively plays ShabdaFun's stored canonical Sanskrit audio (never browser TTS)
        speakSanskrit(cleanText, phonetic, 'sanskrit', controlId, `word:${wordId}`);
      },
      [cleanText, controlId, phonetic, wordId],
    );

    const dims = showLabel
      ? 'min-h-[44px] px-4 py-2 gap-2'
      : size === 'lg'
        ? 'min-w-[46px] min-h-[46px] w-[46px] h-[46px]'
        : 'min-w-[44px] min-h-[44px] w-11 h-11';

    return (
      <div data-no-swipe="true" className="relative shrink-0 flex items-center justify-center">
        <button
          type="button"
          data-no-swipe="true"
          tabIndex={isPreview ? -1 : undefined}
          onClick={isPreview ? undefined : handleClick}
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
          className={`relative z-10 ${dims} flex items-center justify-center rounded-xl cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] active:scale-[0.96] transition-all duration-200 ${
            isPlayingAudio
              ? 'bg-[#0F766E] dark:bg-teal-500 text-white dark:text-slate-950 border border-[#0F766E] dark:border-teal-400 shadow-[0_6px_18px_-6px_rgba(15,118,110,0.45)]'
              : isPendingAudio
                ? 'glass-control text-slate-400 dark:text-slate-500 opacity-70'
                : 'bg-[#0F766E] hover:bg-[#0D665F] dark:bg-teal-500/90 dark:hover:bg-teal-400 text-white dark:text-slate-950 border border-teal-700/20 dark:border-teal-300/30 shadow-[0_6px_18px_-8px_rgba(15,118,110,0.45)]'
          }`}
        >
          {/* Subtle expanding ripple ring while canonical Sanskrit audio is actively playing */}
          {isPlayingAudio && !isPreview && (
            <span
              aria-hidden="true"
              className="speaker-playing-ring pointer-events-none absolute -inset-0.5 rounded-[14px] border border-[#0F766E]/60 dark:border-teal-300/60"
            />
          )}

          <svg
            viewBox="0 0 24 24"
            className={`w-[20px] h-[20px] shrink-0 ${isLoadingAudio ? 'animate-pulse' : ''}`}
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M11 5.5L6.5 9.25H3.5C2.95 9.25 2.5 9.7 2.5 10.25V13.75C2.5 14.3 2.95 14.75 3.5 14.75H6.5L11 18.5V5.5Z"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M15.1 9.1C16.35 10.45 16.35 13.55 15.1 14.9"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              className={isPlayingAudio ? 'speaker-wave-1' : ''}
            />
            <path
              d="M18.1 6.7C20.55 9.35 20.55 14.65 18.1 17.3"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              className={isPlayingAudio ? 'speaker-wave-2' : ''}
            />
          </svg>

          {showLabel && (
            <span className="text-xs font-semibold tracking-wide whitespace-nowrap">
              {isLoadingAudio ? 'Loading…' : isPlayingAudio ? 'Playing' : 'Listen'}
            </span>
          )}
        </button>
      </div>
    );
  },
);
AnimatedSpeakerButton.displayName = 'AnimatedSpeakerButton';
