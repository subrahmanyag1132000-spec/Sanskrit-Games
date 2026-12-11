import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ALL_FROG_FEEDBACK_EXPRESSIONS,
  CORRECT_FROG_EXPRESSIONS,
  WRONG_FROG_EXPRESSIONS,
  FrogFeedbackRandomizer,
  formatCorrectAnswerWithPraise,
} from '../shared/frogFeedbackEngine';
import { buildCompleteShabdaFunAudioInventory } from '../server/contentAudioInventory';
import {
  isCompleteValidWav,
  normalizeVexylStyle,
} from '../server/ttsProviderAdapter';
import { AudioLibraryStore } from '../server/audioLibraryStore';

function buildValidTestWav(pcmBytes = 4096): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcmBytes, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(24000, 24);
  header.writeUInt32LE(48000, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcmBytes, 40);
  return Buffer.concat([header, Buffer.alloc(pcmBytes, 1)]);
}

async function run(): Promise<void> {
  console.log('Running Complete Sanskrit Audio & Randomized Frog Feedback Acceptance Tests...');

  // 1. Voice identity preserved: Aryan via VEXYL formal style (sa-IN)
  assert.equal(normalizeVexylStyle(undefined), 'formal');
  assert.equal(normalizeVexylStyle('unknown-style'), 'formal');
  assert.equal(normalizeVexylStyle('formal'), 'formal');
  console.log('✓ 1. VEXYL Aryan voice identity locked as default (formal)');

  // 2. Complete audio inventory covers all sections and strictly excludes द्विवचनम्
  const report = buildCompleteShabdaFunAudioInventory();
  const entries = report.entries;
  assert.ok(entries.length > 3500, `Expected >3500 inventory items, got ${entries.length}`);
  const sections = new Set(entries.map((i) => i.section));
  assert.ok(sections.has('Frog Feedback'));
  assert.ok(sections.has('Vocabulary & Chitra Pada Kosha'));
  assert.ok(sections.has('Vachana & Grammar'));
  assert.ok(sections.has('Sandhi Lab & Sutras'));
  assert.ok(sections.has('Abhyāsa Section 1'));
  assert.ok(sections.has('Abhyāsa Section 4'));

  for (const expr of ALL_FROG_FEEDBACK_EXPRESSIONS) {
    const found = entries.find((i) => i.sourceText === expr.text && i.kind === expr.ttsKind);
    assert.ok(found, `Missing frog feedback expression in inventory: ${expr.text}`);
  }
  const hasDvivachana = entries.some((i) => i.sourceText.includes('द्विवचन'));
  assert.equal(hasDvivachana, false, 'Inventory must NEVER include द्विवचनम्');
  console.log(
    `✓ 2. Complete inventory verified (${entries.length} items across ${sections.size} sections, zero द्विवचनम्)`,
  );

  // 3. Correct-answer feedback formatting & natural praise randomization
  const randomizer = new FrogFeedbackRandomizer();
  const seenCorrectIds = new Set<string>();
  let consecutiveCorrectSame = 0;
  let prevCorrectId: string | null = null;
  for (let i = 0; i < 60; i++) {
    const praise = randomizer.pickCorrectPraise({ context: 'learning' });
    seenCorrectIds.add(praise.id);
    if (praise.id === prevCorrectId) {
      consecutiveCorrectSame += 1;
      assert.ok(consecutiveCorrectSame <= 2, 'Praise repeated too many times consecutively');
    } else {
      consecutiveCorrectSame = 1;
    }
    prevCorrectId = praise.id;

    const line = formatCorrectAnswerWithPraise('सः बालकः', praise);
    assert.ok(line.startsWith('सः बालकः'), `Correct answer must come first unmodified: ${line}`);
    assert.ok(line.endsWith(praise.text), `Praise must follow correct answer: ${line}`);
  }
  assert.equal(
    seenCorrectIds.size,
    CORRECT_FROG_EXPRESSIONS.length,
    'All 3 praise expressions (उत्तमम्!, सुन्दरम्!, अत्युत्तमम्!) should occur naturally',
  );
  console.log('✓ 3. Correct-answer feedback speaks exact answer first + naturally varied praise');

  // 4. Wrong-answer feedback weighted distribution & anti-repetition
  const learningCounts: Record<string, number> = {};
  const fastCounts: Record<string, number> = {};
  const learningRand = new FrogFeedbackRandomizer();
  const fastRand = new FrogFeedbackRandomizer();
  let lastWrongId: string | null = null;
  let consecutiveWrong = 0;

  for (let i = 0; i < 300; i++) {
    const lPick = learningRand.pickWrongResponse({ context: 'learning' });
    learningCounts[lPick.id] = (learningCounts[lPick.id] ?? 0) + 1;
    if (lPick.id === lastWrongId) {
      consecutiveWrong += 1;
      assert.ok(
        consecutiveWrong <= lPick.maxConsecutive,
        `Wrong expression ${lPick.id} exceeded maxConsecutive (${lPick.maxConsecutive})`,
      );
    } else {
      consecutiveWrong = 1;
    }
    lastWrongId = lPick.id;

    const fPick = fastRand.pickWrongResponse({ context: 'fast-paced' });
    fastCounts[fPick.id] = (fastCounts[fPick.id] ?? 0) + 1;
  }

  assert.ok(
    (learningCounts['wrong-gentle'] ?? 0) > (learningCounts['wrong-short'] ?? 0),
    'Gentle encouragement पुनः प्रयत्नं करोतु! must be more frequent than short न! in learning mode',
  );
  assert.ok(
    (fastCounts['wrong-short'] ?? 0) > (learningCounts['wrong-short'] ?? 0),
    'Short न! must occur more frequently in fast-paced games than in learning mode',
  );
  for (const expr of WRONG_FROG_EXPRESSIONS) {
    assert.ok((learningCounts[expr.id] ?? 0) > 0, `${expr.text} should occur in learning mode`);
    assert.ok((fastCounts[expr.id] ?? 0) > 0, `${expr.text} should occur in fast-paced mode`);
  }
  console.log('✓ 4. Wrong-answer feedback uses context-aware weights and anti-repetition limits');

  // 5. WAV integrity verification rejects corrupted/incomplete buffers
  const validWav = buildValidTestWav(4096);
  assert.equal(isCompleteValidWav(validWav), true);
  assert.equal(isCompleteValidWav(Buffer.from('not-a-wav')), false);
  assert.equal(isCompleteValidWav(validWav.subarray(0, 500)), false);
  console.log('✓ 5. WAV integrity guard blocks incomplete/corrupt recordings');

  // 6. Permanent storage, overwrite protection, soft-delete, recovery, and offline continuity
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shabdafun-complete-audio-test-'));
  const prevVexylUrl = process.env.VEXYL_TTS_BASE_URL;
  try {
    const store = new AudioLibraryStore(tmpDir);
    const syncSummary = store.syncCompleteInventory({ persist: true });
    assert.ok(syncSummary.totalInventoryItems > 3500);

    // Locate "सुन्दरम्!" in synced catalog
    const sundaram = store
      .listAssets({ language: 'sa', search: 'सुन्दरम्' })
      .find((a) => a.sourceText === 'सुन्दरम्!' && a.kind === 'companion-correct');
    assert.ok(sundaram, 'सुन्दरम्! must exist in synced catalog');

    const upload1 = store.uploadManualAudio({
      assetId: sundaram.id,
      audioBase64: validWav.toString('base64'),
      autoApprove: true,
    });
    assert.equal(upload1.ok, true);

    // Attempting to overwrite approved recording without confirmation must fail with 409
    const blockedOverwrite = store.uploadManualAudio({
      assetId: sundaram.id,
      audioBase64: buildValidTestWav(5000).toString('base64'),
      autoApprove: false,
      confirmOverwriteApproved: false,
    });
    assert.equal(blockedOverwrite.ok, false);
    if (!blockedOverwrite.ok) {
      assert.equal(blockedOverwrite.status, 409);
    }

    // Confirmed overwrite succeeds AND archives previous version
    const confirmedOverwrite = store.uploadManualAudio({
      assetId: sundaram.id,
      audioBase64: buildValidTestWav(5000).toString('base64'),
      autoApprove: true,
      confirmOverwriteApproved: true,
    });
    assert.equal(confirmedOverwrite.ok, true);
    if (confirmedOverwrite.ok) {
      assert.ok((confirmedOverwrite.asset.previousVersions?.length ?? 0) >= 1);
    }

    // Soft-delete preserves backup and recover restores it losslessly
    const deleted = store.softDeleteAssetAudio(sundaram.id);
    assert.ok(deleted);
    assert.equal(deleted.fileLocation, null);
    assert.ok(deleted.deletedBackup);

    const recovered = store.recoverAssetAudio(sundaram.id);
    assert.equal(recovered.ok, true);
    if (recovered.ok) {
      assert.ok(recovered.asset.fileLocation);
      assert.equal(recovered.asset.approvalStatus, 'approved');
    }

    // Offline / TTS-server-down continuity: stored audio still serves directly from disk
    process.env.VEXYL_TTS_BASE_URL = 'http://127.0.0.1:1';
    const offlinePlayback = await store.resolveAudioForPlayback({
      sourceText: 'सुन्दरम्!',
      languageCode: 'sa',
      kind: 'companion-correct',
      callerIp: '127.0.0.1',
    });
    assert.equal(offlinePlayback.ok, true);
    if (offlinePlayback.ok) {
      assert.equal(offlinePlayback.source, 'approved-library');
      assert.ok(isCompleteValidWav(offlinePlayback.audioBuffer));
    }

    // Editing source text archives previous audio & marks outdated so mismatched audio is never served
    const linked = store.linkAsset(sundaram.id, { sourceText: 'सुन्दरम् एव!' });
    assert.ok(linked);
    assert.equal(linked.approvalStatus, 'outdated');
    assert.ok((linked.previousVersions?.length ?? 0) >= 2);

    console.log(
      '✓ 6. Permanent storage, overwrite guard, soft-delete, recovery, and offline playback verified',
    );
  } finally {
    if (prevVexylUrl === undefined) {
      delete process.env.VEXYL_TTS_BASE_URL;
    } else {
      process.env.VEXYL_TTS_BASE_URL = prevVexylUrl;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('\nALL COMPLETE AUDIO & RANDOMIZED FROG FEEDBACK TESTS PASSED!');
}

run().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
