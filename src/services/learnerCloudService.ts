import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  startAfter,
  type QueryDocumentSnapshot,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  ABHYASA_TOPIC_IDS,
  type AbhyasaExercise,
  type AbhyasaTopicId,
} from '../../shared/abhyasaTypes';
import {
  calculateAccuracyPercent,
  computeUpdatedStreak,
  determineChallengeWinner,
  getUtcDayKey,
  getUtcWeekKey,
  mergeCloudArcadeProgress,
  mergeExerciseSummaryWithAttempt,
  sanitizeNickname,
  SANSKRIT_BADGE_CATALOG,
  type AttemptMode,
  type ChallengeMatchRecord,
  type CloudArcadeProgress,
  type ExerciseAttemptRecord,
  type ExerciseProgressSummary,
  type LeaderboardEntryRecord,
  type LearnerAgeGroup,
  type LearnerProfile,
  type LearnerRewardRecord,
  type PronunciationAttemptRecord,
  type QuestionResponseRecord,
  type VerifiedAttemptResult,
} from '../../shared/learnerTypes';
import {
  boundWordHistoryMap,
  mergeWordRecognitionHistories,
  type WordRecognitionHistoryState,
} from '../../shared/wordRecognitionHistory';
import {
  listSyncQueueEntries,
  markSyncQueueEntryError,
  removeSyncQueueEntry,
  upsertSyncQueueEntry,
} from '../utils/offlineDb';

const OFFLINE_QUEUE_KEY = 'shabdafun_offline_abhyasa_queue_v1';

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

async function getAuthIdToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in first.');
  return user.getIdToken();
}

function mapUserDoc(data: DocumentData): LearnerProfile {
  return {
    uid: String(data.uid || ''),
    nickname: String(data.nickname || 'Sanskrit Learner'),
    ageGroup: (data.ageGroup === '5-7' || data.ageGroup === '11-14' ? data.ageGroup : '8-10') as LearnerAgeGroup,
    role: data.role === 'admin' ? 'admin' : 'learner',
    avatarSeed: Number(data.avatarSeed ?? 1),
    parentConsentConfirmed: Boolean(data.parentConsentConfirmed),
    leaderboardOptIn: Boolean(data.leaderboardOptIn),
    totalExercisesCompleted: Number(data.totalExercisesCompleted ?? 0),
    totalQuestionsAttempted: Number(data.totalQuestionsAttempted ?? 0),
    totalCorrectAnswers: Number(data.totalCorrectAnswers ?? 0),
    totalIncorrectAnswers: Number(data.totalIncorrectAnswers ?? 0),
    overallAccuracy: Number(data.overallAccuracy ?? 0),
    totalStars: Number(data.totalStars ?? 0),
    totalCoins: Number(data.totalCoins ?? 0),
    practicePoints: Number(data.practicePoints ?? 0),
    challengePoints: Number(data.challengePoints ?? 0),
    totalPoints: Number(data.totalPoints ?? 0),
    challengeWins: Number(data.challengeWins ?? 0),
    challengePlayed: Number(data.challengePlayed ?? 0),
    dailyPoints: Number(data.dailyPoints ?? 0),
    dailyKey: String(data.dailyKey || getUtcDayKey()),
    weeklyPoints: Number(data.weeklyPoints ?? 0),
    weekKey: String(data.weekKey || getUtcWeekKey()),
    exerciseSummaries: (data.exerciseSummaries && typeof data.exerciseSummaries === 'object'
      ? data.exerciseSummaries
      : {}) as Partial<Record<AbhyasaTopicId, ExerciseProgressSummary>>,
    lastActiveSection:
      typeof data.lastActiveSection === 'number' ? data.lastActiveSection : undefined,
    lastActiveTopicId:
      typeof data.lastActiveTopicId === 'string'
        ? (data.lastActiveTopicId as AbhyasaTopicId)
        : undefined,
    lastActiveExerciseTitle:
      typeof data.lastActiveExerciseTitle === 'string' ? data.lastActiveExerciseTitle : undefined,
    lastActiveAttemptId:
      typeof data.lastActiveAttemptId === 'string' ? data.lastActiveAttemptId : undefined,
    lastCompletedQuestionIndex:
      typeof data.lastCompletedQuestionIndex === 'number'
        ? data.lastCompletedQuestionIndex
        : undefined,
    lastCompletedQuestionId:
      typeof data.lastCompletedQuestionId === 'string' ? data.lastCompletedQuestionId : undefined,
    lastCompletedExerciseId:
      typeof data.lastCompletedExerciseId === 'string'
        ? (data.lastCompletedExerciseId as AbhyasaTopicId)
        : undefined,
    currentStreak: typeof data.currentStreak === 'number' ? data.currentStreak : undefined,
    longestStreak: typeof data.longestStreak === 'number' ? data.longestStreak : undefined,
    lastStreakDateKey:
      typeof data.lastStreakDateKey === 'string' ? data.lastStreakDateKey : undefined,
    learningLevel: typeof data.learningLevel === 'number' ? data.learningLevel : undefined,
    syncVersion: typeof data.syncVersion === 'number' ? data.syncVersion : 0,
    createdAtIso: tsToIso(data.createdAt),
    updatedAtIso: tsToIso(data.updatedAt),
    lastActivityAtIso: tsToIso(data.lastActivityAt),
  };
}

function mapCloudArcadeDoc(data: DocumentData): CloudArcadeProgress {
  return {
    uid: String(data.uid || ''),
    stars: Number(data.stars ?? 0),
    coins: Number(data.coins ?? 0),
    xp: Number(data.xp ?? 0),
    gamesCompleted: Number(data.gamesCompleted ?? 0),
    bestScores:
      data.bestScores && typeof data.bestScores === 'object'
        ? (data.bestScores as Record<string, number>)
        : {},
    bestStars:
      data.bestStars && typeof data.bestStars === 'object'
        ? (data.bestStars as Record<string, number>)
        : {},
    learnedWordIds: Array.isArray(data.learnedWordIds) ? data.learnedWordIds.map(String) : [],
    favoriteWordIds: Array.isArray(data.favoriteWordIds)
      ? Array.from(new Set(data.favoriteWordIds.map(String))).slice(0, 900)
      : [],
    practicedPronunciationIds: Array.isArray(data.practicedPronunciationIds)
      ? data.practicedPronunciationIds.map(String)
      : [],
    pronunciationAttempts: Number(data.pronunciationAttempts ?? 0),
    gamesPlayedIds: Array.isArray(data.gamesPlayedIds) ? data.gamesPlayedIds.map(String) : [],
    completedDailyDates: Array.isArray(data.completedDailyDates)
      ? data.completedDailyDates.map(String)
      : [],
    dailyResults:
      data.dailyResults && typeof data.dailyResults === 'object'
        ? (data.dailyResults as CloudArcadeProgress['dailyResults'])
        : {},
    unlockedRealmIds: Array.isArray(data.unlockedRealmIds)
      ? data.unlockedRealmIds.map(String)
      : ['lotus-pond'],
    completedRealmIds: Array.isArray(data.completedRealmIds)
      ? data.completedRealmIds.map(String)
      : [],
    activityHistory: Array.isArray(data.activityHistory)
      ? (data.activityHistory as CloudArcadeProgress['activityHistory'])
      : [],
    syncVersion: Number(data.syncVersion ?? 0),
    updatedAtIso: tsToIso(data.updatedAt),
  };
}

function mapPronunciationDoc(data: DocumentData): PronunciationAttemptRecord {
  return {
    attemptId: String(data.attemptId || ''),
    userId: String(data.userId || ''),
    wordId: String(data.wordId || ''),
    devanagari: String(data.devanagari || ''),
    iast: String(data.iast || ''),
    english: String(data.english || ''),
    score: Number(data.score ?? 0),
    transcriptionConfidence: Number(data.transcriptionConfidence ?? 0),
    passed: Boolean(data.passed),
    mastered: Boolean(data.mastered),
    audioQuality: (data.audioQuality || 'unclear') as PronunciationAttemptRecord['audioQuality'],
    heardText: String(data.heardText || ''),
    issues: Array.isArray(data.issues) ? data.issues.map(String) : [],
    feedback: String(data.feedback || ''),
    attemptedAtIso: tsToIso(data.attemptedAt),
  };
}

function mapAttemptDoc(data: DocumentData): ExerciseAttemptRecord {
  return {
    attemptId: String(data.attemptId || ''),
    userId: String(data.userId || ''),
    exerciseId: data.exerciseId as AbhyasaTopicId,
    exerciseTitle: String(data.exerciseTitle || ''),
    attemptNumber: Number(data.attemptNumber ?? 1),
    mode: data.mode === 'challenge' ? 'challenge' : 'practice',
    challengeMatchId: typeof data.challengeMatchId === 'string' ? data.challengeMatchId : undefined,
    totalQuestions: Number(data.totalQuestions ?? 25),
    answeredCount: Number(data.answeredCount ?? 0),
    correctCount: Number(data.correctCount ?? 0),
    incorrectCount: Number(data.incorrectCount ?? 0),
    retriesCount: Number(data.retriesCount ?? 0),
    score: Number(data.score ?? 0),
    accuracy: Number(data.accuracy ?? 0),
    earnedStars: Number(data.earnedStars ?? 0),
    pointsAwarded: Number(data.pointsAwarded ?? 0),
    durationSec: Number(data.durationSec ?? 0),
    currentQuestionIndex: Number(data.currentQuestionIndex ?? 0),
    status: (data.status === 'completed' || data.status === 'abandoned' ? data.status : 'in_progress'),
    verificationToken: typeof data.verificationToken === 'string' ? data.verificationToken : undefined,
    startedAtIso: tsToIso(data.startedAt),
    updatedAtIso: tsToIso(data.updatedAt),
    completedAtIso: data.completedAt ? tsToIso(data.completedAt) : undefined,
  };
}

function mapResponseDoc(data: DocumentData): QuestionResponseRecord {
  return {
    attemptId: String(data.attemptId || ''),
    userId: String(data.userId || ''),
    exerciseId: data.exerciseId as AbhyasaTopicId,
    questionId: String(data.questionId || ''),
    questionOrder: Number(data.questionOrder ?? 1),
    selectedAnswerId: String(data.selectedAnswerId || ''),
    firstSelectedAnswerId: String(data.firstSelectedAnswerId || ''),
    correctAnswerId: String(data.correctAnswerId || ''),
    isCorrect: Boolean(data.isCorrect),
    firstTryCorrect: Boolean(data.firstTryCorrect),
    attemptsCount: Number(data.attemptsCount ?? 1),
    completed: Boolean(data.completed),
    answeredAtIso: tsToIso(data.answeredAt),
  };
}

