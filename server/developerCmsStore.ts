import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  DevAuditEntry,
  DevGameConfig,
  DevModuleId,
  DevSanskritContentItem,
  DevSectionMeta,
  DevSiteSettings,
  GlobalAudioSettings,
  PublicSiteConfigResponse,
  SanskritContentCategory,
} from '../shared/developerTypes.ts';
import { isSafeMediaUrl } from '../shared/abhyasaTypes.ts';

const DVIVACHANA_GUARD_PATTERNS = [
  /द्विवचन/,
  /\bdvivachana\b/i,
  /\bdual\s+(form|number|vachana)\b/i,
  /(^|\s)तौ(\s|[।॥?!]|$)/,
  /(^|\s)एतौ(\s|[।॥?!]|$)/,
  /(^|\s)आवाम्(\s|[।॥?!]|$)/,
  /(^|\s)युवाम्(\s|[।॥?!]|$)/,
  /(^|\s)भवन्तौ(\s|[।॥?!]|$)/,
  /(^|\s)भवत्यौ(\s|[।॥?!]|$)/,
  /(^|\s)स्तः(\s|[।॥?!]|$)/,
  /कौ\?/,
  /बालकौ/,
  /बालिके/,
  /पुस्तके/,
  /फले/,
  /पुष्पे/,
];

export function containsDvivachana(text: string): boolean {
  if (!text) return false;
  return DVIVACHANA_GUARD_PATTERNS.some((rx) => rx.test(text));
}

interface DeveloperCmsState {
  sections: DevSectionMeta[];
  sanskritContent: DevSanskritContentItem[];
  games: DevGameConfig[];
  siteSettingsDraft: DevSiteSettings;
  siteSettingsPublished: DevSiteSettings;
  siteSettingsPrevious: DevSiteSettings | null;
  globalAudioSettings: GlobalAudioSettings;
  auditLog: DevAuditEntry[];
}

export function createDefaultGlobalAudioSettings(nowIso = new Date().toISOString()): GlobalAudioSettings {
  return {
    ambient: {
      tracks: {
        birds: false,
        pond: false,
        breeze: false,
        chimes: false,
      },
      volume: 0.55,
      muted: false,
    },
    voiceVolume: 0.96,
    voiceMuted: false,
    sfxVolume: 0.82,
    sfxMuted: false,
    updatedAt: nowIso,
  };
}

function normalizeGlobalAudioSettings(raw: unknown, fallbackIso: string): GlobalAudioSettings {
  const defaults = createDefaultGlobalAudioSettings(fallbackIso);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }
  const obj = raw as Record<string, unknown>;
  const rawAmbient =
    obj.ambient && typeof obj.ambient === 'object' && !Array.isArray(obj.ambient)
      ? (obj.ambient as Record<string, unknown>)
      : {};
  const rawTracks =
    rawAmbient.tracks && typeof rawAmbient.tracks === 'object' && !Array.isArray(rawAmbient.tracks)
      ? (rawAmbient.tracks as Record<string, unknown>)
      : {};

  const clamp01 = (v: unknown, fb: number): number => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return fb;
    return Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000;
  };

  const ambientVol = clamp01(rawAmbient.volume, defaults.ambient.volume);
  const voiceVol = clamp01(obj.voiceVolume, defaults.voiceVolume);
  const sfxVol = clamp01(obj.sfxVolume, defaults.sfxVolume);

  return {
    ambient: {
      tracks: {
        birds: Boolean(rawTracks.birds),
        pond: Boolean(rawTracks.pond),
        breeze: Boolean(rawTracks.breeze),
        chimes: Boolean(rawTracks.chimes),
      },
      volume: ambientVol,
      muted: typeof rawAmbient.muted === 'boolean' ? rawAmbient.muted : ambientVol === 0,
    },
    voiceVolume: voiceVol,
    voiceMuted: typeof obj.voiceMuted === 'boolean' ? obj.voiceMuted : voiceVol === 0,
    sfxVolume: sfxVol,
    sfxMuted: typeof obj.sfxMuted === 'boolean' ? obj.sfxMuted : sfxVol === 0,
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt.trim() ? obj.updatedAt : fallbackIso,
  };
}

function createDefaultSections(nowIso: string): DevSectionMeta[] {
  return [
    {
      section: 1,
      titleSanskrit: 'विभागः १ · परिचयः सर्वनामानि च',
      titleEnglish: 'Section 1: Introductions & Pronouns',
      description: 'Names, सः/सा/तत्, एषः/एषा/एतत् with visual 3D scenes',
      order: 1,
      enabled: true,
      status: 'published',
      updatedAt: nowIso,
    },
    {
      section: 2,
      titleSanskrit: 'विभागः २ · संभाषणम्',
      titleEnglish: 'Section 2: Conversation Essentials',
      description: 'अहम्/भवान्/भवती and आम्/न/वा dialogues',
      order: 2,
      enabled: true,
      status: 'published',
      updatedAt: nowIso,
    },
    {
      section: 3,
      titleSanskrit: 'विभागः ३ · स्थानं सम्बन्धश्च',
      titleEnglish: 'Section 3: Objects, Location & Possession',
      description: 'अस्ति/नास्ति, अत्र/तत्र/कुत्र, तस्य/तस्याः, षष्ठी विभक्तिः',
      order: 3,
      enabled: true,
      status: 'published',
      updatedAt: nowIso,
    },
    {
      section: 4,
      titleSanskrit: 'विभागः ४ · क्रियापदानि बहुवचनं च',
      titleEnglish: 'Section 4: Verbs, Gender & Bahuvacanam',
      description: 'Present/Imperative/Self verbs, gender & एकवचनम्–बहुवचनम्',
      order: 4,
      enabled: true,
      status: 'published',
      updatedAt: nowIso,
    },
  ];
}

