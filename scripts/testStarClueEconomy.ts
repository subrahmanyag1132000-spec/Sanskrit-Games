import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { StarEconomyStore } from '../server/starEconomyStore';
import {
  AUTHORIZED_DEVELOPER_EMAIL,
  evaluateDeveloperAuthorization,
} from '../server/developerAccessControl';
import { resolveEffectiveClueCost } from '../shared/starEconomyTypes';

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shabdafun-star-economy-'));
  try {
    const store = new StarEconomyStore(tmpDir);

    // 1. Default pricing and per-clue overrides
    const initialPricing = store.getPricingConfig();
    assert.equal(initialPricing.defaultCost, 3, 'Default clue cost should start at 3 stars');
    assert.deepEqual(initialPricing.perClueCosts, {}, 'No custom overrides initially');
    assert.deepEqual(resolveEffectiveClueCost(initialPricing, 'word:gajah'), {
      cost: 3,
      isCustom: false,
    });

    // Reject invalid costs
    const negRes = store.updatePricingConfig({ defaultCost: -1 }, AUTHORIZED_DEVELOPER_EMAIL);
    assert.equal(negRes.ok, false, 'Negative default cost must be rejected');
    const floatRes = store.updatePricingConfig(
      { clueKey: 'word:gajah', clueCost: 2.5 },
      AUTHORIZED_DEVELOPER_EMAIL,
    );
    assert.equal(floatRes.ok, false, 'Decimal clue cost must be rejected');
    const hugeRes = store.updatePricingConfig({ defaultCost: 999 }, AUTHORIZED_DEVELOPER_EMAIL);
    assert.equal(hugeRes.ok, false, 'Cost above maximum bound must be rejected');

    // Set per-clue custom cost (5 stars) and free clue (0 stars)
    const customFive = store.updatePricingConfig(
      { clueKey: 'word:gajah', clueCost: 5 },
      AUTHORIZED_DEVELOPER_EMAIL,
    );
    assert.equal(customFive.ok, true);
    const customFree = store.updatePricingConfig(
      { clueKey: 'word:kamalam', clueCost: 0 },
      AUTHORIZED_DEVELOPER_EMAIL,
    );
    assert.equal(customFree.ok, true);

    const updatedPricing = store.getPricingConfig();
    assert.deepEqual(resolveEffectiveClueCost(updatedPricing, 'word:gajah'), {
      cost: 5,
      isCustom: true,
    });
    assert.deepEqual(resolveEffectiveClueCost(updatedPricing, 'word:kamalam'), {
      cost: 0,
      isCustom: true,
    });
    assert.deepEqual(resolveEffectiveClueCost(updatedPricing, 'word:simhah'), {
      cost: 3,
      isCustom: false,
    });

    // Reset single clue override back to default
    const resetOne = store.updatePricingConfig(
      { clueKey: 'word:gajah', clueCost: null },
      AUTHORIZED_DEVELOPER_EMAIL,
    );
    assert.equal(resetOne.ok, true);
    assert.deepEqual(resolveEffectiveClueCost(store.getPricingConfig(), 'word:gajah'), {
      cost: 3,
      isCustom: false,
    });

    // 2. Learner earning, idempotency, and one-time legacy import
    const learnerUid = 'uid-learner-aarav-001';
    const legacy1 = await store.syncLegacyInitialStars({
      uid: learnerUid,
      email: 'aarav@example.com',
      displayName: 'Aarav',
      existingStars: 1,
    });
    assert.equal(legacy1.migrated, true);
    assert.equal(legacy1.wallet.balance, 1);

    // Calling legacy import again must NEVER double-credit
    const legacy2 = await store.syncLegacyInitialStars({
      uid: learnerUid,
      email: 'aarav@example.com',
      displayName: 'Aarav',
      existingStars: 50,
    });
    assert.equal(legacy2.migrated, false);
    assert.equal(legacy2.wallet.balance, 1, 'Legacy import must execute at most once per UID');

    // Insufficient stars check: learner has 1 star, clue costs 3 -> shortfall 2
    const insufficient = await store.unlockClue({
      uid: learnerUid,
      email: 'aarav@example.com',
      displayName: 'Aarav',
      clueKey: 'word:gajah',
      roundSessionId: 'session-a',
      questionIndex: 0,
      wordLabel: 'गजः (Elephant)',
    });
    assert.equal(insufficient.ok, false);
    if (!insufficient.ok && insufficient.code === 'INSUFFICIENT_STARS' && 'shortfall' in insufficient) {
      assert.equal(insufficient.balance, 1);
      assert.equal(insufficient.required, 3);
      assert.equal(insufficient.shortfall, 2);
      assert.equal(insufficient.error, 'You need 2 more ⭐ to unlock this clue.');
    } else {
      assert.fail('Expected INSUFFICIENT_STARS error');
    }

    // Free clue (0 stars) unlocks cleanly even with 1 star without deducting anything
    const freeUnlock = await store.unlockClue({
      uid: learnerUid,
      clueKey: 'word:kamalam',
      roundSessionId: 'session-a',
      questionIndex: 1,
      wordLabel: 'कमलम् (Lotus)',
    });
    assert.equal(freeUnlock.ok, true);
    if (freeUnlock.ok) {
      assert.equal(freeUnlock.costCharged, 0);
      assert.equal(freeUnlock.balance, 1);
    }

    // Earn stars via allowlisted activity with idempotency
    const earn1 = await store.recordEarnedStars({
      uid: learnerUid,
      activity: 'manduka-hop',
      stars: 2,
      reason: 'Completed Manduka Hop',
      eventId: 'evt-mh-1',
    });
    assert.equal(earn1.ok, true);
    if (earn1.ok) {
      assert.equal(earn1.wallet.balance, 3);
      assert.equal(earn1.duplicate, false);
    }

    // Duplicate eventId must NOT credit twice
    const earnDup = await store.recordEarnedStars({
      uid: learnerUid,
      activity: 'manduka-hop',
      stars: 2,
      reason: 'Completed Manduka Hop',
      eventId: 'evt-mh-1',
    });
    assert.equal(earnDup.ok, true);
    if (earnDup.ok) {
      assert.equal(earnDup.wallet.balance, 3);
      assert.equal(earnDup.duplicate, true);
    }

    // Reject invalid activity and out-of-bounds earn count
    const badActivity = await store.recordEarnedStars({
      uid: learnerUid,
      activity: 'hacked-activity',
      stars: 2,
      reason: 'Invalid',
      eventId: 'evt-bad-1',
    });
    assert.equal(badActivity.ok, false);

    const tooManyStars = await store.recordEarnedStars({
      uid: learnerUid,
      activity: 'manduka-hop',
      stars: 50,
      reason: 'Too high',
      eventId: 'evt-bad-2',
    });
    assert.equal(tooManyStars.ok, false);

    // 3. Concurrency safety: 5 simultaneous unlock calls for the SAME question when balance === 3
    const parallelSame = await Promise.all(
      Array.from({ length: 5 }, () =>
        store.unlockClue({
          uid: learnerUid,
          clueKey: 'word:gajah',
          roundSessionId: 'session-race-1',
          questionIndex: 0,
          wordLabel: 'गजः (Elephant)',
        }),
      ),
    );
    assert.equal(parallelSame.every((r) => r.ok), true, 'All idempotent same-question calls succeed');
    const chargedCount = parallelSame.filter((r) => r.ok && r.costCharged > 0).length;
    assert.equal(chargedCount, 1, 'Exactly ONE deduction must happen for parallel clicks on same question');
    const walletAfterSame = (await store.getLearnerWallet(learnerUid)).wallet;
    assert.equal(walletAfterSame.balance, 0, 'Balance must be exactly 0 and never negative');

    // Unlocking question 0 does NOT unlock question 1
    const q1Blocked = await store.unlockClue({
      uid: learnerUid,
      clueKey: 'word:simhah',
      roundSessionId: 'session-race-1',
      questionIndex: 1,
      wordLabel: 'सिंहः (Lion)',
    });
    assert.equal(q1Blocked.ok, false);
    if (!q1Blocked.ok) {
      assert.equal(q1Blocked.code, 'INSUFFICIENT_STARS');
    }

    // 4. Playback-failure refund restores exact stars once and rejects double-refund
    const receiptId = parallelSame.find((r) => r.ok && r.costCharged === 3);
    assert.ok(receiptId && receiptId.ok);
    const refund1 = await store.refundFailedCluePlayback({
      uid: learnerUid,
      unlockReceiptId: receiptId.unlockReceiptId,
      reason: 'Audio playback blocked',
    });
    assert.equal(refund1.ok, true);
    if (refund1.ok) {
      assert.equal(refund1.refundedAmount, 3);
      assert.equal(refund1.balance, 3, 'Refund must restore full 3 stars');
    }
    const refund2 = await store.refundFailedCluePlayback({
      uid: learnerUid,
      unlockReceiptId: receiptId.unlockReceiptId,
    });
    assert.equal(refund2.ok, true);
    if (refund2.ok) {
      assert.equal(refund2.refundedAmount, 0);
      assert.equal(refund2.balance, 3, 'Double-refund must never inflate balance');
    }

    // 5. Concurrency safety across 2 DIFFERENT questions when balance === 3 -> strictly ONE succeeds!
    const [raceA, raceB] = await Promise.all([
      store.unlockClue({
        uid: learnerUid,
        clueKey: 'word:gajah',
        roundSessionId: 'session-race-2',
        questionIndex: 0,
      }),
      store.unlockClue({
        uid: learnerUid,
        clueKey: 'word:simhah',
        roundSessionId: 'session-race-2',
        questionIndex: 1,
      }),
    ]);
    const okCount = [raceA, raceB].filter((r) => r.ok).length;
    const insufCount = [raceA, raceB].filter((r) => !r.ok && r.code === 'INSUFFICIENT_STARS').length;
    assert.equal(okCount, 1, 'Exactly one of two competing paid clues may succeed with 3 stars');
    assert.equal(insufCount, 1, 'Second competing paid clue must fail with INSUFFICIENT_STARS');
    assert.equal((await store.getLearnerWallet(learnerUid)).wallet.balance, 0);

    // 6. Developer balance adjustments (+10, -4, reject -999 negative balance) & transaction history
    const addRes = await store.adjustLearnerBalance({
      targetUid: learnerUid,
      delta: 10,
      reason: 'Weekly Sanskrit bonus',
      actorEmail: AUTHORIZED_DEVELOPER_EMAIL,
    });
    assert.equal(addRes.ok, true);
    if (addRes.ok) {
      assert.equal(addRes.wallet.balance, 10);
    }

    const deductRes = await store.adjustLearnerBalance({
      targetUid: learnerUid,
      delta: -4,
      reason: 'Correction adjustment',
      actorEmail: AUTHORIZED_DEVELOPER_EMAIL,
    });
    assert.equal(deductRes.ok, true);
    if (deductRes.ok) {
      assert.equal(deductRes.wallet.balance, 6);
    }

    const overDeduct = await store.adjustLearnerBalance({
      targetUid: learnerUid,
      delta: -20,
      reason: 'Should fail',
      actorEmail: AUTHORIZED_DEVELOPER_EMAIL,
    });
    assert.equal(overDeduct.ok, false, 'Developer deduction must never make balance negative');
    if (!overDeduct.ok) {
      assert.equal(overDeduct.status, 409);
    }

    // Verify full transaction history & persistence across fresh store reload
    const reloadedStore = new StarEconomyStore(tmpDir);
    const txResult = reloadedStore.getLearnerTransactionsForDeveloper(learnerUid, 50);
    assert.equal(txResult.ok, true);
    if (txResult.ok) {
      assert.equal(txResult.wallet.balance, 6, 'Balance must persist accurately across restarts');
      assert.ok(txResult.transactions.length >= 6, 'All ledger entries must persist');
      assert.equal(txResult.transactions[0].type, 'dev_adjust');
      assert.equal(txResult.transactions[0].amount, -4);
      assert.equal(txResult.transactions[0].actor, AUTHORIZED_DEVELOPER_EMAIL);
    }

    // Common default clearAllOverrides works cleanly
    const clearRes = reloadedStore.updatePricingConfig(
      { defaultCost: 2, clearAllOverrides: true },
      AUTHORIZED_DEVELOPER_EMAIL,
    );
    assert.equal(clearRes.ok, true);
    if (clearRes.ok) {
      assert.equal(clearRes.pricing.defaultCost, 2);
      assert.deepEqual(clearRes.pricing.perClueCosts, {});
    }

    // 7. Strict single-developer access control check
    assert.equal(
      evaluateDeveloperAuthorization({
        uid: 'dev-uid',
        email: AUTHORIZED_DEVELOPER_EMAIL,
        emailVerified: true,
        signInProvider: 'google.com',
      }).authorized,
      true,
    );
    assert.equal(
      evaluateDeveloperAuthorization({
        uid: 'other-uid',
        email: 'learner@gmail.com',
        emailVerified: true,
        signInProvider: 'google.com',
      }).authorized,
      false,
    );
    assert.equal(
      evaluateDeveloperAuthorization({
        uid: 'spoof-uid',
        email: AUTHORIZED_DEVELOPER_EMAIL,
        emailVerified: false,
        signInProvider: 'password',
      }).authorized,
      false,
    );

    console.log('✅ Star-based Sanskrit clue economy & developer control tests passed!');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('❌ Star clue economy test failed:', err);
  process.exit(1);
});
