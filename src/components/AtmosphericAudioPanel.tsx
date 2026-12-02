import React, { useEffect, useRef, useState } from 'react';
import {
  Bird,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  Bell,
  SlidersHorizontal,
  Mic,
  Sparkles,
  X,
} from 'lucide-react';
import {
  getAmbientAudioState,
  setAmbientMuted,
  setAmbientVolume,
  stopAllAmbient,
  subscribeAmbientAudio,
  toggleAmbientTrack,
  type AmbientAudioState,
  type AmbientTrackId,
} from '../utils/ambientAudio';
import {
  getAudioMixState,
  getStudioVoiceStyle,
  playFrogHappyRibbit,
  playPop,
  setSfxMuted,
  setSfxVolume,
  setStudioVoiceStyle,
  setVoiceMuted,
  setVoiceVolume,
  speakSanskrit,
  subscribeAudioMix,
  subscribeStudioVoiceStyle,
  type AudioMixState,
  type StudioVoiceStyle,
} from '../utils/sound';

const AMBIENT_TRACKS: {
  id: AmbientTrackId;
  label: string;
  subtitle: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'birds',
    label: 'Forest Birds',
    subtitle: 'Gentle morning chirps',
    Icon: Bird,
  },
  {
    id: 'pond',
    label: 'Pond Ripples',
    subtitle: 'Calm water & droplets',
    Icon: Waves,
  },
  {
    id: 'breeze',
    label: 'Forest Breeze',
    subtitle: 'Soft rustling leaves',
    Icon: Wind,
  },
  {
    id: 'chimes',
    label: 'Temple Chimes',
    subtitle: 'Serene pentatonic bells',
    Icon: Bell,
  },
];

