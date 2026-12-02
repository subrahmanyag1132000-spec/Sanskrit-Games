export interface DailyLeaderboardEntry {
  id: string;
  dateKey: string;
  playerName: string;
  avatarEmoji: string;
  score: number;
  total: number;
  timeSeconds: number;
  bonusStars: number;
  streak: number;
  completedAt: number;
}

const LEADERBOARD_STORAGE_KEY = 'shabdafun_daily_leaderboard_v1';
const PLAYER_NAME_STORAGE_KEY = 'shabdafun_player_name_v1';
const PLAYER_AVATAR_STORAGE_KEY = 'shabdafun_player_avatar_v1';

export const LEADERBOARD_AVATARS = ['🐸', '🦉', '🐘', '🦚', '🦁', '🪷', '⭐', '🚀'] as const;

type LeaderboardStore = Record<string, DailyLeaderboardEntry[]>;

function loadStore(): LeaderboardStore {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LEADERBOARD_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as LeaderboardStore;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveStore(store: LeaderboardStore): void {
  if (typeof window === 'undefined') return;
  try {
    // Keep only the most recent 14 days so localStorage stays lean
    const keys = Object.keys(store).sort().slice(-14);
    const trimmed: LeaderboardStore = {};
    for (const k of keys) {
      trimmed[k] = store[k];
    }
    window.localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota issues
  }
}

export function sortLeaderboardEntries(entries: DailyLeaderboardEntry[]): DailyLeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.timeSeconds !== b.timeSeconds) return a.timeSeconds - b.timeSeconds;
    return a.completedAt - b.completedAt;
  });
}

export function getTopDailyScores(dateKey: string, limit = 5): DailyLeaderboardEntry[] {
  const store = loadStore();
  const list = Array.isArray(store[dateKey]) ? store[dateKey] : [];
  return sortLeaderboardEntries(list).slice(0, limit);
}

export function addDailyLeaderboardScore(
  entry: Omit<DailyLeaderboardEntry, 'id' | 'completedAt'>,
): { created: DailyLeaderboardEntry; topFive: DailyLeaderboardEntry[]; rank: number } {
  const store = loadStore();
  const existing = Array.isArray(store[entry.dateKey]) ? store[entry.dateKey] : [];

  const cleanName = entry.playerName.trim().slice(0, 24) || 'Explorer';
  const created: DailyLeaderboardEntry = {
    ...entry,
    playerName: cleanName,
    id: `${entry.dateKey}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    completedAt: Date.now(),
  };

  const merged = sortLeaderboardEntries([...existing, created]).slice(0, 50);
  store[entry.dateKey] = merged;
  saveStore(store);

  const rank = merged.findIndex((item) => item.id === created.id) + 1;
  return {
    created,
    topFive: merged.slice(0, 5),
    rank,
  };
}

export function loadSavedPlayerName(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePlayerProfile(name: string, avatarEmoji: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, name.trim().slice(0, 24));
    window.localStorage.setItem(PLAYER_AVATAR_STORAGE_KEY, avatarEmoji);
  } catch {
    // Ignore storage issues
  }
}

export function loadSavedPlayerAvatar(): string {
  if (typeof window === 'undefined') return LEADERBOARD_AVATARS[0];
  try {
    return window.localStorage.getItem(PLAYER_AVATAR_STORAGE_KEY) ?? LEADERBOARD_AVATARS[0];
  } catch {
    return LEADERBOARD_AVATARS[0];
  }
}
