import { registerSW } from 'virtual:pwa-register';
import {
  clearDismissedUpdateRecord,
  clearPendingUpdateRecord,
  evaluatePendingUpdateOnBoot,
  getRunningAppVersion,
  isNewerBuildAvailable,
  isUpdateDismissed,
  parseVersionManifest,
  readDismissedUpdateRecord,
  readPendingUpdateRecord,
  shouldDeleteCacheOnAppUpdate,
  VERSION_CHECK_COOLDOWN_MS,
  VERSION_CHECK_INTERVAL_MS,
  writeDismissedUpdateRecord,
  writePendingUpdateRecord,
  type AppVersionManifest,
} from './appVersion';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type PWAInstallStatus =
  | 'idle'
  | 'prompting'
  | 'accepted-pending'
  | 'installed'
  | 'dismissed';

export type PWAUpdateStatus = 'idle' | 'available' | 'dismissed' | 'updating' | 'failed';

export interface PWASnapshot {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isEmbedded: boolean;
  isInAppBrowser: boolean;
  installStatus: PWAInstallStatus;
  /** True whenever a newer deployed build OR a waiting Service Worker requires a mandatory update */
  needRefresh: boolean;
  offlineReady: boolean;
  isUpdating: boolean;
  updateStatus: PWAUpdateStatus;
  updateError: string | null;
  isOnline: boolean;
  currentVersion: string;
  currentBuildId: string;
  latestVersion: string | null;
  latestBuildId: string | null;
  latestReleaseTitle: string | null;
  latestReleaseNotes: string | null;
}

declare global {
  interface Window {
    __sfDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
    __sfAppInstalled?: boolean;
  }
}

type Listener = () => void;

const runningVersion = getRunningAppVersion();
const listeners = new Set<Listener>();
let initialized = false;
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swRegistration: ServiceWorkerRegistration | null = null;
let reloadInitiated = false;
let versionCheckInFlight: Promise<boolean> | null = null;
let lastVersionCheckAt = 0;

let snapshot: PWASnapshot = {
  isInstallable: false,
  isInstalled: false,
  isIOS: false,
  isAndroid: false,
  isEmbedded: false,
  isInAppBrowser: false,
  installStatus: 'idle',
  needRefresh: false,
  offlineReady: false,
  isUpdating: false,
  updateStatus: 'idle',
  updateError: null,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  currentVersion: runningVersion.version,
  currentBuildId: runningVersion.buildId,
  latestVersion: null,
  latestBuildId: null,
  latestReleaseTitle: null,
  latestReleaseNotes: null,
};

function emitChange(): void {
  listeners.forEach((listener) => listener());
}

function patchSnapshot(partial: Partial<PWASnapshot>): void {
  let changed = false;
  for (const key of Object.keys(partial) as (keyof PWASnapshot)[]) {
    if (snapshot[key] !== partial[key]) {
      changed = true;
      break;
    }
  }
  if (!changed) return;
  snapshot = { ...snapshot, ...partial };
  emitChange();
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const navStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const mediaStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    window.matchMedia?.('(display-mode: minimal-ui)').matches ||
    false;
  return Boolean(navStandalone || mediaStandalone || window.__sfAppInstalled);
}

/**
 * Fetches the live deployed build manifest directly from the network (never cached).
 * Tries /version.json first, then /api/app-version as fallback.
 */
async function fetchLiveVersionManifest(timeoutMs = 7000): Promise<AppVersionManifest | null> {
  if (typeof window === 'undefined') return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const endpoints = ['/version.json', '/api/app-version'];
  for (const basePath of endpoints) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const url = `${basePath}?_t=${Date.now()}`;
      const res = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
          'Cache-Control': 'no-cache',
        },
        signal: controller?.signal,
      });
      if (!res.ok) continue;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('json')) continue;
      const data = (await res.json()) as unknown;
      const parsed = parseVersionManifest(data);
      if (parsed) return parsed;
    } catch {
      // Try next endpoint or fail cleanly
    } finally {
      if (timer !== null) window.clearTimeout(timer);
    }
  }
  return null;
}

