import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  mergeCloudArcadeProgress,
  mergeExerciseSummaryWithAttempt,
  computeUpdatedStreak,
  type CloudArcadeProgress,
} from '../shared/learnerTypes';
import {
  computeDailyStreak,
  generateDailyChallenge,
} from '../src/utils/dailyChallenge';
import {
  reconcileStarWallets,
  type CloudStarWalletRecord,
} from '../src/services/learnerCloudService';

const EXPECTED_PROJECT_ID = 'project-72608a36-885b-4647-945';
const EXPECTED_DATABASE_ID = 'ai-studio-shabdafun-fb72342d-d9e5-4ddd-bab3-3a92b66a946d';

async function runTests(): Promise<void> {
  console.log('=== ShabdaFun Persistence & Daily Reset Verification ===\n');

  // 1. Verify existing Firebase Project ID & Firestore Database ID (never created a new one)
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
    projectId: string;
    firestoreDatabaseId: string;
    apiKey: string;
  };
  assert.equal(cfg.projectId, EXPECTED_PROJECT_ID, 'Must preserve exact existing Firebase projectId');
  assert.equal(cfg.firestoreDatabaseId, EXPECTED_DATABASE_ID, 'Must preserve exact existing Firestore databaseId');
  console.log('[PASS] 1. Firebase config preserves existing project & Firestore database ID:', cfg.firestoreDatabaseId);

  // 2. Test A–F: Stable UID keying & conflict-safe cross-device merge without data loss or duplicates
  const uidA = 'google-uid-learner-alpha-123';
  const device1Cloud: CloudArcadeProgress = {
    uid: uidA,
    stars: 42,
    coins: 960,
    xp: 420,
    gamesCompleted: 14,
    bestScores: { 'manduka-hop': 120, 'chitra-match': 95 },
    bestStars: { 'manduka-hop': 3, 'chitra-match': 3 },
    learnedWordIds: ['gajah', 'ashvah', 'suryah'],
    practicedPronunciationIds: ['gajah'],
    pronunciationAttempts: 5,
    gamesPlayedIds: ['manduka-hop', 'chitra-match'],
    completedDailyDates: ['2026-12-08', '2026-12-09'],
    dailyResults: {
      '2026-12-08': { score: 4, total: 5, bonusStarsEarned: 3 },
      '2026-12-09': { score: 5, total: 5, bonusStarsEarned: 8 },
    },
    unlockedRealmIds: ['forest-dawn', 'river-song'],
    completedRealmIds: ['forest-dawn'],
    activityHistory: [
      {
        id: 'act-1',
        title: 'Manduka Hop',
        kind: 'game',
        score: 120,
        starsEarned: 3,
        coinsEarned: 90,
        timestamp: 1796800000000,
      },
    ],
    syncVersion: 7,
    updatedAtIso: '2026-12-09T18:00:00.000Z',
  };

  // Simulate another device or fresh browser session with partial/empty local state merging with cloud
  const mergedWithEmptyLocal = mergeCloudArcadeProgress(device1Cloud, {
    uid: uidA,
    stars: 0,
    coins: 0,
    xp: 0,
    gamesCompleted: 0,
    bestScores: {},
    bestStars: {},
    learnedWordIds: [],
    practicedPronunciationIds: [],
    pronunciationAttempts: 0,
    gamesPlayedIds: [],
    completedDailyDates: [],
    dailyResults: {},
    unlockedRealmIds: ['forest-dawn'],
    completedRealmIds: [],
    activityHistory: [],
  });

  assert.equal(mergedWithEmptyLocal.uid, uidA);
  assert.equal(mergedWithEmptyLocal.stars, 42, 'Empty local browser must NEVER wipe cloud stars');
  assert.equal(mergedWithEmptyLocal.coins, 960, 'Empty local browser must NEVER wipe cloud coins');
  assert.equal(mergedWithEmptyLocal.gamesCompleted, 14, 'Empty local browser must NEVER wipe gamesCompleted');
  assert.deepEqual(mergedWithEmptyLocal.completedDailyDates, ['2026-12-08', '2026-12-09']);
  assert.equal(mergedWithEmptyLocal.syncVersion, 8);

  // Simulate idempotent retry of the exact same activity & word (Test H duplicate protection)
  const retryMerged = mergeCloudArcadeProgress(device1Cloud, {
    ...device1Cloud,
    stars: 45,
    learnedWordIds: ['gajah', 'ashvah', 'suryah', 'kamalam'],
    activityHistory: [
      device1Cloud.activityHistory[0],
      {
        id: 'act-2',
        title: 'Chitra Match',
        kind: 'game',
        score: 100,
        starsEarned: 3,
        coinsEarned: 100,
        timestamp: 1796800100000,
      },
    ],
  });
  const retryMergedTwice = mergeCloudArcadeProgress(retryMerged, {
    ...device1Cloud,
    stars: 45,
    learnedWordIds: ['gajah', 'ashvah', 'suryah', 'kamalam'],
    activityHistory: [
      device1Cloud.activityHistory[0],
      {
        id: 'act-2',
        title: 'Chitra Match',
        kind: 'game',
        score: 100,
        starsEarned: 3,
        coinsEarned: 100,
        timestamp: 1796800100000,
      },
    ],
  });
  assert.equal(retryMergedTwice.stars, 45);
  assert.equal(retryMergedTwice.learnedWordIds.length, 4, 'Retry must not create duplicate learned words');
  assert.equal(retryMergedTwice.activityHistory.length, 2, 'Retry must not create duplicate activity entries');
  console.log('[PASS] 2. Conflict-safe merge & idempotent retry preserve all lifetime progress with 0 duplicates');

  // 3. Test Ephemeral Container Restart vs Permanent Firestore Star Wallet (Root Cause #1 Fix)
  const persistedFirestoreWallet: CloudStarWalletRecord = {
    uid: uidA,
    balance: 45,
    lifetimeEarned: 51,
    lifetimeSpent: 6,
    legacyMigrated: true,
    transactionCount: 19,
    syncVersion: 12,
    updatedAtIso: '2026-12-09T23:55:00.000Z',
  };

  // Cloud Run restarts overnight -> abhyasa-library/star-economy.json resets to empty (0 stars)
  const afterContainerRestart = reconcileStarWallets(persistedFirestoreWallet, {
    uid: uidA,
    balance: 0,
    lifetimeEarned: 0,
    lifetimeSpent: 0,
    legacyMigrated: false,
    transactionCount: 0,
  });
  assert.equal(afterContainerRestart.balance, 45, 'Ephemeral server restart MUST NOT reset Firestore star balance to 0');
  assert.equal(afterContainerRestart.lifetimeEarned, 51);
  assert.equal(afterContainerRestart.lifetimeSpent, 6);

  // Learner plays 1 game after restart before server rehydration -> server reports balance=2, lifetimeEarned=2
  const afterOneGameOnFreshContainer = reconcileStarWallets(persistedFirestoreWallet, {
    uid: uidA,
    balance: 2,
    lifetimeEarned: 2,
    lifetimeSpent: 0,
    legacyMigrated: true,
    transactionCount: 1,
  });
  assert.equal(
    afterOneGameOnFreshContainer.balance,
    45,
    'Fresh container partial balance MUST NOT overwrite higher Firestore balance',
  );

  // Real clue spend (-3 stars) with explicitSpendOrAdjust: true MUST deduct accurately
  const afterLegitClueSpend = reconcileStarWallets(persistedFirestoreWallet, {
    uid: uidA,
    balance: 42,
    lifetimeEarned: 51,
    lifetimeSpent: 9,
    legacyMigrated: true,
    transactionCount: 20,
    explicitSpendOrAdjust: true,
  });
  assert.equal(afterLegitClueSpend.balance, 42, 'Explicit clue spend must deduct accurately');
  assert.equal(afterLegitClueSpend.lifetimeSpent, 9);
  console.log('[PASS] 3. Firestore Star Wallet survives Cloud Run container restart and accurately tracks clue spends');

  // 4. Test G: Daily Challenge Midnight Rollover — Lifetime Data Remains Unchanged
  const day1 = new Date(2026, 11, 9, 23, 58, 0); // Dec 9, 2026
  const day2 = new Date(2026, 11, 10, 0, 2, 0); // Dec 10, 2026 (after midnight)
  const challengeDay1 = generateDailyChallenge(day1);
  const challengeDay2 = generateDailyChallenge(day2);

  assert.notEqual(challengeDay1.dateKey, challengeDay2.dateKey, 'Midnight rollover produces a new daily dateKey');
  assert.equal(challengeDay1.questions.length, 5);
  assert.equal(challengeDay2.questions.length, 5);

  // Day 1 was completed; after midnight on Day 2, Day 2 is fresh while Day 1 record + lifetime stats stay intact
  assert.ok(device1Cloud.completedDailyDates.includes(challengeDay1.dateKey));
  assert.ok(!device1Cloud.completedDailyDates.includes(challengeDay2.dateKey));
  const streakOnDay2BeforePlay = computeDailyStreak(device1Cloud.completedDailyDates, day2);
  assert.equal(streakOnDay2BeforePlay, 2, 'Consecutive daily streak stays alive on Day 2 before playing');

  const streakUpdate = computeUpdatedStreak(2, 5, '2026-12-09', '2026-12-10');
  assert.equal(streakUpdate.currentStreak, 3);
  assert.equal(streakUpdate.longestStreak, 5);

  const summaryAfterRetry = mergeExerciseSummaryWithAttempt(
    {
      exerciseId: 'sah-kah',
      bestScore: 22,
      bestAccuracy: 88,
      latestScore: 22,
      latestAccuracy: 88,
      totalQuestions: 25,
      attemptsCount: 2,
      status: 'completed',
      lastAttemptAtIso: '2026-12-09T12:00:00.000Z',
    },
    {
      exerciseId: 'sah-kah',
      score: 18,
      accuracy: 72,
      totalQuestions: 25,
      completedAtIso: '2026-12-10T08:00:00.000Z',
    },
  );
  assert.equal(summaryAfterRetry.bestScore, 22, 'Best score must never regress across days');
  assert.equal(summaryAfterRetry.attemptsCount, 3, 'Attempts count must accumulate permanently');
  console.log('[PASS] 4. Daily challenge midnight rollover resets only today’s quiz while preserving all lifetime data');

  // 5. Verify Static Safety Invariants in Source Code (Tests C, D, H)
  const authCtxSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/contexts/LearnerAuthContext.tsx'), 'utf8');
  assert.ok(
    !authCtxSrc.includes('fetchCloudArcadeProgress(user.uid).catch(() => null)'),
    'LearnerAuthContext must NOT swallow fetchCloudArcadeProgress errors as null',
  );
  assert.ok(
    authCtxSrc.includes('profileConfirmedMissing') && authCtxSrc.includes('!profileLoadError'),
    'needsOnboarding must require profileConfirmedMissing && !profileLoadError',
  );
  assert.ok(
    authCtxSrc.includes('savePendingArcadeSync') && authCtxSrc.includes('clearPendingArcadeSync'),
    'LearnerAuthContext must durably queue pending arcade syncs and clear only after Firestore confirms',
  );

  const cloudSvcSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/services/learnerCloudService.ts'), 'utf8');
  assert.ok(
    cloudSvcSrc.includes('if (existingSnap.exists())'),
    'createLearnerProfile must guard against overwriting an existing /users/{uid} document',
  );

  const firebaseSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/firebase.ts'), 'utf8');
  assert.ok(
    firebaseSrc.includes('browserLocalPersistence'),
    'src/firebase.ts must explicitly configure browserLocalPersistence',
  );
  assert.ok(
    firebaseSrc.includes('experimentalForceLongPolling: true'),
    'src/firebase.ts must configure experimentalForceLongPolling for reliable Firestore transport',
  );
  console.log('[PASS] 5. Auth persistence, non-overwrite profile guard, and honest sync error handling verified');

  // 6. Live Firestore Database Connectivity & Security Rules Enforcement Check
  const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents`;
  const pingRes = await fetch(`${baseDocUrl}/test/connection?key=${encodeURIComponent(cfg.apiKey)}`);
  assert.ok(
    pingRes.status === 200 || pingRes.status === 404,
    `Expected Firestore test/connection ping to be reachable (200 or 404), got HTTP ${pingRes.status}`,
  );

  // Unauthenticated read of private /users/{uid} and /users/{uid}/progress/starWallet MUST be rejected (HTTP 403)
  const unauthUserRes = await fetch(
    `${baseDocUrl}/users/unauthorized_probe_uid?key=${encodeURIComponent(cfg.apiKey)}`,
  );
  assert.equal(
    unauthUserRes.status,
    403,
    `Expected unauthenticated /users/{uid} read to be denied (403), got ${unauthUserRes.status}`,
  );

  const unauthWalletRes = await fetch(
    `${baseDocUrl}/users/unauthorized_probe_uid/progress/starWallet?key=${encodeURIComponent(cfg.apiKey)}`,
  );
  assert.equal(
    unauthWalletRes.status,
    403,
    `Expected unauthenticated /users/{uid}/progress/starWallet read to be denied (403), got ${unauthWalletRes.status}`,
  );

  // Unauthenticated write to /users/{uid}/progress/arcade MUST be rejected (HTTP 403)
  const unauthWriteRes = await fetch(
    `${baseDocUrl}/users/unauthorized_probe_uid/progress/arcade?key=${encodeURIComponent(cfg.apiKey)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { stars: { integerValue: '999' } } }),
    },
  );
  assert.equal(
    unauthWriteRes.status,
    403,
    `Expected unauthenticated write to be denied (403), got ${unauthWriteRes.status}`,
  );

  console.log(
    `[PASS] 6. Live Firestore (${cfg.firestoreDatabaseId}) reachable (ping HTTP ${pingRes.status}) & owner-only security rules actively rejecting unauthenticated read/write (HTTP 403)`,
  );

  console.log('\nALL PERSISTENCE & DAILY RESET TESTS PASSED!');
}

runTests().catch((err) => {
  console.error('\n[FAIL]', err);
  process.exit(1);
});
