import crypto from 'node:crypto';
import type { SpeechLanguage, TtsKind } from './audioTypes.ts';
import { getPronunciationProfile, normalizeSourceText } from './audioTypes.ts';

/**
 * Single source of truth for ShabdaFun's locked Sanskrit voice configuration.
 *
 * Strictly VEXYL_TTS ONLY (`ai4bharat/indic-parler-tts`, speaker `Aryan (VEXYL)`, `sa-IN`).
 * All Google/Gemini TTS providers and fallback paths have been permanently removed.
 */
export const APPROVED_VOICE_CONFIG = Object.freeze({
  providerId: 'vexyl-tts' as const,
  providerDisplayName: 'VEXYL_TTS Self-Hosted (ai4bharat/indic-parler-tts)' as const,
  modelId: 'ai4bharat/indic-parler-tts' as const,
  voiceId: 'Aryan (VEXYL)' as const,
  voiceStyle: 'formal' as const,
  sfxVoiceId: 'Bio-Acoustic SFX' as const,
  sanskritLocale: 'sa-IN' as const,
  englishLocale: 'en-IN' as const,
  kannadaLocale: 'kn-IN' as const,
  hindiLocale: 'hi-IN' as const,
  pronunciationProfileVersion: 'v3-classical-sa' as const,
  storageRoot: 'public/shabdafun-audio' as const,
  legacyStorageRoot: 'public/audio' as const,
  publicUrlPrefix: '/shabdafun-audio' as const,
  legacyPublicUrlPrefix: '/audio' as const,
  strictlyLocked: true as const,
});

export type ApprovedVoiceConfig = typeof APPROVED_VOICE_CONFIG;

export const AUDIO_STORAGE_FOLDERS = [
  'alphabet',
  'vocabulary',
  'sentences',
  'grammar',
  'verbs',
  'questions',
  'instructions',
  'activities',
  'frog-feedback',
  'sound-effects',
] as const;

export type AudioStorageFolder = (typeof AUDIO_STORAGE_FOLDERS)[number];

export const SHABDAFUN_AUDIO_ROOT = 'public/shabdafun-audio' as const;
export const SHABDAFUN_AUDIO_URL_PREFIX = '/shabdafun-audio' as const;

export const SHABDAFUN_AUDIO_BUCKETS = [
  'words',
  'sentences',
  'questions',
  'answers',
  'instructions',
  'vocabulary',
  'feedback',
  'manifest',
] as const;

export type ShabdafunAudioBucket = Exclude<(typeof SHABDAFUN_AUDIO_BUCKETS)[number], 'manifest'>;

/**
 * Deterministic folder bucket under `public/shabdafun-audio/<bucket>/` for permanent bulk audio storage.
 */
export function resolveShabdafunAudioBucket(input: {
  id?: string;
  kind: TtsKind;
  contentType?: string;
  category?: string;
  section?: string | null;
  sourceText?: string;
}): ShabdafunAudioBucket {
  const cat = (input.category ?? '').toLowerCase();
  const sec = (input.section ?? '').toLowerCase();
  const text = (input.sourceText ?? '').trim();

  if (
    input.contentType === 'feedback' ||
    input.kind === 'companion-correct' ||
    input.kind === 'companion-wrong' ||
    input.kind === 'sfx' ||
    cat.includes('feedback')
  ) {
    return 'feedback';
  }
  if (
    input.contentType === 'question' ||
    cat.includes('question') ||
    text.includes('?')
  ) {
    return 'questions';
  }
  if (
    input.contentType === 'answer' ||
    cat.includes('answer') ||
    cat.includes('option')
  ) {
    return 'answers';
  }
  if (
    input.contentType === 'instruction' ||
    input.kind === 'instruction' ||
    /instruction|prompt|greeting|explanation/.test(cat)
  ) {
    return 'instructions';
  }
  if (
    input.contentType === 'sentence' ||
    input.kind === 'sentence' ||
    input.kind === 'shloka' ||
    input.kind === 'subhashita' ||
    input.kind === 'sutra' ||
    /\s|[।॥]/.test(text)
  ) {
    return 'sentences';
  }
  if (
    sec.includes('vocabulary') ||
    sec.includes('chitra') ||
    /animal|bird|fruit|food|color|colour|number|nature|family|object|body|vocab/.test(cat)
  ) {
    return 'vocabulary';
  }
  return 'words';
}

export function resolveLocaleForLanguage(languageCode: SpeechLanguage): string {
  switch (languageCode) {
    case 'sa':
      return APPROVED_VOICE_CONFIG.sanskritLocale;
    case 'kn':
      return APPROVED_VOICE_CONFIG.kannadaLocale;
    case 'hi':
      return APPROVED_VOICE_CONFIG.hindiLocale;
    case 'en':
    default:
      return APPROVED_VOICE_CONFIG.englishLocale;
  }
}