/**
 * Checks the live deployed /version.json manifest (and probes any waiting Service Worker).
 * - Shows `needRefresh: true` ONLY when a genuinely newer, non-dismissed version is confirmed.
 * - NEVER triggers false popups from stale SW states, matching versions, or older cached manifests.
 * - Deduplicates concurrent checks and avoids disrupting an in-progress update.
 */
export async function checkForAppUpdate(options?: { force?: boolean }): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (reloadInitiated || snapshot.isUpdating) return snapshot.needRefresh;
  if (versionCheckInFlight) return versionCheckInFlight;

  const now = Date.now();
  if (!options?.force && now - lastVersionCheckAt < VERSION_CHECK_COOLDOWN_MS) {
    return snapshot.needRefresh;
  }
  lastVersionCheckAt = now;

  versionCheckInFlight = (async () => {
    try {
      // 1. Compare deployed version manifest with the running bundle's buildId & builtAt
      const remote = await fetchLiveVersionManifest();

      // 2. If offline or server unreachable, never pop up an unverified update notification
      if (!remote) {
        return snapshot.needRefresh;
      }

      // 3. Running build matches live server (or server returned older cached metadata)
      if (!isNewerBuildAvailable(runningVersion, remote)) {
        clearPendingUpdateRecord();
        const dismissed = readDismissedUpdateRecord();
        if (dismissed && dismissed.updateId === runningVersion.buildId) {
          clearDismissedUpdateRecord();
        }
        patchSnapshot({
          needRefresh: false,
          isUpdating: false,
          updateStatus: 'idle',
          updateError: null,
          latestVersion: remote.version,
          latestBuildId: remote.buildId,
        });
        return false;
      }

      // 4. A genuinely newer version is available — probe SW so update is ready when user taps Update Now
      if (swRegistration) {
        try {
          await swRegistration.update();
        } catch {
          // Non-fatal: version update can still proceed via manifest check
        }
      }

      // 5. Respect persisted "Update Later" decision for this exact version across refreshes/restarts
      if (isUpdateDismissed(remote.buildId)) {
        patchSnapshot({
          needRefresh: false,
          isUpdating: false,
          updateStatus: 'dismissed',
          updateError: null,
          latestVersion: remote.version,
          latestBuildId: remote.buildId,
        });
        return false;
      }

      // 6. Do not clobber an in-progress or failed update state with a duplicate notification
      if (reloadInitiated || snapshot.isUpdating) {
        return snapshot.needRefresh;
      }

      patchSnapshot({
        needRefresh: true,
        latestVersion: remote.version,
        latestBuildId: remote.buildId,
        latestReleaseTitle: remote.releaseTitle ?? null,
        latestReleaseNotes: remote.releaseNotes ?? null,
        updateStatus:
          snapshot.updateStatus === 'failed' && snapshot.latestBuildId === remote.buildId
            ? 'failed'
            : 'available',
      });
      return true;
    } finally {
      versionCheckInFlight = null;
    }
  })();

  return versionCheckInFlight;
}

/**
 * Clears ONLY obsolete application shell caches while strictly preserving:
 * - VEXYL audio recordings (`shabdafun-sw-vexyl-audio-*`)
 * - Vocabulary animations & static images
 * - Google Fonts
 * - Firebase Auth & Firestore IndexedDB stores
 * - All localStorage learner progress & preferences
 */
async function clearObsoleteAppShellCaches(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cacheNames = await window.caches.keys();
    await Promise.all(
      cacheNames
        .filter((name) => shouldDeleteCacheOnAppUpdate(name))
        .map((name) => window.caches.delete(name).catch(() => false)),
    );
  } catch {
    // Non-fatal: SW activation & reload still proceed
  }
}

/**
 * Ensures '/' is present in the page runtime cache after Service Worker registration so
 * reopening a freshly installed Android PWA offline succeeds without a blank screen.
 */
