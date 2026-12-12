import type { AbhyasaExercise, AbhyasaTopicId } from './abhyasaTypes.ts';

export type LearnerAgeGroup = '5-7' | '8-10' | '11-14';
export type UserRole = 'learner' | 'admin';
export type AttemptStatus = 'in_progress' | 'completed' | 'abandoned';
export type AttemptMode = 'practice' | 'challenge';
export type ChallengeStatus = 'pending' | 'accepted' | 'declined' | 'completed' | 'expired';
export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export const AGE_GROUP_LABELS: Record<LearnerAgeGroup, { label: string; sanskrit: string; range: string }> = {
  '5-7': { label: 'Ages 5–7', sanskrit: 'बालवर्गः', range: '5–7 yrs' },
  '8-10': { label: 'Ages 8–10', sanskrit: 'किशोरवर्गः', range: '8–10 yrs' },
  '11-14': { label: 'Ages 11–14', sanskrit: 'विद्वद्वर्गः', range: '11–14 yrs' },
};

export const LEARNER_CONSTRAINTS = {
  NICKNAME_MIN: 2,
  NICKNAME_MAX: 32,
  ID_PATTERN: /^[a-zA-Z0-9_-]{1,128}$/,
  MAX_QUESTIONS_PER_EXERCISE: 25,
} as const;

export interface ExerciseProgressSummary {
  exerciseId: AbhyasaTopicId;
  status: 'not_started' | 'in_progress' | 'completed';
  bestScore: number;
  latestScore: number;
  bestAccuracy: number;
  latestAccuracy: number;
  attemptsCount: number;
  totalQuestions: number;
  activeAttemptId?: string;
  lastAttemptAtIso?: string;
}

export interface LearnerProfile {
  uid: string;
  nickname: string;
  ageGroup: LearnerAgeGroup;
  role: UserRole;
  avatarSeed: number;
  parentConsentConfirmed: boolean;
  leaderboardOptIn: boolean;
  totalExercisesCompleted: number;
  totalQuestionsAttempted: number;
  totalCorrectAnswers: number;
  totalIncorrectAnswers: number;
  overallAccuracy: number;
  totalStars: number;
  totalCoins: number;
  practicePoints: number;
  challengePoints: number;
  totalPoints: number;
  challengeWins: number;
  challengePlayed: number;
  dailyPoints: number;
  dailyKey: string;
  weeklyPoints: number;
  weekKey: string;
  exerciseSummaries: Partial<Record<AbhyasaTopicId, ExerciseProgressSummary>>;
  // Optional cloud-synced resume, streak & version fields (backwards-compatible with existing docs)
  lastActiveSection?: number;
  lastActiveTopicId?: AbhyasaTopicId;
  lastActiveExerciseTitle?: string;
  lastActiveAttemptId?: string;
  lastCompletedQuestionIndex?: number;
  lastCompletedQuestionId?: string;
  lastCompletedExerciseId?: AbhyasaTopicId;
  currentStreak?: number;
  longestStreak?: number;
  lastStreakDateKey?: string;
  learningLevel?: number;
  syncVersion?: number;
  createdAtIso: string;
  updatedAtIso: string;
  lastActivityAtIso: string;
}

export interface ContinueLearningTarget {
  kind: 'resume_attempt' | 'resume_topic' | 'next_topic' | 'review_topic';
  section: number;
  topicId: AbhyasaTopicId;
  topicCode: string;
  titleDevanagari: string;
  titleEnglish: string;
  attemptId?: string;
  answeredCount?: number;
  totalQuestions: number;
  nextQuestionNumber?: number;
  lastActivityAtIso?: string;
}

export interface CloudArcadeActivityEntry {
  id: string;
  title: string;
  kind: 'game' | 'daily' | 'pronunciation' | 'wordbook' | 'realm';
  score?: number;
  starsEarned: number;
  coinsEarned: number;
  timestamp: number;
}

export interface CloudArcadeDailyResult {
  score: number;
  total: number;
  bonusStarsEarned: number;
}

export interface CloudArcadeProgress {
  uid: string;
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
  dailyResults: Record<string, CloudArcadeDailyResult>;
  unlockedRealmIds: string[];
  completedRealmIds: string[];
  activityHistory: CloudArcadeActivityEntry[];
  syncVersion: number;
  updatedAtIso: string;
}