function mapLeaderboardDoc(data: DocumentData): LeaderboardEntryRecord {
  return {
    uid: String(data.uid || ''),
    nickname: String(data.nickname || 'Learner'),
    ageGroup: (data.ageGroup === '5-7' || data.ageGroup === '11-14' ? data.ageGroup : '8-10') as LearnerAgeGroup,
    avatarSeed: Number(data.avatarSeed ?? 1),
    isPublic: Boolean(data.isPublic),
    totalPoints: Number(data.totalPoints ?? 0),
    practicePoints: Number(data.practicePoints ?? 0),
    challengePoints: Number(data.challengePoints ?? 0),
    dailyPoints: Number(data.dailyPoints ?? 0),
    dailyKey: String(data.dailyKey || getUtcDayKey()),
    weeklyPoints: Number(data.weeklyPoints ?? 0),
    weekKey: String(data.weekKey || getUtcWeekKey()),
    totalStars: Number(data.totalStars ?? 0),
    exercisesCompleted: Number(data.exercisesCompleted ?? 0),
    challengeWins: Number(data.challengeWins ?? 0),
    exerciseBestScores: (data.exerciseBestScores && typeof data.exerciseBestScores === 'object'
      ? data.exerciseBestScores
      : {}) as Partial<Record<AbhyasaTopicId, number>>,
    updatedAtIso: tsToIso(data.updatedAt),
  };
}

function mapChallengeDoc(data: DocumentData): ChallengeMatchRecord {
  return {
    matchId: String(data.matchId || ''),
    exerciseId: data.exerciseId as AbhyasaTopicId,
    exerciseTitle: String(data.exerciseTitle || ''),
    ageGroup: (data.ageGroup === '5-7' || data.ageGroup === '11-14' ? data.ageGroup : '8-10') as LearnerAgeGroup,
    questionIds: Array.isArray(data.questionIds) ? data.questionIds.map(String) : [],
    timeLimitSec: Number(data.timeLimitSec ?? 300),
    challengerUid: String(data.challengerUid || ''),
    challengerNickname: String(data.challengerNickname || ''),
    opponentUid: String(data.opponentUid || ''),
    opponentNickname: String(data.opponentNickname || ''),
    participantUids: [String(data.challengerUid || ''), String(data.opponentUid || '')],
    status: data.status || 'pending',
    challengerSubmitted: Boolean(data.challengerSubmitted),
    challengerScore: typeof data.challengerScore === 'number' ? data.challengerScore : undefined,
    challengerAccuracy: typeof data.challengerAccuracy === 'number' ? data.challengerAccuracy : undefined,
    challengerDurationSec: typeof data.challengerDurationSec === 'number' ? data.challengerDurationSec : undefined,
    challengerAttemptId: typeof data.challengerAttemptId === 'string' ? data.challengerAttemptId : undefined,
    opponentSubmitted: Boolean(data.opponentSubmitted),
    opponentScore: typeof data.opponentScore === 'number' ? data.opponentScore : undefined,
    opponentAccuracy: typeof data.opponentAccuracy === 'number' ? data.opponentAccuracy : undefined,
    opponentDurationSec: typeof data.opponentDurationSec === 'number' ? data.opponentDurationSec : undefined,
    opponentAttemptId: typeof data.opponentAttemptId === 'string' ? data.opponentAttemptId : undefined,
    winnerUid: typeof data.winnerUid === 'string' ? data.winnerUid : undefined,
    pointsAwarded: typeof data.pointsAwarded === 'number' ? data.pointsAwarded : undefined,
    seedToken: typeof data.seedToken === 'string' ? data.seedToken : undefined,
    createdAtIso: tsToIso(data.createdAt),
    updatedAtIso: tsToIso(data.updatedAt),
    completedAtIso: data.completedAt ? tsToIso(data.completedAt) : undefined,
  };
}

function mapRewardDoc(data: DocumentData): LearnerRewardRecord {
  return {
    rewardId: String(data.rewardId || ''),
    userId: String(data.userId || ''),
    rewardType: data.rewardType || 'badge',
    badgeCode: typeof data.badgeCode === 'string' ? data.badgeCode : undefined,
    titleSanskrit: String(data.titleSanskrit || ''),
    titleEnglish: String(data.titleEnglish || ''),
    rewardValue: Number(data.rewardValue ?? 0),
    exerciseId: typeof data.exerciseId === 'string' ? (data.exerciseId as AbhyasaTopicId) : undefined,
    attemptId: typeof data.attemptId === 'string' ? data.attemptId : undefined,
    earnedAtIso: tsToIso(data.earnedAt),
  };
}

// =============================================================================
// 1. Learner Profile & Privacy Settings
// =============================================================================

export async function fetchLearnerProfile(uid: string): Promise<LearnerProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return mapUserDoc(snap.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createLearnerProfile(input: {
  uid: string;
  email?: string | null;
  nickname: string;
  ageGroup: LearnerAgeGroup;
  avatarSeed: number;
  parentConsentConfirmed: boolean;
  leaderboardOptIn: boolean;
}): Promise<LearnerProfile> {
  const cleanNick = sanitizeNickname(input.nickname);
  if (cleanNick.length < 2) {
    throw new Error('Please choose a nickname with at least 2 characters.');
  }

  const dayKey = getUtcDayKey();
  const weekKey = getUtcWeekKey();
  const profilePayload = {
    uid: input.uid,
    nickname: cleanNick,
    ageGroup: input.ageGroup,
    role: 'learner' as const,
    avatarSeed: Math.max(0, Math.min(1000, Math.round(input.avatarSeed))),
    parentConsentConfirmed: Boolean(input.parentConsentConfirmed),
    leaderboardOptIn: Boolean(input.leaderboardOptIn),
    totalExercisesCompleted: 0,
    totalQuestionsAttempted: 0,
    totalCorrectAnswers: 0,
    totalIncorrectAnswers: 0,
    overallAccuracy: 0,
    totalStars: 0,
    totalCoins: 0,
    practicePoints: 0,
    challengePoints: 0,
    totalPoints: 0,
    challengeWins: 0,
    challengePlayed: 0,
    dailyPoints: 0,
    dailyKey: dayKey,
    weeklyPoints: 0,
    weekKey: weekKey,
    exerciseSummaries: {},
    currentStreak: 1,
    longestStreak: 1,
    lastStreakDateKey: dayKey,
    learningLevel: 1,
    syncVersion: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastActivityAt: serverTimestamp(),
  };

  let existingProfile: LearnerProfile | null = null;
  try {
    existingProfile = await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', input.uid);
      const existingSnap = await tx.get(userRef);
      if (existingSnap.exists()) {
        // CRITICAL SAFETY GUARD: Never overwrite an existing learner profile with zeroed initial values
        return mapUserDoc(existingSnap.data());
      }
      tx.set(userRef, profilePayload);
      return null;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${input.uid}`);
  }

  if (existingProfile) {
    return existingProfile;
  }

  // Strictly isolated PII subdocument
  try {
    const privatePayload: Record<string, unknown> = {
      uid: input.uid,
      updatedAt: serverTimestamp(),
    };
    if (input.email) privatePayload.email = input.email.slice(0, 160);
    if (input.parentConsentConfirmed) privatePayload.parentConsentAt = serverTimestamp();
    await setDoc(doc(db, 'users', input.uid, 'private', 'account'), privatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${input.uid}/private/account`);
  }

  // Sync privacy-safe leaderboard document if opted-in
  if (input.leaderboardOptIn) {
    await upsertLeaderboardFromProfile({
      ...profilePayload,
      createdAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
      lastActivityAtIso: new Date().toISOString(),
      exerciseSummaries: {},
    });
  }

  const created = await fetchLearnerProfile(input.uid);
  if (!created) throw new Error('Profile created but could not be reloaded.');
  return created;
}

export async function updateLearnerProfileSettings(
  uid: string,
  patch: {
    nickname: string;
    ageGroup: LearnerAgeGroup;
    avatarSeed: number;
    parentConsentConfirmed: boolean;
    leaderboardOptIn: boolean;
  },
): Promise<LearnerProfile> {
  const cleanNick = sanitizeNickname(patch.nickname);
  if (cleanNick.length < 2) {
    throw new Error('Nickname must be at least 2 characters.');
  }

  try {
    await updateDoc(doc(db, 'users', uid), {
      nickname: cleanNick,
      ageGroup: patch.ageGroup,
      avatarSeed: Math.max(0, Math.min(1000, Math.round(patch.avatarSeed))),
      parentConsentConfirmed: Boolean(patch.parentConsentConfirmed),
      leaderboardOptIn: Boolean(patch.leaderboardOptIn),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }

  const updated = await fetchLearnerProfile(uid);
  if (!updated) throw new Error('Could not reload updated profile.');

  if (updated.leaderboardOptIn) {
    await upsertLeaderboardFromProfile(updated);
  } else {
    try {
      await deleteDoc(doc(db, 'leaderboardEntries', uid));
    } catch {
      // Document may not exist yet — safe to ignore
    }
  }

  return updated;
}

async function upsertLeaderboardFromProfile(profile: LearnerProfile): Promise<void> {
  const exerciseBestScores: Record<string, number> = {};
  const validTopicIds = new Set<string>(ABHYASA_TOPIC_IDS);
  for (const [exId, summary] of Object.entries(profile.exerciseSummaries || {})) {
    if (
      validTopicIds.has(exId) &&
      Object.keys(exerciseBestScores).length < 24 &&
      summary &&
      typeof summary.bestScore === 'number'
    ) {
      exerciseBestScores[exId] = Math.max(0, Math.min(25, Math.round(summary.bestScore)));
    }
  }

  const safeNickname = sanitizeNickname(profile.nickname);
  const finalNickname = safeNickname.length >= 2 ? safeNickname.slice(0, 32) : 'Sanskrit Learner';
  const safeAgeGroup: LearnerAgeGroup =
    profile.ageGroup === '5-7' || profile.ageGroup === '11-14' ? profile.ageGroup : '8-10';
  const dayKey = getUtcDayKey();
  const weekKey = getUtcWeekKey();

  const entryPayload = {
    uid: profile.uid,
    nickname: finalNickname,
    ageGroup: safeAgeGroup,
    avatarSeed: Math.max(0, Math.min(1000, Math.round(profile.avatarSeed ?? 0))),
    isPublic: Boolean(profile.leaderboardOptIn),
    totalPoints: Math.max(0, Math.min(10000000, Math.round(profile.totalPoints ?? 0))),
    practicePoints: Math.max(0, Math.min(5000000, Math.round(profile.practicePoints ?? 0))),
    challengePoints: Math.max(0, Math.min(5000000, Math.round(profile.challengePoints ?? 0))),
    dailyPoints: Math.max(
      0,
      Math.min(100000, Math.round(profile.dailyKey === dayKey ? profile.dailyPoints ?? 0 : 0)),
    ),
    dailyKey: dayKey,
    weeklyPoints: Math.max(
      0,
      Math.min(500000, Math.round(profile.weekKey === weekKey ? profile.weeklyPoints ?? 0 : 0)),
    ),
    weekKey: weekKey,
    totalStars: Math.max(0, Math.min(500000, Math.round(profile.totalStars ?? 0))),
    exercisesCompleted: Math.max(0, Math.min(50000, Math.round(profile.totalExercisesCompleted ?? 0))),
    challengeWins: Math.max(0, Math.min(50000, Math.round(profile.challengeWins ?? 0))),
    exerciseBestScores,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'leaderboardEntries', profile.uid), entryPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `leaderboardEntries/${profile.uid}`);
  }
}

