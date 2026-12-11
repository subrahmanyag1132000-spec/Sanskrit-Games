/**
 * Per-Learner Six-Hour Word Recognition Repetition Control Engine
 *
 * Ensures that once a Sanskrit word has been shown to a learner in Word Recognition,
 * the same word is NOT shown again to that learner for 6 full hours (21,600,000 ms).
 *
 * Key guarantees:
 * - Strict per-learner isolation (keyed by authenticated UID or local guest ID)
 * - Timestamp-based eligibility (nowMs - lastShownAtMs >= 6 hours)
 * - Prefers never-seen words first, then least-recently-seen eligible words
 * - Randomized order within recency bands + zero consecutive duplicate words
 * - Never permanently hides words: after 6 hours they automatically re-enter the eligible pool
 * - Graceful empty-pool cooldown calculation (nextEligibleAtMs & countdown) when every
 *   word in the selected topic/pool is currently within its 6-hour window
 * - Conflict-free multi-device merge (keeps latest exposure timestamp per word, bounded <= 500 keys)
 */

export const SIX_HOURS_MS = 6 * 60 * 60 * 1000; // 21,600,000 ms
export const MAX_STORED_WORD_HISTORY_ENTRIES = 500;

export interface WordRecognitionHistoryState {
  uid: string;
  /** Map of wordId -> epoch ms timestamp when the word was last shown to this learner */
  seenAtMs: Record<string, number>;
  /** Most recently shown wordId (used to guarantee no consecutive duplicate even across sessions) */
  lastWordId: string | null;
  syncVersion: number;
  updatedAtIso: string;
}

export interface EligibleWordSelectionOptions<T extends { id: string }> {
  pool: readonly T[];
  count: number;
  history: WordRecognitionHistoryState | null | undefined;
  nowMs?: number;
  /** Optional extra word ID to avoid placing first (e.g., previous round's final word) */
  avoidConsecutiveId?: string | null;
  /** Injectable RNG for deterministic unit testing (defaults to Math.random) */
  rng?: () => number;
}

export interface EligibleWordSelectionResult<T extends { id: string }> {
  selected: T[];
  eligibleCount: number;
  blockedCount: number;
  totalPoolCount: number;
  allExhausted: boolean;
  /** Earliest epoch ms when at least one blocked word in this pool becomes eligible again */
  nextEligibleAtMs: number | null;
  /** Milliseconds remaining until the earliest blocked word unlocks (0 if any word is eligible) */
  remainingCooldownMs: number;
}

export function createEmptyWordRecognitionHistory(
  uid: string,
  nowMs = Date.now(),
): WordRecognitionHistoryState {
  return {
    uid,
    seenAtMs: {},
    lastWordId: null,
    syncVersion: 0,
    updatedAtIso: new Date(nowMs).toISOString(),
  };
}

/**
 * Sanitizes and bounds the seenAtMs map to <= MAX_STORED_WORD_HISTORY_ENTRIES
 * keeping the most recent exposure timestamps so Firestore documents stay compact (< 15 KB).
 */
export function boundWordHistoryMap(
  rawMap: Record<string, number> | null | undefined,
  maxEntries = MAX_STORED_WORD_HISTORY_ENTRIES,
): Record<string, number> {
  if (!rawMap || typeof rawMap !== 'object') return {};
  const validEntries: Array<[string, number]> = [];
  for (const [wordId, ts] of Object.entries(rawMap)) {
    if (
      typeof wordId === 'string' &&
      wordId.length > 0 &&
      wordId.length <= 80 &&
      typeof ts === 'number' &&
      Number.isFinite(ts) &&
      ts > 0
    ) {
      validEntries.push([wordId, Math.round(ts)]);
    }
  }
  if (validEntries.length <= maxEntries) {
    return Object.fromEntries(validEntries);
  }
  // Keep the most recent timestamps (preserving all active 6h locks + recent recency ranking)
  validEntries.sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(validEntries.slice(0, maxEntries));
}

/**
 * Returns true if the given word is currently eligible to be shown to the learner
 * (either never shown, or shown at least 6 hours ago).
 */
