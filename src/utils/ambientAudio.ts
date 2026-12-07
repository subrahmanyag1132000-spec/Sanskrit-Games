// Procedural Web Audio API nature ambience engine for ShabdaFun's Atmospheric Audio panel.
// Synthesizes gentle forest birds, pond ripples, soft breeze, and temple wind chimes
// with zero external audio file dependencies and click-free fade transitions.

export type AmbientTrackId = 'birds' | 'pond' | 'breeze' | 'chimes';

export interface AmbientAudioState {
  tracks: Record<AmbientTrackId, boolean>;
  volume: number; // 0..1
  muted: boolean;
}

const LEGACY_STORAGE_KEY = 'shabdafun_ambient_audio_v1';

const DEFAULT_STATE: AmbientAudioState = {
  tracks: {
    birds: false,
    pond: false,
    breeze: false,
    chimes: false,
  },
  volume: 0.55,
  muted: false,
};

function createInitialState(): AmbientAudioState {
  // Remove any legacy learner-side localStorage override so developer-configured global settings govern playback
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Ignore storage limits
    }
  }
  return { ...DEFAULT_STATE, tracks: { ...DEFAULT_STATE.tracks } };
}

interface RunningTrack {
  stop: () => void;
}

let state: AmbientAudioState = createInitialState();
let developerWriteAuthorized = false;
let gestureUnlockRegistered = false;
let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let pinkNoiseBuffer: AudioBuffer | null = null;
let isVoiceDucked = false;
const runningTracks: Partial<Record<AmbientTrackId, RunningTrack>> = {};
const listeners = new Set<(next: AmbientAudioState) => void>();

export function setAmbientDeveloperWriteAuthorized(authorized: boolean): void {
  developerWriteAuthorized = Boolean(authorized);
}

function emit(): void {
  const snapshot: AmbientAudioState = {
    tracks: { ...state.tracks },
    volume: state.volume,
    muted: state.muted,
  };
  listeners.forEach((fn) => fn(snapshot));
}

function ensureAudioContext(): { ctx: AudioContext; master: GainNode } | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtxClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxClass) return null;
    ctx = new AudioCtxClass();
    masterGain = ctx.createGain();
    masterGain.gain.value = state.muted ? 0 : state.volume * 0.45;
    masterGain.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return masterGain ? { ctx, master: masterGain } : null;
}

function getPinkNoiseBuffer(audioCtx: AudioContext): AudioBuffer {
  if (pinkNoiseBuffer && pinkNoiseBuffer.sampleRate === audioCtx.sampleRate) {
    return pinkNoiseBuffer;
  }
  const length = audioCtx.sampleRate * 4;
  const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  // Paul Kellet's refined pink-noise filter
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
    b6 = white * 0.115926;
  }
  pinkNoiseBuffer = buffer;
  return buffer;
}

function startPondTrack(audioCtx: AudioContext, master: GainNode): RunningTrack {
  const trackGain = audioCtx.createGain();
  trackGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
  trackGain.gain.linearRampToValueAtTime(0.65, audioCtx.currentTime + 0.6);
  trackGain.connect(master);

  // Soft lapping pond water bed
  const source = audioCtx.createBufferSource();
  source.buffer = getPinkNoiseBuffer(audioCtx);
  source.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 340;
  filter.Q.value = 0.9;

  // Slow organic wave swell LFO
  const lfo = audioCtx.createOscillator();
  const lfoGain = audioCtx.createGain();
  lfo.type = 'sine';
  lfo.frequency.value = 0.18;
  lfoGain.gain.value = 120;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);

  source.connect(filter);
  filter.connect(trackGain);
  source.start();
  lfo.start();

  // Occasional gentle pond water droplet plops
  let active = true;
  let dropletTimer: number | null = null;

  const scheduleDroplet = () => {
    if (!active) return;
    const delay = 1400 + Math.random() * 2600;
    dropletTimer = window.setTimeout(() => {
      if (!active || audioCtx.state !== 'running') {
        scheduleDroplet();
        return;
      }
      const now = audioCtx.currentTime;
      const dropOsc = audioCtx.createOscillator();
      const dropGain = audioCtx.createGain();
      const baseFreq = 520 + Math.random() * 360;
      dropOsc.type = 'sine';
      dropOsc.frequency.setValueAtTime(baseFreq, now);
      dropOsc.frequency.exponentialRampToValueAtTime(baseFreq * 1.65, now + 0.09);

      dropGain.gain.setValueAtTime(0.0001, now);
      dropGain.gain.linearRampToValueAtTime(0.08, now + 0.015);
      dropGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      dropOsc.connect(dropGain);
      dropGain.connect(trackGain);
      dropOsc.start(now);
      dropOsc.stop(now + 0.16);
      scheduleDroplet();
    }, delay);
  };
  scheduleDroplet();

  return {
    stop: () => {
      active = false;
      if (dropletTimer !== null) window.clearTimeout(dropletTimer);
      const now = audioCtx.currentTime;
      trackGain.gain.cancelScheduledValues(now);
      trackGain.gain.setValueAtTime(trackGain.gain.value, now);
      trackGain.gain.linearRampToValueAtTime(0.0001, now + 0.35);
      window.setTimeout(() => {
        try {
          source.stop();
          lfo.stop();
          trackGain.disconnect();
        } catch {
          // Already stopped
        }
      }, 400);
    },
  };
}

