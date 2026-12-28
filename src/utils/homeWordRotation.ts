import { SANSKRIT_WORDS, type SanskritWord } from '../data/sanskritData';
import { getVocabAnimationAssetPath } from '../data/vocabAnimationPaths';
import { loadCachedVocabAnimation } from './vocabAnimationCache';

const STORAGE_KEY = 'shabdafun_home_word_bag_v1';

interface PersistedWordBag {
  queue: string[];
  lastWordId: string | null;
}

/**
 * Returns true strictly for genuine vocabulary words (never sentences, questions,
 * or entries missing Sanskrit/English text or a verified visual animation).
 */
export function isEligibleHomeSpotlightWord(word: SanskritWord): boolean {
  const dev = word.devanagari?.trim() ?? '';
  const en = word.english?.trim() ?? '';
  const ph = word.phonetic?.trim() ?? '';
  if (!dev || !en || !ph) return false;
  if (/[?।!]/.test(dev)) return false;
  if (dev.split(/\s+/).length > 3) return false;
  return Boolean(getVocabAnimationAssetPath(word.id, dev));
}

let cachedEligibleWords: SanskritWord[] | null = null;
let cachedEligibleMap: Map<string, SanskritWord> | null = null;

export function getEligibleHomeSpotlightWords(): SanskritWord[] {
  if (!cachedEligibleWords) {
    cachedEligibleWords = SANSKRIT_WORDS.filter(isEligibleHomeSpotlightWord);
    cachedEligibleMap = new Map(cachedEligibleWords.map((w) => [w.id, w]));
  }
  return cachedEligibleWords;
}

function getEligibleMap(): Map<string, SanskritWord> {
  if (!cachedEligibleMap) {
    getEligibleHomeSpotlightWords();
  }
  return cachedEligibleMap!;
}

/**
 * Fisher-Yates shuffle that optionally guarantees the first item does not equal `avoidFirstId`.
 */
export function buildShuffledWordIds(
  words: readonly SanskritWord[],
  avoidFirstId?: string | null,
  randomFn: () => number = Math.random,
): string[] {
  const ids = words.map((w) => w.id);
  for (let i = ids.length - 1; i > 0; i -= 1) {
    const j = Math.floor(randomFn() * (i + 1));
    const tmp = ids[i];
    ids[i] = ids[j];
    ids[j] = tmp;
  }
  if (avoidFirstId && ids.length > 1 && ids[0] === avoidFirstId) {
    const swapIdx = 1 + Math.floor(randomFn() * (ids.length - 1));
    const tmp = ids[0];
    ids[0] = ids[swapIdx];
    ids[swapIdx] = tmp;
  }
  return ids;
}

function readBag(storage: Storage | null): PersistedWordBag {
  if (!storage) return { queue: [], lastWordId: null };
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { queue: [], lastWordId: null };
    const parsed = JSON.parse(raw) as Partial<PersistedWordBag>;
    const validIds = getEligibleMap();
    const queue = Array.isArray(parsed.queue)
      ? parsed.queue.filter((id): id is string => typeof id === 'string' && validIds.has(id))
      : [];
    const lastWordId =
      typeof parsed.lastWordId === 'string' && validIds.has(parsed.lastWordId)
        ? parsed.lastWordId
        : null;
    return { queue, lastWordId };
  } catch {
    return { queue: [], lastWordId: null };
  }
}

function writeBag(storage: Storage | null, bag: PersistedWordBag): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(bag));
  } catch {
    // Ignore private-mode / quota storage failures gracefully
  }
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted storage access
  }
  return null;
}

/**
 * Selects the next Sanskrit vocabulary word from a persisted full-collection shuffle bag.
 * Guarantees:
 * - Rotates through all eligible vocabulary entries before repeating
 * - Never repeats the immediately preceding word across Home visits, Next taps, or app restarts
 */
export function pickNextHomeWord(
  currentWordId?: string | null,
  options?: { storage?: Storage | null; randomFn?: () => number },
): SanskritWord {
  const eligible = getEligibleHomeSpotlightWords();
  const byId = getEligibleMap();
  if (eligible.length === 0) {
    return SANSKRIT_WORDS[0];
  }

  const storage = options && 'storage' in options ? (options.storage ?? null) : getSafeStorage();
  const randomFn = options?.randomFn ?? Math.random;
  const avoidId = currentWordId ?? null;

  let bag = readBag(storage);
  const effectiveAvoid = avoidId ?? bag.lastWordId;

  // Ensure bag has a valid next entry; reshuffle a complete deck when empty
  if (bag.queue.length === 0) {
    bag = {
      queue: buildShuffledWordIds(eligible, effectiveAvoid, randomFn),
      lastWordId: bag.lastWordId,
    };
  }

  // Pull next entry while preventing immediate repetition
  let chosenId: string | undefined;
  const deferred: string[] = [];

  while (bag.queue.length > 0) {
    const candidate = bag.queue.shift()!;
    if (!byId.has(candidate)) continue;
    if (effectiveAvoid && candidate === effectiveAvoid && eligible.length > 1) {
      deferred.push(candidate);
      continue;
    }
    chosenId = candidate;
    break;
  }

  if (!chosenId) {
    const freshQueue = buildShuffledWordIds(eligible, effectiveAvoid, randomFn);
    chosenId = freshQueue.shift() ?? eligible[0].id;
    bag.queue = freshQueue;
  } else if (deferred.length > 0) {
    // Put any skipped boundary word back near the end of the bag so it isn't lost
    bag.queue.push(...deferred);
  }

  bag.lastWordId = chosenId;
  writeBag(storage, bag);

  return byId.get(chosenId) ?? eligible[0];
}

/**
 * Preloads the next 1–2 upcoming spotlight word animations in the background
 * so tapping "Next" transitions instantaneously without waiting for network fetch.
 */
export function preloadUpcomingHomeWords(count = 2): void {
  const storage = getSafeStorage();
  const bag = readBag(storage);
  const byId = getEligibleMap();

  for (const id of bag.queue.slice(0, count)) {
    const word = byId.get(id);
    if (!word) continue;
    const assetPath = getVocabAnimationAssetPath(word.id, word.devanagari);
    if (assetPath) {
      void loadCachedVocabAnimation(assetPath);
    }
  }
}