function createDefaultGames(nowIso: string): DevGameConfig[] {
  return [
    {
      id: 'manduka-hop',
      title: 'Manduka Hop',
      sanskritTitle: 'मण्डूक-कूर्दनम्',
      description: 'Guide Manduka the frog across lotus pads by picking matching Sanskrit words.',
      instructions: 'Listen to the Sanskrit word and tap the matching lotus pad to help Manduka hop!',
      enabled: true,
      order: 1,
      questionCount: 8,
      difficulty: 'easy',
      ageGroups: ['5-7', '8-10', '11-14'],
      status: 'published',
      updatedAt: nowIso,
    },
    {
      id: 'chitra-match',
      title: 'Chitra Match',
      sanskritTitle: 'चित्र-मेलनम्',
      description: 'Match vivid 3D pictures, singular & plural pairs with Devanagari vocabulary.',
      instructions: 'Drag or tap each picture to match it with its Sanskrit word.',
      enabled: true,
      order: 2,
      questionCount: 8,
      difficulty: 'easy',
      ageGroups: ['5-7', '8-10', '11-14'],
      status: 'published',
      updatedAt: nowIso,
    },
    {
      id: 'shabda-blocks',
      title: 'Shabda Blocks',
      sanskritTitle: 'शब्द-रचना',
      description: 'Build Sanskrit words syllable by syllable using Akshara tiles.',
      instructions: 'Tap the Devanagari syllable tiles in the right order to build the target word.',
      enabled: true,
      order: 3,
      questionCount: 6,
      difficulty: 'medium',
      ageGroups: ['8-10', '11-14'],
      status: 'published',
      updatedAt: nowIso,
    },
    {
      id: 'smriti-cards',
      title: 'Smriti Cards',
      sanskritTitle: 'स्मृति-पत्राणि',
      description: 'Flip cards to pair Sanskrit Devanagari words with their meanings and visuals.',
      instructions: 'Flip two cards at a time to match every Sanskrit word with its picture.',
      enabled: true,
      order: 4,
      questionCount: 6,
      difficulty: 'easy',
      ageGroups: ['5-7', '8-10', '11-14'],
      status: 'published',
      updatedAt: nowIso,
    },
    {
      id: 'sandhi-lab',
      title: 'Sandhi Lab',
      sanskritTitle: 'सन्धि-प्रयोगशाला',
      description: 'Explore Pāṇini sūtras by combining Sanskrit words into smooth Sandhi forms.',
      instructions: 'Combine the two Sanskrit words using the highlighted Sandhi rule.',
      enabled: true,
      order: 5,
      questionCount: 8,
      difficulty: 'challenge',
      ageGroups: ['8-10', '11-14'],
      status: 'published',
      updatedAt: nowIso,
    },
    {
      id: 'word-seek',
      title: 'Word Seek',
      sanskritTitle: 'शब्द-अन्वेषणम्',
      description: 'Spot hidden Sanskrit vocabulary words inside a colorful Devanagari grid.',
      instructions: 'Find and tap the Sanskrit syllables of each word in the grid.',
      enabled: true,
      order: 6,
      questionCount: 6,
      difficulty: 'medium',
      ageGroups: ['8-10', '11-14'],
      status: 'published',
      updatedAt: nowIso,
    },
    {
      id: 'pronunciation-studio',
      title: 'Pronunciation Studio',
      sanskritTitle: 'उच्चारण-अभ्यासः',
      description: 'Speak Sanskrit words clearly with acoustic vowel-length and visarga feedback.',
      instructions: 'Listen to the voice model, then press the microphone and pronounce the Sanskrit word clearly.',
      enabled: true,
      order: 7,
      questionCount: 10,
      difficulty: 'medium',
      ageGroups: ['5-7', '8-10', '11-14'],
      status: 'published',
      updatedAt: nowIso,
    },
    {
      id: 'daily-challenge',
      title: 'Daily Sanskrit Quiz',
      sanskritTitle: 'दैनिक-प्रश्नोत्तरी',
      description: 'Quick 5-question daily mix to build your Sanskrit learning streak.',
      instructions: 'Complete today’s 5-question mix to earn bonus stars and keep your streak alive.',
      enabled: true,
      order: 8,
      questionCount: 5,
      difficulty: 'easy',
      ageGroups: ['5-7', '8-10', '11-14'],
      status: 'published',
      updatedAt: nowIso,
    },
  ];
}

