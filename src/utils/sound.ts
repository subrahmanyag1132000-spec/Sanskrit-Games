import { setAmbientDucking } from './ambientAudio';
import {
  APPROVED_CLIENT_VOICE_CONFIG,
  clearManagedAudioCaches,
  ensureAudioManifestLoaded,
  fetchPermanentStaticAudio,
  resolveStudioAudioBytes,
} from './audioAssetManager';

// Studio Web Audio Engine:
// 1. Mastered Studio AI Voice Bus (locked to approved `Kore` / `gemini-3.8-flash-tts`) with authentic
//    Sanskrit pronunciation, separate language-aware routing (sa / en / kn / hi), EQ, compression & lip-sync
// 2. Realistic Bio-Acoustic Frog Sound Effect WAV Assets (/audio/sound-effects/frog-*.wav) on an isolated SFX Bus
// 3. Zero-overlap sequencing & automatic ambient nature ducking during narration:
//    - Correct answer: speaks "उत्तमम्!" in authentic Sanskrit FIRST, then plays happy frog croak right AFTER
//    - Incorrect answer: speaks "Uh-un! Na-na-na-na!" playfully FIRST, then plays gentle frog croak right AFTER
//    - Moving to next word/question: plays realistic double "Croak! Croak!" cleanly before any new word speech

export type SpeechLanguageMode = 'auto' | 'sanskrit' | 'kannada';
export type StudioVoiceStyle = 'Kore';
export type SpeechLanguage = 'sa' | 'en' | 'kn' | 'hi';
export type SanskritSpeechKind = 'sanskrit' | 'sutra' | 'shloka' | 'subhashita' | 'sentence';

export interface StudioVoiceNotice {
  code: 'AUDIO_PENDING' | 'QUOTA_EXHAUSTED' | 'MISSING_API_KEY' | 'TTS_UNAVAILABLE';
  message: string;
  retryAfterSec?: number;
  text?: string;
}

export interface AudioMixState {
  sfxMuted: boolean;
  sfxVolume: number; // 0..1 (Frog & Game Sound Effects)
  voiceMuted: boolean;
  voiceVolume: number; // 0..1 (Studio Voice Narration)
}

export interface CompanionSpeechState {
  speaking: boolean;
  mouthOpen: number; // 0..1 synchronized with real audio waveform amplitude
}

type FrogAssetId = 'happy' | 'gentle' | 'next-double';
type StaticVoiceAssetId = 'companion-correct-kore' | 'companion-wrong-kore';

const FROG_AUDIO_URLS: Record<FrogAssetId, { primary: string; fallback: string }> = {
  happy: {
    primary: '/audio/sound-effects/frog-happy-croak.wav',
    fallback: '/audio/frog-happy-croak.wav',
  },
  gentle: {
    primary: '/audio/sound-effects/frog-gentle-croak.wav',
    fallback: '/audio/frog-gentle-croak.wav',
  },
  'next-double': {
    primary: '/audio/sound-effects/frog-next-double-croak.wav',
    fallback: '/audio/frog-next-double-croak.wav',
  },
};

const STATIC_VOICE_URLS: Record<StaticVoiceAssetId, { primary: string; fallback: string }> = {
  'companion-correct-kore': {
    primary: '/audio/frog-feedback/companion-correct-kore.wav',
    fallback: '/audio/companion-correct-kore.wav',
  },
  'companion-wrong-kore': {
    primary: '/audio/frog-feedback/companion-wrong-kore.wav',
    fallback: '/audio/companion-wrong-kore.wav',
  },
};

const VOICE_MODE_STORAGE_KEY = 'shabdafun_voice_mode_v1';
const STUDIO_VOICE_STORAGE_KEY = 'shabdafun_studio_voice_v1';
const AUDIO_MIX_STORAGE_KEY = 'shabdafun_audio_mix_v1';

const DEFAULT_AUDIO_MIX: AudioMixState = {
  sfxMuted: false,
  sfxVolume: 0.82,
  voiceMuted: false,
  voiceVolume: 0.96,
};

let audioCtx: AudioContext | null = null;
let sfxBusGain: GainNode | null = null;
let voiceBusGain: GainNode | null = null;
let voiceAnalyser: AnalyserNode | null = null;

let speechLanguageMode: SpeechLanguageMode = loadSavedVoiceMode();
let studioVoiceStyle: StudioVoiceStyle = loadSavedStudioVoice();
let audioMix: AudioMixState = createInitialAudioMix();
let developerWriteAuthorized = false;
const mixListeners = new Set<(state: AudioMixState) => void>();
const voiceStyleListeners = new Set<(voice: StudioVoiceStyle) => void>();
const voiceNoticeListeners = new Set<(notice: StudioVoiceNotice) => void>();
let lastNoticeEmittedAt = 0;

// Tracks Sanskrit texts currently queued/pending audio so speaker buttons can show subtle state
const pendingAudioTexts = new Set<string>();
const pendingAudioListeners = new Set<(pendingTexts: ReadonlySet<string>) => void>();

// Preloaded static Priority 1 companion voice buffers (zero API calls)
const staticVoiceCache = new Map<StaticVoiceAssetId, ArrayBuffer>();
const staticVoiceInFlight = new Map<StaticVoiceAssetId, Promise<ArrayBuffer | null>>();

// Realistic frog WAV asset caches (raw bytes + decoded AudioBuffers for instant mobile/desktop playback)
const frogRawCache = new Map<FrogAssetId, ArrayBuffer>();
const frogRawInFlight = new Map<FrogAssetId, Promise<ArrayBuffer>>();
const frogDecodedCache = new Map<FrogAssetId, AudioBuffer>();

// Voice vs. Frog SFX separation state (guarantees zero overlap)
let isVoiceActive = false;
let sfxBusyUntilMs = 0;
let frogCroakBusyUntilMs = 0;
let speechRequestId = 0;
let pendingVoiceTimer: number | null = null;
let pendingPostVoiceFrogTimer: number | null = null;
let activeSpeechSafetyTimer: number | null = null;
let activeMouthTimer: number | null = null;
let activeMouthRaf: number | null = null;
let activeVoiceSource: AudioBufferSourceNode | null = null;
let activeFrogSource: AudioBufferSourceNode | null = null;
let activeSpeechCleanup: (() => void) | null = null;

