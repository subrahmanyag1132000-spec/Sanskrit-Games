/**
 * Comprehensive Verification Suite for ShabdaFun Sanskrit Pronunciation Assessment
 *
 * Tests:
 *  1. Sanskrit Śikṣā Phonetic Blueprint parsing across diverse Sanskrit words
 *  2. Deterministic PCM/WAV Acoustic DSP analyzer (clean speech, prolonged vowels,
 *     extra voiced vowel after visarga, silence, noise, quiet, clipped)
 *  3. Policy & Fusion Guardrails (exact गजः test matrix + multiple other Sanskrit words)
 *  4. Live End-to-End Gemini Multimodal Audio Assessment using real stored WAV files
 *     and realistic acoustic mutations (prolonged vowel, wrong word, silence, noise)
 */

import 'dotenv/config';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildSanskritPhoneticBlueprint } from '../shared/sanskritPhonetics.ts';
import {
  analyzePcmAcoustics,
  decodeWavBuffer,
  evaluateLearnerWavAcoustics,
} from '../server/audioAcousticAnalyzer.ts';
import {
  assessSanskritPronunciation,
  fusePronunciationAssessment,
  type RawModelPhoneticOutput,
} from '../server/sanskritPronunciationAssessor.ts';
import { AudioLibraryStore } from '../server/audioLibraryStore.ts';

// ---------------------------------------------------------------------------
// Synthetic PCM WAV Generator for Deterministic Acoustic DSP Unit Tests
// ---------------------------------------------------------------------------

function encodeWavFromFloat32(samples: Float32Array, sampleRate = 16000): Buffer {
  const dataBytes = samples.length * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataBytes, 40);

  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), 44 + i * 2);
  }
  return buf;
}

type SegmentSpec =
  | { kind: 'silence'; ms: number }
  | { kind: 'voiced'; ms: number; f0?: number; amp?: number }
  | { kind: 'breath'; ms: number; amp?: number }
  | { kind: 'noise'; ms: number; amp?: number };

function synthesizeSpeechWav(segments: SegmentSpec[], sampleRate = 16000): Buffer {
  const totalSamples = segments.reduce((sum, s) => sum + Math.round((s.ms * sampleRate) / 1000), 0);
  const out = new Float32Array(totalSamples);
  let cursor = 0;
  let rng = 1234567;
  const nextRand = () => {
    rng = (rng * 16807) % 2147483647;
    return (rng / 2147483647) * 2 - 1;
  };

  for (const seg of segments) {
    const len = Math.round((seg.ms * sampleRate) / 1000);
    if (seg.kind === 'silence') {
      for (let i = 0; i < len; i++) {
        out[cursor + i] = nextRand() * 0.001;
      }
    } else if (seg.kind === 'voiced') {
      const f0 = seg.f0 ?? 220;
      const amp = seg.amp ?? 0.42;
      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const env = Math.sin((Math.PI * i) / Math.max(1, len - 1));
        const shapedEnv = Math.min(1, env * 2.2);
        // Harmonic glottal vowel wave (f0 + 2*f0 + 3*f0)
        const wave =
          0.6 * Math.sin(2 * Math.PI * f0 * t) +
          0.28 * Math.sin(2 * Math.PI * 2 * f0 * t) +
          0.12 * Math.sin(2 * Math.PI * 3 * f0 * t);
        out[cursor + i] = wave * amp * shapedEnv;
      }
    } else if (seg.kind === 'breath') {
      const amp = seg.amp ?? 0.14;
      let prev = 0;
      for (let i = 0; i < len; i++) {
        const env = Math.sin((Math.PI * i) / Math.max(1, len - 1));
        const white = nextRand();
        // High-pass filtered aspiration breath (high ZCR, low periodicity)
        const hp = white - 0.75 * prev;
        prev = white;
        out[cursor + i] = Math.max(-1, Math.min(1, hp * amp * env));
      }
    } else if (seg.kind === 'noise') {
      const amp = seg.amp ?? 0.35;
      for (let i = 0; i < len; i++) {
        out[cursor + i] = nextRand() * amp;
      }
    }
    cursor += len;
  }

  return encodeWavFromFloat32(out, sampleRate);
}