async function warmOfflineStartPage(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 8000) : null;
    try {
      const res = await fetch('/', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-cache',
        headers: { Accept: 'text/html' },
        signal: controller?.signal,
      });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && !res.redirected && ct.includes('text/html')) {
        const cache = await window.caches.open('shabdafun-sw-pages-v3');
        await cache.put('/', res.clone());
      }
    } finally {
      if (timer !== null) window.clearTimeout(timer);
    }
  } catch {
    // Non-fatal: normal navigation runtime caching remains active
  }
}

/**
 * Waits briefly for a waiting Service Worker to take control via `controllerchange`,
 * never hanging indefinitely if no SW is controlling the page.
 */
function waitForServiceWorkerControllerChange(timeoutMs = 2600): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(false);
  }
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const done = (changed: boolean) => {
      if (settled) return;
      settled = true;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      window.clearTimeout(timer);
      resolve(changed);
    };
    const onControllerChange = () => done(true);
    const timer = window.setTimeout(() => done(false), timeoutMs);
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange, { once: true });
  });
}

/**
 * Initializes PWA install-prompt capture, safe prompt-driven Service Worker updates,
 * and automatic production version checking.
 * Safe to call multiple times (runs once per page lifetime).
 */
export function initPWAManager(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  // Verify whether a previous Update Now reload succeeded or hit a cache loop
  const pendingBoot = readPendingUpdateRecord();
  const bootEval = evaluatePendingUpdateOnBoot(runningVersion.buildId, pendingBoot, Date.now());
  if (bootEval === 'verified') {
    clearPendingUpdateRecord();
    clearDismissedUpdateRecord();
  } else if (bootEval === 'loop_blocked' && pendingBoot) {
    const blockedId = pendingBoot.targetBuildId;
    if (!isUpdateDismissed(blockedId)) {
      // Never auto-reload in a loop; keep a single retry prompt open with clear error
      patchSnapshot({
        needRefresh: true,
        latestBuildId: blockedId,
        updateStatus: 'failed',
        updateError:
          'Your device is still loading the previous version. Check your internet connection and tap Retry Update.',
      });
    }
  }

  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS =
    /iphone|ipad|ipod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  const isAndroid = /android/.test(ua);
  const isInAppBrowser =
    /(whatsapp|instagram|fban|fbav|fb_iab|line\/|snapchat|tiktok|bytedance|micromessenger|gsa\/)/i.test(
      ua,
    ) || (isAndroid && /; wv\)/i.test(ua));

  let isEmbedded = false;
  try {
    isEmbedded = window.self !== window.top;
  } catch {
    isEmbedded = true;
  }

  if (window.__sfDeferredInstallPrompt) {
    deferredPrompt = window.__sfDeferredInstallPrompt;
  }

  const initiallyInstalled = detectStandalone();
  patchSnapshot({
    isIOS,
    isAndroid,
    isEmbedded,
    isInAppBrowser,
    isOnline: window.navigator.onLine,
    isInstalled: initiallyInstalled,
    isInstallable: Boolean(deferredPrompt) && !initiallyInstalled,
    installStatus: initiallyInstalled ? 'installed' : 'idle',
  });

  const navWithRelated = window.navigator as Navigator & {
    getInstalledRelatedApps?: () => Promise<Array<{ platform?: string; url?: string }>>;
  };
  if (typeof navWithRelated.getInstalledRelatedApps === 'function' && !initiallyInstalled) {
    navWithRelated
      .getInstalledRelatedApps()
      .then((apps) => {
        if (Array.isArray(apps) && apps.length > 0) {
          patchSnapshot({
            isInstalled: true,
            isInstallable: false,
            installStatus: 'installed',
          });
        }
      })
      .catch(() => {});
  }

  const syncEarlyPrompt = () => {
    if (window.__sfDeferredInstallPrompt && !detectStandalone()) {
      deferredPrompt = window.__sfDeferredInstallPrompt;
      patchSnapshot({
        isInstallable: true,
        installStatus: 'idle',
      });
    }
  };

  const handleBeforeInstallPrompt = (e: Event) => {
    e.preventDefault();
    const promptEvent = e as BeforeInstallPromptEvent;
    deferredPrompt = promptEvent;
    window.__sfDeferredInstallPrompt = promptEvent;
    if (!detectStandalone()) {
      patchSnapshot({
        isInstallable: true,
        installStatus: 'idle',
      });
    }
  };

  const handleAppInstalled = () => {
    deferredPrompt = null;
    window.__sfDeferredInstallPrompt = null;
    window.__sfAppInstalled = true;
    patchSnapshot({
      isInstalled: true,
      isInstallable: false,
      installStatus: 'installed',
    });
  };

  const standaloneQuery = window.matchMedia?.('(display-mode: standalone)');
  const handleStandaloneChange = () => {
    const installed = detectStandalone();
    patchSnapshot({
      isInstalled: installed,
      isInstallable: Boolean(deferredPrompt) && !installed,
      installStatus: installed ? 'installed' : snapshot.installStatus,
    });
  };

  const handleOnline = () => {
    patchSnapshot({
      isOnline: true,
      updateError: snapshot.needRefresh && snapshot.updateStatus === 'failed' ? null : snapshot.updateError,
      updateStatus:
        snapshot.needRefresh && snapshot.updateStatus === 'failed' && !snapshot.isUpdating
          ? 'available'
          : snapshot.updateStatus,
    });
    // Recheck version once connectivity returns (still respects persisted dismissal!)
    void checkForAppUpdate({ force: true });
  };

  const handleOffline = () => {
    patchSnapshot({ isOnline: false });
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', handleAppInstalled);
  window.addEventListener('shabdafun:pwa-prompt-ready', syncEarlyPrompt);
  window.addEventListener('shabdafun:pwa-installed', handleAppInstalled);
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  standaloneQuery?.addEventListener?.('change', handleStandaloneChange);

  // Register Service Worker in strict prompt mode (ZERO silent reload loops, ZERO false popups)
  updateSWFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      // Verify against live server version manifest & persisted dismissal before showing any popup
      void checkForAppUpdate({ force: true });
    },
    onNeedReload() {
      if (reloadInitiated) {
        window.location.reload();
      } else {
        void checkForAppUpdate({ force: true });
      }
    },
    onOfflineReady() {
      patchSnapshot({ offlineReady: true });
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      swRegistration = registration;

      if (registration.waiting) {
        void checkForAppUpdate({ force: true });
      }

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            void checkForAppUpdate({ force: true });
          }
        });
      });

      void warmOfflineStartPage();
    },
    onRegisterError(error) {
      console.warn('[ShabdaFun PWA] Service worker registration error:', error);
    },
  });

  // Check once on app open
  void checkForAppUpdate({ force: true });

  // Periodic background version check while the app is open (every 60 seconds when visible)
  window.setInterval(() => {
    if (document.visibilityState === 'hidden') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    void checkForAppUpdate();
  }, VERSION_CHECK_INTERVAL_MS);

  // Check immediately whenever the learner returns to the app (Android PWA resume, tab switch, bfcache)
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        void checkForAppUpdate();
      }
    });
  }
  window.addEventListener('focus', () => {
    void checkForAppUpdate();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      void checkForAppUpdate({ force: true });
    }
  });
}

