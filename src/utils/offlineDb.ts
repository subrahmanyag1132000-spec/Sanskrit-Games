import type { AbhyasaExercise } from '../../shared/abhyasaTypes';
import type { PlayerProgress } from './progress';

export const OFFLINE_DB_NAME = 'shabdafun-offline-v1';
export const OFFLINE_DB_VERSION = 1;

export type OfflineSyncEntityType = 'abhyasa_attempt' | 'arcade_progress';
export type OfflineSyncItemStatus = 'pending' | 'syncing' | 'error';

export interface OfflineSyncQueueEntry {
  /** Globally unique, deterministic idempotency key (e.g. `att_<attemptId>` or `arcade_<uid>`) */
  activityId: string;
  uid: string;
  type: OfflineSyncEntityType;
  payload: unknown;
  createdAtIso: string;
  updatedAtIso: string;
  attempts: number;
  status: OfflineSyncItemStatus;
  lastError?: string | null;
}

export interface OfflineManifestSnapshot {
  key: string;
  schemaVersion?: string;
  generatedAt?: string;
  savedAtIso: string;
  entries: unknown[];
}

export interface OfflineProgressSnapshot {
  key: string; // 'guest' or `uid:<uid>`
  progress: PlayerProgress;
  updatedAtIso: string;
}