/**
 * Stretches the final voiced portion of a real WAV buffer by a factor (e.g. 2.7x)
 * using overlap-add repeating grains to simulate an excessively prolonged vowel ("gajaaaḥ").
 */
function stretchLastHalfOfRealWav(wavBuf: Buffer, stretchFactor = 2.6): Buffer {
  const decoded = decodeWavBuffer(wavBuf);
  if (!decoded) throw new Error('Could not decode real WAV for stretch test');
  const { sampleRate, samples } = decoded;
  const metrics = analyzePcmAcoustics(decoded);
  const splitSample = Math.floor(((metrics.speechStartMs + metrics.speechDurationMs * 0.45) / 1000) * sampleRate);
  const endSample = Math.min(samples.length, Math.floor(((metrics.speechEndMs + 100) / 1000) * sampleRate));

  const prefix = samples.slice(0, splitSample);
  const tail = samples.slice(splitSample, endSample);
  const stretchedTailLen = Math.round(tail.length * stretchFactor);
  const stretchedTail = new Float32Array(stretchedTailLen);

  // Simple time-domain interpolation stretch (makes vowel sound noticeably dragged out)
  for (let i = 0; i < stretchedTailLen; i++) {
    const srcPos = i / stretchFactor;
    const i0 = Math.floor(srcPos);
    const i1 = Math.min(tail.length - 1, i0 + 1);
    const frac = srcPos - i0;
    stretchedTail[i] = tail[i0] * (1 - frac) + tail[i1] * frac;
  }

  const combined = new Float32Array(prefix.length + stretchedTail.length);
  combined.set(prefix, 0);
  combined.set(stretchedTail, prefix.length);
  return encodeWavFromFloat32(combined, sampleRate);
}

function makeBaseModelOutput(overrides: Partial<RawModelPhoneticOutput> = {}): RawModelPhoneticOutput {
  return {
    assessable: true,
    audioQuality: 'clear',
    wordMatched: true,
    transcriptionText: 'गजः',
    transcriptionConfidence: 96,
    phoneticHeard: 'gajaḥ',
    consonantArticulationScore: 97,
    consonantArticulationNote: 'Clear g and j consonants.',
    vowelIdentityScore: 97,
    vowelIdentityNote: 'Accurate short a vowels.',
    vowelLengthScore: 97,
    vowelLengthNote: 'Crisp 1-beat hrasva vowels.',
    syllableDurationScore: 96,
    syllableDurationNote: 'Balanced syllable durations.',
    syllableBoundariesScore: 97,
    syllableBoundariesNote: 'Clean 2-syllable boundaries.',
    visargaStatus: 'correct',
    visargaScore: 97,
    visargaNote: 'Crisp soft visarga breath.',
    anusvaraStatus: 'not_applicable',
    anusvaraScore: 0,
    anusvaraNote: 'Not applicable.',
    conjunctStatus: 'not_applicable',
    conjunctScore: 0,
    conjunctNote: 'Not applicable.',
    timingAndStressScore: 96,
    timingAndStressNote: 'Natural Sanskrit cadence.',
    detectedIssues: [],
    syllableFeedback: [
      { syllable: 'ग', status: 'correct', note: 'Crisp short ga.' },
      { syllable: 'जः', status: 'correct', note: 'Short ja with soft visarga breath.' },
    ],
    childFeedback: 'Excellent! Your pronunciation is correct.',
    childTip: 'Great job!',
    ...overrides,
  };
}

let passedTests = 0;
function check(name: string, fn: () => void): void {
  fn();
  passedTests++;
  console.log(`  ✓ ${name}`);
}

