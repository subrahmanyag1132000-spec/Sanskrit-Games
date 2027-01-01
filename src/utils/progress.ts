import type { GameId } from '../data/sanskritData';
import { saveOfflineProgressSnapshot } from './offlineDb';

export interface DailyChallengeRecord {
  score: number;
  total: number;
  bonusStarsEarned: number;
}

export interface ActivityLogEntry {
  id: string;
  title: string;
  kind: 'game' | 'daily' | 'pronunciation' | 'wordbook' | 'realm';
  score?: number;
  starsEarned: number;
  coinsEarned: number;
  timestamp: string;
}

export interface PlayerProgress {
  stars: number;
  coins: number;
  xp: number;
  studentName: string;
  gamesCompleted: number;
  bestScores: Partial<Record<GameId, number>>;
  bestStars?: Partial<Record<GameId, number>>;
  learnedWordIds: string[];
  favoriteWordIds: string[];
  practicedPronunciationIds: string[];
  pronunciationAttempts: number;
  gamesPlayedIds: GameId[];
  completedDailyDates: string[];
  dailyResults: Record<string, DailyChallengeRecord>;
  unlockedRealmIds: string[];
  completedRealmIds: string[];
  activityHistory: ActivityLogEntry[];
}

const STORAGE_KEY = 'shabdafun_progress_v1';
const UID_STORAGE_PREFIX = 'shabdafun_progress_uid_v1_';
const GUEST_MIGRATED_BY_UID_KEY = 'shabdafun_guest_migrated_uid_v1';
const GUEST_FAVS_MERGED_PREFIX = 'shabdafun_guest_favs_merged_v1_';

export const DEFAULT_PROGRESS: PlayerProgress = {
  stars: 0,
  coins: 0,
  xp: 0,
  studentName: '',
  gamesCompleted: 0,
  bestScores: {},
  bestStars: {},
  learnedWordIds: [],
  favoriteWordIds: [],
  practicedPronunciationIds: [],
  pronunciationAttempts: 0,
  gamesPlayedIds: [],
  completedDailyDates: [],
  dailyResults: {},
  unlockedRealmIds: ['lotus-pond'],
  completedRealmIds: [],
  activityHistory: [],
};

export function computePlayerXp(p: Pick<
  PlayerProgress,
  'stars' | 'learnedWordIds' | 'practicedPronunciationIds' | 'gamesCompleted' | 'completedDailyDates' | 'xp'
>): number {
  const derived =
    p.stars * 25 +
    p.learnedWordIds.length * 10 +
    (p.practicedPronunciationIds?.length ?? 0) * 20 +
    p.gamesCompleted * 20 +
    p.completedDailyDates.length * 40;
  return Math.max(typeof p.xp === 'number' ? p.xp : 0, derived);
}

