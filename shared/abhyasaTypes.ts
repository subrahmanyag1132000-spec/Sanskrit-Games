export type AbhyasaTopicId =
  | 'intro-names'
  | 'sah-kah'
  | 'saa-kaa'
  | 'tat-kim'
  | 'eshah-eshaa-etat'
  | 'akshara-1-2'
  | 'akshara-4-5';

export type AbhyasaSpatialMode =
  | 'distant'
  | 'nearby'
  | 'dialogue'
  | 'portrait'
  | 'letter-card'
  | 'video';

export type AbhyasaBackdropId =
  | 'garden'
  | 'courtyard'
  | 'schoolyard'
  | 'village'
  | 'riverside'
  | 'market'
  | 'park'
  | 'classroom';

export interface AbhyasaMediaRef {
  type: 'illustration' | 'image' | 'video';
  /** High-level visual mode (distant pointing, nearby presenting, two-person dialogue, portrait, letter card, video) */
  spatialMode?: AbhyasaSpatialMode;
  /** Unique visual subject ID rendered by AbhyasaVisualScene */
  subjectId?: string;
  /** Varied illustrated backdrop for distant/nearby/dialogue scenes */
  settingId?: AbhyasaBackdropId;
  /** Dialogue visual roles (for Topic 1 conversations) */
  speakerRole?: 'boy' | 'girl';
  addresseeRole?: 'boy' | 'girl';
  /** Dialogue pose: 'self-intro' | 'ask-male' | 'ask-female' | 'reply' */
  dialoguePose?: 'self-intro' | 'ask-male' | 'ask-female' | 'reply';
  /** Distinct visual badge/color seed for character appearance variation */
  characterVariant?: number;
  /** For Akṣarābhyāsa visual letter cards */
  letterGlyph?: string;
  /** Uploaded asset URL (/api/abhyasa/media/...) or verified HTTPS URL */
  url?: string;
  /** Poster thumbnail for video items */
  posterUrl?: string;
  /** Accessible alternative description */
  alt: string;
  /** Subtle animated storybook presentation toggle */
  animatedClip?: boolean;
}

export interface AbhyasaOption {
  id: string;
  /** Complete grammatically valid Sanskrit sentence shown beneath the option media */
  sentence: string;
  /** Optional IAST transliteration helper */
  iast?: string;
  /** Optional short English meaning shown in review/revision */
  englishHint?: string;
  /** Override spoken Sanskrit text if different from sentence */
  audioText?: string;
  /** Separate visual representation for this specific answer card */
  media: AbhyasaMediaRef;
}

export interface AbhyasaQuestion {
  id: string;
  order: number;
  questionSentence: string;
  questionIast?: string;
  instructionEn?: string;
  audioText?: string;
  questionMedia: AbhyasaMediaRef;
  options: [AbhyasaOption, AbhyasaOption, AbhyasaOption, AbhyasaOption];
  correctIndex: 0 | 1 | 2 | 3;
  grammarNote?: string;
  /** True only for clearly marked Akṣarābhyāsa preview templates awaiting Ayanam source content */
  isSampleTemplate?: boolean;
}

export interface AbhyasaExercise {
  id: AbhyasaTopicId;
  number: number;
  titleDevanagari: string;
  titleEnglish: string;
  subtitle: string;
  coverImageUrl: string;
  accentTheme: 'sky' | 'emerald' | 'rose' | 'amber' | 'violet' | 'teal' | 'orange';
  status: 'published' | 'draft';
  targetQuestionCount: 25;
  sourceNote?: string;
  questions: AbhyasaQuestion[];
  updatedAt: string;
}

export interface AbhyasaAssetItem {
  id: string;
  filename: string;
  url: string;
  mediaType: 'image' | 'video';
  mimeType: string;
  sizeBytes: number;
  label: string;
  uploadedAt: string;
}

export interface AbhyasaValidationIssue {
  severity: 'error' | 'warning';
  questionOrder?: number;
  message: string;
}

export interface AbhyasaValidationReport {
  validForPublish: boolean;
  questionCount: number;
  sampleCount: number;
  issues: AbhyasaValidationIssue[];
}

