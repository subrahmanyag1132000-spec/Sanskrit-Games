import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX, CheckCircle2 } from 'lucide-react';
import type { AbhyasaMediaRef } from '../../../shared/abhyasaTypes';
import { AbhyasaVisualScene } from './AbhyasaVisualScene';
import {
  notifyExternalMediaAudioStarted,
  registerMediaVideoController,
} from '../../utils/sound';

interface AbhyasaMediaPlayerProps {
  media: AbhyasaMediaRef;
  compact?: boolean;
  /** Optional callback fired when a video clip finishes playing (supports post-video question reveal) */
  onVideoEnded?: () => void;
  className?: string;
}

/**
 * Unified responsive media renderer for Abhyāsa questions and answer cards.
 * Supports:
 * - Uploaded MP4 / verified HTTPS video with Play/Pause, Replay, mute toggle, poster thumbnail,
 *   zero unexpected sound autoplay, non-overlapping audio coordination, and completion tracking
 * - Uploaded / static images with lazy-loading and graceful fallback
 * - Layered 3D-styled AbhyasaVisualScene illustrations
 */
export const AbhyasaMediaPlayer: React.FC<AbhyasaMediaPlayerProps> = ({
  media,
  compact = false,
  onVideoEnded,
  className = '',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true); // Never autoplay sound unexpectedly
  const [hasEnded, setHasEnded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setIsPlaying(false);
    setHasEnded(false);
    setImgFailed(false);
  }, [media.url, media.type, media.subjectId]);

  // Coordinate video audio with ShabdaFun voice narration so they never overlap
  useEffect(() => {
    if (media.type !== 'video') return;
    return registerMediaVideoController(() => {
      const el = videoRef.current;
      if (!el) return;
      if (!el.muted) {
        el.muted = true;
        setIsMuted(true);
      }
      if (!el.paused) {
        el.pause();
        setIsPlaying(false);
      }
    });
  }, [media.type]);

  if (media.type === 'video' && media.url) {
    const togglePlay = (e: React.MouseEvent) => {
      e.stopPropagation();
      const el = videoRef.current;
      if (!el) return;
      if (el.paused || el.ended) {
        if (!el.muted) {
          notifyExternalMediaAudioStarted();
        }
        if (el.ended) el.currentTime = 0;
        setHasEnded(false);
        el.play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      } else {
        el.pause();
        setIsPlaying(false);
      }
    };

    const handleReplay = (e: React.MouseEvent) => {
      e.stopPropagation();
      const el = videoRef.current;
      if (!el) return;
      if (!el.muted) {
        notifyExternalMediaAudioStarted();
      }
      el.currentTime = 0;
      setHasEnded(false);
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    };

    const toggleMute = (e: React.MouseEvent) => {
      e.stopPropagation();
      const el = videoRef.current;
      if (!el) return;
      const next = !isMuted;
      if (!next) {
        notifyExternalMediaAudioStarted();
      }
      el.muted = next;
      setIsMuted(next);
    };

    return (
      <div
        className={`relative w-full h-full bg-slate-900 overflow-hidden select-none group ${className}`}
      >
        <video
          ref={videoRef}
          src={media.url}
          poster={media.posterUrl}
          playsInline
          preload="metadata"
          muted={isMuted}
          onPlay={() => {
            setIsPlaying(true);
            if (videoRef.current && !videoRef.current.muted) {
              notifyExternalMediaAudioStarted();
            }
          }}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            setHasEnded(true);
            onVideoEnded?.();
          }}
          className="w-full h-full object-cover"
          aria-label={media.alt}
        />

        {/* Subtle bottom media controls — accessible >= 44px touch targets */}
        <div className="absolute inset-x-0 bottom-0 p-2 sm:p-3 bg-gradient-to-t from-slate-950/75 via-slate-950/30 to-transparent flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause video' : 'Play video'}
              className="w-10 h-10 rounded-xl bg-white/90 hover:bg-white text-slate-900 flex items-center justify-center shadow-sm cursor-pointer active:scale-95 transition-transform"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
            </button>

            <button
              type="button"
              onClick={handleReplay}
              aria-label="Replay video"
              className="w-10 h-10 rounded-xl bg-slate-900/75 hover:bg-slate-900 text-white border border-white/20 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {hasEnded && !compact && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/90 text-white text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Watched
              </span>
            )}
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute video sound' : 'Mute video sound'}
              className="w-10 h-10 rounded-xl bg-slate-900/75 hover:bg-slate-900 text-white border border-white/20 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (media.type === 'image' && media.url && !imgFailed) {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-amber-50/40 dark:bg-zinc-900 ${className}`}>
        <img
          src={media.url}
          alt={media.alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return <AbhyasaVisualScene media={media} compact={compact} className={className} />;
};
