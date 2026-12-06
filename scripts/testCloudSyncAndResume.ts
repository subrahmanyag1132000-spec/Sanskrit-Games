import assert from 'node:assert/strict';
import {
  computeUpdatedStreak,
  mergeCloudArcadeProgress,
  mergeExerciseSummaryWithAttempt,
  resolveContinueLearningTarget,
  type CloudArcadeProgress,
  type ExerciseAttemptRecord,
  type LearnerProfile,
} from '../shared/learnerTypes';
import type { AbhyasaExercise, AbhyasaTopicId } from '../shared/abhyasaTypes';
import { createSeedAbhyasaExercises } from '../shared/abhyasaSeedData';
import {
  DEFAULT_PROGRESS,
  getMigratableGuestProgress,
  loadProgress,
  markGuestProgressMigrated,
  saveProgress,
} from '../src/utils/progress';

function makeMockExercise(
  id: AbhyasaTopicId,
  section: 1 | 2 | 3 | 4,
  number: number,
  code: string,
  titleDevanagari: string,
  titleEnglish: string,
  totalQuestions = 25,
): AbhyasaExercise {
  const base = createSeedAbhyasaExercises()[0];
  return {
    ...base,
    id,
    section,
    number,
    code,
    titleDevanagari,
    titleEnglish,
    status: 'published',
    questions: Array.from({ length: totalQuestions }, (_, idx) => ({
      ...base.questions[idx % base.questions.length],
      id: `${id}_q${idx + 1}`,
      order: idx + 1,
    })),
  };
}

function makeBaseProfile(uid: string): LearnerProfile {
  const now = '2026-12-06T01:00:00.000Z';
  return {
    uid,
    nickname: 'Aarav',
    ageGroup: '8-10',
    role: 'learner',
    avatarSeed: 1,
    parentConsentConfirmed: true,
    leaderboardOptIn: true,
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
    dailyKey: '2026-12-06',
    weeklyPoints: 0,
    weekKey: '2026-W49',
    exerciseSummaries: {},
    createdAtIso: now,
    updatedAtIso: now,
    lastActivityAtIso: now,
  };
}