function startBirdsTrack(audioCtx: AudioContext, master: GainNode): RunningTrack {
  const trackGain = audioCtx.createGain();
  trackGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
  trackGain.gain.linearRampToValueAtTime(0.55, audioCtx.currentTime + 0.45);
  trackGain.connect(master);

  const softFilter = audioCtx.createBiquadFilter();
  softFilter.type = 'lowpass';
  softFilter.frequency.value = 3400;
  softFilter.connect(trackGain);

  let active = true;
  let chirpTimer: number | null = null;

  const playBirdPhrase = () => {
    if (!active || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const notesCount = 2 + Math.floor(Math.random() * 2); // 2 or 3 gentle notes
    const startFreq = 1650 + Math.random() * 650;

    for (let i = 0; i < notesCount; i++) {
      const t0 = now + i * (0.11 + Math.random() * 0.05);
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      const f1 = startFreq * (i % 2 === 0 ? 1 : 1.18);
      const f2 = f1 * (0.86 + Math.random() * 0.34);

      osc.frequency.setValueAtTime(f1, t0);
      osc.frequency.exponentialRampToValueAtTime(f2, t0 + 0.09);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);

      osc.connect(g);
      g.connect(softFilter);
      osc.start(t0);
      osc.stop(t0 + 0.13);
    }
  };

  const scheduleNext = (initial = false) => {
    if (!active) return;
    const delay = initial ? 260 : 1900 + Math.random() * 3400;
    chirpTimer = window.setTimeout(() => {
      playBirdPhrase();
      scheduleNext(false);
    }, delay);
  };
  scheduleNext(true);

  return {
    stop: () => {
      active = false;
      if (chirpTimer !== null) window.clearTimeout(chirpTimer);
      const now = audioCtx.currentTime;
      trackGain.gain.cancelScheduledValues(now);
      trackGain.gain.setValueAtTime(trackGain.gain.value, now);
      trackGain.gain.linearRampToValueAtTime(0.0001, now + 0.3);
      window.setTimeout(() => {
        try {
          trackGain.disconnect();
        } catch {
          // Ignore
        }
      }, 340);
    },
  };
}

function startBreezeTrack(audioCtx: AudioContext, master: GainNode): RunningTrack {
  const trackGain = audioCtx.createGain();
  trackGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
  trackGain.gain.linearRampToValueAtTime(0.6, audioCtx.currentTime + 0.7);
  trackGain.connect(master);

  const source = audioCtx.createBufferSource();
  source.buffer = getPinkNoiseBuffer(audioCtx);
  source.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 480;
  filter.Q.value = 0.6;

  // Slow organic forest breeze swell
  const lfo = audioCtx.createOscillator();
  const lfoGain = audioCtx.createGain();
  lfo.type = 'sine';
  lfo.frequency.value = 0.11;
  lfoGain.gain.value = 220;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);

  source.connect(filter);
  filter.connect(trackGain);
  source.start();
  lfo.start();

  return {
    stop: () => {
      const now = audioCtx.currentTime;
      trackGain.gain.cancelScheduledValues(now);
      trackGain.gain.setValueAtTime(trackGain.gain.value, now);
      trackGain.gain.linearRampToValueAtTime(0.0001, now + 0.4);
      window.setTimeout(() => {
        try {
          source.stop();
          lfo.stop();
          trackGain.disconnect();
        } catch {
          // Ignore
        }
      }, 450);
    },
  };
}

