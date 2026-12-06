/**
 * Deterministic Classical Sanskrit (Śikṣā) Phonetic Blueprint Parser
 *
 * Parses any Devanagari Sanskrit word into syllables, consonants, conjunct clusters,
 * exact vowel lengths (hrasva = 1 mātrā vs dīrgha = 2 mātrās), anusvāra, visarga,
 * and final halanta markers. Used both by the server-side pronunciation assessment
 * engine and by the frontend Pronunciation Studio guide.
 */

export type VowelLengthKind = 'hrasva' | 'dirgha' | 'none';

export type PronunciationIssueCode =
  | 'prolonged_vowel'
  | 'wrong_vowel_length_long_for_short'
  | 'wrong_vowel_length_short_for_long'
  | 'missing_visarga'
  | 'extra_vowel_after_visarga'
  | 'distorted_visarga'
  | 'missing_anusvara'
  | 'distorted_anusvara'
  | 'consonant_error'
  | 'conjunct_error'
  | 'vowel_quality_error'
  | 'extra_syllable'
  | 'missing_syllable'
  | 'syllable_boundary_error'
  | 'timing_stress_error'
  | 'wrong_word'
  | 'background_noise'
  | 'too_quiet'
  | 'silence'
  | 'clipped_audio'
  | 'unclear_audio';

export type AudioQualityStatus =
  | 'clear'
  | 'noisy'
  | 'too_quiet'
  | 'clipped'
  | 'silence'
  | 'unclear';

export interface SanskritSyllableSpec {
  index: number;
  devanagari: string;
  iast: string;
  onsetConsonants: string[];
  isConjunct: boolean;
  vowel: string;
  vowelLength: VowelLengthKind;
  hasAnusvara: boolean;
  hasVisarga: boolean;
  hasFinalHalanta: boolean;
  expectedMatras: number;
  guidanceCue: string;
}

export interface SanskritPhoneticBlueprint {
  devanagari: string;
  iast: string;
  syllables: SanskritSyllableSpec[];
  expectedSyllableCount: number;
  totalMatras: number;
  hasVisarga: boolean;
  endsWithVisarga: boolean;
  hasAnusvara: boolean;
  hasConjunct: boolean;
  hasShortVowel: boolean;
  hasLongVowel: boolean;
  allVowelsShort: boolean;
  shortSyllableIndices: number[];
  longSyllableIndices: number[];
  summaryCue: string;
}

export interface DimensionScore {
  score: number; // 0-100, or -1 if not applicable
  applicable: boolean;
  status: 'correct' | 'needs_work' | 'incorrect' | 'not_applicable';
  detail: string;
}

export interface PronunciationDimensions {
  consonantArticulation: DimensionScore;
  vowelIdentity: DimensionScore;
  vowelLength: DimensionScore;
  syllableDuration: DimensionScore;
  syllableBoundaries: DimensionScore;
  visargaPronunciation: DimensionScore;
  anusvaraPronunciation: DimensionScore;
  conjunctConsonants: DimensionScore;
  timingAndStress: DimensionScore;
}

export interface SyllableAssessment {
  syllable: string;
  expectedIast: string;
  vowelLength: VowelLengthKind;
  status: 'correct' | 'needs_work' | 'incorrect';
  note: string;
}

export interface AcousticAnalysisSummary {
  analyzed: boolean;
  speechDurationMs: number;
  referenceDurationMs: number | null;
  voicedSyllableCount: number;
  expectedSyllableCount: number;
  syllableDurationsMs: number[];
  maxToMinSyllableRatio: number;
  trailingBreathMs: number;
  hasPostBreathVoicing: boolean;
  snrDb: number;
  peakAmplitude: number;
  clippingRatio: number;
  flags: PronunciationIssueCode[];
}