export function isWordEligibleForLearner(
  wordId: string,
  history: WordRecognitionHistoryState | null | undefined,
  nowMs = Date.now(),
  cooldownMs = SIX_HOURS_MS,
): boolean {
  const seenTs = history?.seenAtMs?.[wordId];
  if (typeof seenTs !== 'number' || !Number.isFinite(seenTs) || seenTs <= 0) {
    return true;
  }
  return nowMs - seenTs >= cooldownMs;
}

/**
 * Returns milliseconds remaining until a specific word unlocks (0 if already eligible).
 */
export function getWordRemainingCooldownMs(
  wordId: string,
  history: WordRecognitionHistoryState | null | undefined,
  nowMs = Date.now(),
  cooldownMs = SIX_HOURS_MS,
): number {
  const seenTs = history?.seenAtMs?.[wordId];
  if (typeof seenTs !== 'number' || !Number.isFinite(seenTs) || seenTs <= 0) {
    return 0;
  }
  const unlockAt = seenTs + cooldownMs;
  return unlockAt > nowMs ? unlockAt - nowMs : 0;
}

/**
 * Records that one or more words have been shown to the learner at `nowMs`.
 * Returns a fresh immutable history state ready for local cache + Firestore sync.
 */
export function recordShownWordsInHistory(
  prev: WordRecognitionHistoryState | null | undefined,
  uid: string,
  wordIds: string | readonly string[],
  nowMs = Date.now(),
): WordRecognitionHistoryState {
  const ids = (Array.isArray(wordIds) ? wordIds : [wordIds]).filter(
    (id): id is string => typeof id === 'string' && id.trim().length > 0 && id.length <= 80,
  );
  const base = prev && prev.uid === uid ? prev : createEmptyWordRecognitionHistory(uid, nowMs);
  if (ids.length === 0) return base;

  const nextSeen: Record<string, number> = { ...base.seenAtMs };
  const stamp = Math.round(nowMs);
  for (const id of ids) {
    const existing = nextSeen[id] ?? 0;
    nextSeen[id] = Math.max(existing, stamp);
  }

  return {
    uid,
    seenAtMs: boundWordHistoryMap(nextSeen),
    lastWordId: ids[ids.length - 1],
    syncVersion: (base.syncVersion ?? 0) + 1,
    updatedAtIso: new Date(stamp).toISOString(),
  };
}

/**
 * Conflict-free multi-device merge of two per-learner WordRecognitionHistoryState snapshots.
 * Always keeps the latest exposure timestamp per word so a word seen on Device A is
 * immediately respected on Device B for the full 6 hours.
 */
export function mergeWordRecognitionHistories(
  remote: WordRecognitionHistoryState | null | undefined,
  local: WordRecognitionHistoryState | null | undefined,
  uid: string,
  nowMs = Date.now(),
): WordRecognitionHistoryState {
  const mergedSeen: Record<string, number> = {};
  for (const src of [remote?.seenAtMs, local?.seenAtMs]) {
    if (!src) continue;
    for (const [wordId, ts] of Object.entries(src)) {
      if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
        mergedSeen[wordId] = Math.max(mergedSeen[wordId] ?? 0, Math.round(ts));
      }
    }
  }

  const remoteTs = remote?.updatedAtIso ? Date.parse(remote.updatedAtIso) : 0;
  const localTs = local?.updatedAtIso ? Date.parse(local.updatedAtIso) : 0;
  const lastWordId =
    localTs >= remoteTs
      ? (local?.lastWordId ?? remote?.lastWordId ?? null)
      : (remote?.lastWordId ?? local?.lastWordId ?? null);

  return {
    uid,
    seenAtMs: boundWordHistoryMap(mergedSeen),
    lastWordId,
    syncVersion: Math.max(remote?.syncVersion ?? 0, local?.syncVersion ?? 0) + 1,
    updatedAtIso: new Date(nowMs).toISOString(),
  };
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Selects up to `count` eligible words from `pool` strictly respecting the 6-hour rule:
 * 1. Filters out every word whose timestamp is within the past 6 hours.
 * 2. Deduplicates pool items by `id`.
 * 3. Prioritizes never-seen words (shuffled randomly), then previously-seen-over-6h-ago
 *    words grouped into least-recently-seen bands (shuffled within bands so order feels
 *    fresh & unpredictable rather than rigid FIFO).
 * 4. Guarantees no consecutive duplicate with `avoidConsecutiveId` / `history.lastWordId`
 *    whenever >= 2 eligible words exist.
 * 5. When 0 eligible words remain, returns `selected: []`, `allExhausted: true`, and
 *    exact `nextEligibleAtMs` + `remainingCooldownMs` for a friendly learner waiting state.
 */