function startChimesTrack(audioCtx: AudioContext, master: GainNode): RunningTrack {
  const trackGain = audioCtx.createGain();
  trackGain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
  trackGain.gain.linearRampToValueAtTime(0.45, audioCtx.currentTime + 0.45);
  trackGain.connect(master);

  // Calm pentatonic temple chime pitches (C5, D5, E5, G5, A5)
  const chimeNotes = [523.25, 587.33, 659.25, 783.99, 880.0];
  let active = true;
  let timer: number | null = null;

  const ringChime = () => {
    if (!active || audioCtx.state !== 'running') return;
    const now = audioCtx.currentTime;
    const freq = chimeNotes[Math.floor(Math.random() * chimeNotes.length)];
    const osc = audioCtx.createOscillator();
    const overtone = audioCtx.createOscillator();
    const g = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.value = freq;
    overtone.type = 'sine';
    overtone.frequency.value = freq * 2.01;

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);

    const overGain = audioCtx.createGain();
    overGain.gain.value = 0.25;

    osc.connect(g);
    overtone.connect(overGain);
    overGain.connect(g);
    g.connect(trackGain);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 2.3);
    overtone.stop(now + 2.3);
  };

  const scheduleNext = (initial = false) => {
    if (!active) return;
    const delay = initial ? 350 : 3200 + Math.random() * 4200;
    timer = window.setTimeout(() => {
      ringChime();
      scheduleNext(false);
    }, delay);
  };
  scheduleNext(true);

  return {
    stop: () => {
      active = false;
      if (timer !== null) window.clearTimeout(timer);
      const now = audioCtx.currentTime;
      trackGain.gain.cancelScheduledValues(now);
      trackGain.gain.setValueAtTime(trackGain.gain.value, now);
      trackGain.gain.linearRampToValueAtTime(0.0001, now + 0.35);
      window.setTimeout(() => {
        try {
          trackGain.disconnect();
        } catch {
          // Ignore
        }
      }, 400);
    },
  };
}

function syncEngineWithState(): void {
  const anyEnabled = Object.values(state.tracks).some(Boolean);
  if (!anyEnabled) {
    (Object.keys(runningTracks) as AmbientTrackId[]).forEach((id) => {
      runningTracks[id]?.stop();
      delete runningTracks[id];
    });
    return;
  }

  const audio = ensureAudioContext();
  if (!audio) return;

  const duckFactor = isVoiceDucked ? 0.22 : 1.0;
  const targetGain = state.muted ? 0 : state.volume * 0.45 * duckFactor;
  const now = audio.ctx.currentTime;
  audio.master.gain.cancelScheduledValues(now);
  audio.master.gain.setValueAtTime(audio.master.gain.value, now);
  audio.master.gain.linearRampToValueAtTime(targetGain, now + (isVoiceDucked ? 0.08 : 0.25));

  const starters: Record<AmbientTrackId, (c: AudioContext, m: GainNode) => RunningTrack> = {
    birds: startBirdsTrack,
    pond: startPondTrack,
    breeze: startBreezeTrack,
    chimes: startChimesTrack,
  };

  (Object.keys(state.tracks) as AmbientTrackId[]).forEach((id) => {
    const shouldPlay = state.tracks[id] && !state.muted;
    const isPlaying = Boolean(runningTracks[id]);
    if (shouldPlay && !isPlaying) {
      runningTracks[id] = starters[id](audio.ctx, audio.master);
    } else if (!shouldPlay && isPlaying) {
      runningTracks[id]?.stop();
      delete runningTracks[id];
    }
  });
}

function handleAmbientGestureUnlock(): void {
  const anyEnabled = Object.values(state.tracks).some(Boolean);
  if (!anyEnabled || state.muted || state.volume <= 0) {
    unregisterAmbientGestureUnlock();
    return;
  }
  syncEngineWithState();
  if (ctx && ctx.state === 'running') {
    unregisterAmbientGestureUnlock();
  }
}

