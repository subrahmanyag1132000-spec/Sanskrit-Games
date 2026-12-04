import type { AbhyasaTopicId } from './abhyasaTypes.ts';

export type LearnerAgeGroup = '5-7' | '8-10' | '11-14';
export type UserRole = 'learner' | 'admin';
export type AttemptStatus = 'in_progress' | 'completed' | 'abandoned';
export type AttemptMode = 'practice' | 'challenge';
export type ChallengeStatus = 'pending' | 'accepted' | 'declined' | 'completed' | 'expired';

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
  createdAtIso: string;
  updatedAtIso: string;
  lastActivityAtIso: string;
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