function loadSavedVoiceMode(): SpeechLanguageMode {
  if (typeof window === 'undefined') return 'auto';
  try {
    const saved = window.localStorage.getItem(VOICE_MODE_STORAGE_KEY);
    if (saved === 'sanskrit' || saved === 'kannada' || saved === 'auto') {
      return saved;
    }
  } catch {
    // Ignore storage issues
  }
  return 'auto';
}

function loadSavedStudioVoice(): StudioVoiceStyle {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STUDIO_VOICE_STORAGE_KEY);
    } catch {
      // Ignore storage issues
    }
  }
  return APPROVED_CLIENT_VOICE_CONFIG.voiceId;
}

function createInitialAudioMix(): AudioMixState {
  // Remove any legacy learner-side localStorage audio mix override so developer settings apply uniformly
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(AUDIO_MIX_STORAGE_KEY);
    } catch {
      // Ignore storage issues
    }
  }
  return { ...DEFAULT_AUDIO_MIX };
}

export function setSoundDeveloperWriteAuthorized(authorized: boolean): void {
  developerWriteAuthorized = Boolean(authorized);
}

export function applySavedGlobalAudioMix(next: AudioMixState): void {
  const sfxVolume =
    typeof next.sfxVolume === 'number' && Number.isFinite(next.sfxVolume)
      ? Math.max(0, Math.min(1, next.sfxVolume))
      : DEFAULT_AUDIO_MIX.sfxVolume;
  const voiceVolume =
    typeof next.voiceVolume === 'number' && Number.isFinite(next.voiceVolume)
      ? Math.max(0, Math.min(1, next.voiceVolume))
      : DEFAULT_AUDIO_MIX.voiceVolume;
  audioMix = {
    sfxMuted: Boolean(next.sfxMuted),
    sfxVolume,
    voiceMuted: Boolean(next.voiceMuted),
    voiceVolume,
  };
  if (audioMix.sfxMuted || audioMix.sfxVolume === 0) {
    stopActiveFrogCroak();
  }
  if (audioMix.voiceMuted || audioMix.voiceVolume === 0) {
    cancelActiveSpeech();
  }
  updateSfxBusGain();
  updateVoiceBusGain();
  emitAudioMix();
}

function emitAudioMix(): void {
  const snapshot = { ...audioMix };
  mixListeners.forEach((fn) => fn(snapshot));
}

export function getAudioMixState(): AudioMixState {
  return { ...audioMix };
}

export function subscribeAudioMix(listener: (next: AudioMixState) => void): () => void {
  mixListeners.add(listener);
  return () => mixListeners.delete(listener);
}

export function getStudioVoiceStyle(): StudioVoiceStyle {
  return studioVoiceStyle;
}

export function subscribeStudioVoiceStyle(
  listener: (voice: StudioVoiceStyle) => void,
): () => void {
  voiceStyleListeners.add(listener);
  return () => voiceStyleListeners.delete(listener);
}

export function subscribeStudioVoiceNotice(
  listener: (notice: StudioVoiceNotice) => void,
): () => void {
  voiceNoticeListeners.add(listener);
  return () => voiceNoticeListeners.delete(listener);
}

export function subscribePendingAudioTexts(
  listener: (pendingTexts: ReadonlySet<string>) => void,
): () => void {
  pendingAudioListeners.add(listener);
  listener(pendingAudioTexts);
  return () => pendingAudioListeners.delete(listener);
}

export function isAudioPendingForText(text: string): boolean {
  return pendingAudioTexts.has(text.normalize('NFC').replace(/\s+/g, ' ').trim());
}

export function clearClientTtsCache(): void {
  staticVoiceCache.clear();
  clearManagedAudioCaches();
  pendingAudioTexts.clear();
  const empty = new Set<string>();
  pendingAudioListeners.forEach((fn) => fn(empty));
}

function markTextPendingAudio(text: string, pending: boolean): void {
  const norm = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!norm) return;
  const changed = pending ? !pendingAudioTexts.has(norm) : pendingAudioTexts.has(norm);
  if (!changed) return;
  if (pending) {
    pendingAudioTexts.add(norm);
  } else {
    pendingAudioTexts.delete(norm);
  }
  const snapshot = new Set(pendingAudioTexts);
  pendingAudioListeners.forEach((fn) => fn(snapshot));
}

function emitStudioVoiceNotice(notice: StudioVoiceNotice): void {
  const now = Date.now();
  // Throttle repeated gentle notices so rapid clicks don't spam the UI
  if (now - lastNoticeEmittedAt < 4500) return;
  lastNoticeEmittedAt = now;
  voiceNoticeListeners.forEach((fn) => fn(notice));
}

export function setStudioVoiceStyle(_voice: StudioVoiceStyle): void {
  // Voice is strictly locked to ShabdaFun's originally approved voice (`Kore`).
  studioVoiceStyle = APPROVED_CLIENT_VOICE_CONFIG.voiceId;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STUDIO_VOICE_STORAGE_KEY);
    } catch {
      // Ignore storage issues
    }
  }
  voiceStyleListeners.forEach((fn) => fn(studioVoiceStyle));
}

export function setSfxMuted(muted: boolean): void {
  if (!developerWriteAuthorized) return;
  audioMix = { ...audioMix, sfxMuted: muted };
  if (muted) {
    stopActiveFrogCroak();
  }
  updateSfxBusGain();
  emitAudioMix();
}

export function setSfxVolume(volume: number): void {
  if (!developerWriteAuthorized) return;
  const clamped = Math.max(0, Math.min(1, volume));
  audioMix = { ...audioMix, sfxVolume: clamped, sfxMuted: clamped === 0 };
  if (clamped === 0) {
    stopActiveFrogCroak();
  }
  updateSfxBusGain();
  emitAudioMix();
}

export function setVoiceMuted(muted: boolean): void {
  if (!developerWriteAuthorized) return;
  audioMix = { ...audioMix, voiceMuted: muted };
  updateVoiceBusGain();
  if (muted) {
    cancelActiveSpeech();
  }
  emitAudioMix();
}

