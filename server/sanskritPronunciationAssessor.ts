/**
 * Classical Sanskrit Pronunciation Assessment Engine
 *
 * Evaluates ACTUAL learner speech recordings (never relying on speech-to-text string
 * matching alone) by fusing:
 *  1. Deterministic Sanskrit Śikṣā Phonetic Blueprint (`buildSanskritPhoneticBlueprint`)
 *  2. Deterministic PCM/WAV Acoustic DSP Analysis (`evaluateLearnerWavAcoustics`)
 *  3. Native Multimodal Audio Phonetic Analysis (`gemini-4-hydrogen` with learner audio
 *     + stored approved VEXYL Aryan reference audio when available)
 *  4. Strict Server-Side Scoring & Policy Guardrails (`fusePronunciationAssessment`)
 *
 * Guarantees:
 *  - Matching transcription alone NEVER awards 100% or Spoken Mastered.
 *  - Hrasva vs dīrgha vowel length errors ("gajaaaḥ", "gajāḥ") are caught and rejected.
 *  - Missing visarga ("gaja") and artificial extra full vowels ("gajaha") are caught and rejected.
 *  - Unclear, noisy, silent, or clipped recordings return "Unable to assess clearly. Please try again."
 *    and are NEVER marked Spoken Mastered.
 */

import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  buildSanskritPhoneticBlueprint,
  type AcousticAnalysisSummary,
  type AudioQualityStatus,
  type DimensionScore,
  type PronunciationAssessmentResult,
  type PronunciationDimensions,
  type PronunciationIssueCode,
  type SanskritPhoneticBlueprint,
  type SyllableAssessment,
} from '../shared/sanskritPhonetics.ts';
import { evaluateLearnerWavAcoustics } from './audioAcousticAnalyzer.ts';

export interface StoredReferenceAudio {
  buffer: Buffer;
  mimeType: string;
  assetId: string;
}

export interface AssessPronunciationInput {
  audioBuffer: Buffer;
  mimeType: string;
  targetDevanagari: string;
  targetIast?: string;
  targetEnglish?: string;
  referenceAudio?: StoredReferenceAudio | null;
}

export interface RawModelPhoneticOutput {
  assessable: boolean;
  audioQuality: AudioQualityStatus;
  wordMatched: boolean;
  transcriptionText: string;
  transcriptionConfidence: number;
  phoneticHeard: string;
  consonantArticulationScore: number;
  consonantArticulationNote: string;
  vowelIdentityScore: number;
  vowelIdentityNote: string;
  vowelLengthScore: number;
  vowelLengthNote: string;
  syllableDurationScore: number;
  syllableDurationNote: string;
  syllableBoundariesScore: number;
  syllableBoundariesNote: string;
  visargaStatus: 'correct' | 'missing' | 'extra_vowel' | 'distorted' | 'not_applicable';
  visargaScore: number;
  visargaNote: string;
  anusvaraStatus: 'correct' | 'missing' | 'distorted' | 'not_applicable';
  anusvaraScore: number;
  anusvaraNote: string;
  conjunctStatus: 'correct' | 'simplified' | 'extra_vowel' | 'not_applicable';
  conjunctScore: number;
  conjunctNote: string;
  timingAndStressScore: number;
  timingAndStressNote: string;
  detectedIssues: string[];
  syllableFeedback: Array<{
    syllable: string;
    status: 'correct' | 'needs_work' | 'incorrect';
    note: string;
  }>;
  childFeedback: string;
  childTip: string;
}

const VALID_ISSUE_CODES = new Set<PronunciationIssueCode>([
  'prolonged_vowel',
  'wrong_vowel_length_long_for_short',
  'wrong_vowel_length_short_for_long',
  'missing_visarga',
  'extra_vowel_after_visarga',
  'distorted_visarga',
  'missing_anusvara',
  'distorted_anusvara',
  'consonant_error',
  'conjunct_error',
  'vowel_quality_error',
  'extra_syllable',
  'missing_syllable',
  'syllable_boundary_error',
  'timing_stress_error',
  'wrong_word',
  'background_noise',
  'too_quiet',
  'silence',
  'clipped_audio',
  'unclear_audio',
]);

const BLOCKING_PHONETIC_ISSUES = new Set<PronunciationIssueCode>([
  'wrong_word',
  'prolonged_vowel',
  'wrong_vowel_length_long_for_short',
  'wrong_vowel_length_short_for_long',
  'missing_visarga',
  'extra_vowel_after_visarga',
  'distorted_visarga',
  'missing_anusvara',
  'distorted_anusvara',
  'consonant_error',
  'conjunct_error',
  'vowel_quality_error',
  'extra_syllable',
  'missing_syllable',
]);

