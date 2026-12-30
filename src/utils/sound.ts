import { setAmbientDucking } from './ambientAudio';
import {
  APPROVED_CLIENT_VOICE_CONFIG,
  clearManagedAudioCaches,
  ensureAudioManifestLoaded,
  fetchPermanentStaticAudio,
  getMemoryCachedAudio,
  hasStoredAudioInManifest,
  isAudioManifestReady,
  listManifestPlayableEntries,
  lookupStoredAudioMetaFast,
  preloadFrogFeedbackManifestAudio,
  resolveStudioAudioBytes,
  warmStaticUrlInBackground,
  type FetchAudioOutcome,
  type FetchAudioTimings,
} from './audioAssetManager';
import { recordAudioPlaybackMetric, type AudioCacheTier } from './audioDiagnostics';
import {
  ALL_FROG_FEEDBACK_EXPRESSIONS,
  formatCorrectAnswerWithPraise,
  sharedFrogFeedbackRandomizer,
  type FrogFeedbackActivityContext,
  type FrogFeedbackAgeGroup,
  type FrogFeedbackEmotion,
  type FrogFeedbackExpression,
} from '../../shared/frogFeedbackEngine';

// Studio Web Audio Engine:
// 1. Mastered Studio AI Voice Bus (exclusively VEXYL_TTS `Aryan (VEXYL)` / `ai4bharat/indic-parler-tts` sa-IN)
//    with authentic Sanskrit pronunciation, EQ, compression & lip-sync
// 2. Realistic Bio-Acoustic Frog Sound Effect WAV Assets (/audio/sound-effects/frog-*.wav) on an isolated SFX Bus
// 3. Zero-overlap sequencing & automatic ambient nature ducking during narration:
//    - Correct answer: speaks the exact Sanskrit answer FIRST, then random VEXYL Sanskrit praise + happy frog croak
//    - Incorrect answer: speaks random VEXYL Sanskrit encouragement FIRST, then plays gentle frog croak right AFTER
//    - Moving to next word/question: plays realistic double "Croak! Croak!" cleanly before any new word speech

export type SpeechLanguageMode = 'auto' | 'sanskrit' | 'kannada';
export type StudioVoiceStyle = 'Aryan (VEXYL)';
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
  emotion?: FrogFeedbackEmotion;
  phase?: 'answer' | 'feedback' | 'idle';
}

export interface CompanionFeedbackOptions {
  /** Exact correct Sanskrit answer spoken FIRST before the frog's praise */
  correctAnswerText?: string;
  /** Optional explicit kind for the correct answer ('sanskrit' | 'sentence' | 'sutra') */
  correctAnswerKind?: SanskritSpeechKind;
  /** Optional contextual audio item key for developer-recorded answer overrides */
  correctAnswerItemKey?: string;
  /** Activity pacing context for weighted wrong-answer randomization */
  context?: FrogFeedbackActivityContext;
  /** Optional age group for age-appropriate feedback weighting */
  ageGroup?: FrogFeedbackAgeGroup;
  /** Optional explicit expression override (used in Developer Previewer) */
  explicitExpression?: FrogFeedbackExpression;
  /** Callback fired once the full voice + frog croak sequence finishes cleanly */
  onSequenceComplete?: () => void;
}

export interface CompanionFeedbackSelection {
  expression: FrogFeedbackExpression;
  /** Combined display line, e.g. "गजः। उत्तमम्!" or "पुनः प्रयत्नं करोतु!" */
  spokenLine: string;
  emotion: FrogFeedbackEmotion;
}

type FrogAssetId = 'happy' | 'gentle' | 'next-double';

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

// L0 Decoded Web AudioBuffer LRU cache (keyed by static URL) for < 2ms instant repeat playback
const decodedVoiceCache = new Map<string, AudioBuffer>();
const IS_MOBILE_AUDIO_DEVICE =
  typeof navigator !== 'undefined' && /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
const MAX_DECODED_VOICE_ENTRIES = IS_MOBILE_AUDIO_DEVICE ? 32 : 80;
let preloadedFeedbackUrls: string[] = [];

// Reusable persistent HTMLAudioElement for Range-streamed long uncached sentences (never reinitialized per click)
let reusableStreamAudio: HTMLAudioElement | null = null;
let activeFetchAbort: AbortController | null = null;

function nowPerfMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function getDecodedVoiceCached(cacheKey: string): AudioBuffer | null {
  const hit = decodedVoiceCache.get(cacheKey);
  if (!hit) return null;
  decodedVoiceCache.delete(cacheKey);
  decodedVoiceCache.set(cacheKey, hit);
  return hit;
}

function setDecodedVoiceCached(cacheKey: string, buf: AudioBuffer): void {
  if (decodedVoiceCache.has(cacheKey)) {
    decodedVoiceCache.delete(cacheKey);
  } else if (decodedVoiceCache.size >= MAX_DECODED_VOICE_ENTRIES) {
    const oldest = decodedVoiceCache.keys().next().value;
    if (oldest !== undefined) decodedVoiceCache.delete(oldest);
  }
  decodedVoiceCache.set(cacheKey, buf);
}

function getOrCreateReusableStreamAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!reusableStreamAudio) {
    const el = new Audio();
    el.preload = 'auto';
    reusableStreamAudio = el;
  }
  return reusableStreamAudio;
}

function stopReusableStreamAudio(): void {
  if (!reusableStreamAudio) return;
  try {
    reusableStreamAudio.onplaying = null;
    reusableStreamAudio.onended = null;
    reusableStreamAudio.onerror = null;
    reusableStreamAudio.oncanplay = null;
    reusableStreamAudio.pause();
    reusableStreamAudio.removeAttribute('src');
    reusableStreamAudio.load();
  } catch {
    // Ignore media reset issues
  }
}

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
  decodedVoiceCache.clear();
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
  // Voice is strictly locked to ShabdaFun's sole approved voice (`Aryan (VEXYL)`).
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