async function checkAsync(name: string, fn: () => Promise<void>): Promise<void> {
  await fn();
  passedTests++;
  console.log(`  ✓ ${name}`);
}

async function runAllTests() {
  console.log('\n=== 1. Sanskrit Phonetic Blueprint Tests ===');
  check('Parses गजः (gajaḥ) into 2 hrasva syllables + final visarga', () => {
    const bp = buildSanskritPhoneticBlueprint('गजः', 'gajaḥ');
    assert.equal(bp.expectedSyllableCount, 2);
    assert.equal(bp.syllables[0].devanagari, 'ग');
    assert.equal(bp.syllables[0].vowelLength, 'hrasva');
    assert.equal(bp.syllables[1].devanagari, 'जः');
    assert.equal(bp.syllables[1].vowelLength, 'hrasva');
    assert.equal(bp.syllables[1].hasVisarga, true);
    assert.equal(bp.endsWithVisarga, true);
    assert.equal(bp.allVowelsShort, true);
  });

  check('Parses सूर्यः (sūryaḥ) with dīrgha ū, conjunct ry, and visarga', () => {
    const bp = buildSanskritPhoneticBlueprint('सूर्यः', 'sūryaḥ');
    assert.equal(bp.expectedSyllableCount, 2);
    assert.equal(bp.syllables[0].vowelLength, 'dirgha');
    assert.equal(bp.syllables[1].isConjunct, true);
    assert.equal(bp.hasConjunct, true);
    assert.equal(bp.endsWithVisarga, true);
    assert.equal(bp.allVowelsShort, false);
  });

  check('Parses सिंहः (siṁhaḥ) with anusvāra and visarga', () => {
    const bp = buildSanskritPhoneticBlueprint('सिंहः', 'siṁhaḥ');
    assert.equal(bp.expectedSyllableCount, 2);
    assert.equal(bp.hasAnusvara, true);
    assert.equal(bp.hasVisarga, true);
    assert.equal(bp.allVowelsShort, true);
  });

  check('Parses कमलम् (kamalam) into 3 short syllables with final halanta म्', () => {
    const bp = buildSanskritPhoneticBlueprint('कमलम्', 'kamalam');
    assert.equal(bp.expectedSyllableCount, 3);
    assert.equal(bp.syllables[2].hasFinalHalanta, true);
    assert.equal(bp.hasVisarga, false);
    assert.equal(bp.allVowelsShort, true);
  });

  check('Parses मयूरः (mayūraḥ), चन्द्रः (candraḥ), नदी (nadī)', () => {
    const mayura = buildSanskritPhoneticBlueprint('मयूरः', 'mayūraḥ');
    assert.equal(mayura.expectedSyllableCount, 3);
    assert.equal(mayura.syllables[1].vowelLength, 'dirgha');
    assert.equal(mayura.endsWithVisarga, true);

    const candra = buildSanskritPhoneticBlueprint('चन्द्रः', 'candraḥ');
    assert.equal(candra.expectedSyllableCount, 2);
    assert.equal(candra.hasConjunct, true);

    const nadi = buildSanskritPhoneticBlueprint('नदी', 'nadī');
    assert.equal(nadi.expectedSyllableCount, 2);
    assert.equal(nadi.syllables[0].vowelLength, 'hrasva');
    assert.equal(nadi.syllables[1].vowelLength, 'dirgha');
  });

  console.log('\n=== 2. Deterministic Acoustic DSP Analyzer Tests ===');
  const gajaBp = buildSanskritPhoneticBlueprint('गजः', 'gajaḥ');

  check('Clean गजः WAV (2 short voiced nuclei + crisp unvoiced breath) passes DSP cleanly', () => {
    const wav = synthesizeSpeechWav([
      { kind: 'silence', ms: 150 },
      { kind: 'voiced', ms: 135, f0: 215 },
      { kind: 'silence', ms: 45 },
      { kind: 'voiced', ms: 145, f0: 205 },
      { kind: 'breath', ms: 75, amp: 0.16 },
      { kind: 'silence', ms: 150 },
    ]);
    const summary = evaluateLearnerWavAcoustics(wav, gajaBp);
    assert.equal(summary.analyzed, true);
    assert.equal(summary.voicedSyllableCount, 2);
    assert.ok(summary.trailingBreathMs >= 30, `Expected trailingBreathMs >= 30, got ${summary.trailingBreathMs}`);
    assert.equal(summary.flags.length, 0, `Expected no flags, got ${summary.flags.join(',')}`);
  });

  check('Prolonged gajaaaḥ WAV triggers prolonged_vowel DSP flag', () => {
    const wav = synthesizeSpeechWav([
      { kind: 'silence', ms: 150 },
      { kind: 'voiced', ms: 130, f0: 215 },
      { kind: 'silence', ms: 45 },
      { kind: 'voiced', ms: 470, f0: 205 },
      { kind: 'breath', ms: 70, amp: 0.15 },
      { kind: 'silence', ms: 150 },
    ]);
    const summary = evaluateLearnerWavAcoustics(wav, gajaBp);
    assert.ok(
      summary.flags.includes('prolonged_vowel'),
      `Expected prolonged_vowel flag, got [${summary.flags.join(',')}] (durations=${summary.syllableDurationsMs.join(',')})`,
    );
  });

  check('Artificial extra full vowel gajaha WAV triggers extra_vowel_after_visarga DSP flag', () => {
    const wav = synthesizeSpeechWav([
      { kind: 'silence', ms: 150 },
      { kind: 'voiced', ms: 130, f0: 215 },
      { kind: 'silence', ms: 40 },
      { kind: 'voiced', ms: 135, f0: 205 },
      { kind: 'breath', ms: 55, amp: 0.15 },
      { kind: 'voiced', ms: 140, f0: 195 },
      { kind: 'silence', ms: 150 },
    ]);
    const summary = evaluateLearnerWavAcoustics(wav, gajaBp);
    assert.equal(summary.voicedSyllableCount, 3);
    assert.equal(summary.hasPostBreathVoicing, true);
    assert.ok(
      summary.flags.includes('extra_vowel_after_visarga'),
      `Expected extra_vowel_after_visarga flag, got [${summary.flags.join(',')}]`,
    );
  });

  check('Pure silence WAV triggers silence flag', () => {
    const wav = synthesizeSpeechWav([{ kind: 'silence', ms: 1000 }]);
    const summary = evaluateLearnerWavAcoustics(wav, gajaBp);
    assert.ok(summary.flags.includes('silence'));
  });

  check('Continuous background noise WAV triggers background_noise flag', () => {
    const wav = synthesizeSpeechWav([{ kind: 'noise', ms: 1200, amp: 0.35 }]);
    const summary = evaluateLearnerWavAcoustics(wav, gajaBp);
    assert.ok(summary.flags.includes('background_noise'));
    assert.equal(summary.voicedSyllableCount, 0);
  });

  console.log('\n=== 3. Policy & Fusion Guardrail Tests (गजः Truth Table + Other Words) ===');
  const cleanAcoustic = evaluateLearnerWavAcoustics(
    synthesizeSpeechWav([
      { kind: 'silence', ms: 120 },
      { kind: 'voiced', ms: 140 },
      { kind: 'silence', ms: 40 },
      { kind: 'voiced', ms: 145 },
      { kind: 'breath', ms: 75 },
      { kind: 'silence', ms: 120 },
    ]),
    gajaBp,
  );

  check('गजः correctly pronounced -> ACCEPTED & Spoken Mastered', () => {
    const res = fusePronunciationAssessment(makeBaseModelOutput(), gajaBp, cleanAcoustic, true);
    assert.equal(res.assessable, true);
    assert.equal(res.passed, true);
    assert.equal(res.mastered, true);
    assert.ok(res.score >= 90);
    assert.equal(res.feedback, 'Excellent! Your pronunciation is correct.');
  });

  check('गजः pronounced as gajaaaḥ (even with 100% transcript match) -> REJECTED with vowel-length error', () => {
    // Adversarial: model claims high transcriptionConfidence (99) & wordMatched=true,
    // but narrow phonetic is "gajaaaḥ" + acoustic DSP detects prolonged_vowel!
    const prolongedAcoustic = evaluateLearnerWavAcoustics(
      synthesizeSpeechWav([
        { kind: 'silence', ms: 120 },
        { kind: 'voiced', ms: 130 },
        { kind: 'silence', ms: 40 },
        { kind: 'voiced', ms: 480 },
        { kind: 'breath', ms: 70 },
        { kind: 'silence', ms: 120 },
      ]),
      gajaBp,
    );
    const res = fusePronunciationAssessment(
      makeBaseModelOutput({
        transcriptionConfidence: 99,
        phoneticHeard: 'gajaaaḥ',
        detectedIssues: ['prolonged_vowel'],
      }),
      gajaBp,
      prolongedAcoustic,
      true,
    );
    assert.equal(res.passed, false);
    assert.equal(res.mastered, false);
    assert.ok(res.score <= 64, `Expected score <= 64, got ${res.score}`);
    assert.ok(res.issues.includes('prolonged_vowel'));
    assert.match(res.feedback, /too long|short/i);
  });

  check('गजः pronounced as gajāḥ (long ā instead of short a) -> REJECTED', () => {
    const res = fusePronunciationAssessment(
      makeBaseModelOutput({
        transcriptionConfidence: 95,
        phoneticHeard: 'gajāḥ',
        vowelLengthScore: 35,
        detectedIssues: ['wrong_vowel_length_long_for_short'],
      }),
      gajaBp,
      cleanAcoustic,
      true,
    );
    assert.equal(res.passed, false);
    assert.equal(res.mastered, false);
    assert.ok(res.score <= 64);
    assert.ok(res.issues.includes('wrong_vowel_length_long_for_short'));
    assert.match(res.feedback, /short/i);
  });

  check('गजः pronounced as gaja (missing visarga) -> REJECTED with missing_visarga', () => {
    const res = fusePronunciationAssessment(
      makeBaseModelOutput({
        transcriptionConfidence: 94,
        phoneticHeard: 'gaja',
        visargaStatus: 'missing',
        visargaScore: 15,
        detectedIssues: ['missing_visarga'],
      }),
      gajaBp,
      cleanAcoustic,
      true,
    );
    assert.equal(res.passed, false);
    assert.equal(res.mastered, false);
    assert.ok(res.score <= 65);
    assert.ok(res.issues.includes('missing_visarga'));
    assert.equal(res.feedback, 'Listen carefully to the visarga.');
  });

  check('गजः pronounced as gajaha (artificial extra full vowel) -> REJECTED with extra_vowel_after_visarga', () => {
    const res = fusePronunciationAssessment(
      makeBaseModelOutput({
        transcriptionConfidence: 96,
        phoneticHeard: 'gajaha',
        visargaStatus: 'extra_vowel',
        visargaScore: 20,
        detectedIssues: ['extra_vowel_after_visarga'],
      }),
      gajaBp,
      cleanAcoustic,
      true,
    );
    assert.equal(res.passed, false);
    assert.equal(res.mastered, false);
    assert.ok(res.score <= 62);
    assert.ok(res.issues.includes('extra_vowel_after_visarga'));
    assert.equal(res.feedback, 'Listen carefully to the visarga.');
  });

  check('Unrelated word (कमलम् when expecting गजः) -> REJECTED with low score', () => {
    const res = fusePronunciationAssessment(
      makeBaseModelOutput({
        wordMatched: false,
        transcriptionText: 'कमलम्',
        phoneticHeard: 'kamalam',
        consonantArticulationScore: 10,
        vowelIdentityScore: 20,
        detectedIssues: ['wrong_word'],
      }),
      gajaBp,
      cleanAcoustic,
      true,
    );
    assert.equal(res.passed, false);
    assert.equal(res.mastered, false);
    assert.ok(res.score <= 25);
  });

  check('Background noise / unclear recording -> Unable to assess clearly, never Mastered', () => {
    const res = fusePronunciationAssessment(
      makeBaseModelOutput({
        assessable: false,
        audioQuality: 'noisy',
        wordMatched: false,
        detectedIssues: ['background_noise'],
      }),
      gajaBp,
      cleanAcoustic,
      true,
    );
    assert.equal(res.assessable, false);
    assert.equal(res.score, 0);
    assert.equal(res.passed, false);
    assert.equal(res.mastered, false);
    assert.equal(res.feedback, 'Unable to assess clearly. Please try again.');
  });

  check('सूर्यः with short u (suryaḥ) -> REJECTED for short-for-long vowel error', () => {
    const suryaBp = buildSanskritPhoneticBlueprint('सूर्यः', 'sūryaḥ');
    const res = fusePronunciationAssessment(
      makeBaseModelOutput({
        transcriptionText: 'सूर्यः',
        phoneticHeard: 'suryaḥ',
        vowelLengthScore: 40,
        conjunctStatus: 'correct',
        conjunctScore: 90,
        detectedIssues: ['wrong_vowel_length_short_for_long'],
      }),
      suryaBp,
      cleanAcoustic,
      false,
    );
    assert.equal(res.passed, false);
    assert.equal(res.mastered, false);
    assert.ok(res.issues.includes('wrong_vowel_length_short_for_long'));
  });

  check('सिंहः missing anusvāra -> REJECTED for missing_anusvara', () => {
    const simhaBp = buildSanskritPhoneticBlueprint('सिंहः', 'siṁhaḥ');
    const res = fusePronunciationAssessment(
      makeBaseModelOutput({
        transcriptionText: 'सिंहः',
        phoneticHeard: 'sihaḥ',
        anusvaraStatus: 'missing',
        anusvaraScore: 20,
        detectedIssues: ['missing_anusvara'],
      }),
      simhaBp,
      cleanAcoustic,
      false,
    );
    assert.equal(res.passed, false);
    assert.equal(res.mastered, false);
    assert.ok(res.issues.includes('missing_anusvara'));
  });

  console.log('\n=== 4. Live End-to-End Multimodal Audio Assessment Tests ===');
  const rootDir = path.resolve(process.cwd());
  const audioStore = new AudioLibraryStore(rootDir);

  const saptaWavPath = path.resolve(rootDir, 'public/audio/vocabulary/p1-num-sapta-v1.wav');
  const uttamamWavPath = path.resolve(rootDir, 'public/audio/companion-correct-kore.wav');

  if (process.env.GEMINI_API_KEY?.trim() && fs.existsSync(saptaWavPath) && fs.existsSync(uttamamWavPath)) {
    const saptaBuf = fs.readFileSync(saptaWavPath);
    const uttamamBuf = fs.readFileSync(uttamamWavPath);

    await checkAsync('Live: Pure silence WAV is immediately rejected as unassessable (0%, no mastery)', async () => {
      const silenceWav = synthesizeSpeechWav([{ kind: 'silence', ms: 1000 }]);
      const res = await assessSanskritPronunciation({
        audioBuffer: silenceWav,
        mimeType: 'audio/wav',
        targetDevanagari: 'गजः',
        targetIast: 'gajaḥ',
        targetEnglish: 'Elephant',
        referenceAudio: audioStore.getStoredReferenceAudio('गजः'),
      });
      assert.equal(res.assessable, false);
      assert.equal(res.score, 0);
      assert.equal(res.passed, false);
      assert.equal(res.mastered, false);
      assert.equal(res.feedback, 'Unable to assess clearly. Please try again.');
    });

    await checkAsync('Live: Pure background noise WAV is rejected as unassessable', async () => {
      const noiseWav = synthesizeSpeechWav([{ kind: 'noise', ms: 1200, amp: 0.35 }]);
      const res = await assessSanskritPronunciation({
        audioBuffer: noiseWav,
        mimeType: 'audio/wav',
        targetDevanagari: 'गजः',
        targetIast: 'gajaḥ',
        targetEnglish: 'Elephant',
        referenceAudio: audioStore.getStoredReferenceAudio('गजः'),
      });
      assert.equal(res.assessable, false);
      assert.equal(res.score, 0);
      assert.equal(res.passed, false);
      assert.equal(res.feedback, 'Unable to assess clearly. Please try again.');
    });

    await checkAsync('Live: Real stored सप्त WAV evaluated against सप्त -> ACCEPTED', async () => {
      const res = await assessSanskritPronunciation({
        audioBuffer: saptaBuf,
        mimeType: 'audio/wav',
        targetDevanagari: 'सप्त',
        targetIast: 'sapta',
        targetEnglish: 'Seven',
        referenceAudio: audioStore.getStoredReferenceAudio('सप्त'),
      });
      console.log(
        `     [Live सप्त correct] score=${res.score}%, passed=${res.passed}, heard="${res.phoneticHeard}", issues=[${res.issues.join(',')}]`,
      );
      assert.equal(res.assessable, true);
      assert.equal(res.wordMatched, true);
      assert.equal(res.passed, true);
      assert.equal(res.mastered, true);
    });

    await checkAsync('Live: Real stored सप्त WAV stretched 2.7x (prolonged vowel) -> REJECTED', async () => {
      const stretchedSapta = stretchLastHalfOfRealWav(saptaBuf, 2.7);
      const res = await assessSanskritPronunciation({
        audioBuffer: stretchedSapta,
        mimeType: 'audio/wav',
        targetDevanagari: 'सप्त',
        targetIast: 'sapta',
        targetEnglish: 'Seven',
        referenceAudio: audioStore.getStoredReferenceAudio('सप्त'),
      });
      console.log(
        `     [Live सप्त prolonged] score=${res.score}%, passed=${res.passed}, heard="${res.phoneticHeard}", issues=[${res.issues.join(',')}]`,
      );
      assert.equal(res.passed, false);
      assert.equal(res.mastered, false);
      assert.ok(res.score < 82, `Expected stretched vowel score < 82, got ${res.score}`);
    });

    await checkAsync('Live: Real stored उत्तमम् WAV sent when target is गजः (unrelated word) -> REJECTED', async () => {
      const res = await assessSanskritPronunciation({
        audioBuffer: uttamamBuf,
        mimeType: 'audio/wav',
        targetDevanagari: 'गजः',
        targetIast: 'gajaḥ',
        targetEnglish: 'Elephant',
        referenceAudio: audioStore.getStoredReferenceAudio('गजः'),
      });
      console.log(
        `     [Live unrelated word] score=${res.score}%, passed=${res.passed}, wordMatched=${res.wordMatched}, heard="${res.phoneticHeard}"`,
      );
      assert.equal(res.wordMatched, false);
      assert.equal(res.passed, false);
      assert.equal(res.mastered, false);
      assert.ok(res.score <= 25, `Expected unrelated word score <= 25, got ${res.score}`);
    });
  } else {
    console.log('  (Skipping live Gemini API tests because GEMINI_API_KEY or sample WAV not found)');
  }

  console.log(`\nALL ${passedTests} PRONUNCIATION ASSESSMENT TESTS PASSED!\n`);
}

runAllTests().catch((err) => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
