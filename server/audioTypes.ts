import crypto from 'node:crypto';

export type TtsKind =
  | 'sanskrit'
  | 'sutra'
  | 'shloka'
  | 'subhashita'
  | 'sentence'
  | 'companion-correct'
  | 'companion-wrong'
  | 'instruction'
  | 'sfx';

export type SpeechLanguage = 'sa' | 'en' | 'kn' | 'hi';
export type StudioVoiceName = 'Aryan (VEXYL)';
export type AudioFileFormat = 'wav' | 'mp3' | 'ogg' | 'm4a';
export type AudioPriority = 1 | 2 | 3;

export type GenerationStatus =
  | 'missing'
  | 'pending'
  | 'queued'
  | 'generating'
  | 'generated'
  | 'uploaded'
  | 'pregenerated'
  | 'failed';

export type ApprovalStatus =
  | 'unreviewed'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'outdated';

export interface AudioVersionSnapshot {
  version: number;
  sourceText: string;
  fileLocation: string;
  publicUrl: string | null;
  fileFormat: AudioFileFormat | null;
  fileSizeBytes: number;
  providerId?: string;
  providerName?: string;
  modelId?: string;
  voiceName: string;
  emotion?: string | null;
  approvalStatus: ApprovalStatus;
  archivedAt: string;
}

export interface BatchGenerationError {
  assetId: string;
  sourceText: string;
  message: string;
  at: string;
}

export interface BatchGenerationStatus {
  running: boolean;
  stopRequested: boolean;
  mode: 'sample' | 'missing' | 'failed' | 'feedback' | 'idle';
  startedAt: string | null;
  finishedAt: string | null;
  totalPlanned: number;
  completed: number;
  succeeded: number;
  failed: number;
  skipped: number;
  currentAssetId: string | null;
  currentSourceText: string | null;
  errors: BatchGenerationError[];
}

export type AudioContentType =
  | 'word'
  | 'sentence'
  | 'question'
  | 'answer'
  | 'instruction'
  | 'feedback'
  | 'other';

export type AudioEmotionProfile =
  | 'default'
  | 'happy'
  | 'excited'
  | 'gentle'
  | 'curious'
  | 'storytelling'
  | 'encouraging'
  | 'playful'
  | 'surprised'
  | 'serious';

export const AUDIO_EMOTION_PROFILES: Record<
  AudioEmotionProfile,
  {
    id: AudioEmotionProfile;
    label: string;
    purpose: string;
    vexylDescription: string;
  }
> = {
  default: {
    id: 'default',
    label: 'Default',
    purpose: 'Vocabulary & general Sanskrit pronunciation',
    vexylDescription:
      'Aryan speaks clearly in classical Sanskrit with calm, steady pronunciation, distinct short and long vowels, and crisp syllable clarity.',
  },
  happy: {
    id: 'happy',
    label: 'Happy',
    purpose: 'Praise & celebrations',
    vexylDescription:
      'Aryan speaks cheerfully and warmly in classical Sanskrit with bright, happy praise and crisp articulation.',
  },
  excited: {
    id: 'excited',
    label: 'Excited',
    purpose: 'Big milestones, streaks & joyful victories',
    vexylDescription:
      'Aryan speaks with lively excitement and bright joyful energy in clear classical Sanskrit while keeping every syllable crisp.',
  },
  gentle: {
    id: 'gentle',
    label: 'Gentle',
    purpose: 'Instructions & calm guidance',
    vexylDescription:
      'Aryan speaks softly, warmly, and gently in clear classical Sanskrit at a comfortable learning pace for children.',
  },
  curious: {
    id: 'curious',
    label: 'Curious',
    purpose: 'Questions & discovery prompts',
    vexylDescription:
      'Aryan speaks in classical Sanskrit with an engaging, curious upward questioning intonation and clear phrasing.',
  },
  storytelling: {
    id: 'storytelling',
    label: 'Storytelling',
    purpose: 'Stories, shlokas & subhashitas',
    vexylDescription:
      'Aryan speaks expressively in classical Sanskrit with rhythmic, warm storytelling cadence and natural verse pauses.',
  },
  encouraging: {
    id: 'encouraging',
    label: 'Encouraging',
    purpose: 'Motivation & gentle retry',
    vexylDescription:
      'Aryan speaks with warm, kind encouragement in clear classical Sanskrit to gently motivate the learner.',
  },
  playful: {
    id: 'playful',
    label: 'Playful',
    purpose: 'Frog reactions & playful responses',
    vexylDescription:
      'Aryan speaks playfully and crisply in classical Sanskrit with short light syllables and friendly humour.',
  },
  surprised: {
    id: 'surprised',
    label: 'Surprised',
    purpose: 'Delightful reveals & wonder reactions',
    vexylDescription:
      'Aryan speaks with bright, delighted surprise and wonder in clear classical Sanskrit with expressive natural rise.',
  },
  serious: {
    id: 'serious',
    label: 'Serious',
    purpose: 'Important instructions, rules & sutras',
    vexylDescription:
      'Aryan speaks firmly, steadily, and clearly in classical Sanskrit with precise articulation for important rules and sutras.',
  },
};

