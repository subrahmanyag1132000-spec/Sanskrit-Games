/**
 * Central Client Audio Asset Manager for ShabdaFun.
 *
 * Responsibilities:
 * 1. Locks all playback requests to ShabdaFun's originally approved voice (`Kore` / `gemini-3.8-flash-tts`).
 * 2. Clears any legacy `shabdafun_studio_voice_v1` localStorage override so no returning device stays stuck on `Zephyr`.
 * 3. Loads the public permanent audio manifest (`/api/audio/manifest`) so already-stored recordings play
 *    directly from permanent `/audio/<folder>/<file>` static URLs with zero `/api/tts` round-trips.
 * 4. Persists fetched audio across page refreshes using dual-tier caching:
 *    - Tier 1: In-memory LRU Map (instant replay)
 *    - Tier 2: Browser CacheStorage (`shabdafun-audio-library-v1`)
 * 5. Deduplicates concurrent requests for identical text/kind/language.
 * 6. Never falls back to browser `speechSynthesis`.
 */

export const APPROVED_CLIENT_VOICE_CONFIG = Object.freeze({
  providerId: 'gemini-free-tier' as const,
  providerDisplayName: 'Gemini Free-Tier TTS (sa-IN Verified)' as const,
  modelId: 'gemini-3.8-flash-tts' as const,
  voiceId: 'Kore' as const,
  sanskritLocale: 'sa-IN' as const,
  storageRoot: 'public/audio' as const,
  cacheName: 'shabdafun-audio-library-v1' as const,
});

export type ManagerSpeechLanguage = 'sa' | 'en' | 'kn' | 'hi';
export type ManagerTtsKind =
  | 'sanskrit'
  | 'sutra'
  | 'shloka'
  | 'subhashita'
  | 'sentence'
  | 'companion-correct'
  | 'companion-wrong'
  | 'instruction';

export interface ManifestAssetEntry {
  id: string;
  sourceText: string;
  languageCode: ManagerSpeechLanguage;
  kind: ManagerTtsKind | 'sfx';
  storageFolder: string;
  publicUrl: string;
  voiceName: string;
  modelId: string;
  audioVersion: number;
  approvalStatus: string;
  cacheKey: string;
}

interface PublicAudioManifestResponse {
  approvedVoice?: {
    providerId: string;
    modelId: string;
    voiceId: string;
  };
  totalCatalog: number;
  totalStored: number;
  freeGenerationAvailable: boolean;
  assets: ManifestAssetEntry[];
}

export type FetchAudioOutcome =
  | { ok: true; buffer: ArrayBuffer; source: 'memory' | 'cache-storage' | 'static-url' | 'api-tts'; publicUrl?: string }
  | { ok: false; pending: boolean };

const LEGACY_VOICE_STORAGE_KEY = 'shabdafun_studio_voice_v1';
const CACHE_NAME = APPROVED_CLIENT_VOICE_CONFIG.cacheName;
const MAX_MEMORY_ENTRIES = 220;

