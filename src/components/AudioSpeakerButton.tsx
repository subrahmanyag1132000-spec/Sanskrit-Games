import React, { useEffect, useId, useState } from 'react';
import { Clock3, Loader2, Volume2 } from 'lucide-react';
import {
  getSpeechPlaybackState,
  isAudioPendingForText,
  speakInstruction,
  speakSanskrit,
  subscribeSpeechPlaybackState,
  subscribeStudioVoiceNotice,
  type SanskritSpeechKind,
  type SpeechLanguage,
  type SpeechPlaybackState,
} from '../utils/sound';

export interface AudioSpeakerButtonProps {
  text: string;
  language?: SpeechLanguage;
  kind?: SanskritSpeechKind;
  phoneticHint?: string;
  controlId?: string;
  audioItemKey?: string;
  label?: string;
  ariaLabel?: string;
  title?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  variant?: 'sky' | 'indigo' | 'emerald' | 'amber' | 'violet' | 'white' | 'subtle' | 'solid-sky';
  stopPropagation?: boolean;
  className?: string;
  onBeforePlay?: () => void;
}

const SIZE_STYLES: Record<NonNullable<AudioSpeakerButtonProps['size']>, string> = {
  xs: 'min-w-[36px] min-h-[36px] px-2 py-1 text-[11px] rounded-lg gap-1',
  sm: 'min-w-[40px] min-h-[40px] px-2.5 py-1.5 text-xs rounded-xl gap-1.5',
  md: 'min-w-[44px] min-h-[44px] px-3 py-2 text-xs sm:text-sm rounded-xl gap-1.5',
  lg: 'min-w-[44px] min-h-[44px] px-3.5 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm rounded-2xl gap-2',
};

const ICON_SIZES: Record<NonNullable<AudioSpeakerButtonProps['size']>, string> = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-4 h-4',
  lg: 'w-5 h-5',
};

const VARIANT_STYLES: Record<
  NonNullable<AudioSpeakerButtonProps['variant']>,
  { idle: string; active: string }
> = {
  sky: {
    idle: 'bg-sky-50 hover:bg-sky-100 text-[#007AFF] border border-sky-200/80 dark:bg-sky-500/15 dark:hover:bg-sky-500/25 dark:text-sky-300 dark:border-sky-500/30',
    active: 'bg-[#007AFF] text-white border border-[#007AFF] ring-2 ring-sky-300/70',
  },
  'solid-sky': {
    idle: 'bg-[#007AFF] hover:bg-[#0066D6] text-white border border-[#007AFF] shadow-xs',
    active: 'bg-[#0055B3] text-white border border-[#0055B3] ring-2 ring-sky-300/80',
  },
  indigo: {
    idle: 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25 dark:text-indigo-300 dark:border-indigo-500/30',
    active: 'bg-indigo-600 text-white border border-indigo-600 ring-2 ring-indigo-300/70',
  },
  emerald: {
    idle: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 dark:text-emerald-300 dark:border-emerald-500/30',
    active: 'bg-emerald-600 text-white border border-emerald-600 ring-2 ring-emerald-300/70',
  },
  amber: {
    idle: 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 dark:text-amber-300 dark:border-amber-500/30',
    active: 'bg-amber-600 text-white border border-amber-600 ring-2 ring-amber-300/70',
  },
  violet: {
    idle: 'bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200/80 dark:bg-violet-500/15 dark:hover:bg-violet-500/25 dark:text-violet-300 dark:border-violet-500/30',
    active: 'bg-violet-600 text-white border border-violet-600 ring-2 ring-violet-300/70',
  },
  white: {
    idle: 'bg-white/95 hover:bg-white text-[#007AFF] border border-white/60 shadow-sm dark:bg-zinc-900/90 dark:hover:bg-zinc-800 dark:text-sky-300 dark:border-white/15',
    active: 'bg-[#007AFF] text-white border border-[#007AFF] ring-2 ring-sky-300/80 shadow-sm',
  },
  subtle: {
    idle: 'bg-slate-100/90 hover:bg-sky-50 text-slate-700 hover:text-[#007AFF] border border-slate-200/80 dark:bg-zinc-800/80 dark:hover:bg-sky-500/20 dark:text-zinc-200 dark:border-white/10',
    active: 'bg-[#007AFF] text-white border border-[#007AFF] ring-2 ring-sky-300/70',
  },
};

