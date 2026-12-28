import React, { type ComponentType } from 'react';
import { shouldDeleteCacheOnAppUpdate } from './appVersion';

const CHUNK_RELOAD_GUARD_KEY = 'shabdafun_chunk_reload_v1';
const CHUNK_RELOAD_WINDOW_MS = 25_000;

export function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? '');
  return /chunkloaderror|loading chunk|failed to fetch dynamically imported module|importing a module script failed|failed to load module script|error loading dynamically imported module|unable to preload css/i.test(
    msg,
  );
}

/**
 * Safely clears ONLY obsolete app-shell Cache Storage buckets (never touches
 * IndexedDB, Firebase Auth, localStorage, or VEXYL audio caches) and triggers
 * at most one clean reload within 25 seconds to recover from stale post-deploy chunks.
 */
export async function attemptStaleChunkRecovery(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }

  try {
    const raw = window.sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY);
    const lastTs = raw ? Number(raw) : 0;
    if (Number.isFinite(lastTs) && Date.now() - lastTs < CHUNK_RELOAD_WINDOW_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(Date.now()));
  } catch {
    // sessionStorage unavailable (private mode) — still allow safe cache cleanup once
  }

  try {
    if ('caches' in window) {
      const names = await window.caches.keys();
      await Promise.all(
        names
          .filter((name) => shouldDeleteCacheOnAppUpdate(name))
          .map((name) => window.caches.delete(name).catch(() => false)),
      );
    }
  } catch {
    // Non-fatal
  }

  window.location.reload();
  return true;
}

/**
 * Wraps React.lazy with:
 * - 1 automatic immediate retry for transient mobile radio hiccups
 * - Safe stale-chunk recovery after a new production deployment
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      return await factory();
    } catch (firstErr) {
      // Brief single retry for flaky mobile cellular handoffs
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        try {
          return await factory();
        } catch (secondErr) {
          if (isChunkLoadError(secondErr) || isChunkLoadError(firstErr)) {
            const reloading = await attemptStaleChunkRecovery();
            if (reloading) {
              // Keep Suspense pending while browser reloads cleanly
              return new Promise<never>(() => {});
            }
          }
          throw secondErr;
        }
      }
      throw firstErr;
    }
  });
}