export function setVoiceVolume(volume: number): void {
  if (!developerWriteAuthorized) return;
  const clamped = Math.max(0, Math.min(1, volume));
  audioMix = { ...audioMix, voiceVolume: clamped, voiceMuted: clamped === 0 };
  updateVoiceBusGain();
  if (clamped === 0) {
    cancelActiveSpeech();
  }
  emitAudioMix();
}

export function getSpeechLanguageMode(): SpeechLanguageMode {
  return speechLanguageMode;
}

export function setSpeechLanguageMode(mode: SpeechLanguageMode): void {
  speechLanguageMode = mode;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(VOICE_MODE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage issues
    }
  }
}

// Clear any legacy cooldown key from earlier sessions so Studio AI TTS is never bypassed
if (typeof window !== 'undefined') {
  try {
    window.sessionStorage.removeItem('shabdafun_studio_tts_cooldown_until');
  } catch {
    // Ignore storage issues
  }
}

// Unlock Web Audio cleanly on mobile touch / desktop click (re-tries if iOS Safari stays suspended)
if (typeof window !== 'undefined') {
  const unlockAudioOnGesture = () => {
    const ctx = ensureAudioGraph();
    if (!ctx) return;
    const warmDecodeFrogs = () => {
      (['happy', 'gentle', 'next-double'] as const).forEach((id) => {
        void getDecodedFrogBuffer(id, ctx).catch(() => {});
      });
    };
    if (ctx.state === 'running') {
      warmDecodeFrogs();
      window.removeEventListener('pointerdown', unlockAudioOnGesture);
      window.removeEventListener('touchstart', unlockAudioOnGesture);
      window.removeEventListener('keydown', unlockAudioOnGesture);
    } else {
      ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') {
            warmDecodeFrogs();
            window.removeEventListener('pointerdown', unlockAudioOnGesture);
            window.removeEventListener('touchstart', unlockAudioOnGesture);
            window.removeEventListener('keydown', unlockAudioOnGesture);
          }
        })
        .catch(() => {});
    }
  };
  window.addEventListener('pointerdown', unlockAudioOnGesture, { passive: true });
  window.addEventListener('touchstart', unlockAudioOnGesture, { passive: true });
  window.addEventListener('keydown', unlockAudioOnGesture, { passive: true });
}

function ensureAudioGraph(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtxClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxClass) return null;

    audioCtx = new AudioCtxClass();

    // Dedicated Frog & Game Sound Effects Bus (isolated from Studio Voice Bus)
    sfxBusGain = audioCtx.createGain();
    sfxBusGain.gain.value = audioMix.sfxMuted || audioMix.sfxVolume <= 0 ? 0.0001 : 1.0;
    sfxBusGain.connect(audioCtx.destination);

    // Mastered Studio Voice Bus: high-pass clarity filter -> vocal presence EQ -> smooth compressor -> lip-sync analyser
    voiceBusGain = audioCtx.createGain();
    voiceBusGain.gain.value = audioMix.voiceMuted ? 0.0001 : Math.max(0.0001, audioMix.voiceVolume);

    const highPass = audioCtx.createBiquadFilter();
    highPass.type = 'highpass';
    highPass.frequency.value = 85;
    highPass.Q.value = 0.7;

    const presenceEq = audioCtx.createBiquadFilter();
    presenceEq.type = 'peaking';
    presenceEq.frequency.value = 3100;
    presenceEq.gain.value = 2.4;
    presenceEq.Q.value = 1.1;

    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 12;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.14;

    voiceAnalyser = audioCtx.createAnalyser();
    voiceAnalyser.fftSize = 256;
    voiceAnalyser.smoothingTimeConstant = 0.45;

    voiceBusGain.connect(highPass);
    highPass.connect(presenceEq);
    presenceEq.connect(compressor);
    compressor.connect(voiceAnalyser);
    voiceAnalyser.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function updateSfxBusGain(rampSeconds = 0.04): void {
  if (!audioCtx || !sfxBusGain) return;
  const now = audioCtx.currentTime;
  const target = isVoiceActive || audioMix.sfxMuted || audioMix.sfxVolume <= 0 ? 0.0001 : 1.0;
  sfxBusGain.gain.cancelScheduledValues(now);
  sfxBusGain.gain.setValueAtTime(Math.max(0.0001, sfxBusGain.gain.value), now);
  sfxBusGain.gain.linearRampToValueAtTime(target, now + rampSeconds);
}

function updateVoiceBusGain(rampSeconds = 0.03): void {
  if (!audioCtx || !voiceBusGain) return;
  const now = audioCtx.currentTime;
  const target = audioMix.voiceMuted || audioMix.voiceVolume <= 0 ? 0.0001 : audioMix.voiceVolume;
  voiceBusGain.gain.cancelScheduledValues(now);
  voiceBusGain.gain.setValueAtTime(Math.max(0.0001, voiceBusGain.gain.value), now);
  voiceBusGain.gain.linearRampToValueAtTime(target, now + rampSeconds);
}

function getSfxChannel(): { ctx: AudioContext; bus: GainNode } | null {
  // Strictly block new sound effects while voice audio is speaking so audio never overlaps
  if (isVoiceActive || audioMix.sfxMuted || audioMix.sfxVolume <= 0 || typeof window === 'undefined') {
    return null;
  }
  const ctx = ensureAudioGraph();
  return ctx && sfxBusGain ? { ctx, bus: sfxBusGain } : null;
}

function markSfxBusy(durationMs: number): void {
  const finishAt = Date.now() + durationMs;
  if (finishAt > sfxBusyUntilMs) {
    sfxBusyUntilMs = finishAt;
  }
}

function enterVoiceAudioSlot(): void {
  isVoiceActive = true;
  // Smoothly silence SFX bus and gently duck background ambient nature sounds so Sanskrit narration is crystal clear
  updateSfxBusGain(0.035);
  setAmbientDucking(true);
}

function releaseVoiceAudioSlot(): void {
  isVoiceActive = false;
  updateSfxBusGain(0.05);
  setAmbientDucking(false);
}