export function enforceApprovedVoiceId(kind?: TtsKind): string {
  return kind === 'sfx' ? APPROVED_VOICE_CONFIG.sfxVoiceId : APPROVED_VOICE_CONFIG.voiceId;
}

/**
 * Deterministic folder assignment into ShabdaFun's organized permanent audio hierarchy.
 */
export function resolveAudioStorageFolder(input: {
  id?: string;
  kind: TtsKind;
  category?: string;
  linkedLesson?: string;
  sourceText?: string;
}): AudioStorageFolder {
  const id = (input.id ?? '').toLowerCase();
  const cat = (input.category ?? '').toLowerCase();
  const lesson = (input.linkedLesson ?? '').toLowerCase();
  const text = (input.sourceText ?? '').trim();

  if (input.kind === 'sfx' || id.startsWith('p1-sfx-')) {
    return 'sound-effects';
  }
  if (
    input.kind === 'companion-correct' ||
    input.kind === 'companion-wrong' ||
    id.startsWith('p1-companion-')
  ) {
    return 'frog-feedback';
  }
  if (
    input.kind === 'instruction' ||
    id.startsWith('p1-instr-') ||
    /instruction|greeting|classroom/i.test(cat) ||
    /instruction|greeting/i.test(lesson)
  ) {
    return 'instructions';
  }
  if (
    id.startsWith('p1-alpha-') ||
    /alphabet|akshara|akṣara|vowel|consonant|phonetic|varnamala|varṇamālā/i.test(cat) ||
    /vowel|consonant|phonetic/i.test(lesson)
  ) {
    return 'alphabet';
  }
  if (
    /verb|dhātu|dhatu|kriyā|kriya|conjugat|lakāra|lakara|tense|क्रिया|लट्|लृट्|लङ्|लोट्/i.test(
      `${cat} ${lesson}`,
    )
  ) {
    return 'verbs';
  }
  if (
    /question|quiz|mcq|prompt|प्रश्न/i.test(`${cat} ${lesson}`) ||
    text.endsWith('?') ||
    text.includes('?')
  ) {
    return 'questions';
  }
  if (
    input.kind === 'sutra' ||
    /sandhi|grammar|vachana|vacana|vibhakti|linga|liṅga|karaka|kāraka|vyakarana|vyākaraṇa|pronoun|sarvanāma|sarvanama|avyaya|case|declension/i.test(
      `${cat} ${lesson}`,
    )
  ) {
    return 'grammar';
  }
  if (
    /activity|activities|game|arcade|challenge|exercise|drill|listening|matching|section [1-4]/i.test(
      `${cat} ${lesson}`,
    ) &&
    input.kind !== 'sentence' &&
    input.kind !== 'shloka' &&
    input.kind !== 'subhashita'
  ) {
    if (/vocabulary|word|animal|bird|fruit|food|color|colour|number|nature|family|object/i.test(cat)) {
      return 'vocabulary';
    }
    return 'activities';
  }
  if (
    input.kind === 'sentence' ||
    input.kind === 'shloka' ||
    input.kind === 'subhashita' ||
    /sentence|shloka|śloka|subhashita|subhāṣita|dialogue|conversation|story|verse/i.test(
      `${cat} ${lesson}`,
    )
  ) {
    return 'sentences';
  }

  return 'vocabulary';
}

/**
 * Computes a deterministic, stable versioned asset identifier incorporating:
 * normalized exact text + provider ID + model ID + voice ID + language/kind profile + version.
 */
export function computeVersionedAssetKey(params: {
  sourceText: string;
  languageCode: SpeechLanguage;
  kind: TtsKind;
  providerId?: string;
  modelId?: string;
  voiceId?: string;
  pronunciationProfile?: string;
  audioVersion?: number;
}): string {
  const normalized = normalizeSourceText(params.sourceText);
  const providerId = params.providerId ?? APPROVED_VOICE_CONFIG.providerId;
  const modelId =
    params.kind === 'sfx' ? 'bio-acoustic-sfx-v1' : (params.modelId ?? APPROVED_VOICE_CONFIG.modelId);
  const voiceId = params.voiceId ?? enforceApprovedVoiceId(params.kind);
  const profile =
    params.pronunciationProfile ?? getPronunciationProfile(params.languageCode, params.kind);
  const version = Math.max(1, Math.floor(params.audioVersion ?? 1));
  const payload = [
    providerId,
    modelId,
    voiceId,
    params.languageCode,
    params.kind,
    profile,
    `v${version}`,
    normalized,
  ].join('|');
  return crypto.createHash('sha256').update(payload).digest('hex');
}