// Clear any stale `Zephyr` voice preference left in localStorage from earlier builds
if (typeof window !== 'undefined') {
  try {
    window.localStorage.removeItem(LEGACY_VOICE_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted iframes
  }
}

interface PublicDevVoiceManifestResponse {
  enabled?: boolean;
  overrides?: Array<{
    itemKey: string;
    sanskritText: string;
    publicUrl: string;
    mimeType: string;
    version: number;
    assetId: string;
    updatedAt: string;
  }>;
}

const memoryAudioCache = new Map<string, ArrayBuffer>();
const inFlightRequests = new Map<string, Promise<FetchAudioOutcome>>();
const manifestUrlByLookupKey = new Map<string, string>();
const devVoiceUrlByItemKey = new Map<string, string>();
const devVoiceUrlByNormalizedText = new Map<string, string>();
let manifestLoaded = false;
let manifestLoadPromise: Promise<void> | null = null;

function normalizeText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildAudioLookupKey(
  text: string,
  kind: ManagerTtsKind,
  language: ManagerSpeechLanguage,
): string {
  return `v3|${language}|${kind}|${APPROVED_CLIENT_VOICE_CONFIG.voiceId}|${normalizeText(text)}`;
}

function buildCacheStorageKey(lookupKey: string): string {
  return `https://shabdafun.local/audio-cache/${encodeURIComponent(lookupKey)}`;
}

export function isValidAudioBytes(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 64) return false;
  const v = new Uint8Array(buf, 0, Math.min(16, buf.byteLength));
  // WAV: RIFF....WAVE
  if (
    v[0] === 0x52 &&
    v[1] === 0x49 &&
    v[2] === 0x46 &&
    v[3] === 0x46 &&
    v[8] === 0x57 &&
    v[9] === 0x41 &&
    v[10] === 0x56 &&
    v[11] === 0x45
  ) {
    return true;
  }
  // MP3: ID3 tag or MPEG frame sync
  if ((v[0] === 0x49 && v[1] === 0x44 && v[2] === 0x33) || (v[0] === 0xff && (v[1] & 0xe0) === 0xe0)) {
    return true;
  }
  // OGG: OggS
  if (v[0] === 0x4f && v[1] === 0x67 && v[2] === 0x67 && v[3] === 0x53) {
    return true;
  }
  // WebM / Matroska EBML header (MediaRecorder default on Chrome / Android / Edge)
  if (v[0] === 0x1a && v[1] === 0x45 && v[2] === 0xdf && v[3] === 0xa3) {
    return true;
  }
  // M4A / MP4: ftyp
  if (v[4] === 0x66 && v[5] === 0x74 && v[6] === 0x79 && v[7] === 0x70) {
    return true;
  }
  return false;
}

function getMemoryCached(key: string): ArrayBuffer | null {
  const hit = memoryAudioCache.get(key);
  if (!hit) return null;
  memoryAudioCache.delete(key);
  memoryAudioCache.set(key, hit);
  return hit;
}

function setMemoryCached(key: string, buf: ArrayBuffer): void {
  if (memoryAudioCache.has(key)) {
    memoryAudioCache.delete(key);
  } else if (memoryAudioCache.size >= MAX_MEMORY_ENTRIES) {
    const oldest = memoryAudioCache.keys().next().value;
    if (oldest !== undefined) memoryAudioCache.delete(oldest);
  }
  memoryAudioCache.set(key, buf);
}

async function readFromBrowserCache(cacheUrl: string): Promise<ArrayBuffer | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(CACHE_NAME);
    const match = await cache.match(cacheUrl);
    if (!match) return null;
    const buf = await match.arrayBuffer();
    return isValidAudioBytes(buf) ? buf : null;
  } catch {
    return null;
  }
}

async function writeToBrowserCache(cacheUrl: string, buf: ArrayBuffer, mimeType = 'audio/wav'): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(CACHE_NAME);
    const resp = new Response(buf.slice(0), {
      headers: {
        'Content-Type': mimeType,
        'Cache-Control': 'public, max-age=604800',
      },
    });
    await cache.put(cacheUrl, resp);
  } catch {
    // Ignore CacheStorage quota or private-browsing restrictions
  }
}

/**
 * Loads the server's public permanent audio manifest once so any already-stored recording
 * plays straight from `/audio/<folder>/<file>` with zero `/api/tts` requests.
 */
export function ensureAudioManifestLoaded(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (manifestLoaded) return Promise.resolve();
  if (manifestLoadPromise) return manifestLoadPromise;

  manifestLoadPromise = (async () => {
    try {
      const [aiRes, devRes] = await Promise.allSettled([
        fetch('/api/audio/manifest', { cache: 'no-cache' }),
        fetch('/api/audio/dev-manifest', { cache: 'no-cache' }),
      ]);

      if (aiRes.status === 'fulfilled' && aiRes.value.ok) {
        const data = (await aiRes.value.json()) as PublicAudioManifestResponse;
        if (Array.isArray(data.assets)) {
          manifestUrlByLookupKey.clear();
          for (const entry of data.assets) {
            if (!entry.publicUrl || entry.kind === 'sfx') continue;
            const key = buildAudioLookupKey(
              entry.sourceText,
              entry.kind as ManagerTtsKind,
              entry.languageCode,
            );
            manifestUrlByLookupKey.set(key, entry.publicUrl);
          }
        }
      }

      if (devRes.status === 'fulfilled' && devRes.value.ok) {
        const devData = (await devRes.value.json()) as PublicDevVoiceManifestResponse;
        applyDevVoiceManifestData(devData);
      }

      manifestLoaded = true;
    } catch {
      // Non-fatal: individual lookups will fall back to /api/tts
    } finally {
      manifestLoadPromise = null;
    }
  })();

  return manifestLoadPromise;
}