export function setSoundMuted(muted: boolean): void {
  if (!developerWriteAuthorized) return;
  audioMix = { ...audioMix, sfxMuted: muted, voiceMuted: muted };
  if (muted) {
    cancelActiveSpeech();
    stopActiveFrogCroak();
  }
  updateSfxBusGain();
  updateVoiceBusGain();
  emitAudioMix();
}

export function isSoundMuted(): boolean {
  return audioMix.sfxMuted && audioMix.voiceMuted;
}

function stopActiveFrogCroak(): void {
  if (pendingPostVoiceFrogTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingPostVoiceFrogTimer);
    pendingPostVoiceFrogTimer = null;
  }
  if (activeFrogSource) {
    try {
      activeFrogSource.onended = null;
      activeFrogSource.stop();
      activeFrogSource.disconnect();
    } catch {
      // Ignore already stopped
    }
    activeFrogSource = null;
  }
  frogCroakBusyUntilMs = 0;
}

function cancelActiveSpeech(): void {
  speechRequestId += 1;
  if (pendingVoiceTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingVoiceTimer);
    pendingVoiceTimer = null;
  }
  if (pendingPostVoiceFrogTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingPostVoiceFrogTimer);
    pendingPostVoiceFrogTimer = null;
  }
  if (activeSpeechSafetyTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(activeSpeechSafetyTimer);
    activeSpeechSafetyTimer = null;
  }
  if (activeMouthTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(activeMouthTimer);
    activeMouthTimer = null;
  }
  if (activeMouthRaf !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(activeMouthRaf);
    activeMouthRaf = null;
  }
  if (activeVoiceSource) {
    try {
      activeVoiceSource.onended = null;
      activeVoiceSource.stop();
      activeVoiceSource.disconnect();
    } catch {
      // Ignore already-stopped source
    }
    activeVoiceSource = null;
  }
  if (activeSpeechCleanup) {
    const fn = activeSpeechCleanup;
    activeSpeechCleanup = null;
    fn();
  }
  releaseVoiceAudioSlot();
}

// ============================================================================
// Realistic Frog Audio Asset Engine (/audio/frog-*.wav)
// ============================================================================

async function fetchFrogWavBytes(assetId: FrogAssetId): Promise<ArrayBuffer> {
  const cached = frogRawCache.get(assetId);
  if (cached) return cached;

  const existing = frogRawInFlight.get(assetId);
  if (existing) return existing;

  const urls = FROG_AUDIO_URLS[assetId];
  const job = (async () => {
    const bytes = await fetchPermanentStaticAudio(urls.primary, urls.fallback);
    if (!bytes) {
      throw new Error(`Failed to load frog audio asset (${urls.primary})`);
    }
    frogRawCache.set(assetId, bytes);
    return bytes;
  })();

  frogRawInFlight.set(assetId, job);
  try {
    return await job;
  } finally {
    frogRawInFlight.delete(assetId);
  }
}

async function getDecodedFrogBuffer(assetId: FrogAssetId, ctx: AudioContext): Promise<AudioBuffer> {
  const decoded = frogDecodedCache.get(assetId);
  if (decoded) return decoded;
  const raw = await fetchFrogWavBytes(assetId);
  const audioBuffer = await ctx.decodeAudioData(raw.slice(0));
  frogDecodedCache.set(assetId, audioBuffer);
  return audioBuffer;
}

function playFrogAsset(assetId: FrogAssetId, volumeScale = 0.85, allowInterruptVoice = false): void {
  if (audioMix.sfxMuted || audioMix.sfxVolume <= 0 || typeof window === 'undefined') {
    return;
  }
  if (allowInterruptVoice) {
    cancelActiveSpeech();
  } else if (isVoiceActive) {
    return;
  }

  const ctx = ensureAudioGraph();
  if (!ctx || !sfxBusGain) return;

  stopActiveFrogCroak();
  updateSfxBusGain(0.02);

  // Immediately reserve the frog croak timing window so subsequent speech waits cleanly
  const approxMs = assetId === 'next-double' ? 540 : 360;
  frogCroakBusyUntilMs = Date.now() + approxMs;
  markSfxBusy(approxMs);

  const playBuffer = (buffer: AudioBuffer) => {
    if (audioMix.sfxMuted || audioMix.sfxVolume <= 0 || (!allowInterruptVoice && isVoiceActive)) {
      return;
    }
    if (!sfxBusGain) return;

    const gain = ctx.createGain();
    gain.gain.value = Math.max(0.01, Math.min(1, audioMix.sfxVolume * volumeScale));

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    gain.connect(sfxBusGain);

    activeFrogSource = source;
    const durMs = Math.ceil(buffer.duration * 1000) + 30;
    frogCroakBusyUntilMs = Date.now() + durMs;
    markSfxBusy(durMs);

    source.onended = () => {
      if (activeFrogSource === source) {
        activeFrogSource = null;
      }
      try {
        source.disconnect();
        gain.disconnect();
      } catch {
        // Ignore
      }
    };

    source.start(0);
  };

  const cachedDecoded = frogDecodedCache.get(assetId);
  if (cachedDecoded) {
    playBuffer(cachedDecoded);
    return;
  }

  getDecodedFrogBuffer(assetId, ctx)
    .then((buf) => playBuffer(buf))
    .catch((err) => {
      console.warn('[Frog WAV Asset Error]', err);
    });
}

/**
 * Plays the realistic, cheerful frog croak WAV asset.
 */
export function playFrogHappyRibbit(): void {
  playFrogAsset('happy', 0.86, false);
}

/**
 * Plays the realistic, soft, gentle friendly frog croak WAV asset.
 */
export function playFrogGentleCroak(): void {
  playFrogAsset('gentle', 0.78, false);
}

/**
 * Plays the short, playful, realistic double frog croak ("Croak! Croak!")
 * whenever moving to the next word or question.
 * Cleanly cancels prior narration and reserves its duration so new word speech never overlaps.
 */
export function playNextWordFrogCroak(): void {
  playFrogAsset('next-double', 0.84, true);
}

