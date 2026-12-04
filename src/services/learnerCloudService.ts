import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  startAfter,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  ABHYASA_TOPIC_IDS,
  type AbhyasaExercise,
  type AbhyasaTopicId,
} from '../../shared/abhyasaTypes';
import { createSeedAbhyasaExercises } from '../../shared/abhyasaSeedData';
import {
  calculateAccuracyPercent,
  determineChallengeWinner,
  getUtcDayKey,
  getUtcWeekKey,
  sanitizeNickname,
  SANSKRIT_BADGE_CATALOG,
  type AttemptMode,
  type ChallengeMatchRecord,
  type ExerciseAttemptRecord,
  type ExerciseProgressSummary,
  type LeaderboardEntryRecord,
  type LearnerAgeGroup,
  type LearnerProfile,
  type LearnerRewardRecord,
  type QuestionResponseRecord,
  type VerifiedAttemptResult,
} from '../../shared/learnerTypes';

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
    createdAtIso: tsToIso(data.createdAt),
    updatedAtIso: tsToIso(data.updatedAt),
    lastActivityAtIso: tsToIso(data.lastActivityAt),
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
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastActivityAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', input.uid), profilePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${input.uid}`);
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
  for (const [exId, summary] of Object.entries(profile.exerciseSummaries || {})) {
    if (summary && typeof summary.bestScore === 'number') {
      exerciseBestScores[exId] = Math.max(0, Math.min(25, summary.bestScore));
    }
  }

  const entryPayload = {
    uid: profile.uid,
    nickname: profile.nickname,
    ageGroup: profile.ageGroup,
    avatarSeed: profile.avatarSeed,
    isPublic: Boolean(profile.leaderboardOptIn),
    totalPoints: profile.totalPoints,
    practicePoints: profile.practicePoints,
    challengePoints: profile.challengePoints,
    dailyPoints: profile.dailyKey === getUtcDayKey() ? profile.dailyPoints : 0,
    dailyKey: getUtcDayKey(),
    weeklyPoints: profile.weekKey === getUtcWeekKey() ? profile.weeklyPoints : 0,
    weekKey: getUtcWeekKey(),
    totalStars: profile.totalStars,
    exercisesCompleted: profile.totalExercisesCompleted,
    challengeWins: profile.challengeWins,
    exerciseBestScores,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'leaderboardEntries', profile.uid), entryPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `leaderboardEntries/${profile.uid}`);
  }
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
  const prevBest = profile.exerciseSummaries?.[payload.exerciseId]?.bestScore ?? 0;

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

  // Write terminal attempt completion & ensure all verified question responses exist
  const batch = writeBatch(db);
  const attRef = doc(db, 'exerciseAttempts', payload.attemptId);

  for (const r of verified.verifiedResponses) {
    const respRef = doc(db, 'exerciseAttempts', payload.attemptId, 'responses', r.questionId);
    batch.set(respRef, {
      attemptId: payload.attemptId,
      userId: profile.uid,
      exerciseId: payload.exerciseId,
      questionId: r.questionId,
      questionOrder: r.questionOrder,
      selectedAnswerId: r.selectedAnswerId,
      firstSelectedAnswerId: r.firstSelectedAnswerId,
      correctAnswerId: r.correctAnswerId,
      isCorrect: r.isCorrect,
      firstTryCorrect: r.firstTryCorrect,
      attemptsCount: r.attemptsCount,
      completed: r.completed,
      answeredAt: serverTimestamp(),
    });
  }

  batch.update(attRef, {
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

  // Compute updated learner profile aggregates accurately (no double-counting)
  const dayKey = getUtcDayKey();
  const weekKey = getUtcWeekKey();
  const nextTotalQuestions = profile.totalQuestionsAttempted + verified.totalQuestions;
  const nextTotalCorrect = profile.totalCorrectAnswers + verified.correctCount;
  const nextTotalIncorrect = profile.totalIncorrectAnswers + verified.incorrectCount;
  const nextOverallAccuracy = calculateAccuracyPercent(nextTotalCorrect, nextTotalQuestions);

  const prevSummary = profile.exerciseSummaries?.[payload.exerciseId];
  const nextBestScore = Math.max(prevSummary?.bestScore ?? 0, verified.score);
  const nextBestAccuracy = Math.max(prevSummary?.bestAccuracy ?? 0, verified.accuracy);
  const nextAttemptsCount = (prevSummary?.attemptsCount ?? 0) + 1;

  const nextSummaries: Partial<Record<AbhyasaTopicId, ExerciseProgressSummary>> = {
    ...(profile.exerciseSummaries || {}),
    [payload.exerciseId]: {
      exerciseId: payload.exerciseId,
      status: 'completed',
      bestScore: nextBestScore,
      latestScore: verified.score,
      bestAccuracy: nextBestAccuracy,
      latestAccuracy: verified.accuracy,
      attemptsCount: nextAttemptsCount,
      totalQuestions: verified.totalQuestions,
      lastAttemptAtIso: new Date().toISOString(),
    },
  };

  const nextPracticePoints =
    payload.mode === 'practice'
      ? profile.practicePoints + verified.pointsAwarded
      : profile.practicePoints;
  const nextChallengePoints =
    payload.mode === 'challenge'
      ? profile.challengePoints + verified.pointsAwarded
      : profile.challengePoints;
  const nextTotalPoints = nextPracticePoints + nextChallengePoints;

  const nextDailyPoints =
    (profile.dailyKey === dayKey ? profile.dailyPoints : 0) + verified.pointsAwarded;
  const nextWeeklyPoints =
    (profile.weekKey === weekKey ? profile.weeklyPoints : 0) + verified.pointsAwarded;

  const nextTotalExercisesCompleted = profile.totalExercisesCompleted + 1;
  const nextTotalStars = profile.totalStars + verified.earnedStars;
  const nextTotalCoins = profile.totalCoins + verified.coinsAwarded;

  batch.update(doc(db, 'users', profile.uid), {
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
    challengeWins: profile.challengeWins,
    challengePlayed: profile.challengePlayed,
    dailyPoints: nextDailyPoints,
    dailyKey: dayKey,
    weeklyPoints: nextWeeklyPoints,
    weekKey: weekKey,
    exerciseSummaries: nextSummaries,
    updatedAt: serverTimestamp(),
    lastActivityAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `exerciseAttempts/${payload.attemptId}`);
  }

  // Reload authoritative profile & sync leaderboard + award badges
  const updatedProfile: LearnerProfile = {
    ...profile,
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
    updatedAtIso: new Date().toISOString(),
    lastActivityAtIso: new Date().toISOString(),
  };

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
  if (current.some((item) => item.payload.attemptId === payload.attemptId)) return;
  const next = [...current, { uid, payload, queuedAtIso: new Date().toISOString() }];
  window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
}

export async function flushOfflineAttemptQueue(
  profile: LearnerProfile,
): Promise<{ syncedCount: number; updatedProfile: LearnerProfile }> {
  if (typeof window === 'undefined' || !navigator.onLine) {
    return { syncedCount: 0, updatedProfile: profile };
  }
  const all = loadOfflineQueue();
  const mine = all.filter((item) => item.uid === profile.uid);
  if (mine.length === 0) return { syncedCount: 0, updatedProfile: profile };

  let currentProfile = profile;
  let syncedCount = 0;
  const remaining: OfflineQueuedAttempt[] = all.filter((item) => item.uid !== profile.uid);

  for (const item of mine) {
    try {
      // Check if already completed in Firestore to avoid duplicates
      const existingSnap = await getDoc(doc(db, 'exerciseAttempts', item.payload.attemptId));
      if (existingSnap.exists() && existingSnap.data()?.status === 'completed') {
        syncedCount += 1;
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
    } catch {
      remaining.push(item);
    }
  }

  window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
  return { syncedCount, updatedProfile: currentProfile };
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
      ? query(collection(db, 'leaderboardEntries'), where('isPublic', '==', true), limit(200))
      : query(
          collection(db, 'leaderboardEntries'),
          where('isPublic', '==', true),
          where('ageGroup', '==', params.ageGroupFilter),
          limit(200),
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

  // Update challengePlayed / challengeWins / victory bonus if won
  const nextChallengePlayed = baseUpdated.challengePlayed + 1;
  const nextChallengeWins = baseUpdated.challengeWins + (wonMatch ? 1 : 0);
  const nextChallengePoints = baseUpdated.challengePoints + bonusPoints;
  const nextTotalPoints = baseUpdated.practicePoints + nextChallengePoints;
  const dayKey = getUtcDayKey();
  const weekKey = getUtcWeekKey();

  try {
    await updateDoc(doc(db, 'users', params.profile.uid), {
      totalExercisesCompleted: baseUpdated.totalExercisesCompleted,
      totalQuestionsAttempted: baseUpdated.totalQuestionsAttempted,
      totalCorrectAnswers: baseUpdated.totalCorrectAnswers,
      totalIncorrectAnswers: baseUpdated.totalIncorrectAnswers,
      overallAccuracy: baseUpdated.overallAccuracy,
      totalStars: baseUpdated.totalStars,
      totalCoins: baseUpdated.totalCoins + (wonMatch ? 50 : 0),
      practicePoints: baseUpdated.practicePoints,
      challengePoints: nextChallengePoints,
      totalPoints: nextTotalPoints,
      challengeWins: nextChallengeWins,
      challengePlayed: nextChallengePlayed,
      dailyPoints: (baseUpdated.dailyKey === dayKey ? baseUpdated.dailyPoints : 0) + bonusPoints,
      dailyKey: dayKey,
      weeklyPoints: (baseUpdated.weekKey === weekKey ? baseUpdated.weeklyPoints : 0) + bonusPoints,
      weekKey: weekKey,
      exerciseSummaries: baseUpdated.exerciseSummaries,
      updatedAt: serverTimestamp(),
      lastActivityAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${params.profile.uid}`);
  }

  const finalProfile: LearnerProfile = {
    ...baseUpdated,
    challengePoints: nextChallengePoints,
    totalPoints: nextTotalPoints,
    challengeWins: nextChallengeWins,
    challengePlayed: nextChallengePlayed,
  };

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
      getDocs(query(collection(db, 'users'), limit(200))),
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