export interface PronunciationAttemptRecord {
  attemptId: string;
  userId: string;
  wordId: string;
  devanagari: string;
  iast: string;
  english: string;
  score: number;
  transcriptionConfidence: number;
  passed: boolean;
  mastered: boolean;
  audioQuality: 'good' | 'fair' | 'unclear' | 'too_quiet' | 'too_short' | 'no_speech';
  heardText: string;
  issues: string[];
  feedback: string;
  attemptedAtIso: string;
}

export interface ExerciseAttemptRecord {
  attemptId: string;
  userId: string;
  exerciseId: AbhyasaTopicId;
  exerciseTitle: string;
  attemptNumber: number;
  mode: AttemptMode;
  challengeMatchId?: string;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  incorrectCount: number;
  retriesCount: number;
  score: number;
  accuracy: number;
  earnedStars: number;
  pointsAwarded: number;
  durationSec: number;
  currentQuestionIndex: number;
  status: AttemptStatus;
  verificationToken?: string;
  startedAtIso: string;
  updatedAtIso: string;
  completedAtIso?: string;
}

export interface QuestionResponseRecord {
  attemptId: string;
  userId: string;
  exerciseId: AbhyasaTopicId;
  questionId: string;
  questionOrder: number;
  selectedAnswerId: string;
  firstSelectedAnswerId: string;
  correctAnswerId: string;
  isCorrect: boolean;
  firstTryCorrect: boolean;
  attemptsCount: number;
  completed: boolean;
  answeredAtIso: string;
}

export interface LearnerRewardRecord {
  rewardId: string;
  userId: string;
  rewardType: 'stars' | 'badge' | 'challenge_win';
  badgeCode?: string;
  titleSanskrit: string;
  titleEnglish: string;
  rewardValue: number;
  exerciseId?: AbhyasaTopicId;
  attemptId?: string;
  earnedAtIso: string;
}

export interface LeaderboardEntryRecord {
  uid: string;
  nickname: string;
  ageGroup: LearnerAgeGroup;
  avatarSeed: number;
  isPublic: boolean;
  totalPoints: number;
  practicePoints: number;
  challengePoints: number;
  dailyPoints: number;
  dailyKey: string;
  weeklyPoints: number;
  weekKey: string;
  totalStars: number;
  exercisesCompleted: number;
  challengeWins: number;
  exerciseBestScores: Partial<Record<AbhyasaTopicId, number>>;
  updatedAtIso: string;
}

export interface ChallengeMatchRecord {
  matchId: string;
  exerciseId: AbhyasaTopicId;
  exerciseTitle: string;
  ageGroup: LearnerAgeGroup;
  questionIds: string[];
  timeLimitSec: number;
  challengerUid: string;
  challengerNickname: string;
  opponentUid: string;
  opponentNickname: string;
  participantUids: [string, string];
  status: ChallengeStatus;
  challengerSubmitted: boolean;
  challengerScore?: number;
  challengerAccuracy?: number;
  challengerDurationSec?: number;
  challengerAttemptId?: string;
  opponentSubmitted: boolean;
  opponentScore?: number;
  opponentAccuracy?: number;
  opponentDurationSec?: number;
  opponentAttemptId?: string;
  winnerUid?: string;
  pointsAwarded?: number;
  seedToken?: string;
  createdAtIso: string;
  updatedAtIso: string;
  completedAtIso?: string;
}

export interface VerifiedAttemptResult {
  attemptId: string;
  exerciseId: AbhyasaTopicId;
  mode: AttemptMode;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  incorrectCount: number;
  retriesCount: number;
  score: number;
  accuracy: number;
  earnedStars: number;
  pointsAwarded: number;
  coinsAwarded: number;
  durationSec: number;
  verificationToken: string;
  verifiedResponses: Array<{
    questionId: string;
    questionOrder: number;
    selectedAnswerId: string;
    firstSelectedAnswerId: string;
    correctAnswerId: string;
    isCorrect: boolean;
    firstTryCorrect: boolean;
    attemptsCount: number;
    completed: boolean;
  }>;
}

export interface SanskritBadgeDefinition {
  code: string;
  titleSanskrit: string;
  titleEnglish: string;
  description: string;
  accent: 'gold' | 'emerald' | 'sky' | 'violet' | 'amber' | 'rose';
}