// ============================================================================
// Subtle UI & Game Chime Sound Effects (on the isolated SFX Bus)
// ============================================================================

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.14,
  startOffset = 0,
): void {
  const channel = getSfxChannel();
  if (!channel) return;

  const { ctx, bus } = channel;
  const scaledPeak = Math.max(0.001, gainPeak * audioMix.sfxVolume);
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(scaledPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(bus);

  osc.start(now);
  osc.stop(now + duration + 0.02);
  markSfxBusy((startOffset + duration) * 1000);
}

export function playPop(): void {
  playTone(260, 0.08, 'sine', 0.07);
  playTone(440, 0.09, 'triangle', 0.11);
}

export function playHop(): void {
  const channel = getSfxChannel();
  if (!channel) return;
  const { ctx, bus } = channel;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const bass = ctx.createOscillator();
  const gain = ctx.createGain();
  const peak = Math.max(0.001, 0.11 * audioMix.sfxVolume);

  osc.type = 'sine';
  osc.frequency.setValueAtTime(220, now);
  osc.frequency.exponentialRampToValueAtTime(460, now + 0.13);
  bass.type = 'sine';
  bass.frequency.setValueAtTime(110, now);
  bass.frequency.exponentialRampToValueAtTime(210, now + 0.13);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(peak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

  osc.connect(gain);
  bass.connect(gain);
  gain.connect(bus);
  osc.start(now);
  bass.start(now);
  osc.stop(now + 0.17);
  bass.stop(now + 0.17);
  markSfxBusy(170);
}

export function playCorrect(): void {
  playTone(261.63, 0.2, 'sine', 0.09, 0);
  playTone(523.25, 0.14, 'triangle', 0.12, 0);
  playTone(659.25, 0.14, 'triangle', 0.12, 0.09);
  playTone(783.99, 0.22, 'triangle', 0.13, 0.18);
}

export function playWrong(): void {
  playTone(175, 0.18, 'sine', 0.12, 0);
  playTone(135, 0.24, 'sine', 0.12, 0.12);
}

export function playVictory(): void {
  const notes = [261.63, 329.63, 392.0, 523.25];
  notes.forEach((n, idx) => {
    playTone(n, 0.28, 'sine', 0.09, idx * 0.1);
    playTone(n * 2, 0.26, 'triangle', 0.12, idx * 0.1);
  });
}

// ============================================================================
// Original Studio Natural AI Voice Engine (Gemini 3.8 TTS via /api/tts)
// Strictly uses server-generated Gemini Studio AI audio — NEVER browser speechSynthesis.
// ============================================================================

type TtsKind = SanskritSpeechKind | 'companion-correct' | 'companion-wrong' | 'instruction';

function fetchStaticPreloadedVoice(assetId: StaticVoiceAssetId): Promise<ArrayBuffer | null> {
  const cached = staticVoiceCache.get(assetId);
  if (cached) return Promise.resolve(cached);

  const inFlight = staticVoiceInFlight.get(assetId);
  if (inFlight) return inFlight;

  const urls = STATIC_VOICE_URLS[assetId];
  const job = (async (): Promise<ArrayBuffer | null> => {
    try {
      const buf = await fetchPermanentStaticAudio(urls.primary, urls.fallback);
      if (!buf) return null;
      staticVoiceCache.set(assetId, buf);
      return buf;
    } catch {
      return null;
    } finally {
      staticVoiceInFlight.delete(assetId);
    }
  })();

  staticVoiceInFlight.set(assetId, job);
  return job;
}

async function fetchStudioWav(
  text: string,
  kind: TtsKind,
  _voice: StudioVoiceStyle = APPROVED_CLIENT_VOICE_CONFIG.voiceId,
  language?: SpeechLanguage,
  itemKey?: string,
  forceAiSource?: boolean,
): Promise<ArrayBuffer | null> {
  // Priority 1 zero-API fast path: pre-generated verified companion clips in `/audio/frog-feedback/`
  if (kind === 'companion-correct' && !itemKey) {
    const staticClip = await fetchStaticPreloadedVoice('companion-correct-kore');
    if (staticClip) return staticClip;
  }
  if (kind === 'companion-wrong' && !itemKey) {
    const staticClip = await fetchStaticPreloadedVoice('companion-wrong-kore');
    if (staticClip) return staticClip;
  }

  const effectiveLang: SpeechLanguage =
    language ?? (kind === 'companion-wrong' ? 'en' : kind === 'instruction' ? 'en' : 'sa');

  const outcome = await resolveStudioAudioBytes({
    text,
    kind,
    language: effectiveLang,
    itemKey,
    forceAiSource,
  });

  if (outcome.ok) {
    markTextPendingAudio(text, false);
    return outcome.buffer;
  }

  if (outcome.pending) {
    markTextPendingAudio(text, true);
    emitStudioVoiceNotice({
      code: 'AUDIO_PENDING',
      message: 'Audio for this word is being prepared — you can keep learning and playing!',
      text,
    });
  }
  return null;
}

/**
 * Preloads ONLY essential Priority 1 static audio files + the permanent audio manifest at zero API cost:
 * - Realistic frog croak WAV assets (happy, gentle, next-double)
 * - Verified pre-generated "उत्तमम्!" and "Uh-un! Na-na-na-na!" companion clips
 * - Read-only manifest of permanently stored `/audio/<folder>/` assets
 * All other vocabulary & lesson clips are lazy-loaded strictly on demand.
 */
export async function preloadCompanionVoices(): Promise<void> {
  if (typeof window === 'undefined') return;
  await Promise.allSettled([
    ensureAudioManifestLoaded(),
    fetchFrogWavBytes('happy'),
    fetchFrogWavBytes('gentle'),
    fetchFrogWavBytes('next-double'),
    fetchStaticPreloadedVoice('companion-correct-kore'),
    fetchStaticPreloadedVoice('companion-wrong-kore'),
  ]);
}

async function playStudioWavBuffer(
  wavArrayBuffer: ArrayBuffer,
  reqId: number,
  onSpeechState?: (state: CompanionSpeechState) => void,
  onCompleteAfterVoice?: () => void,
): Promise<void> {
  if (reqId !== speechRequestId || audioMix.voiceMuted || audioMix.voiceVolume <= 0) {
    return;
  }

  const ctx = ensureAudioGraph();
  if (!ctx || !voiceBusGain || !voiceAnalyser) {
    throw new Error('Web Audio context unavailable');
  }

  if (ctx.state === 'suspended') {
    await ctx.resume().catch(() => {});
  }

  // Clone the ArrayBuffer because decodeAudioData detaches its input buffer.
  // If Web Audio decodeAudioData fails on a recorded WebM/MP4 codec variant, fall back cleanly to HTMLAudioElement.
  let audioBuffer: AudioBuffer;
  try {
    audioBuffer = await ctx.decodeAudioData(wavArrayBuffer.slice(0));
  } catch {
    if (reqId !== speechRequestId) return;
    const blob = new Blob([wavArrayBuffer]);
    const url = URL.createObjectURL(blob);
    const el = new Audio(url);
    el.volume = Math.max(0.05, Math.min(1, audioMix.voiceVolume));
    await new Promise<void>((resolve) => {
      let done = false;
      const cleanup = () => {
        if (done) return;
        done = true;
        try {
          el.pause();
          el.src = '';
        } catch {
          // Ignore
        }
        URL.revokeObjectURL(url);
        if (activeSpeechCleanup === cleanup) activeSpeechCleanup = null;
        releaseVoiceAudioSlot();
        if (reqId === speechRequestId) {
          setSpeechPlaybackState({ ...IDLE_SPEECH_PLAYBACK_STATE });
        }
        onSpeechState?.({ speaking: false, mouthOpen: 0 });
        resolve();
      };
      activeSpeechCleanup = cleanup;
      el.onended = () => {
        cleanup();
        if (onCompleteAfterVoice && reqId === speechRequestId) {
          onCompleteAfterVoice();
        }
      };
      el.onerror = cleanup;
      if (reqId === speechRequestId) {
        setSpeechPlaybackState({ ...speechPlaybackState, status: 'playing' });
      }
      el.play().catch(cleanup);
    });
    return;
  }
  if (reqId !== speechRequestId) return;

  updateVoiceBusGain(0.02);

  const source = ctx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(voiceBusGain);
  activeVoiceSource = source;

  let finished = false;
  const finishPlayback = (triggerPostHook: boolean) => {
    if (finished) return;
    finished = true;
    if (activeMouthRaf !== null) {
      window.cancelAnimationFrame(activeMouthRaf);
      activeMouthRaf = null;
    }
    if (activeSpeechSafetyTimer !== null) {
      window.clearTimeout(activeSpeechSafetyTimer);
      activeSpeechSafetyTimer = null;
    }
    if (activeVoiceSource === source) {
      activeVoiceSource = null;
    }
    try {
      source.disconnect();
    } catch {
      // Ignore
    }
    if (activeSpeechCleanup === cancelCleanup) {
      activeSpeechCleanup = null;
    }
    releaseVoiceAudioSlot();
    if (reqId === speechRequestId) {
      setSpeechPlaybackState({ ...IDLE_SPEECH_PLAYBACK_STATE });
    }
    onSpeechState?.({ speaking: false, mouthOpen: 0 });

    // Play the realistic frog croak cleanly AFTER the spoken word finishes (never overlapping!)
    if (triggerPostHook && onCompleteAfterVoice && reqId === speechRequestId) {
      pendingPostVoiceFrogTimer = window.setTimeout(() => {
        pendingPostVoiceFrogTimer = null;
        if (reqId === speechRequestId && !isVoiceActive) {
          onCompleteAfterVoice();
        }
      }, 65);
    }
  };

  const cancelCleanup = () => finishPlayback(false);
  activeSpeechCleanup = cancelCleanup;
  source.onended = () => finishPlayback(true);

  // Real-time amplitude-driven lip-sync for MandukaFrog
  if (onSpeechState) {
    const timeData = new Uint8Array(voiceAnalyser.fftSize);
    let smoothMouth = 0.25;

    const tickLipSync = () => {
      if (finished || reqId !== speechRequestId || !voiceAnalyser) return;
      voiceAnalyser.getByteTimeDomainData(timeData);
      let sumSq = 0;
      for (let i = 0; i < timeData.length; i++) {
        const centered = (timeData[i] - 128) / 128;
        sumSq += centered * centered;
      }
      const rms = Math.sqrt(sumSq / timeData.length);
      const target = Math.min(1, Math.max(0.08, rms * 5.4));
      smoothMouth = smoothMouth * 0.5 + target * 0.5;
      onSpeechState({ speaking: true, mouthOpen: smoothMouth });
      activeMouthRaf = window.requestAnimationFrame(tickLipSync);
    };

    onSpeechState({ speaking: true, mouthOpen: 0.45 });
    activeMouthRaf = window.requestAnimationFrame(tickLipSync);
  }

  // Transition playback state to 'playing' the moment audio starts
  if (reqId === speechRequestId) {
    setSpeechPlaybackState({
      ...speechPlaybackState,
      status: 'playing',
    });
  }

  source.start(0);

  const maxMs = Math.max(1200, Math.ceil(audioBuffer.duration * 1000) + 500);
  activeSpeechSafetyTimer = window.setTimeout(() => {
    finishPlayback(true);
  }, maxMs);
}

export interface SpeechPlaybackState {
  status: 'idle' | 'loading' | 'playing';
  activeText: string | null;
  activeControlId: string | null;
  language: SpeechLanguage | null;
}

const IDLE_SPEECH_PLAYBACK_STATE: SpeechPlaybackState = {
  status: 'idle',
  activeText: null,
  activeControlId: null,
  language: null,
};

let speechPlaybackState: SpeechPlaybackState = { ...IDLE_SPEECH_PLAYBACK_STATE };
const speechPlaybackListeners = new Set<(state: SpeechPlaybackState) => void>();
const mediaVideoSilencers = new Set<() => void>();

function setSpeechPlaybackState(next: SpeechPlaybackState): void {
  if (
    speechPlaybackState.status === next.status &&
    speechPlaybackState.activeText === next.activeText &&
    speechPlaybackState.activeControlId === next.activeControlId &&
    speechPlaybackState.language === next.language
  ) {
    return;
  }
  speechPlaybackState = next;
  speechPlaybackListeners.forEach((cb) => {
    try {
      cb(speechPlaybackState);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function getSpeechPlaybackState(): SpeechPlaybackState {
  return speechPlaybackState;
}

export function subscribeSpeechPlaybackState(
  listener: (state: SpeechPlaybackState) => void,
): () => void {
  speechPlaybackListeners.add(listener);
  listener(speechPlaybackState);
  return () => {
    speechPlaybackListeners.delete(listener);
  };
}

/**
 * Registers an active HTML <video> controller so starting voice narration immediately
 * silences/pauses video sound, guaranteeing zero overlapping audio.
 */
export function registerMediaVideoController(silenceVideo: () => void): () => void {
  mediaVideoSilencers.add(silenceVideo);
  return () => {
    mediaVideoSilencers.delete(silenceVideo);
  };
}

function silenceActiveMediaVideos(): void {
  mediaVideoSilencers.forEach((fn) => {
    try {
      fn();
    } catch {
      // Ignore video control errors
    }
  });
}

/**
 * Public helper to cleanly stop any currently loading or playing voice narration.
 */
export function stopActiveSpeech(): void {
  cancelActiveSpeech();
  setSpeechPlaybackState({ ...IDLE_SPEECH_PLAYBACK_STATE });
}

/**
 * Call when an unmuted video starts playing so voice narration stops immediately (zero overlap).
 */
export function notifyExternalMediaAudioStarted(): void {
  stopActiveSpeech();
}

/**
 * Schedules voice playback cleanly after any active short SFX/frog-croak finishes
 * so voice narration and frog sound effects NEVER overlap.
 */
function scheduleNonOverlappingVoice(
  waitForSfx: boolean,
  runSpeech: (reqId: number) => void,
): void {
  silenceActiveMediaVideos();
  cancelActiveSpeech();
  const reqId = speechRequestId;

  // Unlock AudioContext right inside the user gesture before any async timer/fetch
  ensureAudioGraph();

  const remainingFrogMs = Math.max(0, frogCroakBusyUntilMs - Date.now());
  const remainingSfxMs = Math.max(remainingFrogMs, Math.max(0, sfxBusyUntilMs - Date.now()));

  // Always wait if a "Croak! Croak!" next-word frog croak is currently finishing, or when waitForSfx is true
  const mustWaitMs = remainingFrogMs > 25 ? remainingFrogMs : waitForSfx ? remainingSfxMs : 0;

  if (mustWaitMs > 20) {
    const delayMs = Math.min(mustWaitMs + 45, 620);
    pendingVoiceTimer = window.setTimeout(() => {
      pendingVoiceTimer = null;
      if (reqId !== speechRequestId) return;
      enterVoiceAudioSlot();
      runSpeech(reqId);
    }, delayMs);
    return;
  }

  enterVoiceAudioSlot();
  if (remainingSfxMs > 0) {
    pendingVoiceTimer = window.setTimeout(() => {
      pendingVoiceTimer = null;
      if (reqId !== speechRequestId) return;
      runSpeech(reqId);
    }, 40);
  } else {
    runSpeech(reqId);
  }
}

/**
 * Speaks the frog companion's clear, expressive natural AI voice response exclusively using
 * Gemini Studio TTS (/api/tts), then plays the realistic frog croak WAV cleanly AFTER
 * the spoken phrase finishes (zero overlap):
 * - correct: says "उत्तमम्!" cheerfully -> followed by short happy frog croak
 * - wrong: says "Uh-un! Na-na-na-na!" playfully -> followed by gentle frog croak
 * Synchronizes real-time frog mouth movements to the live voice waveform via AnalyserNode.
 * Never falls back to the browser's default speechSynthesis voice.
 */
export function speakCompanionFeedback(
  kind: 'correct' | 'wrong',
  onSpeechState?: (state: CompanionSpeechState) => void,
): void {
  const postVoiceFrogCroak = () => {
    if (kind === 'correct') {
      playFrogAsset('happy', 0.86, false);
    } else {
      playFrogAsset('gentle', 0.78, false);
    }
  };

  // If voice is muted, still play the realistic frog croak (if frog SFX isn't muted)
  if (audioMix.voiceMuted || audioMix.voiceVolume <= 0 || typeof window === 'undefined') {
    onSpeechState?.({ speaking: false, mouthOpen: 0 });
    postVoiceFrogCroak();
    return;
  }

  const ttsKind: TtsKind = kind === 'correct' ? 'companion-correct' : 'companion-wrong';
  const ttsLang: SpeechLanguage = kind === 'correct' ? 'sa' : 'en';
  const phrase = kind === 'correct' ? 'उत्तमम्!' : 'Uh-un! Na-na-na-na!';
  const voice = studioVoiceStyle;

  const wavPromise = fetchStudioWav(phrase, ttsKind, voice, ttsLang);

  scheduleNonOverlappingVoice(true, (reqId) => {
    const finishWithoutBrowserVoice = () => {
      if (reqId !== speechRequestId) return;
      releaseVoiceAudioSlot();
      onSpeechState?.({ speaking: false, mouthOpen: 0 });
      postVoiceFrogCroak();
    };

    wavPromise
      .then((wav) => {
        if (!wav || reqId !== speechRequestId) {
          finishWithoutBrowserVoice();
          return;
        }
        return playStudioWavBuffer(wav, reqId, onSpeechState, postVoiceFrogCroak).catch(() => {
          finishWithoutBrowserVoice();
        });
      })
      .catch(() => {
        finishWithoutBrowserVoice();
      });
  });
}

/**
 * Speaks authentic Sanskrit Devanagari text (vocabulary words, Pāṇini Sūtras, Ślokas,
 * Subhāṣitas, or sentences) exclusively using the Sanskrit-configured Gemini Studio AI voice (/api/tts).
 * Never feeds romanized English transliteration and never substitutes the browser reader.
 */
export function speakSanskrit(
  devanagari: string,
  _phoneticFallback?: string,
  kind: SanskritSpeechKind = 'sanskrit',
  controlId?: string,
  audioItemKey?: string,
  forceAiSource?: boolean,
): void {
  if (audioMix.voiceMuted || audioMix.voiceVolume <= 0 || typeof window === 'undefined') {
    return;
  }

  const cleanText = devanagari
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .trim();
  if (!cleanText) return;

  const effectiveKind: SanskritSpeechKind =
    kind === 'sanskrit'
      ? /॥|\n/.test(cleanText)
        ? 'shloka'
        : /[।?]/.test(cleanText)
          ? 'sentence'
          : 'sanskrit'
      : kind;

  const voice = studioVoiceStyle;
  const wavPromise = fetchStudioWav(cleanText, effectiveKind, voice, 'sa', audioItemKey, forceAiSource);

  scheduleNonOverlappingVoice(false, (reqId) => {
    setSpeechPlaybackState({
      status: 'loading',
      activeText: cleanText,
      activeControlId: controlId ?? null,
      language: 'sa',
    });

    const finishSilently = () => {
      if (reqId === speechRequestId) {
        releaseVoiceAudioSlot();
        setSpeechPlaybackState({ ...IDLE_SPEECH_PLAYBACK_STATE });
      }
    };

    wavPromise
      .then((wav) => {
        if (!wav || reqId !== speechRequestId) {
          finishSilently();
          return;
        }
        return playStudioWavBuffer(wav, reqId).catch(() => {
          finishSilently();
        });
      })
      .catch(() => {
        finishSilently();
      });
  });
}

export interface PreparedSanskritClue {
  text: string;
  wavBuffer: ArrayBuffer;
}

/**
 * Preflights and verifies that authentic Sanskrit clue audio (approved Kore voice or
 * developer recording) can be fetched and decoded BEFORE deducting any stars.
 * Never triggers English subtitle narration and never plays audio prematurely.
 */
export async function prepareSanskritClueAudio(
  devanagari: string,
  audioItemKey?: string,
): Promise<
  | { ok: true; prepared: PreparedSanskritClue }
  | { ok: false; reason: 'muted' | 'empty' | 'unavailable' }
> {
  if (typeof window === 'undefined' || audioMix.voiceMuted || audioMix.voiceVolume <= 0) {
    return { ok: false, reason: 'muted' };
  }
  const cleanText = devanagari
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .trim();
  if (!cleanText) {
    return { ok: false, reason: 'empty' };
  }

  const effectiveKind: SanskritSpeechKind = /॥|\n/.test(cleanText)
    ? 'shloka'
    : /[।?]/.test(cleanText)
      ? 'sentence'
      : 'sanskrit';

  const wav = await fetchStudioWav(cleanText, effectiveKind, studioVoiceStyle, 'sa', audioItemKey);
  if (!wav || wav.byteLength <= 44) {
    return { ok: false, reason: 'unavailable' };
  }

  const ctx = ensureAudioGraph();
  if (!ctx) {
    return { ok: false, reason: 'unavailable' };
  }
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const decoded = await ctx.decodeAudioData(wav.slice(0));
    if (!decoded || decoded.duration <= 0) {
      return { ok: false, reason: 'unavailable' };
    }
  } catch {
    return { ok: false, reason: 'unavailable' };
  }

  return {
    ok: true,
    prepared: {
      text: cleanText,
      wavBuffer: wav,
    },
  };
}

/**
 * Plays a pre-verified Sanskrit clue AudioBuffer cleanly on the Studio Voice Bus.
 * Resolves `true` once playback has genuinely started, or `false` if playback failed to start.
 */
export function playPreparedSanskritClue(
  prepared: PreparedSanskritClue,
  controlId?: string,
): Promise<boolean> {
  if (typeof window === 'undefined' || audioMix.voiceMuted || audioMix.voiceVolume <= 0) {
    return Promise.resolve(false);
  }
  return new Promise<boolean>((resolve) => {
    scheduleNonOverlappingVoice(false, (reqId) => {
      setSpeechPlaybackState({
        status: 'loading',
        activeText: prepared.text,
        activeControlId: controlId ?? null,
        language: 'sa',
      });

      const finishSilently = () => {
        if (reqId === speechRequestId) {
          releaseVoiceAudioSlot();
          setSpeechPlaybackState({ ...IDLE_SPEECH_PLAYBACK_STATE });
        }
      };

      playStudioWavBuffer(prepared.wavBuffer, reqId)
        .then(() => {
          resolve(true);
        })
        .catch(() => {
          finishSilently();
          resolve(false);
        });
    });
  });
}

/**
 * Speaks non-Sanskrit instructions (English, Kannada, or Hindi) using separate language-aware
 * voice routing so Sanskrit pronunciation rules are never mixed with other languages.
 */
export function speakInstruction(
  text: string,
  language: Exclude<SpeechLanguage, 'sa'> = 'en',
  controlId?: string,
  audioItemKey?: string,
  forceAiSource?: boolean,
): void {
  if (audioMix.voiceMuted || audioMix.voiceVolume <= 0 || typeof window === 'undefined') {
    return;
  }

  const cleanText = text.trim();
  if (!cleanText) return;

  const voice = studioVoiceStyle;
  const wavPromise = fetchStudioWav(cleanText, 'instruction', voice, language, audioItemKey, forceAiSource);

  scheduleNonOverlappingVoice(false, (reqId) => {
    setSpeechPlaybackState({
      status: 'loading',
      activeText: cleanText,
      activeControlId: controlId ?? null,
      language,
    });

    const finishSilently = () => {
      if (reqId === speechRequestId) {
        releaseVoiceAudioSlot();
        setSpeechPlaybackState({ ...IDLE_SPEECH_PLAYBACK_STATE });
      }
    };

    wavPromise
      .then((wav) => {
        if (!wav || reqId !== speechRequestId) {
          finishSilently();
          return;
        }
        return playStudioWavBuffer(wav, reqId).catch(() => {
          finishSilently();
        });
      })
      .catch(() => {
        finishSilently();
      });
  });
}