export function normalizeEmotionProfile(raw?: string | null): AudioEmotionProfile {
  const v = (raw ?? '').trim().toLowerCase();
  if (
    v === 'default' ||
    v === 'happy' ||
    v === 'excited' ||
    v === 'gentle' ||
    v === 'curious' ||
    v === 'storytelling' ||
    v === 'encouraging' ||
    v === 'playful' ||
    v === 'surprised' ||
    v === 'serious'
  ) {
    return v;
  }
  if (v.includes('excit') || v.includes('enthusias') || v.includes('celebrat') || v.includes('victory')) {
    return 'excited';
  }
  if (v.includes('surpris') || v.includes('wonder') || v.includes('amaze') || v.includes('wow')) {
    return 'surprised';
  }
  if (v.includes('happy') || v.includes('praise')) return 'happy';
  if (v.includes('encourag') || v.includes('motivat')) return 'encouraging';
  if (v.includes('playful') || v.includes('short-wrong')) return 'playful';
  if (v.includes('gentle')) return 'gentle';
  if (v.includes('curious') || v.includes('question')) return 'curious';
  if (v.includes('story')) return 'storytelling';
  if (v.includes('serious')) return 'serious';
  return 'default';
}

export function resolveDefaultEmotionForContent(params: {
  id?: string;
  sourceText?: string;
  kind?: TtsKind;
  contentType?: AudioContentType;
  category?: string;
  section?: string | null;
  existingEmotion?: string | null;
}): AudioEmotionProfile {
  if (params.existingEmotion && params.existingEmotion !== 'neutral-teaching') {
    const mapped = normalizeEmotionProfile(params.existingEmotion);
    if (mapped !== 'default' || params.existingEmotion === 'default') {
      return mapped;
    }
  }
  const id = (params.id ?? '').toLowerCase();
  const cat = `${params.category ?? ''} ${params.section ?? ''}`.toLowerCase();
  const text = (params.sourceText ?? '').trim();

  if (id.includes('atishobhanam') || id.includes('vijay') || cat.includes('celebrat') || cat.includes('milestone')) {
    return 'excited';
  }
  if (id.includes('aho') || id.includes('adbhut') || cat.includes('surpris') || text.startsWith('अहो')) {
    return 'surprised';
  }
  if (params.kind === 'companion-correct' || id.includes('uttamam') || id.includes('sundaram')) {
    return 'happy';
  }
  if (id === 'p1-companion-wrong-gentle' || cat.includes('motivation')) {
    return 'encouraging';
  }
  if (
    params.kind === 'companion-wrong' ||
    id.includes('wrong-playful') ||
    id.includes('wrong-short') ||
    cat.includes('frog')
  ) {
    return 'playful';
  }
  if (
    params.kind === 'shloka' ||
    params.kind === 'subhashita' ||
    cat.includes('stor') ||
    cat.includes('shloka') ||
    cat.includes('subhashita')
  ) {
    return 'storytelling';
  }
  if (params.contentType === 'question' || text.endsWith('?') || cat.includes('question')) {
    return 'curious';
  }
  if (cat.includes('important') || cat.includes('rule') || params.kind === 'sutra') {
    return 'serious';
  }
  if (params.contentType === 'instruction' || params.kind === 'instruction' || cat.includes('instruction')) {
    return 'gentle';
  }
  return 'default';
}