export interface PronunciationAssessmentResult {
  assessable: boolean;
  audioQuality: AudioQualityStatus;
  wordMatched: boolean;
  heardText: string;
  phoneticHeard: string;
  transcriptionConfidence: number; // 0-100: how confident recognizer is about the lexical word
  score: number; // 0-100: actual pronunciation accuracy (strictly separate from transcriptionConfidence)
  passed: boolean;
  mastered: boolean;
  feedback: string;
  tip: string;
  issues: PronunciationIssueCode[];
  dimensions: PronunciationDimensions;
  syllableAssessments: SyllableAssessment[];
  acousticSummary: AcousticAnalysisSummary;
  usedReferenceAudio: boolean;
  assessmentMode: 'audio-phonetic-hybrid' | 'acoustic-rejected' | 'unassessable';
}

const INDEPENDENT_VOWELS: Record<string, { iast: string; length: VowelLengthKind }> = {
  'अ': { iast: 'a', length: 'hrasva' },
  'आ': { iast: 'ā', length: 'dirgha' },
  'इ': { iast: 'i', length: 'hrasva' },
  'ई': { iast: 'ī', length: 'dirgha' },
  'उ': { iast: 'u', length: 'hrasva' },
  'ऊ': { iast: 'ū', length: 'dirgha' },
  'ऋ': { iast: 'ṛ', length: 'hrasva' },
  'ॠ': { iast: 'ṝ', length: 'dirgha' },
  'ऌ': { iast: 'ḷ', length: 'hrasva' },
  'ॡ': { iast: 'ḹ', length: 'dirgha' },
  'ए': { iast: 'e', length: 'dirgha' },
  'ऐ': { iast: 'ai', length: 'dirgha' },
  'ओ': { iast: 'o', length: 'dirgha' },
  'औ': { iast: 'au', length: 'dirgha' },
};

const MATRAS: Record<string, { iast: string; length: VowelLengthKind }> = {
  'ा': { iast: 'ā', length: 'dirgha' },
  'ि': { iast: 'i', length: 'hrasva' },
  'ी': { iast: 'ī', length: 'dirgha' },
  'ु': { iast: 'u', length: 'hrasva' },
  'ू': { iast: 'ū', length: 'dirgha' },
  'ृ': { iast: 'ṛ', length: 'hrasva' },
  'ॄ': { iast: 'ṝ', length: 'dirgha' },
  'ॢ': { iast: 'ḷ', length: 'hrasva' },
  'ॣ': { iast: 'ḹ', length: 'dirgha' },
  'े': { iast: 'e', length: 'dirgha' },
  'ै': { iast: 'ai', length: 'dirgha' },
  'ो': { iast: 'o', length: 'dirgha' },
  'ौ': { iast: 'au', length: 'dirgha' },
};

const CONSONANTS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ṅ',
  'च': 'c', 'छ': 'ch', 'ज': 'j', 'झ': 'jh', 'ञ': 'ñ',
  'ट': 'ṭ', 'ठ': 'ṭh', 'ड': 'ḍ', 'ढ': 'ḍh', 'ण': 'ṇ',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'ḷ', 'व': 'v',
  'श': 'ś', 'ष': 'ṣ', 'स': 's', 'ह': 'h',
};

const HALANTA = '्';
const NUKTA = '़';
const ANUSVARA = 'ं';
const CHANDRABINDU = 'ँ';
const VISARGA = 'ः';

function buildSyllableCue(spec: Omit<SanskritSyllableSpec, 'guidanceCue'>): string {
  const parts: string[] = [];
  if (spec.isConjunct) {
    parts.push(`blend ${spec.onsetConsonants.join('+')} crisply`);
  }
  if (spec.vowelLength === 'hrasva') {
    parts.push(`short "${spec.vowel}" (1 beat)`);
  } else if (spec.vowelLength === 'dirgha') {
    parts.push(`long "${spec.vowel}" (2 beats)`);
  }
  if (spec.hasAnusvara) {
    parts.push('gentle nasal hum (ṁ)');
  }
  if (spec.hasVisarga) {
    parts.push('soft visarga breath (ḥ), no extra full vowel');
  }
  if (spec.hasFinalHalanta) {
    parts.push('clean consonant ending');
  }
  return parts.join(', ') || 'speak cleanly';
}