/**
 * Unified accessible speaker button backed strictly by ShabdaFun's existing studio voice engine.
 * - Shows a clear loading spinner while audio is fetching
 * - Shows active playback indicator while speaking
 * - Allows instant replay at any time without overlapping audio
 * - Displays a subtle pending state if free quota is temporarily resting
 */
export const AudioSpeakerButton: React.FC<AudioSpeakerButtonProps> = ({
  text,
  language = 'sa',
  kind = 'sanskrit',
  phoneticHint,
  controlId,
  audioItemKey,
  label,
  ariaLabel,
  title,
  size = 'md',
  variant = 'sky',
  stopPropagation = true,
  className = '',
  onBeforePlay,
}) => {
  const autoId = useId();
  const effectiveId = controlId || autoId;
  const cleanText = text.trim();

  const [playback, setPlayback] = useState<SpeechPlaybackState>(() => getSpeechPlaybackState());
  const [isPending, setIsPending] = useState<boolean>(() => isAudioPendingForText(cleanText));

  useEffect(() => {
    setIsPending(isAudioPendingForText(cleanText));
  }, [cleanText]);

  useEffect(() => {
    const unsubState = subscribeSpeechPlaybackState((next) => {
      setPlayback(next);
      if (next.status === 'playing' && next.activeControlId === effectiveId) {
        setIsPending(false);
      }
    });
    const unsubNotice = subscribeStudioVoiceNotice((notice) => {
      if (notice.text && notice.text.trim() === cleanText) {
        setIsPending(true);
      }
    });
    return () => {
      unsubState();
      unsubNotice();
    };
  }, [cleanText, effectiveId]);

  if (!cleanText) return null;

  const isThisControl = playback.activeControlId === effectiveId;
  const isLoading = isThisControl && playback.status === 'loading';
  const isPlaying = isThisControl && playback.status === 'playing';
  const isActive = isLoading || isPlaying;

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (stopPropagation) {
      e.stopPropagation();
    }
    onBeforePlay?.();
    if (language === 'sa') {
      speakSanskrit(cleanText, phoneticHint, kind, effectiveId, audioItemKey);
    } else {
      speakInstruction(cleanText, language, effectiveId, audioItemKey);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (stopPropagation && (e.key === 'Enter' || e.key === ' ')) {
      e.stopPropagation();
    }
  };

  const styleVariant = VARIANT_STYLES[variant];
  const computedAriaLabel =
    ariaLabel ||
    (isLoading
      ? `Loading audio for ${cleanText}`
      : isPlaying
        ? `Playing audio for ${cleanText}, press to replay`
        : `Listen to ${cleanText}`);

  const computedTitle =
    title ||
    (isLoading
      ? 'Loading audio…'
      : isPlaying
        ? 'Playing (tap to replay)'
        : isPending
          ? 'Audio queued — tap to retry'
          : 'Listen / Replay');

  return (
    <button
      type="button"
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      aria-label={computedAriaLabel}
      aria-busy={isLoading}
      aria-pressed={isPlaying}
      title={computedTitle}
      className={`relative inline-flex items-center justify-center font-extrabold transition-all cursor-pointer active:scale-95 shrink-0 select-none ${
        SIZE_STYLES[size]
      } ${!label ? 'px-0' : ''} ${isActive ? styleVariant.active : styleVariant.idle} ${className}`}
    >
      {isLoading ? (
        <Loader2 className={`${ICON_SIZES[size]} animate-spin`} aria-hidden="true" />
      ) : (
        <Volume2
          className={`${ICON_SIZES[size]} ${isPlaying ? 'animate-pulse' : ''}`}
          aria-hidden="true"
        />
      )}
      {label && (
        <span className="whitespace-nowrap">
          {isLoading ? 'Loading…' : isPlaying ? label : label}
        </span>
      )}
      {isPending && !isActive && (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-amber-400 text-amber-950 flex items-center justify-center shadow-xs"
        >
          <Clock3 className="w-2.5 h-2.5" />
        </span>
      )}
    </button>
  );
};