// Unlock Web Audio cleanly on mobile touch / desktop click (including iOS Safari silent-buffer priming)
if (typeof window !== 'undefined') {
  const primeSilentBuffer = (ctx: AudioContext) => {
    try {
      const silent = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore silent unlock errors
    }
  };
  const unlockAudioOnGesture = () => {
    const ctx = ensureAudioGraph();
    if (!ctx) return;
    primeSilentBuffer(ctx);
    const warmDecodeFrogsAndFeedback = () => {
      (['happy', 'gentle', 'next-double'] as const).forEach((id) => {
        void getDecodedFrogBuffer(id, ctx).catch(() => {});
      });
      // Pre-decode ONLY the small preloaded frog feedback clips (max 6) so praise/retry starts in < 2ms
      for (const url of preloadedFeedbackUrls) {
        if (decodedVoiceCache.has(url)) continue;
        const raw = getMemoryCachedAudio(url);
        if (raw) {
          void ctx
            .decodeAudioData(raw.slice(0))
            .then((decoded) => setDecodedVoiceCached(url, decoded))
            .catch(() => {});
        }
      }
    };
    if (ctx.state === 'running') {
      warmDecodeFrogsAndFeedback();
      window.removeEventListener('pointerdown', unlockAudioOnGesture);
      window.removeEventListener('touchstart', unlockAudioOnGesture);
      window.removeEventListener('click', unlockAudioOnGesture);
      window.removeEventListener('keydown', unlockAudioOnGesture);
    } else {
      ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') {
            primeSilentBuffer(ctx);
            warmDecodeFrogsAndFeedback();
            window.removeEventListener('pointerdown', unlockAudioOnGesture);
            window.removeEventListener('touchstart', unlockAudioOnGesture);
            window.removeEventListener('click', unlockAudioOnGesture);
            window.removeEventListener('keydown', unlockAudioOnGesture);
          }
        })
        .catch(() => {});
    }
  };
  window.addEventListener('pointerdown', unlockAudioOnGesture, { passive: true });
  window.addEventListener('touchstart', unlockAudioOnGesture, { passive: true });
  window.addEventListener('click', unlockAudioOnGesture, { passive: true });
  window.addEventListener('keydown', unlockAudioOnGesture, { passive: true });
}

