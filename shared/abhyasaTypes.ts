export type AbhyasaTopicId =
  | 'intro-names'
  | 'sah-kah'
  | 'saa-kaa'
  | 'tat-kim'
  | 'eshah-eshaa-etat'
  | 'aham-bhavan-bhavati'
  | 'aam-na-vaa'
  | 'vastunam-namani'
  | 'asti-nasti'
  | 'atra-tatra-kutra'
  | 'tasya-etasya-kasya'
  | 'tasyah-etasyah-kasyah'
  | 'ramah-ramasya-pustakam-pustakasya'
  | 'sita-sitayah-janani-jananyah'
  | 'kriyapadani-vartamana'
  | 'kriyapadani-adeshatmaka'
  | 'kriyapadani-uttamapurusha'
  | 'gacchami-gacchatu'
  | 'vastunam-lingabhedah'
  | 'vastunam-bahuvachanapathah'
  | 'sah-te-ke'
  | 'eshah-ete-ke'
  | 'saa-taah-kaah'
  | 'tat-tani-kani';

export const ABHYASA_TOPIC_IDS: readonly AbhyasaTopicId[] = [
  'intro-names',
  'sah-kah',
  'saa-kaa',
  'tat-kim',
  'eshah-eshaa-etat',
  'aham-bhavan-bhavati',
  'aam-na-vaa',
  'vastunam-namani',
  'asti-nasti',
  'atra-tatra-kutra',
  'tasya-etasya-kasya',
  'tasyah-etasyah-kasyah',
  'ramah-ramasya-pustakam-pustakasya',
  'sita-sitayah-janani-jananyah',
  'kriyapadani-vartamana',
  'kriyapadani-adeshatmaka',
  'kriyapadani-uttamapurusha',
  'gacchami-gacchatu',
  'vastunam-lingabhedah',
  'vastunam-bahuvachanapathah',
  'sah-te-ke',
  'eshah-ete-ke',
  'saa-taah-kaah',
  'tat-tani-kani',
] as const;

export const ABHYASA_TOPIC_SECTION_MAP: Readonly<Record<AbhyasaTopicId, 1 | 2 | 3 | 4>> = {
  'intro-names': 1,
  'sah-kah': 1,
  'saa-kaa': 1,
  'tat-kim': 1,
  'eshah-eshaa-etat': 1,
  'aham-bhavan-bhavati': 2,
  'aam-na-vaa': 2,
  'vastunam-namani': 3,
  'asti-nasti': 3,
  'atra-tatra-kutra': 3,
  'tasya-etasya-kasya': 3,
  'tasyah-etasyah-kasyah': 3,
  'ramah-ramasya-pustakam-pustakasya': 3,
  'sita-sitayah-janani-jananyah': 3,
  'kriyapadani-vartamana': 4,
  'kriyapadani-adeshatmaka': 4,
  'kriyapadani-uttamapurusha': 4,
  'gacchami-gacchatu': 4,
  'vastunam-lingabhedah': 4,
  'vastunam-bahuvachanapathah': 4,
  'sah-te-ke': 4,
  'eshah-ete-ke': 4,
  'saa-taah-kaah': 4,
  'tat-tani-kani': 4,
};

export type AbhyasaSpatialMode =
  | 'distant'
  | 'nearby'
  | 'dialogue'
  | 'portrait'
  | 'letter-card'
  | 'confirm-yes'
  | 'confirm-no'
  | 'confirm-ask'
  | 'presence-yes'
  | 'presence-no'
  | 'location-here'
  | 'location-there'
  | 'location-where'
  | 'location-elsewhere'
  | 'location-everywhere'
  | 'possession'
  | 'possession-ask'
  | 'action-present'
  | 'action-imperative'
  | 'action-self'
  | 'gender-badge'
  | 'plural-distant'
  | 'plural-nearby'
  | 'plural-compare'
  | 'video';

export type AbhyasaActionVerb =
  | 'go'
  | 'come'
  | 'read'
  | 'write'
  | 'eat'
  | 'drink'
  | 'stand'
  | 'sit'
  | 'play'
  | 'run';

export type AbhyasaGenderTag = 'masculine' | 'feminine' | 'neuter';

export type AbhyasaBackdropId =
  | 'garden'
  | 'courtyard'
  | 'schoolyard'
  | 'village'
  | 'riverside'
  | 'market'
  | 'park'
  | 'classroom';

export type AbhyasaContainerId =
  | 'table'
  | 'bowl'
  | 'basket'
  | 'pond'
  | 'bag'
  | 'room'
  | 'tree'
  | 'hand';

