import { registerSW } from 'virtual:pwa-register';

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

export interface PWASnapshot {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isEmbedded: boolean;
  installStatus: PWAInstallStatus;
  needRefresh: boolean;
  offlineReady: boolean;
  isUpdating: boolean;
}

declare global {
  interface Window {
    __sfDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
    __sfAppInstalled?: boolean;
  }
}

type Listener = () => void;

const listeners = new Set<Listener>();
let initialized = false;
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let reloadInitiated = false;

let snapshot: PWASnapshot = {
  isInstallable: false,
  isInstalled: false,
  isIOS: false,
  isAndroid: false,
  isEmbedded: false,
  installStatus: 'idle',
  needRefresh: false,
  offlineReady: false,
  isUpdating: false,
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
 * Initializes PWA install-prompt capture and safe, prompt-driven Service Worker updates.
 * Safe to call multiple times (runs once per page lifetime).
 */
export function initPWAManager(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS =
    /iphone|ipad|ipod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  const isAndroid = /android/.test(ua);

  let isEmbedded = false;
  try {
    isEmbedded = window.self !== window.top;
  } catch {
    isEmbedded = true;
  }

  // Pick up any beforeinstallprompt captured in index.html before React booted
  if (window.__sfDeferredInstallPrompt) {
    deferredPrompt = window.__sfDeferredInstallPrompt;
  }

  const initiallyInstalled = detectStandalone();
  patchSnapshot({
    isIOS,
    isAndroid,
    isEmbedded,
    isInstalled: initiallyInstalled,
    isInstallable: Boolean(deferredPrompt) && !initiallyInstalled,
    installStatus: initiallyInstalled ? 'installed' : 'idle',
  });

  // Also check installed related apps on Android Chrome when available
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

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', handleAppInstalled);
  window.addEventListener('shabdafun:pwa-prompt-ready', syncEarlyPrompt);
  window.addEventListener('shabdafun:pwa-installed', handleAppInstalled);
  standaloneQuery?.addEventListener?.('change', handleStandaloneChange);

  // Register Service Worker in safe prompt mode (ZERO automatic reload loops)
  updateSWFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      // Show a safe user-triggered update banner instead of interrupting or reload-looping
      patchSnapshot({ needRefresh: true });
    },
    onNeedReload() {
      // Only reload if the user explicitly tapped "Update Now" (guards against reload loops)
      if (reloadInitiated) {
        window.location.reload();
      } else {
        patchSnapshot({ needRefresh: true });
      }
    },
    onOfflineReady() {
      patchSnapshot({ offlineReady: true });
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      // Check for waiting updates gently on startup and when returning to foreground (>= 5 min throttle)
      void registration.update().catch(() => {});
      if (typeof document !== 'undefined') {
        let lastCheckAt = Date.now();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState !== 'visible') return;
          const now = Date.now();
          if (now - lastCheckAt < 5 * 60 * 1000) return;
          lastCheckAt = now;
          void registration.update().catch(() => {});
        });
      }
    },
    onRegisterError(error) {
      console.warn('[ShabdaFun PWA] Service worker registration error:', error);
    },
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
 * Prompts the native Chrome/Edge PWA installation dialog.
 * Never fabricates an "installed" state until the browser confirms via appinstalled / standalone.
 */
export async function triggerPWAInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) {
    return 'unavailable';
  }
  const activePrompt = deferredPrompt;
  // A BeforeInstallPromptEvent can only be prompted once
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
      // Wait honestly for Chrome's `appinstalled` event rather than faking immediate completion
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
 * Safely activates a waiting Service Worker update ONLY when explicitly triggered by the user.
 */
export async function applyPendingPWAUpdate(): Promise<void> {
  if (reloadInitiated || !updateSWFn) return;
  reloadInitiated = true;
  patchSnapshot({ isUpdating: true });
  try {
    await updateSWFn(true);
    // Fallback if controllerchange/onNeedReload already activated cleanly
    window.setTimeout(() => {
      if (snapshot.isUpdating) {
        window.location.reload();
      }
    }, 1500);
  } catch {
    reloadInitiated = false;
    patchSnapshot({ isUpdating: false });
  }
}

export function dismissPWAUpdateBanner(): void {
  patchSnapshot({ needRefresh: false });
}
