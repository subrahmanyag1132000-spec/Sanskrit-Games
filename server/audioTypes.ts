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
export type StudioVoiceName = 'Kore';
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

export interface AudioAssetRecord {
  id: string;
  sourceText: string;
  languageCode: SpeechLanguage;
  kind: TtsKind;
  priority: AudioPriority;
  category: string;
  linkedWordId?: string;
  linkedLesson?: string;
  voiceName: string;
  providerName: string;
  providerId?: string;
  modelId?: string;
  resolvedLocale?: string;
  storageFolder?: string;
  publicUrl?: string | null;
  assetVersionKey?: string;
  fileLocation: string | null;
  fileFormat: AudioFileFormat | null;
  fileSizeBytes: number;
  generationStatus: GenerationStatus;
  approvalStatus: ApprovalStatus;
  cacheKey: string;
  pronunciationProfile: string;
  createdAt: string;
  updatedAt: string;
  lastVerifiedAt: string | null;
  audioVersion: number;
  requestCount: number;
  lastError?: string | null;
  notes?: string | null;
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

export interface AudioBudgetSettings {
  monthlySpendingLimitInr: 0; // Hard-locked ₹0 budget
  activeProviderId: 'gemini-free-tier' | 'manual-only';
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
    voiceName: 'Kore',
    staticPublicFile: 'companion-correct-kore.wav',
    notes: 'Verified authentic sa-IN pronunciation of उत्तमम्! (preloaded).',
  },
  {
    id: 'p1-companion-wrong',
    sourceText: 'Uh-un! Na-na-na-na!',
    languageCode: 'en',
    kind: 'companion-wrong',
    priority: 1,
    category: 'Feedback & Mascot',
    linkedLesson: 'Gentle Incorrect Feedback',
    voiceName: 'Kore',
    staticPublicFile: 'companion-wrong-kore.wav',
    notes: 'Verified warm English companion feedback (preloaded).',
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