export type AudioNotificationEventType =
  | 'section_started'
  | 'section_completed'
  | 'all_sections_completed'
  | 'batch_failed'
  | 'vexyl_unavailable'
  | 'manual_attention'
  | 'resumed_after_restart'
  | 'auto_sync_enqueued';

export interface AudioNotificationRecord {
  id: string;
  eventType: AudioNotificationEventType;
  title: string;
  message: string;
  sectionName: string | null;
  completionPct: number;
  timestamp: string;
  status: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
}

export interface SectionAudioSummary {
  sectionName: string;
  total: number;
  existingValid: number;
  completed: number;
  pending: number;
  generating: number;
  failed: number;
  needsRegeneration: number;
  completionPct: number;
  assignedEmotions: AudioEmotionProfile[];
  queueStatus: 'idle' | 'queued' | 'running' | 'paused' | 'completed' | 'failed';
}

export interface BulkQueueState {
  status: 'idle' | 'running' | 'paused' | 'completed';
  mode: 'manual' | 'single-section' | 'all-sections' | 'auto-sync' | 'selected' | 'selected-items' | 'legacy';
  scope:
    | 'all-sanskrit'
    | 'missing-sanskrit'
    | 'failed'
    | 'feedback'
    | 'sample'
    | 'section'
    | 'selected'
    | 'auto-sync';
  concurrency: 1 | 2;
  onlySanskrit: boolean;
  sectionFilter: string | null;
  activeSection: string | null;
  sectionOrder: string[];
  completedSections: string[];
  pausedSections: string[];
  retryCounts: Record<string, number>;
  autoResumeOnRestart: boolean;
  wasResumedAfterRestart: boolean;
  contentTypeFilter: AudioContentType | null;
  queueAssetIds: string[];
  cursorIndex: number;
  totalQueued: number;
  completedIds: string[];
  skippedIds: string[];
  failedItems: BatchGenerationError[];
  currentAssetIds: string[];
  currentSourceTexts: string[];
  startedAt: string | null;
  updatedAt: string | null;
  finishedAt: string | null;
}

export interface LibraryVerificationReport {
  verifiedAt: string;
  totalCatalogEntries: number;
  totalSanskritEntries: number;
  totalEnglishSupportEntries: number;
  sanskritByContentType: Record<AudioContentType, { total: number; storedValid: number; pending: number; failed: number }>;
  validStoredFiles: number;
  validSanskritStoredFiles: number;
  vexylStoredFiles: number;
  googleRecordingsRemaining: number;
  corruptFiles: Array<{ assetId: string; fileLocation: string; reason: string }>;
  missingFiles: number;
  failedItems: number;
  pendingItems: number;
  totalStorageBytes: number;
  totalDurationSec: number;
  storageLocations: string[];
  manifestPath: string;
}

