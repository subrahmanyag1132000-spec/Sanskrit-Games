import type { AbhyasaExercise } from '../../shared/abhyasaTypes';
import { createSeedAbhyasaExercises } from '../../shared/abhyasaSeedData';
import { SANSKRIT_WORDS } from '../data/sanskritData';
import { getVocabAnimationAssetPath } from '../data/vocabAnimationPaths';
import {
  APPROVED_CLIENT_VOICE_CONFIG,
  type ManifestAssetEntry,
} from './audioAssetManager';
import {
  clearOfflineManifestCacheMeta,
  countOfflineLessons,
  loadOfflineAudioManifest,
  loadOfflineLessons,
  saveOfflineAudioManifest,
  saveOfflineLessons,
  setOfflineMeta,
} from './offlineDb';

export const OFFLINE_MEDIA_CACHES = Object.freeze({
  audio: APPROVED_CLIENT_VOICE_CONFIG.cacheName, // 'shabdafun-vexyl-audio-v2'
  swAudio: 'shabdafun-sw-vexyl-audio-v2',
  images: 'shabdafun-sw-static-images-v1',
  abhyasaAnims: 'shabdafun-sw-abhyasa-anim-v1',
  vocabAnims: 'shabdafun-sw-vocab-anim-v1',
  content: 'shabdafun-sw-content-cache-v2',
});

const ESSENTIAL_FROG_SFX_URLS = [
  { url: '/audio/frog-happy-croak.wav', sizeBytes: 30032 },
  { url: '/audio/frog-gentle-croak.wav', sizeBytes: 30032 },
  { url: '/audio/frog-next-double-croak.wav', sizeBytes: 46346 },
];

export type OfflinePackCategory = 'audio' | 'lessons' | 'visuals';

export interface OfflinePackDefinition {
  id: string;
  title: string;
  sanskritTitle: string;
  description: string;
  category: OfflinePackCategory;
  cacheName: string;
  essential: boolean;
  urls: string[];
  estimatedBytes: number;
  itemCount: number;
  downloadedCount: number;
  downloadedBytes: number;
  status: 'empty' | 'partial' | 'complete';
}

export interface OfflineDownloadProgress {
  packId: string | null;
  label: string;
  completed: number;
  total: number;
  skippedExisting: number;
  failedCount: number;
  bytesDownloaded: number;
  quotaExceeded: boolean;
  error: string | null;
}

export interface OfflineStorageSummary {
  quotaBytes: number | null;
  usageBytes: number | null;
  usagePercent: number | null;
  isPersisted: boolean;
  lessonsCount: number;
  audioClipsCached: number;
  imagesCached: number;
  animsCached: number;
  estimatedMediaBytes: number;
}

export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : mb.toFixed(0)} MB`;
}

function normalizeCacheUrl(rawUrl: string): string {
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return rawUrl;
  }
  const path = rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`;
  return typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
}

function extractUrlList(raw: unknown): ManifestAssetEntry[] {
  if (!raw || typeof raw !== 'object') return [];
  const obj = raw as { assets?: unknown; entries?: unknown };
  const arr = Array.isArray(obj.entries)
    ? obj.entries
    : Array.isArray(obj.assets)
      ? obj.assets
      : [];
  return arr.filter(
    (item): item is ManifestAssetEntry =>
      Boolean(item && typeof item === 'object' && typeof (item as ManifestAssetEntry).publicUrl === 'string'),
  );
}

/**
 * Loads the canonical VEXYL audio manifest from API, static JSON, or IndexedDB fallback.
 * Never generates new audio or calls any TTS endpoint.
 */
