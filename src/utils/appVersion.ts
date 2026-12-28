export interface AppVersionManifest {
  version: string;
  buildId: string;
  builtAt: string;
}

export interface PendingUpdateRecord {
  fromBuildId: string;
  targetBuildId: string | null;
  attemptedAt: number;
  reloadCount: number;
}

export const PENDING_UPDATE_STORAGE_KEY = 'shabdafun_pending_app_update_v1';
export const VERSION_CHECK_INTERVAL_MS = 60_000;
export const RELOAD_LOOP_WINDOW_MS = 20_000;
export const MAX_RELOADS_PER_WINDOW = 2;

declare const __SHABDAFUN_APP_VERSION__: string | undefined;
declare const __SHABDAFUN_BUILD_ID__: string | undefined;
declare const __SHABDAFUN_BUILT_AT__: string | undefined;

/**
 * Returns the build metadata embedded into this running client bundle at build time.
 * Safe both in browser runtime (Vite define) and in Node/tsx test scripts.
 */
export function getRunningAppVersion(): AppVersionManifest {
  const version =
    typeof __SHABDAFUN_APP_VERSION__ === 'string' && __SHABDAFUN_APP_VERSION__.trim()
      ? __SHABDAFUN_APP_VERSION__.trim()
      : '1.0.0';
  const buildId =
    typeof __SHABDAFUN_BUILD_ID__ === 'string' && __SHABDAFUN_BUILD_ID__.trim()
      ? __SHABDAFUN_BUILD_ID__.trim()
      : 'dev-local';
  const builtAt =
    typeof __SHABDAFUN_BUILT_AT__ === 'string' && __SHABDAFUN_BUILT_AT__.trim()
      ? __SHABDAFUN_BUILT_AT__.trim()
      : '';

  return { version, buildId, builtAt };
}

/**
 * Safely parses a JSON payload from /version.json or /api/app-version.
 */
export function parseVersionManifest(raw: unknown): AppVersionManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const buildId = typeof obj.buildId === 'string' ? obj.buildId.trim() : '';
  if (!buildId) return null;
  const version =
    typeof obj.version === 'string' && obj.version.trim() ? obj.version.trim() : '1.0.0';
  const builtAt = typeof obj.builtAt === 'string' ? obj.builtAt.trim() : '';
  return { version, buildId, builtAt };
}

/**
 * Determines whether a genuinely newer production build is deployed on the server
 * compared to the currently running client bundle.
 * Never triggers when build IDs match or when either side is empty/invalid.
 */
export function isNewerBuildAvailable(
  runningBuildId: string,
  remoteManifest: AppVersionManifest | null,
): boolean {
  if (!remoteManifest) return false;
  const current = runningBuildId.trim();
  const remote = remoteManifest.buildId.trim();
  if (!current || !remote) return false;
  return current !== remote;
}

/**
 * Cache preservation policy during mandatory app updates:
 * - Clears ONLY obsolete application shell / JS / CSS / HTML caches (`workbox-precache*`, `shabdafun-sw-pages*`).
 * - STRICTLY PRESERVES VEXYL audio recordings, vocabulary animations, static images, fonts,
 *   and NEVER touches IndexedDB (Firebase Auth / Firestore offline data) or localStorage.
 */
export function shouldDeleteCacheOnAppUpdate(cacheName: string): boolean {
  const normalized = cacheName.trim().toLowerCase();
  if (!normalized) return false;

  // Explicitly preserve learner audio, visuals, and fonts
  if (
    normalized.includes('vexyl-audio') ||
    normalized.includes('audio') ||
    normalized.includes('vocab-anim') ||
    normalized.includes('static-images') ||
    normalized.includes('google-fonts') ||
    normalized.includes('gstatic-fonts')
  ) {
    return false;
  }

  // Clear obsolete app shell / precache / HTML navigation / content API caches
  return (
    normalized.startsWith('workbox-precache') ||
    normalized.startsWith('shabdafun-sw-pages') ||
    normalized.startsWith('shabdafun-sw-content') ||
    normalized.includes('precache')
  );
}

/**
 * Evaluates a previously recorded update reload attempt against the currently booted build.
 * - If the new build is now running (`runningBuildId === pending.targetBuildId`, or `runningBuildId !== pending.fromBuildId`),
 *   marks update as verified complete (`'verified'`).
 * - If we reloaded too many times within the reload-loop window and are STILL stuck on the old build,
 *   flags `'loop_blocked'` so we never enter an infinite reload loop.
 */
export function evaluatePendingUpdateOnBoot(
  runningBuildId: string,
  pending: PendingUpdateRecord | null,
  nowMs: number,
): 'none' | 'verified' | 'still_pending' | 'loop_blocked' {
  if (!pending) return 'none';

  const current = runningBuildId.trim();
  const target = pending.targetBuildId?.trim() || null;

  if (target && current === target) {
    return 'verified';
  }
  if (!target && current !== pending.fromBuildId) {
    return 'verified';
  }

  const ageMs = nowMs - pending.attemptedAt;
  if (ageMs >= 0 && ageMs <= RELOAD_LOOP_WINDOW_MS && pending.reloadCount >= MAX_RELOADS_PER_WINDOW) {
    return 'loop_blocked';
  }

  if (ageMs > RELOAD_LOOP_WINDOW_MS * 3) {
    return 'none';
  }

  return 'still_pending';
}

export function readPendingUpdateRecord(): PendingUpdateRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_UPDATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingUpdateRecord>;
    if (
      typeof parsed.fromBuildId !== 'string' ||
      typeof parsed.attemptedAt !== 'number' ||
      typeof parsed.reloadCount !== 'number'
    ) {
      return null;
    }
    return {
      fromBuildId: parsed.fromBuildId,
      targetBuildId: typeof parsed.targetBuildId === 'string' ? parsed.targetBuildId : null,
      attemptedAt: parsed.attemptedAt,
      reloadCount: parsed.reloadCount,
    };
  } catch {
    return null;
  }
}

export function writePendingUpdateRecord(record: PendingUpdateRecord): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(PENDING_UPDATE_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearPendingUpdateRecord(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_UPDATE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
