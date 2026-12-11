/**
 * End-to-End Verification Script for:
 *  1. Word Recognition 6-Hour Per-Learner Repetition Control
 *  2. Premium Low-Blur Glass Design Primitives
 *  3. VEXYL Aryan Voice Lock & All 10 Emotion Profiles
 *  4. Real 7-Criteria Sanskrit Pronunciation Quality Evaluation on Stored VEXYL Recordings
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SIX_HOURS_MS,
  createEmptyWordRecognitionHistory,
  formatCooldownDuration,
  isWordEligibleForLearner,
  mergeWordRecognitionHistories,
  recordShownWordsInHistory,
  selectEligibleRecognitionWords,
} from '../shared/wordRecognitionHistory.ts';
import { APPROVED_VOICE_CONFIG } from '../server/approvedVoiceConfig.ts';
import {
  AUDIO_EMOTION_PROFILES,
  normalizeEmotionProfile,
  type AudioEmotionProfile,
} from '../server/audioTypes.ts';
import {
  buildSanskritVexylDescription,
  prepareSanskritTextForVexyl,
} from '../server/ttsProviderAdapter.ts';
import { AudioLibraryStore } from '../server/audioLibraryStore.ts';

async function main() {
  const rootDir = process.cwd();
  console.log('=== ShabdaFun Verification Suite ===\n');

  // -------------------------------------------------------------------------
  // 1-4. Word Recognition 6-Hour Per-Learner Repetition Control Tests
  // -------------------------------------------------------------------------
  const pool = [
    { id: 'w-gaja', devanagari: 'गजः' },
    { id: 'w-simha', devanagari: 'सिंहः' },
    { id: 'w-surya', devanagari: 'सूर्यः' },
    { id: 'w-vriksha', devanagari: 'वृक्षः' },
    { id: 'w-kamala', devanagari: 'कमलम्' },
  ];

  const t0 = 1_760_000_000_000;
  let learnerA = createEmptyWordRecognitionHistory('learner-a', t0);
  const learnerB = createEmptyWordRecognitionHistory('learner-b', t0);

  // Test 1: Show word 'w-gaja' to Learner A -> persist -> reload -> blocked within 6h
  learnerA = recordShownWordsInHistory(learnerA, 'learner-a', ['w-gaja'], t0);
  const reloadedA = JSON.parse(JSON.stringify(learnerA)); // Simulate refresh / Firestore reload

  assert.equal(isWordEligibleForLearner('w-gaja', reloadedA, t0 + 1_000), false);
  assert.equal(isWordEligibleForLearner('w-gaja', reloadedA, t0 + SIX_HOURS_MS - 1_000), false);

  const selectionAfterRefresh = selectEligibleRecognitionWords({
    pool,
    count: 5,
    history: reloadedA,
    nowMs: t0 + 60_000,
  });
  assert.equal(
    selectionAfterRefresh.selected.some((w) => w.id === 'w-gaja'),
    false,
    'Shown word must NOT reappear within 6 hours after refresh',
  );
  assert.equal(selectionAfterRefresh.eligibleCount, 4);
  console.log('PASS [1] Shown word persists timestamp and stays blocked across refresh for 6h.');

  // Test 2: Independent Learner B still sees 'w-gaja' as eligible
  assert.equal(isWordEligibleForLearner('w-gaja', learnerB, t0 + 1_000), true);
  const selectionB = selectEligibleRecognitionWords({
    pool,
    count: 5,
    history: learnerB,
    nowMs: t0 + 1_000,
  });
  assert.equal(selectionB.eligibleCount, 5);
  assert.equal(
    selectionB.selected.some((w) => w.id === 'w-gaja'),
    true,
    'Learner B must remain completely independent of Learner A',
  );
  console.log('PASS [2] Learner B history is independent; word remains eligible for Learner B.');

  // Test 3: After 6 hours + 1 second, word automatically becomes eligible again for Learner A
  const afterSixHours = t0 + SIX_HOURS_MS + 1_000;
  assert.equal(isWordEligibleForLearner('w-gaja', reloadedA, afterSixHours), true);
  const selectionAfter6h = selectEligibleRecognitionWords({
    pool,
    count: 5,
    history: reloadedA,
    nowMs: afterSixHours,
  });
  assert.equal(selectionAfter6h.eligibleCount, 5);
  assert.equal(
    selectionAfter6h.selected.some((w) => w.id === 'w-gaja'),
    true,
    'Word must automatically become eligible again after 6 hours',
  );
  console.log('PASS [3] Word automatically re-enters eligible pool once 6 hours elapse.');

  // Test 4: Exhausting all words in a topic returns cooldown state (never repeats fallback word)
  const exhaustedHistory = recordShownWordsInHistory(
    createEmptyWordRecognitionHistory('learner-a', t0),
    'learner-a',
    pool.map((w) => w.id),
    t0,
  );
  // Test cross-device merge keeps latest timestamps
  const merged = mergeWordRecognitionHistories(
    exhaustedHistory,
    recordShownWordsInHistory(
      createEmptyWordRecognitionHistory('learner-a', t0),
      'learner-a',
      ['w-gaja'],
      t0 + 10_000,
    ),
    'learner-a',
    t0 + 10_000,
  );
  assert.equal(merged.seenAtMs['w-gaja'], t0 + 10_000);

  const exhaustedRes = selectEligibleRecognitionWords({
    pool,
    count: 4,
    history: exhaustedHistory,
    nowMs: t0 + 120_000,
  });
  assert.equal(exhaustedRes.allExhausted, true);
  assert.equal(exhaustedRes.selected.length, 0);
  assert.ok(exhaustedRes.remainingCooldownMs > 0);
  console.log(
    `PASS [4] Exhausted pool returns friendly cooldown state (remaining=${formatCooldownDuration(exhaustedRes.remainingCooldownMs)}, 0 fallback repeats).`,
  );

  // -------------------------------------------------------------------------
  // 5. VEXYL Voice Lock & All 10 Emotion Profiles
  // -------------------------------------------------------------------------
  const requiredEmotions: AudioEmotionProfile[] = [
    'default',
    'happy',
    'excited',
    'gentle',
    'curious',
    'storytelling',
    'encouraging',
    'playful',
    'surprised',
    'serious',
  ];
  assert.equal(APPROVED_VOICE_CONFIG.providerId, 'vexyl-tts');
  assert.equal(APPROVED_VOICE_CONFIG.voiceId, 'Aryan (VEXYL)');
  assert.equal(APPROVED_VOICE_CONFIG.sanskritLocale, 'sa-IN');

  for (const emo of requiredEmotions) {
    assert.ok(AUDIO_EMOTION_PROFILES[emo], `Missing emotion profile: ${emo}`);
    assert.equal(normalizeEmotionProfile(emo), emo);
    const desc = buildSanskritVexylDescription('गजः', 'sanskrit', emo);
    assert.ok(desc.includes('Aryan'), `Description for ${emo} must preserve Aryan voice identity`);
  }
  assert.equal(prepareSanskritTextForVexyl('न न न!', 'companion-wrong'), 'न न न!');
  assert.equal(prepareSanskritTextForVexyl('गजः', 'sanskrit'), 'गजः');
  assert.equal(
    prepareSanskritTextForVexyl('संस्कृतं भारतस्य प्राचीनतमा भाषा अस्ति।', 'sentence'),
    'संस्कृतं भारतस्य प्राचीनतमा भाषा अस्ति।',
  );
  console.log(`PASS [5] VEXYL Aryan voice locked & all ${requiredEmotions.length} emotion profiles verified.`);

  // -------------------------------------------------------------------------
  // 6. Low-Blur Glass Design Primitives Check
  // -------------------------------------------------------------------------
  const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf8');
  for (const cls of ['.glass-panel', '.glass-hud', '.glass-tile', '.glass-control', '.glass-inset', '.shabdafun-canvas']) {
    assert.ok(css.includes(cls), `Missing glass utility class ${cls} in src/index.css`);
  }
  const blurMatches = Array.from(css.matchAll(/blur\((\d+)px\)/g)).map((m) => Number(m[1]));
  const maxBlur = blurMatches.length > 0 ? Math.max(...blurMatches) : 0;
  assert.ok(maxBlur > 0 && maxBlur <= 8, `Expected low blur <= 8px in src/index.css, found max ${maxBlur}px`);
  console.log(`PASS [6] Low-blur glass styling verified (all 6 glass classes present, max backdrop blur = ${maxBlur}px).`);

  // -------------------------------------------------------------------------
  // 7. Real 7-Criteria Sanskrit Pronunciation Quality Evaluation on Stored VEXYL Audio
  // -------------------------------------------------------------------------
  console.log('\nRunning real 7-criteria Sanskrit pronunciation evaluation across stored VEXYL library...');
  const store = new AudioLibraryStore(rootDir);
  const report = await store.runPronunciationQualityEvaluation({ multimodalSampleLimit: 0 });

  console.log('\n--- PRONUNCIATION QUALITY REPORT (ACTUAL MEASURED RESULTS) ---');
  console.log(`Evaluated At:      ${report.evaluatedAt}`);
  console.log(`Evaluation Mode:   ${report.evaluationMode}`);
  console.log(`Pass Threshold:    >= ${report.passThreshold}%`);
  console.log(`Total Tested:      ${report.totalTested}`);
  console.log(`Passed:            ${report.passedCount} (${report.passRatePercent}%)`);
  console.log(`Needs Review:      ${report.needsReviewCount}`);
  console.log(`Average Score:     ${report.averageScore}%`);
  console.log('By Content Type:  ', JSON.stringify(report.byContentType));

  const sampleTargets = [
    'गजः',
    'सिंहः',
    'वृक्षः',
    'सूर्यः',
    'पुस्तकम्',
    'फलम्',
    'उत्तमम्!',
    'न न न!',
    'पुनः प्रयत्नं करोतु।',
    'संस्कृतं भारतस्य प्राचीनतमा भाषा अस्ति।',
    'विद्या ददाति विनयं विनयाद्याति पात्रताम्। पात्रत्वाद्धनमाप्नोति धनाद्धर्मं ततः सुखम्॥',
  ];
  console.log('\nRepresentative Stored VEXYL Samples:');
  for (const target of sampleTargets) {
    const found = report.items.find((i) => i.sourceText === target);
    if (found) {
      console.log(
        `  [${found.passed ? 'PASS' : 'FLAG'}] ${found.sourceText} -> score=${found.overallScore}% (dur=${found.speechDurationMs}ms, syl=${found.detectedSyllables}/${found.expectedSyllables}, snr=${found.snrDb}dB, status=${found.approvalStatus})`,
      );
    }
  }

  if (report.flaggedItems.length > 0) {
    console.log('\nFlagged Recordings Needing Review (top 10):');
    for (const f of report.flaggedItems.slice(0, 10)) {
      console.log(
        `  [FLAG] ${f.assetId} "${f.sourceText}" -> ${f.overallScore}% (${f.approvalStatus}) | Issues: ${f.issuesDetected.join('; ')}`,
      );
    }
  }

  assert.ok(report.totalTested > 0, 'Expected stored VEXYL Sanskrit recordings to evaluate');
  console.log('\n=== ALL VERIFICATION CHECKS COMPLETED ===');
}

main().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