export interface AbhyasaMediaRef {
  type: 'illustration' | 'image' | 'video';
  /** High-level visual mode */
  spatialMode?: AbhyasaSpatialMode;
  /** Unique visual subject ID rendered by AbhyasaVisualScene */
  subjectId?: string;
  /** Secondary claimed/thought-bubble subject ID used for आम् / न / वा comparison scenes */
  claimedSubjectId?: string;
  /** Owner character/object ID for genitive/possession visual scenes (3.4–3.7) */
  ownerId?: string;
  /** Container/surface ID for अस्ति / नास्ति visual scenes (3.2) */
  containerId?: AbhyasaContainerId;
  /** Proximity indicator for possession scenes: near (एतस्य/एतस्याः), far (तस्य/तस्याः), pair (रामः–रामस्य) */
  proximity?: 'near' | 'far' | 'pair';
  /** Visual verb action for Section 4 क्रियापदानि exercises (4.1A, 4.1B, 4.1C, 4.2) */
  actionVerb?: AbhyasaActionVerb;
  /** Grammatical gender visual color/icon cue for 4.3 वस्तूनां लिङ्गभेदः */
  genderTag?: AbhyasaGenderTag;
  /** Varied illustrated backdrop for distant/nearby/dialogue scenes */
  settingId?: AbhyasaBackdropId;
  /** Dialogue visual roles (for Topic 1.1 & 2.6 conversations) */
  speakerRole?: 'boy' | 'girl';
  addresseeRole?: 'boy' | 'girl';
  /** Dialogue pose: 'self-intro' | 'ask-male' | 'ask-female' | 'reply' | 'self-role' | 'address-male' | 'address-female' */
  dialoguePose?:
    | 'self-intro'
    | 'ask-male'
    | 'ask-female'
    | 'reply'
    | 'self-role'
    | 'address-male'
    | 'address-female';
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
  /** True only for draft sample template questions awaiting final content */
  isSampleTemplate?: boolean;
}