function clampScore(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function toDimensionStatus(score: number, applicable: boolean): DimensionScore['status'] {
  if (!applicable) return 'not_applicable';
  if (score >= 82) return 'correct';
  if (score >= 60) return 'needs_work';
  return 'incorrect';
}

function buildEmptyDimensions(blueprint: SanskritPhoneticBlueprint): PronunciationDimensions {
  const na = (applicable: boolean): DimensionScore => ({
    score: applicable ? 0 : -1,
    applicable,
    status: applicable ? 'incorrect' : 'not_applicable',
    detail: applicable ? 'Could not assess clearly from recording.' : 'Not present in this word.',
  });
  return {
    consonantArticulation: na(true),
    vowelIdentity: na(true),
    vowelLength: na(true),
    syllableDuration: na(true),
    syllableBoundaries: na(true),
    visargaPronunciation: na(blueprint.hasVisarga),
    anusvaraPronunciation: na(blueprint.hasAnusvara),
    conjunctConsonants: na(blueprint.hasConjunct),
    timingAndStress: na(true),
  };
}

export function buildUnassessableResult(
  blueprint: SanskritPhoneticBlueprint,
  audioQuality: AudioQualityStatus,
  issues: PronunciationIssueCode[],
  acousticSummary: AcousticAnalysisSummary,
  usedReferenceAudio: boolean,
  mode: 'acoustic-rejected' | 'unassessable',
  customTip?: string,
): PronunciationAssessmentResult {
  const tipByQuality: Record<AudioQualityStatus, string> = {
    silence: `We didn't hear your voice clearly. Tap Listen First, then speak "${blueprint.devanagari}" (${blueprint.iast}) close to the mic.`,
    too_quiet: `Your voice was very soft. Speak a little louder and closer to the mic for "${blueprint.devanagari}" (${blueprint.iast}).`,
    noisy: `There was too much background noise. Move to a quieter spot and try "${blueprint.devanagari}" (${blueprint.iast}) again.`,
    clipped: `The recording was a bit too loud for the mic. Hold the device slightly farther away and say "${blueprint.devanagari}" gently.`,
    unclear: `Tap Listen First to hear "${blueprint.devanagari}" (${blueprint.iast}), then record once more in a quiet spot.`,
    clear: `Tap Listen First to hear "${blueprint.devanagari}" (${blueprint.iast}), then try speaking clearly again.`,
  };

  return {
    assessable: false,
    audioQuality,
    wordMatched: false,
    heardText: '',
    phoneticHeard: '',
    transcriptionConfidence: 0,
    score: 0,
    passed: false,
    mastered: false,
    feedback: 'Unable to assess clearly. Please try again.',
    tip: customTip || tipByQuality[audioQuality],
    issues: Array.from(new Set(issues)),
    dimensions: buildEmptyDimensions(blueprint),
    syllableAssessments: blueprint.syllables.map((s) => ({
      syllable: s.devanagari,
      expectedIast: s.iast,
      vowelLength: s.vowelLength,
      status: 'needs_work',
      note: s.guidanceCue,
    })),
    acousticSummary,
    usedReferenceAudio,
    assessmentMode: mode,
  };
}

/**
 * Inspects narrow phonetic transcription (e.g. "gajaaaḥ", "gajāḥ", "gaja", "gajaha")
 * to deterministically catch classic Sanskrit pronunciation errors even if a model
 * accidentally gives an overly generous numeric score.
 */
function inspectNarrowPhoneticForDefects(
  phoneticHeard: string,
  blueprint: SanskritPhoneticBlueprint,
): PronunciationIssueCode[] {
  const found: PronunciationIssueCode[] = [];
  const raw = phoneticHeard.trim().toLowerCase();
  if (!raw) return found;

  // 1. Repeated vowel letters (e.g., "gajaaaḥ", "gaaajaḥ", "sūūryaḥ", "kamalaa")
  if (/(a{3,}|i{3,}|u{3,}|e{3,}|o{3,}|ā{2,}|ī{2,}|ū{2,}|a:|ā:|i:|u:)/i.test(raw)) {
    found.push('prolonged_vowel');
  }

  // 2. For words where ALL vowels are short (hrasva) like गजः (gajaḥ),
  // any long macron (ā/ī/ū) or doubled vowel (aa/ee/oo) indicates wrong vowel length!
  if (blueprint.allVowelsShort) {
    if (/[āīū]|aa|ee|oo/i.test(raw)) {
      found.push('wrong_vowel_length_long_for_short');
    }
  }

  // 3. Visarga ending checks (e.g., गजः -> gajaḥ)
  if (blueprint.endsWithVisarga) {
    const cleanWord = raw.replace(/[^a-zāīūṛṝḷēōṁṅñṭḍṇśṣḥ'’-]/gi, '');
    if (cleanWord.length >= 2) {
      // Artificial extra full vowel after visarga: e.g., "gajaha", "gajahaa", "gajahaḥ", "simhaha"
      // Check if word ends in h + vowel (ha / hi / hu / he / ho) when expected IAST ends in ḥ (not h + vowel)
      const lastSyllableIast = blueprint.syllables[blueprint.syllables.length - 1]?.iast ?? '';
      const lastOnset = blueprint.syllables[blueprint.syllables.length - 1]?.onsetConsonants.join('') ?? '';
      // Avoid false positive if the syllable itself starts with 'h' like सिंहः (siṁhaḥ -> ends in haḥ, NOT haha)
      const expectedEndsInHaVisarga = lastOnset === 'h' && lastSyllableIast.endsWith('aḥ');
      if (!expectedEndsInHaVisarga && /[hḥ][aāiīuūeēoō]+$/i.test(cleanWord)) {
        found.push('extra_vowel_after_visarga');
      } else if (expectedEndsInHaVisarga && /h[aā]h[aā]+$/i.test(cleanWord)) {
        found.push('extra_vowel_after_visarga');
      } else if (!/[hḥ]$/i.test(cleanWord)) {
        // Ends in a plain vowel or consonant with no visarga breath at all (e.g. "gaja")
        found.push('missing_visarga');
      }
    }
  }

  return found;
}

/**
 * Generates clear, encouraging, child-friendly feedback tailored to the highest-priority
 * pronunciation issue detected.
 */
function buildChildFriendlyFeedback(
  issues: PronunciationIssueCode[],
  blueprint: SanskritPhoneticBlueprint,
  score: number,
  passed: boolean,
  modelFeedback: string,
  modelTip: string,
): { feedback: string; tip: string } {
  if (issues.includes('wrong_word')) {
    return {
      feedback: `That sounded like a different word. Let’s try ${blueprint.devanagari} (${blueprint.iast})!`,
      tip: `Tap Listen First to hear ${blueprint.devanagari}, then repeat it syllable by syllable: ${blueprint.syllables.map((s) => s.iast).join(' · ')}.`,
    };
  }

  if (issues.includes('prolonged_vowel') || issues.includes('wrong_vowel_length_long_for_short')) {
    const shortList = blueprint.syllables
      .filter((s) => s.vowelLength === 'hrasva')
      .map((s) => `${s.devanagari} (${s.iast})`)
      .join(' and ');
    return {
      feedback: issues.includes('prolonged_vowel')
        ? 'You pronounced the vowel too long. Try once more.'
        : 'Try the vowel again. Keep it short.',
      tip: shortList
        ? `Keep the short vowel crisp (1 quick beat) in ${shortList}. Tap Listen First and match the rhythm!`
        : `Keep short vowels crisp and light. Tap Listen First and try ${blueprint.devanagari} again!`,
    };
  }

  if (issues.includes('wrong_vowel_length_short_for_long')) {
    const longList = blueprint.syllables
      .filter((s) => s.vowelLength === 'dirgha')
      .map((s) => `${s.devanagari} (${s.iast})`)
      .join(' and ');
    return {
      feedback: 'Hold the long vowel a little longer. Try once more.',
      tip: longList
        ? `Give a smooth 2-beat hold to ${longList}. Tap Listen First and try again!`
        : `Give long vowels a smooth 2-beat sound in ${blueprint.devanagari}.`,
    };
  }

  if (issues.includes('extra_vowel_after_visarga')) {
    const visargaSyl = blueprint.syllables.find((s) => s.hasVisarga);
    return {
      feedback: 'Listen carefully to the visarga.',
      tip: visargaSyl
        ? `End ${visargaSyl.devanagari} (${visargaSyl.iast}) with a soft breath instead of an extra vowel sound. Tap Listen First and try again!`
        : 'End the visarga (ः) with a soft breath, without adding an extra full vowel.',
    };
  }

  if (issues.includes('missing_visarga') || issues.includes('distorted_visarga')) {
    const visargaSyl = blueprint.syllables.find((s) => s.hasVisarga);
    return {
      feedback: 'Listen carefully to the visarga.',
      tip: visargaSyl
        ? `Don’t forget the gentle breath sound at the end of ${visargaSyl.devanagari} (${visargaSyl.iast}). Tap Listen First to hear it!`
        : 'Add a gentle breath sound at the end for the visarga (ः).',
    };
  }

  if (issues.includes('missing_anusvara') || issues.includes('distorted_anusvara')) {
    return {
      feedback: 'Listen carefully to the nasal sound (anusvāra).',
      tip: `Let the “ṁ” sound hum gently through your nose in ${blueprint.devanagari} (${blueprint.iast}).`,
    };
  }

  if (issues.includes('conjunct_error')) {
    return {
      feedback: 'Try blending the joined consonants smoothly.',
      tip: `Say ${blueprint.syllables.map((s) => s.iast).join(' · ')} cleanly without adding an extra vowel between joined letters.`,
    };
  }

  if (issues.includes('consonant_error') || issues.includes('vowel_quality_error')) {
    return {
      feedback: modelFeedback?.trim() || 'Almost there! Listen closely to each consonant and vowel.',
      tip: modelTip?.trim() || `Tap Listen First and practice ${blueprint.syllables.map((s) => s.iast).join(' · ')} clearly.`,
    };
  }

  if (issues.includes('extra_syllable') || issues.includes('missing_syllable') || issues.includes('syllable_boundary_error')) {
    return {
      feedback: `Check the syllables—${blueprint.devanagari} has ${blueprint.expectedSyllableCount} clear syllables.`,
      tip: `Clap once per syllable: ${blueprint.syllables.map((s) => s.iast).join(' · ')}.`,
    };
  }

  if (passed && score >= 90) {
    return {
      feedback: 'Excellent! Your pronunciation is correct.',
      tip: `You spoke ${blueprint.devanagari} (${blueprint.iast}) with clear consonants, accurate vowel length, and natural Sanskrit rhythm!`,
    };
  }

  if (passed) {
    return {
      feedback: modelFeedback?.trim() || 'Well done! Your pronunciation is clear and accurate.',
      tip: modelTip?.trim() || `Nice work on ${blueprint.devanagari} (${blueprint.iast})! Listen once more if you want an even sharper finish.`,
    };
  }

  return {
    feedback: modelFeedback?.trim() || 'Good try! Let’s polish the sound together.',
    tip: modelTip?.trim() || `Tap Listen First to hear ${blueprint.devanagari} (${blueprint.iast}), then try once more.`,
  };
}

/**
 * Deterministic Policy & Fusion Engine.
 * Combines multimodal model phonetic scores with objective acoustic DSP measurements
 * and enforces all Sanskrit scoring guardrails (zero automatic 100%, hard caps on
 * vowel length / visarga / extra vowel / wrong word / unclear audio).
 */
export function fusePronunciationAssessment(
  modelOut: RawModelPhoneticOutput,
  blueprint: SanskritPhoneticBlueprint,
  acousticSummary: AcousticAnalysisSummary,
  usedReferenceAudio: boolean,
): PronunciationAssessmentResult {
  const issues = new Set<PronunciationIssueCode>();

  for (const rawIssue of modelOut.detectedIssues ?? []) {
    const cleaned = String(rawIssue).trim() as PronunciationIssueCode;
    if (VALID_ISSUE_CODES.has(cleaned)) {
      issues.add(cleaned);
    }
  }
  for (const flag of acousticSummary.flags) {
    issues.add(flag);
  }

  // Check if audio is unassessable (silence, noise, too quiet, clipped, unclear)
  const audioQuality: AudioQualityStatus =
    acousticSummary.flags.includes('silence')
      ? 'silence'
      : acousticSummary.flags.includes('background_noise') && acousticSummary.voicedSyllableCount === 0
        ? 'noisy'
        : acousticSummary.flags.includes('too_quiet')
          ? 'too_quiet'
          : acousticSummary.flags.includes('clipped_audio')
            ? 'clipped'
            : modelOut.audioQuality;

  const isUnassessable =
    !modelOut.assessable ||
    audioQuality === 'silence' ||
    audioQuality === 'noisy' ||
    audioQuality === 'too_quiet' ||
    audioQuality === 'clipped' ||
    audioQuality === 'unclear' ||
    issues.has('silence') ||
    issues.has('unclear_audio') ||
    (issues.has('background_noise') && (!modelOut.wordMatched || modelOut.transcriptionConfidence < 50));

  if (isUnassessable) {
    return buildUnassessableResult(
      blueprint,
      audioQuality === 'clear' ? 'unclear' : audioQuality,
      Array.from(issues),
      acousticSummary,
      usedReferenceAudio,
      'unassessable',
    );
  }

  // Cross-check narrow phonetic transcription for defects (e.g., "gajaaaḥ", "gajāḥ", "gaja", "gajaha")
  if (modelOut.wordMatched) {
    const narrowDefects = inspectNarrowPhoneticForDefects(modelOut.phoneticHeard, blueprint);
    for (const d of narrowDefects) issues.add(d);
  } else {
    issues.add('wrong_word');
  }

  // Map visarga / anusvara / conjunct statuses directly into issue codes
  if (blueprint.hasVisarga) {
    if (modelOut.visargaStatus === 'missing') issues.add('missing_visarga');
    else if (modelOut.visargaStatus === 'extra_vowel') issues.add('extra_vowel_after_visarga');
    else if (modelOut.visargaStatus === 'distorted') issues.add('distorted_visarga');
  }
  if (blueprint.hasAnusvara) {
    if (modelOut.anusvaraStatus === 'missing') issues.add('missing_anusvara');
    else if (modelOut.anusvaraStatus === 'distorted') issues.add('distorted_anusvara');
  }
  if (blueprint.hasConjunct) {
    if (modelOut.conjunctStatus === 'simplified' || modelOut.conjunctStatus === 'extra_vowel') {
      issues.add('conjunct_error');
    }
  }

  // Clamp individual dimension scores and enforce consistency with detected issues
  let consonantScore = clampScore(modelOut.consonantArticulationScore);
  let vowelIdScore = clampScore(modelOut.vowelIdentityScore);
  let vowelLenScore = clampScore(modelOut.vowelLengthScore);
  let sylDurScore = clampScore(modelOut.syllableDurationScore);
  let sylBoundScore = clampScore(modelOut.syllableBoundariesScore);
  let visargaScore = blueprint.hasVisarga ? clampScore(modelOut.visargaScore) : -1;
  let anusvaraScore = blueprint.hasAnusvara ? clampScore(modelOut.anusvaraScore) : -1;
  let conjunctScore = blueprint.hasConjunct ? clampScore(modelOut.conjunctScore) : -1;
  let timingScore = clampScore(modelOut.timingAndStressScore);

  // Enforce dimension caps when specific defects exist
  if (issues.has('wrong_word')) {
    consonantScore = Math.min(consonantScore, 25);
    vowelIdScore = Math.min(vowelIdScore, 25);
    vowelLenScore = Math.min(vowelLenScore, 30);
  }
  if (issues.has('prolonged_vowel') || issues.has('wrong_vowel_length_long_for_short')) {
    vowelLenScore = Math.min(vowelLenScore, 38);
    sylDurScore = Math.min(sylDurScore, 45);
    timingScore = Math.min(timingScore, 55);
  }
  if (issues.has('wrong_vowel_length_short_for_long')) {
    vowelLenScore = Math.min(vowelLenScore, 45);
    sylDurScore = Math.min(sylDurScore, 52);
  }
  if (blueprint.hasVisarga && issues.has('missing_visarga')) {
    visargaScore = Math.min(visargaScore, 20);
  }
  if (blueprint.hasVisarga && issues.has('extra_vowel_after_visarga')) {
    visargaScore = Math.min(visargaScore, 25);
    sylBoundScore = Math.min(sylBoundScore, 42);
  }
  if (blueprint.hasVisarga && issues.has('distorted_visarga')) {
    visargaScore = Math.min(visargaScore, 52);
  }
  if (blueprint.hasAnusvara && (issues.has('missing_anusvara') || issues.has('distorted_anusvara'))) {
    anusvaraScore = Math.min(anusvaraScore, 35);
  }
  if (blueprint.hasConjunct && issues.has('conjunct_error')) {
    conjunctScore = Math.min(conjunctScore, 40);
  }
  if (issues.has('consonant_error')) {
    consonantScore = Math.min(consonantScore, 48);
  }
  if (issues.has('extra_syllable') || issues.has('missing_syllable')) {
    sylBoundScore = Math.min(sylBoundScore, 45);
  }

  const dimensions: PronunciationDimensions = {
    consonantArticulation: {
      score: consonantScore,
      applicable: true,
      status: toDimensionStatus(consonantScore, true),
      detail: modelOut.consonantArticulationNote || 'Consonant clarity evaluated.',
    },
    vowelIdentity: {
      score: vowelIdScore,
      applicable: true,
      status: toDimensionStatus(vowelIdScore, true),
      detail: modelOut.vowelIdentityNote || 'Vowel sound identity evaluated.',
    },
    vowelLength: {
      score: vowelLenScore,
      applicable: true,
      status: toDimensionStatus(vowelLenScore, true),
      detail:
        issues.has('prolonged_vowel') || issues.has('wrong_vowel_length_long_for_short')
          ? 'Short (hrasva) vowel was held too long.'
          : issues.has('wrong_vowel_length_short_for_long')
            ? 'Long (dīrgha) vowel was cut too short.'
            : modelOut.vowelLengthNote || 'Hrasva vs dīrgha vowel length evaluated.',
    },
    syllableDuration: {
      score: sylDurScore,
      applicable: true,
      status: toDimensionStatus(sylDurScore, true),
      detail: modelOut.syllableDurationNote || 'Syllable timing evaluated.',
    },
    syllableBoundaries: {
      score: sylBoundScore,
      applicable: true,
      status: toDimensionStatus(sylBoundScore, true),
      detail: issues.has('extra_vowel_after_visarga')
        ? 'An extra full vowel was added after the visarga.'
        : modelOut.syllableBoundariesNote || 'Syllable boundaries evaluated.',
    },
    visargaPronunciation: {
      score: visargaScore,
      applicable: blueprint.hasVisarga,
      status: toDimensionStatus(visargaScore, blueprint.hasVisarga),
      detail: !blueprint.hasVisarga
        ? 'No visarga in this word.'
        : issues.has('missing_visarga')
          ? 'Visarga breath (ḥ) was missing.'
          : issues.has('extra_vowel_after_visarga')
            ? 'Added an extra full vowel after visarga instead of a soft breath.'
            : modelOut.visargaNote || 'Visarga breath evaluated.',
    },
    anusvaraPronunciation: {
      score: anusvaraScore,
      applicable: blueprint.hasAnusvara,
      status: toDimensionStatus(anusvaraScore, blueprint.hasAnusvara),
      detail: !blueprint.hasAnusvara
        ? 'No anusvāra in this word.'
        : modelOut.anusvaraNote || 'Anusvāra resonance evaluated.',
    },
    conjunctConsonants: {
      score: conjunctScore,
      applicable: blueprint.hasConjunct,
      status: toDimensionStatus(conjunctScore, blueprint.hasConjunct),
      detail: !blueprint.hasConjunct
        ? 'No conjunct consonant in this word.'
        : modelOut.conjunctNote || 'Conjunct consonant blend evaluated.',
    },
    timingAndStress: {
      score: timingScore,
      applicable: true,
      status: toDimensionStatus(timingScore, true),
      detail: modelOut.timingAndStressNote || 'Natural Sanskrit cadence evaluated.',
    },
  };

  // Weighted pronunciation accuracy score (strictly phonetic — NEVER transcription alone)
  const weightedParts: Array<{ score: number; weight: number }> = [
    { score: consonantScore, weight: 0.2 },
    { score: vowelIdScore, weight: 0.14 },
    { score: vowelLenScore, weight: 0.22 },
    { score: sylDurScore, weight: 0.1 },
    { score: sylBoundScore, weight: 0.1 },
    { score: timingScore, weight: 0.08 },
  ];
  if (blueprint.hasVisarga) weightedParts.push({ score: visargaScore, weight: 0.16 });
  if (blueprint.hasAnusvara) weightedParts.push({ score: anusvaraScore, weight: 0.12 });
  if (blueprint.hasConjunct) weightedParts.push({ score: conjunctScore, weight: 0.12 });

  const totalWeight = weightedParts.reduce((sum, p) => sum + p.weight, 0);
  let finalScore = Math.round(
    weightedParts.reduce((sum, p) => sum + p.score * p.weight, 0) / Math.max(0.01, totalWeight),
  );

  // Hard policy caps so defective pronunciations NEVER pass or score 100%
  const issueList = Array.from(issues);
  const hasBlockingIssue = issueList.some((code) => BLOCKING_PHONETIC_ISSUES.has(code));

  if (issues.has('wrong_word')) {
    finalScore = Math.min(finalScore, 24);
  }
  if (issues.has('extra_vowel_after_visarga')) {
    finalScore = Math.min(finalScore, 60);
  }
  if (issues.has('prolonged_vowel') || issues.has('wrong_vowel_length_long_for_short')) {
    finalScore = Math.min(finalScore, 62);
  }
  if (issues.has('wrong_vowel_length_short_for_long')) {
    finalScore = Math.min(finalScore, 65);
  }
  if (issues.has('missing_visarga')) {
    finalScore = Math.min(finalScore, 64);
  }
  if (issues.has('distorted_visarga')) {
    finalScore = Math.min(finalScore, 70);
  }
  if (issues.has('missing_anusvara') || issues.has('distorted_anusvara')) {
    finalScore = Math.min(finalScore, 65);
  }
  if (issues.has('consonant_error') || issues.has('conjunct_error') || issues.has('vowel_quality_error')) {
    finalScore = Math.min(finalScore, 64);
  }
  if (issues.has('extra_syllable') || issues.has('missing_syllable')) {
    finalScore = Math.min(finalScore, 62);
  }

  // Strictly prohibit automatic 100%: require spotless across every applicable dimension + zero issues
  const allApplicableDims = Object.values(dimensions).filter((d) => d.applicable);
  const minApplicableDim = allApplicableDims.reduce((min, d) => Math.min(min, d.score), 100);
  const qualifiesForPerfect100 =
    modelOut.wordMatched &&
    audioQuality === 'clear' &&
    issueList.length === 0 &&
    acousticSummary.flags.length === 0 &&
    minApplicableDim >= 96;

  if (!qualifiesForPerfect100 && finalScore >= 98) {
    finalScore = hasBlockingIssue ? Math.min(finalScore, 64) : 95;
  }

  // Mastery & pass gate: NEVER pass with blocking phonetic errors or below 82%
  const passed =
    modelOut.wordMatched &&
    !hasBlockingIssue &&
    finalScore >= 82 &&
    vowelLenScore >= 72 &&
    consonantScore >= 72 &&
    (!blueprint.hasVisarga || visargaScore >= 72) &&
    (!blueprint.hasAnusvara || anusvaraScore >= 72) &&
    (!blueprint.hasConjunct || conjunctScore >= 72);

  if (!passed && finalScore >= 82) {
    finalScore = 76;
  }

  const mastered = passed;

  // Build per-syllable assessments aligned with blueprint
  const syllableAssessments: SyllableAssessment[] = blueprint.syllables.map((syl, idx) => {
    const modelSyl = modelOut.syllableFeedback?.[idx];
    let status: SyllableAssessment['status'] = modelSyl?.status ?? (passed ? 'correct' : 'needs_work');
    let note = modelSyl?.note?.trim() || syl.guidanceCue;

    if (issues.has('wrong_word')) {
      status = 'incorrect';
      note = `Expected "${syl.iast}"`;
    } else if (syl.hasVisarga && (issues.has('missing_visarga') || issues.has('extra_vowel_after_visarga'))) {
      status = 'incorrect';
      note = issues.has('missing_visarga')
        ? 'Visarga breath (ḥ) was missing'
        : 'Extra vowel added after visarga — end with a soft breath';
    } else if (
      syl.vowelLength === 'hrasva' &&
      (issues.has('prolonged_vowel') || issues.has('wrong_vowel_length_long_for_short')) &&
      (idx === blueprint.syllables.length - 1 || blueprint.allVowelsShort)
    ) {
      if (status === 'correct' && idx === blueprint.syllables.length - 1) {
        status = 'incorrect';
        note = 'Short vowel held too long — keep it crisp (1 beat)';
      }
    }

    return {
      syllable: syl.devanagari,
      expectedIast: syl.iast,
      vowelLength: syl.vowelLength,
      status,
      note,
    };
  });

  const { feedback, tip } = buildChildFriendlyFeedback(
    issueList,
    blueprint,
    finalScore,
    passed,
    modelOut.childFeedback,
    modelOut.childTip,
  );

  return {
    assessable: true,
    audioQuality,
    wordMatched: modelOut.wordMatched,
    heardText: modelOut.transcriptionText?.trim() || '',
    phoneticHeard: modelOut.phoneticHeard?.trim() || '',
    transcriptionConfidence: clampScore(modelOut.transcriptionConfidence),
    score: clampScore(finalScore),
    passed,
    mastered,
    feedback,
    tip,
    issues: issueList,
    dimensions,
    syllableAssessments,
    acousticSummary,
    usedReferenceAudio,
    assessmentMode: 'audio-phonetic-hybrid',
  };
}

function createAssessmentGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildExaminerPrompt(
  blueprint: SanskritPhoneticBlueprint,
  acousticSummary: AcousticAnalysisSummary,
  targetEnglish: string | undefined,
  hasReferenceAudio: boolean,
): string {
  const syllableLines = blueprint.syllables
    .map(
      (s, idx) =>
        `  ${idx + 1}. ${s.devanagari} (IAST: ${s.iast}) — vowel="${s.vowel || 'none'}" (${s.vowelLength}, ${s.expectedMatras} mātrās)${s.isConjunct ? `, conjunct=[${s.onsetConsonants.join('+')}]` : ''}${s.hasAnusvara ? ', HAS ANUSVĀRA (ṁ)' : ''}${s.hasVisarga ? ', HAS VISARGA (ḥ: soft unvoiced breath, NOT an extra full vowel)' : ''}${s.hasFinalHalanta ? ', HAS FINAL HALANTA CONSONANT' : ''}`,
    )
    .join('\n');

  const acousticBlock = acousticSummary.analyzed
    ? `OBJECTIVE WAV ACOUSTIC MEASUREMENTS OF LEARNER RECORDING:
- Active speech duration: ${acousticSummary.speechDurationMs} ms${acousticSummary.referenceDurationMs ? ` (Reference teacher audio duration: ${acousticSummary.referenceDurationMs} ms)` : ''}
- Voiced syllable nuclei detected: ${acousticSummary.voicedSyllableCount} (Expected Sanskrit syllables: ${acousticSummary.expectedSyllableCount})
- Individual voiced syllable durations (ms): [${acousticSummary.syllableDurationsMs.join(', ')}]
- Longest-to-shortest syllable duration ratio: ${acousticSummary.maxToMinSyllableRatio}x
- Trailing unvoiced breath (visarga) duration after final vowel: ${acousticSummary.trailingBreathMs} ms
- Voicing resumed after trailing breath (extra vowel after visarga indicator): ${acousticSummary.hasPostBreathVoicing ? 'YES' : 'NO'}
- Estimated SNR: ${acousticSummary.snrDb} dB, Peak amplitude: ${acousticSummary.peakAmplitude}, Acoustic flags: [${acousticSummary.flags.join(', ') || 'none'}]`
    : 'OBJECTIVE WAV ACOUSTIC MEASUREMENTS: Compressed audio received (evaluate timing, vowel length, visarga breath, and background noise directly from the raw audio waveform).';

  return `You are a strict Classical Sanskrit Śikṣā Pronunciation Examiner evaluating a child's audio recording.
${hasReferenceAudio ? 'Audio #1 is the APPROVED REFERENCE PRONUNCIATION (teacher voice). Audio #2 is the LEARNER RECORDING to grade against Audio #1 and Classical Sanskrit phonetics.' : 'The attached audio is the LEARNER RECORDING to grade against Classical Sanskrit phonetics.'}

TARGET SANSKRIT WORD:
- Devanagari: ${blueprint.devanagari}
- IAST: ${blueprint.iast}${targetEnglish ? `\n- Meaning: ${targetEnglish}` : ''}
- Expected Syllables (${blueprint.expectedSyllableCount}, total ${blueprint.totalMatras} mātrās):
${syllableLines}
- Summary rules: ${blueprint.summaryCue}

${acousticBlock}

CRITICAL GRADING RULES (NEVER VIOLATE):
1. NEVER award high scores just because you can recognize which word the learner tried to say! Transcription match ≠ pronunciation accuracy.
2. Listen closely to ACTUAL vowel duration (hrasva = short 1 beat vs dīrgha = long 2 beats).
   - Example for गजः (gajaḥ): BOTH "ga" and "ja" have SHORT (hrasva) "a".
   - If the learner drags or lengthens a short vowel (e.g. "gajaaaḥ" or "gajāḥ" with long ā), you MUST mark "prolonged_vowel" or "wrong_vowel_length_long_for_short" and score vowelLength <= 40!
   - If the learner cuts a long (dīrgha) vowel short (e.g. "suryaḥ" instead of "sūryaḥ", "mayuraḥ" instead of "mayūraḥ", "nadi" instead of "nadī"), mark "wrong_vowel_length_short_for_long" and score vowelLength <= 45!
3. Listen closely to VISARGA (ः):
   - A proper visarga after "ja" in गजः (gajaḥ) is a crisp, light unvoiced breath release (jaḥ), with at most a faint whispered echo — NEVER a full stressed extra syllable.
   - If the learner omits the visarga completely (e.g. says "gaja"), set visargaStatus="missing", include "missing_visarga", and score visargaScore <= 20!
   - If the learner pronounces an artificial extra full voiced syllable after the visarga (e.g. 3 clear voiced syllables "ga-ja-ha" / "gajaha"), set visargaStatus="extra_vowel", include "extra_vowel_after_visarga", and score visargaScore <= 25 and syllableBoundariesScore <= 45!
4. Listen closely to ANUSVĀRA (ं), CONJUNCT CONSONANTS (like र्य, न्द्र, म्र, स्त, क्ष), and CONSONANT ARTICULATION (aspirated vs unaspirated, dental vs retroflex).
5. If the learner speaks an UNRELATED or WRONG word, set wordMatched=false, include "wrong_word", and keep pronunciation scores <= 25.
6. If the recording is silence, heavy background noise, unintelligible, or too unclear to reliably judge vowel length and consonants, set assessable=false and set audioQuality to "silence", "noisy", "too_quiet", "clipped", or "unclear".
7. In "phoneticHeard", write a NARROW phonetic spelling of what the learner ACTUALLY produced (for example: "gajaḥ", "gajaaaḥ", "gajāḥ", "gaja", "gajaha", "kamalam"), NOT the corrected dictionary spelling!
8. Reserve scores of 96–100 strictly for genuinely clean, accurate, natural pronunciations with ZERO defects. Never give automatic 100%.
9. Write warm, encouraging, child-friendly feedback (1 short sentence) in childFeedback and a concrete tip in childTip.`;
}

const ASSESSMENT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    assessable: { type: Type.BOOLEAN },
    audioQuality: {
      type: Type.STRING,
      enum: ['clear', 'noisy', 'too_quiet', 'clipped', 'silence', 'unclear'],
    },
    wordMatched: { type: Type.BOOLEAN },
    transcriptionText: { type: Type.STRING },
    transcriptionConfidence: { type: Type.INTEGER },
    phoneticHeard: { type: Type.STRING },
    consonantArticulationScore: { type: Type.INTEGER },
    consonantArticulationNote: { type: Type.STRING },
    vowelIdentityScore: { type: Type.INTEGER },
    vowelIdentityNote: { type: Type.STRING },
    vowelLengthScore: { type: Type.INTEGER },
    vowelLengthNote: { type: Type.STRING },
    syllableDurationScore: { type: Type.INTEGER },
    syllableDurationNote: { type: Type.STRING },
    syllableBoundariesScore: { type: Type.INTEGER },
    syllableBoundariesNote: { type: Type.STRING },
    visargaStatus: {
      type: Type.STRING,
      enum: ['correct', 'missing', 'extra_vowel', 'distorted', 'not_applicable'],
    },
    visargaScore: { type: Type.INTEGER },
    visargaNote: { type: Type.STRING },
    anusvaraStatus: {
      type: Type.STRING,
      enum: ['correct', 'missing', 'distorted', 'not_applicable'],
    },
    anusvaraScore: { type: Type.INTEGER },
    anusvaraNote: { type: Type.STRING },
    conjunctStatus: {
      type: Type.STRING,
      enum: ['correct', 'simplified', 'extra_vowel', 'not_applicable'],
    },
    conjunctScore: { type: Type.INTEGER },
    conjunctNote: { type: Type.STRING },
    timingAndStressScore: { type: Type.INTEGER },
    timingAndStressNote: { type: Type.STRING },
    detectedIssues: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    syllableFeedback: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          syllable: { type: Type.STRING },
          status: { type: Type.STRING, enum: ['correct', 'needs_work', 'incorrect'] },
          note: { type: Type.STRING },
        },
        required: ['syllable', 'status', 'note'],
      },
    },
    childFeedback: { type: Type.STRING },
    childTip: { type: Type.STRING },
  },
  required: [
    'assessable',
    'audioQuality',
    'wordMatched',
    'transcriptionText',
    'transcriptionConfidence',
    'phoneticHeard',
    'consonantArticulationScore',
    'consonantArticulationNote',
    'vowelIdentityScore',
    'vowelIdentityNote',
    'vowelLengthScore',
    'vowelLengthNote',
    'syllableDurationScore',
    'syllableDurationNote',
    'syllableBoundariesScore',
    'syllableBoundariesNote',
    'visargaStatus',
    'visargaScore',
    'visargaNote',
    'anusvaraStatus',
    'anusvaraScore',
    'anusvaraNote',
    'conjunctStatus',
    'conjunctScore',
    'conjunctNote',
    'timingAndStressScore',
    'timingAndStressNote',
    'detectedIssues',
    'syllableFeedback',
    'childFeedback',
    'childTip',
  ],
};