export interface AudioAssetRecord {
  id: string;
  sourceText: string;
  languageCode: SpeechLanguage;
  kind: TtsKind;
  contentType?: AudioContentType;
  priority: AudioPriority;
  category: string;
  section?: string | null;
  emotion?: string | null;
  linkedWordId?: string;
  linkedLesson?: string;
  voiceName: string;
  providerName: string;
  providerId?: string;
  modelId?: string;
  resolvedLocale?: string;
  storageFolder?: string;
  filename?: string | null;
  publicUrl?: string | null;
  assetVersionKey?: string;
  fileLocation: string | null;
  fileFormat: AudioFileFormat | null;
  fileSizeBytes: number;
  durationSec?: number | null;
  sampleRate?: number | null;
  generatedAt?: string | null;
  generationStatus: GenerationStatus;
  approvalStatus: ApprovalStatus;
  cacheKey: string;
  contentHash?: string | null;
  pronunciationProfile: string;
  createdAt: string;
  updatedAt: string;
  lastVerifiedAt: string | null;
  audioVersion: number;
  requestCount: number;
  retryCount?: number;
  needsRegeneration?: boolean;
  pendingReplacementReason?: string | null;
  lastError?: string | null;
  notes?: string | null;
  previousVersions?: AudioVersionSnapshot[];
  deletedBackup?: AudioVersionSnapshot | null;
  deletedAt?: string | null;
}

export interface MonthlyUsageRecord {
  monthKey: string; // YYYY-MM
  totalRequests: number;
  totalCharacters: number;
  successfulGenerations: number;
  failedGenerations: number;
  cacheHits: number;
  estimatedSpendInr: 0; // Strictly locked to ₹0
  byDate: Record<
    string,
    {
      requests: number;
      characters: number;
      successes: number;
      failures: number;
    }
  >;
}

export type TtsProviderId = 'vexyl-tts' | 'manual-only';
export type VexylVoiceStyle = 'default' | 'warm' | 'formal';

export interface AudioBudgetSettings {
  monthlySpendingLimitInr: 0; // Hard-locked ₹0 budget
  activeProviderId: TtsProviderId;
  vexylVoiceStyle?: VexylVoiceStyle;
  allowLearnerOnDemandFreeGeneration: boolean;
  conservativeDailyRequestCap: number;
  conservativeMonthlyRequestCap: number;
  conservativeMonthlyCharCap: number;
  requireAdminApprovalForGeneratedPlayback: boolean;
  updatedAt: string;
}

export interface ProviderQuotaStatus {
  providerId: string;
  providerName: string;
  isStrictlyFreeTier: true;
  monthlySpendingLimitInr: 0;
  configured: boolean;
  sanskritSupported: boolean;
  sanskritLocaleVerified: boolean;
  verifiedLocale: string | null;
  quotaSource: 'provider-reported' | 'conservative-local-guardrail' | 'manual-no-api';
  remainingRequestsEstimate: number | null;
  dailyLimitGuardrail: number;
  dailyUsed: number;
  monthlyLimitGuardrail: number;
  monthlyUsed: number;
  monthlyCharsUsed: number;
  monthlyCharCap: number;
  cooldownActive: boolean;
  cooldownRemainingSec: number;
  canGenerateNow: boolean;
  statusMessage: string;
}

export const PRONUNCIATION_PROFILE_VERSION = 'v3-classical-sa';

export function normalizeSourceText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getPronunciationProfile(languageCode: SpeechLanguage, kind: TtsKind): string {
  if (kind === 'sfx') return 'bio-acoustic-sfx-v1';
  if (languageCode === 'sa') {
    if (kind === 'sutra') return `${PRONUNCIATION_PROFILE_VERSION}:sutra`;
    if (kind === 'shloka') return `${PRONUNCIATION_PROFILE_VERSION}:shloka`;
    if (kind === 'subhashita') return `${PRONUNCIATION_PROFILE_VERSION}:subhashita`;
    if (kind === 'sentence') return `${PRONUNCIATION_PROFILE_VERSION}:sentence`;
    if (kind === 'companion-correct') return `${PRONUNCIATION_PROFILE_VERSION}:companion-correct`;
    return `${PRONUNCIATION_PROFILE_VERSION}:vocab`;
  }
  return `v3-${languageCode}:${kind}`;
}

/**
 * Generates a deterministic, stable SHA-256 cache key derived from exact text,
 * language code, kind, voice name, and pronunciation profile.
 */