export interface AbhyasaExercise {
  id: AbhyasaTopicId;
  /** Global sequential display index (1–24) */
  number: number;
  /** Curriculum section number (1, 2, 3, or 4) */
  section: 1 | 2 | 3 | 4;
  /** Structured topic code (1.1–1.5, 2.1–2.2, 3.1–3.7, 4.1A–4.7) */
  code: string;
  titleDevanagari: string;
  titleEnglish: string;
  subtitle: string;
  coverImageUrl: string;
  accentTheme: 'sky' | 'emerald' | 'rose' | 'amber' | 'violet' | 'teal' | 'orange';
  status: 'published' | 'draft';
  archived?: boolean;
  targetQuestionCount: number;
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
  altText?: string;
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

const DVIVACHANA_PATTERNS = [
  /द्विवचन/,
  /(^|\s)तौ(\s|[।॥?!]|$)/,
  /(^|\s)एतौ(\s|[।॥?!]|$)/,
  /(^|\s)आवाम्(\s|[।॥?!]|$)/,
  /(^|\s)युवाम्(\s|[।॥?!]|$)/,
  /(^|\s)भवन्तौ(\s|[।॥?!]|$)/,
  /(^|\s)भवत्यौ(\s|[।॥?!]|$)/,
  /(^|\s)तयोः(\s|[।॥?!]|$)/,
  /(^|\s)एतयोः(\s|[।॥?!]|$)/,
  /(^|\s)कयोः(\s|[।॥?!]|$)/,
  /(^|\s)स्तः(\s|[।॥?!]|$)/,
  /कौ\?/,
  /बालकौ/,
  /बालिके/,
  /पुस्तके/,
  /फले/,
  /पुष्पे/,
  /रामयोः/,
  /पुस्तकयोः/,
  /सीतयोः/,
  /जनन्योः/,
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
    trimmed.startsWith('/assets/abhyasa-') ||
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
    return Boolean(
      media.subjectId || media.letterGlyph || media.dialoguePose || media.ownerId || media.actionVerb,
    );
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
          ? `${opt.media.spatialMode ?? ''}|${opt.media.subjectId ?? ''}|${opt.media.claimedSubjectId ?? ''}|${opt.media.ownerId ?? ''}|${opt.media.containerId ?? ''}|${opt.media.proximity ?? ''}|${opt.media.actionVerb ?? ''}|${opt.media.genderTag ?? ''}|${opt.media.dialoguePose ?? ''}|${opt.media.speakerRole ?? ''}|${opt.media.addresseeRole ?? ''}|${opt.media.letterGlyph ?? ''}|${opt.media.characterVariant ?? 0}`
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
      if (
        exercise.id === 'aham-bhavan-bhavati' &&
        !/^(अहम् |अहं |भवान् |भवती )/.test(correctOpt.sentence)
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer for "अहम्, भवान्, भवती" must begin with अहम्/अहं, भवान्, or भवती.`,
        });
      }
      if (
        exercise.id === 'aam-na-vaa' &&
        !/(^आम्,|^न,|वा\?$)/.test(correctOpt.sentence.trim())
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer for "आम्, न, वा" must use आम्, न, or वा?.`,
        });
      }
      if (
        exercise.id === 'asti-nasti' &&
        !/(अस्ति।|नास्ति।)$/.test(correctOpt.sentence.trim())
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer for "अस्ति, नास्ति" must end with अस्ति। or नास्ति।.`,
        });
      }
      if (
        exercise.id === 'atra-tatra-kutra' &&
        !/(अत्र|तत्र|कुत्र|अन्यत्र|सर्वत्र)/.test(correctOpt.sentence)
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer must use अत्र, तत्र, कुत्र, अन्यत्र, or सर्वत्र.`,
        });
      }
      if (
        exercise.id === 'tasya-etasya-kasya' &&
        !/(तस्य|एतस्य|कस्य)/.test(correctOpt.sentence)
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer must use तस्य, एतस्य, or कस्य.`,
        });
      }
      if (
        exercise.id === 'tasyah-etasyah-kasyah' &&
        !/(तस्याः|एतस्याः|कस्याः)/.test(correctOpt.sentence)
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer must use तस्याः, एतस्याः, or कस्याः.`,
        });
      }
      if (
        exercise.id === 'ramah-ramasya-pustakam-pustakasya' &&
        !/स्य\s/.test(correctOpt.sentence)
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer must contain a masculine/neuter genitive (-स्य) form.`,
        });
      }
      if (
        exercise.id === 'sita-sitayah-janani-jananyah' &&
        !/(याः|्याः)\s/.test(correctOpt.sentence)
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer must contain a feminine genitive (-याः / -्याः) form.`,
        });
      }
      if (
        exercise.id === 'kriyapadani-vartamana' &&
        !/(गच्छति|आगच्छति|पठति|लिखति|खादति|पिबति|उत्तिष्ठति|उपविशति|क्रीडति|धावति)/.test(
          correctOpt.sentence,
        )
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer must contain one of the 10 present-tense verbs (-ति).`,
        });
      }
      if (
        exercise.id === 'kriyapadani-adeshatmaka' &&
        !/(गच्छतु|आगच्छतु|पठतु|लिखतु|खादतु|पिबतु|उत्तिष्ठतु|उपविशतु|क्रीडतु|धावतु)/.test(
          correctOpt.sentence,
        )
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer must contain one of the 10 imperative verbs (-तु).`,
        });
      }
      if (
        exercise.id === 'kriyapadani-uttamapurusha' &&
        !/(गच्छामि|आगच्छामि|पठामि|लिखामि|खादामि|पिबामि|उत्तिष्ठामि|उपविशामि|क्रीडामि|धावामि)/.test(
          correctOpt.sentence,
        )
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer must contain one of the 10 first-person verbs (-मि).`,
        });
      }
      if (
        exercise.id === 'gacchami-gacchatu' &&
        !/(गच्छामि|गच्छतु)/.test(correctOpt.sentence)
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer for "गच्छामि, गच्छतु" must contain गच्छामि or गच्छतु.`,
        });
      }
      if (
        exercise.id === 'vastunam-lingabhedah' &&
        !/(पुल्लिङ्गम्|पुंल्लिङ्गम्|स्त्रीलिङ्गम्|नपुंसकलिङ्गम्)/.test(correctOpt.sentence)
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer must classify gender as पुल्लिङ्गम्, स्त्रीलिङ्गम्, or नपुंसकलिङ्गम्.`,
        });
      }
      if (
        exercise.id === 'sah-te-ke' &&
        !/^(सः |ते )/.test(correctOpt.sentence)
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer for "सः – ते, के?" must begin with सः or ते.`,
        });
      }
      if (
        exercise.id === 'eshah-ete-ke' &&
        !/^(एषः |एते )/.test(correctOpt.sentence)
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer for "एषः – एते, के?" must begin with एषः or एते.`,
        });
      }
      if (
        exercise.id === 'saa-taah-kaah' &&
        !/^(सा |ताः )/.test(correctOpt.sentence)
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer for "सा – ताः, काः?" must begin with सा or ताः.`,
        });
      }
      if (
        exercise.id === 'tat-tani-kani' &&
        !/^(तत् |तानि )/.test(correctOpt.sentence)
      ) {
        issues.push({
          severity: 'error',
          questionOrder: qNum,
          message: `Q${qNum}: Correct answer for "तत् – तानि, कानि?" must begin with तत् or तानि.`,
        });
      }
    }

    const qKey = `${q.questionSentence}|${q.questionMedia.spatialMode ?? ''}|${q.questionMedia.subjectId ?? q.questionMedia.url ?? ''}|${q.questionMedia.ownerId ?? ''}|${q.questionMedia.containerId ?? ''}|${q.questionMedia.actionVerb ?? ''}|${q.questionMedia.genderTag ?? ''}|${q.questionMedia.dialoguePose ?? ''}|${q.questionMedia.characterVariant ?? 0}`;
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