function parseProgressJson(raw: string | null): PlayerProgress {
  if (!raw) return DEFAULT_PROGRESS;
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const stars = typeof parsed.stars === 'number' ? parsed.stars : 0;
    const learnedWordIds = Array.isArray(parsed.learnedWordIds) ? parsed.learnedWordIds : [];
    const favoriteWordIds = Array.isArray(parsed.favoriteWordIds)
      ? Array.from(new Set(parsed.favoriteWordIds.filter((id): id is string => typeof id === 'string' && id.length > 0))).slice(0, 900)
      : [];
    const practicedPronunciationIds = Array.isArray(parsed.practicedPronunciationIds)
      ? parsed.practicedPronunciationIds
      : [];
    const gamesCompleted = typeof parsed.gamesCompleted === 'number' ? parsed.gamesCompleted : 0;
    const completedDailyDates = Array.isArray(parsed.completedDailyDates)
      ? parsed.completedDailyDates
      : [];

    const inferredCoins =
      typeof parsed.coins === 'number' ? parsed.coins : Math.max(0, stars * 15);
    const inferredXp = computePlayerXp({
      stars,
      learnedWordIds,
      practicedPronunciationIds,
      gamesCompleted,
      completedDailyDates,
      xp: typeof parsed.xp === 'number' ? parsed.xp : 0,
    });

    const unlockedRealmIds = Array.isArray(parsed.unlockedRealmIds)
      ? Array.from(new Set(['lotus-pond', ...parsed.unlockedRealmIds]))
      : ['lotus-pond'];

    return {
      stars,
      coins: inferredCoins,
      xp: inferredXp,
      studentName: typeof parsed.studentName === 'string' ? parsed.studentName : '',
      gamesCompleted,
      bestScores: parsed.bestScores ?? {},
      bestStars: parsed.bestStars ?? {},
      learnedWordIds,
      favoriteWordIds,
      practicedPronunciationIds,
      pronunciationAttempts:
        typeof parsed.pronunciationAttempts === 'number' ? parsed.pronunciationAttempts : 0,
      gamesPlayedIds: Array.isArray(parsed.gamesPlayedIds) ? parsed.gamesPlayedIds : [],
      completedDailyDates,
      dailyResults:
        parsed.dailyResults && typeof parsed.dailyResults === 'object' ? parsed.dailyResults : {},
      unlockedRealmIds,
      completedRealmIds: Array.isArray(parsed.completedRealmIds) ? parsed.completedRealmIds : [],
      activityHistory: Array.isArray(parsed.activityHistory)
        ? parsed.activityHistory.slice(0, 20)
        : [],
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function loadProgress(uid?: string | null): PlayerProgress {
  if (typeof window === 'undefined') return DEFAULT_PROGRESS;
  try {
    const key = uid ? `${UID_STORAGE_PREFIX}${uid}` : STORAGE_KEY;
    return parseProgressJson(window.localStorage.getItem(key));
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveProgress(progress: PlayerProgress, uid?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const key = uid ? `${UID_STORAGE_PREFIX}${uid}` : STORAGE_KEY;
    window.localStorage.setItem(key, JSON.stringify(progress));
  } catch {
    // Ignore storage quota issues
  }
  void saveOfflineProgressSnapshot(progress, uid).catch(() => {
    // Non-blocking IndexedDB mirror
  });
}

export function hasSubstantiveProgress(p: PlayerProgress): boolean {
  return (
    p.stars > 0 ||
    p.gamesCompleted > 0 ||
    p.learnedWordIds.length > 0 ||
    p.favoriteWordIds.length > 0 ||
    p.practicedPronunciationIds.length > 0 ||
    p.completedDailyDates.length > 0 ||
    p.completedRealmIds.length > 0
  );
}

/**
 * Safely returns unclaimed local guest progress ONLY if it has real progress and
 * has never been migrated to another authenticated UID on this browser.
 */
export function getMigratableGuestProgress(targetUid: string): PlayerProgress | null {
  if (typeof window === 'undefined') return null;
  try {
    const alreadyMigratedBy = window.localStorage.getItem(GUEST_MIGRATED_BY_UID_KEY);
    if (alreadyMigratedBy && alreadyMigratedBy !== targetUid) {
      return null;
    }
    const guest = parseProgressJson(window.localStorage.getItem(STORAGE_KEY));
    return hasSubstantiveProgress(guest) ? guest : null;
  } catch {
    return null;
  }
}

export function markGuestProgressMigrated(uid: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_MIGRATED_BY_UID_KEY, uid);
  } catch {
    // Ignore storage errors
  }
}

const GUEST_TRANSFER_PREF_KEY = 'shabdafun_guest_transfer_pref_v1';

export interface GuestProgressSummary {
  stars: number;
  gamesCompleted: number;
  learnedWords: number;
  favoriteWords: number;
}

export function getGuestProgressSummary(): GuestProgressSummary | null {
  if (typeof window === 'undefined') return null;
  try {
    const guest = parseProgressJson(window.localStorage.getItem(STORAGE_KEY));
    if (!hasSubstantiveProgress(guest)) return null;
    return {
      stars: guest.stars,
      gamesCompleted: guest.gamesCompleted,
      learnedWords: guest.learnedWordIds.length,
      favoriteWords: guest.favoriteWordIds.length,
    };
  } catch {
    return null;
  }
}

export function shouldTransferGuestProgress(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.sessionStorage.getItem(GUEST_TRANSFER_PREF_KEY) !== 'skip';
  } catch {
    return true;
  }
}