export function getPWASnapshot(): PWASnapshot {
  return snapshot;
}

export function subscribePWA(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Persists the user's "Update Later" dismissal for the currently offered version
 * so the same notification will NOT reappear after refresh, restart, or navigation.
 * A genuinely newer version with a different buildId will still notify once.
 */
export function dismissPendingPWAUpdate(): void {
  if (reloadInitiated || snapshot.isUpdating) return;
  const updateId = snapshot.latestBuildId?.trim();
  if (updateId) {
    writeDismissedUpdateRecord({
      updateId,
      version: snapshot.latestVersion || snapshot.currentVersion,
      dismissedAt: Date.now(),
    });
  }
  patchSnapshot({
    needRefresh: false,
    updateStatus: 'dismissed',
    updateError: null,
  });
}

/**
 * Prompts the native Chrome/Edge PWA installation dialog.
 */
export async function triggerPWAInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) {
    return 'unavailable';
  }
  const activePrompt = deferredPrompt;
  deferredPrompt = null;
  window.__sfDeferredInstallPrompt = null;
  patchSnapshot({
    isInstallable: false,
    installStatus: 'prompting',
  });

  try {
    await activePrompt.prompt();
    const { outcome } = await activePrompt.userChoice;
    if (outcome === 'accepted') {
      patchSnapshot({
        installStatus: snapshot.isInstalled ? 'installed' : 'accepted-pending',
      });
      return 'accepted';
    }
    patchSnapshot({ installStatus: 'dismissed' });
    return 'dismissed';
  } catch {
    patchSnapshot({ installStatus: 'idle' });
    return 'unavailable';
  }
}