export async function syncOwnLeaderboardEntry(profile: LearnerProfile): Promise<void> {
  if (!profile.leaderboardOptIn || !profile.uid) return;
  await upsertLeaderboardFromProfile(profile);
}

// =============================================================================
// 2. Server-Side Answer Validation + Mid-Exercise Checkpointing + Finalization
// =============================================================================

export async function validateAnswerWithServer(params: {
  exerciseId: AbhyasaTopicId;
  questionId: string;
  selectedOptionId: string;
}): Promise<{
  isCorrect: boolean;
  correctOptionId: string;
  canonicalSentence: string;
  grammarNote: string;
  verificationToken: string;
} | null> {
  if (!auth.currentUser || !navigator.onLine) return null;
  try {
    const token = await getAuthIdToken();
    const res = await fetch('/api/learner/abhyasa/validate-answer', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      isCorrect: boolean;
      correctOptionId: string;
      canonicalSentence: string;
      grammarNote: string;
      verificationToken: string;
    };
    return data.ok ? data : null;
  } catch {
    return null;
  }
}

export async function startExerciseAttempt(params: {
  uid: string;
  exercise: AbhyasaExercise;
  attemptNumber: number;
  mode?: AttemptMode;
  challengeMatchId?: string;
  totalQuestionsOverride?: number;
}): Promise<ExerciseAttemptRecord> {
  if (params.exercise.status !== 'published') {
    throw new Error('Draft exercises are preview-only and are excluded from scores and rankings.');
  }
  const attemptId = makeSafeId('att');
  const totalQ = Math.max(1, Math.min(25, params.totalQuestionsOverride ?? params.exercise.questions.length));
  const payload: Record<string, unknown> = {
    attemptId,
    userId: params.uid,
    exerciseId: params.exercise.id,
    exerciseTitle: params.exercise.titleDevanagari.slice(0, 120),
    attemptNumber: Math.max(1, params.attemptNumber),
    mode: params.mode ?? 'practice',
    totalQuestions: totalQ,
    answeredCount: 0,
    correctCount: 0,
    incorrectCount: 0,
    retriesCount: 0,
    score: 0,
    accuracy: 0,
    earnedStars: 0,
    pointsAwarded: 0,
    durationSec: 0,
    currentQuestionIndex: 0,
    status: 'in_progress',
    startedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.challengeMatchId) {
    payload.challengeMatchId = params.challengeMatchId;
  }

  try {
    await setDoc(doc(db, 'exerciseAttempts', attemptId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `exerciseAttempts/${attemptId}`);
  }

  // Record exact active section & topic on the learner profile for cross-device Continue Learning
  if ((params.mode ?? 'practice') === 'practice') {
    void updateLearnerResumePosition(params.uid, {
      lastActiveSection: params.exercise.section,
      lastActiveTopicId: params.exercise.id,
      lastActiveExerciseTitle: params.exercise.titleDevanagari.slice(0, 120),
      lastActiveAttemptId: attemptId,
      lastCompletedQuestionIndex: 0,
    }).catch(() => {
      // Non-blocking checkpoint update
    });
  }

  return {
    attemptId,
    userId: params.uid,
    exerciseId: params.exercise.id,
    exerciseTitle: params.exercise.titleDevanagari,
    attemptNumber: Math.max(1, params.attemptNumber),
    mode: params.mode ?? 'practice',
    challengeMatchId: params.challengeMatchId,
    totalQuestions: totalQ,
    answeredCount: 0,
    correctCount: 0,
    incorrectCount: 0,
    retriesCount: 0,
    score: 0,
    accuracy: 0,
    earnedStars: 0,
    pointsAwarded: 0,
    durationSec: 0,
    currentQuestionIndex: 0,
    status: 'in_progress',
    startedAtIso: new Date().toISOString(),
    updatedAtIso: new Date().toISOString(),
  };
}

export async function saveQuestionResponseCheckpoint(params: {
  attemptId: string;
  userId: string;
  exerciseId: AbhyasaTopicId;
  exerciseSection?: number;
  exerciseTitle?: string;
  questionId: string;
  questionOrder: number;
  selectedAnswerId: string;
  firstSelectedAnswerId: string;
  correctAnswerId: string;
  isCorrect: boolean;
  firstTryCorrect: boolean;
  attemptsCount: number;
  completed: boolean;
  progressSnapshot: {
    answeredCount: number;
    correctCount: number;
    incorrectCount: number;
    retriesCount: number;
    score: number;
    accuracy: number;
    durationSec: number;
    currentQuestionIndex: number;
  };
}): Promise<void> {
  const respRef = doc(db, 'exerciseAttempts', params.attemptId, 'responses', params.questionId);
  const attRef = doc(db, 'exerciseAttempts', params.attemptId);

  const batch = writeBatch(db);
  batch.set(respRef, {
    attemptId: params.attemptId,
    userId: params.userId,
    exerciseId: params.exerciseId,
    questionId: params.questionId,
    questionOrder: Math.max(1, Math.min(25, params.questionOrder)),
    selectedAnswerId: params.selectedAnswerId,
    firstSelectedAnswerId: params.firstSelectedAnswerId,
    correctAnswerId: params.correctAnswerId,
    isCorrect: Boolean(params.isCorrect),
    firstTryCorrect: Boolean(params.firstTryCorrect),
    attemptsCount: Math.max(1, Math.min(20, params.attemptsCount)),
    completed: Boolean(params.completed),
    answeredAt: serverTimestamp(),
  });

  batch.update(attRef, {
    answeredCount: Math.max(0, Math.min(25, params.progressSnapshot.answeredCount)),
    correctCount: Math.max(0, Math.min(25, params.progressSnapshot.correctCount)),
    incorrectCount: Math.max(0, Math.min(25, params.progressSnapshot.incorrectCount)),
    retriesCount: Math.max(0, Math.min(200, params.progressSnapshot.retriesCount)),
    score: Math.max(0, Math.min(25, params.progressSnapshot.score)),
    accuracy: Math.max(0, Math.min(100, params.progressSnapshot.accuracy)),
    durationSec: Math.max(0, Math.min(14400, Math.round(params.progressSnapshot.durationSec))),
    currentQuestionIndex: Math.max(0, Math.min(25, params.progressSnapshot.currentQuestionIndex)),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `exerciseAttempts/${params.attemptId}/responses/${params.questionId}`,
    );
  }

  // Persist exact question checkpoint onto users/{uid} so any other device resumes here immediately
  const resumePatch: ResumePositionPatch = {
    lastActiveTopicId: params.exerciseId,
    lastActiveAttemptId: params.attemptId,
    lastCompletedQuestionIndex: Math.max(0, Math.min(25, params.progressSnapshot.currentQuestionIndex)),
    lastCompletedQuestionId: params.questionId.slice(0, 128),
  };
  if (typeof params.exerciseSection === 'number' && params.exerciseSection >= 1 && params.exerciseSection <= 4) {
    resumePatch.lastActiveSection = params.exerciseSection;
  }
  if (params.exerciseTitle) {
    resumePatch.lastActiveExerciseTitle = params.exerciseTitle.slice(0, 120);
  }
  void updateLearnerResumePosition(params.userId, resumePatch).catch(() => {
    // Non-blocking profile checkpoint
  });
}

export async function abandonExerciseAttempt(attemptId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'exerciseAttempts', attemptId), {
      status: 'abandoned',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `exerciseAttempts/${attemptId}`);
  }
}

export async function fetchUnfinishedAttempt(
  uid: string,
  exerciseId: AbhyasaTopicId,
): Promise<{ attempt: ExerciseAttemptRecord; responses: QuestionResponseRecord[] } | null> {
  const q = query(
    collection(db, 'exerciseAttempts'),
    where('userId', '==', uid),
    where('exerciseId', '==', exerciseId),
    where('status', '==', 'in_progress'),
    where('mode', '==', 'practice'),
    limit(5),
  );
  try {
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const attempts = snap.docs
      .map((d) => mapAttemptDoc(d.data()))
      .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
    const latest = attempts[0];
    const respSnap = await getDocs(
      query(
        collection(db, 'exerciseAttempts', latest.attemptId, 'responses'),
        where('userId', '==', uid),
      ),
    );
    const responses = respSnap.docs
      .map((d) => mapResponseDoc(d.data()))
      .sort((a, b) => a.questionOrder - b.questionOrder);
    return { attempt: latest, responses };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'exerciseAttempts');
  }
}

export async function fetchAttemptResponses(
  attemptId: string,
  uid: string,
): Promise<QuestionResponseRecord[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'exerciseAttempts', attemptId, 'responses'),
        where('userId', '==', uid),
      ),
    );
    return snap.docs
      .map((d) => mapResponseDoc(d.data()))
      .sort((a, b) => a.questionOrder - b.questionOrder);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `exerciseAttempts/${attemptId}/responses`);
  }
}

export interface FinalizeAttemptPayload {
  attemptId: string;
  exerciseId: AbhyasaTopicId;
  exerciseTitle: string;
  mode: AttemptMode;
  durationSec: number;
  allowedQuestionIds?: string[];
  responses: Array<{
    questionId: string;
    selectedAnswerId: string;
    firstSelectedAnswerId: string;
    attemptsCount: number;
  }>;
}

/**
 * Verifies every answer against the authoritative backend answer key,
 * writes the terminal completed attempt + question responses + updated profile +
 * privacy-safe leaderboard entry + newly unlocked Sanskrit badges to Firestore.
 */