export const AtmosphericAudioPanel: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [ambient, setAmbient] = useState<AmbientAudioState>(() => getAmbientAudioState());
  const [mix, setMix] = useState<AudioMixState>(() => getAudioMixState());
  const [studioVoice, setStudioVoice] = useState<StudioVoiceStyle>(() => getStudioVoiceStyle());
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsubAmbient = subscribeAmbientAudio(setAmbient);
    const unsubMix = subscribeAudioMix(setMix);
    const unsubVoice = subscribeStudioVoiceStyle(setStudioVoice);
    return () => {
      unsubAmbient();
      unsubMix();
      unsubVoice();
    };
  }, []);

  // Close popover on outside click or Escape key
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const activeAmbientCount = Object.values(ambient.tracks).filter(Boolean).length;
  const isAmbientAudible = activeAmbientCount > 0 && !ambient.muted && ambient.volume > 0;
  const isAllVoiceAndSfxMuted = mix.voiceMuted && mix.sfxMuted;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          playPop();
          setOpen((prev) => !prev);
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Atmospheric Audio and sound controls"
        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
          isAmbientAudible
            ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
        }`}
      >
        {isAllVoiceAndSfxMuted && !isAmbientAudible ? (
          <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <SlidersHorizontal
            className={`w-4 h-4 shrink-0 ${isAmbientAudible ? 'text-emerald-600' : 'text-sky-600'}`}
          />
        )}
        <span className="hidden sm:inline">Audio</span>
        {isAmbientAudible && (
          <span className="text-[11px] font-bold text-emerald-700 tabular-nums">
            ({activeAmbientCount})
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Atmospheric Audio and sound mixer"
          className="absolute right-0 mt-2.5 w-[min(340px,calc(100vw-1.5rem))] bg-white border border-slate-200 rounded-2xl shadow-xl p-4 sm:p-5 z-50 space-y-4"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900">
                Atmospheric Audio
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Independent voice, frog sounds &amp; nature ambience
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close audio panel"
              className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Background Nature Sound Toggles */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Nature Ambience
              </span>
              {activeAmbientCount > 0 && (
                <button
                  type="button"
                  onClick={() => stopAllAmbient()}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Turn all off
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2">
              {AMBIENT_TRACKS.map(({ id, label, subtitle, Icon }) => {
                const enabled = ambient.tracks[id];
                return (
                  <button
                    key={id}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => toggleAmbientTrack(id)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      enabled
                        ? 'bg-emerald-50/90 border-emerald-300 text-emerald-950'
                        : 'bg-slate-50/70 border-slate-200/80 text-slate-700 hover:bg-slate-100/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          enabled
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white border border-slate-200 text-slate-500'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold leading-tight">{label}</div>
                        <div className="text-[11px] text-slate-500 truncate">{subtitle}</div>
                      </div>
                    </div>

                    {/* Clean accessible toggle pill */}
                    <span
                      aria-hidden="true"
                      className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                        enabled ? 'bg-emerald-600 justify-end' : 'bg-slate-300 justify-start'
                      }`}
                    >
                      <span className="w-4 h-4 rounded-full bg-white shadow-sm block" />
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Nature Volume & Mute */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setAmbientMuted(!ambient.muted)}
                aria-label={ambient.muted ? 'Unmute nature sounds' : 'Mute nature sounds'}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                {ambient.muted || ambient.volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-700" />
                )}
              </button>
              <label htmlFor="ambient-vol" className="text-xs font-semibold text-slate-600 w-14 shrink-0">
                Nature
              </label>
              <input
                id="ambient-vol"
                type="range"
                min={0}
                max={100}
                value={ambient.muted ? 0 : Math.round(ambient.volume * 100)}
                onChange={(e) => setAmbientVolume(Number(e.target.value) / 100)}
                className="flex-1 accent-emerald-600 cursor-pointer h-1.5"
              />
              <span className="text-[11px] font-semibold text-slate-500 w-8 text-right tabular-nums">
                {ambient.muted ? 0 : Math.round(ambient.volume * 100)}%
              </span>
            </div>
          </div>

          {/* Separate Studio Voice Narration & Frog Sound Effects Channels */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Voice &amp; Frog SFX
              </span>
              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg gap-0.5">
                {(['Kore', 'Zephyr'] as const).map((voice) => (
                  <button
                    key={voice}
                    type="button"
                    onClick={() => {
                      setStudioVoice(voice);
                      setStudioVoiceStyle(voice);
                      if (!mix.voiceMuted) {
                        speakSanskrit('नमस्ते', 'namastay');
                      }
                    }}
                    className={`px-2 py-0.5 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                      studioVoice === voice
                        ? 'bg-white text-sky-800 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {voice === 'Kore' ? 'Warm' : 'Bright'}
                  </button>
                ))}
              </div>
            </div>

            {/* Studio Voice Narration Channel */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setVoiceMuted(!mix.voiceMuted)}
                aria-label={mix.voiceMuted ? 'Unmute voice narration' : 'Mute voice narration'}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                {mix.voiceMuted || mix.voiceVolume === 0 ? (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                ) : (
                  <Mic className="w-4 h-4 text-sky-700" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!mix.voiceMuted && mix.voiceVolume > 0) {
                    speakSanskrit('नमस्ते', 'namastay');
                  }
                }}
                title="Test voice pronunciation"
                className="text-xs font-semibold text-slate-600 hover:text-sky-700 w-16 text-left shrink-0 cursor-pointer transition-colors"
              >
                Voice
              </button>
              <input
                id="voice-vol"
                aria-label="Voice narration volume"
                type="range"
                min={0}
                max={100}
                value={mix.voiceMuted ? 0 : Math.round(mix.voiceVolume * 100)}
                onChange={(e) => setVoiceVolume(Number(e.target.value) / 100)}
                className="flex-1 accent-sky-600 cursor-pointer h-1.5"
              />
              <span className="text-[11px] font-semibold text-slate-500 w-8 text-right tabular-nums">
                {mix.voiceMuted ? 0 : Math.round(mix.voiceVolume * 100)}%
              </span>
            </div>

            {/* Frog Croak & Game Sound Effects Channel */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSfxMuted(!mix.sfxMuted)}
                aria-label={mix.sfxMuted ? 'Unmute frog sound effects' : 'Mute frog sound effects'}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                {mix.sfxMuted || mix.sfxVolume === 0 ? (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                ) : (
                  <Sparkles className="w-4 h-4 text-amber-600" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!mix.sfxMuted && mix.sfxVolume > 0) {
                    playFrogHappyRibbit();
                  }
                }}
                title="Test frog croak sound"
                className="text-xs font-semibold text-slate-600 hover:text-emerald-700 w-16 text-left shrink-0 cursor-pointer transition-colors"
              >
                Frog SFX
              </button>
              <input
                id="sfx-vol"
                aria-label="Frog and game sound effects volume"
                type="range"
                min={0}
                max={100}
                value={mix.sfxMuted ? 0 : Math.round(mix.sfxVolume * 100)}
                onChange={(e) => setSfxVolume(Number(e.target.value) / 100)}
                className="flex-1 accent-amber-600 cursor-pointer h-1.5"
              />
              <span className="text-[11px] font-semibold text-slate-500 w-8 text-right tabular-nums">
                {mix.sfxMuted ? 0 : Math.round(mix.sfxVolume * 100)}%
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