/**
 * Parses a Devanagari Sanskrit word into a detailed Śikṣā phonetic blueprint.
 */
export function buildSanskritPhoneticBlueprint(
  devanagariInput: string,
  fallbackIast?: string,
): SanskritPhoneticBlueprint {
  const cleaned = devanagariInput
    .normalize('NFC')
    .replace(/[।॥,!?.()"'‘’“”]/g, '')
    .trim();

  const chars = Array.from(cleaned);
  const syllables: SanskritSyllableSpec[] = [];
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Independent vowel syllable (e.g., आ in आम्रम्, उ in उत्तमम्)
    if (ch in INDEPENDENT_VOWELS) {
      const v = INDEPENDENT_VOWELS[ch];
      let dev = ch;
      let iast = v.iast;
      let hasAnusvara = false;
      let hasVisarga = false;
      i++;

      while (
        i < chars.length &&
        (chars[i] === ANUSVARA || chars[i] === CHANDRABINDU || chars[i] === VISARGA)
      ) {
        if (chars[i] === ANUSVARA || chars[i] === CHANDRABINDU) {
          hasAnusvara = true;
          iast += 'ṁ';
        } else if (chars[i] === VISARGA) {
          hasVisarga = true;
          iast += 'ḥ';
        }
        dev += chars[i];
        i++;
      }

      const expectedMatras =
        (v.length === 'dirgha' ? 2 : 1) +
        (hasAnusvara ? 0.5 : 0) +
        (hasVisarga ? 0.5 : 0);

      const baseSpec = {
        index: syllables.length,
        devanagari: dev,
        iast,
        onsetConsonants: [],
        isConjunct: false,
        vowel: v.iast,
        vowelLength: v.length,
        hasAnusvara,
        hasVisarga,
        hasFinalHalanta: false,
        expectedMatras,
      };
      syllables.push({ ...baseSpec, guidanceCue: buildSyllableCue(baseSpec) });
      continue;
    }

    // Consonant (or conjunct cluster) syllable
    if (ch in CONSONANTS) {
      let dev = '';
      const onsetConsonants: string[] = [];
      let hasFinalHalanta = false;

      // Consume conjunct chain: C + ् + C ...
      while (i < chars.length && chars[i] in CONSONANTS) {
        const cChar = chars[i];
        let cIast = CONSONANTS[cChar];
        dev += cChar;
        i++;

        if (i < chars.length && chars[i] === NUKTA) {
          dev += chars[i];
          i++;
        }
        onsetConsonants.push(cIast);

        if (i < chars.length && chars[i] === HALANTA) {
          dev += HALANTA;
          i++;
          // If followed by another consonant, continue conjunct cluster
          if (i < chars.length && chars[i] in CONSONANTS) {
            continue;
          }
          // Otherwise this is a word-final or coda halanta consonant (e.g., म् in कमलम्)
          hasFinalHalanta = true;
          break;
        }
        break;
      }

      // If this is a pure coda halanta consonant (like म् at the end of कमलम्),
      // attach it to the previous syllable so syllable count stays accurate!
      if (hasFinalHalanta && syllables.length > 0 && onsetConsonants.length === 1) {
        const prev = syllables[syllables.length - 1];
        prev.devanagari += dev;
        prev.iast += onsetConsonants[0];
        prev.hasFinalHalanta = true;
        prev.expectedMatras = Number((prev.expectedMatras + 0.4).toFixed(2));
        prev.guidanceCue = buildSyllableCue(prev);
        continue;
      }

      let vowel = hasFinalHalanta ? '' : 'a';
      let vowelLength: VowelLengthKind = hasFinalHalanta ? 'none' : 'hrasva';

      if (!hasFinalHalanta && i < chars.length && chars[i] in MATRAS) {
        const matra = MATRAS[chars[i]];
        vowel = matra.iast;
        vowelLength = matra.length;
        dev += chars[i];
        i++;
      }

      let hasAnusvara = false;
      let hasVisarga = false;
      while (
        i < chars.length &&
        (chars[i] === ANUSVARA || chars[i] === CHANDRABINDU || chars[i] === VISARGA)
      ) {
        if (chars[i] === ANUSVARA || chars[i] === CHANDRABINDU) {
          hasAnusvara = true;
        } else if (chars[i] === VISARGA) {
          hasVisarga = true;
        }
        dev += chars[i];
        i++;
      }

      const iast =
        onsetConsonants.join('') +
        vowel +
        (hasAnusvara ? 'ṁ' : '') +
        (hasVisarga ? 'ḥ' : '');

      const isConjunct = onsetConsonants.length > 1;
      const expectedMatras = Number(
        (
          (vowelLength === 'dirgha' ? 2 : vowelLength === 'hrasva' ? 1 : 0.4) +
          (isConjunct ? 0.35 : 0) +
          (hasAnusvara ? 0.5 : 0) +
          (hasVisarga ? 0.5 : 0)
        ).toFixed(2),
      );

      const baseSpec = {
        index: syllables.length,
        devanagari: dev,
        iast,
        onsetConsonants,
        isConjunct,
        vowel,
        vowelLength,
        hasAnusvara,
        hasVisarga,
        hasFinalHalanta,
        expectedMatras,
      };
      syllables.push({ ...baseSpec, guidanceCue: buildSyllableCue(baseSpec) });
      continue;
    }

    // Skip any unrecognized character safely
    i++;
  }

  const totalMatras = Number(
    syllables.reduce((acc, s) => acc + s.expectedMatras, 0).toFixed(2),
  );
  const shortSyllableIndices = syllables
    .filter((s) => s.vowelLength === 'hrasva')
    .map((s) => s.index);
  const longSyllableIndices = syllables
    .filter((s) => s.vowelLength === 'dirgha')
    .map((s) => s.index);

  const hasVisarga = syllables.some((s) => s.hasVisarga);
  const endsWithVisarga = syllables.length > 0 && syllables[syllables.length - 1].hasVisarga;
  const hasAnusvara = syllables.some((s) => s.hasAnusvara);
  const hasConjunct = syllables.some((s) => s.isConjunct);
  const hasShortVowel = shortSyllableIndices.length > 0;
  const hasLongVowel = longSyllableIndices.length > 0;
  const allVowelsShort = hasShortVowel && !hasLongVowel;
  const computedIast = syllables.map((s) => s.iast).join('') || fallbackIast || cleaned;

  const cueParts: string[] = [];
  if (allVowelsShort) {
    cueParts.push('Keep every vowel crisp and short (hrasva)');
  } else if (hasLongVowel && hasShortVowel) {
    const longList = syllables
      .filter((s) => s.vowelLength === 'dirgha')
      .map((s) => s.iast)
      .join(', ');
    cueParts.push(`Hold long vowel(s) (${longList}) for 2 beats; keep other vowels short`);
  } else if (hasLongVowel) {
    cueParts.push('Hold long vowels steadily for 2 beats');
  }
  if (endsWithVisarga) {
    cueParts.push('finish with a gentle visarga breath (ḥ), not an extra full syllable');
  } else if (hasVisarga) {
    cueParts.push('pronounce the visarga (ḥ) with a soft breath');
  }
  if (hasAnusvara) {
    cueParts.push('let the anusvāra (ṁ) resonate gently through the nose');
  }
  if (hasConjunct) {
    cueParts.push('blend conjunct consonants cleanly without inserting an extra vowel');
  }

  return {
    devanagari: cleaned,
    iast: fallbackIast?.trim() || computedIast,
    syllables,
    expectedSyllableCount: syllables.length,
    totalMatras,
    hasVisarga,
    endsWithVisarga,
    hasAnusvara,
    hasConjunct,
    hasShortVowel,
    hasLongVowel,
    allVowelsShort,
    shortSyllableIndices,
    longSyllableIndices,
    summaryCue: cueParts.join(' · ') || 'Pronounce each syllable clearly and naturally.',
  };
}
