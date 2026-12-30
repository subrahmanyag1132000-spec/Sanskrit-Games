/**
 * Central Client Audio Asset Manager for ShabdaFun.
 *
 * Optimized for near-instant playback (< 5ms cached, single direct static fetch uncached):
 * 1. Eagerly loads the compact public permanent audio manifest (`/api/audio/manifest`) at startup.
 * 2. Resolves stored recordings directly via O(1) in-memory Map lookup -> L1 RAM -> L2 CacheStorage ->
 *    permanent `/shabdafun-audio/<bucket>/<file>` or `/audio/<folder>/<file>` static URLs.
 * 3. NEVER calls `/api/tts` or waits for VEXYL during normal learner playback.
 * 4. Deduplicates concurrent downloads, supports AbortSignal cancellation on rapid clicks,
 *    and avoids storing duplicate copies of identical audio bytes.
 * 5. Captures exact stage-by-stage timings for developer-only performance diagnostics.
 * 6. Never falls back to browser `speechSynthesis`.
 */

import type { AudioCacheTier } from './audioDiagnostics';
import { loadOfflineAudioManifest, saveOfflineAudioManifest } from './offlineDb';

export const APPROVED_CLIENT_VOICE_CONFIG = Object.freeze({
  providerId: 'vexyl-tts' as const,
  providerDisplayName: 'VEXYL_TTS Self-Hosted (ai4bharat/indic-parler-tts)' as const,
  modelId: 'ai4bharat/indic-parler-tts' as const,
  voiceId: 'Aryan (VEXYL)' as const,
  sanskritLocale: 'sa-IN' as const,
  storageRoot: 'public/shabdafun-audio' as const,
  cacheName: 'shabdafun-vexyl-audio-v2' as const,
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
  contentType?: string;
  category?: string;
  section?: string;
  storageFolder: string;
  filename?: string;
  publicUrl: string;
  voiceName: string;
  modelId: string;
  audioVersion: number;
  approvalStatus: string;
  fileSizeBytes?: number;
  durationSec?: number;
  generatedAt?: string | null;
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

export interface FetchAudioTimings {
  manifestLookupMs: number;
  urlRetrievalMs: number;
  serverResponseMs: number;
  downloadMs: number;
  cacheTier: AudioCacheTier;
  cacheHit: boolean;
  vexylCalled: boolean;
  fileSizeBytes: number;
  serverTimingHeader: string | null;
  url: string | null;
}

export type FetchAudioOutcome =
  | {
      ok: true;
      buffer: ArrayBuffer;
      source: 'memory' | 'cache-storage' | 'static-url' | 'api-tts';
      publicUrl?: string;
      timings: FetchAudioTimings;
    }
  | {
      ok: false;
      pending: boolean;
      aborted?: boolean;
      timings: FetchAudioTimings;
    };

export interface FastManifestHit {
  url: string;
  assetId?: string;
  fileSizeBytes?: number;
  durationSec?: number;
  source: 'dev-override' | 'manifest' | 'legacy-static';
}

const LEGACY_VOICE_STORAGE_KEY = 'shabdafun_studio_voice_v1';
const LEGACY_CACHE_NAMES = [
  'shabdafun-audio-library-v1',
  'shabdafun-sw-audio-cache',
  'shabdafun-sw-content-cache',
] as const;
const CACHE_NAME = APPROVED_CLIENT_VOICE_CONFIG.cacheName;
const IS_MOBILE_DEVICE =
  typeof navigator !== 'undefined' && /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
const MAX_MEMORY_ENTRIES = IS_MOBILE_DEVICE ? 48 : 140;
const AUDIO_NETWORK_TIMEOUT_MS = 10_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = AUDIO_NETWORK_TIMEOUT_MS,
): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const externalSignal = init.signal;
  const onExternalAbort = () => controller?.abort();
  if (externalSignal && controller) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timer =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), timeoutMs)
      : null;
  try {
    return await fetch(url, {
      ...init,
      signal: controller ? controller.signal : externalSignal,
    });
  } finally {
    if (timer !== null && typeof window !== 'undefined') window.clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }
}

