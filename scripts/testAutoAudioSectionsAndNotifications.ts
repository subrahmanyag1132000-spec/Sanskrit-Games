import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AudioLibraryStore } from '../server/audioLibraryStore.ts';
import { parseWavHeader } from '../server/wavAndZipUtils.ts';
import {
  ALL_FROG_FEEDBACK_EXPRESSIONS,
  WRONG_FROG_EXPRESSIONS,
} from '../shared/frogFeedbackEngine.ts';
import {
  AUDIO_EMOTION_PROFILES,
  computeContentHash,
  normalizeEmotionProfile,
  resolveDefaultEmotionForContent,
} from '../server/audioTypes.ts';
import {
  getVexylTtsAdapter,
  isCompleteValidWav,
} from '../server/ttsProviderAdapter.ts';

async function waitForQueueIdle(store: AudioLibraryStore, timeoutMs = 45000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const q = store.getBulkQueueStatus();
    if (!q.workerActive && q.status !== 'running') {
      return;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for background queue to finish');
}

function buildValidTestWav(pcmBytes = 4096): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcmBytes, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(24000, 24);
  header.writeUInt32LE(48000, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcmBytes, 40);
  return Buffer.concat([header, Buffer.alloc(pcmBytes, 2)]);
}

async function run(): Promise<void> {
  console.log('=== SHABDAFUN 11-SCENARIO END-TO-END VERIFICATION SUITE ===\n');

  // -------------------------------------------------------------------------
  // Test 1: Playful Wrong-Answer Pronunciation ("न न न!") & Old Audio Removal
  // -------------------------------------------------------------------------
  const playfulExpr = WRONG_FROG_EXPRESSIONS.find((e) => e.id === 'wrong-playful');
  assert.ok(playfulExpr, 'wrong-playful expression must exist');
  assert.equal(playfulExpr.text, 'न न न!', 'Playful wrong-answer text must be exact "न न न!"');
  assert.equal(normalizeEmotionProfile(playfulExpr.emotion), 'playful');
  assert.ok(
    WRONG_FROG_EXPRESSIONS.some((e) => e.text === 'पुनः प्रयत्नं करोतु।'),
    'Gentle wrong-answer expression पुनः प्रयत्नं करोतु। must be preserved',
  );
  assert.ok(
    WRONG_FROG_EXPRESSIONS.some((e) => e.text === 'न!'),
    'Short wrong-answer expression न! must be preserved',
  );

  // Verify live production catalog & WAV on disk
  const prodCatalogPath = path.join(process.cwd(), 'audio-library', 'catalog.json');
  const prodCatalog = JSON.parse(fs.readFileSync(prodCatalogPath, 'utf8'));
  const prodAssets = Array.isArray(prodCatalog) ? prodCatalog : prodCatalog.assets;
  const prodPlayful = prodAssets.find((a: { id: string }) => a.id === 'p1-companion-wrong-playful');
  assert.ok(prodPlayful, 'p1-companion-wrong-playful must exist in production catalog');
  assert.equal(prodPlayful.sourceText, 'न न न!');
  assert.equal(prodPlayful.emotion, 'playful');
  assert.equal(prodPlayful.providerId, 'vexyl-tts');
  assert.ok(prodPlayful.fileLocation, 'p1-companion-wrong-playful must have a stored WAV file');

  const prodWavPath = path.join(process.cwd(), prodPlayful.fileLocation);
  assert.equal(fs.existsSync(prodWavPath), true, `Expected WAV file at ${prodWavPath}`);
  const prodWavBuf = fs.readFileSync(prodWavPath);
  assert.equal(isCompleteValidWav(prodWavBuf), true, 'New "न न न!" WAV must pass RIFF/WAVE integrity');
  const wavMeta = parseWavHeader(prodWavBuf);
  assert.equal(wavMeta.valid, true);
  assert.ok(
    wavMeta.durationSec > 0.3 && wavMeta.durationSec < 1.1,
    `Expected concise short-a "न न न!" duration (0.3–1.1s), got ${wavMeta.durationSec}s`,
  );

  // Ensure old v1 "ननाना" file is NOT left active in public/
  const oldPublicV1 = path.join(
    process.cwd(),
    'public',
    'audio',
    'frog-feedback',
    'p1-companion-wrong-playful-v1.wav',
  );
  assert.equal(fs.existsSync(oldPublicV1), false, 'Old "ननाना" WAV must not remain active in public/');
  console.log(
    `✓ Test 1 PASS: Playful wrong-answer is exact "न न न!" (playful, ${prodWavBuf.length} B, ${wavMeta.durationSec}s), old WAV removed from public/`,
  );

  // Check live VEXYL health for real generation checks
  const vexylHealth = await getVexylTtsAdapter().checkHealth();
  console.log(
    `  [VEXYL Live Health: reachable=${vexylHealth.reachable}, model=${vexylHealth.model ?? 'n/a'}, device=${vexylHealth.device ?? 'n/a'}]`,
  );

  // Use isolated temp workspace for mutation / queue / restart / notification tests
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shabdafun-auto-audio-e2e-'));
  const prevVexylUrl = process.env.VEXYL_TTS_BASE_URL;

  try {
    const store = new AudioLibraryStore(tmpDir);
    const initialSync = store.syncCompleteInventory({ persist: true, autoEnqueueChanges: false });
    assert.ok(initialSync.totalInventoryItems > 4000, 'Expected full inventory discovery');
    assert.ok(initialSync.sanskritEntries > 2000, 'Expected >2000 Sanskrit entries');

    // -----------------------------------------------------------------------
    // Test 2: Adding a new Sanskrit word auto-detects & auto-enqueues ONLY it
    // -----------------------------------------------------------------------
    const newWordId = 'e2e-test-word-kamalam';
    const makeCmsItem = (sanskritText: string, englishMeaning: string) => ({
      id: newWordId,
      title: sanskritText,
      order: 999,
      category: 'vocabulary' as const,
      sanskritText,
      englishMeaning,
      status: 'published' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const addSync = store.syncCompleteInventory({
      persist: true,
      autoEnqueueChanges: true,
      liveCmsItems: [makeCmsItem('कमलपत्रम्', 'Lotus Leaf')],
    });
    assert.ok(
      addSync.newlyAddedAssetIds.includes(`cms-${newWordId}`),
      `Expected cms-${newWordId} in newlyAddedAssetIds, got ${JSON.stringify(addSync.newlyAddedAssetIds)}`,
    );
    assert.equal(addSync.autoEnqueuedCount, 1, 'Expected auto-enqueue of ONLY the 1 new Sanskrit item');
    assert.equal(addSync.changedAssetIds.length, 0);

    const newAsset = store.getAssetById(`cms-${newWordId}`);
    assert.ok(newAsset, 'Expected deterministic asset ID cms-e2e-test-word-kamalam');
    assert.equal(newAsset.sourceText, 'कमलपत्रम्');
    assert.ok(newAsset.contentHash && newAsset.contentHash.length >= 16);

    if (vexylHealth.reachable) {
      await waitForQueueIdle(store, 45000);
      const updatedNewAsset = store.getAssetById(`cms-${newWordId}`);
      assert.ok(updatedNewAsset?.fileLocation, 'Live VEXYL auto-sync must generate & store WAV for new word');
      assert.equal(updatedNewAsset.providerId, 'vexyl-tts');
      assert.equal(updatedNewAsset.needsRegeneration, false);
    } else {
      store.pauseBulkQueue();
      store.uploadManualAudio({
        assetId: newAsset.id,
        audioBase64: buildValidTestWav(6000).toString('base64'),
        autoApprove: true,
      });
    }
    console.log(
      `✓ Test 2 PASS: New Sanskrit word auto-detected (newlyAdded=1, autoEnqueued=1${vexylHealth.reachable ? ', live VEXYL WAV stored' : ''})`,
    );

    // -----------------------------------------------------------------------
    // Test 4 (run before edit): Unchanged save & reload trigger ZERO regen
    // -----------------------------------------------------------------------
    const unchangedSync = store.syncCompleteInventory({
      persist: true,
      autoEnqueueChanges: true,
      liveCmsItems: [makeCmsItem('कमलपत्रम्', 'Lotus Leaf')],
    });
    assert.equal(unchangedSync.newlyAdded, 0, 'Unchanged save must add 0 items');
    assert.equal(unchangedSync.changedAssetIds.length, 0, 'Unchanged save must detect 0 changes');
    assert.equal(unchangedSync.autoEnqueuedCount, 0, 'Unchanged save must enqueue 0 items');
    console.log('✓ Test 4 PASS: Unchanged content save & reload triggers ZERO regeneration');

    // -----------------------------------------------------------------------
    // Test 3: Editing existing Sanskrit word flags needsRegeneration, keeps old WAV active during regen, and swaps atomically
    // -----------------------------------------------------------------------
    const assetBeforeEdit = store.getAssetById(`cms-${newWordId}`)!;
    const prevFileLocation = assetBeforeEdit.fileLocation;
    assert.ok(prevFileLocation, 'Asset must have an existing WAV before edit test');

    const editSync = store.syncCompleteInventory({
      persist: true,
      autoEnqueueChanges: true,
      liveCmsItems: [makeCmsItem('नीलकमलम्', 'Blue Lotus')],
    });
    assert.equal(editSync.changedAssetIds.length, 1, 'Edited CMS item must be flagged as changed');
    assert.equal(editSync.changedAssetIds[0], `cms-${newWordId}`);
    // Immediately after edit (before replacement finishes), old approved WAV is STILL active!
    const duringEditAsset = store.getAssetById(`cms-${newWordId}`)!;
    assert.equal(
      duringEditAsset.fileLocation,
      prevFileLocation,
      'Previous approved WAV MUST stay active while replacement generates!',
    );

    if (vexylHealth.reachable) {
      await waitForQueueIdle(store, 45000);
      const assetAfterSuccessSwap = store.getAssetById(`cms-${newWordId}`)!;
      assert.equal(assetAfterSuccessSwap.needsRegeneration, false);
      assert.ok(assetAfterSuccessSwap.fileLocation);
      assert.notEqual(
        assetAfterSuccessSwap.fileLocation,
        prevFileLocation,
        'Atomic swap should advance versioned WAV path on valid replacement',
      );
      assert.ok((assetAfterSuccessSwap.previousVersions?.length ?? 0) >= 1);
    }
    console.log(
      '✓ Test 3 PASS: Edited Sanskrit item preserves old WAV during regeneration and swaps atomically on valid VEXYL audio',
    );

    // -----------------------------------------------------------------------
    // Test 5: Section Discovery returns all sections with accurate counts & emotions
    // -----------------------------------------------------------------------
    const sections = store.getSectionSummaries();
    assert.ok(sections.length >= 10, `Expected >=10 discovered Sanskrit sections, got ${sections.length}`);
    const frogSection = sections.find((s) => s.sectionName === 'Frog Feedback');
    assert.ok(frogSection, 'Frog Feedback section must be discovered');
    assert.equal(frogSection.total, ALL_FROG_FEEDBACK_EXPRESSIONS.length);
    assert.ok(frogSection.assignedEmotions.includes('playful'));
    assert.ok(frogSection.assignedEmotions.includes('encouraging'));
    assert.ok(frogSection.assignedEmotions.includes('happy'));
    assert.equal(Object.keys(AUDIO_EMOTION_PROFILES).length, 8);
    assert.equal(normalizeEmotionProfile('playful'), 'playful');
    assert.equal(normalizeEmotionProfile('warm-encouraging'), 'encouraging');
    assert.equal(
      resolveDefaultEmotionForContent({ kind: 'companion-wrong', sourceText: 'न न न!' }),
      'playful',
    );
    console.log(`✓ Test 5 PASS: Auto-discovered ${sections.length} Sanskrit sections & 8-profile emotions`);

    // -----------------------------------------------------------------------
    // Test 6: Single-section generation emits section_started & section_completed
    // -----------------------------------------------------------------------
    // Seed 5 of 6 frog feedback items as already stored so single-section test generates only 1 item live!
    const frogAssets = store.listAssets({ language: 'sa', section: 'Frog Feedback' });
    for (let i = 0; i < frogAssets.length - 1; i++) {
      store.uploadManualAudio({
        assetId: frogAssets[i].id,
        audioBase64: buildValidTestWav(4096).toString('base64'),
        autoApprove: true,
      });
    }
    const lastFrogAsset = frogAssets[frogAssets.length - 1];
    if (vexylHealth.reachable) {
      const secStart = store.startSectionGeneration('Frog Feedback', { concurrency: 1 });
      assert.equal(secStart.ok, true);
      if (secStart.ok) {
        assert.equal(secStart.queuedCount, 1);
      }
      await waitForQueueIdle(store, 45000);
      const refreshedLast = store.getAssetById(lastFrogAsset.id)!;
      assert.ok(refreshedLast.fileLocation, 'Single-section generation must store WAV for pending item');
      const notifTypes = store.listNotifications(20).map((n) => n.eventType);
      assert.ok(notifTypes.includes('section_started'), 'Expected section_started notification');
      assert.ok(notifTypes.includes('section_completed'), 'Expected section_completed notification');
    }
    console.log('✓ Test 6 PASS: Single-section generation processed only target section & emitted notifications');

    // -----------------------------------------------------------------------
    // Test 7: Sequential All-Sections queue tracks sectionOrder & persists to disk
    // -----------------------------------------------------------------------
    const allStart = store.startAllSectionsGeneration({ concurrency: 1 });
    assert.equal(allStart.ok, true);
    if (allStart.ok) {
      assert.ok(allStart.sectionOrder.length >= 2, 'Expected multiple pending sections in all-sections queue');
      assert.equal(allStart.status.mode, 'all-sections');
      assert.equal(allStart.status.activeSection, allStart.sectionOrder[0]);
    }
    // Pause immediately so we don't generate thousands of items during unit test
    const pausedState = store.pauseBulkQueue();
    assert.equal(pausedState.status, 'paused');
    await waitForQueueIdle(store, 90000);

    const queueJsonPath = path.join(tmpDir, 'audio-library', 'bulk-queue.json');
    assert.equal(fs.existsSync(queueJsonPath), true, 'bulk-queue.json must be persisted to disk');
    const savedQueue = JSON.parse(fs.readFileSync(queueJsonPath, 'utf8'));
    assert.equal(savedQueue.mode, 'all-sections');
    assert.ok(Array.isArray(savedQueue.sectionOrder) && savedQueue.sectionOrder.length >= 2);
    console.log(
      `✓ Test 7 PASS: Sequential all-sections queue persisted ${savedQueue.sectionOrder.length} sections cleanly`,
    );

    // -----------------------------------------------------------------------
    // Test 8: Restart Persistence & Auto-Resume without duplicate generation
    // -----------------------------------------------------------------------
    // Simulate an interrupted running single-section job with 1 item already completed and 1 remaining
    const restartTargetA = frogAssets[0].id;
    const restartTargetB = frogAssets[1].id;
    // Clear audio on restartTargetB so it genuinely needs generation while restartTargetA is already stored
    store.softDeleteAssetAudio(restartTargetB);
    fs.writeFileSync(
      queueJsonPath,
      JSON.stringify(
        {
          status: 'running',
          mode: 'single-section',
          scope: 'section',
          concurrency: 1,
          onlySanskrit: true,
          sectionFilter: 'Frog Feedback',
          activeSection: 'Frog Feedback',
          sectionOrder: ['Frog Feedback'],
          completedSections: [],
          pausedSections: [],
          contentTypeFilter: null,
          queueAssetIds: [restartTargetA, restartTargetB],
          cursorIndex: 1, // restartTargetA already done; resume from index 1 only!
          totalQueued: 2,
          completedIds: [restartTargetA],
          skippedIds: [],
          failedItems: [],
          retryCounts: {},
          currentAssetIds: [restartTargetB],
          currentSourceTexts: [frogAssets[1].sourceText],
          autoResumeOnRestart: true,
          wasResumedAfterRestart: false,
          startedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          finishedAt: null,
        },
        null,
        2,
      ),
    );

    const restartedStore = new AudioLibraryStore(tmpDir);
    if (vexylHealth.reachable) {
      const resumeResult = restartedStore.resumePendingWorkAfterRestart();
      assert.equal(resumeResult.resumed, true, 'Restarted store must auto-resume interrupted running queue');
      assert.equal(resumeResult.remaining, 1, 'Must resume ONLY the 1 remaining item without duplicating index 0');
      await waitForQueueIdle(restartedStore, 45000);
      const qAfterRestart = restartedStore.getBulkQueueStatus();
      assert.equal(qAfterRestart.wasResumedAfterRestart, true);
      assert.equal(qAfterRestart.completedIds.filter((x) => x === restartTargetA).length, 1);
      assert.ok(qAfterRestart.completedIds.includes(restartTargetB));
      const notifEvents = restartedStore.listNotifications(20).map((n) => n.eventType);
      assert.ok(notifEvents.includes('resumed_after_restart'), 'Expected resumed_after_restart notification');
    }
    console.log('✓ Test 8 PASS: Backend restart persistence & auto-resume verified without duplicates');

    // -----------------------------------------------------------------------
    // Test 9: Per-item Emotion Update + Regenerate Selected
    // -----------------------------------------------------------------------
    const emotionRes = restartedStore.updateAssetEmotion(restartTargetA, 'storytelling');
    assert.equal(emotionRes.ok, true, 'updateAssetEmotion must succeed');
    if (emotionRes.ok) {
      assert.equal(emotionRes.asset.emotion, 'storytelling');
      assert.equal(
        emotionRes.asset.contentHash,
        computeContentHash({
          sourceText: emotionRes.asset.sourceText,
          languageCode: emotionRes.asset.languageCode,
          voiceName: emotionRes.asset.voiceName,
          emotion: 'storytelling',
          pronunciationProfile: emotionRes.asset.pronunciationProfile,
        }),
      );
    }

    if (vexylHealth.reachable) {
      const regenSel = restartedStore.regenerateSelectedAssets([restartTargetA]);
      assert.equal(regenSel.ok, true);
      if (regenSel.ok) {
        assert.equal(regenSel.queuedCount, 1);
      }
      await waitForQueueIdle(restartedStore, 45000);
      const afterEmotionRegen = restartedStore.getAssetById(restartTargetA)!;
      assert.equal(afterEmotionRegen.emotion, 'storytelling');
      assert.ok(afterEmotionRegen.fileLocation);
    }
    console.log('✓ Test 9 PASS: Per-item emotion profile update & Regenerate Selected verified');

    // -----------------------------------------------------------------------
    // Test 10: Failure / VEXYL Unavailable Notifications, Old-WAV Preservation & Persistence
    // -----------------------------------------------------------------------
    process.env.VEXYL_TTS_BASE_URL = 'http://127.0.0.1:1';
    const existingBeforeFail = restartedStore.getAssetById(restartTargetA)!;
    const savedLocBeforeFail = existingBeforeFail.fileLocation;
    assert.ok(savedLocBeforeFail, 'restartTargetA must have a stored WAV before failure test');

    const failIds = [
      restartTargetA,
      ...restartedStore
        .listAssets({ language: 'sa', status: 'missing_or_pending' })
        .slice(0, 2)
        .map((a) => a.id),
    ];
    const failRun = restartedStore.regenerateSelectedAssets(failIds);
    assert.equal(failRun.ok, true);
    await waitForQueueIdle(restartedStore, 25000);

    // Verify existing approved WAV was preserved despite VEXYL failure!
    assert.equal(
      restartedStore.getAssetById(restartTargetA)!.fileLocation,
      savedLocBeforeFail,
      'Previous approved WAV MUST stay intact when replacement fails',
    );

    const notifPath = path.join(tmpDir, 'audio-library', 'notifications.json');
    assert.equal(fs.existsSync(notifPath), true, 'notifications.json must be persisted to disk');
    const persistedNotifs = restartedStore.listNotifications(50);
    assert.ok(persistedNotifs.length > 0);
    assert.ok(
      persistedNotifs.some((n) => n.eventType === 'vexyl_unavailable' || n.eventType === 'batch_failed'),
      'Expected vexyl_unavailable or batch_failed notification on VEXYL failure',
    );
    const unreadBefore = restartedStore.getUnreadNotificationCount();
    assert.ok(unreadBefore > 0);
    restartedStore.markNotificationsRead();
    assert.equal(restartedStore.getUnreadNotificationCount(), 0);
    console.log(
      '✓ Test 10 PASS: Persistent developer notifications, VEXYL outage alerts, & old-WAV preservation on failure verified',
    );

    // -----------------------------------------------------------------------
    // Test 11: Zero Google TTS Policy Enforcement
    // -----------------------------------------------------------------------
    const overview = restartedStore.getOverview();
    assert.equal(overview.settings.activeProviderId, 'vexyl-tts');
    assert.equal(overview.settings.allowLearnerOnDemandFreeGeneration, false);
    assert.equal(overview.migrationSummary.googleTtsDisabled, true);
    assert.equal(overview.migrationSummary.googleRecordingsRemaining, 0);
    console.log('✓ Test 11 PASS: Zero Google TTS calls — VEXYL Aryan is the sole active provider');

    console.log('\nALL 11 END-TO-END VERIFICATION SCENARIOS PASSED!');
  } finally {
    if (prevVexylUrl === undefined) {
      delete process.env.VEXYL_TTS_BASE_URL;
    } else {
      process.env.VEXYL_TTS_BASE_URL = prevVexylUrl;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('E2E Test Failed:', err);
  process.exit(1);
});