function createDefaultSiteSettings(nowIso: string): DevSiteSettings {
  return {
    homepageKicker: 'Sanskrit Learning Arcade · Ages 5–14 · एकवचनम् & बहुवचनम्',
    homepageHeadline: 'Play, speak, and practise Sanskrit with Manduka.',
    navLabels: {
      arcade: 'Arcade',
      abhyasa: 'अभ्यासः',
      leaderboard: 'Ranks',
      wordbook: 'Words',
      stars: 'Study',
    },
    categoryTiles: [
      {
        id: 'abhyasa',
        title: 'अभ्यासः – Practice',
        sanskritLabel: 'अभ्यासः',
        subtitle: '4 Sections · 24 Visual Topics',
        ctaLabel: 'Open Lessons',
        visible: true,
        order: 1,
      },
      {
        id: 'arcade',
        title: 'Arcade – Games',
        sanskritLabel: 'क्रीडाङ्गणम्',
        subtitle: '6 Games · Speaking & Daily Quiz',
        ctaLabel: 'Play Games',
        visible: true,
        order: 2,
      },
      {
        id: 'wordbook',
        title: 'Words – Vocabulary',
        sanskritLabel: 'चित्रपदकोशः',
        subtitle: '15 Topics · Picture Dictionary',
        ctaLabel: 'Explore Words',
        visible: true,
        order: 3,
      },
      {
        id: 'map',
        title: 'Adventure Map',
        sanskritLabel: 'साहस-मानचित्रम्',
        subtitle: 'Unlock Sanskrit Realms',
        ctaLabel: 'Open Map',
        visible: true,
        order: 4,
      },
      {
        id: 'stars',
        title: 'Study – My Learning',
        sanskritLabel: 'मम अध्ययनम्',
        subtitle: 'Scores, Badges & Voice History',
        ctaLabel: 'My Progress',
        visible: true,
        order: 5,
      },
      {
        id: 'leaderboard',
        title: 'Ranks – Challenges',
        sanskritLabel: 'अग्रणीसूची',
        subtitle: 'Leaderboards & 1v1 Matches',
        ctaLabel: 'View Ranks',
        visible: true,
        order: 6,
      },
    ],
    themeDefault: 'system',
    ageGroupConfig: {
      enabledGroups: ['5-7', '8-10', '11-14'],
      defaultGroup: '8-10',
    },
    audioPreferences: {
      preferDeveloperRecordingsWhenPublished: true,
      autoPlayQuestionAudio: true,
      duckAmbientDuringSpeech: true,
    },
    announcement: {
      enabled: false,
      title: '',
      message: '',
      tone: 'info',
    },
    status: 'published',
    updatedAt: nowIso,
  };
}