function registerAmbientGestureUnlock(): void {
  if (typeof window === 'undefined' || gestureUnlockRegistered) return;
  gestureUnlockRegistered = true;
  window.addEventListener('pointerdown', handleAmbientGestureUnlock, { passive: true });
  window.addEventListener('touchstart', handleAmbientGestureUnlock, { passive: true });
  window.addEventListener('keydown', handleAmbientGestureUnlock, { passive: true });
}

function unregisterAmbientGestureUnlock(): void {
  if (typeof window === 'undefined' || !gestureUnlockRegistered) return;
  gestureUnlockRegistered = false;
  window.removeEventListener('pointerdown', handleAmbientGestureUnlock);
  window.removeEventListener('touchstart', handleAmbientGestureUnlock);
  window.removeEventListener('keydown', handleAmbientGestureUnlock);
}

/**
 * Applies the backend-persisted developer global ambient settings automatically for all learners.
 * Does NOT require developer write authorization because this is the canonical server-saved config.
 */
export function applySavedGlobalAmbientSettings(next: AmbientAudioState): void {
  const volume =
    typeof next.volume === 'number' && Number.isFinite(next.volume)
      ? Math.max(0, Math.min(1, next.volume))
      : DEFAULT_STATE.volume;
  state = {
    tracks: {
      birds: Boolean(next.tracks?.birds),
      pond: Boolean(next.tracks?.pond),
      breeze: Boolean(next.tracks?.breeze),
      chimes: Boolean(next.tracks?.chimes),
    },
    volume,
    muted: Boolean(next.muted),
  };

  const shouldPlayAny = Object.values(state.tracks).some(Boolean) && !state.muted && state.volume > 0;
  if (!shouldPlayAny) {
    unregisterAmbientGestureUnlock();
    syncEngineWithState();
  } else {
    syncEngineWithState();
    if (!ctx || ctx.state !== 'running') {
      registerAmbientGestureUnlock();
    }
  }
  emit();
}

export function getAmbientAudioState(): AmbientAudioState {
  return {
    tracks: { ...state.tracks },
    volume: state.volume,
    muted: state.muted,
  };
}

export function subscribeAmbientAudio(listener: (next: AmbientAudioState) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function toggleAmbientTrack(id: AmbientTrackId): void {
  if (!developerWriteAuthorized) return;
  const nextVal = !state.tracks[id];
  state = {
    ...state,
    muted: nextVal ? false : state.muted,
    tracks: {
      ...state.tracks,
      [id]: nextVal,
    },
  };
  syncEngineWithState();
  emit();
}

export function setAmbientVolume(volume: number): void {
  if (!developerWriteAuthorized) return;
  const clamped = Math.max(0, Math.min(1, volume));
  state = {
    ...state,
    volume: clamped,
    muted: clamped === 0 ? true : false,
  };
  syncEngineWithState();
  emit();
}

export function setAmbientMuted(muted: boolean): void {
  if (!developerWriteAuthorized) return;
  state = {
    ...state,
    muted,
  };
  syncEngineWithState();
  emit();
}

export function stopAllAmbient(): void {
  if (!developerWriteAuthorized) return;
  state = {
    ...state,
    tracks: {
      birds: false,
      pond: false,
      breeze: false,
      chimes: false,
    },
  };
  unregisterAmbientGestureUnlock();
  syncEngineWithState();
  emit();
}

/**
 * Gently ducks background nature tracks while Sanskrit voice narration is active
 * so background audio never overpowers spoken pronunciation.
 */
export function setAmbientDucking(ducked: boolean): void {
  if (isVoiceDucked === ducked) return;
  isVoiceDucked = ducked;
  if (!ctx || !masterGain) return;
  const duckFactor = isVoiceDucked ? 0.22 : 1.0;
  const targetGain = state.muted ? 0 : state.volume * 0.45 * duckFactor;
  const now = ctx.currentTime;
  masterGain.gain.cancelScheduledValues(now);
  masterGain.gain.setValueAtTime(masterGain.gain.value, now);
  masterGain.gain.linearRampToValueAtTime(targetGain, now + (ducked ? 0.08 : 0.26));
}