function applyDevVoiceManifestData(devData: PublicDevVoiceManifestResponse): void {
  devVoiceUrlByItemKey.clear();
  devVoiceUrlByNormalizedText.clear();
  if (devData.enabled !== false && Array.isArray(devData.overrides)) {
    for (const ov of devData.overrides) {
      if (!ov.publicUrl || !ov.itemKey) continue;
      devVoiceUrlByItemKey.set(ov.itemKey, ov.publicUrl);
      // Contextual per-item overrides (`ctx_*`) and Abhyasa items stay strictly isolated to their exact itemKey
      const isStrictlyIsolated =
        ov.assetId?.startsWith('ctx_') || ov.itemKey.startsWith('abhyasa:');
      if (!isStrictlyIsolated && ov.sanskritText) {
        const norm = normalizeText(ov.sanskritText);
        if (norm) devVoiceUrlByNormalizedText.set(norm, ov.publicUrl);
      }
    }
  }
}

/**
 * Immediately refreshes developer & contextual audio overrides without discarding cached approved AI Kore audio.
 */
export async function refreshDevVoiceManifest(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const res = await fetch('/api/audio/dev-manifest', { cache: 'no-store' });
    if (!res.ok) return;
    const devData = (await res.json()) as PublicDevVoiceManifestResponse;
    applyDevVoiceManifestData(devData);
  } catch {
    // Non-fatal
  }
}

/**
 * Fetches a static permanent audio file (e.g. `/audio/frog-feedback/...` or `/audio/sound-effects/...`)
 * with L1 memory + L2 Browser CacheStorage persistence and optional fallback URL.
 */