function createSeedSanskritContent(nowIso: string): DevSanskritContentItem[] {
  const items: Omit<DevSanskritContentItem, 'order' | 'updatedAt'>[] = [
    // Sanskrit Letters
    { id: 'letter-a', category: 'letter', section: 1, title: 'Vowel अ (a)', sanskritText: 'अ', iast: 'a', englishMeaning: 'Short vowel a as in Amba', status: 'published' },
    { id: 'letter-aa', category: 'letter', section: 1, title: 'Vowel आ (ā)', sanskritText: 'आ', iast: 'ā', englishMeaning: 'Long vowel ā as in Āmram', status: 'published' },
    { id: 'letter-ka', category: 'letter', section: 1, title: 'Consonant क (ka)', sanskritText: 'क', iast: 'ka', englishMeaning: 'Velar stop ka as in Kamalam', status: 'published' },
    { id: 'letter-ga', category: 'letter', section: 1, title: 'Consonant ग (ga)', sanskritText: 'ग', iast: 'ga', englishMeaning: 'Voiced velar ga as in Gajaḥ', status: 'published' },
    // Vocabulary
    { id: 'vocab-gaja', category: 'vocabulary', section: 1, title: 'Elephant (गजः)', sanskritText: 'गजः', iast: 'gajaḥ', englishMeaning: 'Elephant', singularForm: 'गजः', pluralForm: 'गजाः', status: 'published' },
    { id: 'vocab-manduka', category: 'vocabulary', section: 1, title: 'Frog (मण्डूकः)', sanskritText: 'मण्डूकः', iast: 'maṇḍūkaḥ', englishMeaning: 'Frog', singularForm: 'मण्डूकः', pluralForm: 'मण्डूकाः', status: 'published' },
    { id: 'vocab-kamala', category: 'vocabulary', section: 1, title: 'Lotus (कमलम्)', sanskritText: 'कमलम्', iast: 'kamalam', englishMeaning: 'Lotus', singularForm: 'कमलम्', pluralForm: 'कमलानि', status: 'published' },
    { id: 'vocab-mayura', category: 'vocabulary', section: 1, title: 'Peacock (मयूरः)', sanskritText: 'मयूरः', iast: 'mayūraḥ', englishMeaning: 'Peacock', singularForm: 'मयूरः', pluralForm: 'मयूराः', status: 'published' },
    // Complete Sentences
    { id: 'sent-namaste', category: 'sentence', section: 1, title: 'Self Introduction', sanskritText: 'मम नाम आरवः। भवतः नाम किम्?', iast: 'mama nāma āravaḥ. bhavataḥ nāma kim?', englishMeaning: 'My name is Aarav. What is your name?', status: 'published' },
    { id: 'sent-samskritam', category: 'sentence', section: 3, title: 'Sanskrit Language Sentence', sanskritText: 'संस्कृतं भारतस्य प्राचीनतमा भाषा अस्ति।', iast: 'saṃskṛtaṃ bhāratasya prācīnatamā bhāṣā asti.', englishMeaning: 'Sanskrit is the most ancient language of India.', status: 'published' },
    // Grammar Examples
    { id: 'gram-shashthi-m', category: 'grammar', section: 3, title: 'Masculine Genitive (-स्य)', sanskritText: 'रामः — रामस्य पुस्तकम्।', iast: 'rāmaḥ — rāmasya pustakam.', englishMeaning: 'Rama — Rama’s book.', grammarNote: 'Use -स्य to show possession for masculine/neuter nouns.', status: 'published' },
    { id: 'gram-shashthi-f', category: 'grammar', section: 3, title: 'Feminine Genitive (-याः)', sanskritText: 'सीता — सीतायाः लेखनी।', iast: 'sītā — sītāyāḥ lekhanī.', englishMeaning: 'Sita — Sita’s pen.', grammarNote: 'Use -याः for ā-ending feminine nouns.', status: 'published' },
    // Verb Forms
    { id: 'verb-pathati', category: 'verb_form', section: 4, title: 'Present Tense (पठति)', sanskritText: 'बालकः पुस्तकं पठति।', iast: 'bālakaḥ pustakaṃ paṭhati.', englishMeaning: 'The boy reads a book.', singularForm: 'पठति', pluralForm: 'पठन्ति', status: 'published' },
    { id: 'verb-gacchatu', category: 'verb_form', section: 4, title: 'Imperative (गच्छतु)', sanskritText: 'भवान् विद्यालयं गच्छतु।', iast: 'bhavān vidyālayaṃ gacchatu.', englishMeaning: 'Please go to school.', status: 'published' },
    { id: 'verb-gacchami', category: 'verb_form', section: 4, title: 'First Person (गच्छामि)', sanskritText: 'अहं विद्यालयं गच्छामि।', iast: 'ahaṃ vidyālayaṃ gacchāmi.', englishMeaning: 'I go to school.', status: 'published' },
    // Singular & Plural Examples (Strictly Ekavacanam & Bahuvacanam ONLY)
    { id: 'vachana-balakah', category: 'vachana', section: 4, title: 'Masculine एकवचनम् → बहुवचनम्', sanskritText: 'सः बालकः। ते बालकाः।', iast: 'saḥ bālakaḥ. te bālakāḥ.', englishMeaning: 'He is a boy. They are boys.', singularForm: 'बालकः', pluralForm: 'बालकाः', status: 'published' },
    { id: 'vachana-phalam', category: 'vachana', section: 4, title: 'Neuter एकवचनम् → बहुवचनम्', sanskritText: 'तत् फलम्। तानि फलानि।', iast: 'tat phalam. tāni phalāni.', englishMeaning: 'That is a fruit. Those are fruits.', singularForm: 'फलम्', pluralForm: 'फलानि', status: 'published' },
    { id: 'vachana-mala', category: 'vachana', section: 4, title: 'Feminine एकवचनम् → बहुवचनम्', sanskritText: 'सा माला। ताः मालाः।', iast: 'sā mālā. tāḥ mālāḥ.', englishMeaning: 'That is a garland. Those are garlands.', singularForm: 'माला', pluralForm: 'मालाः', status: 'published' },
    // Instructions & Explanations
    { id: 'instr-listen', category: 'instruction', section: 1, title: 'Listen & Match Prompt', sanskritText: 'शृणुत, सम्यक् उत्तरं चिनुत।', iast: 'śṛṇuta, samyak uttaraṃ cinuta.', englishMeaning: 'Listen and choose the correct answer.', status: 'published' },
    { id: 'expl-vachana', category: 'explanation', section: 4, title: 'Singular & Plural Explanation', sanskritText: 'एकवचनम् एकस्य कृते, बहुवचनम् अनेकेषां कृते।', iast: 'ekavacanam ekasya kṛte, bahuvacanam anekeṣāṃ kṛte.', englishMeaning: 'Ekavacanam is for one; Bahuvacanam is for many.', status: 'published' },
    // Stories
    { id: 'story-manduka-1', category: 'story', section: 2, title: 'Manduka at the Lotus Pond', sanskritText: 'एकस्मिन् सरोवरे मण्डूकः वसति। सः प्रतिदिनं संस्कृतं पठति।', iast: 'ekasmin sarovare maṇḍūkaḥ vasati. saḥ pratidinaṃ saṃskṛtaṃ paṭhati.', englishMeaning: 'A frog lives in a lotus pond. He reads Sanskrit every day.', status: 'published' },
    // Subhashitas & Shlokas
    { id: 'subhashita-vidya', category: 'subhashita', section: 3, title: 'Vidyā Dadāti Vinayam', sanskritText: 'विद्या ददाति विनयं विनयाद्याति पात्रताम्। पात्रत्वाद्धनमाप्नोति धनाद्धर्मं ततः सुखम्॥', iast: 'vidyā dadāti vinayaṃ vinayādyāti pātratām.', englishMeaning: 'Knowledge gives humility; humility brings worthiness, wealth, righteousness, and happiness.', status: 'published' },
    { id: 'shloka-gita-1', category: 'shloka', section: 4, title: 'Bhagavad Gītā 1.1', sanskritText: 'धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः। मामकाः पाण्डवाश्चैव किमकुर्वत सञ्जय॥', iast: 'dharmakṣetre kurukṣetre samavetā yuyutsavaḥ.', englishMeaning: 'Assembled on the sacred field of Kurukshetra, what did they do, O Sanjaya?', status: 'published' },
    // Game Instructions
    { id: 'game-instr-manduka', category: 'game_instruction', section: null, title: 'Manduka Hop Spoken Cue', sanskritText: 'समीचीनं पदं चिनुत!', iast: 'samīcīnaṃ padaṃ cinuta!', englishMeaning: 'Choose the right word!', status: 'published' },
  ];

  return items.map((item, idx) => ({
    ...item,
    order: idx + 1,
    updatedAt: nowIso,
    previousVersion: null,
  }));
}

export class DeveloperCmsStore {
  private readonly filePath: string;
  private state: DeveloperCmsState;

  constructor(rootDir: string) {
    const dir = path.resolve(rootDir, 'abhyasa-library');
    fs.mkdirSync(dir, { recursive: true });
    this.filePath = path.join(dir, 'developer-cms.json');
    this.state = this.loadOrSeed();
  }

