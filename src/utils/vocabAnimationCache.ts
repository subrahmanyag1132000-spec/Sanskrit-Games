import { useEffect, useState } from 'react';

const CACHE_NAME = 'shabdafun-vocab-anim-v3';
const LEGACY_CACHE_NAMES = ['shabdafun-vocab-anim-v1', 'shabdafun-vocab-anim-v2'];
const DATA_SAVER_STORAGE_KEY = 'shabdafun_vocab_anim_mode_v1';

let legacyCachesPurged = false;
function purgeLegacyVocabCachesOnce(): void {
  if (legacyCachesPurged || typeof window === 'undefined' || !('caches' in window)) return;
  legacyCachesPurged = true;
  for (const oldName of LEGACY_CACHE_NAMES) {
    void window.caches.delete(oldName).catch(() => undefined);
  }
}

export type VocabAnimPreference = 'auto' | 'enabled' | 'saver';

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

const IS_MOBILE_DEVICE =
  typeof navigator !== 'undefined' && /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
const MAX_MEMORY_BLOB_URLS = IS_MOBILE_DEVICE ? 45 : 80;
const VOCAB_FETCH_TIMEOUT_MS = 10_000;

const memoryBlobUrls = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string | null>>();
const prefListeners = new Set<() => void>();

function setMemoryBlobUrl(assetUrl: string, objectUrl: string): void {
  if (memoryBlobUrls.has(assetUrl)) {
    const prev = memoryBlobUrls.get(assetUrl);
    if (prev && prev !== objectUrl) {
      URL.revokeObjectURL(prev);
    }
    memoryBlobUrls.delete(assetUrl);
  } else if (memoryBlobUrls.size >= MAX_MEMORY_BLOB_URLS) {
    const oldest = memoryBlobUrls.entries().next().value;
    if (oldest) {
      const [oldKey, oldUrl] = oldest;
      memoryBlobUrls.delete(oldKey);
      URL.revokeObjectURL(oldUrl);
    }
  }
  memoryBlobUrls.set(assetUrl, objectUrl);
}

async function fetchWithTimeout(url: string, timeoutMs = VOCAB_FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, {
      credentials: 'same-origin',
      signal: controller?.signal,
    });
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
}

function isSafeLocalAssetUrl(url: string): boolean {
  return typeof url === 'string' && (url.startsWith('/assets/') || url.startsWith('/media/'));
}

export function getStoredVocabAnimPreference(): VocabAnimPreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(DATA_SAVER_STORAGE_KEY);
    if (raw === 'enabled' || raw === 'saver' || raw === 'auto') return raw;
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export function setStoredVocabAnimPreference(mode: VocabAnimPreference): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DATA_SAVER_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
  for (const listener of prefListeners) {
    listener();
  }
}

export function isBrowserDataSaverActive(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  if (!conn) return false;
  if (conn.saveData === true) return true;
  if (conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g') return true;
  return false;
}

export function isReducedMotionActive(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function shouldPlayVocabAnimations(): boolean {
  if (isReducedMotionActive()) return false;
  const pref = getStoredVocabAnimPreference();
  if (pref === 'saver') return false;
  if (pref === 'enabled') return true;
  return !isBrowserDataSaverActive();
}

export function useVocabAnimationPlayback(): {
  animationsAllowed: boolean;
  preference: VocabAnimPreference;
  reducedMotion: boolean;
  browserDataSaver: boolean;
  setPreference: (mode: VocabAnimPreference) => void;
} {
  const [preference, setPrefState] = useState<VocabAnimPreference>(getStoredVocabAnimPreference);
  const [reducedMotion, setReducedMotion] = useState<boolean>(isReducedMotionActive);
  const [browserDataSaver, setBrowserDataSaver] = useState<boolean>(isBrowserDataSaverActive);

  useEffect(() => {
    const syncPref = () => setPrefState(getStoredVocabAnimPreference());
    prefListeners.add(syncPref);

    const mq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const onMqChange = () => setReducedMotion(Boolean(mq?.matches));
    mq?.addEventListener?.('change', onMqChange);

    const conn =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & { connection?: NetworkInformationLike }).connection
        : undefined;
    const onConnChange = () => setBrowserDataSaver(isBrowserDataSaverActive());
    conn?.addEventListener?.('change', onConnChange);

    return () => {
      prefListeners.delete(syncPref);
      mq?.removeEventListener?.('change', onMqChange);
      conn?.removeEventListener?.('change', onConnChange);
    };
  }, []);

  const animationsAllowed =
    !reducedMotion &&
    (preference === 'enabled' || (preference === 'auto' && !browserDataSaver));

  return {
    animationsAllowed,
    preference,
    reducedMotion,
    browserDataSaver,
    setPreference: setStoredVocabAnimPreference,
  };
}

/**
 * Synchronous in-memory lookup so already-warmed animations (e.g. adjacent swipe cards)
 * render on frame 0 without a 1-frame fallback flash when a card settles into center.
 */
export function getCachedVocabAnimationSync(assetUrl: string | null | undefined): string | null {
  if (!assetUrl || !isSafeLocalAssetUrl(assetUrl)) return null;
  return memoryBlobUrls.get(assetUrl) ?? null;
}

/**
 * Lazy-loads a single vocabulary animation asset and caches it persistently via
 * the browser Cache API + in-memory Object URL map so repeat views use 0 network bytes.
 */
export async function loadCachedVocabAnimation(assetUrl: string): Promise<string | null> {
  if (!isSafeLocalAssetUrl(assetUrl)) return null;

  const existing = memoryBlobUrls.get(assetUrl);
  if (existing) return existing;

  const pending = inflightRequests.get(assetUrl);
  if (pending) return pending;

  const task = (async (): Promise<string | null> => {
    try {
      let response: Response | undefined;
      const canUseCacheApi = typeof window !== 'undefined' && 'caches' in window;

      if (canUseCacheApi) {
        purgeLegacyVocabCachesOnce();
        try {
          const cache = await window.caches.open(CACHE_NAME);
          response = (await cache.match(assetUrl)) ?? undefined;
          if (!response) {
            const fetched = await fetchWithTimeout(assetUrl);
            if (fetched.ok) {
              await cache.put(assetUrl, fetched.clone());
              response = fetched;
            }
          }
        } catch {
          // Fallback to direct fetch if Cache API is blocked in private/sandbox context
        }
      }

      if (!response) {
        const fetched = await fetchWithTimeout(assetUrl);
        if (!fetched.ok) return null;
        response = fetched;
      }

      const blob = await response.blob();
      if (!blob || blob.size === 0) return null;
      const objectUrl = URL.createObjectURL(blob);
      setMemoryBlobUrl(assetUrl, objectUrl);
      return objectUrl;
    } catch {
      return null;
    } finally {
      inflightRequests.delete(assetUrl);
    }
  })();

  inflightRequests.set(assetUrl, task);
  return task;
}

export async function invalidateCachedVocabAnimation(assetUrl: string): Promise<void> {
  const existing = memoryBlobUrls.get(assetUrl);
  if (existing) {
    URL.revokeObjectURL(existing);
    memoryBlobUrls.delete(assetUrl);
  }
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(CACHE_NAME);
      await cache.delete(assetUrl);
    } catch {
      // ignore
    }
  }
}