// Clear any stale legacy voice preference or pre-migration browser/SW caches so old Google audio or stale manifests never interfere
if (typeof window !== 'undefined') {
  try {
    window.localStorage.removeItem(LEGACY_VOICE_STORAGE_KEY);
  } catch {
    // Ignore storage access errors in restricted iframes
  }
  if ('caches' in window) {
    for (const legacyCache of LEGACY_CACHE_NAMES) {
      void window.caches.delete(legacyCache).catch(() => {});
    }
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

// Single-copy canonical caches keyed by static URL (or lookupKey for non-URL entries)
const memoryAudioCache = new Map<string, ArrayBuffer>();
const inFlightUrlFetches = new Map<
  string,
  Promise<{
    buffer: ArrayBuffer;
    serverResponseMs: number;
    downloadMs: number;
    serverTimingHeader: string | null;
    cacheTier: AudioCacheTier;
    cacheHit: boolean;
    url: string;
  } | null>
>();

const manifestUrlByLookupKey = new Map<string, string>();
const manifestUrlById = new Map<string, string>();
const manifestUrlByLangText = new Map<string, string>();
const manifestEntryByUrl = new Map<string, ManifestAssetEntry>();
const manifestEntriesById = new Map<string, ManifestAssetEntry>();
const devVoiceUrlByItemKey = new Map<string, string>();
const devVoiceUrlByNormalizedText = new Map<string, string>();

let manifestLoaded = false;
let manifestSucceeded = false;
let manifestLoadPromise: Promise<void> | null = null;
let cachedCacheStoragePromise: Promise<Cache | null> | null = null;
const RECENT_MISSING_TTL_MS = 15_000;
const recentMissingResolveCache = new Map<string, number>();

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function normalizeText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripEndPunctuation(text: string): string {
  return text.replace(/[।॥!?.।]+$/g, '').trim();
}

export function buildAudioLookupKey(
  text: string,
  kind: ManagerTtsKind,
  language: ManagerSpeechLanguage,
): string {
  return `v3|${language}|${kind}|${APPROVED_CLIENT_VOICE_CONFIG.voiceId}|${normalizeText(text)}`;
}

function buildCacheStorageKey(urlOrKey: string): string {
  if (urlOrKey.startsWith('http://') || urlOrKey.startsWith('https://')) {
    return urlOrKey;
  }
  if (urlOrKey.startsWith('/')) {
    return typeof window !== 'undefined'
      ? `${window.location.origin}${urlOrKey}`
      : `https://shabdafun.local${urlOrKey}`;
  }
  return `https://shabdafun.local/audio-cache/${encodeURIComponent(urlOrKey)}`;
}

function openPersistentAudioCache(): Promise<Cache | null> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return Promise.resolve(null);
  }
  if (!cachedCacheStoragePromise) {
    cachedCacheStoragePromise = window.caches.open(CACHE_NAME).catch(() => {
      cachedCacheStoragePromise = null;
      return null;
    });
  }
  return cachedCacheStoragePromise;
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

export function getMemoryCachedAudio(key: string): ArrayBuffer | null {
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

async function readFromBrowserCache(urlOrKey: string): Promise<ArrayBuffer | null> {
  const cache = await openPersistentAudioCache();
  if (!cache) return null;
  try {
    const match = await cache.match(buildCacheStorageKey(urlOrKey));
    if (!match) return null;
    const buf = await match.arrayBuffer();
    return isValidAudioBytes(buf) ? buf : null;
  } catch {
    return null;
  }
}

async function writeToBrowserCache(urlOrKey: string, buf: ArrayBuffer, mimeType = 'audio/wav'): Promise<void> {
  const cache = await openPersistentAudioCache();
  if (!cache) return;
  try {
    const resp = new Response(buf.slice(0), {
      headers: {
        'Content-Type': mimeType,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
    await cache.put(buildCacheStorageKey(urlOrKey), resp);
  } catch {
    // Ignore CacheStorage quota or private-browsing restrictions
  }
}

export function isAudioManifestReady(): boolean {
  return manifestLoaded;
}

function indexManifestAssets(assets: ManifestAssetEntry[]): void {
  manifestUrlByLookupKey.clear();
  manifestUrlById.clear();
  manifestUrlByLangText.clear();
  manifestEntryByUrl.clear();
  manifestEntriesById.clear();
  for (const entry of assets) {
    if (!entry.publicUrl || entry.kind === 'sfx') continue;
    manifestUrlById.set(entry.id, entry.publicUrl);
    manifestEntriesById.set(entry.id, entry);
    manifestEntryByUrl.set(entry.publicUrl, entry);
    const key = buildAudioLookupKey(
      entry.sourceText,
      entry.kind as ManagerTtsKind,
      entry.languageCode,
    );
    manifestUrlByLookupKey.set(key, entry.publicUrl);
    const norm = normalizeText(entry.sourceText);
    if (norm) {
      const langTextKey = `${entry.languageCode}|${norm}`;
      if (!manifestUrlByLangText.has(langTextKey) || entry.approvalStatus === 'approved') {
        manifestUrlByLangText.set(langTextKey, entry.publicUrl);
      }
      const stripped = stripEndPunctuation(norm);
      if (stripped && stripped !== norm) {
        const strippedKey = `${entry.languageCode}|${stripped}`;
        if (!manifestUrlByLangText.has(strippedKey) || entry.approvalStatus === 'approved') {
          manifestUrlByLangText.set(strippedKey, entry.publicUrl);
        }
      }
    }
  }
}

function applyDevVoiceManifestData(devData: PublicDevVoiceManifestResponse): void {
  devVoiceUrlByItemKey.clear();
  devVoiceUrlByNormalizedText.clear();
  if (devData.enabled !== false && Array.isArray(devData.overrides)) {
    for (const ov of devData.overrides) {
      if (!ov.publicUrl || !ov.itemKey) continue;
      devVoiceUrlByItemKey.set(ov.itemKey, ov.publicUrl);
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
 * Loads the server's public permanent audio manifest once so any already-stored recording
 * plays straight from `/shabdafun-audio/<bucket>/<file>` or `/audio/<folder>/<file>`
 * with zero `/api/tts` requests.
 */
export function ensureAudioManifestLoaded(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (manifestLoaded && manifestSucceeded) return Promise.resolve();
  if (manifestLoadPromise) return manifestLoadPromise;

  manifestLoadPromise = (async () => {
    try {
      const [aiRes, devRes] = await Promise.allSettled([
        fetchWithTimeout('/api/audio/manifest', { cache: 'no-cache' }),
        fetchWithTimeout('/api/audio/dev-manifest', { cache: 'no-cache' }),
      ]);

      let indexed = false;
      if (aiRes.status === 'fulfilled' && aiRes.value.ok) {
        const data = (await aiRes.value.json()) as PublicAudioManifestResponse;
        if (Array.isArray(data.assets) && data.assets.length > 0) {
          indexManifestAssets(data.assets);
          void saveOfflineAudioManifest(data.assets);
          indexed = true;
        }
      }

      // Fallback directly to static manifest file if API manifest was unreachable
      if (!indexed) {
        try {
          const staticRes = await fetchWithTimeout('/shabdafun-audio/manifest/audio-manifest.json', {
            cache: 'no-cache',
          });
          if (staticRes.ok) {
            const staticData = (await staticRes.json()) as {
              schemaVersion?: string;
              generatedAt?: string;
              assets?: ManifestAssetEntry[];
              entries?: ManifestAssetEntry[];
            };
            const list = Array.isArray(staticData.assets)
              ? staticData.assets
              : Array.isArray(staticData.entries)
                ? staticData.entries
                : [];
            if (list.length > 0) {
              indexManifestAssets(list);
              void saveOfflineAudioManifest(list, staticData.schemaVersion, staticData.generatedAt);
              indexed = true;
            }
          }
        } catch {
          // Non-fatal
        }
      }

      // Offline fallback: load canonical manifest snapshot from IndexedDB
      if (!indexed) {
        try {
          const idbSnap = await loadOfflineAudioManifest();
          if (idbSnap && Array.isArray(idbSnap.entries) && idbSnap.entries.length > 0) {
            indexManifestAssets(idbSnap.entries as ManifestAssetEntry[]);
            indexed = true;
          }
        } catch {
          // Non-fatal
        }
      }

      if (devRes.status === 'fulfilled' && devRes.value.ok) {
        const devData = (await devRes.value.json()) as PublicDevVoiceManifestResponse;
        applyDevVoiceManifestData(devData);
      }

      manifestSucceeded = indexed;
      manifestLoaded = true;
    } catch {
      manifestSucceeded = false;
    } finally {
      manifestLoadPromise = null;
    }
  })();

  return manifestLoadPromise;
}

// Start warming the compact public manifest + persistent CacheStorage immediately at module load
if (typeof window !== 'undefined') {
  void ensureAudioManifestLoaded();
  void openPersistentAudioCache();
  // If the app booted offline, automatically reload the manifest when connectivity returns
  window.addEventListener('online', () => {
    if (!manifestSucceeded) {
      manifestLoaded = false;
      void ensureAudioManifestLoaded();
    }
  });
}

/**
 * Synchronous O(1) lookup against the already-loaded manifest & developer overrides.
 * Returns null in < 0.05ms when the item is not stored.
 */
export function lookupStoredAudioMetaFast(params: {
  text?: string;
  kind?: ManagerTtsKind;
  language?: ManagerSpeechLanguage;
  itemKey?: string;
  assetId?: string;
  forceAiSource?: boolean;
}): FastManifestHit | null {
  const norm = params.text ? normalizeText(params.text) : '';
  const lang: ManagerSpeechLanguage = params.language ?? 'sa';

  // Priority 0: Published Developer Voice Recording override
  if (!params.forceAiSource) {
    const devUrl =
      (params.itemKey ? devVoiceUrlByItemKey.get(params.itemKey) : undefined) ??
      (!params.itemKey && norm ? devVoiceUrlByNormalizedText.get(norm) : undefined);
    if (devUrl) {
      return { url: devUrl, source: 'dev-override' };
    }
  }

  // Priority 1: Exact assetId match
  if (params.assetId) {
    const byId = manifestEntriesById.get(params.assetId);
    if (byId?.publicUrl) {
      return {
        url: byId.publicUrl,
        assetId: byId.id,
        fileSizeBytes: byId.fileSizeBytes,
        durationSec: byId.durationSec,
        source: 'manifest',
      };
    }
  }

  // Priority 2: Exact (language, kind, text) -> fallback (language, normalized text) -> punctuation-stripped Sanskrit
  if (norm) {
    let url: string | undefined;
    if (params.kind) {
      url = manifestUrlByLookupKey.get(buildAudioLookupKey(norm, params.kind, lang));
    }
    if (!url) {
      url = manifestUrlByLangText.get(`${lang}|${norm}`);
    }
    if (!url) {
      const stripped = stripEndPunctuation(norm);
      if (stripped && stripped !== norm) {
        url = manifestUrlByLangText.get(`${lang}|${stripped}`);
      }
    }
    if (url) {
      const entry = manifestEntryByUrl.get(url);
      return {
        url,
        assetId: entry?.id,
        fileSizeBytes: entry?.fileSizeBytes,
        durationSec: entry?.durationSec,
        source: 'manifest',
      };
    }
  }

  return null;
}

export function getManifestUrlForContent(params: {
  assetId?: string;
  text?: string;
  kind?: ManagerTtsKind;
  language?: ManagerSpeechLanguage;
}): string | null {
  return lookupStoredAudioMetaFast(params)?.url ?? null;
}

export function hasStoredAudioInManifest(params: {
  text?: string;
  kind?: ManagerTtsKind;
  language?: ManagerSpeechLanguage;
  itemKey?: string;
  assetId?: string;
}): boolean {
  return lookupStoredAudioMetaFast(params) !== null;
}

export function listManifestPlayableEntries(): ManifestAssetEntry[] {
  return Array.from(manifestEntriesById.values());
}

/**
 * Immediately refreshes developer & contextual audio overrides without discarding cached approved AI audio.
 */
export async function refreshDevVoiceManifest(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const res = await fetchWithTimeout('/api/audio/dev-manifest', { cache: 'no-store' });
    if (!res.ok) return;
    const devData = (await res.json()) as PublicDevVoiceManifestResponse;
    applyDevVoiceManifestData(devData);
  } catch {
    // Non-fatal
  }
}

/**
 * Fetches a static permanent audio URL with single-copy L1 memory + L2 Browser CacheStorage,
 * deduplicated in-flight downloads, AbortSignal support, and precise timing capture.
 */
export async function fetchPermanentStaticAudioWithTimings(
  primaryUrl: string,
  fallbackUrl?: string,
  signal?: AbortSignal,
): Promise<{
  buffer: ArrayBuffer;
  serverResponseMs: number;
  downloadMs: number;
  serverTimingHeader: string | null;
  cacheTier: AudioCacheTier;
  cacheHit: boolean;
  url: string;
} | null> {
  if (signal?.aborted) return null;

  // Tier 1: L1 RAM (0ms network)
  const memHit = getMemoryCachedAudio(primaryUrl);
  if (memHit) {
    return {
      buffer: memHit,
      serverResponseMs: 0,
      downloadMs: 0,
      serverTimingHeader: null,
      cacheTier: 'raw-memory',
      cacheHit: true,
      url: primaryUrl,
    };
  }

  // Tier 2: Persistent Browser CacheStorage (0ms network across refreshes)
  const tCache0 = nowMs();
  const cacheHit = await readFromBrowserCache(primaryUrl);
  if (signal?.aborted) return null;
  if (cacheHit) {
    setMemoryCached(primaryUrl, cacheHit);
    return {
      buffer: cacheHit,
      serverResponseMs: 0,
      downloadMs: nowMs() - tCache0,
      serverTimingHeader: null,
      cacheTier: 'cache-storage',
      cacheHit: true,
      url: primaryUrl,
    };
  }

  // Deduplicate simultaneous downloads of the exact same URL
  const existing = inFlightUrlFetches.get(primaryUrl);
  if (existing && !signal) {
    return existing;
  }

  const urlsToTry =
    fallbackUrl && fallbackUrl !== primaryUrl ? [primaryUrl, fallbackUrl] : [primaryUrl];

  const runFetch = async () => {
    for (const url of urlsToTry) {
      if (signal?.aborted) return null;
      try {
        const tReq0 = nowMs();
        const res = await fetchWithTimeout(
          url,
          {
            cache: 'default',
            signal,
          },
          12_000,
        );
        const tHeaders = nowMs();
        if (!res.ok) continue;
        const buf = await res.arrayBuffer();
        const tDone = nowMs();
        if (signal?.aborted) return null;
        if (!isValidAudioBytes(buf)) continue;
        const mime = res.headers.get('content-type') || 'audio/wav';
        const serverTimingHeader = res.headers.get('server-timing');
        setMemoryCached(primaryUrl, buf);
        void writeToBrowserCache(primaryUrl, buf, mime);
        return {
          buffer: buf,
          serverResponseMs: tHeaders - tReq0,
          downloadMs: tDone - tHeaders,
          serverTimingHeader,
          cacheTier: 'network-static' as AudioCacheTier,
          cacheHit: false,
          url,
        };
      } catch {
        if (signal?.aborted) return null;
        // Try next URL
      }
    }
    return null;
  };

  if (signal) {
    return runFetch();
  }

  const job = runFetch();
  inFlightUrlFetches.set(primaryUrl, job);
  try {
    return await job;
  } finally {
    inFlightUrlFetches.delete(primaryUrl);
  }
}

export async function fetchPermanentStaticAudio(
  primaryUrl: string,
  fallbackUrl?: string,
): Promise<ArrayBuffer | null> {
  const result = await fetchPermanentStaticAudioWithTimings(primaryUrl, fallbackUrl);
  return result?.buffer ?? null;
}

/**
 * Warms a streamed static URL into memory + Browser CacheStorage in the background
 * so the 2nd click plays instantly from L0/L1 cache (< 2ms).
 */
export function warmStaticUrlInBackground(url: string): void {
  if (!url || getMemoryCachedAudio(url)) return;
  void fetchPermanentStaticAudioWithTimings(url).catch(() => null);
}

/**
 * Resolves stored audio for normal learner playback with ZERO live TTS / VEXYL calls:
 * 1. Synchronous O(1) manifest lookup (waits for manifest only if initial startup fetch hasn't finished yet)
 * 2. L1 RAM -> L2 Browser CacheStorage -> L3 Direct Static File (`/shabdafun-audio/...` or `/audio/...`)
 * 3. If manifest failed to load at boot, falls back to ONE read-only `GET /api/audio/resolve` (still zero VEXYL!)
 * 4. If no stored recording exists yet, returns `{ ok: false, pending: true }` immediately (< 1ms) with zero wait.
 */
export async function resolveStudioAudioBytes(params: {
  text: string;
  kind: ManagerTtsKind;
  language: ManagerSpeechLanguage;
  itemKey?: string;
  assetId?: string;
  forceAiSource?: boolean;
  signal?: AbortSignal;
}): Promise<FetchAudioOutcome> {
  const normalized = normalizeText(params.text);
  const emptyTimings = (
    manifestLookupMs: number,
    urlRetrievalMs: number,
    cacheTier: AudioCacheTier = 'missing',
    url: string | null = null,
  ): FetchAudioTimings => ({
    manifestLookupMs,
    urlRetrievalMs,
    serverResponseMs: 0,
    downloadMs: 0,
    cacheTier,
    cacheHit: false,
    vexylCalled: false,
    fileSizeBytes: 0,
    serverTimingHeader: null,
    url,
  });

  if (!normalized) {
    return { ok: false, pending: false, timings: emptyTimings(0, 0) };
  }
  if (params.signal?.aborted) {
    return { ok: false, pending: false, aborted: true, timings: emptyTimings(0, 0) };
  }

  // Stage 1: Manifest lookup (0.01ms once loaded)
  const tManifest0 = nowMs();
  if (!manifestLoaded) {
    await ensureAudioManifestLoaded();
  }
  const manifestLookupMs = nowMs() - tManifest0;
  if (params.signal?.aborted) {
    return { ok: false, pending: false, aborted: true, timings: emptyTimings(manifestLookupMs, 0) };
  }

  // Stage 2: Audio URL retrieval (O(1) Map lookup)
  const tUrl0 = nowMs();
  const hit = lookupStoredAudioMetaFast({
    text: normalized,
    kind: params.kind,
    language: params.language,
    itemKey: params.itemKey,
    assetId: params.assetId,
    forceAiSource: params.forceAiSource,
  });
  const urlRetrievalMs = nowMs() - tUrl0;

  if (hit) {
    const fetched = await fetchPermanentStaticAudioWithTimings(
      hit.url,
      undefined,
      params.signal,
    );
    if (params.signal?.aborted) {
      return {
        ok: false,
        pending: false,
        aborted: true,
        timings: emptyTimings(manifestLookupMs, urlRetrievalMs, 'missing', hit.url),
      };
    }
    if (fetched) {
      const source =
        fetched.cacheTier === 'raw-memory'
          ? 'memory'
          : fetched.cacheTier === 'cache-storage'
            ? 'cache-storage'
            : 'static-url';
      return {
        ok: true,
        buffer: fetched.buffer,
        source,
        publicUrl: fetched.url,
        timings: {
          manifestLookupMs,
          urlRetrievalMs,
          serverResponseMs: fetched.serverResponseMs,
          downloadMs: fetched.downloadMs,
          cacheTier: fetched.cacheTier,
          cacheHit: fetched.cacheHit,
          vexylCalled: false,
          fileSizeBytes: fetched.buffer.byteLength,
          serverTimingHeader: fetched.serverTimingHeader,
          url: fetched.url,
        },
      };
    }
  }

  // Stage 3 (ONLY when manifest failed to load at startup OR an explicit assetId wasn't in manifest):
  // Read-only O(1) server lookup — NEVER triggers VEXYL generation.
  if (params.assetId) {
    const byIdUrl = `/api/audio/by-id/${encodeURIComponent(params.assetId)}`;
    const fetched = await fetchPermanentStaticAudioWithTimings(byIdUrl, undefined, params.signal);
    if (fetched) {
      return {
        ok: true,
        buffer: fetched.buffer,
        source: fetched.cacheTier === 'raw-memory' ? 'memory' : fetched.cacheTier === 'cache-storage' ? 'cache-storage' : 'static-url',
        publicUrl: fetched.url,
        timings: {
          manifestLookupMs,
          urlRetrievalMs,
          serverResponseMs: fetched.serverResponseMs,
          downloadMs: fetched.downloadMs,
          cacheTier: fetched.cacheTier,
          cacheHit: fetched.cacheHit,
          vexylCalled: false,
          fileSizeBytes: fetched.buffer.byteLength,
          serverTimingHeader: fetched.serverTimingHeader,
          url: fetched.url,
        },
      };
    }
  }

  // Stage 3: Read-only O(1) server lookup (`GET /api/audio/resolve`) whenever manifest missed
  // or a cached static URL was stale — handles newly generated VEXYL files & punctuation variants
  // in ~5ms while NEVER triggering live VEXYL or Google TTS generation.
  const missingKey = `${params.language}|${params.kind}|${normalized}`;
  const recentMissingAt = recentMissingResolveCache.get(missingKey);
  const skipResolveDueToRecentMiss =
    !hit &&
    manifestSucceeded &&
    recentMissingAt !== undefined &&
    Date.now() - recentMissingAt < RECENT_MISSING_TTL_MS;

  if (!skipResolveDueToRecentMiss && !params.signal?.aborted) {
    const resolveUrl = `/api/audio/resolve?text=${encodeURIComponent(normalized)}&lang=${encodeURIComponent(params.language)}&kind=${encodeURIComponent(params.kind)}`;
    try {
      const tReq0 = nowMs();
      const res = await fetch(resolveUrl, { signal: params.signal, cache: 'no-store' });
      const tHeaders = nowMs();
      if (res.ok) {
        const buf = await res.arrayBuffer();
        const tDone = nowMs();
        if (isValidAudioBytes(buf)) {
          recentMissingResolveCache.delete(missingKey);
          const publicUrl = res.headers.get('x-tts-public-url') || resolveUrl;
          const lookupKey = buildAudioLookupKey(normalized, params.kind, params.language);
          manifestUrlByLookupKey.set(lookupKey, publicUrl);
          manifestUrlByLangText.set(`${params.language}|${normalized}`, publicUrl);
          const stripped = stripEndPunctuation(normalized);
          if (stripped && stripped !== normalized) {
            manifestUrlByLangText.set(`${params.language}|${stripped}`, publicUrl);
          }
          setMemoryCached(publicUrl, buf);
          void writeToBrowserCache(publicUrl, buf, res.headers.get('content-type') || 'audio/wav');
          return {
            ok: true,
            buffer: buf,
            source: 'static-url',
            publicUrl,
            timings: {
              manifestLookupMs,
              urlRetrievalMs,
              serverResponseMs: tHeaders - tReq0,
              downloadMs: tDone - tHeaders,
              cacheTier: 'network-resolve',
              cacheHit: false,
              vexylCalled: false,
              fileSizeBytes: buf.byteLength,
              serverTimingHeader: res.headers.get('server-timing'),
              url: publicUrl,
            },
          };
        }
      } else if (res.status === 404) {
        recentMissingResolveCache.set(missingKey, Date.now());
      }
    } catch {
      // Fall through gracefully
    }
  }

  // Strictly NO `/api/tts` live generation on learner click and NEVER Google TTS!
  // Log a clear developer diagnostic so missing/pending clips are transparent without blocking learners.
  if (typeof console !== 'undefined') {
    console.info('[ShabdaFun Audio] Recording pending/missing (VEXYL-only, no Google fallback):', {
      text: normalized,
      language: params.language,
      kind: params.kind,
      itemKey: params.itemKey ?? null,
      manifestLoaded,
      manifestEntries: manifestEntriesById.size,
      status: 'pending',
    });
  }
  return {
    ok: false,
    pending: true,
    timings: emptyTimings(manifestLookupMs, urlRetrievalMs, 'missing', null),
  };
}

/**
 * Instant read-only playback resolution by content ID (checks memory -> CacheStorage -> static manifest URL
 * -> `/api/audio/by-id/:id`, NEVER invoking `/api/tts`).
 */
export async function resolveAudioByContentId(assetId: string): Promise<FetchAudioOutcome> {
  const cleanId = assetId.trim();
  const emptyTimings: FetchAudioTimings = {
    manifestLookupMs: 0,
    urlRetrievalMs: 0,
    serverResponseMs: 0,
    downloadMs: 0,
    cacheTier: 'missing',
    cacheHit: false,
    vexylCalled: false,
    fileSizeBytes: 0,
    serverTimingHeader: null,
    url: null,
  };
  if (!cleanId) return { ok: false, pending: false, timings: emptyTimings };

  const tM0 = nowMs();
  if (!manifestLoaded) {
    await ensureAudioManifestLoaded();
  }
  const manifestLookupMs = nowMs() - tM0;

  const tU0 = nowMs();
  const staticUrl = manifestUrlById.get(cleanId) ?? `/api/audio/by-id/${encodeURIComponent(cleanId)}`;
  const urlRetrievalMs = nowMs() - tU0;

  const fetched = await fetchPermanentStaticAudioWithTimings(staticUrl);
  if (fetched) {
    return {
      ok: true,
      buffer: fetched.buffer,
      source:
        fetched.cacheTier === 'raw-memory'
          ? 'memory'
          : fetched.cacheTier === 'cache-storage'
            ? 'cache-storage'
            : 'static-url',
      publicUrl: fetched.url,
      timings: {
        manifestLookupMs,
        urlRetrievalMs,
        serverResponseMs: fetched.serverResponseMs,
        downloadMs: fetched.downloadMs,
        cacheTier: fetched.cacheTier,
        cacheHit: fetched.cacheHit,
        vexylCalled: false,
        fileSizeBytes: fetched.buffer.byteLength,
        serverTimingHeader: fetched.serverTimingHeader,
        url: fetched.url,
      },
    };
  }

  return { ok: false, pending: true, timings: { ...emptyTimings, manifestLookupMs, urlRetrievalMs } };
}

/**
 * Selectively preloads a small bounded list of static audio URLs (concurrency 2) into memory + CacheStorage.
 * Never preloads the full library.
 */
export async function preloadSelectedAudioUrls(urls: string[], maxCount = 8): Promise<void> {
  if (typeof window === 'undefined' || urls.length === 0) return;
  const unique = Array.from(new Set(urls.filter(Boolean))).slice(0, Math.max(1, maxCount));
  let idx = 0;
  const worker = async () => {
    while (idx < unique.length) {
      const url = unique[idx++];
      if (!url) break;
      await fetchPermanentStaticAudio(url).catch(() => null);
    }
  };
  await Promise.all([worker(), worker()]);
}

/**
 * Selectively preloads ONLY stored frog feedback expressions from the manifest (max 8 small clips)
 * so instant praise & gentle retry reactions have zero network wait.
 */
export async function preloadFrogFeedbackManifestAudio(): Promise<string[]> {
  if (typeof window === 'undefined') return [];
  await ensureAudioManifestLoaded();
  const feedbackUrls: string[] = [];
  for (const entry of manifestEntriesById.values()) {
    if (
      entry.publicUrl &&
      (entry.contentType === 'feedback' ||
        entry.kind === 'companion-correct' ||
        entry.kind === 'companion-wrong')
    ) {
      feedbackUrls.push(entry.publicUrl);
    }
  }
  if (feedbackUrls.length > 0) {
    await preloadSelectedAudioUrls(feedbackUrls, 8);
  }
  return feedbackUrls.slice(0, 8);
}

/**
 * Selectively preloads ONLY already-stored manifest WAVs for the current lesson/screen items (max 6).
 * Strictly zero `/api/tts` calls.
 */
export async function preloadLessonItemsAudio(
  texts: string[],
  language: ManagerSpeechLanguage = 'sa',
  maxCount = 6,
): Promise<void> {
  if (typeof window === 'undefined' || texts.length === 0) return;
  await ensureAudioManifestLoaded();
  const urls: string[] = [];
  for (const t of texts) {
    const norm = normalizeText(t);
    if (!norm) continue;
    const hit = manifestUrlByLangText.get(`${language}|${norm}`);
    if (hit) urls.push(hit);
    if (urls.length >= maxCount) break;
  }
  if (urls.length > 0) {
    await preloadSelectedAudioUrls(urls, maxCount);
  }
}

/**
 * Clears L1 memory cache, public manifest index, and persistent browser CacheStorage
 * (called after admin uploads, approves, rejects, or regenerates an asset).
 */
export function clearManagedAudioCaches(): void {
  memoryAudioCache.clear();
  manifestUrlByLookupKey.clear();
  manifestUrlById.clear();
  manifestUrlByLangText.clear();
  manifestEntryByUrl.clear();
  manifestEntriesById.clear();
  devVoiceUrlByItemKey.clear();
  devVoiceUrlByNormalizedText.clear();
  manifestLoaded = false;
  manifestSucceeded = false;
  cachedCacheStoragePromise = null;
  recentMissingResolveCache.clear();
  if (typeof window !== 'undefined' && 'caches' in window) {
    void window.caches.delete(CACHE_NAME).catch(() => {});
  }
}