  private loadOrSeed(): DeveloperCmsState {
    const nowIso = new Date().toISOString();
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Partial<DeveloperCmsState>;
        if (parsed && Array.isArray(parsed.sections) && parsed.siteSettingsPublished) {
          return {
            sections: parsed.sections,
            sanskritContent: Array.isArray(parsed.sanskritContent)
              ? parsed.sanskritContent
              : createSeedSanskritContent(nowIso),
            games: Array.isArray(parsed.games) ? parsed.games : createDefaultGames(nowIso),
            siteSettingsDraft: parsed.siteSettingsDraft ?? parsed.siteSettingsPublished,
            siteSettingsPublished: parsed.siteSettingsPublished,
            siteSettingsPrevious: parsed.siteSettingsPrevious ?? null,
            globalAudioSettings: normalizeGlobalAudioSettings(parsed.globalAudioSettings, nowIso),
            auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
          };
        }
      }
    } catch {
      // Fallback to fresh defaults
    }

    const defaults = createDefaultSiteSettings(nowIso);
    const fresh: DeveloperCmsState = {
      sections: createDefaultSections(nowIso),
      sanskritContent: createSeedSanskritContent(nowIso),
      games: createDefaultGames(nowIso),
      siteSettingsDraft: defaults,
      siteSettingsPublished: defaults,
      siteSettingsPrevious: null,
      globalAudioSettings: createDefaultGlobalAudioSettings(nowIso),
      auditLog: [],
    };
    this.state = fresh;
    this.save();
    return fresh;
  }

  private save(): void {
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  public recordAudit(entry: Omit<DevAuditEntry, 'id' | 'timestamp'>): void {
    const item: DevAuditEntry = {
      id: `aud_${crypto.randomBytes(5).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.state.auditLog = [item, ...this.state.auditLog].slice(0, 300);
    this.save();
  }

  public appendAudit(entry: Omit<DevAuditEntry, 'id' | 'timestamp'>): void {
    this.recordAudit(entry);
  }

  public listAuditLog(limit = 100): DevAuditEntry[] {
    return this.state.auditLog.slice(0, Math.max(1, Math.min(300, limit)));
  }

  // ---- Sections ----
  public listSections(): DevSectionMeta[] {
    return [...this.state.sections].sort((a, b) => a.order - b.order);
  }

  public updateSection(
    sectionNum: 1 | 2 | 3 | 4,
    patch: Partial<Pick<DevSectionMeta, 'titleSanskrit' | 'titleEnglish' | 'description' | 'order' | 'enabled' | 'status'>>,
  ): { ok: true; section: DevSectionMeta } | { ok: false; status: number; error: string } {
    const sec = this.state.sections.find((s) => s.section === sectionNum);
    if (!sec) return { ok: false, status: 404, error: 'Section not found.' };

    const checkText = `${patch.titleSanskrit ?? ''} ${patch.description ?? ''}`;
    if (containsDvivachana(checkText)) {
      return {
        ok: false,
        status: 422,
        error: 'द्विवचनम् is not permitted. Maintain एकवचनम् and बहुवचनम् only.',
      };
    }

    if (typeof patch.titleSanskrit === 'string' && patch.titleSanskrit.trim()) {
      sec.titleSanskrit = patch.titleSanskrit.trim().slice(0, 120);
    }
    if (typeof patch.titleEnglish === 'string' && patch.titleEnglish.trim()) {
      sec.titleEnglish = patch.titleEnglish.trim().slice(0, 120);
    }
    if (typeof patch.description === 'string') {
      sec.description = patch.description.trim().slice(0, 240);
    }
    if (typeof patch.order === 'number' && Number.isInteger(patch.order) && patch.order >= 1 && patch.order <= 10) {
      sec.order = patch.order;
    }
    if (typeof patch.enabled === 'boolean') {
      sec.enabled = patch.enabled;
    }
    if (patch.status === 'draft' || patch.status === 'published') {
      sec.status = patch.status;
    }
    sec.updatedAt = new Date().toISOString();
    this.save();
    return { ok: true, section: sec };
  }

  // ---- Sanskrit Content Editor ----
  public listSanskritContent(category?: string, search?: string): DevSanskritContentItem[] {
    return this.state.sanskritContent
      .filter((item) => {
        if (category && category !== 'all' && item.category !== category) return false;
        if (search && search.trim()) {
          const q = search.trim().toLowerCase();
          return (
            item.title.toLowerCase().includes(q) ||
            item.sanskritText.toLowerCase().includes(q) ||
            item.englishMeaning.toLowerCase().includes(q) ||
            (item.iast?.toLowerCase().includes(q) ?? false)
          );
        }
        return true;
      })
      .sort((a, b) => a.order - b.order);
  }

  public upsertSanskritContent(input: {
    id?: string;
    category: SanskritContentCategory;
    section?: 1 | 2 | 3 | 4 | null;
    topicId?: string;
    title: string;
    sanskritText: string;
    iast?: string;
    englishMeaning: string;
    grammarNote?: string;
    singularForm?: string;
    pluralForm?: string;
    imageUrl?: string;
    videoUrl?: string;
    altText?: string;
    status?: 'draft' | 'published';
  }): { ok: true; item: DevSanskritContentItem } | { ok: false; status: number; error: string } {
    const title = String(input.title ?? '').trim().slice(0, 140);
    const sanskritText = String(input.sanskritText ?? '').trim().slice(0, 600);
    const englishMeaning = String(input.englishMeaning ?? '').trim().slice(0, 300);

    if (!title || !sanskritText) {
      return { ok: false, status: 400, error: 'Title and Sanskrit text are required.' };
    }

    const combinedCheck = `${sanskritText} ${input.singularForm ?? ''} ${input.pluralForm ?? ''} ${input.grammarNote ?? ''}`;
    if (containsDvivachana(combinedCheck)) {
      return {
        ok: false,
        status: 422,
        error: 'द्विवचनम् form detected. ShabdaFun strictly teaches एकवचनम् and बहुवचनम् only.',
      };
    }

    if (input.imageUrl && input.imageUrl.trim() && !isSafeMediaUrl(input.imageUrl)) {
      return { ok: false, status: 400, error: 'Image URL must be an uploaded library asset or safe HTTPS URL.' };
    }
    if (input.videoUrl && input.videoUrl.trim() && !isSafeMediaUrl(input.videoUrl)) {
      return { ok: false, status: 400, error: 'Video URL must be an uploaded library asset or safe HTTPS URL.' };
    }

    const nowIso = new Date().toISOString();
    const existing = input.id ? this.state.sanskritContent.find((i) => i.id === input.id) : undefined;

    if (existing) {
      existing.previousVersion = {
        title: existing.title,
        sanskritText: existing.sanskritText,
        englishMeaning: existing.englishMeaning,
        savedAt: existing.updatedAt,
      };
      existing.category = input.category;
      existing.section = input.section ?? null;
      existing.topicId = input.topicId?.trim() || undefined;
      existing.title = title;
      existing.sanskritText = sanskritText;
      existing.iast = input.iast?.trim().slice(0, 300) || undefined;
      existing.englishMeaning = englishMeaning;
      existing.grammarNote = input.grammarNote?.trim().slice(0, 320) || undefined;
      existing.singularForm = input.singularForm?.trim().slice(0, 120) || undefined;
      existing.pluralForm = input.pluralForm?.trim().slice(0, 120) || undefined;
      existing.imageUrl = input.imageUrl?.trim() || undefined;
      existing.videoUrl = input.videoUrl?.trim() || undefined;
      existing.altText = input.altText?.trim().slice(0, 200) || undefined;
      existing.status = input.status === 'published' ? 'published' : 'draft';
      existing.updatedAt = nowIso;
      this.save();
      return { ok: true, item: existing };
    }

    const newItem: DevSanskritContentItem = {
      id: `cnt_${crypto.randomBytes(5).toString('hex')}`,
      category: input.category,
      section: input.section ?? null,
      topicId: input.topicId?.trim() || undefined,
      title,
      sanskritText,
      iast: input.iast?.trim().slice(0, 300) || undefined,
      englishMeaning,
      grammarNote: input.grammarNote?.trim().slice(0, 320) || undefined,
      singularForm: input.singularForm?.trim().slice(0, 120) || undefined,
      pluralForm: input.pluralForm?.trim().slice(0, 120) || undefined,
      imageUrl: input.imageUrl?.trim() || undefined,
      videoUrl: input.videoUrl?.trim() || undefined,
      altText: input.altText?.trim().slice(0, 200) || undefined,
      status: input.status === 'published' ? 'published' : 'draft',
      order: this.state.sanskritContent.length + 1,
      updatedAt: nowIso,
      previousVersion: null,
    };
    this.state.sanskritContent.push(newItem);
    this.save();
    return { ok: true, item: newItem };
  }

  public restoreSanskritContentPrevious(
    id: string,
  ): { ok: true; item: DevSanskritContentItem } | { ok: false; status: number; error: string } {
    const item = this.state.sanskritContent.find((i) => i.id === id);
    if (!item || !item.previousVersion) {
      return { ok: false, status: 404, error: 'No previous version available to restore.' };
    }
    const prev = item.previousVersion;
    item.previousVersion = {
      title: item.title,
      sanskritText: item.sanskritText,
      englishMeaning: item.englishMeaning,
      savedAt: item.updatedAt,
    };
    item.title = prev.title;
    item.sanskritText = prev.sanskritText;
    item.englishMeaning = prev.englishMeaning;
    item.updatedAt = new Date().toISOString();
    this.save();
    return { ok: true, item };
  }

  public deleteSanskritContent(id: string): { ok: true } | { ok: false; status: number; error: string } {
    const before = this.state.sanskritContent.length;
    this.state.sanskritContent = this.state.sanskritContent.filter((i) => i.id !== id);
    if (this.state.sanskritContent.length === before) {
      return { ok: false, status: 404, error: 'Content item not found.' };
    }
    this.save();
    return { ok: true };
  }

  // ---- Games Manager ----
  public listGames(): DevGameConfig[] {
    return [...this.state.games].sort((a, b) => a.order - b.order);
  }

  public updateGame(
    id: string,
    patch: Partial<Omit<DevGameConfig, 'id' | 'updatedAt'>>,
  ): { ok: true; game: DevGameConfig } | { ok: false; status: number; error: string } {
    const game = this.state.games.find((g) => g.id === id);
    if (!game) return { ok: false, status: 404, error: 'Game not found.' };

    if (typeof patch.title === 'string' && patch.title.trim()) {
      game.title = patch.title.trim().slice(0, 80);
    }
    if (typeof patch.sanskritTitle === 'string' && patch.sanskritTitle.trim()) {
      if (containsDvivachana(patch.sanskritTitle)) {
        return { ok: false, status: 422, error: 'द्विवचनम् is not permitted.' };
      }
      game.sanskritTitle = patch.sanskritTitle.trim().slice(0, 80);
    }
    if (typeof patch.description === 'string') {
      game.description = patch.description.trim().slice(0, 260);
    }
    if (typeof patch.instructions === 'string') {
      game.instructions = patch.instructions.trim().slice(0, 400);
    }
    if (typeof patch.enabled === 'boolean') {
      game.enabled = patch.enabled;
    }
    if (typeof patch.order === 'number' && Number.isInteger(patch.order) && patch.order >= 1 && patch.order <= 20) {
      game.order = patch.order;
    }
    if (
      typeof patch.questionCount === 'number' &&
      Number.isInteger(patch.questionCount) &&
      patch.questionCount >= 3 &&
      patch.questionCount <= 30
    ) {
      game.questionCount = patch.questionCount;
    }
    if (patch.difficulty === 'easy' || patch.difficulty === 'medium' || patch.difficulty === 'challenge') {
      game.difficulty = patch.difficulty;
    }
    if (Array.isArray(patch.ageGroups)) {
      const valid = patch.ageGroups.filter(
        (g): g is '5-7' | '8-10' | '11-14' => g === '5-7' || g === '8-10' || g === '11-14',
      );
      if (valid.length > 0) game.ageGroups = valid;
    }
    if (patch.status === 'draft' || patch.status === 'published') {
      game.status = patch.status;
    }
    game.updatedAt = new Date().toISOString();
    this.save();
    return { ok: true, game };
  }

  public reorderGames(orderedIds: string[]): DevGameConfig[] {
    const byId = new Map(this.state.games.map((g) => [g.id, g]));
    const next: DevGameConfig[] = [];
    for (const id of orderedIds) {
      const g = byId.get(id as DevGameConfig['id']);
      if (g) {
        next.push(g);
        byId.delete(id as DevGameConfig['id']);
      }
    }
    for (const rem of byId.values()) next.push(rem);
    this.state.games = next.map((g, idx) => ({ ...g, order: idx + 1, updatedAt: new Date().toISOString() }));
    this.save();
    return this.listGames();
  }

  // ---- Website Appearance & Settings (Draft / Publish / Restore Previous) ----
  public getSettingsState(): {
    draft: DevSiteSettings;
    published: DevSiteSettings;
    hasPreviousVersion: boolean;
  } {
    return {
      draft: this.state.siteSettingsDraft,
      published: this.state.siteSettingsPublished,
      hasPreviousVersion: this.state.siteSettingsPrevious !== null,
    };
  }

  public saveSettingsDraft(next: DevSiteSettings): { ok: true; draft: DevSiteSettings } | { ok: false; status: number; error: string } {
    if (containsDvivachana(`${next.homepageKicker} ${next.homepageHeadline} ${next.announcement?.message ?? ''}`)) {
      return { ok: false, status: 422, error: 'द्विवचनम् is not permitted in site text.' };
    }
    const sanitized: DevSiteSettings = {
      homepageKicker: String(next.homepageKicker ?? '').trim().slice(0, 140) || this.state.siteSettingsPublished.homepageKicker,
      homepageHeadline: String(next.homepageHeadline ?? '').trim().slice(0, 140) || this.state.siteSettingsPublished.homepageHeadline,
      navLabels: {
        arcade: String(next.navLabels?.arcade ?? 'Arcade').trim().slice(0, 20) || 'Arcade',
        abhyasa: String(next.navLabels?.abhyasa ?? 'अभ्यासः').trim().slice(0, 20) || 'अभ्यासः',
        leaderboard: String(next.navLabels?.leaderboard ?? 'Ranks').trim().slice(0, 20) || 'Ranks',
        wordbook: String(next.navLabels?.wordbook ?? 'Words').trim().slice(0, 20) || 'Words',
        stars: String(next.navLabels?.stars ?? 'Study').trim().slice(0, 20) || 'Study',
      },
      categoryTiles: Array.isArray(next.categoryTiles) && next.categoryTiles.length === 6
        ? next.categoryTiles.map((t, idx) => ({
            id: t.id,
            title: String(t.title ?? '').trim().slice(0, 48) || t.id,
            sanskritLabel: String(t.sanskritLabel ?? '').trim().slice(0, 32),
            subtitle: String(t.subtitle ?? '').trim().slice(0, 80),
            ctaLabel: String(t.ctaLabel ?? '').trim().slice(0, 28) || 'Open',
            visible: Boolean(t.visible),
            order: typeof t.order === 'number' ? t.order : idx + 1,
          }))
        : this.state.siteSettingsDraft.categoryTiles,
      themeDefault:
        next.themeDefault === 'light' || next.themeDefault === 'dark' || next.themeDefault === 'system'
          ? next.themeDefault
          : 'system',
      ageGroupConfig: {
        enabledGroups:
          Array.isArray(next.ageGroupConfig?.enabledGroups) && next.ageGroupConfig.enabledGroups.length > 0
            ? next.ageGroupConfig.enabledGroups.filter(
                (g): g is '5-7' | '8-10' | '11-14' => g === '5-7' || g === '8-10' || g === '11-14',
              )
            : ['5-7', '8-10', '11-14'],
        defaultGroup:
          next.ageGroupConfig?.defaultGroup === '5-7' ||
          next.ageGroupConfig?.defaultGroup === '8-10' ||
          next.ageGroupConfig?.defaultGroup === '11-14'
            ? next.ageGroupConfig.defaultGroup
            : '8-10',
      },
      audioPreferences: {
        preferDeveloperRecordingsWhenPublished: Boolean(next.audioPreferences?.preferDeveloperRecordingsWhenPublished ?? true),
        autoPlayQuestionAudio: Boolean(next.audioPreferences?.autoPlayQuestionAudio ?? true),
        duckAmbientDuringSpeech: Boolean(next.audioPreferences?.duckAmbientDuringSpeech ?? true),
      },
      announcement: {
        enabled: Boolean(next.announcement?.enabled),
        title: String(next.announcement?.title ?? '').trim().slice(0, 80),
        message: String(next.announcement?.message ?? '').trim().slice(0, 240),
        tone:
          next.announcement?.tone === 'celebration' || next.announcement?.tone === 'update'
            ? next.announcement.tone
            : 'info',
      },
      status: 'draft',
      updatedAt: new Date().toISOString(),
    };

    this.state.siteSettingsDraft = sanitized;
    this.save();
    return { ok: true, draft: sanitized };
  }

  public publishSettings(): DevSiteSettings {
    this.state.siteSettingsPrevious = { ...this.state.siteSettingsPublished };
    const published: DevSiteSettings = {
      ...this.state.siteSettingsDraft,
      status: 'published',
      updatedAt: new Date().toISOString(),
    };
    this.state.siteSettingsDraft = published;
    this.state.siteSettingsPublished = published;
    this.save();
    return published;
  }

  public restorePreviousSettings(): { ok: true; settings: DevSiteSettings } | { ok: false; status: number; error: string } {
    if (!this.state.siteSettingsPrevious) {
      return { ok: false, status: 404, error: 'No previous settings snapshot available.' };
    }
    const restored: DevSiteSettings = {
      ...this.state.siteSettingsPrevious,
      status: 'published',
      updatedAt: new Date().toISOString(),
    };
    this.state.siteSettingsPrevious = { ...this.state.siteSettingsPublished };
    this.state.siteSettingsDraft = restored;
    this.state.siteSettingsPublished = restored;
    this.save();
    return { ok: true, settings: restored };
  }

  // ---- Developer-Only Global Audio Settings (Applied Automatically to All Learners) ----
  public getGlobalAudioSettings(): GlobalAudioSettings {
    const cur = this.state.globalAudioSettings;
    return {
      ambient: {
        tracks: { ...cur.ambient.tracks },
        volume: cur.ambient.volume,
        muted: cur.ambient.muted,
      },
      voiceVolume: cur.voiceVolume,
      voiceMuted: cur.voiceMuted,
      sfxVolume: cur.sfxVolume,
      sfxMuted: cur.sfxMuted,
      updatedAt: cur.updatedAt,
    };
  }

  public updateGlobalAudioSettings(
    payload: unknown,
    actor: string,
  ): { ok: true; settings: GlobalAudioSettings } | { ok: false; status: number; error: string } {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, status: 400, error: 'Invalid audio settings payload.' };
    }
    const obj = payload as Record<string, unknown>;
    const current = this.state.globalAudioSettings;

    const validateOptionalUnitNumber = (val: unknown, fallback: number): number | null => {
      if (val === undefined) return fallback;
      if (typeof val !== 'number' || !Number.isFinite(val)) return null;
      return Math.round(Math.max(0, Math.min(1, val)) * 1000) / 1000;
    };

    const rawAmbient =
      obj.ambient !== undefined
        ? obj.ambient && typeof obj.ambient === 'object' && !Array.isArray(obj.ambient)
          ? (obj.ambient as Record<string, unknown>)
          : null
        : {};
    if (rawAmbient === null) {
      return { ok: false, status: 400, error: 'Invalid ambient settings object.' };
    }

    const rawTracks =
      rawAmbient.tracks !== undefined
        ? rawAmbient.tracks && typeof rawAmbient.tracks === 'object' && !Array.isArray(rawAmbient.tracks)
          ? (rawAmbient.tracks as Record<string, unknown>)
          : null
        : {};
    if (rawTracks === null) {
      return { ok: false, status: 400, error: 'Invalid ambient tracks object.' };
    }

    const validateTrackBool = (val: unknown, fallback: boolean): boolean | null => {
      if (val === undefined) return fallback;
      if (typeof val !== 'boolean') return null;
      return val;
    };

    const birds = validateTrackBool(rawTracks.birds, current.ambient.tracks.birds);
    const pond = validateTrackBool(rawTracks.pond, current.ambient.tracks.pond);
    const breeze = validateTrackBool(rawTracks.breeze, current.ambient.tracks.breeze);
    const chimes = validateTrackBool(rawTracks.chimes, current.ambient.tracks.chimes);
    if (birds === null || pond === null || breeze === null || chimes === null) {
      return { ok: false, status: 400, error: 'Ambient track toggles must be booleans.' };
    }

    const ambientVolume = validateOptionalUnitNumber(rawAmbient.volume, current.ambient.volume);
    const voiceVolume = validateOptionalUnitNumber(obj.voiceVolume, current.voiceVolume);
    const sfxVolume = validateOptionalUnitNumber(obj.sfxVolume, current.sfxVolume);
    if (ambientVolume === null || voiceVolume === null || sfxVolume === null) {
      return { ok: false, status: 400, error: 'Audio volume values must be finite numbers between 0 and 1.' };
    }

    const ambientMuted = validateTrackBool(rawAmbient.muted, current.ambient.muted);
    const voiceMuted = validateTrackBool(obj.voiceMuted, current.voiceMuted);
    const sfxMuted = validateTrackBool(obj.sfxMuted, current.sfxMuted);
    if (ambientMuted === null || voiceMuted === null || sfxMuted === null) {
      return { ok: false, status: 400, error: 'Mute flags must be booleans.' };
    }

    const updated: GlobalAudioSettings = {
      ambient: {
        tracks: { birds, pond, breeze, chimes },
        volume: ambientVolume,
        muted: ambientMuted,
      },
      voiceVolume,
      voiceMuted,
      sfxVolume,
      sfxMuted,
      updatedAt: new Date().toISOString(),
    };

    this.state.globalAudioSettings = updated;
    this.recordAudit({
      actor,
      module: 'site-settings',
      action: 'update_global_audio_settings',
      summary: `Updated global audio settings (voice ${Math.round(voiceVolume * 100)}%, sfx ${Math.round(sfxVolume * 100)}%, nature ${Math.round(ambientVolume * 100)}%)`,
    });
    return { ok: true, settings: this.getGlobalAudioSettings() };
  }

  public getPublicSiteConfig(): PublicSiteConfigResponse {
    return {
      settings: this.state.siteSettingsPublished,
      games: this.listGames().filter((g) => g.status === 'published'),
      sections: this.listSections().filter((s) => s.status === 'published'),
      updatedAt: this.state.siteSettingsPublished.updatedAt,
    };
  }
}