async function ensureAudioContextRunning(ctx: AudioContext, timeoutMs = 250): Promise<boolean> {
  if (ctx.state === 'running') return true;
  try {
    await Promise.race([
      ctx.resume().catch(() => {}),
      new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
    ]);
  } catch {
    // Ignore resume errors
  }
  return (ctx.state as AudioContextState) === 'running';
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

    // Mastered Studio Voice Bus: user volume -> gentle +5.5dB vocal makeup -> high-pass -> presence EQ -> limiter/compressor -> lip-sync analyser
    voiceBusGain = audioCtx.createGain();
    voiceBusGain.gain.value = audioMix.voiceMuted ? 0.0001 : Math.max(0.0001, audioMix.voiceVolume);

    const voiceMakeupGain = audioCtx.createGain();
    voiceMakeupGain.gain.value = 1.9;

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
    compressor.threshold.value = -14;
    compressor.knee.value = 12;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.006;
    compressor.release.value = 0.14;

    voiceAnalyser = audioCtx.createAnalyser();
    voiceAnalyser.fftSize = 256;
    voiceAnalyser.smoothingTimeConstant = 0.45;

    voiceBusGain.connect(voiceMakeupGain);
    voiceMakeupGain.connect(highPass);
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
  if (activeFetchAbort) {
    try {
      activeFetchAbort.abort();
    } catch {
      // Ignore abort errors
    }
    activeFetchAbort = null;
  }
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
  stopReusableStreamAudio();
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

  const startWhenReady = (buffer: AudioBuffer) => {
    if (ctx.state === 'running') {
      playBuffer(buffer);
      return;
    }
    void ensureAudioContextRunning(ctx, 200).then((ok) => {
      if (ok) playBuffer(buffer);
    });
  };

  const cachedDecoded = frogDecodedCache.get(assetId);
  if (cachedDecoded) {
    startWhenReady(cachedDecoded);
    return;
  }

  getDecodedFrogBuffer(assetId, ctx)
    .then((buf) => startWhenReady(buf))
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
// Stored VEXYL Studio Voice Engine (Pre-generated Aryan sa-IN WAV Library)
// Strictly serves stored VEXYL Aryan audio — NEVER Google TTS or browser speechSynthesis.
// ============================================================================

type TtsKind = SanskritSpeechKind | 'companion-correct' | 'companion-wrong' | 'instruction';

interface ResolvedStudioClip {
  buffer: ArrayBuffer;
  publicUrl?: string;
  timings: FetchAudioTimings;
}

async function fetchStudioWavWithTimings(
  text: string,
  kind: TtsKind,
  _voice: StudioVoiceStyle = APPROVED_CLIENT_VOICE_CONFIG.voiceId,
  language?: SpeechLanguage,
  itemKey?: string,
  forceAiSource?: boolean,
  signal?: AbortSignal,
): Promise<{ clip: ResolvedStudioClip | null; outcome: FetchAudioOutcome }> {
  const effectiveLang: SpeechLanguage =
    language ?? (kind === 'instruction' ? 'en' : 'sa');

  const outcome = await resolveStudioAudioBytes({
    text,
    kind,
    language: effectiveLang,
    itemKey,
    forceAiSource,
    signal,
  });

  if (outcome.ok) {
    markTextPendingAudio(text, false);
    return {
      clip: {
        buffer: outcome.buffer,
        publicUrl: outcome.publicUrl,
        timings: outcome.timings,
      },
      outcome,
    };
  }

  if (outcome.pending && !outcome.aborted) {
    markTextPendingAudio(text, true);
    emitStudioVoiceNotice({
      code: 'AUDIO_PENDING',
      message: 'Audio for this word is being prepared — you can keep learning and playing!',
      text,
    });
  }
  return { clip: null, outcome };
}

async function fetchStudioWav(
  text: string,
  kind: TtsKind,
  voice: StudioVoiceStyle = APPROVED_CLIENT_VOICE_CONFIG.voiceId,
  language?: SpeechLanguage,
  itemKey?: string,
  forceAiSource?: boolean,
  signal?: AbortSignal,
): Promise<ArrayBuffer | null> {
  const { clip } = await fetchStudioWavWithTimings(
    text,
    kind,
    voice,
    language,
    itemKey,
    forceAiSource,
    signal,
  );
  return clip?.buffer ?? null;
}

/**
 * Preloads ONLY essential Priority 1 static audio files + the permanent audio manifest at zero API cost:
 * - Realistic frog croak WAV assets (happy, gentle, next-double)
 * - Verified pre-generated frog feedback clips (6 small clips)
 * - Compact public manifest of permanently stored `/shabdafun-audio/` & `/audio/` assets
 * All other vocabulary & lesson clips are lazy-loaded strictly on demand (never preloads full library).
 */
export async function preloadCompanionVoices(): Promise<void> {
  if (typeof window === 'undefined') return;
  await Promise.allSettled([
    ensureAudioManifestLoaded()
      .then(() => preloadFrogFeedbackManifestAudio())
      .then((urls) => {
        preloadedFeedbackUrls = urls;
        if (audioCtx && audioCtx.state === 'running') {
          for (const url of urls) {
            if (decodedVoiceCache.has(url)) continue;
            const raw = getMemoryCachedAudio(url);
            if (raw) {
              void audioCtx
                .decodeAudioData(raw.slice(0))
                .then((decoded) => setDecodedVoiceCached(url, decoded))
                .catch(() => {});
            }
          }
        }
      }),
    fetchFrogWavBytes('happy'),
    fetchFrogWavBytes('gentle'),
    fetchFrogWavBytes('next-double'),
  ]);
}

/**
 * Politely warms up to 3 upcoming manifest-backed Sanskrit audio clips in the background
 * (e.g., the next Abhyāsa question prompt). Strictly zero live TTS API calls and never
 * preloads the full library.
 */
export function preloadUpcomingSanskritAudio(
  items: Array<{ text: string; kind?: SanskritSpeechKind; itemKey?: string }>,
): void {
  if (typeof window === 'undefined' || !items || items.length === 0) return;
  const maxItems = Math.min(3, items.length);
  const run = () => {
    for (let i = 0; i < maxItems; i++) {
      const entry = items[i];
      const clean = (entry?.text ?? '').trim();
      if (!clean) continue;
      const hit = lookupStoredAudioMetaFast({
        text: clean,
        kind: entry.kind ?? 'sentence',
        language: 'sa',
        itemKey: entry.itemKey,
      });
      if (hit?.url) {
        warmStaticUrlInBackground(hit.url);
      }
    }
  };

  if (isAudioManifestReady()) {
    run();
  } else {
    void ensureAudioManifestLoaded()
      .then(run)
      .catch(() => {});
  }
}

interface PlaybackDiagContext {
  clickT0: number;
  text: string;
  language: string;
  kind: string;
  timings: FetchAudioTimings;
}

/**
 * Plays an already-decoded AudioBuffer immediately (< 1ms start) on the Studio Voice Bus.
 */
async function playDecodedAudioBuffer(
  audioBuffer: AudioBuffer,
  reqId: number,
  onSpeechState?: (state: CompanionSpeechState) => void,
  onCompleteAfterVoice?: () => void,
  opts?: {
    keepVoiceSlotOpen?: boolean;
    emotion?: FrogFeedbackEmotion;
    phase?: 'answer' | 'feedback';
    diag?: PlaybackDiagContext;
    decodeMs?: number;
    playbackPath?: 'decoded-webaudio' | 'webaudio';
    cacheTierOverride?: AudioCacheTier;
  },
): Promise<boolean> {
  if (reqId !== speechRequestId || audioMix.voiceMuted || audioMix.voiceVolume <= 0) {
    return false;
  }

  const ctx = ensureAudioGraph();
  if (!ctx || !voiceBusGain || !voiceAnalyser) {
    throw new Error('Web Audio context unavailable');
  }

  const running = await ensureAudioContextRunning(ctx, 250);
  if (reqId !== speechRequestId) return false;
  if (!running) {
    throw new Error('Web Audio context remained suspended');
  }

  updateVoiceBusGain(0.02);

  const source = ctx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(voiceBusGain);
  activeVoiceSource = source;

  return await new Promise<boolean>((resolveEnded) => {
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
      if (!opts?.keepVoiceSlotOpen || !triggerPostHook) {
        releaseVoiceAudioSlot();
        if (reqId === speechRequestId) {
          setSpeechPlaybackState({ ...IDLE_SPEECH_PLAYBACK_STATE });
        }
      }
      onSpeechState?.({
        speaking: false,
        mouthOpen: 0,
        emotion: opts?.emotion,
        phase: 'idle',
      });

      if (triggerPostHook && onCompleteAfterVoice && reqId === speechRequestId) {
        pendingPostVoiceFrogTimer = window.setTimeout(() => {
          pendingPostVoiceFrogTimer = null;
          if (reqId === speechRequestId && !isVoiceActive) {
            onCompleteAfterVoice();
          }
        }, 65);
      }

      resolveEnded(triggerPostHook && reqId === speechRequestId);
    };

    const cancelCleanup = () => finishPlayback(false);
    activeSpeechCleanup = cancelCleanup;
    source.onended = () => finishPlayback(true);

    if (onSpeechState && voiceAnalyser) {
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
        onSpeechState({
          speaking: true,
          mouthOpen: smoothMouth,
          emotion: opts?.emotion,
          phase: opts?.phase ?? 'feedback',
        });
        activeMouthRaf = window.requestAnimationFrame(tickLipSync);
      };

      onSpeechState({
        speaking: true,
        mouthOpen: 0.45,
        emotion: opts?.emotion,
        phase: opts?.phase ?? 'feedback',
      });
      activeMouthRaf = window.requestAnimationFrame(tickLipSync);
    }

    if (reqId === speechRequestId) {
      setSpeechPlaybackState({
        ...speechPlaybackState,
        status: 'playing',
      });
    }

    source.start(0);

    if (opts?.diag) {
      const totalMs = nowPerfMs() - opts.diag.clickT0;
      const tier = opts.cacheTierOverride ?? opts.diag.timings.cacheTier;
      recordAudioPlaybackMetric({
        text: opts.diag.text,
        language: opts.diag.language,
        kind: opts.diag.kind,
        url: opts.diag.timings.url,
        cacheTier: tier,
        cacheHit: tier === 'decoded-memory' || opts.diag.timings.cacheHit,
        playbackPath: opts.playbackPath ?? 'webaudio',
        vexylCalled: false,
        fileSizeBytes: opts.diag.timings.fileSizeBytes,
        manifestLookupMs: opts.diag.timings.manifestLookupMs,
        urlRetrievalMs: opts.diag.timings.urlRetrievalMs,
        serverResponseMs: opts.diag.timings.serverResponseMs,
        downloadMs: opts.diag.timings.downloadMs,
        decodeMs: opts.decodeMs ?? 0,
        playbackStartMs: totalMs,
        totalClickToAudioMs: totalMs,
        status: 'played',
        serverTimingHeader: opts.diag.timings.serverTimingHeader,
      });
    }

    const maxMs = Math.max(1200, Math.ceil(audioBuffer.duration * 1000) + 500);
    activeSpeechSafetyTimer = window.setTimeout(() => {
      finishPlayback(true);
    }, maxMs);
  });
}