// ---------------------------------------------------------------------------
// 1. Exact Multi-Device Resume Position (Section 1 & 2 completed, Sec 3 Topic 3.4 Q9 -> Q10)
// ---------------------------------------------------------------------------
{
  const exercises: AbhyasaExercise[] = [
    makeMockExercise('intro-names', 1, 1, '1.1', 'भवतः नाम किम्', 'Introductions'),
    makeMockExercise('vastunam-namani', 2, 6, '2.1', 'वस्तूनां नामानि', 'Names of Objects'),
    makeMockExercise('tasya-etasya-kasya', 3, 8, '3.1', 'तस्य / एतस्य / कस्य', 'Masculine Possessive'),
    makeMockExercise('ramah-ramasya-pustakam-pustakasya', 3, 11, '3.4', 'रामः → रामस्य', 'Possessive Forms', 25),
    makeMockExercise('kriyapadani-vartamana', 4, 15, '4.1A', 'क्रियापदानि', 'Present Tense Verbs', 25),
  ];

  const profile = makeBaseProfile('uid_google_aarav');
  profile.exerciseSummaries = {
    'intro-names': {
      exerciseId: 'intro-names',
      status: 'completed',
      bestScore: 24,
      latestScore: 24,
      bestAccuracy: 96,
      latestAccuracy: 96,
      attemptsCount: 1,
      totalQuestions: 25,
      lastAttemptAtIso: '2026-12-04T10:00:00.000Z',
    },
    'vastunam-namani': {
      exerciseId: 'vastunam-namani',
      status: 'completed',
      bestScore: 23,
      latestScore: 23,
      bestAccuracy: 92,
      latestAccuracy: 92,
      attemptsCount: 1,
      totalQuestions: 25,
      lastAttemptAtIso: '2026-12-05T10:00:00.000Z',
    },
  };

  // Learner completed Question 9 (0-based index 8 answered -> nextQuestionIndex 9, answeredCount 9) on Laptop
  const inProgressAttempt: ExerciseAttemptRecord = {
    attemptId: 'att_laptop_3_4',
    userId: profile.uid,
    exerciseId: 'ramah-ramasya-pustakam-pustakasya',
    exerciseTitle: 'रामः → रामस्य',
    attemptNumber: 1,
    mode: 'practice',
    status: 'in_progress',
    totalQuestions: 25,
    answeredCount: 9,
    currentQuestionIndex: 9, // 0-based index 9 == Question 10
    correctCount: 8,
    incorrectCount: 1,
    retriesCount: 1,
    score: 8,
    accuracy: 89,
    earnedStars: 0,
    pointsAwarded: 0,
    durationSec: 120,
    startedAtIso: '2026-12-06T01:00:00.000Z',
    updatedAtIso: '2026-12-06T01:05:00.000Z',
  };

  const target = resolveContinueLearningTarget(profile, [inProgressAttempt], exercises);
  assert.ok(target, 'Expected a resume target');
  assert.equal(target.kind, 'resume_attempt');
  assert.equal(target.section, 3);
  assert.equal(target.topicId, 'ramah-ramasya-pustakam-pustakasya');
  assert.equal(target.topicCode, '3.4');
  assert.equal(target.answeredCount, 9);
  assert.equal(target.nextQuestionNumber, 10, 'Must resume at Question 10 without restarting from Q1');
  console.log('PASS 1: Exact multi-device resume target (Section 3, Topic 3.4, Question 10/25)');

  // -------------------------------------------------------------------------
  // 2. Next uncompleted topic progression & all-completed review fallback
  // -------------------------------------------------------------------------
  profile.exerciseSummaries['tasya-etasya-kasya'] = {
    exerciseId: 'tasya-etasya-kasya',
    status: 'completed',
    bestScore: 22,
    latestScore: 22,
    bestAccuracy: 88,
    latestAccuracy: 88,
    attemptsCount: 1,
    totalQuestions: 25,
    lastAttemptAtIso: '2026-12-06T01:10:00.000Z',
  };
  profile.exerciseSummaries['ramah-ramasya-pustakam-pustakasya'] = {
    exerciseId: 'ramah-ramasya-pustakam-pustakasya',
    status: 'completed',
    bestScore: 23,
    latestScore: 23,
    bestAccuracy: 92,
    latestAccuracy: 92,
    attemptsCount: 1,
    totalQuestions: 25,
    lastAttemptAtIso: '2026-12-06T01:20:00.000Z',
  };

  const nextTarget = resolveContinueLearningTarget(profile, [], exercises);
  assert.ok(nextTarget);
  assert.equal(nextTarget.kind, 'next_topic');
  assert.equal(nextTarget.section, 4);
  assert.equal(nextTarget.topicId, 'kriyapadani-vartamana');

  profile.exerciseSummaries['kriyapadani-vartamana'] = {
    exerciseId: 'kriyapadani-vartamana',
    status: 'completed',
    bestScore: 25,
    latestScore: 25,
    bestAccuracy: 100,
    latestAccuracy: 100,
    attemptsCount: 1,
    totalQuestions: 25,
    lastAttemptAtIso: '2026-12-06T02:00:00.000Z',
  };
  profile.lastCompletedExerciseId = 'kriyapadani-vartamana';
  const reviewTarget = resolveContinueLearningTarget(profile, [], exercises);
  assert.ok(reviewTarget);
  assert.equal(reviewTarget.kind, 'review_topic');
  assert.equal(reviewTarget.topicId, 'kriyapadani-vartamana');
  console.log('PASS 2: Sequential next-topic progression and all-complete review fallback');
}

// ---------------------------------------------------------------------------
// 3. Multiple Attempts Retention & No Improper Score Summing (85%, 90%, 80%)
// ---------------------------------------------------------------------------
{
  const s1 = mergeExerciseSummaryWithAttempt(undefined, {
    exerciseId: 'intro-names',
    score: 21,
    accuracy: 85,
    totalQuestions: 25,
    completedAtIso: '2026-12-06T01:00:00.000Z',
  });
  const s2 = mergeExerciseSummaryWithAttempt(s1, {
    exerciseId: 'intro-names',
    score: 23,
    accuracy: 90,
    totalQuestions: 25,
    completedAtIso: '2026-12-06T01:15:00.000Z',
  });
  const s3 = mergeExerciseSummaryWithAttempt(s2, {
    exerciseId: 'intro-names',
    score: 20,
    accuracy: 80,
    totalQuestions: 25,
    completedAtIso: '2026-12-06T01:30:00.000Z',
  });

  assert.equal(s3.attemptsCount, 3, 'Must count all 3 attempts');
  assert.equal(s3.bestAccuracy, 90, 'Best accuracy must be 90 (not summed to 255)');
  assert.equal(s3.latestAccuracy, 80, 'Latest accuracy must be 80');
  assert.equal(s3.bestScore, 23);
  assert.equal(s3.latestScore, 20);
  console.log('PASS 3: Multi-attempt scoring preserves best=90%, latest=80%, attempts=3 without summing');

  // -------------------------------------------------------------------------
  // 4. Out-of-order stale write protection
  // -------------------------------------------------------------------------
  const afterStale = mergeExerciseSummaryWithAttempt(s3, {
    exerciseId: 'intro-names',
    score: 18,
    accuracy: 70,
    totalQuestions: 25,
    completedAtIso: '2026-12-06T00:45:00.000Z', // Older than s3's 01:30
  });
  assert.equal(afterStale.latestAccuracy, 80, 'Stale older attempt must NOT overwrite newer latestAccuracy');
  assert.equal(afterStale.bestAccuracy, 90, 'Best accuracy must remain 90');
  assert.equal(afterStale.lastAttemptAtIso, '2026-12-06T01:30:00.000Z');
  assert.equal(afterStale.attemptsCount, 4);
  console.log('PASS 4: Out-of-order stale device write does not overwrite newer latest score');
}