export async function fetchPermanentStaticAudio(
  primaryUrl: string,
  fallbackUrl?: string,
): Promise<ArrayBuffer | null> {
  const memHit = getMemoryCached(primaryUrl);
  if (memHit) return memHit;

  const cacheHit = await readFromBrowserCache(primaryUrl);
  if (cacheHit) {
    setMemoryCached(primaryUrl, cacheHit);
    return cacheHit;
  }

  const urlsToTry = fallbackUrl && fallbackUrl !== primaryUrl ? [primaryUrl, fallbackUrl] : [primaryUrl];
  for (const url of urlsToTry) {
    try {
      const res = await fetch(url, { cache: 'force-cache' });
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      if (!isValidAudioBytes(buf)) continue;
      const mime = res.headers.get('content-type') || 'audio/wav';
      setMemoryCached(primaryUrl, buf);
      void writeToBrowserCache(primaryUrl, buf, mime);
      return buf;
    } catch {
      // Try next URL
    }
  }
  return null;
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Resolves any Sanskrit word, sentence, sutra, shloka, instruction, or companion clip
 * strictly using ShabdaFun's approved `Kore` voice with permanent storage & browser caching.
 */
export async function resolveStudioAudioBytes(params: {
  text: string;
  kind: ManagerTtsKind;
  language: ManagerSpeechLanguage;
  itemKey?: string;
  forceAiSource?: boolean;
}): Promise<FetchAudioOutcome> {
  const normalized = normalizeText(params.text);
  if (!normalized) return { ok: false, pending: false };

  // Priority 0: Per-item published Developer Voice Recording (when explicitly approved, published & set to "My Recorded Voice")
  if (!params.forceAiSource) {
    await ensureAudioManifestLoaded();
    const devOverrideUrl =
      (params.itemKey ? devVoiceUrlByItemKey.get(params.itemKey) : undefined) ??
      (!params.itemKey ? devVoiceUrlByNormalizedText.get(normalized) : undefined);

    if (devOverrideUrl) {
      const devBuf = await fetchPermanentStaticAudio(devOverrideUrl);
      if (devBuf) {
        return { ok: true, buffer: devBuf, source: 'static-url', publicUrl: devOverrideUrl };
      }
    }
  }

  // Priority 1 zero-API fast path for pre-generated approved companion recordings
  if (params.kind === 'companion-correct') {
    const clip = await fetchPermanentStaticAudio(
      '/audio/frog-feedback/companion-correct-kore.wav',
      '/audio/companion-correct-kore.wav',
    );
    if (clip) return { ok: true, buffer: clip, source: 'static-url', publicUrl: '/audio/frog-feedback/companion-correct-kore.wav' };
  }
  if (params.kind === 'companion-wrong') {
    const clip = await fetchPermanentStaticAudio(
      '/audio/frog-feedback/companion-wrong-kore.wav',
      '/audio/companion-wrong-kore.wav',
    );
    if (clip) return { ok: true, buffer: clip, source: 'static-url', publicUrl: '/audio/frog-feedback/companion-wrong-kore.wav' };
  }

  const lookupKey = buildAudioLookupKey(normalized, params.kind, params.language);

  // Tier 1: In-memory LRU cache (instant, 0 network)
  const memHit = getMemoryCached(lookupKey);
  if (memHit) {
    return { ok: true, buffer: memHit, source: 'memory' };
  }

  // Deduplicate concurrent requests for the exact same audio asset
  const existing = inFlightRequests.get(lookupKey);
  if (existing) return existing;

  const job = (async (): Promise<FetchAudioOutcome> => {
    const cacheStorageKey = buildCacheStorageKey(lookupKey);

    // Tier 2: Persistent Browser CacheStorage (instant across refreshes, 0 network)
    const browserCached = await readFromBrowserCache(cacheStorageKey);
    if (browserCached) {
      setMemoryCached(lookupKey, browserCached);
      return { ok: true, buffer: browserCached, source: 'cache-storage' };
    }

    // Tier 3: Direct permanent static file via public manifest (0 `/api/tts` calls)
    await ensureAudioManifestLoaded();
    const manifestUrl = manifestUrlByLookupKey.get(lookupKey);
    if (manifestUrl) {
      const staticBuf = await fetchPermanentStaticAudio(manifestUrl);
      if (staticBuf) {
        setMemoryCached(lookupKey, staticBuf);
        void writeToBrowserCache(cacheStorageKey, staticBuf, 'audio/wav');
        return { ok: true, buffer: staticBuf, source: 'static-url', publicUrl: manifestUrl };
      }
    }

    // Tier 4: Server cache-first `/api/tts` (strictly locked to approved voice `Kore`)
    const retryDelaysMs = [0, 650, 1400];
    for (let attempt = 0; attempt < retryDelaysMs.length; attempt += 1) {
      if (retryDelaysMs[attempt] > 0) {
        await sleepMs(retryDelaysMs[attempt]);
      }

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: normalized,
            kind: params.kind,
            voice: APPROVED_CLIENT_VOICE_CONFIG.voiceId,
            language: params.language,
          }),
        });

        const contentType = (res.headers.get('content-type') || '').toLowerCase();

        if (res.status === 202) {
          return { ok: false, pending: true };
        }

        if (!res.ok) {
          if (res.status === 429 || (res.status >= 400 && res.status < 500)) {
            return { ok: false, pending: true };
          }
          continue;
        }

        const arrayBuffer = await res.arrayBuffer();
        const isAudio = contentType.includes('audio/') || isValidAudioBytes(arrayBuffer);
        if (isAudio && arrayBuffer.byteLength >= 64) {
          const publicUrl = res.headers.get('x-tts-public-url') || undefined;
          if (publicUrl) {
            manifestUrlByLookupKey.set(lookupKey, publicUrl);
          }
          setMemoryCached(lookupKey, arrayBuffer);
          void writeToBrowserCache(cacheStorageKey, arrayBuffer, contentType || 'audio/wav');
          return { ok: true, buffer: arrayBuffer, source: 'api-tts', publicUrl };
        }
      } catch {
        // Retry briefly on transient network hiccups
      }
    }

    return { ok: false, pending: true };
  })();

  inFlightRequests.set(lookupKey, job);
  try {
    return await job;
  } finally {
    inFlightRequests.delete(lookupKey);
  }
}

/**
 * Clears L1 memory cache, public manifest index, and persistent browser CacheStorage
 * (called after admin uploads, approves, rejects, or regenerates an asset).
 */
export function clearManagedAudioCaches(): void {
  memoryAudioCache.clear();
  manifestUrlByLookupKey.clear();
  devVoiceUrlByItemKey.clear();
  devVoiceUrlByNormalizedText.clear();
  manifestLoaded = false;
  if (typeof window !== 'undefined' && 'caches' in window) {
    void window.caches.delete(CACHE_NAME).catch(() => {});
  }
}