export async function loadCanonicalAudioManifestEntries(): Promise<ManifestAssetEntry[]> {
  // 1. Try live static/API manifest when online so new approved clips are discovered
  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    const candidates = ['/api/audio/manifest', '/shabdafun-audio/manifest/audio-manifest.json'];
    for (const url of candidates) {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res.ok) continue;
        const data = (await res.json()) as {
          schemaVersion?: string;
          generatedAt?: string;
          assets?: unknown;
          entries?: unknown;
        };
        const entries = extractUrlList(data);
        if (entries.length > 0) {
          void saveOfflineAudioManifest(entries, data.schemaVersion, data.generatedAt);
          return entries;
        }
      } catch {
        // Fall through to next source
      }
    }
  }

  // 2. Fall back to IndexedDB snapshot for full offline operation
  const idbSnap = await loadOfflineAudioManifest();
  if (idbSnap && Array.isArray(idbSnap.entries) && idbSnap.entries.length > 0) {
    return idbSnap.entries as ManifestAssetEntry[];
  }

  return [];
}

/**
 * Loads structured Abhyāsa exercises from network (saving to IndexedDB),
 * falling back cleanly to IndexedDB and then bundled seed data when offline.
 */
export async function loadAndPersistLessonsOffline(): Promise<AbhyasaExercise[]> {
  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    try {
      const res = await fetch('/api/abhyasa/exercises', { cache: 'no-cache' });
      if (res.ok) {
        const data = (await res.json()) as { exercises?: AbhyasaExercise[] };
        if (Array.isArray(data.exercises) && data.exercises.length > 0) {
          await saveOfflineLessons(data.exercises);
          return data.exercises;
        }
      }
    } catch {
      // Offline — continue to IndexedDB
    }
  }

  const cached = await loadOfflineLessons();
  if (cached.length > 0) {
    return cached;
  }

  const seed = createSeedAbhyasaExercises();
  await saveOfflineLessons(seed);
  return seed;
}

function collectLessonImageUrls(exercises: AbhyasaExercise[]): string[] {
  const urls = new Set<string>();
  for (const ex of exercises) {
    if (ex.coverImageUrl && ex.coverImageUrl.startsWith('/')) {
      urls.add(ex.coverImageUrl);
    }
    if (!Array.isArray(ex.questions)) continue;
    for (const q of ex.questions) {
      if (q.questionMedia?.url && q.questionMedia.url.startsWith('/') && q.questionMedia.type !== 'video') {
        urls.add(q.questionMedia.url);
      }
      if (Array.isArray(q.options)) {
        for (const opt of q.options) {
          if (opt.media?.url && opt.media.url.startsWith('/') && opt.media.type !== 'video') {
            urls.add(opt.media.url);
          }
        }
      }
    }
  }
  return Array.from(urls);
}

function collectEssentialVocabAnimationUrls(): string[] {
  const urls = new Set<string>();
  for (const word of SANSKRIT_WORDS) {
    const path = getVocabAnimationAssetPath(word.id, word.devanagari);
    if (path && path.startsWith('/')) {
      urls.add(path);
    }
  }
  return Array.from(urls);
}

interface AudioGroupBucket {
  id: string;
  title: string;
  sanskritTitle: string;
  description: string;
  essential: boolean;
  urls: Set<string>;
  bytes: number;
  seenUrls: Set<string>;
}

function classifyAudioEntry(entry: ManifestAssetEntry): {
  id: string;
  title: string;
  sanskritTitle: string;
  description: string;
  essential: boolean;
} {
  const sec = (entry.section || '').trim();
  const cat = (entry.category || '').trim().toLowerCase();

  if (sec.includes('Abhyāsa Section 1') || sec.includes('Section 1')) {
    return {
      id: 'audio-abhyasa-sec-1',
      title: 'Abhyāsa Section 1 Audio',
      sanskritTitle: 'अभ्यासः विभागः १',
      description: 'Core names, pronouns, and introductions (VEXYL approved).',
      essential: true,
    };
  }
  if (sec.includes('Abhyāsa Section 2') || sec.includes('Section 2')) {
    return {
      id: 'audio-abhyasa-sec-2',
      title: 'Abhyāsa Section 2 Audio',
      sanskritTitle: 'अभ्यासः विभागः २',
      description: 'Dialogue, questions, and yes/no answers (VEXYL approved).',
      essential: true,
    };
  }
  if (sec.includes('Abhyāsa Section 3') || sec.includes('Abhyāsa Section 4') || cat.includes('abhyasa')) {
    return {
      id: 'audio-abhyasa-other',
      title: 'Abhyāsa Sections 3 & 4 Audio',
      sanskritTitle: 'अभ्यासः विभागौ ३–४',
      description: 'Additional lesson prompts, verbs, and titles.',
      essential: true,
    };
  }
  if (sec.includes('Frog Feedback') || cat.includes('feedback') || entry.storageFolder === 'frog-feedback' || entry.storageFolder === 'feedback') {
    return {
      id: 'audio-essential-feedback',
      title: 'Essential Frog & Feedback Audio',
      sanskritTitle: 'मण्डूक-ध्वनयः',
      description: 'Manduka croaks, encouragement cues, and classroom prompts.',
      essential: true,
    };
  }
  return {
    id: 'audio-vocab-grammar',
    title: 'Vocabulary & Grammar Audio',
    sanskritTitle: 'शब्दाः व्याकरणम् च',
    description: 'Picture wordbook, alphabet, sentences, and Sandhi clips.',
    essential: true,
  };
}