export const SANSKRIT_BADGE_CATALOG: Record<string, SanskritBadgeDefinition> = {
  FIRST_ABHYASA: {
    code: 'FIRST_ABHYASA',
    titleSanskrit: 'प्रथमः अभ्यासः',
    titleEnglish: 'First Exercise Complete',
    description: 'Completed your first full visual Sanskrit अभ्यासः.',
    accent: 'sky',
  },
  HIGH_ACCURACY_90: {
    code: 'HIGH_ACCURACY_90',
    titleSanskrit: 'शुद्धवाक्यविद्',
    titleEnglish: 'Sanskrit Precision (90%+)',
    description: 'Achieved 90% or higher first-try accuracy in an exercise.',
    accent: 'emerald',
  },
  PERFECT_25: {
    code: 'PERFECT_25',
    titleSanskrit: 'पूर्णसिद्धिः',
    titleEnglish: 'Perfect 25/25 Mastery',
    description: 'Answered all 25 questions correctly on the first try!',
    accent: 'gold',
  },
  FIVE_EXERCISES: {
    code: 'FIVE_EXERCISES',
    titleSanskrit: 'पञ्चाभ्यासवीरः',
    titleEnglish: 'Five-Topic Explorer',
    description: 'Completed all five core published Sanskrit अभ्यासाः.',
    accent: 'violet',
  },
  CHALLENGE_FIRST_WIN: {
    code: 'CHALLENGE_FIRST_WIN',
    titleSanskrit: 'स्पर्धाविजेता',
    titleEnglish: 'Challenge Victor',
    description: 'Won a head-to-head Sanskrit Challenge match.',
    accent: 'amber',
  },
  CHALLENGE_FIVE_WINS: {
    code: 'CHALLENGE_FIVE_WINS',
    titleSanskrit: 'संस्कृतचक्रवर्ती',
    titleEnglish: 'Grand Challenge Champion',
    description: 'Earned 5 verified victories in Challenge Mode.',
    accent: 'rose',
  },
};