export async function finalizeAndPersistAttempt(
  profile: LearnerProfile,
  payload: FinalizeAttemptPayload,
): Promise<{
  verified: VerifiedAttemptResult;
  updatedProfile: LearnerProfile;
  newlyEarnedBadges: LearnerRewardRecord[];
}> {
  const token = await getAuthIdToken();

  // Read fresh server profile so previousBestScore reflects any attempts completed on other devices
  const latestProfileBeforeGrade = (await fetchLearnerProfile(profile.uid)) ?? profile;
  const prevBest = latestProfileBeforeGrade.exerciseSummaries?.[payload.exerciseId]?.bestScore ?? 0;

  const res = await fetch('/api/learner/abhyasa/finalize-attempt', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      attemptId: payload.attemptId,
      exerciseId: payload.exerciseId,
      mode: payload.mode,
      durationSec: payload.durationSec,
      previousBestScore: prevBest,
      allowedQuestionIds: payload.allowedQuestionIds,
      responses: payload.responses,
    }),
  });

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    verified?: VerifiedAttemptResult;
  };
  if (!res.ok || !data.ok || !data.verified) {
    throw new Error(data.error || 'Server could not verify your score right now.');
  }

  const verified = data.verified;
  const attRef = doc(db, 'exerciseAttempts', payload.attemptId);
  const userRef = doc(db, 'users', profile.uid);

  // 1. Ensure attempt doc exists (crucial for offline-queued attempts) and write verified responses safely
  try {
    let preSnap = await getDoc(attRef);
    if (!preSnap.exists()) {
      const prevCount = latestProfileBeforeGrade.exerciseSummaries?.[payload.exerciseId]?.attemptsCount ?? 0;
      await setDoc(attRef, {
        attemptId: payload.attemptId,
        userId: profile.uid,
        exerciseId: payload.exerciseId,
        exerciseTitle: payload.exerciseTitle.slice(0, 120),
        attemptNumber: Math.max(1, prevCount + 1),
        mode: payload.mode,
        totalQuestions: Math.max(1, Math.min(25, verified.totalQuestions)),
        answeredCount: 0,
        correctCount: 0,
        incorrectCount: 0,
        retriesCount: 0,
        score: 0,
        accuracy: 0,
        earnedStars: 0,
        pointsAwarded: 0,
        durationSec: 0,
        currentQuestionIndex: 0,
        status: 'in_progress',
        startedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      preSnap = await getDoc(attRef);
    }

    if (preSnap.exists() && preSnap.data().status === 'in_progress') {
      // Load any previously checkpointed responses so immutable first-try fields remain intact on update
      const existingRespSnap = await getDocs(
        query(
          collection(db, 'exerciseAttempts', payload.attemptId, 'responses'),
          where('userId', '==', profile.uid),
        ),
      );
      const existingByQId = new Map<string, DocumentData>();
      for (const d of existingRespSnap.docs) {
        existingByQId.set(d.id, d.data());
      }

      const respBatch = writeBatch(db);
      for (const r of verified.verifiedResponses) {
        const respRef = doc(db, 'exerciseAttempts', payload.attemptId, 'responses', r.questionId);
        const existingResp = existingByQId.get(r.questionId);
        if (existingResp) {
          respBatch.update(respRef, {
            questionOrder: Math.max(1, Math.min(25, r.questionOrder)),
            selectedAnswerId: r.selectedAnswerId,
            correctAnswerId: r.correctAnswerId,
            isCorrect: r.isCorrect,
            attemptsCount: Math.max(1, Math.min(20, r.attemptsCount)),
            completed: r.completed,
            answeredAt: serverTimestamp(),
          });
        } else {
          respBatch.set(respRef, {
            attemptId: payload.attemptId,
            userId: profile.uid,
            exerciseId: payload.exerciseId,
            questionId: r.questionId,
            questionOrder: Math.max(1, Math.min(25, r.questionOrder)),
            selectedAnswerId: r.selectedAnswerId,
            firstSelectedAnswerId: r.firstSelectedAnswerId,
            correctAnswerId: r.correctAnswerId,
            isCorrect: r.isCorrect,
            firstTryCorrect: r.firstTryCorrect,
            attemptsCount: Math.max(1, Math.min(20, r.attemptsCount)),
            completed: r.completed,
            answeredAt: serverTimestamp(),
          });
        }
      }
      await respBatch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `exerciseAttempts/${payload.attemptId}/responses`);
  }

  // 2. Atomically lock the attempt and merge verified totals inside a Firestore transaction
  // Prevents simultaneous multi-device logins from overwriting each other or double-counting retries!
  const { createSeedAbhyasaExercises } = await import('../../shared/abhyasaSeedData');
  const seedExercises = createSeedAbhyasaExercises();
  const exerciseMeta = seedExercises.find((e) => e.id === payload.exerciseId);
  const nowIso = new Date().toISOString();
  const dayKey = getUtcDayKey();
  const weekKey = getUtcWeekKey();

  let updatedProfile: LearnerProfile = latestProfileBeforeGrade;

  try {
    updatedProfile = await runTransaction(db, async (tx) => {
      const [attSnap, userSnap] = await Promise.all([tx.get(attRef), tx.get(userRef)]);
      if (!userSnap.exists()) {
        throw new Error('Learner profile not found in cloud database.');
      }

      const freshProfile = mapUserDoc(userSnap.data());

      // Idempotency guard: if this attempt was already finalized (e.g. double-tap or other device), return fresh profile without double-adding
      if (attSnap.exists() && attSnap.data().status === 'completed') {
        return freshProfile;
      }

      const nextTotalQuestions = freshProfile.totalQuestionsAttempted + verified.totalQuestions;
      const nextTotalCorrect = freshProfile.totalCorrectAnswers + verified.correctCount;
      const nextTotalIncorrect = freshProfile.totalIncorrectAnswers + verified.incorrectCount;
      const nextOverallAccuracy = calculateAccuracyPercent(nextTotalCorrect, nextTotalQuestions);

      const mergedSummary = mergeExerciseSummaryWithAttempt(
        freshProfile.exerciseSummaries?.[payload.exerciseId],
        {
          exerciseId: payload.exerciseId,
          score: verified.score,
          accuracy: verified.accuracy,
          totalQuestions: verified.totalQuestions,
          completedAtIso: nowIso,
        },
      );

      const nextSummaries: Partial<Record<AbhyasaTopicId, ExerciseProgressSummary>> = {
        ...(freshProfile.exerciseSummaries || {}),
        [payload.exerciseId]: mergedSummary,
      };

      const nextPracticePoints =
        payload.mode === 'practice'
          ? freshProfile.practicePoints + verified.pointsAwarded
          : freshProfile.practicePoints;
      const nextChallengePoints =
        payload.mode === 'challenge'
          ? freshProfile.challengePoints + verified.pointsAwarded
          : freshProfile.challengePoints;
      const nextTotalPoints = nextPracticePoints + nextChallengePoints;

      const nextDailyPoints =
        (freshProfile.dailyKey === dayKey ? freshProfile.dailyPoints : 0) + verified.pointsAwarded;
      const nextWeeklyPoints =
        (freshProfile.weekKey === weekKey ? freshProfile.weeklyPoints : 0) + verified.pointsAwarded;

      const nextTotalExercisesCompleted = freshProfile.totalExercisesCompleted + 1;
      const nextTotalStars = freshProfile.totalStars + verified.earnedStars;
      const nextTotalCoins = freshProfile.totalCoins + verified.coinsAwarded;
      const streak = computeUpdatedStreak(
        freshProfile.currentStreak,
        freshProfile.longestStreak,
        freshProfile.lastStreakDateKey,
        dayKey,
      );
      const nextSyncVersion = (freshProfile.syncVersion ?? 0) + 1;

      tx.update(attRef, {
        answeredCount: verified.answeredCount,
        correctCount: verified.correctCount,
        incorrectCount: verified.incorrectCount,
        retriesCount: verified.retriesCount,
        score: verified.score,
        accuracy: verified.accuracy,
        earnedStars: verified.earnedStars,
        pointsAwarded: verified.pointsAwarded,
        durationSec: verified.durationSec,
        currentQuestionIndex: verified.totalQuestions,
        status: 'completed',
        verificationToken: verified.verificationToken,
        completedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const userUpdate: Record<string, unknown> = {
        totalExercisesCompleted: nextTotalExercisesCompleted,
        totalQuestionsAttempted: nextTotalQuestions,
        totalCorrectAnswers: nextTotalCorrect,
        totalIncorrectAnswers: nextTotalIncorrect,
        overallAccuracy: nextOverallAccuracy,
        totalStars: nextTotalStars,
        totalCoins: nextTotalCoins,
        practicePoints: nextPracticePoints,
        challengePoints: nextChallengePoints,
        totalPoints: nextTotalPoints,
        challengeWins: freshProfile.challengeWins,
        challengePlayed: freshProfile.challengePlayed,
        dailyPoints: nextDailyPoints,
        dailyKey: dayKey,
        weeklyPoints: nextWeeklyPoints,
        weekKey: weekKey,
        exerciseSummaries: nextSummaries,
        lastActiveTopicId: payload.exerciseId,
        lastActiveExerciseTitle: payload.exerciseTitle.slice(0, 120),
        lastActiveAttemptId: payload.attemptId,
        lastCompletedQuestionIndex: verified.totalQuestions,
        lastCompletedExerciseId: payload.exerciseId,
        currentStreak: streak.currentStreak,
        longestStreak: streak.longestStreak,
        lastStreakDateKey: streak.lastStreakDateKey,
        syncVersion: nextSyncVersion,
        updatedAt: serverTimestamp(),
        lastActivityAt: serverTimestamp(),
      };
      if (exerciseMeta?.section) {
        userUpdate.lastActiveSection = exerciseMeta.section;
      }

      tx.update(userRef, userUpdate);

      return {
        ...freshProfile,
        totalExercisesCompleted: nextTotalExercisesCompleted,
        totalQuestionsAttempted: nextTotalQuestions,
        totalCorrectAnswers: nextTotalCorrect,
        totalIncorrectAnswers: nextTotalIncorrect,
        overallAccuracy: nextOverallAccuracy,
        totalStars: nextTotalStars,
        totalCoins: nextTotalCoins,
        practicePoints: nextPracticePoints,
        challengePoints: nextChallengePoints,
        totalPoints: nextTotalPoints,
        dailyPoints: nextDailyPoints,
        dailyKey: dayKey,
        weeklyPoints: nextWeeklyPoints,
        weekKey: weekKey,
        exerciseSummaries: nextSummaries,
        lastActiveSection: exerciseMeta?.section ?? freshProfile.lastActiveSection,
        lastActiveTopicId: payload.exerciseId,
        lastActiveExerciseTitle: payload.exerciseTitle.slice(0, 120),
        lastActiveAttemptId: payload.attemptId,
        lastCompletedQuestionIndex: verified.totalQuestions,
        lastCompletedExerciseId: payload.exerciseId,
        currentStreak: streak.currentStreak,
        longestStreak: streak.longestStreak,
        lastStreakDateKey: streak.lastStreakDateKey,
        syncVersion: nextSyncVersion,
        updatedAtIso: nowIso,
        lastActivityAtIso: nowIso,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `exerciseAttempts/${payload.attemptId}`);
  }

  if (updatedProfile.leaderboardOptIn) {
    await upsertLeaderboardFromProfile(updatedProfile);
  }

  // Award milestone badges idempotently
  const newlyEarnedBadges = await checkAndAwardBadges(updatedProfile, verified);

  return { verified, updatedProfile, newlyEarnedBadges };
}

async function checkAndAwardBadges(
  profile: LearnerProfile,
  verified: VerifiedAttemptResult,
): Promise<LearnerRewardRecord[]> {
  const existingRewards = await fetchLearnerRewards(profile.uid);
  const ownedCodes = new Set(existingRewards.map((r) => r.badgeCode).filter(Boolean));
  const toAward: string[] = [];

  if (!ownedCodes.has('FIRST_ABHYASA') && profile.totalExercisesCompleted >= 1) {
    toAward.push('FIRST_ABHYASA');
  }
  if (!ownedCodes.has('HIGH_ACCURACY_90') && verified.accuracy >= 90) {
    toAward.push('HIGH_ACCURACY_90');
  }
  if (!ownedCodes.has('PERFECT_25') && verified.totalQuestions >= 25 && verified.score === 25) {
    toAward.push('PERFECT_25');
  }
  const completedDistinct = Object.values(profile.exerciseSummaries || {}).filter(
    (s) => s && s.status === 'completed',
  ).length;
  if (!ownedCodes.has('FIVE_EXERCISES') && completedDistinct >= 5) {
    toAward.push('FIVE_EXERCISES');
  }
  if (!ownedCodes.has('CHALLENGE_FIRST_WIN') && profile.challengeWins >= 1) {
    toAward.push('CHALLENGE_FIRST_WIN');
  }
  if (!ownedCodes.has('CHALLENGE_FIVE_WINS') && profile.challengeWins >= 5) {
    toAward.push('CHALLENGE_FIVE_WINS');
  }

  const created: LearnerRewardRecord[] = [];
  for (const code of toAward) {
    const def = SANSKRIT_BADGE_CATALOG[code];
    if (!def) continue;
    const rewardId = `badge_${profile.uid.slice(0, 12)}_${code}`;
    try {
      await setDoc(doc(db, 'learnerRewards', rewardId), {
        rewardId,
        userId: profile.uid,
        rewardType: 'badge',
        badgeCode: code,
        titleSanskrit: def.titleSanskrit,
        titleEnglish: def.titleEnglish,
        rewardValue: 50,
        exerciseId: verified.exerciseId,
        attemptId: verified.attemptId,
        earnedAt: serverTimestamp(),
      });
      created.push({
        rewardId,
        userId: profile.uid,
        rewardType: 'badge',
        badgeCode: code,
        titleSanskrit: def.titleSanskrit,
        titleEnglish: def.titleEnglish,
        rewardValue: 50,
        exerciseId: verified.exerciseId,
        attemptId: verified.attemptId,
        earnedAtIso: new Date().toISOString(),
      });
    } catch {
      // Ignore if badge already created concurrently
    }
  }
  return created;
}

// =============================================================================
// 3. Offline Sync Queue (Prevents Loss & Duplicate Submissions)
// =============================================================================

export interface OfflineQueuedAttempt {
  uid: string;
  payload: FinalizeAttemptPayload;
  queuedAtIso: string;
}

export function loadOfflineQueue(): OfflineQueuedAttempt[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueuedAttempt[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineAttempt(uid: string, payload: FinalizeAttemptPayload): void {
  if (typeof window === 'undefined') return;
  const current = loadOfflineQueue();
  const alreadyQueued = current.some((item) => item.payload.attemptId === payload.attemptId);
  const nowIso = new Date().toISOString();
  if (!alreadyQueued) {
    const next = [...current, { uid, payload, queuedAtIso: nowIso }];
    try {
      window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
    } catch {
      // Fall back to IndexedDB below even if localStorage is full
    }
  }
  // Mirror into durable IndexedDB queue keyed by deterministic idempotency ID
  void upsertSyncQueueEntry({
    activityId: `att_${payload.attemptId}`,
    uid,
    type: 'abhyasa_attempt',
    payload,
    createdAtIso: nowIso,
    attempts: 0,
    status: 'pending',
    lastError: null,
  });
}

export async function flushOfflineAttemptQueue(
  profile: LearnerProfile,
): Promise<{
  syncedCount: number;
  failedCount: number;
  lastError: string | null;
  updatedProfile: LearnerProfile;
}> {
  if (typeof window === 'undefined' || !navigator.onLine) {
    return { syncedCount: 0, failedCount: 0, lastError: null, updatedProfile: profile };
  }

  // Merge legacy localStorage queue AND durable IndexedDB queue (deduped by attemptId)
  const localAll = loadOfflineQueue();
  const idbAll = await listSyncQueueEntries(profile.uid);

  const byAttemptId = new Map<string, OfflineQueuedAttempt>();
  for (const item of localAll) {
    if (item.uid === profile.uid && item.payload?.attemptId) {
      byAttemptId.set(item.payload.attemptId, item);
      // Ensure legacy entry is backed up in IndexedDB
      void upsertSyncQueueEntry({
        activityId: `att_${item.payload.attemptId}`,
        uid: item.uid,
        type: 'abhyasa_attempt',
        payload: item.payload,
        createdAtIso: item.queuedAtIso || new Date().toISOString(),
        attempts: 0,
        status: 'pending',
      });
    }
  }
  for (const row of idbAll) {
    if (row.type !== 'abhyasa_attempt') continue;
    const payload = row.payload as FinalizeAttemptPayload;
    if (!payload?.attemptId) continue;
    if (!byAttemptId.has(payload.attemptId)) {
      byAttemptId.set(payload.attemptId, {
        uid: row.uid,
        payload,
        queuedAtIso: row.createdAtIso,
      });
    }
  }

  const mine = Array.from(byAttemptId.values());
  if (mine.length === 0) {
    return { syncedCount: 0, failedCount: 0, lastError: null, updatedProfile: profile };
  }

  let currentProfile = profile;
  let syncedCount = 0;
  let failedCount = 0;
  let lastError: string | null = null;
  const remaining: OfflineQueuedAttempt[] = localAll.filter((item) => item.uid !== profile.uid);

  for (const item of mine) {
    const activityId = `att_${item.payload.attemptId}`;
    try {
      // Idempotency guard: check if already completed in Firestore to avoid duplicate scores/stars
      const existingSnap = await getDoc(doc(db, 'exerciseAttempts', item.payload.attemptId));
      if (existingSnap.exists() && existingSnap.data()?.status === 'completed') {
        syncedCount += 1;
        await removeSyncQueueEntry(activityId);
        continue;
      }
      if (!existingSnap.exists()) {
        // Create parent attempt document first if started offline
        await setDoc(doc(db, 'exerciseAttempts', item.payload.attemptId), {
          attemptId: item.payload.attemptId,
          userId: profile.uid,
          exerciseId: item.payload.exerciseId,
          exerciseTitle: item.payload.exerciseTitle.slice(0, 120),
          attemptNumber: (currentProfile.exerciseSummaries?.[item.payload.exerciseId]?.attemptsCount ?? 0) + 1,
          mode: item.payload.mode,
          totalQuestions: Math.max(1, Math.min(25, item.payload.responses.length || 25)),
          answeredCount: 0,
          correctCount: 0,
          incorrectCount: 0,
          retriesCount: 0,
          score: 0,
          accuracy: 0,
          earnedStars: 0,
          pointsAwarded: 0,
          durationSec: 0,
          currentQuestionIndex: 0,
          status: 'in_progress',
          startedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const res = await finalizeAndPersistAttempt(currentProfile, item.payload);
      currentProfile = res.updatedProfile;
      syncedCount += 1;
      await removeSyncQueueEntry(activityId);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Could not sync offline lesson yet. Will retry automatically.';
      lastError = msg;
      failedCount += 1;
      remaining.push(item);
      await markSyncQueueEntryError(activityId, msg);
    }
  }

  try {
    window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
  } catch {
    // IndexedDB retains remaining entries even if localStorage is unavailable
  }
  return { syncedCount, failedCount, lastError, updatedProfile: currentProfile };
}

// =============================================================================
// 4. Learner Attempts History (Paginated) & Rewards
// =============================================================================

export async function fetchLearnerAttempts(
  uid: string,
  pageSize = 30,
  cursor?: QueryDocumentSnapshot<DocumentData> | null,
): Promise<{
  attempts: ExerciseAttemptRecord[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  const baseQuery = cursor
    ? query(
        collection(db, 'exerciseAttempts'),
        where('userId', '==', uid),
        orderBy('startedAt', 'desc'),
        startAfter(cursor),
        limit(pageSize + 1),
      )
    : query(
        collection(db, 'exerciseAttempts'),
        where('userId', '==', uid),
        orderBy('startedAt', 'desc'),
        limit(pageSize + 1),
      );

  try {
    const snap = await getDocs(baseQuery);
    const hasMore = snap.docs.length > pageSize;
    const slice = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      attempts: slice.map((d) => mapAttemptDoc(d.data())),
      lastDoc: slice.length > 0 ? slice[slice.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    // Fallback without composite index if index is still building
    try {
      const fallbackSnap = await getDocs(
        query(collection(db, 'exerciseAttempts'), where('userId', '==', uid), limit(100)),
      );
      const sorted = fallbackSnap.docs
        .map((d) => mapAttemptDoc(d.data()))
        .sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso));
      return { attempts: sorted.slice(0, pageSize), lastDoc: null, hasMore: false };
    } catch {
      handleFirestoreError(err, OperationType.LIST, 'exerciseAttempts');
    }
  }
}

export async function fetchLearnerRewards(uid: string): Promise<LearnerRewardRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'learnerRewards'), where('userId', '==', uid), limit(50)),
    );
    return snap.docs
      .map((d) => mapRewardDoc(d.data()))
      .sort((a, b) => b.earnedAtIso.localeCompare(a.earnedAtIso));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'learnerRewards');
  }
}

// =============================================================================
// 5. Global Leaderboard Queries (Opted-In Only, Age-Grouped, Never PII)
// =============================================================================

export type LeaderboardTimeframe = 'daily' | 'weekly' | 'all-time';
export type LeaderboardCategory = 'overall' | AbhyasaTopicId;

export async function fetchGlobalLeaderboard(params: {
  ageGroupFilter: LearnerAgeGroup | 'all';
  timeframe: LeaderboardTimeframe;
  category: LeaderboardCategory;
}): Promise<LeaderboardEntryRecord[]> {
  const q =
    params.ageGroupFilter === 'all'
      ? query(collection(db, 'leaderboardEntries'), where('isPublic', '==', true), limit(500))
      : query(
          collection(db, 'leaderboardEntries'),
          where('isPublic', '==', true),
          where('ageGroup', '==', params.ageGroupFilter),
          limit(500),
        );

  try {
    const snap = await getDocs(q);
    const todayKey = getUtcDayKey();
    const weekKey = getUtcWeekKey();
    const entries = snap.docs.map((d) => mapLeaderboardDoc(d.data()));

    const metricOf = (e: LeaderboardEntryRecord): number => {
      if (params.category !== 'overall') {
        return e.exerciseBestScores?.[params.category] ?? 0;
      }
      if (params.timeframe === 'daily') {
        return e.dailyKey === todayKey ? e.dailyPoints : 0;
      }
      if (params.timeframe === 'weekly') {
        return e.weekKey === weekKey ? e.weeklyPoints : 0;
      }
      return e.totalPoints;
    };

    return entries
      .filter((e) => metricOf(e) > 0 || params.timeframe === 'all-time')
      .sort((a, b) => {
        const diff = metricOf(b) - metricOf(a);
        if (diff !== 0) return diff;
        if (b.totalStars !== a.totalStars) return b.totalStars - a.totalStars;
        return b.challengeWins - a.challengeWins;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'leaderboardEntries');
  }
}

// =============================================================================
// 6. Challenge Mode (Server-Seeded Equal Question Sets + Verified Outcomes)
// =============================================================================

export async function createChallengeInvitation(params: {
  challenger: LearnerProfile;
  opponent: LeaderboardEntryRecord;
  exerciseId: AbhyasaTopicId;
  questionCount: 6 | 10 | 25;
}): Promise<ChallengeMatchRecord> {
  const token = await getAuthIdToken();
  const seedRes = await fetch('/api/learner/challenges/create-seed', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      exerciseId: params.exerciseId,
      questionCount: params.questionCount,
    }),
  });

  const seedData = (await seedRes.json()) as {
    ok?: boolean;
    error?: string;
    exerciseId: AbhyasaTopicId;
    exerciseTitle: string;
    questionIds: string[];
    timeLimitSec: number;
    seedToken: string;
  };
  if (!seedRes.ok || !seedData.ok) {
    throw new Error(seedData.error || 'Could not create fair challenge seed.');
  }

  const matchId = makeSafeId('ch');
  const payload = {
    matchId,
    exerciseId: seedData.exerciseId,
    exerciseTitle: seedData.exerciseTitle,
    ageGroup: params.challenger.ageGroup,
    questionIds: seedData.questionIds,
    timeLimitSec: seedData.timeLimitSec,
    challengerUid: params.challenger.uid,
    challengerNickname: params.challenger.nickname,
    opponentUid: params.opponent.uid,
    opponentNickname: params.opponent.nickname,
    participantUids: [params.challenger.uid, params.opponent.uid],
    status: 'pending',
    challengerSubmitted: false,
    opponentSubmitted: false,
    seedToken: seedData.seedToken,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'challengeMatches', matchId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `challengeMatches/${matchId}`);
  }

  return {
    matchId,
    exerciseId: seedData.exerciseId,
    exerciseTitle: seedData.exerciseTitle,
    ageGroup: params.challenger.ageGroup,
    questionIds: seedData.questionIds,
    timeLimitSec: seedData.timeLimitSec,
    challengerUid: params.challenger.uid,
    challengerNickname: params.challenger.nickname,
    opponentUid: params.opponent.uid,
    opponentNickname: params.opponent.nickname,
    participantUids: [params.challenger.uid, params.opponent.uid],
    status: 'pending',
    challengerSubmitted: false,
    opponentSubmitted: false,
    seedToken: seedData.seedToken,
    createdAtIso: new Date().toISOString(),
    updatedAtIso: new Date().toISOString(),
  };
}

export async function respondToChallengeInvitation(
  matchId: string,
  action: 'accepted' | 'declined',
): Promise<void> {
  try {
    await updateDoc(doc(db, 'challengeMatches', matchId), {
      status: action,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `challengeMatches/${matchId}`);
  }
}

export async function fetchMyChallengeMatches(uid: string): Promise<ChallengeMatchRecord[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'challengeMatches'),
        where('participantUids', 'array-contains', uid),
        limit(60),
      ),
    );
    return snap.docs
      .map((d) => mapChallengeDoc(d.data()))
      .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'challengeMatches');
  }
}