export interface OfflineMetaEntry {
  key: string;
  value: unknown;
  updatedAtIso: string;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function isIndexedDBAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

export function openOfflineDb(): Promise<IDBDatabase | null> {
  if (!isIndexedDBAvailable()) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = window.indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);

      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('lessons')) {
          db.createObjectStore('lessons', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('manifests')) {
          db.createObjectStore('manifests', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('progressSnapshots')) {
          db.createObjectStore('progressSnapshots', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('syncQueue')) {
          const store = db.createObjectStore('syncQueue', { keyPath: 'activityId' });
          store.createIndex('by_uid', 'uid', { unique: false });
          store.createIndex('by_status', 'status', { unique: false });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };

      req.onblocked = () => {
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | null> {
  return openOfflineDb().then((db) => {
    if (!db) return null;
    return new Promise<T | null>((resolve) => {
      try {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        let result: T | null = null;
        if (req) {
          req.onsuccess = () => {
            result = req.result ?? null;
          };
          req.onerror = () => {
            result = null;
          };
        }
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  });
}

// -----------------------------------------------------------------------------
// Structured Abhyāsa Lessons (preserves Sanskrit Unicode verbatim)
// -----------------------------------------------------------------------------

export async function saveOfflineLessons(exercises: AbhyasaExercise[]): Promise<boolean> {
  if (!Array.isArray(exercises) || exercises.length === 0) return false;
  const db = await openOfflineDb();
  if (!db) return false;

  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(['lessons', 'meta'], 'readwrite');
      const lessonsStore = tx.objectStore('lessons');
      const metaStore = tx.objectStore('meta');
      for (const ex of exercises) {
        if (ex && ex.id) {
          lessonsStore.put(ex);
        }
      }
      metaStore.put({
        key: 'lessons_saved',
        value: { count: exercises.length },
        updatedAtIso: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadOfflineLessons(): Promise<AbhyasaExercise[]> {
  const result = await runTx<AbhyasaExercise[]>('lessons', 'readonly', (store) => store.getAll());
  if (!Array.isArray(result) || result.length === 0) return [];
  return result.sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
}

export async function countOfflineLessons(): Promise<number> {
  const result = await runTx<number>('lessons', 'readonly', (store) => store.count());
  return typeof result === 'number' ? result : 0;
}

// -----------------------------------------------------------------------------
// Canonical VEXYL Audio Manifest Snapshot
// -----------------------------------------------------------------------------

export async function saveOfflineAudioManifest(entries: unknown[], schemaVersion?: string, generatedAt?: string): Promise<boolean> {
  if (!Array.isArray(entries) || entries.length === 0) return false;
  const snapshot: OfflineManifestSnapshot = {
    key: 'vexyl-primary',
    schemaVersion,
    generatedAt,
    savedAtIso: new Date().toISOString(),
    entries,
  };
  await runTx('manifests', 'readwrite', (store) => store.put(snapshot));
  return true;
}

export async function loadOfflineAudioManifest(): Promise<OfflineManifestSnapshot | null> {
  return runTx<OfflineManifestSnapshot>('manifests', 'readonly', (store) =>
    store.get('vexyl-primary'),
  );
}

// -----------------------------------------------------------------------------
// Progress Snapshots (non-destructive mirror alongside localStorage)
// -----------------------------------------------------------------------------

export async function saveOfflineProgressSnapshot(
  progress: PlayerProgress,
  uid?: string | null,
): Promise<void> {
  const key = uid ? `uid:${uid}` : 'guest';
  const entry: OfflineProgressSnapshot = {
    key,
    progress,
    updatedAtIso: new Date().toISOString(),
  };
  await runTx('progressSnapshots', 'readwrite', (store) => store.put(entry));
}

export async function loadOfflineProgressSnapshot(
  uid?: string | null,
): Promise<OfflineProgressSnapshot | null> {
  const key = uid ? `uid:${uid}` : 'guest';
  return runTx<OfflineProgressSnapshot>('progressSnapshots', 'readonly', (store) =>
    store.get(key),
  );
}

// -----------------------------------------------------------------------------
// Idempotent Offline Sync Queue
// -----------------------------------------------------------------------------

export async function upsertSyncQueueEntry(
  entry: Omit<OfflineSyncQueueEntry, 'updatedAtIso'>,
): Promise<void> {
  const existing = await runTx<OfflineSyncQueueEntry>('syncQueue', 'readonly', (store) =>
    store.get(entry.activityId),
  );
  const nowIso = new Date().toISOString();
  const merged: OfflineSyncQueueEntry = existing
    ? {
        ...existing,
        ...entry,
        createdAtIso: existing.createdAtIso || entry.createdAtIso,
        updatedAtIso: nowIso,
      }
    : {
        ...entry,
        updatedAtIso: nowIso,
      };
  await runTx('syncQueue', 'readwrite', (store) => store.put(merged));
}

export async function listSyncQueueEntries(uid?: string): Promise<OfflineSyncQueueEntry[]> {
  const all = await runTx<OfflineSyncQueueEntry[]>('syncQueue', 'readonly', (store) =>
    store.getAll(),
  );
  if (!Array.isArray(all)) return [];
  const filtered = uid ? all.filter((item) => item.uid === uid) : all;
  return filtered.sort((a, b) => a.createdAtIso.localeCompare(b.createdAtIso));
}

export async function removeSyncQueueEntry(activityId: string): Promise<void> {
  await runTx('syncQueue', 'readwrite', (store) => store.delete(activityId));
}

export async function markSyncQueueEntryError(
  activityId: string,
  errorMessage: string,
): Promise<void> {
  const existing = await runTx<OfflineSyncQueueEntry>('syncQueue', 'readonly', (store) =>
    store.get(activityId),
  );
  if (!existing) return;
  const next: OfflineSyncQueueEntry = {
    ...existing,
    attempts: (existing.attempts ?? 0) + 1,
    status: 'error',
    lastError: errorMessage.slice(0, 280),
    updatedAtIso: new Date().toISOString(),
  };
  await runTx('syncQueue', 'readwrite', (store) => store.put(next));
}

// -----------------------------------------------------------------------------
// Metadata helpers
// -----------------------------------------------------------------------------

export async function setOfflineMeta(key: string, value: unknown): Promise<void> {
  const entry: OfflineMetaEntry = {
    key,
    value,
    updatedAtIso: new Date().toISOString(),
  };
  await runTx('meta', 'readwrite', (store) => store.put(entry));
}

export async function getOfflineMeta<T = unknown>(key: string): Promise<OfflineMetaEntry | null> {
  const res = await runTx<OfflineMetaEntry>('meta', 'readonly', (store) => store.get(key));
  return res as (OfflineMetaEntry & { value: T }) | null;
}

export async function clearOfflineManifestCacheMeta(): Promise<void> {
  await runTx('meta', 'readwrite', (store) => store.delete('pack_status'));
}