export function selectEligibleRecognitionWords<T extends { id: string }>(
  opts: EligibleWordSelectionOptions<T>,
): EligibleWordSelectionResult<T> {
  const nowMs = opts.nowMs ?? Date.now();
  const rng = opts.rng ?? Math.random;
  const seenMap = opts.history?.seenAtMs ?? {};

  // Deduplicate pool by word id while preserving valid entries
  const uniquePool: T[] = [];
  const poolSeenIds = new Set<string>();
  for (const item of opts.pool) {
    if (!item?.id || poolSeenIds.has(item.id)) continue;
    poolSeenIds.add(item.id);
    uniquePool.push(item);
  }

  const neverSeen: T[] = [];
  const eligiblePreviouslySeen: Array<{ item: T; seenAt: number }> = [];
  let earliestUnlockMs: number | null = null;
  let blockedCount = 0;

  for (const item of uniquePool) {
    const ts = seenMap[item.id];
    if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) {
      neverSeen.push(item);
    } else if (nowMs - ts >= SIX_HOURS_MS) {
      eligiblePreviouslySeen.push({ item, seenAt: ts });
    } else {
      blockedCount++;
      const unlockAt = ts + SIX_HOURS_MS;
      if (earliestUnlockMs === null || unlockAt < earliestUnlockMs) {
        earliestUnlockMs = unlockAt;
      }
    }
  }

  const totalEligible = neverSeen.length + eligiblePreviouslySeen.length;

  if (totalEligible === 0) {
    const remaining = earliestUnlockMs !== null ? Math.max(0, earliestUnlockMs - nowMs) : 0;
    return {
      selected: [],
      eligibleCount: 0,
      blockedCount,
      totalPoolCount: uniquePool.length,
      allExhausted: uniquePool.length > 0,
      nextEligibleAtMs: earliestUnlockMs,
      remainingCooldownMs: remaining,
    };
  }

  // Band 1: Never-seen words in fresh random order
  const orderedEligible: T[] = [...shuffleWithRng(neverSeen, rng)];

  // Band 2: Seen > 6 hours ago — prefer oldest first, randomized in gentle recency buckets
  if (eligiblePreviouslySeen.length > 0) {
    eligiblePreviouslySeen.sort((a, b) => a.seenAt - b.seenAt);
    const bucketSize = Math.max(4, Math.ceil(eligiblePreviouslySeen.length / 3));
    for (let i = 0; i < eligiblePreviouslySeen.length; i += bucketSize) {
      const slice = eligiblePreviouslySeen.slice(i, i + bucketSize).map((e) => e.item);
      orderedEligible.push(...shuffleWithRng(slice, rng));
    }
  }

  // Prevent consecutive duplicate with previous word if another eligible word exists
  const avoidId = opts.avoidConsecutiveId ?? opts.history?.lastWordId ?? null;
  if (avoidId && orderedEligible.length > 1 && orderedEligible[0].id === avoidId) {
    const swapIdx = orderedEligible.findIndex((item) => item.id !== avoidId);
    if (swapIdx > 0) {
      [orderedEligible[0], orderedEligible[swapIdx]] = [
        orderedEligible[swapIdx],
        orderedEligible[0],
      ];
    }
  }

  const desired = Math.max(0, Math.min(opts.count, orderedEligible.length));
  return {
    selected: orderedEligible.slice(0, desired),
    eligibleCount: totalEligible,
    blockedCount,
    totalPoolCount: uniquePool.length,
    allExhausted: false,
    nextEligibleAtMs: null,
    remainingCooldownMs: 0,
  };
}

/**
 * Formats a cooldown duration cleanly for children & parents (e.g. "4h 18m", "23m", "< 1m").
 */
export function formatCooldownDuration(remainingMs: number): string {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return 'ready now';
  const totalMinutes = Math.ceil(remainingMs / 60_000);
  if (totalMinutes < 1) return 'less than 1 min';
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}