// ---------------------------------------------------------------------------
// 5. Simultaneous Multi-Device Arcade Merge (Laptop + Mobile Conflict Resolution)
// ---------------------------------------------------------------------------
{
  const laptopCloud: CloudArcadeProgress = {
    uid: 'uid_google_aarav',
    stars: 14,
    coins: 280,
    xp: 420,
    gamesCompleted: 4,
    bestScores: { 'manduka-hop': 850, 'chitra-match': 600 },
    bestStars: { 'manduka-hop': 3, 'chitra-match': 2 },
    learnedWordIds: ['gaja', 'surya', 'kamala'],
    practicedPronunciationIds: ['gaja'],
    pronunciationAttempts: 3,
    gamesPlayedIds: ['manduka-hop', 'chitra-match'],
    completedDailyDates: ['2026-12-05'],
    dailyResults: { '2026-12-05': { score: 4, total: 5, bonusStarsEarned: 2 } },
    unlockedRealmIds: ['lotus-pond', 'sky-garden'],
    completedRealmIds: ['lotus-pond'],
    activityHistory: [
      {
        id: 'act_shared_1',
        title: 'Manduka Hop',
        kind: 'game',
        score: 850,
        starsEarned: 3,
        coinsEarned: 80,
        timestamp: 1765000000000,
      },
      {
        id: 'act_laptop_2',
        title: 'Daily Quiz',
        kind: 'daily',
        score: 4,
        starsEarned: 2,
        coinsEarned: 70,
        timestamp: 1765001000000,
      },
    ],
    syncVersion: 5,
    updatedAtIso: '2026-12-06T01:00:00.000Z',
  };

  const mobileLocal = {
    uid: 'uid_google_aarav',
    stars: 16,
    coins: 310,
    xp: 460,
    gamesCompleted: 5,
    bestScores: { 'manduka-hop': 700, 'chitra-match': 920, 'smriti-cards': 500 },
    bestStars: { 'manduka-hop': 2, 'chitra-match': 3, 'smriti-cards': 2 },
    learnedWordIds: ['gaja', 'mayura', 'chandra'],
    practicedPronunciationIds: ['gaja', 'mayura'],
    pronunciationAttempts: 6,
    gamesPlayedIds: ['chitra-match', 'smriti-cards'],
    completedDailyDates: ['2026-12-05', '2026-12-06'],
    dailyResults: {
      '2026-12-05': { score: 5, total: 5, bonusStarsEarned: 3 },
      '2026-12-06': { score: 5, total: 5, bonusStarsEarned: 3 },
    },
    unlockedRealmIds: ['lotus-pond', 'voice-grove'],
    completedRealmIds: ['voice-grove'],
    activityHistory: [
      {
        id: 'act_shared_1', // duplicate ID must be deduplicated
        title: 'Manduka Hop',
        kind: 'game' as const,
        score: 850,
        starsEarned: 3,
        coinsEarned: 80,
        timestamp: 1765000000000,
      },
      {
        id: 'act_mobile_3',
        title: 'Pronounced मयूरः',
        kind: 'pronunciation' as const,
        score: 94,
        starsEarned: 1,
        coinsEarned: 25,
        timestamp: 1765002000000,
      },
    ],
    syncVersion: 4, // mobile was slightly behind cloud version
  };

  const merged = mergeCloudArcadeProgress(laptopCloud, mobileLocal, '2026-12-06T02:00:00.000Z');
  assert.equal(merged.syncVersion, 6, 'syncVersion must strictly increment from max(5, 4) + 1');
  assert.equal(merged.bestScores['manduka-hop'], 850, 'Must preserve Laptop higher manduka-hop score');
  assert.equal(merged.bestScores['chitra-match'], 920, 'Must preserve Mobile higher chitra-match score');
  assert.equal(merged.bestScores['smriti-cards'], 500, 'Must include Mobile new game score');
  assert.deepEqual(
    [...merged.learnedWordIds].sort(),
    ['chandra', 'gaja', 'kamala', 'mayura', 'surya'],
    'Must union learned words from both devices without loss',
  );
  assert.deepEqual(
    [...merged.practicedPronunciationIds].sort(),
    ['gaja', 'mayura'],
    'Must union mastered pronunciation words',
  );
  assert.deepEqual(
    [...merged.completedRealmIds].sort(),
    ['lotus-pond', 'voice-grove'],
    'Must union completed realms from both devices',
  );
  assert.equal(merged.dailyResults['2026-12-05'].score, 5, 'Must keep higher daily score for same day');
  assert.equal(merged.dailyResults['2026-12-06'].score, 5, 'Must keep new daily completion');
  assert.equal(merged.activityHistory.length, 3, 'Must deduplicate act_shared_1 and keep all 3 unique entries');
  assert.equal(merged.activityHistory[0].id, 'act_mobile_3', 'Must sort newest activity first');
  console.log('PASS 5: Simultaneous Laptop + Mobile arcade progress merges conflict-safely with zero data loss');
}