export interface AyanamImportEntry {
  letter: string;
  wordDevanagari: string;
  meaningEn?: string;
  sentenceDevanagari?: string;
  subjectId?: string;
  mediaUrl?: string;
}

const DVIVACHANA_PATTERNS = [
  /द्विवचन/,
  /\bतौ\b/,
  /\bएतौ\b/,
  /\bते\s+के\?/,
  /कौ\?/,
  /बालकौ/,
  /बालिके/,
  /पुस्तके/,
  /फले/,
  /पुष्पे/,
];

/**
 * Validates an external or local media URL strictly.
 * Allows internal `/api/abhyasa/media/...`, `/src/assets/images/...`, or safe public `https://` URLs.
 * Rejects `javascript:`, `data:`, `http:`, loopback, localhost, and RFC1918/link-local hosts.
 */
export function isSafeMediaUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1000) return false;

  if (
    trimmed.startsWith('/api/abhyasa/media/') ||
    trimmed.startsWith('/src/assets/images/') ||
    trimmed.startsWith('/audio/')
  ) {
    return !trimmed.includes('..') && !trimmed.includes('\\');
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function hasValidMedia(media: AbhyasaMediaRef | undefined): boolean {
  if (!media) return false;
  if (media.type === 'illustration') {
    return Boolean(media.subjectId || media.letterGlyph || media.dialoguePose);
  }
  if (media.type === 'image' || media.type === 'video') {
    return Boolean(media.url && isSafeMediaUrl(media.url));
  }
  return false;
}

function isCompleteSanskritSentence(sentence: string): boolean {
  const trimmed = sentence.trim();
  if (!trimmed) return false;
  // Must contain Devanagari characters and end with danda (।), double danda (॥), ?, or !
  const hasDevanagari = /[\u0900-\u097F]/.test(trimmed);
  const endsWithPunctuation = /[।॥?!]$/.test(trimmed);
  const words = trimmed
    .replace(/[।॥?!,]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  return hasDevanagari && endsWithPunctuation && words.length >= 2;
}

/**
 * Strict validator run before publishing any Abhyāsa exercise (and displayed live in Admin Manager).
 */
export function validateAbhyasaExercise(exercise: AbhyasaExercise): AbhyasaValidationReport {
  const issues: AbhyasaValidationIssue[] = [];
  const sampleCount = exercise.questions.filter((q) => q.isSampleTemplate).length;

  if (exercise.questions.length !== exercise.targetQuestionCount) {
    issues.push({
      severity: 'error',
      message: `Exercise must contain exactly ${exercise.targetQuestionCount} questions to publish (currently ${exercise.questions.length}).`,
    });
  }

  if (sampleCount > 0) {
    issues.push({
      severity: 'error',
      message: `${sampleCount} sample template question(s) remain. Replace sample templates with authentic curriculum content before publishing.`,
    });
  }

  const seenQuestionMediaKeys = new Set<string>();

  exercise.questions.forEach((q, idx) => {
    const qNum = idx + 1;

    if (!q.questionSentence.trim() || !/[\u0900-\u097F]/.test(q.questionSentence)) {
      issues.push({
        severity: 'error',
        questionOrder: qNum,
        message: `Q${qNum}: Question must include a Sanskrit Devanagari prompt.`,
      });
    }

    if (!hasValidMedia(q.questionMedia)) {
      issues.push({
        severity: 'error',
        questionOrder: qNum,
        message: `Q${qNum}: Question visual media (illustration, image, or video) is missing or uses an unsafe URL.`,
      });
    }

    if (q.correctIndex < 0 || q.correctIndex > 3 || !Number.isInteger(q.correctIndex)) {
      issues.push({
        severity: 'error',
        questionOrder: qNum,
        message: `Q${qNum}: Correct answer index must be 0, 1, 2, or 3.`,
      });
    }

    if (!Array.isArray(q.options) || q.options.length !== 4) {
      issues.push({
        severity: 'error',
        questionOrder: qNum,
        message: `Q${qNum}: Must have exactly 4 visual answer options.`,
      });
      return;
    }

    const sentenceSet = new Set<string>();
    const mediaKeySet = new Set<string>();

    q.options.forEach((opt, optIdx) => {
      const cardLabel = String.fromCharCode(65 + optIdx);

      if (!hasValidMedia(opt.media)) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum} Card ${cardLabel}: Missing visual image/video/illustration.`,
        });
      }

      if (!isCompleteSanskritSentence(opt.sentence)) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum} Card ${cardLabel}: Must be a complete Sanskrit sentence (at least 2 words ending in । or ?), not an isolated word.`,
        });
      }

      const normSentence = opt.sentence.normalize('NFC').replace(/\s+/g, ' ').trim();
      if (sentenceSet.has(normSentence)) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Duplicate answer sentence "${opt.sentence}". All 4 options must be distinct.`,
        });
      }
      sentenceSet.add(normSentence);

      const mediaKey =
        opt.media.type === 'illustration'
          ? `${opt.media.spatialMode ?? ''}|${opt.media.subjectId ?? ''}|${opt.media.dialoguePose ?? ''}|${opt.media.speakerRole ?? ''}|${opt.media.addresseeRole ?? ''}|${opt.media.letterGlyph ?? ''}|${opt.media.characterVariant ?? 0}`
          : `${opt.media.type}|${opt.media.url ?? ''}`;
      if (mediaKeySet.has(mediaKey)) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum} Card ${cardLabel}: Visual media duplicates another option in the same question.`,
        });
      }
      mediaKeySet.add(mediaKey);

      for (const rx of DVIVACHANA_PATTERNS) {
        if (rx.test(opt.sentence) || rx.test(q.questionSentence)) {
          issues.push({
            severity: 'error',
            questionOrder: qNum,
            message: `Q${qNum}: Dvivacana (द्विवचनम्) form detected; use only Ekavacana / Bahuvacana.`,
          });
          break;
        }
      }
    });

    // Topic-specific grammatical checks
    const correctOpt = q.options[q.correctIndex];
    if (correctOpt) {
      if (exercise.id === 'sah-kah' && !correctOpt.sentence.startsWith('सः ')) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer for "सः, कः?" must begin with "सः ".`,
        });
      }
      if (exercise.id === 'saa-kaa' && !correctOpt.sentence.startsWith('सा ')) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer for "सा, का?" must begin with "सा ".`,
        });
      }
      if (exercise.id === 'tat-kim' && !correctOpt.sentence.startsWith('तत् ')) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer for "तत्, किम्?" must begin with "तत् ".`,
        });
      }
      if (exercise.id === 'eshah-eshaa-etat') {
        const qText = q.questionSentence.trim();
        if (qText.startsWith('एषः') && !correctOpt.sentence.startsWith('एषः ')) {
          issues.push({
            severity: 'error',
            questionOrder: qNum,
            message: `Q${qNum}: "एषः कः?" requires an answer beginning with "एषः ".`,
          });
        }
        if (qText.startsWith('एषा') && !correctOpt.sentence.startsWith('एषा ')) {
          issues.push({
            severity: 'error',
            questionOrder: qNum,
            message: `Q${qNum}: "एषा का?" requires an answer beginning with "एषा ".`,
          });
        }
        if (qText.startsWith('एतत्') && !correctOpt.sentence.startsWith('एतत् ')) {
          issues.push({
            severity: 'error',
            questionOrder: qNum,
            message: `Q${qNum}: "एतत् किम्?" requires an answer beginning with "एतत् ".`,
          });
        }
      }
    }

    const qKey = `${q.questionSentence}|${q.questionMedia.subjectId ?? q.questionMedia.url ?? ''}|${q.questionMedia.dialoguePose ?? ''}|${q.questionMedia.characterVariant ?? 0}`;
    if (seenQuestionMediaKeys.has(qKey)) {
      issues.push({
        severity: 'warning',
        questionOrder: qNum,
        message: `Q${qNum}: Similar question subject appears more than once in this exercise.`,
      });
    }
    seenQuestionMediaKeys.add(qKey);
  });

  const hasErrors = issues.some((i) => i.severity === 'error');
  return {
    validForPublish: !hasErrors,
    questionCount: exercise.questions.length,
    sampleCount,
    issues,
  };
}