/**
 * Full end-to-end Sanskrit pronunciation assessment pipeline.
 */
export async function assessSanskritPronunciation(
  input: AssessPronunciationInput,
): Promise<PronunciationAssessmentResult> {
  const blueprint = buildSanskritPhoneticBlueprint(input.targetDevanagari, input.targetIast);
  const isWav = input.mimeType === 'audio/wav' || input.mimeType === 'audio/x-wav';
  const refBuffer = input.referenceAudio?.buffer ?? null;
  const usedReferenceAudio = Boolean(refBuffer && refBuffer.length > 64);

  // Stage 1: Deterministic Acoustic DSP analysis on WAV audio
  const acousticSummary: AcousticAnalysisSummary = isWav
    ? evaluateLearnerWavAcoustics(input.audioBuffer, blueprint, refBuffer)
    : {
        analyzed: false,
        speechDurationMs: 0,
        referenceDurationMs: null,
        voicedSyllableCount: 0,
        expectedSyllableCount: blueprint.expectedSyllableCount,
        syllableDurationsMs: [],
        maxToMinSyllableRatio: 1,
        trailingBreathMs: 0,
        hasPostBreathVoicing: false,
        snrDb: 0,
        peakAmplitude: 0,
        clippingRatio: 0,
        flags: [],
      };

  // Hard acoustic rejection for silence, extreme background noise with no speech, or severely clipped audio
  if (acousticSummary.analyzed) {
    if (acousticSummary.flags.includes('silence')) {
      return buildUnassessableResult(
        blueprint,
        'silence',
        acousticSummary.flags,
        acousticSummary,
        usedReferenceAudio,
        'acoustic-rejected',
      );
    }
    if (acousticSummary.flags.includes('too_quiet')) {
      return buildUnassessableResult(
        blueprint,
        'too_quiet',
        acousticSummary.flags,
        acousticSummary,
        usedReferenceAudio,
        'acoustic-rejected',
      );
    }
    if (
      acousticSummary.flags.includes('background_noise') &&
      acousticSummary.voicedSyllableCount === 0
    ) {
      return buildUnassessableResult(
        blueprint,
        'noisy',
        acousticSummary.flags,
        acousticSummary,
        usedReferenceAudio,
        'acoustic-rejected',
      );
    }
    if (
      acousticSummary.flags.includes('unclear_audio') &&
      acousticSummary.voicedSyllableCount === 0
    ) {
      return buildUnassessableResult(
        blueprint,
        'unclear',
        acousticSummary.flags,
        acousticSummary,
        usedReferenceAudio,
        'acoustic-rejected',
      );
    }
  }

  // Stage 2: Native Multimodal Audio Phonetic Analysis via Gemini
  const ai = createAssessmentGeminiClient();
  if (!ai) {
    throw new Error('Pronunciation assessment service is currently unavailable.');
  }

  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (usedReferenceAudio && input.referenceAudio) {
    parts.push({
      text: `AUDIO #1 — APPROVED REFERENCE PRONUNCIATION of ${blueprint.devanagari} (${blueprint.iast}):`,
    });
    parts.push({
      inlineData: {
        mimeType: input.referenceAudio.mimeType,
        data: input.referenceAudio.buffer.toString('base64'),
      },
    });
  }

  parts.push({
    text: usedReferenceAudio
      ? `AUDIO #2 — LEARNER RECORDING to evaluate strictly against Classical Sanskrit phonetics and Audio #1:`
      : `LEARNER RECORDING to evaluate strictly against Classical Sanskrit phonetics:`,
  });
  parts.push({
    inlineData: {
      mimeType: input.mimeType === 'audio/x-wav' ? 'audio/wav' : input.mimeType,
      data: input.audioBuffer.toString('base64'),
    },
  });
  parts.push({
    text: buildExaminerPrompt(blueprint, acousticSummary, input.targetEnglish, usedReferenceAudio),
  });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [{ role: 'user', parts }],
    config: {
      systemInstruction:
        'You are a strict Classical Sanskrit Śikṣā phonetics examiner for children. You judge ACTUAL acoustic pronunciation (hrasva vs dīrgha vowel length, visarga breath vs extra vowel, anusvāra, conjuncts, consonant articulation, syllable boundaries, timing). Never equate lexical word recognition with correct pronunciation.',
      responseMimeType: 'application/json',
      responseSchema: ASSESSMENT_RESPONSE_SCHEMA,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
    },
  });

  const rawJson = (response.text ?? '').trim();
  if (!rawJson) {
    return buildUnassessableResult(
      blueprint,
      'unclear',
      ['unclear_audio'],
      acousticSummary,
      usedReferenceAudio,
      'unassessable',
    );
  }

  let parsed: RawModelPhoneticOutput;
  try {
    parsed = JSON.parse(rawJson) as RawModelPhoneticOutput;
  } catch {
    return buildUnassessableResult(
      blueprint,
      'unclear',
      ['unclear_audio'],
      acousticSummary,
      usedReferenceAudio,
      'unassessable',
    );
  }

  // Stage 3: Fuse multimodal phonetic judgment with deterministic acoustic DSP & guardrails
  return fusePronunciationAssessment(parsed, blueprint, acousticSummary, usedReferenceAudio);
}