export function computeStableCacheKey(params: {
  sourceText: string;
  languageCode: SpeechLanguage;
  kind: TtsKind;
  voiceName: string;
  pronunciationProfile?: string;
}): string {
  const normalized = normalizeSourceText(params.sourceText);
  const profile =
    params.pronunciationProfile ?? getPronunciationProfile(params.languageCode, params.kind);
  const raw = `${profile}|${params.languageCode}|${params.kind}|${params.voiceName}|${normalized}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/**
 * Computes a deterministic content-change hash incorporating exact normalized text,
 * language, voice, emotion profile, and pronunciation profile so unchanged saves/reloads
 * NEVER trigger regeneration while genuine edits or emotion changes trigger clean regeneration.
 */
export function computeContentHash(params: {
  sourceText: string;
  languageCode: SpeechLanguage;
  voiceName: string;
  emotion?: string | null;
  pronunciationProfile?: string;
}): string {
  const normalized = normalizeSourceText(params.sourceText);
  const emotion = normalizeEmotionProfile(params.emotion);
  const profile = params.pronunciationProfile ?? `${PRONUNCIATION_PROFILE_VERSION}:vocab`;
  const raw = `ch2|${params.languageCode}|${params.voiceName}|${emotion}|${profile}|${normalized}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

/**
 * Legacy v3 disk cache key compatible with `.tts-cache/` WAVs already generated and verified.
 */
export function computeLegacyV3Hash(params: {
  sourceText: string;
  languageCode: SpeechLanguage;
  kind: TtsKind;
  voiceName: string;
}): string {
  const normalized = normalizeSourceText(params.sourceText);
  const raw = `v3|${params.languageCode}|${params.kind}|${params.voiceName}|${normalized}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function detectAudioFormatFromMagicBytes(buf: Buffer): AudioFileFormat | null {
  if (buf.length < 16) return null;

  // RIFF....WAVE
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x41 &&
    buf[10] === 0x56 &&
    buf[11] === 0x45
  ) {
    return 'wav';
  }

  // ID3 tag header for MP3
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) {
    return 'mp3';
  }

  // Raw MPEG Audio Layer III frame sync (0xFF followed by 0xE0..0xFF)
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) {
    return 'mp3';
  }

  // OggS container
  if (buf[0] === 0x4f && buf[1] === 0x67 && buf[2] === 0x67 && buf[3] === 0x53) {
    return 'ogg';
  }

  // ISO BMFF / M4A / MP4 audio ('ftyp' at byte offset 4)
  if (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
    return 'm4a';
  }

  return null;
}

export function getMimeForFormat(format: AudioFileFormat | null): string {
  switch (format) {
    case 'mp3':
      return 'audio/mpeg';
    case 'ogg':
      return 'audio/ogg';
    case 'm4a':
      return 'audio/mp4';
    case 'wav':
    default:
      return 'audio/wav';
  }
}

export interface SeedAudioSpec {
  id: string;
  sourceText: string;
  languageCode: SpeechLanguage;
  kind: TtsKind;
  priority: AudioPriority;
  category: string;
  linkedWordId?: string;
  linkedLesson?: string;
  voiceName?: string;
  staticPublicFile?: string; // Relative to public/audio/
  autoApproveIfFoundInLegacyCache?: boolean;
  notes?: string;
}

/**
 * Curated Priority 1, 2, and 3 Sanskrit audio catalog aligned with ShabdaFun's curriculum.
 */
export const SEED_AUDIO_SPECS: SeedAudioSpec[] = [
  // =========================================================================
  // PRIORITY 1: Mascot feedback, frog SFX, classroom instructions, alphabet, basic numbers & colours
  // =========================================================================
  {
    id: 'p1-companion-uttamam',
    sourceText: 'उत्तमम्!',
    languageCode: 'sa',
    kind: 'companion-correct',
    priority: 1,
    category: 'Feedback & Mascot',
    linkedLesson: 'Correct Answer Celebration',
    voiceName: 'Aryan (VEXYL)',
    notes: 'Authentic sa-IN VEXYL Aryan pronunciation of उत्तमम्! (preloaded).',
  },
  {
    id: 'p1-sfx-frog-happy',
    sourceText: '[SFX] Happy Frog Croak',
    languageCode: 'sa',
    kind: 'sfx',
    priority: 1,
    category: 'Feedback & Mascot',
    linkedLesson: 'Post-Uttamam Frog Croak',
    voiceName: 'Bio-Acoustic SFX',
    staticPublicFile: 'frog-happy-croak.wav',
    notes: 'Short cheerful frog croak played after उत्तमम्!.',
  },
  {
    id: 'p1-sfx-frog-gentle',
    sourceText: '[SFX] Gentle Frog Croak',
    languageCode: 'sa',
    kind: 'sfx',
    priority: 1,
    category: 'Feedback & Mascot',
    linkedLesson: 'Post-Wrong Gentle Frog Croak',
    voiceName: 'Bio-Acoustic SFX',
    staticPublicFile: 'frog-gentle-croak.wav',
    notes: 'Soft encouraging frog croak played after gentle feedback.',
  },
  {
    id: 'p1-sfx-frog-next',
    sourceText: '[SFX] Next-Question Double Frog Croak',
    languageCode: 'sa',
    kind: 'sfx',
    priority: 1,
    category: 'Feedback & Mascot',
    linkedLesson: 'Next Question Transition',
    voiceName: 'Bio-Acoustic SFX',
    staticPublicFile: 'frog-next-double-croak.wav',
    notes: 'Short double frog croak played with a small hop on next question.',
  },
  // Classroom Instructions & Greetings
  { id: 'p1-instr-namaste', sourceText: 'नमस्ते', languageCode: 'sa', kind: 'sanskrit', priority: 1, category: 'Classroom Instructions', linkedWordId: 'namaste', linkedLesson: 'Greetings' },
  { id: 'p1-instr-shrinuta', sourceText: 'शृणुत', languageCode: 'sa', kind: 'sanskrit', priority: 1, category: 'Classroom Instructions', linkedLesson: 'Classroom Instructions' },
  { id: 'p1-instr-punah-vadatu', sourceText: 'पुनः वदतु', languageCode: 'sa', kind: 'sentence', priority: 1, category: 'Classroom Instructions', linkedLesson: 'Classroom Instructions' },
  { id: 'p1-instr-sadhu', sourceText: 'साधु!', languageCode: 'sa', kind: 'sanskrit', priority: 1, category: 'Classroom Instructions', linkedLesson: 'Classroom Instructions' },
  { id: 'p1-instr-en-listen', sourceText: 'Listen carefully and tap the matching Sanskrit word.', languageCode: 'en', kind: 'instruction', priority: 1, category: 'Classroom Instructions', linkedLesson: 'English Activity Prompt' },
  // Sanskrit Alphabet (Vowels & Key Consonant Phonemes)
  ...['अ', 'आ', 'इ', 'ई', 'उ', 'ऊ', 'ऋ', 'ए', 'ऐ', 'ओ', 'औ', 'क', 'ख', 'ग', 'घ', 'ट', 'ण', 'त', 'द', 'प', 'श', 'ष', 'स', 'ह'].map(
    (letter, idx): SeedAudioSpec => ({
      id: `p1-alpha-${idx + 1}`,
      sourceText: letter,
      languageCode: 'sa',
      kind: 'sanskrit',
      priority: 1,
      category: 'Sanskrit Alphabet',
      linkedLesson: idx < 11 ? 'Vowels (स्वराः)' : 'Consonants (व्यञ्जनानि)',
    }),
  ),
  // Basic Numbers (1–10)
  ...[
    ['ekam', 'एकम्'],
    ['dve', 'द्वे'],
    ['trini', 'त्रीणि'],
    ['chatvari', 'चत्वारि'],
    ['pancha', 'पञ्च'],
    ['shat', 'षट्'],
    ['sapta', 'सप्त'],
    ['ashta', 'अष्ट'],
    ['nava', 'नव'],
    ['dasha', 'दश'],
  ].map(
    ([wordId, text]): SeedAudioSpec => ({
      id: `p1-num-${wordId}`,
      sourceText: text,
      languageCode: 'sa',
      kind: 'sanskrit',
      priority: 1,
      category: 'Numbers & Colors',
      linkedWordId: wordId,
      linkedLesson: 'Basic Numbers 1–10',
    }),
  ),
  // Basic Colours
  ...[
    ['rakta', 'रक्तः'],
    ['nila', 'नीलः'],
    ['pita', 'पीतः'],
    ['harita', 'हरितः'],
    ['shveta', 'श्वेतः'],
    ['krishna-color', 'कृष्णः'],
  ].map(
    ([wordId, text]): SeedAudioSpec => ({
      id: `p1-color-${wordId}`,
      sourceText: text,
      languageCode: 'sa',
      kind: 'sanskrit',
      priority: 1,
      category: 'Numbers & Colors',
      linkedWordId: wordId,
      linkedLesson: 'Basic Colors',
    }),
  ),

  // =========================================================================
  // PRIORITY 2: Animals, Birds, Fruits, Vegetables & Core Vocabulary
  // =========================================================================
  ...[
    ['gaja', 'गजः', 'Animals & Birds', true],
    ['manduka', 'मण्डूकः', 'Animals & Birds', false],
    ['mayura', 'मयूरः', 'Animals & Birds', false],
    ['shashaka', 'शशकः', 'Animals & Birds', false],
    ['hamsa', 'हंसः', 'Animals & Birds', false],
    ['ashva', 'अश्वः', 'Animals & Birds', false],
    ['simha', 'सिंहः', 'Animals & Birds', false],
    ['shuka', 'शुकः', 'Animals & Birds', false],
    ['kapota', 'कपोतः', 'Animals & Birds', false],
    ['amra', 'आम्रम्', 'Food & Fruits', false],
    ['kadali', 'कदलीफलम्', 'Food & Fruits', false],
    ['seva', 'सेवफलम्', 'Food & Fruits', false],
    ['surya', 'सूर्यः', 'Plants & Nature', false],
    ['chandra', 'चन्द्रः', 'Plants & Nature', false],
    ['kamala', 'कमलम्', 'Plants & Nature', false],
    ['vriksha', 'वृक्षः', 'Plants & Nature', false],
    ['nadi', 'नदी', 'Plants & Nature', false],
    ['dipa', 'दीपः', 'Everyday Vocabulary', false],
    ['mata', 'माता', 'Everyday Vocabulary', false],
    ['pita', 'पिता', 'Everyday Vocabulary', false],
    ['pustakam', 'पुस्तकम्', 'Everyday Vocabulary', false],
    ['vidyalayah', 'विद्यालयः', 'Everyday Vocabulary', false],
    ['tara', 'तारा', 'Everyday Vocabulary', false],
    ['nama', 'नाम', 'Everyday Vocabulary', false],
  ].map(
    ([wordId, text, cat, autoApprove]): SeedAudioSpec => ({
      id: `p2-vocab-${wordId}`,
      sourceText: text as string,
      languageCode: 'sa',
      kind: 'sanskrit',
      priority: 2,
      category: cat as string,
      linkedWordId: wordId as string,
      linkedLesson: 'Core Picture Vocabulary',
      autoApproveIfFoundInLegacyCache: Boolean(autoApprove),
    }),
  ),

  // =========================================================================
  // PRIORITY 3: Pāṇini Sandhi Sūtras, Grammar/Vachana Forms, Ślokas & Subhāṣitas
  // =========================================================================
  ...[
    ['dirgha', 'अकः सवर्णे दीर्घः', 'Pāṇini 6.1.101 — Savarṇa-Dīrgha Sandhi', true],
    ['guna', 'आद्गुणः', 'Pāṇini 6.1.87 — Guṇa Sandhi', false],
    ['vriddhi', 'वृद्धिरेचि', 'Pāṇini 6.1.88 — Vṛddhi Sandhi', false],
    ['yan', 'इको यणचि', 'Pāṇini 6.1.77 — Yaṇ Sandhi', false],
    ['ayadi', 'एचोऽयवायावः', 'Pāṇini 6.1.78 — Ayādi Sandhi', false],
    ['jashtva', 'झलां जशोऽन्ते', 'Pāṇini 8.2.39 — Jaśtva Sandhi', false],
    ['shcutva', 'स्तोः श्चुना श्चुः', 'Pāṇini 8.4.40 — Ścutva Sandhi', false],
    ['visarga-satva', 'विसर्जनीयस्य सः', 'Pāṇini 8.3.34 — Visarga Satva Sandhi', false],
  ].map(
    ([sutraId, text, lesson, autoApprove]): SeedAudioSpec => ({
      id: `p3-sutra-${sutraId}`,
      sourceText: text as string,
      languageCode: 'sa',
      kind: 'sutra',
      priority: 3,
      category: 'Sandhi Sutras',
      linkedLesson: lesson as string,
      autoApproveIfFoundInLegacyCache: Boolean(autoApprove),
    }),
  ),
  // Ekavachana & Bahuvachana Grammar Examples (strictly excluding Dvivachana)
  ...[
    ['balakah', 'बालकः', 'एकवचनम् (Masculine Singular)'],
    ['balakah-pl', 'बालकाः', 'बहुवचनम् (Masculine Plural)'],
    ['phalam', 'फलम्', 'एकवचनम् (Neuter Singular)'],
    ['phalani', 'फलानि', 'बहुवचनम् (Neuter Plural)'],
    ['mala', 'माला', 'एकवचनम् (Feminine Singular)'],
    ['malah', 'मालाः', 'बहुवचनम् (Feminine Plural)'],
    ['pathati', 'पठति', 'Verb Form (एकवचनम्)'],
    ['pathanti', 'पठन्ति', 'Verb Form (बहुवचनम्)'],
  ].map(
    ([id, text, lesson]): SeedAudioSpec => ({
      id: `p3-grammar-${id}`,
      sourceText: text,
      languageCode: 'sa',
      kind: 'sanskrit',
      priority: 3,
      category: 'Grammar & Vachana',
      linkedLesson: lesson,
    }),
  ),
  // Subhashita, Shloka & Sentence Recitation (already listened & verified in cache)
  {
    id: 'p3-subhashita-vidya',
    sourceText: 'विद्या ददाति विनयं विनयाद्याति पात्रताम्। पात्रत्वाद्धनमाप्नोति धनाद्धर्मं ततः सुखम्॥',
    languageCode: 'sa',
    kind: 'subhashita',
    priority: 3,
    category: 'Shlokas & Subhashitas',
    linkedLesson: 'Subhāṣita — Vidyā Dadāti Vinayam',
    autoApproveIfFoundInLegacyCache: true,
  },
  {
    id: 'p3-shloka-gita-1',
    sourceText: 'धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः। मामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय॥',
    languageCode: 'sa',
    kind: 'shloka',
    priority: 3,
    category: 'Shlokas & Subhashitas',
    linkedLesson: 'Śloka — Bhagavad Gītā 1.1',
    autoApproveIfFoundInLegacyCache: true,
  },
  {
    id: 'p3-sentence-samskritam',
    sourceText: 'संस्कृतं भारतस्य प्राचीनतमा भाषा अस्ति।',
    languageCode: 'sa',
    kind: 'sentence',
    priority: 3,
    category: 'Grammar & Sentences',
    linkedLesson: 'Saṃyuktākṣara Sentence Practice',
    autoApproveIfFoundInLegacyCache: true,
  },
  {
    id: 'p3-phonetics-drill',
    sourceText: 'ऋषिः कृष्णः शान्तिः षट्कोणः प्राणः',
    languageCode: 'sa',
    kind: 'sanskrit',
    priority: 3,
    category: 'Pronunciation Drills',
    linkedLesson: 'Phonetics Audit (ऋ, ष, श, ण, विसर्ग)',
    autoApproveIfFoundInLegacyCache: true,
  },
];
