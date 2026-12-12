import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
  Sun,
  Moon,
  Monitor,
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
  playFrogHappyRibbit,
  playPop,
  setSfxMuted,
  setSfxVolume,
  setVoiceMuted,
  setVoiceVolume,
  speakSanskrit,
  subscribeAudioMix,
  type AudioMixState,
} from '../utils/sound';
import {
  getThemeState,
  setThemePreference,
  subscribeTheme,
  type ThemePreference,
} from '../utils/theme';
import { useDeveloperMode } from '../contexts/DeveloperModeContext';
import { MODAL_OVERLAY_VARIANTS, MODAL_PANEL_VARIANTS } from '../utils/motionTokens';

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

const THEME_OPTIONS: {
  id: ThemePreference;
  label: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'light', label: 'Light', Icon: Sun },
  { id: 'dark', label: 'Dark', Icon: Moon },
  { id: 'system', label: 'System', Icon: Monitor },
];

export const AtmosphericAudioPanel: React.FC = () => {
  const { isDeveloperAuthenticated, saveGlobalAudioSettings } = useDeveloperMode();
  const [open, setOpen] = useState(false);
  const [ambient, setAmbient] = useState<AmbientAudioState>(() => getAmbientAudioState());
  const [mix, setMix] = useState<AudioMixState>(() => getAudioMixState());
  const [themePref, setThemePref] = useState<ThemePreference>(() => getThemeState().preference);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsubAmbient = subscribeAmbientAudio(setAmbient);
    const unsubMix = subscribeAudioMix(setMix);
    const unsubTheme = subscribeTheme((state) => setThemePref(state.preference));
    return () => {
      unsubAmbient();
      unsubMix();
      unsubTheme();
    };
  }, []);

  // Immediately close panel and cancel any pending save whenever developer authorization is absent or revoked
  useEffect(() => {
    if (!isDeveloperAuthenticated) {
      setOpen(false);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    }
  }, [isDeveloperAuthenticated]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, []);

  // Close popover / sheet on outside click or Escape key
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

  // Defense-in-depth: never render the settings button or panel for learners or unauthenticated users
  if (!isDeveloperAuthenticated) {
    return null;
  }

  const persistCurrentAudioSettings = (debounced = false) => {
    const runSave = () => {
      const latestAmbient = getAmbientAudioState();
      const latestMix = getAudioMixState();
      void saveGlobalAudioSettings({
        ambient: {
          tracks: { ...latestAmbient.tracks },
          volume: latestAmbient.volume,
          muted: latestAmbient.muted,
        },
        voiceVolume: latestMix.voiceVolume,
        voiceMuted: latestMix.voiceMuted,
        sfxVolume: latestMix.sfxVolume,
        sfxMuted: latestMix.sfxMuted,
      });
    };

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    if (debounced) {
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        runSave();
      }, 180);
    } else {
      runSave();
    }
  };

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
        aria-label="Sound and appearance controls"
        title="Sound and appearance controls"
        className={`arcade-press inline-flex items-center justify-center gap-1.5 min-w-[38px] min-h-[38px] lg:min-w-0 px-2 lg:px-2.5 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
          isAmbientAudible
            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-950/70'
            : 'bg-[#F2EDE2]/90 dark:bg-[#212A3E] border-slate-200/90 dark:border-white/12 text-slate-700 dark:text-slate-200 hover:bg-[#EAE3D5] dark:hover:bg-[#29344D]'
        }`}
      >
        {isAllVoiceAndSfxMuted && !isAmbientAudible ? (
          <VolumeX className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
        ) : (
          <SlidersHorizontal
            className={`w-4 h-4 shrink-0 ${
              isAmbientAudible
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-[#1D4ED8] dark:text-[#60A5FA]'
            }`}
          />
        )}
        <span className="hidden lg:inline">Controls</span>
        {isAmbientAudible && (
          <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
            {activeAmbientCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <>
            {/* Mobile backdrop overlay */}
            <motion.div
              key="audio-panel-backdrop"
              aria-hidden="true"
              variants={MODAL_OVERLAY_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              onClick={() => setOpen(false)}
              className="md:hidden fixed inset-0 bg-slate-950/45 backdrop-blur-[4px] z-50"
            />

            <motion.div
              key="audio-panel-sheet"
              role="dialog"
              aria-label="Appearance and atmospheric audio mixer"
              variants={MODAL_PANEL_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              className="glass-modal fixed inset-x-0 bottom-0 md:inset-auto md:absolute md:right-0 md:mt-2.5 w-full md:w-[350px] max-h-[85vh] overflow-y-auto rounded-t-[28px] md:rounded-2xl p-5 pb-safe md:pb-5 z-50 space-y-4"
            >
              {/* Mobile grab handle */}
              <div className="md:hidden flex justify-center -mt-1.5 pb-1">
                <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
              </div>

            {/* Header */}
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-white/10">
              <div>
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Appearance &amp; Audio
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Theme mode, Sanskrit voice, frog SFX &amp; ambience
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close controls panel"
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Light / Dark / System 3-Way Segmented Control */}
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Appearance
              </span>
              <div
                role="radiogroup"
                aria-label="Color theme preference"
                className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#212A3E]"
              >
                {THEME_OPTIONS.map(({ id, label, Icon }) => {
                  const active = themePref === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        playPop();
                        setThemePreference(id);
                      }}
                      className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-[#182030] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Background Nature Sound Toggles */}
            <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Nature Ambience
                </span>
                {activeAmbientCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      stopAllAmbient();
                      persistCurrentAudioSettings(false);
                    }}
                    className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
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
                      onClick={() => {
                        toggleAmbientTrack(id);
                        persistCurrentAudioSettings(false);
                      }}
                      className={`w-full min-h-[52px] flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        enabled
                          ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-950 dark:text-emerald-100'
                          : 'bg-slate-50/70 dark:bg-[#212A3E]/85 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-[#29344D]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            enabled
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white dark:bg-[#182030] border border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-bold leading-tight">{label}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {subtitle}
                          </div>
                        </div>
                      </div>

                      <span
                        aria-hidden="true"
                        className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                          enabled
                            ? 'bg-emerald-500 justify-end'
                            : 'bg-slate-300 dark:bg-slate-600 justify-start'
                        }`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Nature Volume & Mute */}
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAmbientMuted(!ambient.muted);
                    persistCurrentAudioSettings(false);
                  }}
                  aria-label={ambient.muted ? 'Unmute nature sounds' : 'Mute nature sounds'}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
                >
                  {ambient.muted || ambient.volume === 0 ? (
                    <VolumeX className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  )}
                </button>
                <label
                  htmlFor="ambient-vol"
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 w-14 shrink-0"
                >
                  Nature
                </label>
                <input
                  id="ambient-vol"
                  type="range"
                  min={0}
                  max={100}
                  value={ambient.muted ? 0 : Math.round(ambient.volume * 100)}
                  onChange={(e) => {
                    setAmbientVolume(Number(e.target.value) / 100);
                    persistCurrentAudioSettings(true);
                  }}
                  className="flex-1 accent-emerald-600 cursor-pointer h-1.5"
                />
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 w-8 text-right tabular-nums">
                  {ambient.muted ? 0 : Math.round(ambient.volume * 100)}%
                </span>
              </div>
            </div>

            {/* Separate Studio Voice Narration & Frog Sound Effects Channels */}
            <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Voice &amp; Frog SFX
                </span>
              </div>

              {/* Studio Voice Narration Channel */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setVoiceMuted(!mix.voiceMuted);
                    persistCurrentAudioSettings(false);
                  }}
                  aria-label={mix.voiceMuted ? 'Unmute voice narration' : 'Mute voice narration'}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
                >
                  {mix.voiceMuted || mix.voiceVolume === 0 ? (
                    <VolumeX className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                  ) : (
                    <Mic className="w-4 h-4 text-[#1D4ED8] dark:text-[#60A5FA]" />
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
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] w-16 text-left shrink-0 cursor-pointer transition-colors"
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
                  onChange={(e) => {
                    setVoiceVolume(Number(e.target.value) / 100);
                    persistCurrentAudioSettings(true);
                  }}
                  className="flex-1 accent-[#1D4ED8] cursor-pointer h-1.5"
                />
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 w-8 text-right tabular-nums">
                  {mix.voiceMuted ? 0 : Math.round(mix.voiceVolume * 100)}%
                </span>
              </div>

              {/* Frog Croak & Game Sound Effects Channel */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSfxMuted(!mix.sfxMuted);
                    persistCurrentAudioSettings(false);
                  }}
                  aria-label={mix.sfxMuted ? 'Unmute frog sound effects' : 'Mute frog sound effects'}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
                >
                  {mix.sfxMuted || mix.sfxVolume === 0 ? (
                    <VolumeX className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-amber-500" />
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
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-600 dark:hover:text-emerald-400 w-16 text-left shrink-0 cursor-pointer transition-colors"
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
                  onChange={(e) => {
                    setSfxVolume(Number(e.target.value) / 100);
                    persistCurrentAudioSettings(true);
                  }}
                  className="flex-1 accent-amber-500 cursor-pointer h-1.5"
                />
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 w-8 text-right tabular-nums">
                  {mix.sfxMuted ? 0 : Math.round(mix.sfxVolume * 100)}%
                </span>
              </div>
            </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