/**
 * Streams a long uncached static audio URL via a single reusable HTMLAudioElement with HTTP Range (206)
 * support so playback begins immediately on first buffered bytes without waiting for full file decode,
 * while warming the persistent CacheStorage in the background for instant < 2ms repeat playback.
 */
async function playStreamedStaticUrl(
  url: string,
  reqId: number,
  diag: PlaybackDiagContext,
): Promise<boolean> {
  if (reqId !== speechRequestId || audioMix.voiceMuted || audioMix.voiceVolume <= 0) {
    return false;
  }
  const el = getOrCreateReusableStreamAudio();
  if (!el) return false;

  const tStreamReq0 = nowPerfMs();
  let tFirstReady = 0;

  return await new Promise<boolean>((resolveStream) => {
    let finished = false;
    let started = false;

    const finish = (completedNaturally: boolean) => {
      if (finished) return;
      finished = true;
      if (activeSpeechSafetyTimer !== null) {
        window.clearTimeout(activeSpeechSafetyTimer);
        activeSpeechSafetyTimer = null;
      }
      stopReusableStreamAudio();
      if (activeSpeechCleanup === cancelCleanup) {
        activeSpeechCleanup = null;
      }
      releaseVoiceAudioSlot();
      if (reqId === speechRequestId) {
        setSpeechPlaybackState({ ...IDLE_SPEECH_PLAYBACK_STATE });
      }
      resolveStream(completedNaturally && reqId === speechRequestId);
    };

    const cancelCleanup = () => finish(false);
    activeSpeechCleanup = cancelCleanup;

    el.volume = Math.max(0.05, Math.min(1, audioMix.voiceVolume));
    el.oncanplay = () => {
      if (!tFirstReady) tFirstReady = nowPerfMs();
    };
    el.onplaying = () => {
      if (started || finished || reqId !== speechRequestId) return;
      started = true;
      const tPlay = nowPerfMs();
      setSpeechPlaybackState({
        ...speechPlaybackState,
        status: 'playing',
      });
      const totalMs = tPlay - diag.clickT0;
      const ttfbApprox = tFirstReady > 0 ? tFirstReady - tStreamReq0 : tPlay - tStreamReq0;
      recordAudioPlaybackMetric({
        text: diag.text,
        language: diag.language,
        kind: diag.kind,
        url,
        cacheTier: 'network-stream',
        cacheHit: false,
        playbackPath: 'html5-stream',
        vexylCalled: false,
        fileSizeBytes: diag.timings.fileSizeBytes,
        manifestLookupMs: diag.timings.manifestLookupMs,
        urlRetrievalMs: diag.timings.urlRetrievalMs,
        serverResponseMs: ttfbApprox,
        downloadMs: Math.max(0, tPlay - (tFirstReady || tStreamReq0)),
        decodeMs: 0,
        playbackStartMs: totalMs,
        totalClickToAudioMs: totalMs,
        status: 'played',
        serverTimingHeader: null,
      });
      // Warm into memory + CacheStorage in the background so the 2nd click is < 2ms!
      warmStaticUrlInBackground(url);
    };
    el.onended = () => finish(true);
    el.onerror = () => finish(false);

    el.src = url;
    el.play().catch(() => finish(false));

    activeSpeechSafetyTimer = window.setTimeout(() => {
      finish(true);
    }, 30_000);
  });
}