/**
 * Downloads & activates the latest ShabdaFun version cleanly:
 * 1. Verifies network reachability first (never falsely reports success when offline).
 * 2. Updates & activates any waiting Service Worker safely.
 * 3. Clears ONLY obsolete application shell caches (never deletes audio, IndexedDB, or learner data).
 * 4. Reloads cleanly to run and verify the newly deployed version.
 */
export async function applyPendingPWAUpdate(): Promise<void> {
  if (reloadInitiated) return;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    patchSnapshot({
      isOnline: false,
      isUpdating: false,
      updateStatus: 'failed',
      updateError:
        'An internet connection is required to download the new version. Connect to the internet and tap Retry Update.',
    });
    return;
  }

  reloadInitiated = true;
  patchSnapshot({
    isUpdating: true,
    updateStatus: 'updating',
    updateError: null,
  });

  try {
    // 1. Verify the server is reachable and fetch the latest deployed build manifest
    const liveManifest = await fetchLiveVersionManifest(8000);
    if (!liveManifest && !swRegistration?.waiting) {
      throw new Error('offline-or-unreachable');
    }

    const targetBuildId = liveManifest?.buildId ?? snapshot.latestBuildId ?? null;

    // If the server already matches the running build and no newer worker is waiting, finish cleanly
    if (liveManifest && !isNewerBuildAvailable(runningVersion, liveManifest)) {
      reloadInitiated = false;
      clearPendingUpdateRecord();
      clearDismissedUpdateRecord();
      patchSnapshot({
        needRefresh: false,
        isUpdating: false,
        updateStatus: 'idle',
        updateError: null,
        latestVersion: liveManifest.version,
        latestBuildId: liveManifest.buildId,
      });
      return;
    }

    // 2. Record pending update attempt with loop guard before reloading
    const existingPending = readPendingUpdateRecord();
    const now = Date.now();
    const sameWindow =
      existingPending &&
      existingPending.targetBuildId === targetBuildId &&
      now - existingPending.attemptedAt <= 20_000;
    writePendingUpdateRecord({
      fromBuildId: runningVersion.buildId,
      targetBuildId,
      attemptedAt: now,
      reloadCount: sameWindow ? existingPending.reloadCount + 1 : 1,
    });

    // 3. Refresh Service Worker registration and activate waiting worker if present
    let controllerChangedPromise: Promise<boolean> | null = null;
    if (swRegistration) {
      try {
        await swRegistration.update();
      } catch {
        // Proceed with existing waiting worker or cache cleanup
      }

      if (swRegistration.waiting) {
        controllerChangedPromise = waitForServiceWorkerControllerChange(2500);
        if (updateSWFn) {
          await updateSWFn(false).catch(() => {});
        }
        try {
          swRegistration.waiting?.postMessage({ type: 'SKIP_WAITING' });
        } catch {
          // ignore
        }
      }
    } else if (updateSWFn) {
      controllerChangedPromise = waitForServiceWorkerControllerChange(1800);
      await updateSWFn(false).catch(() => {});
    }

    // 4. Clear ONLY obsolete app-shell caches (preserving VEXYL audio, images, IndexedDB & Firebase Auth)
    await clearObsoleteAppShellCaches();

    if (controllerChangedPromise) {
      await controllerChangedPromise;
    }

    // 5. Reload cleanly into the newly deployed version
    window.location.reload();
  } catch {
    reloadInitiated = false;
    patchSnapshot({
      isUpdating: false,
      updateStatus: 'failed',
      updateError:
        'An internet connection is required to download the new version. Please check your connection and tap Retry Update.',
    });
  }
}