async function getCachedUrlSet(cacheName: string): Promise<Set<string>> {
  const out = new Set<string>();
  if (typeof window === 'undefined' || !('caches' in window)) return out;
  try {
    const cache = await window.caches.open(cacheName);
    const keys = await cache.keys();
    for (const req of keys) {
      out.add(req.url);
      try {
        out.add(new URL(req.url).pathname);
      } catch {
        // ignore invalid URL
      }
    }
  } catch {
    // ignore
  }
  return out;
}

/**
 * Inspects real cached assets and returns accurate lesson-wise offline pack definitions.
 */
export async function inspectOfflinePacks(): Promise<OfflinePackDefinition[]> {
  const [entries, cachedLessonsCount, existingLessons, cachedAudioKeys, cachedImageKeys, cachedAbhyasaAnimKeys, cachedAnimKeys] =
    await Promise.all([
      loadCanonicalAudioManifestEntries(),
      countOfflineLessons(),
      loadOfflineLessons(),
      getCachedUrlSet(OFFLINE_MEDIA_CACHES.audio),
      getCachedUrlSet(OFFLINE_MEDIA_CACHES.images),
      getCachedUrlSet(OFFLINE_MEDIA_CACHES.abhyasaAnims),
      getCachedUrlSet(OFFLINE_MEDIA_CACHES.vocabAnims),
    ]);

  const exercises = existingLessons.length > 0 ? existingLessons : createSeedAbhyasaExercises();
  const packs: OfflinePackDefinition[] = [];

  // 1. Structured Lessons Pack (IndexedDB)
  const totalLessons = exercises.length;
  packs.push({
    id: 'lessons-structured',
    title: 'All Sanskrit Lessons & Quizzes',
    sanskritTitle: 'सर्वे अभ्यासाः',
    description: 'Structured questions, answers, and Unicode text saved in IndexedDB.',
    category: 'lessons',
    cacheName: 'indexeddb:lessons',
    essential: true,
    urls: [],
    estimatedBytes: Math.max(250_000, totalLessons * 32_000),
    itemCount: totalLessons,
    downloadedCount: Math.min(cachedLessonsCount, totalLessons),
    downloadedBytes: Math.min(cachedLessonsCount, totalLessons) * 32_000,
    status:
      cachedLessonsCount >= totalLessons && totalLessons > 0
        ? 'complete'
        : cachedLessonsCount > 0
          ? 'partial'
          : 'empty',
  });

  // 2. Lesson-wise VEXYL Audio Packs (deduplicated by exact publicUrl)
  const buckets = new Map<string, AudioGroupBucket>();

  // Always seed essential frog SFX inside feedback bucket
  const feedbackBucket: AudioGroupBucket = {
    id: 'audio-essential-feedback',
    title: 'Essential Frog & Feedback Audio',
    sanskritTitle: 'मण्डूक-ध्वनयः',
    description: 'Manduka croaks, encouragement cues, and classroom prompts.',
    essential: true,
    urls: new Set<string>(),
    bytes: 0,
    seenUrls: new Set<string>(),
  };
  for (const sfx of ESSENTIAL_FROG_SFX_URLS) {
    feedbackBucket.urls.add(sfx.url);
    feedbackBucket.seenUrls.add(sfx.url);
    feedbackBucket.bytes += sfx.sizeBytes;
  }
  buckets.set(feedbackBucket.id, feedbackBucket);

  const globalSeenUrls = new Set<string>(ESSENTIAL_FROG_SFX_URLS.map((s) => s.url));
  const bytesByUrl = new Map<string, number>();
  for (const sfx of ESSENTIAL_FROG_SFX_URLS) {
    bytesByUrl.set(sfx.url, sfx.sizeBytes);
  }

  for (const entry of entries) {
    const url = entry.publicUrl;
    if (!url || !url.startsWith('/')) continue;
    if (globalSeenUrls.has(url)) continue;
    globalSeenUrls.add(url);

    const meta = classifyAudioEntry(entry);
    let bucket = buckets.get(meta.id);
    if (!bucket) {
      bucket = {
        ...meta,
        urls: new Set<string>(),
        bytes: 0,
        seenUrls: new Set<string>(),
      };
      buckets.set(meta.id, bucket);
    }
    if (!bucket.seenUrls.has(url)) {
      bucket.seenUrls.add(url);
      bucket.urls.add(url);
      const sz = typeof entry.fileSizeBytes === 'number' && entry.fileSizeBytes > 0 ? entry.fileSizeBytes : 95_000;
      bucket.bytes += sz;
      bytesByUrl.set(url, sz);
    }
  }

  const audioOrder = [
    'audio-essential-feedback',
    'audio-abhyasa-sec-1',
    'audio-abhyasa-sec-2',
    'audio-abhyasa-other',
    'audio-vocab-grammar',
  ];

  for (const id of audioOrder) {
    const bucket = buckets.get(id);
    if (!bucket || bucket.urls.size === 0) continue;
    const urls = Array.from(bucket.urls);
    let downloadedCount = 0;
    let downloadedBytes = 0;
    for (const u of urls) {
      if (cachedAudioKeys.has(u) || cachedAudioKeys.has(normalizeCacheUrl(u))) {
        downloadedCount += 1;
        downloadedBytes += bytesByUrl.get(u) ?? 95_000;
      }
    }
    packs.push({
      id: bucket.id,
      title: bucket.title,
      sanskritTitle: bucket.sanskritTitle,
      description: bucket.description,
      category: 'audio',
      cacheName: OFFLINE_MEDIA_CACHES.audio,
      essential: bucket.essential,
      urls,
      estimatedBytes: bucket.bytes,
      itemCount: urls.length,
      downloadedCount,
      downloadedBytes,
      status:
        downloadedCount >= urls.length && urls.length > 0
          ? 'complete'
          : downloadedCount > 0
            ? 'partial'
            : 'empty',
    });
  }

  // 3. Lesson Covers & Animated Abhyāsa WebPs
  const allLessonMediaUrls = collectLessonImageUrls(exercises);
  const abhyasaAnimUrls = allLessonMediaUrls.filter((u) => /^\/assets\/abhyasa-(anim|l1|l2|l3|l4|l5|l6|l7|l8|l9)\//i.test(u));
  const lessonCoverUrls = allLessonMediaUrls.filter((u) => !/^\/assets\/abhyasa-(anim|l1|l2|l3|l4|l5|l6|l7|l8|l9)\//i.test(u));

  if (lessonCoverUrls.length > 0) {
    let imgDownloaded = 0;
    for (const u of lessonCoverUrls) {
      if (cachedImageKeys.has(u) || cachedImageKeys.has(normalizeCacheUrl(u))) {
        imgDownloaded += 1;
      }
    }
    packs.push({
      id: 'visuals-lesson-images',
      title: 'Lesson Covers & Banners',
      sanskritTitle: 'पाठ-आवरणानि',
      description: 'Cover images for Abhyāsa lessons.',
      category: 'visuals',
      cacheName: OFFLINE_MEDIA_CACHES.images,
      essential: false,
      urls: lessonCoverUrls,
      estimatedBytes: lessonCoverUrls.length * 105_000,
      itemCount: lessonCoverUrls.length,
      downloadedCount: imgDownloaded,
      downloadedBytes: imgDownloaded * 105_000,
      status:
        imgDownloaded >= lessonCoverUrls.length
          ? 'complete'
          : imgDownloaded > 0
            ? 'partial'
            : 'empty',
    });
  }

  if (abhyasaAnimUrls.length > 0) {
    let animDone = 0;
    for (const u of abhyasaAnimUrls) {
      if (cachedAbhyasaAnimKeys.has(u) || cachedAbhyasaAnimKeys.has(normalizeCacheUrl(u))) {
        animDone += 1;
      }
    }
    packs.push({
      id: 'visuals-abhyasa-anims',
      title: 'Abhyāsa Animated Illustrations',
      sanskritTitle: 'अभ्यास-चलचित्राणि',
      description: 'Animated WebP illustrations for every Abhyāsa question and answer option.',
      category: 'visuals',
      cacheName: OFFLINE_MEDIA_CACHES.abhyasaAnims,
      essential: false,
      urls: abhyasaAnimUrls,
      estimatedBytes: abhyasaAnimUrls.length * 28_000,
      itemCount: abhyasaAnimUrls.length,
      downloadedCount: animDone,
      downloadedBytes: animDone * 28_000,
      status:
        animDone >= abhyasaAnimUrls.length
          ? 'complete'
          : animDone > 0
            ? 'partial'
            : 'empty',
    });
  }

  // 4. Lightweight Animated Vocab SVGs (~2 MB total!)
  const animUrls = collectEssentialVocabAnimationUrls();
  if (animUrls.length > 0) {
    let animDownloaded = 0;
    for (const u of animUrls) {
      if (cachedAnimKeys.has(u) || cachedAnimKeys.has(normalizeCacheUrl(u))) {
        animDownloaded += 1;
      }
    }
    packs.push({
      id: 'visuals-vocab-anims',
      title: 'Animated Vocabulary Icons',
      sanskritTitle: 'चलत्-चित्रशब्दाः',
      description: 'Lightweight animated SVG icons for flashcards and games.',
      category: 'visuals',
      cacheName: OFFLINE_MEDIA_CACHES.vocabAnims,
      essential: true,
      urls: animUrls,
      estimatedBytes: animUrls.length * 2_400,
      itemCount: animUrls.length,
      downloadedCount: animDownloaded,
      downloadedBytes: animDownloaded * 2_400,
      status:
        animDownloaded >= animUrls.length
          ? 'complete'
          : animDownloaded > 0
            ? 'partial'
            : 'empty',
    });
  }

  return packs;
}

/**
 * Downloads a single pack into CacheStorage or IndexedDB with deduplication,
 * concurrency cap (4), AbortSignal cancellation, and graceful QuotaExceeded handling.
 */
export async function downloadOfflinePack(
  pack: OfflinePackDefinition,
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: OfflineDownloadProgress) => void;
  } = {},
): Promise<OfflineDownloadProgress> {
  const progress: OfflineDownloadProgress = {
    packId: pack.id,
    label: pack.title,
    completed: 0,
    total: Math.max(1, pack.itemCount),
    skippedExisting: 0,
    failedCount: 0,
    bytesDownloaded: 0,
    quotaExceeded: false,
    error: null,
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    progress.error = 'Connect to the internet once to download offline lessons and audio.';
    options.onProgress?.({ ...progress });
    return progress;
  }

  // Special case: structured lessons in IndexedDB
  if (pack.category === 'lessons') {
    options.onProgress?.({ ...progress });
    const exercises = await loadAndPersistLessonsOffline();
    progress.total = Math.max(1, exercises.length);
    progress.completed = exercises.length;
    progress.bytesDownloaded = exercises.length * 32_000;
    await setOfflineMeta('lessons_pack_complete', {
      count: exercises.length,
      completedAtIso: new Date().toISOString(),
    });
    options.onProgress?.({ ...progress });
    return progress;
  }

  if (typeof window === 'undefined' || !('caches' in window)) {
    progress.error = 'Offline cache storage is not available in this browser.';
    options.onProgress?.({ ...progress });
    return progress;
  }

  const cache = await window.caches.open(pack.cacheName);
  const existingKeys = await getCachedUrlSet(pack.cacheName);
  const uniqueUrls = Array.from(new Set(pack.urls));
  progress.total = uniqueUrls.length;
  options.onProgress?.({ ...progress });

  let cursor = 0;
  const concurrency = Math.min(4, Math.max(1, uniqueUrls.length));

  const worker = async () => {
    while (cursor < uniqueUrls.length) {
      if (options.signal?.aborted || progress.quotaExceeded) return;
      const idx = cursor++;
      const url = uniqueUrls[idx];
      const absUrl = normalizeCacheUrl(url);

      if (existingKeys.has(url) || existingKeys.has(absUrl)) {
        progress.skippedExisting += 1;
        progress.completed += 1;
        if (progress.completed % 6 === 0 || progress.completed === progress.total) {
          options.onProgress?.({ ...progress });
        }
        continue;
      }

      try {
        const res = await fetch(url, {
          cache: 'default',
          signal: options.signal,
        });
        if (!res.ok) {
          progress.failedCount += 1;
          progress.completed += 1;
          options.onProgress?.({ ...progress });
          continue;
        }
        const blob = await res.blob();
        if (blob.size < 32) {
          progress.failedCount += 1;
          progress.completed += 1;
          options.onProgress?.({ ...progress });
          continue;
        }
        const storedResponse = new Response(blob, {
          status: 200,
          headers: {
            'Content-Type': res.headers.get('content-type') || 'application/octet-stream',
            'Cache-Control': 'public, max-age=31536000, immutable',
          },
        });
        await cache.put(absUrl, storedResponse);
        existingKeys.add(absUrl);
        progress.bytesDownloaded += blob.size;
        progress.completed += 1;
      } catch (err: unknown) {
        const name = (err as { name?: string })?.name ?? '';
        if (name === 'AbortError') return;
        if (name === 'QuotaExceededError') {
          progress.quotaExceeded = true;
          progress.error =
            'Device storage is full. Free up space or remove optional lesson images, then try again.';
          options.onProgress?.({ ...progress });
          return;
        }
        progress.failedCount += 1;
        progress.completed += 1;
      }

      if (progress.completed % 3 === 0 || progress.completed === progress.total) {
        options.onProgress?.({ ...progress });
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  if (!options.signal?.aborted && !progress.quotaExceeded) {
    await setOfflineMeta(`pack_${pack.id}`, {
      completed: progress.completed,
      total: progress.total,
      failedCount: progress.failedCount,
      updatedAtIso: new Date().toISOString(),
    });
  }

  options.onProgress?.({ ...progress });
  return progress;
}

/**
 * Downloads ALL essential offline packs sequentially with unified live progress.
 */
export async function downloadAllEssentialOfflineContent(
  packs: OfflinePackDefinition[],
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: OfflineDownloadProgress) => void;
  } = {},
): Promise<OfflineDownloadProgress> {
  const essentialPacks = packs.filter((p) => p.essential);
  const totalItems = essentialPacks.reduce((s, p) => s + Math.max(1, p.itemCount), 0);
  let completedOverall = 0;
  let skippedOverall = 0;
  let failedOverall = 0;
  let bytesOverall = 0;

  for (const pack of essentialPacks) {
    if (options.signal?.aborted) break;
    const baseCompleted = completedOverall;
    const res = await downloadOfflinePack(pack, {
      signal: options.signal,
      onProgress: (sub) => {
        options.onProgress?.({
          packId: pack.id,
          label: pack.title,
          completed: baseCompleted + sub.completed,
          total: totalItems,
          skippedExisting: skippedOverall + sub.skippedExisting,
          failedCount: failedOverall + sub.failedCount,
          bytesDownloaded: bytesOverall + sub.bytesDownloaded,
          quotaExceeded: sub.quotaExceeded,
          error: sub.error,
        });
      },
    });
    completedOverall += res.completed;
    skippedOverall += res.skippedExisting;
    failedOverall += res.failedCount;
    bytesOverall += res.bytesDownloaded;
    if (res.quotaExceeded || res.error) {
      return {
        packId: pack.id,
        label: pack.title,
        completed: completedOverall,
        total: totalItems,
        skippedExisting: skippedOverall,
        failedCount: failedOverall,
        bytesDownloaded: bytesOverall,
        quotaExceeded: res.quotaExceeded,
        error: res.error,
      };
    }
  }

  return {
    packId: null,
    label: 'Essential offline content ready',
    completed: totalItems,
    total: totalItems,
    skippedExisting: skippedOverall,
    failedCount: failedOverall,
    bytesDownloaded: bytesOverall,
    quotaExceeded: false,
    error: null,
  };
}

/**
 * Queries real browser storage quota/usage & persistent storage status.
 */
export async function getOfflineStorageSummary(): Promise<OfflineStorageSummary> {
  let quotaBytes: number | null = null;
  let usageBytes: number | null = null;
  let isPersisted = false;

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      if (typeof navigator.storage.estimate === 'function') {
        const est = await navigator.storage.estimate();
        quotaBytes = typeof est.quota === 'number' ? est.quota : null;
        usageBytes = typeof est.usage === 'number' ? est.usage : null;
      }
      if (typeof navigator.storage.persisted === 'function') {
        isPersisted = await navigator.storage.persisted();
      }
    } catch {
      // Ignore restricted iframe errors
    }
  }

  const [lessonsCount, audioKeys, imageKeys, abhyasaAnimKeys, animKeys] = await Promise.all([
    countOfflineLessons(),
    getCachedUrlSet(OFFLINE_MEDIA_CACHES.audio),
    getCachedUrlSet(OFFLINE_MEDIA_CACHES.images),
    getCachedUrlSet(OFFLINE_MEDIA_CACHES.abhyasaAnims),
    getCachedUrlSet(OFFLINE_MEDIA_CACHES.vocabAnims),
  ]);

  // Each URL appears twice in getCachedUrlSet (full URL + pathname), so divide safely
  const uniqueAudioCount = Math.round(audioKeys.size / 2);
  const uniqueImageCount = Math.round(imageKeys.size / 2);
  const uniqueAbhyasaAnimCount = Math.round(abhyasaAnimKeys.size / 2);
  const uniqueAnimCount = Math.round(animKeys.size / 2);
  const estimatedMediaBytes =
    uniqueAudioCount * 102_000 +
    uniqueImageCount * 105_000 +
    uniqueAbhyasaAnimCount * 28_000 +
    uniqueAnimCount * 2_400;

  return {
    quotaBytes,
    usageBytes,
    usagePercent:
      quotaBytes && usageBytes !== null && quotaBytes > 0
        ? Math.min(100, Math.round((usageBytes / quotaBytes) * 100))
        : null,
    isPersisted,
    lessonsCount,
    audioClipsCached: uniqueAudioCount,
    imagesCached: uniqueImageCount + uniqueAbhyasaAnimCount,
    animsCached: uniqueAnimCount,
    estimatedMediaBytes,
  };
}

export async function requestPersistentOfflineStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

/**
 * Safely deletes ONLY downloaded media caches (audio, images, vocab & Abhyāsa animations).
 * STRICTLY NEVER deletes learner scores, stars, coins, achievements, IndexedDB progress/syncQueue,
 * localStorage, or Firebase Auth sessions!
 */
export async function removeDownloadedOfflineMedia(): Promise<void> {
  if (typeof window !== 'undefined' && 'caches' in window) {
    const namesToDelete = [
      OFFLINE_MEDIA_CACHES.audio,
      OFFLINE_MEDIA_CACHES.swAudio,
      OFFLINE_MEDIA_CACHES.images,
      OFFLINE_MEDIA_CACHES.abhyasaAnims,
      OFFLINE_MEDIA_CACHES.vocabAnims,
    ];
    await Promise.all(namesToDelete.map((name) => window.caches.delete(name).catch(() => false)));
  }
  await clearOfflineManifestCacheMeta();
}