async function playWavViaHtmlAudioElement(
  wavArrayBuffer: ArrayBuffer,
  reqId: number,
  onSpeechState?: (state: CompanionSpeechState) => void,
  onCompleteAfterVoice?: () => void,
  opts?: {
    keepVoiceSlotOpen?: boolean;
    emotion?: FrogFeedbackEmotion;
    phase?: 'answer' | 'feedback';
    diag?: PlaybackDiagContext;
  },
): Promise<boolean> {
  if (reqId !== speechRequestId || audioMix.voiceMuted || audioMix.voiceVolume <= 0) {
    return false;
  }
  const blob = new Blob([wavArrayBuffer], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  const el = getOrCreateReusableStreamAudio() ?? new Audio();
  el.volume = Math.max(0.05, Math.min(1, audioMix.voiceVolume));

  return await new Promise<boolean>((resolve) => {
    let done = false;
    const cleanup = (completedNaturally: boolean) => {
      if (done) return;
      done = true;
      if (activeSpeechSafetyTimer !== null) {
        window.clearTimeout(activeSpeechSafetyTimer);
        activeSpeechSafetyTimer = null;
      }
      if (activeMouthTimer !== null) {
        window.clearInterval(activeMouthTimer);
        activeMouthTimer = null;
      }
      stopReusableStreamAudio();
      URL.revokeObjectURL(url);
      if (activeSpeechCleanup === cancelCleanup) activeSpeechCleanup = null;
      if (!opts?.keepVoiceSlotOpen || !completedNaturally) {
        releaseVoiceAudioSlot();
        if (reqId === speechRequestId) {
          setSpeechPlaybackState({ ...IDLE_SPEECH_PLAYBACK_STATE });
        }
      }
      onSpeechState?.({
        speaking: false,
        mouthOpen: 0,
        emotion: opts?.emotion,
        phase: 'idle',
      });
      if (completedNaturally && onCompleteAfterVoice && reqId === speechRequestId) {
        pendingPostVoiceFrogTimer = window.setTimeout(() => {
          pendingPostVoiceFrogTimer = null;
          if (reqId === speechRequestId && !isVoiceActive) {
            onCompleteAfterVoice();
          }
        }, 65);
      }
      resolve(completedNaturally && reqId === speechRequestId);
    };
    const cancelCleanup = () => cleanup(false);
    activeSpeechCleanup = cancelCleanup;

    el.onplaying = () => {
      if (done || reqId !== speechRequestId) return;
      setSpeechPlaybackState({ ...speechPlaybackState, status: 'playing' });
      if (onSpeechState) {
        let phase = 0;
        onSpeechState({
          speaking: true,
          mouthOpen: 0.55,
          emotion: opts?.emotion,
          phase: opts?.phase ?? 'feedback',
        });
        activeMouthTimer = window.setInterval(() => {
          if (done || reqId !== speechRequestId) return;
          phase += 1;
          onSpeechState({
            speaking: true,
            mouthOpen: 0.25 + (phase % 3) * 0.22,
            emotion: opts?.emotion,
            phase: opts?.phase ?? 'feedback',
          });
        }, 90);
      }
      if (opts?.diag) {
        const totalMs = nowPerfMs() - opts.diag.clickT0;
        recordAudioPlaybackMetric({
          text: opts.diag.text,
          language: opts.diag.language,
          kind: opts.diag.kind,
          url: opts.diag.timings.url,
          cacheTier: opts.diag.timings.cacheTier,
          cacheHit: opts.diag.timings.cacheHit,
          playbackPath: 'html5-stream',
          vexylCalled: false,
          fileSizeBytes: opts.diag.timings.fileSizeBytes,
          manifestLookupMs: opts.diag.timings.manifestLookupMs,
          urlRetrievalMs: opts.diag.timings.urlRetrievalMs,
          serverResponseMs: opts.diag.timings.serverResponseMs,
          downloadMs: opts.diag.timings.downloadMs,
          decodeMs: 0,
          playbackStartMs: totalMs,
          totalClickToAudioMs: totalMs,
          status: 'played',
          serverTimingHeader: opts.diag.timings.serverTimingHeader,
        });
      }
    };
    el.onended = () => cleanup(true);
    el.onerror = () => cleanup(false);

    el.src = url;
    el.play().catch((err) => {
      console.warn('[ShabdaFun Audio] HTMLAudioElement fallback play blocked/failed:', err);
      cleanup(false);
    });

    activeSpeechSafetyTimer = window.setTimeout(() => {
      cleanup(true);
    }, 20_000);
  });
}

async function playStudioWavBuffer(
  wavArrayBuffer: ArrayBuffer,
  reqId: number,
  onSpeechState?: (state: CompanionSpeechState) => void,
  onCompleteAfterVoice?: () => void,
  opts?: {
    keepVoiceSlotOpen?: boolean;
    emotion?: FrogFeedbackEmotion;
    phase?: 'answer' | 'feedback';
    cacheKey?: string;
    diag?: PlaybackDiagContext;
  },
): Promise<boolean> {
  if (reqId !== speechRequestId || audioMix.voiceMuted || audioMix.voiceVolume <= 0) {
    return false;
  }

  const ctx = ensureAudioGraph();
  const webAudioReady = ctx && voiceBusGain && voiceAnalyser
    ? await ensureAudioContextRunning(ctx, 250)
    : false;
  if (reqId !== speechRequestId) return false;

  if (!ctx || !webAudioReady) {
    return playWavViaHtmlAudioElement(wavArrayBuffer, reqId, onSpeechState, onCompleteAfterVoice, opts);
  }

  // L0 Check: Already decoded AudioBuffer in RAM -> 0ms decode!
  if (opts?.cacheKey) {
    const decodedHit = getDecodedVoiceCached(opts.cacheKey);
    if (decodedHit) {
      try {
        return await playDecodedAudioBuffer(decodedHit, reqId, onSpeechState, onCompleteAfterVoice, {
          keepVoiceSlotOpen: opts.keepVoiceSlotOpen,
          emotion: opts.emotion,
          phase: opts.phase,
          diag: opts.diag,
          decodeMs: 0,
          playbackPath: 'decoded-webaudio',
          cacheTierOverride: 'decoded-memory',
        });
      } catch {
        return playWavViaHtmlAudioElement(wavArrayBuffer, reqId, onSpeechState, onCompleteAfterVoice, opts);
      }
    }
  }

  // Clone the ArrayBuffer because decodeAudioData detaches its input buffer.
  // Cache the resulting AudioBuffer in L0 LRU so all repeat clicks have 0ms decode time!
  const tDecode0 = nowPerfMs();
  let audioBuffer: AudioBuffer;
  try {
    audioBuffer = await ctx.decodeAudioData(wavArrayBuffer.slice(0));
  } catch {
    return playWavViaHtmlAudioElement(wavArrayBuffer, reqId, onSpeechState, onCompleteAfterVoice, opts);
  }
  const decodeMs = nowPerfMs() - tDecode0;
  if (opts?.cacheKey) {
    setDecodedVoiceCached(opts.cacheKey, audioBuffer);
  }
  if (reqId !== speechRequestId) return false;

  try {
    return await playDecodedAudioBuffer(audioBuffer, reqId, onSpeechState, onCompleteAfterVoice, {
      keepVoiceSlotOpen: opts?.keepVoiceSlotOpen,
      emotion: opts?.emotion,
      phase: opts?.phase,
      diag: opts?.diag,
      decodeMs,
      playbackPath: 'webaudio',
    });
  } catch {
    return playWavViaHtmlAudioElement(wavArrayBuffer, reqId, onSpeechState, onCompleteAfterVoice, opts);
  }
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
  if (waitForSfx && remainingSfxMs > 0) {
    pendingVoiceTimer = window.setTimeout(() => {
      pendingVoiceTimer = null;
      if (reqId !== speechRequestId) return;
      runSpeech(reqId);
    }, 35);
  } else {
    runSpeech(reqId);
  }
}

/**
 * Speaks the frog companion's intelligent, randomized Sanskrit voice response exclusively using
 * ShabdaFun's permanent server-stored VEXYL_TTS (Aryan) audio library, with ZERO overlap:
 *
 * - Correct answer:
 *     1. Clearly speaks the actual correct Sanskrit answer FIRST (if provided, never modified)
 *     2. Natural 130ms breath pause
 *     3. Speaks a naturally varied praise expression ("उत्तमम्!" default, or "सुन्दरम्!" / "अत्युत्तमम्!")
 *     4. Plays happy frog croak cleanly AFTER speech finishes
 *
 * - Wrong answer:
 *     1. Selects context-appropriate weighted Sanskrit response ("पुनः प्रयत्नं करोतु।", "न न न!", or "न!")
 *     2. Speaks the response with synchronized lip-sync & frog head-shake emotion
 *     3. Plays gentle frog croak cleanly AFTER speech finishes
 *
 * Returns the selected expression & formatted spoken line immediately so UI banners stay in sync.
 */
export function speakCompanionFeedback(
  kind: 'correct' | 'wrong',
  onSpeechState?: (state: CompanionSpeechState) => void,
  options?: CompanionFeedbackOptions,
): CompanionFeedbackSelection {
  const expression: FrogFeedbackExpression =
    options?.explicitExpression ??
    (kind === 'correct'
      ? sharedFrogFeedbackRandomizer.pickCorrectPraise({
          context: options?.context,
          ageGroup: options?.ageGroup,
        })
      : sharedFrogFeedbackRandomizer.pickWrongResponse({
          context: options?.context,
          ageGroup: options?.ageGroup,
        }));

  const cleanAnswer =
    kind === 'correct' && options?.correctAnswerText
      ? options.correctAnswerText
          .normalize('NFC')
          .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
          .trim()
      : '';

  const spokenLine =
    kind === 'correct'
      ? formatCorrectAnswerWithPraise(cleanAnswer, expression)
      : expression.text;

  const selection: CompanionFeedbackSelection = {
    expression,
    spokenLine,
    emotion: expression.emotion,
  };

  const postVoiceFrogCroak = () => {
    if (kind === 'correct') {
      playFrogAsset('happy', 0.86, false);
    } else {
      playFrogAsset('gentle', 0.78, false);
    }
    options?.onSequenceComplete?.();
  };

  // If voice is muted, still play the realistic frog croak (if frog SFX isn't muted)
  if (audioMix.voiceMuted || audioMix.voiceVolume <= 0 || typeof window === 'undefined') {
    onSpeechState?.({ speaking: false, mouthOpen: 0, emotion: expression.emotion, phase: 'idle' });
    postVoiceFrogCroak();
    return selection;
  }

  const clickT0 = nowPerfMs();
  const voice = studioVoiceStyle;
  const answerKind: SanskritSpeechKind =
    options?.correctAnswerKind ??
    (/\s|[।॥?!]/.test(cleanAnswer) ? 'sentence' : 'sanskrit');

  // Check if the answer clip is stored so frog praise NEVER waits for an ungenerated answer
  const shouldAttemptAnswer =
    Boolean(cleanAnswer) &&
    (!isAudioManifestReady() ||
      hasStoredAudioInManifest({
        text: cleanAnswer,
        kind: answerKind,
        language: 'sa',
        itemKey: options?.correctAnswerItemKey,
      }));

  const answerClipPromise = shouldAttemptAnswer
    ? fetchStudioWavWithTimings(cleanAnswer, answerKind, voice, 'sa', options?.correctAnswerItemKey)
    : Promise.resolve({ clip: null, outcome: null });
  const feedbackClipPromise = fetchStudioWavWithTimings(
    expression.text,
    expression.ttsKind,
    voice,
    expression.languageCode,
  );

  scheduleNonOverlappingVoice(true, (reqId) => {
    const finishFallback = () => {
      if (reqId !== speechRequestId) return;
      releaseVoiceAudioSlot();
      onSpeechState?.({ speaking: false, mouthOpen: 0, emotion: expression.emotion, phase: 'idle' });
      postVoiceFrogCroak();
    };

    void (async () => {
      try {
        const [answerRes, feedbackRes] = await Promise.all([answerClipPromise, feedbackClipPromise]);
        if (reqId !== speechRequestId) return;

        const answerClip = answerRes.clip;
        const feedbackClip = feedbackRes.clip;

        // Step 1 (Correct answers): Speak the actual correct Sanskrit answer FIRST if stored
        if (answerClip) {
          const hasFollowUp = Boolean(feedbackClip);
          const completedAnswer = await playStudioWavBuffer(
            answerClip.buffer,
            reqId,
            onSpeechState,
            hasFollowUp ? undefined : postVoiceFrogCroak,
            {
              keepVoiceSlotOpen: hasFollowUp,
              emotion: expression.emotion,
              phase: 'answer',
              cacheKey: answerClip.publicUrl,
              diag: {
                clickT0,
                text: cleanAnswer,
                language: 'sa',
                kind: answerKind,
                timings: answerClip.timings,
              },
            },
          );
          if (!completedAnswer || reqId !== speechRequestId) return;
          if (!hasFollowUp) return;

          // Brief natural 130ms breath pause between correct answer and praise
          await new Promise<void>((resolvePause) => {
            const t = window.setTimeout(resolvePause, 130);
            const prevCleanup = activeSpeechCleanup;
            activeSpeechCleanup = () => {
              window.clearTimeout(t);
              prevCleanup?.();
              resolvePause();
            };
          });
          if (reqId !== speechRequestId) {
            releaseVoiceAudioSlot();
            return;
          }
        }

        // Step 2: Speak the selected praise or wrong-answer expression cleanly from L0/L1 cache
        if (feedbackClip) {
          await playStudioWavBuffer(
            feedbackClip.buffer,
            reqId,
            onSpeechState,
            postVoiceFrogCroak,
            {
              keepVoiceSlotOpen: false,
              emotion: expression.emotion,
              phase: 'feedback',
              cacheKey: feedbackClip.publicUrl,
              diag: {
                clickT0: answerClip ? nowPerfMs() : clickT0,
                text: expression.text,
                language: expression.languageCode,
                kind: expression.ttsKind,
                timings: feedbackClip.timings,
              },
            },
          );
          return;
        }

        finishFallback();
      } catch {
        finishFallback();
      }
    })();
  });

  return selection;
}

/**
 * Developer helper to preview any specific frog feedback expression (optionally preceded by a sample correct answer).
 */
export function previewFrogFeedbackExpression(
  expressionId: string,
  correctAnswerSample?: string,
  onSpeechState?: (state: CompanionSpeechState) => void,
): CompanionFeedbackSelection | null {
  const expr = ALL_FROG_FEEDBACK_EXPRESSIONS.find((e) => e.id === expressionId);
  if (!expr) return null;
  return speakCompanionFeedback(expr.outcome, onSpeechState, {
    explicitExpression: expr,
    correctAnswerText: expr.outcome === 'correct' ? correctAnswerSample : undefined,
  });
}

const STREAM_SIZE_THRESHOLD_BYTES = 160_000;

/**
 * Unified ultra-fast playback pipeline for Sanskrit words/sentences & instructions:
 * - Immediate synchronous visual loading/playing state on click (0ms UI latency)
 * - L0 Decoded AudioBuffer cache hit -> plays on the exact click tick (< 2ms total!)
 * - L1 Raw RAM / L2 Browser CacheStorage -> decodes once & caches in L0
 * - Uncached long sentences/shlokas -> Range-streams via single reusable <audio> element + warms CacheStorage
 * - Strictly ZERO live TTS / VEXYL calls on normal learner clicks
 * - Aborts prior in-flight download & stops prior audio before starting new clip
 */
function playStoredSpeechFast(params: {
  cleanText: string;
  kind: TtsKind;
  language: SpeechLanguage;
  controlId?: string;
  audioItemKey?: string;
  forceAiSource?: boolean;
}): void {
  const clickT0 = nowPerfMs();

  // Immediately provide visual loading state synchronously on the user's click event
  setSpeechPlaybackState({
    status: 'loading',
    activeText: params.cleanText,
    activeControlId: params.controlId ?? null,
    language: params.language,
  });

  scheduleNonOverlappingVoice(false, (reqId) => {
    const finishSilently = () => {
      if (reqId === speechRequestId) {
        releaseVoiceAudioSlot();
        setSpeechPlaybackState({ ...IDLE_SPEECH_PLAYBACK_STATE });
      }
    };

    // Fast synchronous L0 / manifest check (< 0.05ms when manifest is loaded)
    if (isAudioManifestReady()) {
      const tLookup0 = nowPerfMs();
      const fastHit = lookupStoredAudioMetaFast({
        text: params.cleanText,
        kind: params.kind,
        language: params.language,
        itemKey: params.audioItemKey,
        forceAiSource: params.forceAiSource,
      });
      const lookupMs = nowPerfMs() - tLookup0;

      if (fastHit) {
        const decodedHit = getDecodedVoiceCached(fastHit.url);
        if (decodedHit) {
          void playDecodedAudioBuffer(decodedHit, reqId, undefined, undefined, {
            decodeMs: 0,
            playbackPath: 'decoded-webaudio',
            cacheTierOverride: 'decoded-memory',
            diag: {
              clickT0,
              text: params.cleanText,
              language: params.language,
              kind: params.kind,
              timings: {
                manifestLookupMs: 0,
                urlRetrievalMs: lookupMs,
                serverResponseMs: 0,
                downloadMs: 0,
                cacheTier: 'decoded-memory',
                cacheHit: true,
                vexylCalled: false,
                fileSizeBytes: fastHit.fileSizeBytes ?? 0,
                serverTimingHeader: null,
                url: fastHit.url,
              },
            },
          }).catch(() => {
            if (reqId !== speechRequestId) return;
            const rawCached = getMemoryCachedAudio(fastHit.url);
            if (rawCached) {
              void playWavViaHtmlAudioElement(rawCached, reqId).catch(() => finishSilently());
            } else {
              finishSilently();
            }
          });
          return;
        }

        // For uncached long sentences/shlokas not in RAM yet, stream immediately via reusable <audio> + Range 206,
        // falling back cleanly to fetch + decode if streaming fails
        const isLongSentence =
          (fastHit.fileSizeBytes ?? 0) >= STREAM_SIZE_THRESHOLD_BYTES ||
          params.kind === 'shloka' ||
          params.kind === 'subhashita' ||
          (params.kind === 'sentence' && params.cleanText.length >= 28);
        if (isLongSentence && !getMemoryCachedAudio(fastHit.url)) {
          void playStreamedStaticUrl(fastHit.url, reqId, {
            clickT0,
            text: params.cleanText,
            language: params.language,
            kind: params.kind,
            timings: {
              manifestLookupMs: 0,
              urlRetrievalMs: lookupMs,
              serverResponseMs: 0,
              downloadMs: 0,
              cacheTier: 'network-stream',
              cacheHit: false,
              vexylCalled: false,
              fileSizeBytes: fastHit.fileSizeBytes ?? 0,
              serverTimingHeader: null,
              url: fastHit.url,
            },
          })
            .then((ok) => {
              if (!ok && reqId === speechRequestId) {
                // Retry via standard fetch + Web Audio / Blob fallback if HTML5 stream failed
                void fetchStudioWavWithTimings(
                  params.cleanText,
                  params.kind,
                  studioVoiceStyle,
                  params.language,
                  params.audioItemKey,
                  params.forceAiSource,
                ).then(({ clip }) => {
                  if (!clip || reqId !== speechRequestId) {
                    finishSilently();
                    return;
                  }
                  enterVoiceAudioSlot();
                  return playStudioWavBuffer(clip.buffer, reqId, undefined, undefined, {
                    cacheKey: clip.publicUrl,
                  }).catch(() => finishSilently());
                });
              }
            })
            .catch(() => finishSilently());
          return;
        }
      }
    }

    const abortController = new AbortController();
    activeFetchAbort = abortController;

    fetchStudioWavWithTimings(
      params.cleanText,
      params.kind,
      studioVoiceStyle,
      params.language,
      params.audioItemKey,
      params.forceAiSource,
      abortController.signal,
    )
      .then(({ clip, outcome }) => {
        if (activeFetchAbort === abortController) {
          activeFetchAbort = null;
        }
        if (reqId !== speechRequestId) return;
        if (!clip) {
          if (!outcome.ok && !outcome.aborted) {
            recordAudioPlaybackMetric({
              text: params.cleanText,
              language: params.language,
              kind: params.kind,
              url: outcome.timings.url,
              cacheTier: 'missing',
              cacheHit: false,
              playbackPath: 'missing',
              vexylCalled: false,
              fileSizeBytes: 0,
              manifestLookupMs: outcome.timings.manifestLookupMs,
              urlRetrievalMs: outcome.timings.urlRetrievalMs,
              serverResponseMs: outcome.timings.serverResponseMs,
              downloadMs: outcome.timings.downloadMs,
              decodeMs: 0,
              playbackStartMs: nowPerfMs() - clickT0,
              totalClickToAudioMs: nowPerfMs() - clickT0,
              status: 'missing',
              serverTimingHeader: outcome.timings.serverTimingHeader,
            });
          }
          finishSilently();
          return;
        }
        return playStudioWavBuffer(clip.buffer, reqId, undefined, undefined, {
          cacheKey: clip.publicUrl,
          diag: {
            clickT0,
            text: params.cleanText,
            language: params.language,
            kind: params.kind,
            timings: clip.timings,
          },
        }).catch(() => {
          finishSilently();
        });
      })
      .catch(() => {
        if (activeFetchAbort === abortController) {
          activeFetchAbort = null;
        }
        finishSilently();
      });
  });
}

/**
 * Speaks authentic Sanskrit Devanagari text (vocabulary words, Pāṇini Sūtras, Ślokas,
 * Subhāṣitas, or sentences) strictly from ShabdaFun's pre-generated permanent audio library.
 * Never calls live TTS generation on click and never substitutes the browser reader.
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

  playStoredSpeechFast({
    cleanText,
    kind: effectiveKind,
    language: 'sa',
    controlId,
    audioItemKey,
    forceAiSource,
  });
}

export interface PreparedSanskritClue {
  text: string;
  wavBuffer: ArrayBuffer;
}

/**
 * Preflights and verifies that authentic Sanskrit clue audio (approved VEXYL Aryan voice or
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

  playStoredSpeechFast({
    cleanText,
    kind: 'instruction',
    language,
    controlId,
    audioItemKey,
    forceAiSource,
  });
}

export interface BenchmarkScenarioResult {
  scenario: string;
  text: string;
  cacheTier: AudioCacheTier;
  manifestLookupMs: number;
  serverResponseMs: number;
  downloadMs: number;
  decodeMs: number;
  totalClickToStartMs: number;
  fileSizeBytes: number;
  vexylCalled: boolean;
}

/**
 * Developer-only live browser benchmark measuring exact click-to-audio-start times across:
 * 1) Cold first playback, 2) Repeat playback (L0 decoded cache), 3) Different word, 4) Sanskrit sentence.
 * Runs silently on AudioContext decode + manifest fetch without calling VEXYL.
 */
export async function runDeveloperPlaybackBenchmark(): Promise<BenchmarkScenarioResult[]> {
  if (typeof window === 'undefined') return [];
  await ensureAudioManifestLoaded();
  const entries = listManifestPlayableEntries().filter(
    (e) => e.languageCode === 'sa' && e.kind !== 'sfx' && Boolean(e.publicUrl),
  );
  if (entries.length === 0) return [];

  const word1 =
    entries.find((e) => e.contentType === 'word' || e.kind === 'sanskrit') ?? entries[0];
  const word2 =
    entries.find((e) => e.id !== word1.id && (e.contentType === 'word' || e.kind === 'sanskrit')) ??
    entries[Math.min(1, entries.length - 1)];
  const sentence =
    entries.find(
      (e) => e.contentType === 'sentence' || e.contentType === 'question' || e.kind === 'sentence',
    ) ?? entries[entries.length - 1];

  const ctx = ensureAudioGraph();
  if (ctx && ctx.state === 'suspended') {
    await ctx.resume().catch(() => {});
  }

  const measureEntry = async (
    scenario: string,
    entry: (typeof entries)[number],
    forceColdMemory: boolean,
  ): Promise<BenchmarkScenarioResult> => {
    if (forceColdMemory) {
      decodedVoiceCache.delete(entry.publicUrl);
    }
    const tClick0 = nowPerfMs();
    const fastHit = lookupStoredAudioMetaFast({
      text: entry.sourceText,
      kind: entry.kind as TtsKind,
      language: entry.languageCode,
    });
    const decodedHit = fastHit ? getDecodedVoiceCached(fastHit.url) : null;
    if (fastHit && decodedHit) {
      const totalMs = Number((nowPerfMs() - tClick0).toFixed(2));
      recordAudioPlaybackMetric({
        text: `[Bench] ${entry.sourceText}`,
        language: entry.languageCode,
        kind: entry.kind,
        url: fastHit.url,
        cacheTier: 'decoded-memory',
        cacheHit: true,
        playbackPath: 'decoded-webaudio',
        vexylCalled: false,
        fileSizeBytes: fastHit.fileSizeBytes ?? 0,
        manifestLookupMs: 0,
        urlRetrievalMs: totalMs,
        serverResponseMs: 0,
        downloadMs: 0,
        decodeMs: 0,
        playbackStartMs: totalMs,
        totalClickToAudioMs: totalMs,
        status: 'played',
      });
      return {
        scenario,
        text: entry.sourceText,
        cacheTier: 'decoded-memory',
        manifestLookupMs: 0,
        serverResponseMs: 0,
        downloadMs: 0,
        decodeMs: 0,
        totalClickToStartMs: totalMs,
        fileSizeBytes: fastHit.fileSizeBytes ?? 0,
        vexylCalled: false,
      };
    }

    const res = await resolveStudioAudioBytes({
      text: entry.sourceText,
      kind: entry.kind as TtsKind,
      language: entry.languageCode,
    });
    let decodeMs = 0;
    if (res.ok && ctx) {
      const tDec0 = nowPerfMs();
      const decoded = await ctx.decodeAudioData(res.buffer.slice(0));
      decodeMs = nowPerfMs() - tDec0;
      if (res.publicUrl) {
        setDecodedVoiceCached(res.publicUrl, decoded);
      }
    }
    const totalMs = Number((nowPerfMs() - tClick0).toFixed(2));
    if (res.ok) {
      recordAudioPlaybackMetric({
        text: `[Bench] ${entry.sourceText}`,
        language: entry.languageCode,
        kind: entry.kind,
        url: res.publicUrl ?? null,
        cacheTier: res.timings.cacheTier,
        cacheHit: res.timings.cacheHit,
        playbackPath: 'webaudio',
        vexylCalled: false,
        fileSizeBytes: res.timings.fileSizeBytes,
        manifestLookupMs: res.timings.manifestLookupMs,
        urlRetrievalMs: res.timings.urlRetrievalMs,
        serverResponseMs: res.timings.serverResponseMs,
        downloadMs: res.timings.downloadMs,
        decodeMs,
        playbackStartMs: totalMs,
        totalClickToAudioMs: totalMs,
        status: 'played',
        serverTimingHeader: res.timings.serverTimingHeader,
      });
    }
    return {
      scenario,
      text: entry.sourceText,
      cacheTier: res.timings.cacheTier,
      manifestLookupMs: Number(res.timings.manifestLookupMs.toFixed(2)),
      serverResponseMs: Number(res.timings.serverResponseMs.toFixed(2)),
      downloadMs: Number(res.timings.downloadMs.toFixed(2)),
      decodeMs: Number(decodeMs.toFixed(2)),
      totalClickToStartMs: totalMs,
      fileSizeBytes: res.timings.fileSizeBytes,
      vexylCalled: false,
    };
  };

  const results: BenchmarkScenarioResult[] = [];
  results.push(await measureEntry('1st Playback (Word)', word1, true));
  results.push(await measureEntry('2nd Repeat (Same Word · L0)', word1, false));
  results.push(await measureEntry('Different Word', word2, true));
  results.push(await measureEntry('Sanskrit Sentence / Question', sentence, true));
  return results;
}
