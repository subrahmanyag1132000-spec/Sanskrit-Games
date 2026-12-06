import crypto from 'node:crypto';
import type { SpeechLanguage, TtsKind } from './audioTypes.ts';
import { getPronunciationProfile, normalizeSourceText } from './audioTypes.ts';

/**
 * Single source of truth for ShabdaFun's originally approved voice configuration.
 *
 * Forensic verification from pre-generated approved assets (`companion-correct-kore.wav`,
 * `companion-wrong-kore.wav`, `p1-instr-namaste-v1.wav`, `p2-vocab-gaja-v2.wav`,
 * `audio-98918cf176-v1.wav`) and the seeded catalog (1,355 Kore entries, 3 Bio-Acoustic SFX,
 * 0 Zephyr entries) proves the approved voice is:
 *   - Provider: Gemini Free-Tier TTS (`gemini-free-tier`, `@google/genai` v1beta)
 *   - Model:    `gemini-3.8-flash-tts`
 *   - Voice ID: `Kore`
 *   - Locale:   `sa-IN` (Classical Indian Sanskrit)
 */
export const APPROVED_VOICE_CONFIG = Object.freeze({
  providerId: 'gemini-free-tier' as const,
  providerDisplayName: 'Gemini Free-Tier TTS (sa-IN Verified)' as const,
  modelId: 'gemini-3.8-flash-tts' as const,
  voiceId: 'Kore' as const,
  sfxVoiceId: 'Bio-Acoustic SFX' as const,
  sanskritLocale: 'sa-IN' as const,
  englishLocale: 'en-US' as const,
  kannadaLocale: 'kn-IN' as const,
  hindiLocale: 'hi-IN' as const,
  pronunciationProfileVersion: 'v3-classical-sa' as const,
  storageRoot: 'public/audio' as const,
  publicUrlPrefix: '/audio' as const,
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
 * Deterministic folder assignment into ShabdaFun's organized permanent audio hierarchy
 * under `public/audio/<folder>/`.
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
    // Keep pure vocabulary words in vocabulary unless explicitly an activity prompt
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
 *
 * Existing approved `Kore` assets retain their legacy `cacheKey` for backward lookup so
 * zero existing recordings are ever regenerated.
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