export function getUtcDayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getUtcWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function sanitizeNickname(raw: string): string {
  return raw
    .replace(/[<>{}[\]\\/`"'@]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LEARNER_CONSTRAINTS.NICKNAME_MAX);
}

export function calculateAccuracyPercent(correct: number, attempted: number): number {
  if (!Number.isFinite(attempted) || attempted <= 0) return 0;
  const clampedCorrect = Math.max(0, Math.min(correct, attempted));
  return Math.round((clampedCorrect / attempted) * 100);
}

export function determineChallengeWinner(
  challengerUid: string,
  opponentUid: string,
  cScore: number,
  cAccuracy: number,
  cDurationSec: number,
  oScore: number,
  oAccuracy: number,
  oDurationSec: number,
): string {
  if (cScore !== oScore) return cScore > oScore ? challengerUid : opponentUid;
  if (cAccuracy !== oAccuracy) return cAccuracy > oAccuracy ? challengerUid : opponentUid;
  if (cDurationSec !== oDurationSec) return cDurationSec < oDurationSec ? challengerUid : opponentUid;
  return 'draw';
}

/**
 * Computes consecutive UTC day streak safely across devices.
 * Never decrements when activity happens on the same day or when an older timestamp arrives.
 */
export function computeUpdatedStreak(
  prevStreak: number | undefined,
  prevLongest: number | undefined,
  prevDateKey: string | undefined,
  todayDateKey = getUtcDayKey(),
): { currentStreak: number; longestStreak: number; lastStreakDateKey: string } {
  const safePrev = Math.max(0, Math.round(prevStreak ?? 0));
  const safeLongest = Math.max(safePrev, Math.round(prevLongest ?? 0));

  if (!prevDateKey) {
    return {
      currentStreak: Math.max(1, safePrev),
      longestStreak: Math.max(1, safeLongest),
      lastStreakDateKey: todayDateKey,
    };
  }

  // Same day or stale older event — keep existing streak intact
  if (todayDateKey <= prevDateKey) {
    return {
      currentStreak: Math.max(1, safePrev),
      longestStreak: Math.max(safePrev, safeLongest, 1),
      lastStreakDateKey: prevDateKey,
    };
  }

  const prevMs = Date.parse(`${prevDateKey}T00:00:00Z`);
  const todayMs = Date.parse(`${todayDateKey}T00:00:00Z`);
  const diffDays = Number.isFinite(prevMs) && Number.isFinite(todayMs)
    ? Math.round((todayMs - prevMs) / 86400000)
    : 2;

  const nextStreak = diffDays === 1 ? Math.max(1, safePrev) + 1 : 1;
  return {
    currentStreak: nextStreak,
    longestStreak: Math.max(safeLongest, nextStreak),
    lastStreakDateKey: todayDateKey,
  };
}

/**
 * Conflict-safe merge of a completed attempt into an ExerciseProgressSummary.
 * Preserves best score/accuracy via Math.max, keeps latest score by timestamp,
 * and ensures simultaneous devices never overwrite or corrupt attemptsCount.
 */
export function mergeExerciseSummaryWithAttempt(
  existing: ExerciseProgressSummary | undefined,
  attempt: {
    exerciseId: AbhyasaTopicId;
    score: number;
    accuracy: number;
    totalQuestions: number;
    completedAtIso: string;
  },
): ExerciseProgressSummary {
  const prevAttempts = existing?.attemptsCount ?? 0;
  const prevBestScore = existing?.bestScore ?? 0;
  const prevBestAcc = existing?.bestAccuracy ?? 0;
  const isNewerThanExisting =
    !existing?.lastAttemptAtIso || attempt.completedAtIso >= existing.lastAttemptAtIso;

  return {
    exerciseId: attempt.exerciseId,
    status: 'completed',
    bestScore: Math.max(prevBestScore, attempt.score),
    latestScore: isNewerThanExisting ? attempt.score : existing!.latestScore,
    bestAccuracy: Math.max(prevBestAcc, attempt.accuracy),
    latestAccuracy: isNewerThanExisting ? attempt.accuracy : existing!.latestAccuracy,
    attemptsCount: prevAttempts + 1,
    totalQuestions: Math.max(existing?.totalQuestions ?? 0, attempt.totalQuestions),
    lastAttemptAtIso: isNewerThanExisting ? attempt.completedAtIso : existing!.lastAttemptAtIso,
  };
}

/**
 * Conflict-safe deterministic merge of two CloudArcadeProgress snapshots (e.g., Laptop + Mobile).
 * - Never loses learned words, mastered pronunciation IDs, unlocked realms, or daily streak dates.
 * - Keeps the highest best score / best stars per game (never sums scores across devices).
 * - Deduplicates activity history entries by ID and preserves newest first.
 */
export function mergeCloudArcadeProgress(
  remote: CloudArcadeProgress | null,
  local: Omit<CloudArcadeProgress, 'uid' | 'syncVersion' | 'updatedAtIso' | 'favoriteWordIds'> & {
    uid: string;
    favoriteWordIds?: string[];
    syncVersion?: number;
    updatedAtIso?: string;
  },
  nowIso = new Date().toISOString(),
  options?: { unionFavorites?: boolean },
): CloudArcadeProgress {
  const uniqueUnion = (a: string[] = [], b: string[] = [], maxLen = 400): string[] => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const item of [...a, ...b]) {
      if (typeof item === 'string' && item.length > 0 && !seen.has(item)) {
        seen.add(item);
        out.push(item);
        if (out.length >= maxLen) break;
      }
    }
    return out;
  };

  if (!remote) {
    return {
      uid: local.uid,
      stars: Math.max(0, Math.round(local.stars)),
      coins: Math.max(0, Math.round(local.coins)),
      xp: Math.max(0, Math.round(local.xp)),
      gamesCompleted: Math.max(0, Math.round(local.gamesCompleted)),
      bestScores: { ...local.bestScores },
      bestStars: { ...local.bestStars },
      learnedWordIds: uniqueUnion(local.learnedWordIds, [], 400),
      favoriteWordIds: uniqueUnion(local.favoriteWordIds ?? [], [], 900),
      practicedPronunciationIds: uniqueUnion(local.practicedPronunciationIds, [], 400),
      pronunciationAttempts: Math.max(0, Math.round(local.pronunciationAttempts)),
      gamesPlayedIds: uniqueUnion(local.gamesPlayedIds, [], 20),
      completedDailyDates: uniqueUnion(local.completedDailyDates, [], 500),
      dailyResults: { ...local.dailyResults },
      unlockedRealmIds: uniqueUnion(local.unlockedRealmIds, ['lotus-pond'], 20),
      completedRealmIds: uniqueUnion(local.completedRealmIds, [], 20),
      activityHistory: (local.activityHistory ?? []).slice(0, 40),
      syncVersion: Math.max(1, (local.syncVersion ?? 0) + 1),
      updatedAtIso: nowIso,
    };
  }

  const bestScores: Record<string, number> = { ...remote.bestScores };
  for (const [k, v] of Object.entries(local.bestScores ?? {})) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      bestScores[k] = Math.max(bestScores[k] ?? 0, Math.round(v));
    }
  }

  const bestStars: Record<string, number> = { ...remote.bestStars };
  for (const [k, v] of Object.entries(local.bestStars ?? {})) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      bestStars[k] = Math.min(3, Math.max(bestStars[k] ?? 0, Math.round(v)));
    }
  }

  const dailyResults: Record<string, CloudArcadeDailyResult> = { ...remote.dailyResults };
  for (const [dateKey, res] of Object.entries(local.dailyResults ?? {})) {
    const existing = dailyResults[dateKey];
    if (!existing || res.score > existing.score) {
      dailyResults[dateKey] = {
        score: Math.max(0, Math.round(res.score)),
        total: Math.max(1, Math.round(res.total)),
        bonusStarsEarned: Math.max(0, Math.round(res.bonusStarsEarned)),
      };
    }
  }

  const activityById = new Map<string, CloudArcadeActivityEntry>();
  for (const entry of [...(remote.activityHistory ?? []), ...(local.activityHistory ?? [])]) {
    if (!entry || typeof entry.id !== 'string') continue;
    if (!activityById.has(entry.id)) {
      activityById.set(entry.id, entry);
    }
  }
  const mergedHistory = Array.from(activityById.values())
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 40);

  // For favorites, respect explicit user removals on standard sync while allowing safe
  // union-merge when migrating guest or offline favorites into an existing cloud account.
  const mergedFavoriteWordIds = options?.unionFavorites
    ? uniqueUnion(remote.favoriteWordIds ?? [], local.favoriteWordIds ?? [], 900)
    : Array.isArray(local.favoriteWordIds)
      ? uniqueUnion(local.favoriteWordIds, [], 900)
      : uniqueUnion(remote.favoriteWordIds ?? [], [], 900);

  return {
    uid: remote.uid || local.uid,
    stars: Math.max(remote.stars, local.stars),
    coins: Math.max(remote.coins, local.coins),
    xp: Math.max(remote.xp, local.xp),
    gamesCompleted: Math.max(remote.gamesCompleted, local.gamesCompleted),
    bestScores,
    bestStars,
    learnedWordIds: uniqueUnion(remote.learnedWordIds, local.learnedWordIds, 400),
    favoriteWordIds: mergedFavoriteWordIds,
    practicedPronunciationIds: uniqueUnion(remote.practicedPronunciationIds, local.practicedPronunciationIds, 400),
    pronunciationAttempts: Math.max(remote.pronunciationAttempts, local.pronunciationAttempts),
    gamesPlayedIds: uniqueUnion(remote.gamesPlayedIds, local.gamesPlayedIds, 20),
    completedDailyDates: uniqueUnion(remote.completedDailyDates, local.completedDailyDates, 500),
    dailyResults,
    unlockedRealmIds: uniqueUnion(remote.unlockedRealmIds, local.unlockedRealmIds, 20),
    completedRealmIds: uniqueUnion(remote.completedRealmIds, local.completedRealmIds, 20),
    activityHistory: mergedHistory,
    syncVersion: Math.max(remote.syncVersion ?? 0, local.syncVersion ?? 0) + 1,
    updatedAtIso: nowIso,
  };
}

/**
 * Resolves the exact learning resume target across all devices for a learner:
 * 1. Most recently updated in-progress attempt -> exact Section, Topic, and Next Question #.
 * 2. Saved lastActiveTopicId if not yet completed -> resumes that exact topic.
 * 3. Next uncompleted published topic in curriculum order (Sections 1 -> 4).
 * 4. Review topic if all published topics are completed.
 */
export function resolveContinueLearningTarget(
  profile: LearnerProfile | null,
  attempts: ExerciseAttemptRecord[],
  exercises: AbhyasaExercise[],
): ContinueLearningTarget | null {
  const published = exercises
    .filter((ex) => ex.status === 'published')
    .sort((a, b) => a.section - b.section || a.number - b.number);

  if (published.length === 0) return null;
  const byId = new Map<AbhyasaTopicId, AbhyasaExercise>(published.map((ex) => [ex.id, ex]));

  // 1. Check most recently updated in-progress practice attempt
  const activeAttempts = attempts
    .filter((a) => a.status === 'in_progress' && a.mode === 'practice' && byId.has(a.exerciseId))
    .sort((a, b) => (b.updatedAtIso || b.startedAtIso).localeCompare(a.updatedAtIso || a.startedAtIso));

  if (activeAttempts.length > 0) {
    const latest = activeAttempts[0];
    const ex = byId.get(latest.exerciseId)!;
    const totalQ = Math.max(1, latest.totalQuestions || ex.questions.length);
    const answered = Math.min(totalQ, Math.max(0, latest.answeredCount));
    const nextQ = Math.min(totalQ, Math.max(1, latest.currentQuestionIndex + 1, answered + 1));
    return {
      kind: 'resume_attempt',
      section: ex.section,
      topicId: ex.id,
      topicCode: ex.code,
      titleDevanagari: ex.titleDevanagari,
      titleEnglish: ex.titleEnglish,
      attemptId: latest.attemptId,
      answeredCount: answered,
      totalQuestions: totalQ,
      nextQuestionNumber: nextQ,
      lastActivityAtIso: latest.updatedAtIso || latest.startedAtIso,
    };
  }

  // 2. Check profile's explicitly stored lastActiveTopicId if not yet completed
  if (profile?.lastActiveTopicId && byId.has(profile.lastActiveTopicId)) {
    const summary = profile.exerciseSummaries?.[profile.lastActiveTopicId];
    const ex = byId.get(profile.lastActiveTopicId)!;
    if (!summary || summary.status !== 'completed') {
      const totalQ = Math.max(1, ex.questions.length);
      const nextQ =
        typeof profile.lastCompletedQuestionIndex === 'number' && profile.lastCompletedQuestionIndex >= 0
          ? Math.min(totalQ, profile.lastCompletedQuestionIndex + 1)
          : 1;
      return {
        kind: 'resume_topic',
        section: ex.section,
        topicId: ex.id,
        topicCode: ex.code,
        titleDevanagari: ex.titleDevanagari,
        titleEnglish: ex.titleEnglish,
        attemptId: profile.lastActiveAttemptId,
        answeredCount: Math.max(0, nextQ - 1),
        totalQuestions: totalQ,
        nextQuestionNumber: nextQ,
        lastActivityAtIso: profile.lastActivityAtIso,
      };
    }
  }

  // 3. Find next uncompleted published topic in sequential curriculum order
  const summaries = profile?.exerciseSummaries ?? {};
  const nextUncompleted = published.find((ex) => summaries[ex.id]?.status !== 'completed');
  if (nextUncompleted) {
    return {
      kind: 'next_topic',
      section: nextUncompleted.section,
      topicId: nextUncompleted.id,
      topicCode: nextUncompleted.code,
      titleDevanagari: nextUncompleted.titleDevanagari,
      titleEnglish: nextUncompleted.titleEnglish,
      totalQuestions: Math.max(1, nextUncompleted.questions.length),
      lastActivityAtIso: profile?.lastActivityAtIso,
    };
  }

  // 4. All published topics completed — suggest reviewing the latest or first topic
  const reviewEx =
    (profile?.lastCompletedExerciseId && byId.get(profile.lastCompletedExerciseId)) || published[0];
  return {
    kind: 'review_topic',
    section: reviewEx.section,
    topicId: reviewEx.id,
    topicCode: reviewEx.code,
    titleDevanagari: reviewEx.titleDevanagari,
    titleEnglish: reviewEx.titleEnglish,
    totalQuestions: Math.max(1, reviewEx.questions.length),
    lastActivityAtIso: profile?.lastActivityAtIso,
  };
}