// ---------------------------------------------------------------------------
// 6. Cross-Device Learning Streak Calculation
// ---------------------------------------------------------------------------
{
  const day1 = computeUpdatedStreak(0, 0, undefined, '2026-12-04');
  assert.deepEqual(day1, { currentStreak: 1, longestStreak: 1, lastStreakDateKey: '2026-12-04' });

  // Second device completes another activity on same day -> stays 1 (idempotent)
  const day1Repeat = computeUpdatedStreak(day1.currentStreak, day1.longestStreak, day1.lastStreakDateKey, '2026-12-04');
  assert.equal(day1Repeat.currentStreak, 1);

  // Next day -> increments to 2
  const day2 = computeUpdatedStreak(day1Repeat.currentStreak, day1Repeat.longestStreak, day1Repeat.lastStreakDateKey, '2026-12-05');
  assert.deepEqual(day2, { currentStreak: 2, longestStreak: 2, lastStreakDateKey: '2026-12-05' });

  // Stale offline sync from earlier day -> does NOT reset streak
  const stale = computeUpdatedStreak(day2.currentStreak, day2.longestStreak, day2.lastStreakDateKey, '2026-12-03');
  assert.equal(stale.currentStreak, 2);
  assert.equal(stale.lastStreakDateKey, '2026-12-05');

  // Missed a day -> resets currentStreak to 1, preserves longestStreak = 2
  const afterGap = computeUpdatedStreak(day2.currentStreak, day2.longestStreak, day2.lastStreakDateKey, '2026-12-08');
  assert.deepEqual(afterGap, { currentStreak: 1, longestStreak: 2, lastStreakDateKey: '2026-12-08' });
  console.log('PASS 6: Learning streak handles same-day idempotency, next-day increment, stale events, and gaps');
}

// ---------------------------------------------------------------------------
// 7. Strict UID Account Isolation & Safe One-Time Guest Migration
// ---------------------------------------------------------------------------
{
  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
  };
  (globalThis as unknown as { window: { localStorage: typeof mockLocalStorage } }).window = {
    localStorage: mockLocalStorage,
  };

  // Guest plays locally before signing in
  saveProgress({ ...DEFAULT_PROGRESS, stars: 5, coins: 120, learnedWordIds: ['gaja', 'surya'] }, null);

  // Learner A signs in on this browser -> eligible for one-time guest migration
  const guestForA = getMigratableGuestProgress('uid_learner_A');
  assert.ok(guestForA, 'First learner signing in should be able to migrate unclaimed guest progress');
  assert.equal(guestForA.stars, 5);
  markGuestProgressMigrated('uid_learner_A');

  saveProgress({ ...guestForA, studentName: 'LearnerA', stars: 12, learnedWordIds: ['gaja', 'surya', 'kamala'] }, 'uid_learner_A');

  // Learner B signs in on the SAME browser later -> must NOT receive Learner A's data OR the already-migrated guest data!
  const guestForB = getMigratableGuestProgress('uid_learner_B');
  assert.equal(guestForB, null, 'Already-migrated guest progress must NEVER be assigned to a second learner');

  const cachedForB = loadProgress('uid_learner_B');
  assert.equal(cachedForB.stars, 0, 'Learner B must start clean with zero cross-account bleed from Learner A');
  assert.equal(cachedForB.learnedWordIds.length, 0);

  // Learner A signs back in -> exact UID cache intact
  const cachedForA = loadProgress('uid_learner_A');
  assert.equal(cachedForA.stars, 12);
  assert.deepEqual(cachedForA.learnedWordIds, ['gaja', 'surya', 'kamala']);
  console.log('PASS 7: UID-namespaced local storage & one-time guest migration prevent all cross-account bleed');
}

console.log('\nALL 7 CLOUD SYNC, MULTI-DEVICE RESUME & ISOLATION TESTS PASSED!');