export async function submitChallengeAttemptResult(params: {
  profile: LearnerProfile;
  match: ChallengeMatchRecord;
  attemptId: string;
  durationSec: number;
  responses: Array<{
    questionId: string;
    selectedAnswerId: string;
    firstSelectedAnswerId: string;
    attemptsCount: number;
  }>;
}): Promise<{
  verified: VerifiedAttemptResult;
  updatedMatch: ChallengeMatchRecord;
  updatedProfile: LearnerProfile;
}> {
  // 1. Score on server against equal questionIds and timeLimitSec
  const token = await getAuthIdToken();
  const scoreRes = await fetch('/api/learner/challenges/score-match', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      attemptId: params.attemptId,
      exerciseId: params.match.exerciseId,
      questionIds: params.match.questionIds,
      timeLimitSec: params.match.timeLimitSec,
      durationSec: params.durationSec,
      responses: params.responses,
    }),
  });
  const scoreJson = (await scoreRes.json()) as {
    ok?: boolean;
    error?: string;
    verified?: VerifiedAttemptResult;
  };
  if (!scoreRes.ok || !scoreJson.ok || !scoreJson.verified) {
    throw new Error(scoreJson.error || 'Could not score challenge attempt on server.');
  }
  const verified = scoreJson.verified;

  // 2. Fetch fresh match doc to check if opponent already submitted
  const matchRef = doc(db, 'challengeMatches', params.match.matchId);
  const freshSnap = await getDoc(matchRef);
  if (!freshSnap.exists()) throw new Error('Challenge match not found.');
  const fresh = mapChallengeDoc(freshSnap.data());

  const isChallenger = fresh.challengerUid === params.profile.uid;
  const otherSubmitted = isChallenger ? fresh.opponentSubmitted : fresh.challengerSubmitted;

  const matchUpdate: Record<string, unknown> = isChallenger
    ? {
        challengerSubmitted: true,
        challengerScore: verified.score,
        challengerAccuracy: verified.accuracy,
        challengerDurationSec: verified.durationSec,
        challengerAttemptId: params.attemptId,
        updatedAt: serverTimestamp(),
      }
    : {
        opponentSubmitted: true,
        opponentScore: verified.score,
        opponentAccuracy: verified.accuracy,
        opponentDurationSec: verified.durationSec,
        opponentAttemptId: params.attemptId,
        updatedAt: serverTimestamp(),
      };

  let wonMatch = false;
  let winnerUid: string | undefined;
  let bonusPoints = 0;

  if (otherSubmitted) {
    const cScore = isChallenger ? verified.score : fresh.challengerScore ?? 0;
    const cAcc = isChallenger ? verified.accuracy : fresh.challengerAccuracy ?? 0;
    const cDur = isChallenger ? verified.durationSec : fresh.challengerDurationSec ?? 999;
    const oScore = !isChallenger ? verified.score : fresh.opponentScore ?? 0;
    const oAcc = !isChallenger ? verified.accuracy : fresh.opponentAccuracy ?? 0;
    const oDur = !isChallenger ? verified.durationSec : fresh.opponentDurationSec ?? 999;

    winnerUid = determineChallengeWinner(
      fresh.challengerUid,
      fresh.opponentUid,
      cScore,
      cAcc,
      cDur,
      oScore,
      oAcc,
      oDur,
    );
    wonMatch = winnerUid === params.profile.uid;
    bonusPoints = wonMatch ? 100 : winnerUid === 'draw' ? 40 : 15;
    matchUpdate.status = 'completed';
    matchUpdate.winnerUid = winnerUid;
    matchUpdate.pointsAwarded = verified.pointsAwarded + bonusPoints;
    matchUpdate.completedAt = serverTimestamp();
  }

  try {
    await updateDoc(matchRef, matchUpdate);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `challengeMatches/${params.match.matchId}`);
  }

  // 3. Persist the completed attempt & update learner challenge totals
  const { updatedProfile: baseUpdated } = await finalizeAndPersistAttempt(params.profile, {
    attemptId: params.attemptId,
    exerciseId: params.match.exerciseId,
    exerciseTitle: params.match.exerciseTitle,
    mode: 'challenge',
    durationSec: verified.durationSec,
    allowedQuestionIds: params.match.questionIds,
    responses: params.responses,
  });

  // Transactionally update challengePlayed / challengeWins / victory bonus so concurrent devices never clobber totals
  const dayKey = getUtcDayKey();
  const weekKey = getUtcWeekKey();
  const userRef = doc(db, 'users', params.profile.uid);
  let finalProfile: LearnerProfile = baseUpdated;

  try {
    finalProfile = await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return baseUpdated;
      const freshUser = mapUserDoc(snap.data());
      const nextChallengePlayed = freshUser.challengePlayed + 1;
      const nextChallengeWins = freshUser.challengeWins + (wonMatch ? 1 : 0);
      const nextChallengePoints = freshUser.challengePoints + bonusPoints;
      const nextTotalPoints = freshUser.practicePoints + nextChallengePoints;
      const nextDailyPoints =
        (freshUser.dailyKey === dayKey ? freshUser.dailyPoints : 0) + bonusPoints;
      const nextWeeklyPoints =
        (freshUser.weekKey === weekKey ? freshUser.weeklyPoints : 0) + bonusPoints;
      const nextCoins = freshUser.totalCoins + (wonMatch ? 50 : 0);
      const nextSyncVersion = (freshUser.syncVersion ?? 0) + 1;

      tx.update(userRef, {
        totalCoins: nextCoins,
        challengePoints: nextChallengePoints,
        totalPoints: nextTotalPoints,
        challengeWins: nextChallengeWins,
        challengePlayed: nextChallengePlayed,
        dailyPoints: nextDailyPoints,
        dailyKey: dayKey,
        weeklyPoints: nextWeeklyPoints,
        weekKey: weekKey,
        syncVersion: nextSyncVersion,
        updatedAt: serverTimestamp(),
        lastActivityAt: serverTimestamp(),
      });

      return {
        ...freshUser,
        totalCoins: nextCoins,
        challengePoints: nextChallengePoints,
        totalPoints: nextTotalPoints,
        challengeWins: nextChallengeWins,
        challengePlayed: nextChallengePlayed,
        dailyPoints: nextDailyPoints,
        dailyKey: dayKey,
        weeklyPoints: nextWeeklyPoints,
        weekKey: weekKey,
        syncVersion: nextSyncVersion,
        updatedAtIso: new Date().toISOString(),
        lastActivityAtIso: new Date().toISOString(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${params.profile.uid}`);
  }

  if (finalProfile.leaderboardOptIn) {
    await upsertLeaderboardFromProfile(finalProfile);
  }
  if (wonMatch) {
    await checkAndAwardBadges(finalProfile, verified);
  }

  const reloadedMatchSnap = await getDoc(matchRef);
  const updatedMatch = reloadedMatchSnap.exists()
    ? mapChallengeDoc(reloadedMatchSnap.data())
    : fresh;

  return { verified, updatedMatch, updatedProfile: finalProfile };
}

// =============================================================================
// 7. Administrator Analytics Queries (Protected by Admin Role Rules)
// =============================================================================

export interface AdminLearnerAnalytics {
  totalRegisteredLearners: number;
  totalCompletedAttempts: number;
  totalInProgressAttempts: number;
  learners: LearnerProfile[];
  attempts: ExerciseAttemptRecord[];
  exerciseStats: Array<{
    exerciseId: AbhyasaTopicId;
    completedCount: number;
    averageScore: number;
    averageAccuracy: number;
    uniqueLearners: number;
  }>;
  incompleteLearners: LearnerProfile[];
  hardestQuestions: Array<{
    exerciseId: AbhyasaTopicId;
    questionId: string;
    questionOrder: number;
    incorrectCount: number;
    totalCount: number;
    missRate: number;
  }>;
}

export async function fetchAdminLearnerAnalytics(): Promise<AdminLearnerAnalytics> {
  try {
    const [usersSnap, attemptsSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(500))),
      getDocs(query(collection(db, 'exerciseAttempts'), limit(400))),
    ]);

    const learners = usersSnap.docs
      .map((d) => mapUserDoc(d.data()))
      .sort((a, b) => b.lastActivityAtIso.localeCompare(a.lastActivityAtIso));

    const attempts = attemptsSnap.docs
      .map((d) => mapAttemptDoc(d.data()))
      .sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso));

    const completed = attempts.filter((a) => a.status === 'completed');
    const inProgress = attempts.filter((a) => a.status === 'in_progress');

    const byExercise = new Map<
      AbhyasaTopicId,
      { completedCount: number; sumScore: number; sumAcc: number; uids: Set<string> }
    >();

    for (const att of completed) {
      const cur = byExercise.get(att.exerciseId) ?? {
        completedCount: 0,
        sumScore: 0,
        sumAcc: 0,
        uids: new Set<string>(),
      };
      cur.completedCount += 1;
      cur.sumScore += att.score;
      cur.sumAcc += att.accuracy;
      cur.uids.add(att.userId);
      byExercise.set(att.exerciseId, cur);
    }

    const exerciseIds: AbhyasaTopicId[] = [...ABHYASA_TOPIC_IDS];

    const exerciseStats = exerciseIds.map((exerciseId) => {
      const stat = byExercise.get(exerciseId);
      return {
        exerciseId,
        completedCount: stat?.completedCount ?? 0,
        averageScore:
          stat && stat.completedCount > 0 ? Math.round((stat.sumScore / stat.completedCount) * 10) / 10 : 0,
        averageAccuracy:
          stat && stat.completedCount > 0 ? Math.round(stat.sumAcc / stat.completedCount) : 0,
        uniqueLearners: stat?.uids.size ?? 0,
      };
    });

    // Learners who have not yet completed all published curriculum exercises
    const { createSeedAbhyasaExercises } = await import('../../shared/abhyasaSeedData');
    const publishedIds = new Set(
      createSeedAbhyasaExercises()
        .filter((ex) => ex.status === 'published')
        .map((ex) => ex.id),
    );
    const incompleteLearners = learners.filter((l) => {
      const done = Object.entries(l.exerciseSummaries || {}).filter(
        ([id, s]) => publishedIds.has(id as AbhyasaTopicId) && s && s.status === 'completed',
      ).length;
      return done < publishedIds.size;
    });

    // Sample question-level responses from the most recent 25 completed attempts to find hardest questions
    const questionStatsMap = new Map<
      string,
      { exerciseId: AbhyasaTopicId; questionId: string; questionOrder: number; incorrect: number; total: number }
    >();

    const recentSample = completed.slice(0, 25);
    await Promise.all(
      recentSample.map(async (att) => {
        try {
          const rSnap = await getDocs(collection(db, 'exerciseAttempts', att.attemptId, 'responses'));
          for (const d of rSnap.docs) {
            const r = mapResponseDoc(d.data());
            const key = `${r.exerciseId}::${r.questionId}`;
            const cur = questionStatsMap.get(key) ?? {
              exerciseId: r.exerciseId,
              questionId: r.questionId,
              questionOrder: r.questionOrder,
              incorrect: 0,
              total: 0,
            };
            cur.total += 1;
            if (!r.firstTryCorrect) cur.incorrect += 1;
            questionStatsMap.set(key, cur);
          }
        } catch {
          // Skip individual attempt if inaccessible
        }
      }),
    );

    const hardestQuestions = Array.from(questionStatsMap.values())
      .filter((q) => q.incorrect > 0)
      .map((q) => ({
        exerciseId: q.exerciseId,
        questionId: q.questionId,
        questionOrder: q.questionOrder,
        incorrectCount: q.incorrect,
        totalCount: q.total,
        missRate: Math.round((q.incorrect / q.total) * 100),
      }))
      .sort((a, b) => b.incorrectCount - a.incorrectCount || b.missRate - a.missRate)
      .slice(0, 12);

    return {
      totalRegisteredLearners: learners.length,
      totalCompletedAttempts: completed.length,
      totalInProgressAttempts: inProgress.length,
      learners,
      attempts,
      exerciseStats,
      incompleteLearners,
      hardestQuestions,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

// =============================================================================
// 8. Cross-Device Resume Position, Cloud Arcade Sync, Pronunciation History & Real-Time Listeners
// =============================================================================

export interface ResumePositionPatch {
  lastActiveSection?: number;
  lastActiveTopicId?: AbhyasaTopicId;
  lastActiveExerciseTitle?: string;
  lastActiveAttemptId?: string;
  lastCompletedQuestionIndex?: number;
  lastCompletedQuestionId?: string;
  learningLevel?: number;
}

/**
 * Updates the learner's exact learning resume checkpoint and streak atomically
 * using Action 3 rules (cannot touch scores, points, or stars).
 */
export async function updateLearnerResumePosition(
  uid: string,
  patch: ResumePositionPatch,
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  const dayKey = getUtcDayKey();

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) return;
      const fresh = mapUserDoc(snap.data());
      const streak = computeUpdatedStreak(
        fresh.currentStreak,
        fresh.longestStreak,
        fresh.lastStreakDateKey,
        dayKey,
      );

      const updatePayload: Record<string, unknown> = {
        currentStreak: streak.currentStreak,
        longestStreak: streak.longestStreak,
        lastStreakDateKey: streak.lastStreakDateKey,
        syncVersion: (fresh.syncVersion ?? 0) + 1,
        updatedAt: serverTimestamp(),
        lastActivityAt: serverTimestamp(),
      };

      if (typeof patch.lastActiveSection === 'number' && patch.lastActiveSection >= 1 && patch.lastActiveSection <= 4) {
        updatePayload.lastActiveSection = Math.round(patch.lastActiveSection);
      }
      if (patch.lastActiveTopicId) {
        updatePayload.lastActiveTopicId = patch.lastActiveTopicId;
      }
      if (patch.lastActiveExerciseTitle) {
        updatePayload.lastActiveExerciseTitle = patch.lastActiveExerciseTitle.slice(0, 120);
      }
      if (patch.lastActiveAttemptId) {
        updatePayload.lastActiveAttemptId = patch.lastActiveAttemptId.slice(0, 128);
      }
      if (typeof patch.lastCompletedQuestionIndex === 'number') {
        updatePayload.lastCompletedQuestionIndex = Math.max(0, Math.min(25, Math.round(patch.lastCompletedQuestionIndex)));
      }
      if (patch.lastCompletedQuestionId) {
        updatePayload.lastCompletedQuestionId = patch.lastCompletedQuestionId.slice(0, 128);
      }
      if (typeof patch.learningLevel === 'number' && patch.learningLevel >= 1 && patch.learningLevel <= 6) {
        updatePayload.learningLevel = Math.round(patch.learningLevel);
      }

      tx.update(userRef, updatePayload);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function fetchCloudArcadeProgress(uid: string): Promise<CloudArcadeProgress | null> {
  const path = `users/${uid}/progress/arcade`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'progress', 'arcade'));
    if (!snap.exists()) return null;
    return mapCloudArcadeDoc(snap.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

/**
 * Conflict-safe transactional save of Arcade, Wordbook, Adventure Realms, and Daily progress.
 * Reads the latest cloud snapshot inside a Firestore transaction, merges non-conflicting progress
 * via mergeCloudArcadeProgress(), and commits with serverTimestamp() so simultaneous devices
 * never overwrite each other's newer achievements or best scores.
 */
export async function saveCloudArcadeProgressTransaction(
  uid: string,
  localState: Omit<CloudArcadeProgress, 'uid' | 'syncVersion' | 'updatedAtIso'> & {
    syncVersion?: number;
  },
): Promise<CloudArcadeProgress> {
  const progressRef = doc(db, 'users', uid, 'progress', 'arcade');
  const path = `users/${uid}/progress/arcade`;

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(progressRef);
      const remote = snap.exists() ? mapCloudArcadeDoc(snap.data()) : null;
      const merged = mergeCloudArcadeProgress(remote, {
        ...localState,
        uid,
      });

      const boundedDailyDates = merged.completedDailyDates.slice(-2000);
      const boundedDailyResults: CloudArcadeProgress['dailyResults'] = {};
      const resultKeys = Object.keys(merged.dailyResults).sort().slice(-2000);
      for (const k of resultKeys) {
        boundedDailyResults[k] = merged.dailyResults[k];
      }

      const writePayload = {
        uid: merged.uid,
        stars: merged.stars,
        coins: merged.coins,
        xp: merged.xp,
        gamesCompleted: merged.gamesCompleted,
        bestScores: merged.bestScores,
        bestStars: merged.bestStars,
        learnedWordIds: merged.learnedWordIds.slice(0, 400),
        favoriteWordIds: (merged.favoriteWordIds ?? []).slice(0, 900),
        practicedPronunciationIds: merged.practicedPronunciationIds.slice(0, 400),
        pronunciationAttempts: merged.pronunciationAttempts,
        gamesPlayedIds: merged.gamesPlayedIds.slice(0, 20),
        completedDailyDates: boundedDailyDates,
        dailyResults: boundedDailyResults,
        unlockedRealmIds: merged.unlockedRealmIds.slice(0, 20),
        completedRealmIds: merged.completedRealmIds.slice(0, 20),
        activityHistory: merged.activityHistory.slice(0, 40),
        syncVersion: merged.syncVersion,
        updatedAt: serverTimestamp(),
      };

      if (snap.exists()) {
        tx.update(progressRef, writePayload);
      } else {
        tx.set(progressRef, writePayload);
      }

      return merged;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Permanently appends an immutable Sanskrit pronunciation assessment record under the learner's UID.
 */
export async function savePronunciationAttemptRecord(
  uid: string,
  input: {
    wordId: string;
    devanagari: string;
    iast: string;
    english: string;
    score: number;
    transcriptionConfidence: number;
    passed: boolean;
    mastered: boolean;
    audioQuality: PronunciationAttemptRecord['audioQuality'];
    heardText: string;
    issues: string[];
    feedback: string;
  },
): Promise<PronunciationAttemptRecord> {
  const attemptId = makeSafeId('pron');
  const path = `users/${uid}/pronunciationHistory/${attemptId}`;
  const cleanPayload = {
    attemptId,
    userId: uid,
    wordId: input.wordId.slice(0, 64),
    devanagari: input.devanagari.slice(0, 80),
    iast: input.iast.slice(0, 80),
    english: input.english.slice(0, 80),
    score: Math.max(0, Math.min(100, Math.round(input.score))),
    transcriptionConfidence: Math.max(0, Math.min(100, Math.round(input.transcriptionConfidence))),
    passed: Boolean(input.passed),
    mastered: Boolean(input.mastered),
    audioQuality: input.audioQuality,
    heardText: (input.heardText || '').slice(0, 160),
    issues: (input.issues || []).slice(0, 12).map((s) => String(s).slice(0, 120)),
    feedback: (input.feedback || '').slice(0, 300),
    attemptedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'pronunciationHistory', attemptId), cleanPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return {
    ...cleanPayload,
    attemptedAtIso: new Date().toISOString(),
  };
}

export async function fetchPronunciationHistory(
  uid: string,
  maxItems = 40,
): Promise<PronunciationAttemptRecord[]> {
  const path = `users/${uid}/pronunciationHistory`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'pronunciationHistory'),
        orderBy('attemptedAt', 'desc'),
        limit(maxItems),
      ),
    );
    return snap.docs.map((d) => mapPronunciationDoc(d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

/**
 * Real-time Firestore subscriptions for seamless multi-device synchronisation.
 * Changes made on mobile appear automatically on laptop/tablet and vice versa.
 */
export function subscribeLearnerProfile(
  uid: string,
  onUpdate: (profile: LearnerProfile | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onUpdate(snap.exists() ? mapUserDoc(snap.data()) : null);
    },
    (err) => {
      if (onError) onError(err);
      else console.error('[Firestore] Profile listener error:', err);
    },
  );
}

export function subscribeLearnerAttempts(
  uid: string,
  onUpdate: (attempts: ExerciseAttemptRecord[]) => void,
  onError?: (err: Error) => void,
  maxItems = 50,
): Unsubscribe {
  const q = query(
    collection(db, 'exerciseAttempts'),
    where('userId', '==', uid),
    limit(maxItems),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapAttemptDoc(d.data()))
        .sort((a, b) => (b.updatedAtIso || b.startedAtIso).localeCompare(a.updatedAtIso || a.startedAtIso));
      onUpdate(list);
    },
    (err) => {
      if (onError) onError(err);
      else console.error('[Firestore] Attempts listener error:', err);
    },
  );
}

export function subscribeLearnerRewards(
  uid: string,
  onUpdate: (rewards: LearnerRewardRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'learnerRewards'),
    where('userId', '==', uid),
    limit(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapRewardDoc(d.data()))
        .sort((a, b) => b.earnedAtIso.localeCompare(a.earnedAtIso));
      onUpdate(list);
    },
    (err) => {
      if (onError) onError(err);
      else console.error('[Firestore] Rewards listener error:', err);
    },
  );
}

export function subscribeCloudArcadeProgress(
  uid: string,
  onUpdate: (progress: CloudArcadeProgress | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid, 'progress', 'arcade'),
    (snap) => {
      onUpdate(snap.exists() ? mapCloudArcadeDoc(snap.data()) : null);
    },
    (err) => {
      if (onError) onError(err);
      else console.error('[Firestore] Arcade progress listener error:', err);
    },
  );
}

export function subscribePronunciationHistory(
  uid: string,
  onUpdate: (records: PronunciationAttemptRecord[]) => void,
  onError?: (err: Error) => void,
  maxItems = 40,
): Unsubscribe {
  const q = query(
    collection(db, 'users', uid, 'pronunciationHistory'),
    orderBy('attemptedAt', 'desc'),
    limit(maxItems),
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => mapPronunciationDoc(d.data())));
    },
    (err) => {
      if (onError) onError(err);
      else console.error('[Firestore] Pronunciation history listener error:', err);
    },
  );
}

// =============================================================================
// 9. Per-Learner 6-Hour Word Recognition Repetition History (Cross-Device Sync)
// =============================================================================

function mapWordRecognitionDoc(raw: DocumentData, fallbackUid: string): WordRecognitionHistoryState {
  const rawSeen =
    raw.seenAtMs && typeof raw.seenAtMs === 'object'
      ? (raw.seenAtMs as Record<string, number>)
      : {};
  return {
    uid: typeof raw.uid === 'string' && raw.uid.trim() ? raw.uid : fallbackUid,
    seenAtMs: boundWordHistoryMap(rawSeen),
    lastWordId:
      typeof raw.lastWordId === 'string' && raw.lastWordId.trim() ? raw.lastWordId : null,
    syncVersion: typeof raw.syncVersion === 'number' ? raw.syncVersion : 0,
    updatedAtIso: tsToIso(raw.updatedAt),
  };
}

export async function fetchWordRecognitionHistory(
  uid: string,
): Promise<WordRecognitionHistoryState | null> {
  const path = `users/${uid}/progress/wordRecognition`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'progress', 'wordRecognition'));
    if (!snap.exists()) return null;
    return mapWordRecognitionDoc(snap.data(), uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveWordRecognitionHistoryTransaction(
  uid: string,
  localState: WordRecognitionHistoryState,
): Promise<WordRecognitionHistoryState> {
  const docRef = doc(db, 'users', uid, 'progress', 'wordRecognition');
  const path = `users/${uid}/progress/wordRecognition`;

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(docRef);
      const remote = snap.exists() ? mapWordRecognitionDoc(snap.data(), uid) : null;
      const merged = mergeWordRecognitionHistories(remote, localState, uid);

      const writePayload = {
        uid,
        seenAtMs: merged.seenAtMs,
        lastWordId: merged.lastWordId ?? null,
        syncVersion: merged.syncVersion,
        updatedAt: serverTimestamp(),
      };

      if (snap.exists()) {
        tx.update(docRef, writePayload);
      } else {
        tx.set(docRef, writePayload);
      }

      return merged;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeWordRecognitionHistory(
  uid: string,
  onUpdate: (history: WordRecognitionHistoryState | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid, 'progress', 'wordRecognition'),
    (snap) => {
      onUpdate(snap.exists() ? mapWordRecognitionDoc(snap.data(), uid) : null);
    },
    (err) => {
      if (onError) onError(err);
      else console.error('[Firestore] Word recognition history listener error:', err);
    },
  );
}

// =============================================================================
// 10. Permanent Firestore Star Wallet & Durable Per-UID Pending Arcade Sync Queue
// =============================================================================

export interface CloudStarWalletRecord {
  uid: string;
  balance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  legacyMigrated: boolean;
  transactionCount: number;
  syncVersion: number;
  updatedAtIso: string;
}

function clampNonNeg(val: unknown, max: number): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : 0;
  return Math.max(0, Math.min(max, n));
}

function mapCloudStarWalletDoc(raw: DocumentData, fallbackUid: string): CloudStarWalletRecord {
  return {
    uid: typeof raw.uid === 'string' && raw.uid.trim() ? raw.uid : fallbackUid,
    balance: clampNonNeg(raw.balance, 500000),
    lifetimeEarned: clampNonNeg(raw.lifetimeEarned, 500000),
    lifetimeSpent: clampNonNeg(raw.lifetimeSpent, 500000),
    legacyMigrated: Boolean(raw.legacyMigrated),
    transactionCount: clampNonNeg(raw.transactionCount, 500000),
    syncVersion: clampNonNeg(raw.syncVersion, 10000000),
    updatedAtIso: tsToIso(raw.updatedAt),
  };
}

/**
 * Reconciles a persisted Firestore star wallet with an incoming update.
 * Guarantees that an ephemeral container restart (which resets the server JSON file
 * to { balance: 0, lifetimeEarned: 0, lifetimeSpent: 0, legacyMigrated: false })
 * can NEVER wipe or decrease a learner's permanently persisted Firestore star balance.
 */
export function reconcileStarWallets(
  remote: CloudStarWalletRecord | null,
  incoming: {
    uid: string;
    balance: number;
    lifetimeEarned: number;
    lifetimeSpent: number;
    legacyMigrated: boolean;
    transactionCount: number;
    explicitSpendOrAdjust?: boolean;
  },
): CloudStarWalletRecord {
  const safeInBalance = clampNonNeg(incoming.balance, 500000);
  const safeInEarned = clampNonNeg(incoming.lifetimeEarned, 500000);
  const safeInSpent = clampNonNeg(incoming.lifetimeSpent, 500000);
  const safeInTx = clampNonNeg(incoming.transactionCount, 500000);

  if (!remote) {
    return {
      uid: incoming.uid,
      balance: safeInBalance,
      lifetimeEarned: Math.max(safeInEarned, safeInBalance + safeInSpent),
      lifetimeSpent: safeInSpent,
      legacyMigrated: Boolean(incoming.legacyMigrated || safeInBalance > 0 || safeInEarned > 0),
      transactionCount: safeInTx,
      syncVersion: 1,
      updatedAtIso: new Date().toISOString(),
    };
  }

  // If incoming looks like a wiped/un-migrated ephemeral wallet while Firestore already has stars, preserve Firestore!
  const looksLikeWipedEphemeral =
    !incoming.explicitSpendOrAdjust &&
    safeInBalance < remote.balance &&
    safeInSpent <= remote.lifetimeSpent &&
    safeInEarned < remote.lifetimeEarned;

  if (looksLikeWipedEphemeral) {
    return {
      ...remote,
      updatedAtIso: new Date().toISOString(),
    };
  }

  const nextLifetimeEarned = Math.max(remote.lifetimeEarned, safeInEarned);
  const nextLifetimeSpent = Math.max(remote.lifetimeSpent, safeInSpent);
  const nextBalance = incoming.explicitSpendOrAdjust
    ? safeInBalance
    : Math.max(remote.balance, safeInBalance, Math.max(0, nextLifetimeEarned - nextLifetimeSpent));

  return {
    uid: incoming.uid,
    balance: clampNonNeg(nextBalance, 500000),
    lifetimeEarned: clampNonNeg(Math.max(nextLifetimeEarned, nextBalance + nextLifetimeSpent), 500000),
    lifetimeSpent: clampNonNeg(nextLifetimeSpent, 500000),
    legacyMigrated: Boolean(remote.legacyMigrated || incoming.legacyMigrated || nextBalance > 0),
    transactionCount: clampNonNeg(Math.max(remote.transactionCount, safeInTx), 500000),
    syncVersion: remote.syncVersion + 1,
    updatedAtIso: new Date().toISOString(),
  };
}

export async function fetchCloudStarWallet(uid: string): Promise<CloudStarWalletRecord | null> {
  const path = `users/${uid}/progress/starWallet`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'progress', 'starWallet'));
    if (!snap.exists()) return null;
    return mapCloudStarWalletDoc(snap.data(), uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveCloudStarWalletTransaction(
  uid: string,
  incoming: {
    balance: number;
    lifetimeEarned: number;
    lifetimeSpent: number;
    legacyMigrated: boolean;
    transactionCount: number;
    explicitSpendOrAdjust?: boolean;
  },
): Promise<CloudStarWalletRecord> {
  const walletRef = doc(db, 'users', uid, 'progress', 'starWallet');
  const path = `users/${uid}/progress/starWallet`;

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(walletRef);
      const remote = snap.exists() ? mapCloudStarWalletDoc(snap.data(), uid) : null;
      const merged = reconcileStarWallets(remote, { uid, ...incoming });

      const payload = {
        uid: merged.uid,
        balance: merged.balance,
        lifetimeEarned: merged.lifetimeEarned,
        lifetimeSpent: merged.lifetimeSpent,
        legacyMigrated: merged.legacyMigrated,
        transactionCount: merged.transactionCount,
        syncVersion: merged.syncVersion,
        updatedAt: serverTimestamp(),
      };

      if (snap.exists()) {
        tx.update(walletRef, payload);
      } else {
        tx.set(walletRef, payload);
      }

      return merged;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function subscribeCloudStarWallet(
  uid: string,
  onUpdate: (wallet: CloudStarWalletRecord | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid, 'progress', 'starWallet'),
    (snap) => {
      onUpdate(snap.exists() ? mapCloudStarWalletDoc(snap.data(), uid) : null);
    },
    (err) => {
      if (onError) onError(err);
      else console.error('[Firestore] Star wallet listener error:', err);
    },
  );
}

const PENDING_ARCADE_SYNC_PREFIX = 'shabdafun_pending_arcade_sync_v1_';

export type PendingArcadePayload = Omit<CloudArcadeProgress, 'uid' | 'syncVersion' | 'updatedAtIso'>;

export function savePendingArcadeSync(uid: string, payload: PendingArcadePayload): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.setItem(
      `${PENDING_ARCADE_SYNC_PREFIX}${uid}`,
      JSON.stringify({ payload, queuedAtIso: new Date().toISOString() }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPendingArcadeSync(uid: string): PendingArcadePayload | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(`${PENDING_ARCADE_SYNC_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { payload?: PendingArcadePayload };
    return parsed?.payload ?? null;
  } catch {
    return null;
  }
}

export function clearPendingArcadeSync(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(`${PENDING_ARCADE_SYNC_PREFIX}${uid}`);
  } catch {
    // Ignore storage errors
  }
}