export function setGuestTransferPreference(shouldTransfer: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (shouldTransfer) {
      window.sessionStorage.removeItem(GUEST_TRANSFER_PREF_KEY);
    } else {
      window.sessionStorage.setItem(GUEST_TRANSFER_PREF_KEY, 'skip');
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Returns guest favoriteWordIds that have NOT yet been merged into this signed-in account,
 * allowing safe union-merging into existing Google accounts without overwriting progress
 * or re-adding words the user later removed.
 */
export function getUnmergedGuestFavoriteIds(targetUid: string): string[] {
  if (typeof window === 'undefined' || !targetUid) return [];
  try {
    const guest = parseProgressJson(window.localStorage.getItem(STORAGE_KEY));
    if (guest.favoriteWordIds.length === 0) return [];
    const mergedRaw = window.localStorage.getItem(`${GUEST_FAVS_MERGED_PREFIX}${targetUid}`);
    const alreadyMerged = new Set<string>(
      mergedRaw ? (JSON.parse(mergedRaw) as string[]) : [],
    );
    return guest.favoriteWordIds.filter((id) => !alreadyMerged.has(id));
  } catch {
    return [];
  }
}

export function markGuestFavoriteIdsMerged(targetUid: string, mergedIds: readonly string[]): void {
  if (typeof window === 'undefined' || !targetUid || mergedIds.length === 0) return;
  try {
    const key = `${GUEST_FAVS_MERGED_PREFIX}${targetUid}`;
    const existingRaw = window.localStorage.getItem(key);
    const existing: string[] = existingRaw ? (JSON.parse(existingRaw) as string[]) : [];
    const next = Array.from(new Set([...existing, ...mergedIds])).slice(0, 900);
    window.localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function playerProgressToCloudPayload(p: PlayerProgress) {
  const bestScores: Record<string, number> = {};
  for (const [k, v] of Object.entries(p.bestScores ?? {})) {
    if (typeof v === 'number' && Number.isFinite(v)) bestScores[k] = Math.max(0, Math.round(v));
  }
  const bestStars: Record<string, number> = {};
  for (const [k, v] of Object.entries(p.bestStars ?? {})) {
    if (typeof v === 'number' && Number.isFinite(v)) bestStars[k] = Math.min(3, Math.max(0, Math.round(v)));
  }
  return {
    stars: Math.max(0, Math.round(p.stars)),
    coins: Math.max(0, Math.round(p.coins)),
    xp: computePlayerXp(p),
    gamesCompleted: Math.max(0, Math.round(p.gamesCompleted)),
    bestScores,
    bestStars,
    learnedWordIds: Array.from(new Set(p.learnedWordIds)).slice(0, 400),
    favoriteWordIds: Array.from(new Set(p.favoriteWordIds ?? [])).slice(0, 900),
    practicedPronunciationIds: Array.from(new Set(p.practicedPronunciationIds)).slice(0, 400),
    pronunciationAttempts: Math.max(0, Math.round(p.pronunciationAttempts)),
    gamesPlayedIds: Array.from(new Set(p.gamesPlayedIds)).slice(0, 20),
    completedDailyDates: Array.from(new Set(p.completedDailyDates)).slice(0, 500),
    dailyResults: p.dailyResults ?? {},
    unlockedRealmIds: Array.from(new Set(['lotus-pond', ...p.unlockedRealmIds])).slice(0, 20),
    completedRealmIds: Array.from(new Set(p.completedRealmIds)).slice(0, 20),
    activityHistory: (p.activityHistory ?? []).slice(0, 40).map((entry) => ({
      id: entry.id,
      title: entry.title.slice(0, 120),
      kind: entry.kind,
      ...(typeof entry.score === 'number' ? { score: entry.score } : {}),
      starsEarned: Math.max(0, Math.round(entry.starsEarned)),
      coinsEarned: Math.max(0, Math.round(entry.coinsEarned)),
      timestamp: Number.isFinite(Date.parse(entry.timestamp)) ? Date.parse(entry.timestamp) : Date.now(),
    })),
  };
}

export function cloudProgressToPlayerProgress(
  cloud: {
    stars: number;
    coins: number;
    xp: number;
    gamesCompleted: number;
    bestScores: Record<string, number>;
    bestStars: Record<string, number>;
    learnedWordIds: string[];
    favoriteWordIds?: string[];
    practicedPronunciationIds: string[];
    pronunciationAttempts: number;
    gamesPlayedIds: string[];
    completedDailyDates: string[];
    dailyResults: Record<string, DailyChallengeRecord>;
    unlockedRealmIds: string[];
    completedRealmIds: string[];
    activityHistory: Array<{
      id: string;
      title: string;
      kind: ActivityLogEntry['kind'];
      score?: number;
      starsEarned: number;
      coinsEarned: number;
      timestamp: number;
    }>;
  },
  studentName: string,
): PlayerProgress {
  const mapped: PlayerProgress = {
    stars: cloud.stars,
    coins: cloud.coins,
    xp: cloud.xp,
    studentName,
    gamesCompleted: cloud.gamesCompleted,
    bestScores: cloud.bestScores as Partial<Record<GameId, number>>,
    bestStars: cloud.bestStars as Partial<Record<GameId, number>>,
    learnedWordIds: cloud.learnedWordIds,
    favoriteWordIds: Array.isArray(cloud.favoriteWordIds)
      ? Array.from(new Set(cloud.favoriteWordIds)).slice(0, 900)
      : [],
    practicedPronunciationIds: cloud.practicedPronunciationIds,
    pronunciationAttempts: cloud.pronunciationAttempts,
    gamesPlayedIds: cloud.gamesPlayedIds as GameId[],
    completedDailyDates: cloud.completedDailyDates,
    dailyResults: cloud.dailyResults,
    unlockedRealmIds: Array.from(new Set(['lotus-pond', ...cloud.unlockedRealmIds])),
    completedRealmIds: cloud.completedRealmIds,
    activityHistory: (cloud.activityHistory ?? []).slice(0, 20).map((entry) => ({
      id: entry.id,
      title: entry.title,
      kind: entry.kind,
      ...(typeof entry.score === 'number' ? { score: entry.score } : {}),
      starsEarned: entry.starsEarned,
      coinsEarned: entry.coinsEarned,
      timestamp: new Date(entry.timestamp || Date.now()).toISOString(),
    })),
  };
  mapped.xp = computePlayerXp(mapped);
  return mapped;
}

export function appendActivity(
  history: readonly ActivityLogEntry[],
  entry: Omit<ActivityLogEntry, 'id' | 'timestamp'>,
): ActivityLogEntry[] {
  const next: ActivityLogEntry = {
    ...entry,
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
  };
  return [next, ...history].slice(0, 20);
}

/**
 * Progressive Learning Levels (1–6) with Official Sanskrit Achievement Certificates.
 */
export interface LearningLevel {
  level: number;
  sanskritTitle: string;
  englishTitle: string;
  certificateTitle: string;
  description: string;
  minStarsToComplete: number;
  minXpToComplete: number;
  emoji: string;
  accent: StickerAccent;
  sealColor: string;
}

export const LEARNING_LEVELS: LearningLevel[] = [
  {
    level: 1,
    sanskritTitle: 'अङ्कुरः',
    englishTitle: 'Sanskrit Sprout',
    certificateTitle: 'Level 1 · अङ्कुरः (Sanskrit Sprout)',
    description: 'Begin your journey with spoken Sanskrit words and first arcade games.',
    minStarsToComplete: 3,
    minXpToComplete: 80,
    emoji: '🌱',
    accent: 'emerald',
    sealColor: '#059669',
  },
  {
    level: 2,
    sanskritTitle: 'पल्लवः',
    englishTitle: 'Leaf Explorer',
    certificateTitle: 'Level 2 · पल्लवः (Leaf Explorer)',
    description: 'Match pictures, assemble Devanagari syllables, and grow your vocabulary.',
    minStarsToComplete: 10,
    minXpToComplete: 260,
    emoji: '🍃',
    accent: 'sky',
    sealColor: '#0284C7',
  },
  {
    level: 3,
    sanskritTitle: 'कमलम्',
    englishTitle: 'Lotus Learner',
    certificateTitle: 'Level 3 · कमलम् (Lotus Learner)',
    description: 'Master एकवचनम् and बहुवचनम् forms and speak Sanskrit aloud with clarity.',
    minStarsToComplete: 20,
    minXpToComplete: 520,
    emoji: '🪷',
    accent: 'rose',
    sealColor: '#E11D48',
  },
  {
    level: 4,
    sanskritTitle: 'शिल्पी',
    englishTitle: 'Word Builder',
    certificateTitle: 'Level 4 · शिल्पी (Word Builder)',
    description: 'Conquer memory tables, word hunts, and daily Sanskrit quests.',
    minStarsToComplete: 35,
    minXpToComplete: 900,
    emoji: '🧱',
    accent: 'amber',
    sealColor: '#D97706',
  },
  {
    level: 5,
    sanskritTitle: 'विद्वान्',
    englishTitle: 'Sandhi Scholar',
    certificateTitle: 'Level 5 · विद्वान् (Sandhi Scholar)',
    description: 'Apply real Pāṇini Sandhi sūtras and shine across every learning realm.',
    minStarsToComplete: 55,
    minXpToComplete: 1450,
    emoji: '⚡',
    accent: 'violet',
    sealColor: '#7C3AED',
  },
  {
    level: 6,
    sanskritTitle: 'महाविद्वान्',
    englishTitle: 'Sanskrit Master',
    certificateTitle: 'Level 6 · महाविद्वान् (Sanskrit Master)',
    description: 'Achieve supreme mastery across vocabulary, pronunciation, वचनम्, and Sandhi!',
    minStarsToComplete: 85,
    minXpToComplete: 2200,
    emoji: '🏆',
    accent: 'orange',
    sealColor: '#EA580C',
  },
];

export function isLevelCompleted(progress: PlayerProgress, level: LearningLevel): boolean {
  const xp = computePlayerXp(progress);
  return progress.stars >= level.minStarsToComplete || xp >= level.minXpToComplete;
}

export function getCompletedLearningLevels(progress: PlayerProgress): LearningLevel[] {
  return LEARNING_LEVELS.filter((lvl) => isLevelCompleted(progress, lvl));
}

export function getCurrentLearningLevelInfo(progress: PlayerProgress): {
  current: LearningLevel;
  next: LearningLevel | null;
  xp: number;
  progressPct: number;
} {
  const xp = computePlayerXp(progress);
  let activeIndex = 0;
  for (let i = 0; i < LEARNING_LEVELS.length; i++) {
    if (isLevelCompleted(progress, LEARNING_LEVELS[i])) {
      activeIndex = Math.min(i + 1, LEARNING_LEVELS.length - 1);
    }
  }
  const current = LEARNING_LEVELS[activeIndex];
  const next = activeIndex < LEARNING_LEVELS.length - 1 ? LEARNING_LEVELS[activeIndex + 1] : null;
  const prevXp = activeIndex > 0 ? LEARNING_LEVELS[activeIndex - 1].minXpToComplete : 0;
  const targetXp = current.minXpToComplete;
  const span = Math.max(1, targetXp - prevXp);
  const progressPct = isLevelCompleted(progress, current)
    ? 100
    : Math.min(99, Math.max(0, Math.round(((xp - prevXp) / span) * 100)));

  return { current, next, xp, progressPct };
}

/**
 * Adventure Map: 6 Themed Sanskrit Learning Environments
 */
export type RealmActionTarget =
  | { type: 'game'; gameId: GameId; chitraMode?: 'picture-match' | 'vachana-match' }
  | { type: 'speak' }
  | { type: 'wordbook' };

export interface AdventureRealm {
  id: string;
  order: number;
  title: string;
  sanskritName: string;
  environmentTag: string;
  description: string;
  unlockStars: number;
  unlockCoinsCost: number;
  rewardCoins: number;
  emoji: string;
  accent: StickerAccent;
  target: RealmActionTarget;
  isCompleted: (p: PlayerProgress) => boolean;
}

export const ADVENTURE_REALMS: AdventureRealm[] = [
  {
    id: 'lotus-pond',
    order: 1,
    title: 'Lotus Pond',
    sanskritName: 'कमल-तडागः',
    environmentTag: 'Starter Realm · Audio Word Hop',
    description: 'Leap across sunny lily pads with Manduka and match spoken Sanskrit words to their pictures.',
    unlockStars: 0,
    unlockCoinsCost: 0,
    rewardCoins: 40,
    emoji: '🪷',
    accent: 'emerald',
    target: { type: 'game', gameId: 'manduka-hop' },
    isCompleted: (p) =>
      p.completedRealmIds.includes('lotus-pond') || p.gamesPlayedIds.includes('manduka-hop'),
  },
  {
    id: 'mango-orchard',
    order: 2,
    title: 'Mango Orchard',
    sanskritName: 'आम्र-वनम्',
    environmentTag: 'Picture Drag & Match',
    description: 'Drag colourful Sanskrit word tiles onto matching fruits, animals, birds, and nature pictures.',
    unlockStars: 3,
    unlockCoinsCost: 50,
    rewardCoins: 50,
    emoji: '🥭',
    accent: 'orange',
    target: { type: 'game', gameId: 'chitra-match', chitraMode: 'picture-match' },
    isCompleted: (p) =>
      p.completedRealmIds.includes('mango-orchard') || p.gamesPlayedIds.includes('chitra-match'),
  },
  {
    id: 'syllable-village',
    order: 3,
    title: 'Syllable Village',
    sanskritName: 'अक्षर-ग्रामः',
    environmentTag: 'Devanagari Builder',
    description: 'Snap golden Devanagari akṣara blocks together to construct real Sanskrit words.',
    unlockStars: 6,
    unlockCoinsCost: 90,
    rewardCoins: 60,
    emoji: '🏘️',
    accent: 'amber',
    target: { type: 'game', gameId: 'shabda-blocks' },
    isCompleted: (p) =>
      p.completedRealmIds.includes('syllable-village') || p.gamesPlayedIds.includes('shabda-blocks'),
  },
  {
    id: 'plural-pavilion',
    order: 4,
    title: 'Plural Pavilion',
    sanskritName: 'बहुवचन-मण्डपः',
    environmentTag: 'एकवचनम् → बहुवचनम् Mastery',
    description: 'Pair one thing (एकवचनम्) with many things (बहुवचनम्) across masculine, feminine, and neuter nouns.',
    unlockStars: 10,
    unlockCoinsCost: 130,
    rewardCoins: 70,
    emoji: '🏛️',
    accent: 'sky',
    target: { type: 'game', gameId: 'chitra-match', chitraMode: 'vachana-match' },
    isCompleted: (p) =>
      p.completedRealmIds.includes('plural-pavilion') ||
      (p.bestScores['chitra-match'] ?? 0) >= 500,
  },
  {
    id: 'voice-grove',
    order: 5,
    title: 'Whispering Grove',
    sanskritName: 'वाक्-उद्यानम्',
    environmentTag: 'Microphone Pronunciation Studio',
    description: 'Speak Sanskrit words aloud into your microphone and earn stars and coins from Manduka!',
    unlockStars: 14,
    unlockCoinsCost: 170,
    rewardCoins: 80,
    emoji: '🎙️',
    accent: 'rose',
    target: { type: 'speak' },
    isCompleted: (p) =>
      p.completedRealmIds.includes('voice-grove') || p.practicedPronunciationIds.length >= 3,
  },
  {
    id: 'panini-peak',
    order: 6,
    title: 'Pāṇini Peak',
    sanskritName: 'पाणिनि-शिखरम्',
    environmentTag: 'Grand Sandhi Summit',
    description: 'Climb the starry summit to fuse Sanskrit words with authentic Pāṇini Sandhi sūtras!',
    unlockStars: 20,
    unlockCoinsCost: 220,
    rewardCoins: 100,
    emoji: '🏔️',
    accent: 'violet',
    target: { type: 'game', gameId: 'sandhi-lab' },
    isCompleted: (p) =>
      p.completedRealmIds.includes('panini-peak') || p.gamesPlayedIds.includes('sandhi-lab'),
  },
];

export function isRealmUnlocked(progress: PlayerProgress, realm: AdventureRealm): boolean {
  if (realm.unlockStars === 0) return true;
  if (progress.unlockedRealmIds.includes(realm.id)) return true;
  return progress.stars >= realm.unlockStars;
}

/**
 * Returns the 0–3 earned stars for a game tile using stored bestStars,
 * gracefully inferring from existing saved bestScores for returning players.
 */
export function getEarnedStarsForGame(progress: PlayerProgress, gameId: GameId): number {
  const stored = progress.bestStars?.[gameId];
  if (typeof stored === 'number' && stored > 0) {
    return Math.min(3, Math.max(1, Math.round(stored)));
  }
  const bestScore = progress.bestScores[gameId];
  if (bestScore !== undefined) {
    if (bestScore >= 850) return 3;
    if (bestScore >= 450) return 2;
    return 1;
  }
  if (progress.gamesPlayedIds.includes(gameId)) {
    return 1;
  }
  return 0;
}

export type StickerAccent = 'amber' | 'orange' | 'emerald' | 'sky' | 'violet' | 'rose' | 'teal';

export interface StickerBadge {
  id: string;
  title: string;
  sanskritName: string;
  description: string;
  emoji: string;
  accent: StickerAccent;
  check: (p: PlayerProgress) => boolean;
  getProgress: (p: PlayerProgress) => { current: number; target: number; label: string };
}

export const STICKER_BADGES: StickerBadge[] = [
  {
    id: 'first-star',
    title: 'First Spark',
    sanskritName: 'प्रथमा तारा',
    description: 'Earn your first star in any Sanskrit game.',
    emoji: '⭐',
    accent: 'amber',
    check: (p) => p.stars >= 1,
    getProgress: (p) => ({ current: Math.min(1, p.stars), target: 1, label: `${Math.min(1, p.stars)}/1 star` }),
  },
  {
    id: 'daily-challenger',
    title: 'Daily Scholar',
    sanskritName: 'दैनिकसाधकः',
    description: 'Finish a Daily Sanskrit Challenge to earn bonus stars.',
    emoji: '☀️',
    accent: 'orange',
    check: (p) => p.completedDailyDates.length >= 1,
    getProgress: (p) => ({
      current: Math.min(1, p.completedDailyDates.length),
      target: 1,
      label: `${Math.min(1, p.completedDailyDates.length)}/1 daily`,
    }),
  },
  {
    id: 'lotus-leaper',
    title: 'Lotus Leaper',
    sanskritName: 'मण्डूकमित्रम्',
    description: 'Complete a pond adventure in Manduka Hop.',
    emoji: '🐸',
    accent: 'emerald',
    check: (p) => p.gamesPlayedIds.includes('manduka-hop'),
    getProgress: (p) => {
      const done = p.gamesPlayedIds.includes('manduka-hop') ? 1 : 0;
      return { current: done, target: 1, label: `${done}/1 round` };
    },
  },
  {
    id: 'chitra-matcher',
    title: 'Chitra Match Master',
    sanskritName: 'चित्र-शिल्पी',
    description: 'Complete a round of Chitra Drag & Match.',
    emoji: '🧩',
    accent: 'orange',
    check: (p) => p.gamesPlayedIds.includes('chitra-match'),
    getProgress: (p) => {
      const done = p.gamesPlayedIds.includes('chitra-match') ? 1 : 0;
      return { current: done, target: 1, label: `${done}/1 round` };
    },
  },
  {
    id: 'voice-champion',
    title: 'Clear Sanskrit Voice',
    sanskritName: 'सुमधुरा वाक्',
    description: 'Pronounce 5 Sanskrit words clearly in the Speaking Studio.',
    emoji: '🎙️',
    accent: 'rose',
    check: (p) => p.practicedPronunciationIds.length >= 5,
    getProgress: (p) => ({
      current: Math.min(5, p.practicedPronunciationIds.length),
      target: 5,
      label: `${Math.min(5, p.practicedPronunciationIds.length)}/5 spoken`,
    }),
  },
  {
    id: 'block-architect',
    title: 'Block Builder',
    sanskritName: 'अक्षरशिल्पी',
    description: 'Assemble Sanskrit words in Shabda Blocks.',
    emoji: '🧱',
    accent: 'amber',
    check: (p) => p.gamesPlayedIds.includes('shabda-blocks'),
    getProgress: (p) => {
      const done = p.gamesPlayedIds.includes('shabda-blocks') ? 1 : 0;
      return { current: done, target: 1, label: `${done}/1 round` };
    },
  },
  {
    id: 'memory-owl',
    title: 'Memory Champion',
    sanskritName: 'स्मृतिविजेता',
    description: 'Clear a full table in Smriti Cards.',
    emoji: '🃏',
    accent: 'sky',
    check: (p) => p.gamesPlayedIds.includes('smriti-cards'),
    getProgress: (p) => {
      const done = p.gamesPlayedIds.includes('smriti-cards') ? 1 : 0;
      return { current: done, target: 1, label: `${done}/1 table` };
    },
  },
  {
    id: 'sandhi-wizard',
    title: 'Sandhi Inventor',
    sanskritName: 'सन्धिशिल्पी',
    description: 'Fuse compound Sanskrit words in Sandhi Sparks.',
    emoji: '⚡',
    accent: 'violet',
    check: (p) => p.gamesPlayedIds.includes('sandhi-lab'),
    getProgress: (p) => {
      const done = p.gamesPlayedIds.includes('sandhi-lab') ? 1 : 0;
      return { current: done, target: 1, label: `${done}/1 lab` };
    },
  },
  {
    id: 'word-detective',
    title: 'Treasure Finder',
    sanskritName: 'शब्दान्वेषी',
    description: 'Find all hidden words in Shabda Khoj.',
    emoji: '🦉',
    accent: 'rose',
    check: (p) => p.gamesPlayedIds.includes('word-seek'),
    getProgress: (p) => {
      const done = p.gamesPlayedIds.includes('word-seek') ? 1 : 0;
      return { current: done, target: 1, label: `${done}/1 hunt` };
    },
  },
  {
    id: 'word-collector',
    title: 'Word Explorer',
    sanskritName: 'कोषयात्री',
    description: 'Mark 5 or more words as learned in the Picture Wordbook.',
    emoji: '📖',
    accent: 'emerald',
    check: (p) => p.learnedWordIds.length >= 5,
    getProgress: (p) => ({
      current: Math.min(5, p.learnedWordIds.length),
      target: 5,
      label: `${Math.min(5, p.learnedWordIds.length)}/5 words`,
    }),
  },
  {
    id: 'coin-collector',
    title: 'Gold Coin Keeper',
    sanskritName: 'सुवर्ण-कोषः',
    description: 'Collect 250 Sanskrit Gold Coins across games and speaking practice.',
    emoji: '🪙',
    accent: 'amber',
    check: (p) => p.coins >= 250,
    getProgress: (p) => ({
      current: Math.min(250, p.coins),
      target: 250,
      label: `${Math.min(250, p.coins)}/250 coins`,
    }),
  },
  {
    id: 'star-scholar',
    title: 'Sanskrit Star',
    sanskritName: 'संस्कृततारा',
    description: 'Collect 25 total stars across the arcade.',
    emoji: '🏆',
    accent: 'amber',
    check: (p) => p.stars >= 25,
    getProgress: (p) => ({
      current: Math.min(25, p.stars),
      target: 25,
      label: `${Math.min(25, p.stars)}/25 stars`,
    }),
  },
];
