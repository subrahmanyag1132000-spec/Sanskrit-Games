import { CHITRA_PADA_KOSHA_RAW } from './chitraPadaKoshaData.ts';
import { SANSKRIT_NUMBER_WORDS } from './sanskritNumbersData.ts';
import { KRIYAPADA_WORDS, KRIYAPADA_WORD_IDS } from './kriyapadaWordsData.ts';
import type { KriyapadaAnimClass } from './kriyapadaLoaderData.ts';
import {
  devanagariToPhonetic,
  devanagariToRomanSearch,
  splitDevanagariSyllables,
  transliterateDevanagariToIAST,
} from '../utils/devanagari.ts';

export type DifficultyLevel = 'starter' | 'explorer' | 'scholar';

export type VachanaType = 'ekavachana' | 'bahuvachana';

export type WordCategory =
  | 'Animals & Birds'
  | 'Plants & Nature'
  | 'Body Parts'
  | 'Food & Fruits'
  | 'House & Utensils'
  | 'Clothes & Ornaments'
  | 'People & Professions'
  | 'Education & Science'
  | 'Culture, Music & Play'
  | 'Transport & Space'
  | 'Tools & Crafts'
  | 'Numbers & Fractions'
  | 'Colors & Adjectives'
  | 'Plural Words'
  | 'Kriyapadani'
  | 'Actions & Magic';

export interface SyllableTile {
  dev: string;
  rom: string;
}

export interface SanskritWord {
  id: string;
  devanagari: string;
  iast: string;
  phonetic: string;
  romanSearch: string;
  syllables: SyllableTile[];
  english: string;
  category: WordCategory;
  level: DifficultyLevel;
  vachana: VachanaType;
  emoji: string;
  funFact: string;
  accentHex: string;
  bookRef?: string;
  /** Exact integer value for Numbers entries (1..100, 200, 300, 1000) */
  numericValue?: number;
  /** Devanagari numeral representation (e.g. "१", "४२", "१००", "१०००") */
  devanagariNumeral?: string;
  /** Verified Sanskrit धातुः for क्रियापदानि verb entries (e.g. "पठ्", "आ + गम्") */
  dhatu?: string;
  /** Meaningful CSS animation key for क्रियापदानि verb entries */
  actionAnim?: KriyapadaAnimClass;
}

export interface VachanaPair {
  id: string;
  gender: 'पुंल्लिङ्गम् (Masculine)' | 'स्त्रीलिङ्गम् (Feminine)' | 'नपुंसकलिङ्गम् (Neuter)';
  singularDevanagari: string;
  singularIast: string;
  singularPhonetic: string;
  singularEnglish: string;
  pluralDevanagari: string;
  pluralIast: string;
  pluralPhonetic: string;
  pluralEnglish: string;
  emoji: string;
  grammarTip: string;
}

export type SandhiTypeId =
  | 'dirgha'
  | 'guna'
  | 'vriddhi'
  | 'yan'
  | 'ayadi'
  | 'jashtva'
  | 'shcutva'
  | 'visarga-satva';

export interface PaniniSutraInfo {
  id: SandhiTypeId;
  sandhiDevanagari: string;
  sandhiEnglish: string;
  sutraDevanagari: string;
  sutraIast: string;
  sutraRef: string;
  simpleRule: string;
  example: string;
}

export const PANINI_SUTRAS: PaniniSutraInfo[] = [
  {
    id: 'dirgha',
    sandhiDevanagari: 'सवर्णदीर्घ सन्धिः',
    sandhiEnglish: 'Savarṇa-Dīrgha Sandhi',
    sutraDevanagari: 'अकः सवर्णे दीर्घः',
    sutraIast: 'akaḥ savarṇe dīrghaḥ',
    sutraRef: 'Pāṇini 6.1.101',
    simpleRule: 'When two matching simple vowels (a/ā, i/ī, u/ū) meet, they merge into one long vowel (ā, ī, ū).',
    example: 'विद्या + आलयः = विद्यालयः',
  },
  {
    id: 'guna',
    sandhiDevanagari: 'गुण सन्धिः',
    sandhiEnglish: 'Guṇa Sandhi',
    sutraDevanagari: 'आद्गुणः',
    sutraIast: 'ādguṇaḥ',
    sutraRef: 'Pāṇini 6.1.87',
    simpleRule: 'When a or ā meets i/ī → e, u/ū → o, and ṛ → ar.',
    example: 'सूर्य + उदयः = सूर्योदयः',
  },
  {
    id: 'vriddhi',
    sandhiDevanagari: 'वृद्धि सन्धिः',
    sandhiEnglish: 'Vṛddhi Sandhi',
    sutraDevanagari: 'वृद्धिरेचि',
    sutraIast: 'vṛddhireci',
    sutraRef: 'Pāṇini 6.1.88',
    simpleRule: 'When a or ā meets e/ai → ai, and when it meets o/au → au.',
    example: 'सदा + एव = सदैव',
  },
  {
    id: 'yan',
    sandhiDevanagari: 'यण् सन्धिः',
    sandhiEnglish: 'Yaṇ Sandhi',
    sutraDevanagari: 'इको यणचि',
    sutraIast: 'iko yaṇaci',
    sutraRef: 'Pāṇini 6.1.77',
    simpleRule: 'When i/ī, u/ū, or ṛ is followed by a different vowel, it glides into y, v, or r.',
    example: 'सु + आगतम् = स्वागतम्',
  },
  {
    id: 'ayadi',
    sandhiDevanagari: 'अयादि सन्धिः',
    sandhiEnglish: 'Ayādi Sandhi',
    sutraDevanagari: 'एचोऽयवायावः',
    sutraIast: 'eco’yavāyāvaḥ',
    sutraRef: 'Pāṇini 6.1.78',
    simpleRule: 'Before any vowel: e → ay, o → av, ai → āy, and au → āv.',
    example: 'ने + अनम् = नयनम्',
  },
  {
    id: 'jashtva',
    sandhiDevanagari: 'जश्त्व व्यञ्जन सन्धिः',
    sandhiEnglish: 'Jaśtva Consonant Sandhi',
    sutraDevanagari: 'झलां जशोऽन्ते',
    sutraIast: 'jhalāṁ jaśo’nte',
    sutraRef: 'Pāṇini 8.2.39',
    simpleRule: 'A hard final consonant (k, c, ṭ, t, p) softens into its voiced partner (g, j, ḍ, d, b) before a vowel or soft sound.',
    example: 'जगत् + ईशः = जगदीशः',
  },
  {
    id: 'shcutva',
    sandhiDevanagari: 'श्चुत्व व्यञ्जन सन्धिः',
    sandhiEnglish: 'Ścutva Consonant Sandhi',
    sutraDevanagari: 'स्तोः श्चुना श्चुः',
    sutraIast: 'stoḥ ścunā ścuḥ',
    sutraRef: 'Pāṇini 8.4.40',
    simpleRule: 'Dental s or t-group consonants shift into palatal ś or c-group when they touch ś or c/ch/j.',
    example: 'सत् + चित् = सच्चित्',
  },
  {
    id: 'visarga-satva',
    sandhiDevanagari: 'विसर्ग सत्व सन्धिः',
    sandhiEnglish: 'Visarga Satva Sandhi',
    sutraDevanagari: 'विसर्जनीयस्य सः',
    sutraIast: 'visarjanīyasya saḥ',
    sutraRef: 'Pāṇini 8.3.34',
    simpleRule: 'A visarga (ः) turns into a crisp “s” (स्) when followed by a hard consonant like t or th.',
    example: 'नमः + ते = नमस्ते',
  },
];

export interface SandhiPuzzle {
  id: string;
  sandhiType: SandhiTypeId;
  partA: {
    devanagari: string;
    iast: string;
    english: string;
    emoji: string;
  };
  partB: {
    devanagari: string;
    iast: string;
    english: string;
    emoji: string;
  };
  result: {
    devanagari: string;
    iast: string;
    phonetic: string;
    english: string;
    emoji: string;
  };
  distractors: {
    devanagari: string;
    iast: string;
  }[];
  missingDistractors: {
    devanagari: string;
    iast: string;
    english: string;
    emoji: string;
  }[];
  ruleHint: string;
  level: DifficultyLevel;
}

export type GameId =
  | 'manduka-hop'
  | 'chitra-match'
  | 'shabda-blocks'
  | 'smriti-cards'
  | 'sandhi-lab'
  | 'word-seek';

export interface GameCatalogItem {
  id: GameId;
  title: string;
  sanskritTitle: string;
  tagline: string;
  ageRange: string;
  skillFocus: string;
  duration: string;
  levels: DifficultyLevel[];
  image: string;
  accentColor: string;
}

export const GAME_CATALOG: GameCatalogItem[] = [
  {
    id: 'manduka-hop',
    title: 'Manduka Hop',
    sanskritTitle: 'मण्डूकप्लवनम्',
    tagline: 'Leap across lily pads by matching Sanskrit words to their meanings and audio clues.',
    ageRange: 'Ages 8–12',
    skillFocus: 'Word Matching',
    duration: '3–6 min',
    levels: ['starter', 'explorer', 'scholar'],
    image: '/src/assets/images/game_manduka_hop_1795848752614.jpg',
    accentColor: '#059669',
  },
  {
    id: 'chitra-match',
    title: 'Chitra Tap & Match',
    sanskritTitle: 'चित्र-मिलनम्',
    tagline: 'Tap Sanskrit word tiles to match pictures and pair एकवचनम् (Singular) with बहुवचनम् (Plural)!',
    ageRange: 'Ages 8–13',
    skillFocus: 'Tap & Match · वचनम्',
    duration: '3–6 min',
    levels: ['starter', 'explorer', 'scholar'],
    image: '/src/assets/images/game_chitra_match_1796004822436.jpg',
    accentColor: '#EA580C',
  },
  {
    id: 'shabda-blocks',
    title: 'Shabda Blocks',
    sanskritTitle: 'शब्दनिर्माणम्',
    tagline: 'Snap Devanagari syllable tiles together in order to assemble authentic Sanskrit words.',
    ageRange: 'Ages 8–13',
    skillFocus: 'Syllables & Script',
    duration: '4–7 min',
    levels: ['starter', 'explorer', 'scholar'],
    image: '/src/assets/images/game_shabda_blocks_1795848753790.jpg',
    accentColor: '#D97706',
  },
  {
    id: 'smriti-cards',
    title: 'Smriti Cards',
    sanskritTitle: 'स्मृतिक्रीडा',
    tagline: 'Flip illustrated cards on the tabletop to pair each Sanskrit word with its English meaning.',
    ageRange: 'Ages 8–12',
    skillFocus: 'Memory & Recall',
    duration: '3–6 min',
    levels: ['starter', 'explorer'],
    image: '/src/assets/images/game_smriti_cards_1795848754011.jpg',
    accentColor: '#0284C7',
  },
  {
    id: 'sandhi-lab',
    title: 'Sandhi Sparks',
    sanskritTitle: 'सन्धिक्रीडा',
    tagline: 'Fuse Sanskrit words using real Pāṇini Sūtras — master Dīrgha, Guṇa, Vṛddhi, Yaṇ, Ayādi & Consonant Sandhis!',
    ageRange: 'Ages 8–14',
    skillFocus: 'Sandhi & Pāṇini Sūtras',
    duration: '4–8 min',
    levels: ['starter', 'explorer', 'scholar'],
    image: '/src/assets/images/game_sandhi_lab_1795848754564.jpg',
    accentColor: '#7C3AED',
  },
  {
    id: 'word-seek',
    title: 'Shabda Khoj',
    sanskritTitle: 'शब्दान्वेषणम्',
    tagline: 'Hunt down hidden Sanskrit treasures across phonetic or Devanagari grids with owl hints.',
    ageRange: 'Ages 8–14',
    skillFocus: 'Word Search',
    duration: '5–8 min',
    levels: ['starter', 'explorer', 'scholar'],
    image: '/src/assets/images/game_word_seek_1795848755440.jpg',
    accentColor: '#0F766E',
  },
];

type CuratedSanskritWordInput = Omit<SanskritWord, 'vachana'> & { vachana?: VachanaType };

const CURATED_SANSKRIT_WORDS: CuratedSanskritWordInput[] = [
  // ==================== ANIMALS & BIRDS (18 curated words) ====================
  {
    id: 'gaja',
    devanagari: 'गजः',
    iast: 'gajaḥ',
    phonetic: 'gajaha',
    romanSearch: 'GAJA',
    syllables: [
      { dev: 'ग', rom: 'ga' },
      { dev: 'जः', rom: 'jaḥ' },
    ],
    english: 'Elephant',
    category: 'Animals & Birds',
    level: 'starter',
    emoji: '🐘',
    funFact: 'In old stories, a friendly elephant is called Gaja — and the sound “gaj” means to trumpet loudly!',
    accentHex: '#0284C7',
  },
  {
    id: 'simha',
    devanagari: 'सिंहः',
    iast: 'siṁhaḥ',
    phonetic: 'simhaha',
    romanSearch: 'SIMHA',
    syllables: [
      { dev: 'सिं', rom: 'siṁ' },
      { dev: 'हः', rom: 'haḥ' },
    ],
    english: 'Lion',
    category: 'Animals & Birds',
    level: 'starter',
    emoji: '🦁',
    funFact: 'The city of Singapore gets its name from Siṁha (lion) + Pura (city) — “Lion City”!',
    accentHex: '#D97706',
  },
  {
    id: 'mayura',
    devanagari: 'मयूरः',
    iast: 'mayūraḥ',
    phonetic: 'mayooraha',
    romanSearch: 'MAYURA',
    syllables: [
      { dev: 'म', rom: 'ma' },
      { dev: 'यू', rom: 'yū' },
      { dev: 'रः', rom: 'raḥ' },
    ],
    english: 'Peacock',
    category: 'Animals & Birds',
    level: 'starter',
    emoji: '🦚',
    funFact: 'Peacocks love to fan their rainbow feathers and dance whenever rain clouds arrive!',
    accentHex: '#059669',
  },
  {
    id: 'manduka',
    devanagari: 'मण्डूकः',
    iast: 'maṇḍūkaḥ',
    phonetic: 'mandookaha',
    romanSearch: 'MANDUKA',
    syllables: [
      { dev: 'म', rom: 'ma' },
      { dev: 'ण्डू', rom: 'ṇḍū' },
      { dev: 'कः', rom: 'kaḥ' },
    ],
    english: 'Frog',
    category: 'Animals & Birds',
    level: 'explorer',
    emoji: '🐸',
    funFact: 'Our lily-pad hero! There is even an ancient Sanskrit poem celebrating happy singing frogs in the rain.',
    accentHex: '#16A34A',
  },
  {
    id: 'ashva',
    devanagari: 'अश्वः',
    iast: 'aśvaḥ',
    phonetic: 'ashwaha',
    romanSearch: 'ASHVA',
    syllables: [
      { dev: 'अ', rom: 'a' },
      { dev: 'श्वः', rom: 'śvaḥ' },
    ],
    english: 'Horse',
    category: 'Animals & Birds',
    level: 'starter',
    emoji: '🐴',
    funFact: 'Aśva means swift runner! It is an ancient cousin of the Latin word “equus” (like equestrian).',
    accentHex: '#B45309',
  },
  {
    id: 'matsya',
    devanagari: 'मत्स्यः',
    iast: 'matsyaḥ',
    phonetic: 'matsyaha',
    romanSearch: 'MATSYA',
    syllables: [
      { dev: 'म', rom: 'ma' },
      { dev: 'त्स्यः', rom: 'tsyaḥ' },
    ],
    english: 'Fish',
    category: 'Animals & Birds',
    level: 'explorer',
    emoji: '🐟',
    funFact: 'In yoga, the cheerful Fish Pose is called Matsyasana after this shiny swimmer.',
    accentHex: '#0284C7',
  },
  {
    id: 'shuka',
    devanagari: 'शुकः',
    iast: 'śukaḥ',
    phonetic: 'shukaha',
    romanSearch: 'SHUKA',
    syllables: [
      { dev: 'शु', rom: 'śu' },
      { dev: 'कः', rom: 'kaḥ' },
    ],
    english: 'Parrot',
    category: 'Animals & Birds',
    level: 'starter',
    emoji: '🦜',
    funFact: 'Śuka is named for its bright, glowing green feathers — from a root meaning “bright”.',
    accentHex: '#15803D',
  },
  {
    id: 'kurma',
    devanagari: 'कूर्मः',
    iast: 'kūrmaḥ',
    phonetic: 'koormaha',
    romanSearch: 'KURMA',
    syllables: [
      { dev: 'कू', rom: 'kū' },
      { dev: 'र्मः', rom: 'rmaḥ' },
    ],
    english: 'Turtle',
    category: 'Animals & Birds',
    level: 'explorer',
    emoji: '🐢',
    funFact: 'Slow and steady! Kūrma carries its cozy round shell everywhere it swims.',
    accentHex: '#0D9488',
  },
  {
    id: 'vanara',
    devanagari: 'वानरः',
    iast: 'vānaraḥ',
    phonetic: 'vaanaraha',
    romanSearch: 'VANARA',
    syllables: [
      { dev: 'वा', rom: 'vā' },
      { dev: 'न', rom: 'na' },
      { dev: 'रः', rom: 'raḥ' },
    ],
    english: 'Monkey',
    category: 'Animals & Birds',
    level: 'explorer',
    emoji: '🐒',
    funFact: 'Vānara literally means “forest dweller” — vana (forest) + nara (person)!',
    accentHex: '#C2410C',
  },
  {
    id: 'uluka',
    devanagari: 'उलूकः',
    iast: 'ulūkaḥ',
    phonetic: 'ulookaha',
    romanSearch: 'ULUKA',
    syllables: [
      { dev: 'उ', rom: 'u' },
      { dev: 'लू', rom: 'lū' },
      { dev: 'कः', rom: 'kaḥ' },
    ],
    english: 'Owl',
    category: 'Animals & Birds',
    level: 'scholar',
    emoji: '🦉',
    funFact: 'Say “u-loo-ka” out loud — it sounds just like the soft hoot of an owl at night!',
    accentHex: '#7C3AED',
  },
  {
    id: 'shashaka',
    devanagari: 'शशकः',
    iast: 'śaśakaḥ',
    phonetic: 'shashakaha',
    romanSearch: 'SHASHAKA',
    syllables: [
      { dev: 'श', rom: 'śa' },
      { dev: 'श', rom: 'śa' },
      { dev: 'कः', rom: 'kaḥ' },
    ],
    english: 'Rabbit',
    category: 'Animals & Birds',
    level: 'starter',
    emoji: '🐰',
    funFact: 'In Indian folklore, kids look up at the full moon and spot the shape of a friendly Śaśaka (rabbit)!',
    accentHex: '#EC4899',
  },
  {
    id: 'marjara',
    devanagari: 'मार्जारः',
    iast: 'mārjāraḥ',
    phonetic: 'maarjaaraha',
    romanSearch: 'MARJARA',
    syllables: [
      { dev: 'मा', rom: 'mā' },
      { dev: 'र्जा', rom: 'rjā' },
      { dev: 'रः', rom: 'raḥ' },
    ],
    english: 'Cat',
    category: 'Animals & Birds',
    level: 'explorer',
    emoji: '🐱',
    funFact: 'Mārjāra means “the one who cleans itself” — because cats are always grooming their soft paws!',
    accentHex: '#F59E0B',
  },
  {
    id: 'shunaka',
    devanagari: 'शुनकः',
    iast: 'śunakaḥ',
    phonetic: 'shunakaha',
    romanSearch: 'SHUNAKA',
    syllables: [
      { dev: 'शु', rom: 'śu' },
      { dev: 'न', rom: 'na' },
      { dev: 'कः', rom: 'kaḥ' },
    ],
    english: 'Dog',
    category: 'Animals & Birds',
    level: 'starter',
    emoji: '🐶',
    funFact: 'Śunaka is a loyal buddy! The Sanskrit root “śvan” is an ancient cousin of the English word “hound”.',
    accentHex: '#B45309',
  },
  {
    id: 'vyaghra',
    devanagari: 'व्याघ्रः',
    iast: 'vyāghraḥ',
    phonetic: 'vyaaghraha',
    romanSearch: 'VYAGHRA',
    syllables: [
      { dev: 'व्या', rom: 'vyā' },
      { dev: 'घ्रः', rom: 'ghraḥ' },
    ],
    english: 'Tiger',
    category: 'Animals & Birds',
    level: 'explorer',
    emoji: '🐯',
    funFact: 'Vyāghra means “the keen sniffer” — tigers have super sharp noses in the jungle!',
    accentHex: '#EA580C',
  },
  {
    id: 'mriga',
    devanagari: 'मृगः',
    iast: 'mṛgaḥ',
    phonetic: 'mrigaha',
    romanSearch: 'MRIGA',
    syllables: [
      { dev: 'मृ', rom: 'mṛ' },
      { dev: 'गः', rom: 'gaḥ' },
    ],
    english: 'Deer',
    category: 'Animals & Birds',
    level: 'starter',
    emoji: '🦌',
    funFact: 'Graceful forest deer are called Mṛga — quick on their hooves and gentle in nature.',
    accentHex: '#A16207',
  },
  {
    id: 'hamsa',
    devanagari: 'हंसः',
    iast: 'haṁsaḥ',
    phonetic: 'hamsaha',
    romanSearch: 'HAMSA',
    syllables: [
      { dev: 'हं', rom: 'haṁ' },
      { dev: 'सः', rom: 'saḥ' },
    ],
    english: 'Swan',
    category: 'Animals & Birds',
    level: 'starter',
    emoji: '🦢',
    funFact: 'Haṁsa is a distant cousin of the English word “goose” — and a symbol of wisdom in Sanskrit tales!',
    accentHex: '#0284C7',
  },
  {
    id: 'bhalluka',
    devanagari: 'भल्लूकः',
    iast: 'bhallūkaḥ',
    phonetic: 'bhallookaha',
    romanSearch: 'BHALLUKA',
    syllables: [
      { dev: 'भ', rom: 'bha' },
      { dev: 'ल्लू', rom: 'llū' },
      { dev: 'कः', rom: 'kaḥ' },
    ],
    english: 'Bear',
    category: 'Animals & Birds',
    level: 'explorer',
    emoji: '🐻',
    funFact: 'Ever heard of Baloo the bear in The Jungle Book? His name comes right from Bhallūka!',
    accentHex: '#92400E',
  },
  {
    id: 'kapota',
    devanagari: 'कपोतः',
    iast: 'kapotaḥ',
    phonetic: 'kapotaha',
    romanSearch: 'KAPOTA',
    syllables: [
      { dev: 'क', rom: 'ka' },
      { dev: 'पो', rom: 'po' },
      { dev: 'तः', rom: 'taḥ' },
    ],
    english: 'Dove / Pigeon',
    category: 'Animals & Birds',
    level: 'scholar',
    emoji: '🕊️',
    funFact: 'Kapota is a peaceful little bird — and Pigeon Pose in yoga is named Kapotāsana!',
    accentHex: '#64748B',
  },

  // ==================== NATURE & SKY (16 words) ====================
  {
    id: 'surya',
    devanagari: 'सूर्यः',
    iast: 'sūryaḥ',
    phonetic: 'sooryaha',
    romanSearch: 'SURYA',
    syllables: [
      { dev: 'सू', rom: 'sū' },
      { dev: 'र्यः', rom: 'ryaḥ' },
    ],
    english: 'Sun',
    category: 'Plants & Nature',
    level: 'starter',
    emoji: '☀️',
    funFact: 'Sūrya is the bright morning sun — and “Surya Namaskara” means saying hello to the Sun!',
    accentHex: '#EA580C',
  },
  {
    id: 'chandra',
    devanagari: 'चन्द्रः',
    iast: 'candraḥ',
    phonetic: 'chandraha',
    romanSearch: 'CHANDRA',
    syllables: [
      { dev: 'च', rom: 'ca' },
      { dev: 'न्द्रः', rom: 'ndraḥ' },
    ],
    english: 'Moon',
    category: 'Plants & Nature',
    level: 'starter',
    emoji: '🌙',
    funFact: 'Candra means “shining bright”! It is a distant cousin of the English word “candle”.',
    accentHex: '#2563EB',
  },
  {
    id: 'kamala',
    devanagari: 'कमलम्',
    iast: 'kamalam',
    phonetic: 'kamalam',
    romanSearch: 'KAMALA',
    syllables: [
      { dev: 'क', rom: 'ka' },
      { dev: 'म', rom: 'ma' },
      { dev: 'लम्', rom: 'lam' },
    ],
    english: 'Lotus',
    category: 'Plants & Nature',
    level: 'starter',
    emoji: '🪷',
    funFact: 'Water drops roll right off lotus petals like shiny silver pearls without sticking!',
    accentHex: '#DB2777',
  },
  {
    id: 'jala',
    devanagari: 'जलम्',
    iast: 'jalam',
    phonetic: 'jalam',
    romanSearch: 'JALA',
    syllables: [
      { dev: 'ज', rom: 'ja' },
      { dev: 'लम्', rom: 'lam' },
    ],
    english: 'Water',
    category: 'Plants & Nature',
    level: 'starter',
    emoji: '💧',
    funFact: 'Add “da” (giver) to Jala and you get Jalada — the Sanskrit word for a rain cloud!',
    accentHex: '#0284C7',
  },
  {
    id: 'vriksha',
    devanagari: 'वृक्षः',
    iast: 'vṛkṣaḥ',
    phonetic: 'vrikshaha',
    romanSearch: 'VRIKSHA',
    syllables: [
      { dev: 'वृ', rom: 'vṛ' },
      { dev: 'क्षः', rom: 'kṣaḥ' },
    ],
    english: 'Tree',
    category: 'Plants & Nature',
    level: 'explorer',
    emoji: '🌳',
    funFact: 'Can you balance on one foot? That is Vṛkṣāsana — the famous Tree Pose!',
    accentHex: '#15803D',
  },
  {
    id: 'tara',
    devanagari: 'तारा',
    iast: 'tārā',
    phonetic: 'taaraa',
    romanSearch: 'TARA',
    syllables: [
      { dev: 'ता', rom: 'tā' },
      { dev: 'रा', rom: 'rā' },
    ],
    english: 'Star',
    category: 'Plants & Nature',
    level: 'starter',
    emoji: '⭐',
    funFact: 'Listen closely: “Tārā” and the English word “Star” come from the very same ancient word!',
    accentHex: '#D97706',
  },
  {
    id: 'megha',
    devanagari: 'मेघः',
    iast: 'meghaḥ',
    phonetic: 'mayghaha',
    romanSearch: 'MEGHA',
    syllables: [
      { dev: 'मे', rom: 'me' },
      { dev: 'घः', rom: 'ghaḥ' },
    ],
    english: 'Cloud',
    category: 'Plants & Nature',
    level: 'explorer',
    emoji: '☁️',
    funFact: 'The rainy hill state Meghalaya in India means “Home of the Clouds” (Megha + Ālaya)!',
    accentHex: '#0369A1',
  },
  {
    id: 'parvata',
    devanagari: 'पर्वतः',
    iast: 'parvataḥ',
    phonetic: 'parvataha',
    romanSearch: 'PARVATA',
    syllables: [
      { dev: 'प', rom: 'pa' },
      { dev: 'र्व', rom: 'rva' },
      { dev: 'तः', rom: 'taḥ' },
    ],
    english: 'Mountain',
    category: 'Plants & Nature',
    level: 'scholar',
    emoji: '⛰️',
    funFact: 'Big snowy peaks are called Himavat or Parvata — tall ridges reaching into the clouds.',
    accentHex: '#475569',
  },
  {
    id: 'pushpa',
    devanagari: 'पुष्पम्',
    iast: 'puṣpam',
    phonetic: 'pushpam',
    romanSearch: 'PUSHPA',
    syllables: [
      { dev: 'पु', rom: 'pu' },
      { dev: 'ष्पम्', rom: 'ṣpam' },
    ],
    english: 'Flower',
    category: 'Plants & Nature',
    level: 'explorer',
    emoji: '🌸',
    funFact: 'Puṣpa comes from a Sanskrit root meaning “to bloom and open wide”.',
    accentHex: '#E11D48',
  },
  {
    id: 'nadi',
    devanagari: 'नदी',
    iast: 'nadī',
    phonetic: 'nadee',
    romanSearch: 'NADI',
    syllables: [
      { dev: 'न', rom: 'na' },
      { dev: 'दी', rom: 'dī' },
    ],
    english: 'River',
    category: 'Plants & Nature',
    level: 'starter',
    emoji: '🏞️',
    funFact: 'Nadī comes from the root “nad” meaning to sing or roar — because rushing rivers make music!',
    accentHex: '#0284C7',
  },
  {
    id: 'sagara',
    devanagari: 'सागरः',
    iast: 'sāgaraḥ',
    phonetic: 'saagaraha',
    romanSearch: 'SAGARA',
    syllables: [
      { dev: 'सा', rom: 'sā' },
      { dev: 'ग', rom: 'ga' },
      { dev: 'रः', rom: 'raḥ' },
    ],
    english: 'Ocean',
    category: 'Plants & Nature',
    level: 'explorer',
    emoji: '🌊',
    funFact: 'A huge shimmering sea where all rivers meet is called Sāgara!',
    accentHex: '#0369A1',
  },
  {
    id: 'agni',
    devanagari: 'अग्निः',
    iast: 'agniḥ',
    phonetic: 'agnihi',
    romanSearch: 'AGNI',
    syllables: [
      { dev: 'अ', rom: 'a' },
      { dev: 'ग्निः', rom: 'gniḥ' },
    ],
    english: 'Fire',
    category: 'Plants & Nature',
    level: 'starter',
    emoji: '🔥',
    funFact: 'Agni is the ancient cousin of the English words “ignite” and “igneous” rock!',
    accentHex: '#EA580C',
  },
  {
    id: 'vayu',
    devanagari: 'वायुः',
    iast: 'vāyuḥ',
    phonetic: 'vaayuhu',
    romanSearch: 'VAYU',
    syllables: [
      { dev: 'वा', rom: 'vā' },
      { dev: 'युः', rom: 'yuḥ' },
    ],
    english: 'Wind',
    category: 'Plants & Nature',
    level: 'starter',
    emoji: '💨',
    funFact: 'Vāyu comes from the root “vā” (to blow) — the gentle breeze that flies your kite!',
    accentHex: '#0EA5E9',
  },
  {
    id: 'akasha',
    devanagari: 'आकाशः',
    iast: 'ākāśaḥ',
    phonetic: 'aakaashaha',
    romanSearch: 'AKASHA',
    syllables: [
      { dev: 'आ', rom: 'ā' },
      { dev: 'का', rom: 'kā' },
      { dev: 'शः', rom: 'śaḥ' },
    ],
    english: 'Sky',
    category: 'Plants & Nature',
    level: 'explorer',
    emoji: '🌤️',
    funFact: 'Ākāśa means wide open shining space — where clouds, birds, and stars live!',
    accentHex: '#2563EB',
  },
  {
    id: 'vana',
    devanagari: 'वनम्',
    iast: 'vanam',
    phonetic: 'vanam',
    romanSearch: 'VANA',
    syllables: [
      { dev: 'व', rom: 'va' },
      { dev: 'नम्', rom: 'nam' },
    ],
    english: 'Forest',
    category: 'Plants & Nature',
    level: 'starter',
    emoji: '🌲',
    funFact: 'A leafy green forest full of animals and birds is called Vanam.',
    accentHex: '#15803D',
  },
  {
    id: 'varsha',
    devanagari: 'वर्षा',
    iast: 'varṣā',
    phonetic: 'varshaa',
    romanSearch: 'VARSHA',
    syllables: [
      { dev: 'व', rom: 'va' },
      { dev: 'र्षा', rom: 'rṣā' },
    ],
    english: 'Rain',
    category: 'Plants & Nature',
    level: 'explorer',
    emoji: '🌧️',
    funFact: 'Varṣā means rain shower — and it is also the Sanskrit word for a whole year of seasons!',
    accentHex: '#0284C7',
  },

  // ==================== COLORS & NUMBERS (14 words) ====================
  {
    id: 'nila',
    devanagari: 'नीलः',
    iast: 'nīlaḥ',
    phonetic: 'neelaha',
    romanSearch: 'NILA',
    syllables: [
      { dev: 'नी', rom: 'nī' },
      { dev: 'लः', rom: 'laḥ' },
    ],
    english: 'Blue',
    category: 'Colors & Adjectives',
    level: 'starter',
    emoji: '🔵',
    funFact: 'The word “indigo” and the name of the Nilgiri (Blue Mountains) both connect to Nīla!',
    accentHex: '#2563EB',
  },
  {
    id: 'pita',
    devanagari: 'पीतः',
    iast: 'pītaḥ',
    phonetic: 'peetaha',
    romanSearch: 'PITA',
    syllables: [
      { dev: 'पी', rom: 'pī' },
      { dev: 'तः', rom: 'taḥ' },
    ],
    english: 'Yellow',
    category: 'Colors & Adjectives',
    level: 'starter',
    emoji: '🟡',
    funFact: 'Golden marigolds and bright sunshine wear the cheerful color Pīta!',
    accentHex: '#CA8A04',
  },
  {
    id: 'harita',
    devanagari: 'हरितः',
    iast: 'haritaḥ',
    phonetic: 'haritaha',
    romanSearch: 'HARITA',
    syllables: [
      { dev: 'ह', rom: 'ha' },
      { dev: 'रि', rom: 'ri' },
      { dev: 'तः', rom: 'taḥ' },
    ],
    english: 'Green',
    category: 'Colors & Adjectives',
    level: 'explorer',
    emoji: '🟢',
    funFact: 'Fresh spring leaves, tall grass, and our frog friend are all bright Harita!',
    accentHex: '#16A34A',
  },
  {
    id: 'rakta',
    devanagari: 'रक्तः',
    iast: 'raktaḥ',
    phonetic: 'raktaha',
    romanSearch: 'RAKTA',
    syllables: [
      { dev: 'र', rom: 'ra' },
      { dev: 'क्तः', rom: 'ktaḥ' },
    ],
    english: 'Red',
    category: 'Colors & Adjectives',
    level: 'explorer',
    emoji: '🔴',
    funFact: 'Rakta is the vibrant ruby-red color of ripe berries and sunset skies.',
    accentHex: '#DC2626',
  },
  {
    id: 'shveta',
    devanagari: 'श्वेतः',
    iast: 'śvetaḥ',
    phonetic: 'shwaytaha',
    romanSearch: 'SHVETA',
    syllables: [
      { dev: 'श्वे', rom: 'śve' },
      { dev: 'तः', rom: 'taḥ' },
    ],
    english: 'White',
    category: 'Colors & Adjectives',
    level: 'explorer',
    emoji: '⚪',
    funFact: 'Say “śveta” slowly — it shares its ancient root with the English word “white”!',
    accentHex: '#64748B',
  },
  {
    id: 'krishna',
    devanagari: 'कृष्णः',
    iast: 'kṛṣṇaḥ',
    phonetic: 'krishnaha',
    romanSearch: 'KRISHNA',
    syllables: [
      { dev: 'कृ', rom: 'kṛ' },
      { dev: 'ष्णः', rom: 'ṣṇaḥ' },
    ],
    english: 'Dark / Black',
    category: 'Colors & Adjectives',
    level: 'explorer',
    emoji: '⚫',
    funFact: 'Kṛṣṇa describes the deep color of monsoon rain clouds and starry midnight skies.',
    accentHex: '#334155',
  },
  {
    id: 'eka',
    devanagari: 'एकम्',
    iast: 'ekam',
    phonetic: 'aykam',
    romanSearch: 'EKAM',
    syllables: [
      { dev: 'ए', rom: 'e' },
      { dev: 'कम्', rom: 'kam' },
    ],
    english: 'One (1)',
    category: 'Numbers & Fractions',
    level: 'starter',
    emoji: '1️⃣',
    funFact: 'Count with Sanskrit! Ekam (1), Dve (2), Trīṇi (3) — simple and musical!',
    accentHex: '#0284C7',
  },
  {
    id: 'dve',
    devanagari: 'द्वे',
    iast: 'dve',
    phonetic: 'dway',
    romanSearch: 'DVE',
    syllables: [
      { dev: 'द्वे', rom: 'dve' },
    ],
    english: 'Two (2)',
    category: 'Numbers & Fractions',
    level: 'starter',
    emoji: '2️⃣',
    funFact: 'Dve sounds a lot like “duo” and “two” — all from the same ancient number word!',
    accentHex: '#0284C7',
  },
  {
    id: 'trini',
    devanagari: 'त्रीणि',
    iast: 'trīṇi',
    phonetic: 'treeni',
    romanSearch: 'TRINI',
    syllables: [
      { dev: 'त्री', rom: 'trī' },
      { dev: 'णि', rom: 'ṇi' },
    ],
    english: 'Three (3)',
    category: 'Numbers & Fractions',
    level: 'starter',
    emoji: '3️⃣',
    funFact: 'Trīṇi starts with “tri-” — just like triangle (3 sides) and tricycle (3 wheels)!',
    accentHex: '#059669',
  },
  {
    id: 'chatvari',
    devanagari: 'चत्वारि',
    iast: 'catvāri',
    phonetic: 'chatvaari',
    romanSearch: 'CHATVARI',
    syllables: [
      { dev: 'च', rom: 'ca' },
      { dev: 'त्वा', rom: 'tvā' },
      { dev: 'रि', rom: 'ri' },
    ],
    english: 'Four (4)',
    category: 'Numbers & Fractions',
    level: 'scholar',
    emoji: '4️⃣',
    funFact: 'Chess began in ancient India as “Chaturanga” — named after Catvāri (4 parts of the board)!',
    accentHex: '#7C3AED',
  },
  {
    id: 'pancha',
    devanagari: 'पञ्च',
    iast: 'pañca',
    phonetic: 'pancha',
    romanSearch: 'PANCHA',
    syllables: [
      { dev: 'प', rom: 'pa' },
      { dev: 'ञ्च', rom: 'ñca' },
    ],
    english: 'Five (5)',
    category: 'Numbers & Fractions',
    level: 'explorer',
    emoji: '🖐️',
    funFact: 'Fruit punch got its name from “Pañca” because it was originally made with FIVE ingredients!',
    accentHex: '#7C3AED',
  },
  {
    id: 'sapta',
    devanagari: 'सप्त',
    iast: 'sapta',
    phonetic: 'sapta',
    romanSearch: 'SAPTA',
    syllables: [
      { dev: 'स', rom: 'sa' },
      { dev: 'प्त', rom: 'pta' },
    ],
    english: 'Seven (7)',
    category: 'Numbers & Fractions',
    level: 'explorer',
    emoji: '7️⃣',
    funFact: 'Sapta is a cousin of “seven” and “September” — there are 7 colors in a rainbow (Sapta-varṇa)!',
    accentHex: '#0EA5E9',
  },
  {
    id: 'nava',
    devanagari: 'नव',
    iast: 'nava',
    phonetic: 'nava',
    romanSearch: 'NAVA',
    syllables: [
      { dev: 'न', rom: 'na' },
      { dev: 'व', rom: 'va' },
    ],
    english: 'Nine (9)',
    category: 'Numbers & Fractions',
    level: 'starter',
    emoji: '9️⃣',
    funFact: 'Nava sounds just like “nine” — and fun twist: Nava also means “brand new”!',
    accentHex: '#DB2777',
  },
  {
    id: 'dasha',
    devanagari: 'दश',
    iast: 'daśa',
    phonetic: 'dasha',
    romanSearch: 'DASHA',
    syllables: [
      { dev: 'द', rom: 'da' },
      { dev: 'श', rom: 'śa' },
    ],
    english: 'Ten (10)',
    category: 'Numbers & Fractions',
    level: 'explorer',
    emoji: '🔟',
    funFact: '“Daśa” is an ancient cousin of “Deca” (as in decade = 10 years)!',
    accentHex: '#0D9488',
  },

  // ==================== FAMILY & HOME (12 words) ====================
  {
    id: 'mata',
    devanagari: 'माता',
    iast: 'mātā',
    phonetic: 'maataa',
    romanSearch: 'MATA',
    syllables: [
      { dev: 'मा', rom: 'mā' },
      { dev: 'ता', rom: 'tā' },
    ],
    english: 'Mother',
    category: 'People & Professions',
    level: 'starter',
    emoji: '👩',
    funFact: 'Mātā in Sanskrit, Mater in Latin, Mother in English — almost identical across thousands of years!',
    accentHex: '#DB2777',
  },
  {
    id: 'pita_dad',
    devanagari: 'पिता',
    iast: 'pitā',
    phonetic: 'pitaa',
    romanSearch: 'PITA',
    syllables: [
      { dev: 'पि', rom: 'pi' },
      { dev: 'ता', rom: 'tā' },
    ],
    english: 'Father',
    category: 'People & Professions',
    level: 'starter',
    emoji: '👨',
    funFact: 'Pitā means “protector” — and shares its ancient root with the English word “Father”!',
    accentHex: '#0284C7',
  },
  {
    id: 'bhrata',
    devanagari: 'भ्राता',
    iast: 'bhrātā',
    phonetic: 'bhraataa',
    romanSearch: 'BHRATA',
    syllables: [
      { dev: 'भ्रा', rom: 'bhrā' },
      { dev: 'ता', rom: 'tā' },
    ],
    english: 'Brother',
    category: 'People & Professions',
    level: 'explorer',
    emoji: '👦',
    funFact: 'Say “Bhrātā” and “Brother” side by side — they are ancient family word cousins!',
    accentHex: '#0284C7',
  },
  {
    id: 'bhagini',
    devanagari: 'भगिनी',
    iast: 'bhaginī',
    phonetic: 'bhaginee',
    romanSearch: 'BHAGINI',
    syllables: [
      { dev: 'भ', rom: 'bha' },
      { dev: 'गि', rom: 'gi' },
      { dev: 'नी', rom: 'nī' },
    ],
    english: 'Sister',
    category: 'People & Professions',
    level: 'explorer',
    emoji: '👧',
    funFact: 'Bhaginī means a lucky, caring sister who shares joy with her family.',
    accentHex: '#EC4899',
  },
  {
    id: 'mitra',
    devanagari: 'मित्रम्',
    iast: 'mitram',
    phonetic: 'mitram',
    romanSearch: 'MITRA',
    syllables: [
      { dev: 'मि', rom: 'mi' },
      { dev: 'त्रम्', rom: 'tram' },
    ],
    english: 'Friend',
    category: 'People & Professions',
    level: 'starter',
    emoji: '🤝',
    funFact: 'Mitram means a kind buddy — and it is also a warm poetic nickname for the Sun!',
    accentHex: '#059669',
  },
  {
    id: 'guru',
    devanagari: 'गुरुः',
    iast: 'guruḥ',
    phonetic: 'guruhu',
    romanSearch: 'GURU',
    syllables: [
      { dev: 'गु', rom: 'gu' },
      { dev: 'रुः', rom: 'ruḥ' },
    ],
    english: 'Teacher',
    category: 'People & Professions',
    level: 'starter',
    emoji: '👩‍🏫',
    funFact: 'Even English uses the Sanskrit word “Guru” for a wise teacher or expert!',
    accentHex: '#D97706',
  },
  {
    id: 'balaka',
    devanagari: 'बालकः',
    iast: 'bālakaḥ',
    phonetic: 'baalakaha',
    romanSearch: 'BALAKA',
    syllables: [
      { dev: 'बा', rom: 'bā' },
      { dev: 'ल', rom: 'la' },
      { dev: 'कः', rom: 'kaḥ' },
    ],
    english: 'Boy / Kid',
    category: 'People & Professions',
    level: 'starter',
    emoji: '🧒',
    funFact: 'Bālaka means a playful child — and a girl is called Bālikā (बालिका)!',
    accentHex: '#0EA5E9',
  },
  {
    id: 'griha',
    devanagari: 'गृहम्',
    iast: 'gṛham',
    phonetic: 'griham',
    romanSearch: 'GRIHA',
    syllables: [
      { dev: 'गृ', rom: 'gṛ' },
      { dev: 'हम्', rom: 'ham' },
    ],
    english: 'Home',
    category: 'House & Utensils',
    level: 'explorer',
    emoji: '🏡',
    funFact: 'A cozy house where family gathers together is called Gṛham.',
    accentHex: '#D97706',
  },
  {
    id: 'pustaka',
    devanagari: 'पुस्तकम्',
    iast: 'pustakam',
    phonetic: 'pustakam',
    romanSearch: 'PUSTAKA',
    syllables: [
      { dev: 'पु', rom: 'pu' },
      { dev: 'स्त', rom: 'sta' },
      { dev: 'कम्', rom: 'kam' },
    ],
    english: 'Book',
    category: 'House & Utensils',
    level: 'explorer',
    emoji: '📖',
    funFact: 'Put Pustaka (book) + Ālaya (house) together and you get Pustakālaya — a Library!',
    accentHex: '#2563EB',
  },
  {
    id: 'lekhan',
    devanagari: 'लेखनी',
    iast: 'lekhanī',
    phonetic: 'laykhanee',
    romanSearch: 'LEKHANI',
    syllables: [
      { dev: 'ले', rom: 'le' },
      { dev: 'ख', rom: 'kha' },
      { dev: 'नी', rom: 'nī' },
    ],
    english: 'Pen / Pencil',
    category: 'House & Utensils',
    level: 'explorer',
    emoji: '✏️',
    funFact: 'Lekhanī comes from “likh” (to write or draw) — your magic wand for drawing letters!',
    accentHex: '#0F766E',
  },
  {
    id: 'dipa',
    devanagari: 'दीपः',
    iast: 'dīpaḥ',
    phonetic: 'deepaha',
    romanSearch: 'DIPA',
    syllables: [
      { dev: 'दी', rom: 'dī' },
      { dev: 'पः', rom: 'paḥ' },
    ],
    english: 'Lamp',
    category: 'House & Utensils',
    level: 'starter',
    emoji: '🪔',
    funFact: 'The festival Diwali (Dīpāvalī) means a sparkling row of Dīpas (lamps)!',
    accentHex: '#F59E0B',
  },
  {
    id: 'nama',
    devanagari: 'नाम',
    iast: 'nāma',
    phonetic: 'naama',
    romanSearch: 'NAMA',
    syllables: [
      { dev: 'ना', rom: 'nā' },
      { dev: 'म', rom: 'ma' },
    ],
    english: 'Name',
    category: 'House & Utensils',
    level: 'starter',
    emoji: '🏷️',
    funFact: 'To introduce yourself in Sanskrit, say “Mama nāma ...” (My name is ...)!',
    accentHex: '#7C3AED',
  },

  // ==================== FOOD & FRUITS (10 words) ====================
  {
    id: 'phala',
    devanagari: 'फलम्',
    iast: 'phalam',
    phonetic: 'phalam',
    romanSearch: 'PHALA',
    syllables: [
      { dev: 'फ', rom: 'pha' },
      { dev: 'लम्', rom: 'lam' },
    ],
    english: 'Fruit',
    category: 'Food & Fruits',
    level: 'starter',
    emoji: '🍎',
    funFact: 'Phalam means a juicy ripe fruit — and it also means the happy reward of your hard work!',
    accentHex: '#DC2626',
  },
  {
    id: 'amra',
    devanagari: 'आम्रम्',
    iast: 'āmram',
    phonetic: 'aamram',
    romanSearch: 'AMRA',
    syllables: [
      { dev: 'आ', rom: 'ā' },
      { dev: 'म्रम्', rom: 'mram' },
    ],
    english: 'Mango',
    category: 'Food & Fruits',
    level: 'starter',
    emoji: '🥭',
    funFact: 'Called the King of Fruits in India, sweet summer Āmram is loved by kids and parrots alike!',
    accentHex: '#F59E0B',
  },
  {
    id: 'kadali',
    devanagari: 'कदली',
    iast: 'kadalī',
    phonetic: 'kadalee',
    romanSearch: 'KADALI',
    syllables: [
      { dev: 'क', rom: 'ka' },
      { dev: 'द', rom: 'da' },
      { dev: 'ली', rom: 'lī' },
    ],
    english: 'Banana',
    category: 'Food & Fruits',
    level: 'explorer',
    emoji: '🍌',
    funFact: 'A yummy yellow snack — and monkeys (Vānara) love spotting Kadalī trees!',
    accentHex: '#CA8A04',
  },
  {
    id: 'draksha',
    devanagari: 'द्राक्षा',
    iast: 'drākṣā',
    phonetic: 'draakshaa',
    romanSearch: 'DRAKSHA',
    syllables: [
      { dev: 'द्रा', rom: 'drā' },
      { dev: 'क्षा', rom: 'kṣā' },
    ],
    english: 'Grapes',
    category: 'Food & Fruits',
    level: 'explorer',
    emoji: '🍇',
    funFact: 'Sweet bunches of purple or green grapes are called Drākṣā in Sanskrit.',
    accentHex: '#7C3AED',
  },
  {
    id: 'dugdha',
    devanagari: 'दुग्धम्',
    iast: 'dugdham',
    phonetic: 'dugdham',
    romanSearch: 'DUGDHA',
    syllables: [
      { dev: 'दु', rom: 'du' },
      { dev: 'ग्धम्', rom: 'gdham' },
    ],
    english: 'Milk',
    category: 'Food & Fruits',
    level: 'starter',
    emoji: '🥛',
    funFact: 'Fresh warm milk is called Dugdham — great for growing strong bones!',
    accentHex: '#0284C7',
  },
  {
    id: 'madhu',
    devanagari: 'मधु',
    iast: 'madhu',
    phonetic: 'madhu',
    romanSearch: 'MADHU',
    syllables: [
      { dev: 'म', rom: 'ma' },
      { dev: 'धु', rom: 'dhu' },
    ],
    english: 'Honey',
    category: 'Food & Fruits',
    level: 'starter',
    emoji: '🍯',
    funFact: 'Madhu means golden honey — and “Madhura” means sweet like honey or a sweet melody!',
    accentHex: '#D97706',
  },
  {
    id: 'modaka',
    devanagari: 'मोदकः',
    iast: 'modakaḥ',
    phonetic: 'modakaha',
    romanSearch: 'MODAKA',
    syllables: [
      { dev: 'मो', rom: 'mo' },
      { dev: 'द', rom: 'da' },
      { dev: 'कः', rom: 'kaḥ' },
    ],
    english: 'Sweet Dumpling',
    category: 'Food & Fruits',
    level: 'explorer',
    emoji: '🥟',
    funFact: 'Modaka literally means “little ball of happiness” — from the word “moda” (joy)!',
    accentHex: '#EA580C',
  },
  {
    id: 'anna',
    devanagari: 'अन्नम्',
    iast: 'annam',
    phonetic: 'annam',
    romanSearch: 'ANNA',
    syllables: [
      { dev: 'अ', rom: 'a' },
      { dev: 'न्नम्', rom: 'nnam' },
    ],
    english: 'Food / Meal',
    category: 'Food & Fruits',
    level: 'starter',
    emoji: '🍲',
    funFact: 'Annam is the warm nourishing food that gives us energy to run and play!',
    accentHex: '#15803D',
  },
  {
    id: 'narikela',
    devanagari: 'नारिकेलः',
    iast: 'nārikelaḥ',
    phonetic: 'naarikaylaha',
    romanSearch: 'NARIKELA',
    syllables: [
      { dev: 'ना', rom: 'nā' },
      { dev: 'रि', rom: 'ri' },
      { dev: 'के', rom: 'ke' },
      { dev: 'लः', rom: 'laḥ' },
    ],
    english: 'Coconut',
    category: 'Food & Fruits',
    level: 'scholar',
    emoji: '🥥',
    funFact: 'Tall breezy coastal trees drop Nārikela — tough on the outside, cool sweet water inside!',
    accentHex: '#0F766E',
  },
  {
    id: 'sharkara',
    devanagari: 'शर्करा',
    iast: 'śarkarā',
    phonetic: 'sharkaraa',
    romanSearch: 'SHARKARA',
    syllables: [
      { dev: 'श', rom: 'śa' },
      { dev: 'र्क', rom: 'rka' },
      { dev: 'रा', rom: 'rā' },
    ],
    english: 'Sugar',
    category: 'Food & Fruits',
    level: 'scholar',
    emoji: '🍬',
    funFact: 'Surprise! The English word “sugar” traveled all the way around the world from Sanskrit Śarkarā!',
    accentHex: '#EC4899',
  },

  // ==================== ACTIONS & MAGIC (10 words) ====================
  {
    id: 'krida',
    devanagari: 'क्रीडा',
    iast: 'krīḍā',
    phonetic: 'kreedaa',
    romanSearch: 'KRIDA',
    syllables: [
      { dev: 'क्री', rom: 'krī' },
      { dev: 'डा', rom: 'ḍā' },
    ],
    english: 'Play / Game',
    category: 'Actions & Magic',
    level: 'explorer',
    emoji: '🎲',
    funFact: 'Everything you do here on ShabdaFun is Krīḍā — joyful play!',
    accentHex: '#0284C7',
  },
  {
    id: 'vidya',
    devanagari: 'विद्या',
    iast: 'vidyā',
    phonetic: 'vidyaa',
    romanSearch: 'VIDYA',
    syllables: [
      { dev: 'वि', rom: 'vi' },
      { dev: 'द्या', rom: 'dyā' },
    ],
    english: 'Knowledge',
    category: 'Actions & Magic',
    level: 'scholar',
    emoji: '💡',
    funFact: 'Vidyā comes from the root “vid” (to see and know) — the same root as English “video” and “wise”!',
    accentHex: '#D97706',
  },
  {
    id: 'gita',
    devanagari: 'गीतम्',
    iast: 'gītam',
    phonetic: 'geetam',
    romanSearch: 'GITA',
    syllables: [
      { dev: 'गी', rom: 'gī' },
      { dev: 'तम्', rom: 'tam' },
    ],
    english: 'Song',
    category: 'Actions & Magic',
    level: 'starter',
    emoji: '🎵',
    funFact: 'Sanskrit poetry was meant to be sung out loud as a happy Gītam!',
    accentHex: '#DB2777',
  },
  {
    id: 'hasati',
    devanagari: 'हसति',
    iast: 'hasati',
    phonetic: 'hasati',
    romanSearch: 'HASATI',
    syllables: [
      { dev: 'ह', rom: 'ha' },
      { dev: 'स', rom: 'sa' },
      { dev: 'ति', rom: 'ti' },
    ],
    english: 'Laughs / Smiles',
    category: 'Actions & Magic',
    level: 'scholar',
    emoji: '😄',
    funFact: 'Notice it starts with “ha” — just like “ha-ha!” when someone laughs!',
    accentHex: '#059669',
  },
  {
    id: 'pathati',
    devanagari: 'पठति',
    iast: 'paṭhati',
    phonetic: 'pathati',
    romanSearch: 'PATHATI',
    syllables: [
      { dev: 'प', rom: 'pa' },
      { dev: 'ठ', rom: 'ṭha' },
      { dev: 'ति', rom: 'ti' },
    ],
    english: 'Reads',
    category: 'Actions & Magic',
    level: 'explorer',
    emoji: '📚',
    funFact: '“Bālakaḥ paṭhati” means “The kid reads” — you can make a full Sanskrit sentence already!',
    accentHex: '#2563EB',
  },
  {
    id: 'dhavati',
    devanagari: 'धावति',
    iast: 'dhāvati',
    phonetic: 'dhaavati',
    romanSearch: 'DHAVATI',
    syllables: [
      { dev: 'धा', rom: 'dhā' },
      { dev: 'व', rom: 'va' },
      { dev: 'ति', rom: 'ti' },
    ],
    english: 'Runs',
    category: 'Actions & Magic',
    level: 'explorer',
    emoji: '🏃',
    funFact: '“Aśvaḥ dhāvati” means “The horse runs fast!” — try saying it out loud!',
    accentHex: '#EA580C',
  },
  {
    id: 'gayati',
    devanagari: 'गायति',
    iast: 'gāyati',
    phonetic: 'gaayati',
    romanSearch: 'GAYATI',
    syllables: [
      { dev: 'गा', rom: 'gā' },
      { dev: 'य', rom: 'ya' },
      { dev: 'ति', rom: 'ti' },
    ],
    english: 'Sings',
    category: 'Actions & Magic',
    level: 'explorer',
    emoji: '🎤',
    funFact: 'Gītam (song) and Gāyati (sings) are built from the same musical root “gai”!',
    accentHex: '#DB2777',
  },
  {
    id: 'nrityati',
    devanagari: 'नृत्यति',
    iast: 'nṛtyati',
    phonetic: 'nrityati',
    romanSearch: 'NRITYATI',
    syllables: [
      { dev: 'नृ', rom: 'nṛ' },
      { dev: 'त्य', rom: 'tya' },
      { dev: 'ति', rom: 'ti' },
    ],
    english: 'Dances',
    category: 'Actions & Magic',
    level: 'scholar',
    emoji: '💃',
    funFact: '“Mayūraḥ nṛtyati” means “The peacock dances!”',
    accentHex: '#7C3AED',
  },
  {
    id: 'namaste',
    devanagari: 'नमस्ते',
    iast: 'namaste',
    phonetic: 'namastay',
    romanSearch: 'NAMASTE',
    syllables: [
      { dev: 'न', rom: 'na' },
      { dev: 'म', rom: 'ma' },
      { dev: 'स्ते', rom: 'ste' },
    ],
    english: 'Hello / Respectful Greeting',
    category: 'Actions & Magic',
    level: 'starter',
    emoji: '🙏',
    funFact: 'Namaste literally means “I bow kindly to you” — the most famous Sanskrit greeting on Earth!',
    accentHex: '#D97706',
  },
  {
    id: 'shanti',
    devanagari: 'शान्तिः',
    iast: 'śāntiḥ',
    phonetic: 'shaantihi',
    romanSearch: 'SHANTI',
    syllables: [
      { dev: 'शा', rom: 'śā' },
      { dev: 'न्तिः', rom: 'ntiḥ' },
    ],
    english: 'Peace / Calm',
    category: 'Actions & Magic',
    level: 'starter',
    emoji: '🕊️',
    funFact: 'Take a deep breath — Śāntiḥ means quiet peace and calmness in your mind.',
    accentHex: '#0F766E',
  },
];

const CATEGORY_ACCENT: Record<WordCategory, string> = {
  'Animals & Birds': '#059669',
  'Plants & Nature': '#15803D',
  'Body Parts': '#E11D48',
  'Food & Fruits': '#EA580C',
  'House & Utensils': '#D97706',
  'Clothes & Ornaments': '#DB2777',
  'People & Professions': '#0284C7',
  'Education & Science': '#2563EB',
  'Culture, Music & Play': '#7C3AED',
  'Transport & Space': '#0F766E',
  'Tools & Crafts': '#B45309',
  'Numbers & Fractions': '#0369A1',
  'Colors & Adjectives': '#9333EA',
  'Plural Words': '#0D9488',
  'Kriyapadani': '#0284C7',
  'Actions & Magic': '#0284C7',
};

/**
 * Strictly excluded द्विवचनम् (Dual) entries from Chitra Pada Kosha.
 * ShabdaFun teaches ONLY एकवचनम् (Singular) and बहुवचनम् (Plural).
 */
const EXCLUDED_DVIVACHANA_ENTRY_NUMBERS = new Set<number>([
  817, 823, 829, 830, 831, 832, 834, 835, 837, 842,
  848, 849, 851, 852, 853, 855, 862, 970, 972,
]);

function isExcludedDvivachanaEntry(
  entryNum: number,
  devanagari: string,
  english: string,
  rawCategory: string,
): boolean {
  if (EXCLUDED_DVIVACHANA_ENTRY_NUMBERS.has(entryNum)) return true;
  if (rawCategory === 'Dual & Plural') {
    if (/^two\b/i.test(english.trim())) return true;
    if (/[औौ]$/.test(devanagari.trim())) return true;
  }
  return false;
}

function buildCompleteVocabulary(): SanskritWord[] {
  const byDev = new Map<string, SanskritWord>();
  const result: SanskritWord[] = [];

  for (const word of CURATED_SANSKRIT_WORDS) {
    // Skip legacy jumbled Numbers entries — replaced below by the complete verified ascending sequence
    if (word.category === 'Numbers & Fractions') continue;
    // Existing curated verb IDs (pathati, dhavati, gayati, nrityati, hasati) are emitted inside
    // KRIYAPADA_WORDS with the exact same IDs plus verified धातुः and action animation metadata.
    if (KRIYAPADA_WORD_IDS.has(word.id)) continue;
    const key = word.devanagari.trim();
    const copy: SanskritWord = {
      ...word,
      vachana: word.vachana ?? 'ekavachana',
    };
    byDev.set(key, copy);
    result.push(copy);
  }

  // Insert the complete, strictly ordered Sanskrit Numbers collection (1–100 + preserved 100, 200, 300, 1000)
  for (const numWord of SANSKRIT_NUMBER_WORDS) {
    const key = numWord.devanagari.trim();
    const copy: SanskritWord = {
      ...numWord,
      vachana: numWord.vachana ?? 'ekavachana',
    };
    byDev.set(key, copy);
    result.push(copy);
  }

  // Insert all 51 verified Sanskrit क्रियापदानि (50 धातवः + उपविशति)
  for (const verbWord of KRIYAPADA_WORDS) {
    const key = verbWord.devanagari.trim();
    const copy: SanskritWord = {
      ...verbWord,
      vachana: verbWord.vachana ?? 'ekavachana',
    };
    byDev.set(key, copy);
    result.push(copy);
  }

  for (const [entryNum, devanagari, english, rawCategory, subtopic, emoji, altDev] of CHITRA_PADA_KOSHA_RAW) {
    const key = devanagari.trim();

    // Skip legacy jumbled/incomplete Chitra Pada Kosha Numbers entries (rebuilt cleanly in SANSKRIT_NUMBER_WORDS)
    if (rawCategory === 'Numbers & Fractions') {
      continue;
    }

    // Completely exclude all द्विवचनम् (Dual) forms
    if (isExcludedDvivachanaEntry(entryNum, key, english, rawCategory)) {
      continue;
    }

    const isPluralChapter = rawCategory === 'Dual & Plural';
    const category: WordCategory = isPluralChapter ? 'Plural Words' : rawCategory;
    const vachana: VachanaType = isPluralChapter ? 'bahuvachana' : 'ekavachana';

    const existing = byDev.get(key);
    if (existing) {
      if (!existing.bookRef) {
        existing.bookRef = `Chitra Pada Kosha #${entryNum}`;
      }
      const lowerEn = existing.english.toLowerCase();
      const firstWord = english.toLowerCase().split(/[/(,]/)[0].trim();
      if (firstWord.length > 2 && !lowerEn.includes(firstWord) && existing.english.length < 28) {
        existing.english = `${existing.english} / ${english}`;
      }
      continue;
    }

    const syllables = splitDevanagariSyllables(key);
    const iast = transliterateDevanagariToIAST(key);
    const phonetic = devanagariToPhonetic(key);
    const romanSearch = devanagariToRomanSearch(key);
    const level: DifficultyLevel =
      syllables.length <= 2 ? 'starter' : syllables.length === 3 ? 'explorer' : 'scholar';

    const cleanSubtopic = subtopic.replace(/Dual\s*&\s*/gi, 'बहुवचनम् ');
    const altNote = altDev ? ` · Also called ${altDev}` : '';
    const funFact = `From संस्कृत चित्रपदकोशः (#${entryNum}, ${cleanSubtopic})${altNote}.`;

    const word: SanskritWord = {
      id: `cpk-${entryNum}`,
      devanagari: key,
      iast,
      phonetic,
      romanSearch,
      syllables,
      english,
      category,
      level,
      vachana,
      emoji,
      funFact,
      accentHex: CATEGORY_ACCENT[category],
      bookRef: `Chitra Pada Kosha #${entryNum}`,
    };

    byDev.set(key, word);
    result.push(word);
  }

  return result;
}

export const SANSKRIT_WORDS: SanskritWord[] = buildCompleteVocabulary();

/**
 * 24 Pāṇini-verified एकवचनम् (Singular) ↔ बहुवचनम् (Plural) grammar pairs.
 * Strictly excludes द्विवचनम् and honors णत्वम् (पुष्पाणि, गृहाणि, नक्षत्राणि).
 */
export const VACHANA_PAIRS: VachanaPair[] = [
  // Masculine अकारान्त पुंल्लिङ्गम् (-अः → -आः)
  {
    id: 'vp-gaja',
    gender: 'पुंल्लिङ्गम् (Masculine)',
    singularDevanagari: 'गजः',
    singularIast: 'gajaḥ',
    singularPhonetic: 'gajaha',
    singularEnglish: 'Elephant (1)',
    pluralDevanagari: 'गजाः',
    pluralIast: 'gajāḥ',
    pluralPhonetic: 'gajaaha',
    pluralEnglish: 'Elephants (Many)',
    emoji: '🐘',
    grammarTip: 'Masculine -अः becomes -आः in बहुवचनम् (गजः → गजाः).',
  },
  {
    id: 'vp-balaka',
    gender: 'पुंल्लिङ्गम् (Masculine)',
    singularDevanagari: 'बालकः',
    singularIast: 'bālakaḥ',
    singularPhonetic: 'baalakaha',
    singularEnglish: 'Boy (1)',
    pluralDevanagari: 'बालकाः',
    pluralIast: 'bālakāḥ',
    pluralPhonetic: 'baalakaaha',
    pluralEnglish: 'Boys (Many)',
    emoji: '👦',
    grammarTip: 'Masculine -अः lengthens to -आः in बहुवचनम् (बालकः → बालकाः).',
  },
  {
    id: 'vp-vriksha',
    gender: 'पुंल्लिङ्गम् (Masculine)',
    singularDevanagari: 'वृक्षः',
    singularIast: 'vṛkṣaḥ',
    singularPhonetic: 'vrikshaha',
    singularEnglish: 'Tree (1)',
    pluralDevanagari: 'वृक्षाः',
    pluralIast: 'vṛkṣāḥ',
    pluralPhonetic: 'vrikshaaha',
    pluralEnglish: 'Trees (Many)',
    emoji: '🌳',
    grammarTip: 'Masculine -अः becomes -आः in बहुवचनम् (वृक्षः → वृक्षाः).',
  },
  {
    id: 'vp-khaga',
    gender: 'पुंल्लिङ्गम् (Masculine)',
    singularDevanagari: 'खगः',
    singularIast: 'khagaḥ',
    singularPhonetic: 'khagaha',
    singularEnglish: 'Bird (1)',
    pluralDevanagari: 'खगाः',
    pluralIast: 'khagāḥ',
    pluralPhonetic: 'khagaaha',
    pluralEnglish: 'Birds (Many)',
    emoji: '🐦',
    grammarTip: 'Masculine -अः becomes -आः in बहुवचनम् (खगः → खगाः).',
  },
  {
    id: 'vp-dipa',
    gender: 'पुंल्लिङ्गम् (Masculine)',
    singularDevanagari: 'दीपः',
    singularIast: 'dīpaḥ',
    singularPhonetic: 'deepaha',
    singularEnglish: 'Lamp (1)',
    pluralDevanagari: 'दीपाः',
    pluralIast: 'dīpāḥ',
    pluralPhonetic: 'deepaaha',
    pluralEnglish: 'Lamps (Many)',
    emoji: '🪔',
    grammarTip: 'Masculine -अः becomes -आः in बहुवचनम् (दीपः → दीपाः).',
  },
  {
    id: 'vp-simha',
    gender: 'पुंल्लिङ्गम् (Masculine)',
    singularDevanagari: 'सिंहः',
    singularIast: 'siṁhaḥ',
    singularPhonetic: 'simhaha',
    singularEnglish: 'Lion (1)',
    pluralDevanagari: 'सिंहाः',
    pluralIast: 'siṁhāḥ',
    pluralPhonetic: 'simhaaha',
    pluralEnglish: 'Lions (Many)',
    emoji: '🦁',
    grammarTip: 'Masculine -अः becomes -आः in बहुवचनम् (सिंहः → सिंहाः).',
  },
  {
    id: 'vp-ashva',
    gender: 'पुंल्लिङ्गम् (Masculine)',
    singularDevanagari: 'अश्वः',
    singularIast: 'aśvaḥ',
    singularPhonetic: 'ashvaha',
    singularEnglish: 'Horse (1)',
    pluralDevanagari: 'अश्वाः',
    pluralIast: 'aśvāḥ',
    pluralPhonetic: 'ashvaaha',
    pluralEnglish: 'Horses (Many)',
    emoji: '🐎',
    grammarTip: 'Masculine -अः becomes -आः in बहुवचनम् (अश्वः → अश्वाः).',
  },
  {
    id: 'vp-shuka',
    gender: 'पुंल्लिङ्गम् (Masculine)',
    singularDevanagari: 'शुकः',
    singularIast: 'śukaḥ',
    singularPhonetic: 'shukaha',
    singularEnglish: 'Parrot (1)',
    pluralDevanagari: 'शुकाः',
    pluralIast: 'śukāḥ',
    pluralPhonetic: 'shukaaha',
    pluralEnglish: 'Parrots (Many)',
    emoji: '🦜',
    grammarTip: 'Masculine -अः becomes -आः in बहुवचनम् (शुकः → शुकाः).',
  },
  {
    id: 'vp-mriga',
    gender: 'पुंल्लिङ्गम् (Masculine)',
    singularDevanagari: 'मृगः',
    singularIast: 'mṛgaḥ',
    singularPhonetic: 'mrigaha',
    singularEnglish: 'Deer (1)',
    pluralDevanagari: 'मृगाः',
    pluralIast: 'mṛgāḥ',
    pluralPhonetic: 'mrigaaha',
    pluralEnglish: 'Deer (Many)',
    emoji: '🦌',
    grammarTip: 'Masculine -अः becomes -आः in बहुवचनम् (मृगः → मृगाः).',
  },
  {
    id: 'vp-chhatra',
    gender: 'पुंल्लिङ्गम् (Masculine)',
    singularDevanagari: 'छात्रः',
    singularIast: 'chātraḥ',
    singularPhonetic: 'chhaatraha',
    singularEnglish: 'Student (1)',
    pluralDevanagari: 'छात्राः',
    pluralIast: 'chātrāḥ',
    pluralPhonetic: 'chhaatraaha',
    pluralEnglish: 'Students (Many)',
    emoji: '🧑‍🎓',
    grammarTip: 'Masculine -अः becomes -आः in बहुवचनम् (छात्रः → छात्राः).',
  },

  // Feminine आकारान्त (-आ → -आः) & ईकारान्त (-ई → -यः)
  {
    id: 'vp-balika',
    gender: 'स्त्रीलिङ्गम् (Feminine)',
    singularDevanagari: 'बालिका',
    singularIast: 'bālikā',
    singularPhonetic: 'baalikaa',
    singularEnglish: 'Girl (1)',
    pluralDevanagari: 'बालिकाः',
    pluralIast: 'bālikāḥ',
    pluralPhonetic: 'baalikaaha',
    pluralEnglish: 'Girls (Many)',
    emoji: '👧',
    grammarTip: 'Feminine -आ adds visarga (ः) in बहुवचनम् (बालिका → बालिकाः).',
  },
  {
    id: 'vp-mala',
    gender: 'स्त्रीलिङ्गम् (Feminine)',
    singularDevanagari: 'माला',
    singularIast: 'mālā',
    singularPhonetic: 'maalaa',
    singularEnglish: 'Garland (1)',
    pluralDevanagari: 'मालाः',
    pluralIast: 'mālāḥ',
    pluralPhonetic: 'maalaaha',
    pluralEnglish: 'Garlands (Many)',
    emoji: '💐',
    grammarTip: 'Feminine -आ adds visarga (ः) in बहुवचनम् (माला → मालाः).',
  },
  {
    id: 'vp-lata',
    gender: 'स्त्रीलिङ्गम् (Feminine)',
    singularDevanagari: 'लता',
    singularIast: 'latā',
    singularPhonetic: 'lataa',
    singularEnglish: 'Creeper (1)',
    pluralDevanagari: 'लताः',
    pluralIast: 'latāḥ',
    pluralPhonetic: 'lataaha',
    pluralEnglish: 'Creepers (Many)',
    emoji: '🌿',
    grammarTip: 'Feminine -आ adds visarga (ः) in बहुवचनम् (लता → लताः).',
  },
  {
    id: 'vp-nauka',
    gender: 'स्त्रीलिङ्गम् (Feminine)',
    singularDevanagari: 'नौका',
    singularIast: 'naukā',
    singularPhonetic: 'naukaa',
    singularEnglish: 'Boat (1)',
    pluralDevanagari: 'नौकाः',
    pluralIast: 'naukāḥ',
    pluralPhonetic: 'naukaaha',
    pluralEnglish: 'Boats (Many)',
    emoji: '⛵',
    grammarTip: 'Feminine -आ adds visarga (ः) in बहुवचनम् (नौका → नौकाः).',
  },
  {
    id: 'vp-nadi',
    gender: 'स्त्रीलिङ्गम् (Feminine)',
    singularDevanagari: 'नदी',
    singularIast: 'nadī',
    singularPhonetic: 'nadee',
    singularEnglish: 'River (1)',
    pluralDevanagari: 'नद्यः',
    pluralIast: 'nadyaḥ',
    pluralPhonetic: 'nadyaha',
    pluralEnglish: 'Rivers (Many)',
    emoji: '🏞️',
    grammarTip: 'Feminine -ई glides into -यः in बहुवचनम् (नदी → नद्यः).',
  },
  {
    id: 'vp-lekhani',
    gender: 'स्त्रीलिङ्गम् (Feminine)',
    singularDevanagari: 'लेखनी',
    singularIast: 'lekhanī',
    singularPhonetic: 'lekhanee',
    singularEnglish: 'Pen (1)',
    pluralDevanagari: 'लेखन्यः',
    pluralIast: 'lekhanyaḥ',
    pluralPhonetic: 'lekhanyaha',
    pluralEnglish: 'Pens (Many)',
    emoji: '🖊️',
    grammarTip: 'Feminine -ई glides into -यः in बहुवचनम् (लेखनी → लेखन्यः).',
  },
  {
    id: 'vp-anguli',
    gender: 'स्त्रीलिङ्गम् (Feminine)',
    singularDevanagari: 'अङ्गुली',
    singularIast: 'aṅgulī',
    singularPhonetic: 'angulee',
    singularEnglish: 'Finger (1)',
    pluralDevanagari: 'अङ्गुल्यः',
    pluralIast: 'aṅgulyaḥ',
    pluralPhonetic: 'angulyaha',
    pluralEnglish: 'Fingers (Many)',
    emoji: '🖐️',
    grammarTip: 'Feminine -ई glides into -यः in बहुवचनम् (अङ्गुली → अङ्गुल्यः).',
  },

  // Neuter अकारान्त नपुंसकलिङ्गम् (-अम् → -आनि / -आणि with Pāṇini णत्वम्)
  {
    id: 'vp-phalam',
    gender: 'नपुंसकलिङ्गम् (Neuter)',
    singularDevanagari: 'फलम्',
    singularIast: 'phalam',
    singularPhonetic: 'phalam',
    singularEnglish: 'Fruit (1)',
    pluralDevanagari: 'फलानि',
    pluralIast: 'phalāni',
    pluralPhonetic: 'phalaani',
    pluralEnglish: 'Fruits (Many)',
    emoji: '🍇',
    grammarTip: 'Neuter -अम् becomes -आनि in बहुवचनम् (फलम् → फलानि).',
  },
  {
    id: 'vp-pustakam',
    gender: 'नपुंसकलिङ्गम् (Neuter)',
    singularDevanagari: 'पुस्तकम्',
    singularIast: 'pustakam',
    singularPhonetic: 'pustakam',
    singularEnglish: 'Book (1)',
    pluralDevanagari: 'पुस्तकानि',
    pluralIast: 'pustakāni',
    pluralPhonetic: 'pustakaani',
    pluralEnglish: 'Books (Many)',
    emoji: '📚',
    grammarTip: 'Neuter -अम् becomes -आनि in बहुवचनम् (पुस्तकम् → पुस्तकानि).',
  },
  {
    id: 'vp-kamalam',
    gender: 'नपुंसकलिङ्गम् (Neuter)',
    singularDevanagari: 'कमलम्',
    singularIast: 'kamalam',
    singularPhonetic: 'kamalam',
    singularEnglish: 'Lotus (1)',
    pluralDevanagari: 'कमलानि',
    pluralIast: 'kamalāni',
    pluralPhonetic: 'kamalaani',
    pluralEnglish: 'Lotuses (Many)',
    emoji: '🪷',
    grammarTip: 'Neuter -अम् becomes -आनि in बहुवचनम् (कमलम् → कमलानि).',
  },
  {
    id: 'vp-pushpam',
    gender: 'नपुंसकलिङ्गम् (Neuter)',
    singularDevanagari: 'पुष्पम्',
    singularIast: 'puṣpam',
    singularPhonetic: 'pushpam',
    singularEnglish: 'Flower (1)',
    pluralDevanagari: 'पुष्पाणि',
    pluralIast: 'puṣpāṇi',
    pluralPhonetic: 'pushpaani',
    pluralEnglish: 'Flowers (Many)',
    emoji: '🌸',
    grammarTip: 'Because of ष् before प्, Pāṇini णत्वम् turns -आनि into -आणि (पुष्पम् → पुष्पाणि).',
  },
  {
    id: 'vp-griham',
    gender: 'नपुंसकलिङ्गम् (Neuter)',
    singularDevanagari: 'गृहम्',
    singularIast: 'gṛham',
    singularPhonetic: 'griham',
    singularEnglish: 'House (1)',
    pluralDevanagari: 'गृहाणि',
    pluralIast: 'gṛhāṇi',
    pluralPhonetic: 'grihaani',
    pluralEnglish: 'Houses (Many)',
    emoji: '🏠',
    grammarTip: 'Because of ऋ, Pāṇini णत्वम् turns -आनि into -आणि (गृहम् → गृहाणि).',
  },
  {
    id: 'vp-nakshatram',
    gender: 'नपुंसकलिङ्गम् (Neuter)',
    singularDevanagari: 'नक्षत्रम्',
    singularIast: 'nakṣatram',
    singularPhonetic: 'nakshatram',
    singularEnglish: 'Star (1)',
    pluralDevanagari: 'नक्षत्राणि',
    pluralIast: 'nakṣatrāṇi',
    pluralPhonetic: 'nakshatraani',
    pluralEnglish: 'Stars (Many)',
    emoji: '⭐',
    grammarTip: 'Because of र् in त्र, Pāṇini णत्वम् turns -आनि into -आणि (नक्षत्रम् → नक्षत्राणि).',
  },
  {
    id: 'vp-parnam',
    gender: 'नपुंसकलिङ्गम् (Neuter)',
    singularDevanagari: 'पर्णम्',
    singularIast: 'parṇam',
    singularPhonetic: 'parnam',
    singularEnglish: 'Leaf (1)',
    pluralDevanagari: 'पर्णानि',
    pluralIast: 'parṇāni',
    pluralPhonetic: 'parnaani',
    pluralEnglish: 'Leaves (Many)',
    emoji: '🍃',
    grammarTip: 'Neuter -अम् becomes -आनि in बहुवचनम् (पर्णम् → पर्णानि).',
  },
];

export const SANDHI_PUZZLES: SandhiPuzzle[] = [
  // ==================== 1. SAVARNA-DIRGHA SANDHI (अकः सवर्णे दीर्घः · Pāṇini 6.1.101) ====================
  {
    id: 'vidyalaya',
    sandhiType: 'dirgha',
    partA: { devanagari: 'विद्या', iast: 'vidyā', english: 'Knowledge', emoji: '💡' },
    partB: { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home / Place', emoji: '🏛️' },
    result: {
      devanagari: 'विद्यालयः',
      iast: 'vidyālayaḥ',
      phonetic: 'vidyaalayaha',
      english: 'School',
      emoji: '🏫',
    },
    distractors: [
      { devanagari: 'विद्योदयः', iast: 'vidyodayaḥ' },
      { devanagari: 'विद्येलयः', iast: 'vidyelayaḥ' },
    ],
    missingDistractors: [
      { devanagari: 'उदयः', iast: 'udayaḥ', english: 'Rising', emoji: '🌅' },
      { devanagari: 'उत्सवः', iast: 'utsavaḥ', english: 'Festival', emoji: '🎉' },
    ],
    ruleHint: 'ā + ā merges into one long ā (विद्या + आलयः → विद्यालयः).',
    level: 'starter',
  },
  {
    id: 'himalaya',
    sandhiType: 'dirgha',
    partA: { devanagari: 'हिम', iast: 'hima', english: 'Snow', emoji: '❄️' },
    partB: { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home / Abode', emoji: '🏛️' },
    result: {
      devanagari: 'हिमालयः',
      iast: 'himālayaḥ',
      phonetic: 'himaalayaha',
      english: 'Himalayas (Home of Snow)',
      emoji: '🏔️',
    },
    distractors: [
      { devanagari: 'हिमोलयः', iast: 'himolayaḥ' },
      { devanagari: 'हिमेलयः', iast: 'himelayaḥ' },
    ],
    missingDistractors: [
      { devanagari: 'उदयः', iast: 'udayaḥ', english: 'Rising', emoji: '🌅' },
      { devanagari: 'ईशः', iast: 'īśaḥ', english: 'Lord', emoji: '👑' },
    ],
    ruleHint: 'a + ā lengthens into ā (हिम + आलयः → हिमालयः).',
    level: 'starter',
  },
  {
    id: 'suryasta',
    sandhiType: 'dirgha',
    partA: { devanagari: 'सूर्य', iast: 'sūrya', english: 'Sun', emoji: '☀️' },
    partB: { devanagari: 'अस्तः', iast: 'astaḥ', english: 'Setting / Going Down', emoji: '⬇️' },
    result: {
      devanagari: 'सूर्यास्तः',
      iast: 'sūryāstaḥ',
      phonetic: 'sooryaastaha',
      english: 'Sunset',
      emoji: '🌇',
    },
    distractors: [
      { devanagari: 'सूर्योस्तः', iast: 'sūryostaḥ' },
      { devanagari: 'सूर्येस्तः', iast: 'sūryestaḥ' },
    ],
    missingDistractors: [
      { devanagari: 'उदयः', iast: 'udayaḥ', english: 'Rising', emoji: '⬆️' },
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
    ],
    ruleHint: 'Matching short vowels a + a lengthen into ā (सूर्य + अस्तः → सूर्यास्तः).',
    level: 'starter',
  },
  {
    id: 'pustakalaya',
    sandhiType: 'dirgha',
    partA: { devanagari: 'पुस्तक', iast: 'pustaka', english: 'Book', emoji: '📖' },
    partB: { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home / Place', emoji: '🏛️' },
    result: {
      devanagari: 'पुस्तकालयः',
      iast: 'pustakālayaḥ',
      phonetic: 'pustakaalayaha',
      english: 'Library',
      emoji: '📚',
    },
    distractors: [
      { devanagari: 'पुस्तकोलयः', iast: 'pustakolayaḥ' },
      { devanagari: 'पुस्तकेलयः', iast: 'pustakelayaḥ' },
    ],
    missingDistractors: [
      { devanagari: 'उदयः', iast: 'udayaḥ', english: 'Rising', emoji: '🌅' },
      { devanagari: 'अर्थी', iast: 'arthī', english: 'Seeker', emoji: '🔍' },
    ],
    ruleHint: 'a + ā merges into long ā — creating “Home of Books”!',
    level: 'starter',
  },
  {
    id: 'devalaya',
    sandhiType: 'dirgha',
    partA: { devanagari: 'देव', iast: 'deva', english: 'Shining One / Deity', emoji: '✨' },
    partB: { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home / Place', emoji: '🏛️' },
    result: {
      devanagari: 'देवालयः',
      iast: 'devālayaḥ',
      phonetic: 'dayvaalayaha',
      english: 'Temple',
      emoji: '🛕',
    },
    distractors: [
      { devanagari: 'देवोलयः', iast: 'devolayaḥ' },
      { devanagari: 'देवेन्द्रः', iast: 'devendraḥ' },
    ],
    missingDistractors: [
      { devanagari: 'इन्द्रः', iast: 'indraḥ', english: 'King', emoji: '👑' },
      { devanagari: 'उत्सवः', iast: 'utsavaḥ', english: 'Festival', emoji: '🎉' },
    ],
    ruleHint: 'a + ā blends into long ā (देव + आलयः → देवालयः).',
    level: 'starter',
  },
  {
    id: 'dipavali',
    sandhiType: 'dirgha',
    partA: { devanagari: 'दीप', iast: 'dīpa', english: 'Lamp', emoji: '🪔' },
    partB: { devanagari: 'आवलिः', iast: 'āvaliḥ', english: 'Row / Line', emoji: '✨' },
    result: {
      devanagari: 'दीपावलिः',
      iast: 'dīpāvaliḥ',
      phonetic: 'deepaavalihi',
      english: 'Diwali (Row of Lamps)',
      emoji: '🎆',
    },
    distractors: [
      { devanagari: 'दीपोवलिः', iast: 'dīpovaliḥ' },
      { devanagari: 'दीपेवलिः', iast: 'dīpevaliḥ' },
    ],
    missingDistractors: [
      { devanagari: 'उदयः', iast: 'udayaḥ', english: 'Rising', emoji: '🌅' },
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
    ],
    ruleHint: 'a + ā merges into long ā — the Sanskrit origin of Diwali!',
    level: 'starter',
  },
  {
    id: 'vidyarthi',
    sandhiType: 'dirgha',
    partA: { devanagari: 'विद्या', iast: 'vidyā', english: 'Knowledge', emoji: '💡' },
    partB: { devanagari: 'अर्थी', iast: 'arthī', english: 'Seeker', emoji: '🔍' },
    result: {
      devanagari: 'विद्यार्थी',
      iast: 'vidyārthī',
      phonetic: 'vidyaarthee',
      english: 'Student (Seeker of Knowledge)',
      emoji: '🎒',
    },
    distractors: [
      { devanagari: 'विद्योर्थी', iast: 'vidyorthī' },
      { devanagari: 'विद्येर्थी', iast: 'vidyerthī' },
    ],
    missingDistractors: [
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
      { devanagari: 'उदयः', iast: 'udayaḥ', english: 'Rising', emoji: '🌅' },
    ],
    ruleHint: 'ā + a combines into long ā (विद्या + अर्थी → विद्यार्थी).',
    level: 'explorer',
  },
  {
    id: 'kavindra',
    sandhiType: 'dirgha',
    partA: { devanagari: 'कवि', iast: 'kavi', english: 'Poet', emoji: '🪶' },
    partB: { devanagari: 'इन्द्रः', iast: 'indraḥ', english: 'Chief / Lord', emoji: '👑' },
    result: {
      devanagari: 'कवीन्द्रः',
      iast: 'kavīndraḥ',
      phonetic: 'kaveendraha',
      english: 'King of Poets',
      emoji: '📜',
    },
    distractors: [
      { devanagari: 'कवेन्द्रः', iast: 'kavendraḥ' },
      { devanagari: 'कव्यिन्द्रः', iast: 'kavyindraḥ' },
    ],
    missingDistractors: [
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
      { devanagari: 'उदयः', iast: 'udayaḥ', english: 'Rising', emoji: '🌅' },
    ],
    ruleHint: 'Matching short vowels i + i lengthen into long ī (कवि + इन्द्रः → कवीन्द्रः).',
    level: 'explorer',
  },
  {
    id: 'gurupadesha',
    sandhiType: 'dirgha',
    partA: { devanagari: 'गुरु', iast: 'guru', english: 'Teacher', emoji: '👩‍🏫' },
    partB: { devanagari: 'उपदेशः', iast: 'upadeśaḥ', english: 'Guidance / Lesson', emoji: '🧭' },
    result: {
      devanagari: 'गुरूपदेशः',
      iast: 'gurūpadeśaḥ',
      phonetic: 'guroopadayshaha',
      english: 'Teacher’s Guidance',
      emoji: '📖',
    },
    distractors: [
      { devanagari: 'गुरोपदेशः', iast: 'guropadeśaḥ' },
      { devanagari: 'गुर्वपदेशः', iast: 'gurvapadeśaḥ' },
    ],
    missingDistractors: [
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
      { devanagari: 'आननः', iast: 'ānanaḥ', english: 'Face', emoji: '🙂' },
    ],
    ruleHint: 'Matching short vowels u + u lengthen into long ū (गुरु + उपदेशः → गुरूपदेशः).',
    level: 'explorer',
  },

  // ==================== 2. GUNA SANDHI (आद्गुणः · Pāṇini 6.1.87) ====================
  {
    id: 'suryodaya',
    sandhiType: 'guna',
    partA: { devanagari: 'सूर्य', iast: 'sūrya', english: 'Sun', emoji: '☀️' },
    partB: { devanagari: 'उदयः', iast: 'udayaḥ', english: 'Rising', emoji: '⬆️' },
    result: {
      devanagari: 'सूर्योदयः',
      iast: 'sūryodayaḥ',
      phonetic: 'sooryodayaha',
      english: 'Sunrise',
      emoji: '🌅',
    },
    distractors: [
      { devanagari: 'सूर्यादयः', iast: 'sūryādayaḥ' },
      { devanagari: 'सूर्युदयः', iast: 'sūryudayaḥ' },
    ],
    missingDistractors: [
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
      { devanagari: 'अस्तः', iast: 'astaḥ', english: 'Setting', emoji: '🌇' },
    ],
    ruleHint: 'a + u transforms into the guṇa vowel o (सूर्य + उदयः → सूर्योदयः).',
    level: 'starter',
  },
  {
    id: 'chandrodaya',
    sandhiType: 'guna',
    partA: { devanagari: 'चन्द्र', iast: 'candra', english: 'Moon', emoji: '🌙' },
    partB: { devanagari: 'उदयः', iast: 'udayaḥ', english: 'Rising', emoji: '⬆️' },
    result: {
      devanagari: 'चन्द्रोदयः',
      iast: 'candrodayaḥ',
      phonetic: 'chandrodayaha',
      english: 'Moonrise',
      emoji: '🌕',
    },
    distractors: [
      { devanagari: 'चन्द्रादयः', iast: 'candrādayaḥ' },
      { devanagari: 'चन्द्रिदयः', iast: 'candridayaḥ' },
    ],
    missingDistractors: [
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
      { devanagari: 'ईशः', iast: 'īśaḥ', english: 'Lord', emoji: '👑' },
    ],
    ruleHint: 'a + u blends into o (चन्द्र + उदयः → चन्द्रोदयः).',
    level: 'starter',
  },
  {
    id: 'mahotsava',
    sandhiType: 'guna',
    partA: { devanagari: 'महा', iast: 'mahā', english: 'Great / Big', emoji: '✨' },
    partB: { devanagari: 'उत्सवः', iast: 'utsavaḥ', english: 'Festival', emoji: '🎉' },
    result: {
      devanagari: 'महोत्सवः',
      iast: 'mahotsavaḥ',
      phonetic: 'mahotesavaha',
      english: 'Grand Festival',
      emoji: '🪅',
    },
    distractors: [
      { devanagari: 'महात्सवः', iast: 'mahātsavaḥ' },
      { devanagari: 'महुत्सवः', iast: 'mahutsavaḥ' },
    ],
    missingDistractors: [
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
      { devanagari: 'ईशः', iast: 'īśaḥ', english: 'Lord', emoji: '👑' },
    ],
    ruleHint: 'ā + u transforms into o (महा + उत्सवः → महोत्सवः).',
    level: 'explorer',
  },
  {
    id: 'balodyana',
    sandhiType: 'guna',
    partA: { devanagari: 'बाल', iast: 'bāla', english: 'Child / Kid', emoji: '🧒' },
    partB: { devanagari: 'उद्यानम्', iast: 'udyānam', english: 'Garden / Park', emoji: '🌳' },
    result: {
      devanagari: 'बालोद्यानम्',
      iast: 'bālodyānam',
      phonetic: 'baalodyaanam',
      english: 'Children’s Playground',
      emoji: '🛝',
    },
    distractors: [
      { devanagari: 'बालाद्यानम्', iast: 'bālādyānam' },
      { devanagari: 'बालुद्यानम्', iast: 'bāludyānam' },
    ],
    missingDistractors: [
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
      { devanagari: 'अर्थी', iast: 'arthī', english: 'Seeker', emoji: '🔍' },
    ],
    ruleHint: 'a + u turns into o (बाल + उद्यानम् → बालोद्यानम्).',
    level: 'starter',
  },
  {
    id: 'ganesha',
    sandhiType: 'guna',
    partA: { devanagari: 'गण', iast: 'gaṇa', english: 'Group / Community', emoji: '🙌' },
    partB: { devanagari: 'ईशः', iast: 'īśaḥ', english: 'Leader / Lord', emoji: '👑' },
    result: {
      devanagari: 'गणेशः',
      iast: 'gaṇeśaḥ',
      phonetic: 'ganayshaha',
      english: 'Ganesha (Leader of the Group)',
      emoji: '🐘',
    },
    distractors: [
      { devanagari: 'गणोशः', iast: 'gaṇośaḥ' },
      { devanagari: 'गणाशः', iast: 'gaṇāśaḥ' },
    ],
    missingDistractors: [
      { devanagari: 'उदयः', iast: 'udayaḥ', english: 'Rising', emoji: '🌅' },
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
    ],
    ruleHint: 'a + ī transforms into the guṇa vowel e (गण + ईशः → गणेशः).',
    level: 'explorer',
  },
  {
    id: 'devendra',
    sandhiType: 'guna',
    partA: { devanagari: 'देव', iast: 'deva', english: 'Shining One', emoji: '✨' },
    partB: { devanagari: 'इन्द्रः', iast: 'indraḥ', english: 'Chief / King', emoji: '👑' },
    result: {
      devanagari: 'देवेन्द्रः',
      iast: 'devendraḥ',
      phonetic: 'dayvendraha',
      english: 'King of the Devas',
      emoji: '⚡',
    },
    distractors: [
      { devanagari: 'देवोन्द्रः', iast: 'devondraḥ' },
      { devanagari: 'देवान्द्रः', iast: 'devāndraḥ' },
    ],
    missingDistractors: [
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
      { devanagari: 'उत्सवः', iast: 'utsavaḥ', english: 'Festival', emoji: '🎉' },
    ],
    ruleHint: 'a + i blends into e (देव + इन्द्रः → देवेन्द्रः).',
    level: 'explorer',
  },
  {
    id: 'maharshi',
    sandhiType: 'guna',
    partA: { devanagari: 'महा', iast: 'mahā', english: 'Great', emoji: '🌟' },
    partB: { devanagari: 'ऋषिः', iast: 'ṛṣiḥ', english: 'Sage / Scholar', emoji: '📜' },
    result: {
      devanagari: 'महर्षिः',
      iast: 'maharṣiḥ',
      phonetic: 'maharshihi',
      english: 'Great Sage',
      emoji: '🧘',
    },
    distractors: [
      { devanagari: 'महोषिः', iast: 'mahoṣiḥ' },
      { devanagari: 'महाषिः', iast: 'mahāṣiḥ' },
    ],
    missingDistractors: [
      { devanagari: 'उत्सवः', iast: 'utsavaḥ', english: 'Festival', emoji: '🎉' },
      { devanagari: 'ईशः', iast: 'īśaḥ', english: 'Lord', emoji: '👑' },
    ],
    ruleHint: 'ā + ṛ becomes ar (with उरण् रपरः 1.1.51): महा + ऋषिः → महर्षिः!',
    level: 'scholar',
  },

  // ==================== 3. VRIDDHI SANDHI (वृद्धिरेचि · Pāṇini 6.1.88) ====================
  {
    id: 'sadaiva',
    sandhiType: 'vriddhi',
    partA: { devanagari: 'सदा', iast: 'sadā', english: 'Always', emoji: '♾️' },
    partB: { devanagari: 'एव', iast: 'eva', english: 'Indeed / Truly', emoji: '✨' },
    result: {
      devanagari: 'सदैव',
      iast: 'sadaiva',
      phonetic: 'sadaiva',
      english: 'Always Indeed / Forever',
      emoji: '🌟',
    },
    distractors: [
      { devanagari: 'सदेव', iast: 'sadeva' },
      { devanagari: 'सदौव', iast: 'sadauva' },
    ],
    missingDistractors: [
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
      { devanagari: 'ओघः', iast: 'oghaḥ', english: 'Stream', emoji: '🌊' },
    ],
    ruleHint: 'ā + e rises to the vṛddhi vowel ai (सदा + एव → सदैव).',
    level: 'explorer',
  },
  {
    id: 'ekaikam',
    sandhiType: 'vriddhi',
    partA: { devanagari: 'एक', iast: 'eka', english: 'One', emoji: '1️⃣' },
    partB: { devanagari: 'एकम्', iast: 'ekam', english: 'One', emoji: '1️⃣' },
    result: {
      devanagari: 'एकैकम्',
      iast: 'ekaikam',
      phonetic: 'aykaikam',
      english: 'One by One',
      emoji: '🔢',
    },
    distractors: [
      { devanagari: 'एकेकम्', iast: 'ekekam' },
      { devanagari: 'एकौकम्', iast: 'ekaukam' },
    ],
    missingDistractors: [
      { devanagari: 'उदयः', iast: 'udayaḥ', english: 'Rising', emoji: '🌅' },
      { devanagari: 'औषधम्', iast: 'auṣadham', english: 'Medicine', emoji: '🌿' },
    ],
    ruleHint: 'a + e strengthens into ai (एक + एकम् → एकैकम्).',
    level: 'explorer',
  },
  {
    id: 'jalaugha',
    sandhiType: 'vriddhi',
    partA: { devanagari: 'जल', iast: 'jala', english: 'Water', emoji: '💧' },
    partB: { devanagari: 'ओघः', iast: 'oghaḥ', english: 'Stream / Flow', emoji: '🌊' },
    result: {
      devanagari: 'जलौघः',
      iast: 'jalaughaḥ',
      phonetic: 'jalaughaha',
      english: 'Rushing Stream of Water',
      emoji: '🏞️',
    },
    distractors: [
      { devanagari: 'जलैघः', iast: 'jalaighaḥ' },
      { devanagari: 'जलोघः', iast: 'jaloghaḥ' },
    ],
    missingDistractors: [
      { devanagari: 'एव', iast: 'eva', english: 'Indeed', emoji: '✨' },
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
    ],
    ruleHint: 'a + o strengthens into the vṛddhi vowel au (जल + ओघः → जलौघः).',
    level: 'scholar',
  },
  {
    id: 'mahaushadham',
    sandhiType: 'vriddhi',
    partA: { devanagari: 'महा', iast: 'mahā', english: 'Great', emoji: '🌟' },
    partB: { devanagari: 'औषधम्', iast: 'auṣadham', english: 'Herbal Medicine', emoji: '🌿' },
    result: {
      devanagari: 'महौषधम्',
      iast: 'mahauṣadham',
      phonetic: 'mahaushadham',
      english: 'Great Remedy',
      emoji: '🧪',
    },
    distractors: [
      { devanagari: 'महोशधम्', iast: 'mahośadham' },
      { devanagari: 'महोषधम्', iast: 'mahoṣadham' },
    ],
    missingDistractors: [
      { devanagari: 'उत्सवः', iast: 'utsavaḥ', english: 'Festival', emoji: '🎉' },
      { devanagari: 'ऋषिः', iast: 'ṛṣiḥ', english: 'Sage', emoji: '📜' },
    ],
    ruleHint: 'ā + au merges into vṛddhi au (महा + औषधम् → महौषधम्).',
    level: 'scholar',
  },

  // ==================== 4. YAN SANDHI (इको यणचि · Pāṇini 6.1.77) ====================
  {
    id: 'svagatam',
    sandhiType: 'yan',
    partA: { devanagari: 'सु', iast: 'su', english: 'Good / Warm', emoji: '😊' },
    partB: { devanagari: 'आगतम्', iast: 'āgatam', english: 'Arrival / Coming', emoji: '🚪' },
    result: {
      devanagari: 'स्वागतम्',
      iast: 'svāgatam',
      phonetic: 'svaagatam',
      english: 'Welcome!',
      emoji: '🎉',
    },
    distractors: [
      { devanagari: 'सूगतम्', iast: 'sūgatam' },
      { devanagari: 'सोआगतम्', iast: 'soāgatam' },
    ],
    missingDistractors: [
      { devanagari: 'उपदेशः', iast: 'upadeśaḥ', english: 'Lesson', emoji: '🧭' },
      { devanagari: 'एव', iast: 'eva', english: 'Indeed', emoji: '✨' },
    ],
    ruleHint: 'u before a different vowel (ā) glides into v (सु + आगतम् → स्वागतम्)!',
    level: 'starter',
  },
  {
    id: 'ityadi',
    sandhiType: 'yan',
    partA: { devanagari: 'इति', iast: 'iti', english: 'Thus / Like this', emoji: '💬' },
    partB: { devanagari: 'आदि', iast: 'ādi', english: 'Beginning / Etc.', emoji: '📋' },
    result: {
      devanagari: 'इत्यादि',
      iast: 'ityādi',
      phonetic: 'ityaadi',
      english: 'And So On (Etcetera)',
      emoji: '➕',
    },
    distractors: [
      { devanagari: 'इतीदि', iast: 'itīdi' },
      { devanagari: 'इतेदि', iast: 'itedi' },
    ],
    missingDistractors: [
      { devanagari: 'इन्द्रः', iast: 'indraḥ', english: 'King', emoji: '👑' },
      { devanagari: 'उदयः', iast: 'udayaḥ', english: 'Rising', emoji: '🌅' },
    ],
    ruleHint: 'i before ā glides into y (इति + आदि → इत्यादि).',
    level: 'explorer',
  },
  {
    id: 'pratyekam',
    sandhiType: 'yan',
    partA: { devanagari: 'प्रति', iast: 'prati', english: 'Toward / Every', emoji: '🔁' },
    partB: { devanagari: 'एकम्', iast: 'ekam', english: 'One', emoji: '1️⃣' },
    result: {
      devanagari: 'प्रत्येकम्',
      iast: 'pratyekam',
      phonetic: 'pratyaykam',
      english: 'Each and Every One',
      emoji: '🎯',
    },
    distractors: [
      { devanagari: 'प्रतीकम्', iast: 'pratīkam' },
      { devanagari: 'प्रतेकम्', iast: 'pratekam' },
    ],
    missingDistractors: [
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
      { devanagari: 'अस्तः', iast: 'astaḥ', english: 'Setting', emoji: '🌇' },
    ],
    ruleHint: 'i before e glides into y (प्रति + एकम् → प्रत्येकम्).',
    level: 'explorer',
  },

  // ==================== 5. AYADI SANDHI (एचोऽयवायावः · Pāṇini 6.1.78) ====================
  {
    id: 'nayanam',
    sandhiType: 'ayadi',
    partA: { devanagari: 'ने', iast: 'ne', english: 'To Lead / Guide', emoji: '🧭' },
    partB: { devanagari: 'अनम्', iast: 'anam', english: 'Instrument of', emoji: '✨' },
    result: {
      devanagari: 'नयनम्',
      iast: 'nayanam',
      phonetic: 'nayanam',
      english: 'Eye (That Which Guides Us)',
      emoji: '👁️',
    },
    distractors: [
      { devanagari: 'नवनम्', iast: 'navanam' },
      { devanagari: 'नायनम्', iast: 'nāyanam' },
    ],
    missingDistractors: [
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
      { devanagari: 'ईशः', iast: 'īśaḥ', english: 'Lord', emoji: '👑' },
    ],
    ruleHint: 'e before a expands into ay (ने + अनम् → नयनम्).',
    level: 'scholar',
  },
  {
    id: 'pavanah',
    sandhiType: 'ayadi',
    partA: { devanagari: 'पो', iast: 'po', english: 'To Purify / Blow', emoji: '🍃' },
    partB: { devanagari: 'अनः', iast: 'anaḥ', english: 'Doer / Agent', emoji: '✨' },
    result: {
      devanagari: 'पवनः',
      iast: 'pavanaḥ',
      phonetic: 'pavanaha',
      english: 'Breeze / Wind',
      emoji: '💨',
    },
    distractors: [
      { devanagari: 'पयनः', iast: 'payanaḥ' },
      { devanagari: 'पावनः', iast: 'pāvanaḥ' },
    ],
    missingDistractors: [
      { devanagari: 'अकः', iast: 'akaḥ', english: 'Maker', emoji: '🛠️' },
      { devanagari: 'उदयः', iast: 'udayaḥ', english: 'Rising', emoji: '🌅' },
    ],
    ruleHint: 'o before a expands into av (पो + अनः → पवनः).',
    level: 'scholar',
  },
  {
    id: 'gayakah',
    sandhiType: 'ayadi',
    partA: { devanagari: 'गै', iast: 'gai', english: 'To Sing', emoji: '🎵' },
    partB: { devanagari: 'अकः', iast: 'akaḥ', english: 'One Who Does', emoji: '🎤' },
    result: {
      devanagari: 'गायकः',
      iast: 'gāyakaḥ',
      phonetic: 'gaayakaha',
      english: 'Singer',
      emoji: '🎶',
    },
    distractors: [
      { devanagari: 'गयकः', iast: 'gayakaḥ' },
      { devanagari: 'गावकः', iast: 'gāvakaḥ' },
    ],
    missingDistractors: [
      { devanagari: 'अनम्', iast: 'anam', english: 'Instrument', emoji: '✨' },
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
    ],
    ruleHint: 'ai before a expands into āy (गै + अकः → गायकः).',
    level: 'scholar',
  },

  // ==================== 6. JASHTVA CONSONANT SANDHI (झलां जशोऽन्ते · Pāṇini 8.2.39) ====================
  {
    id: 'jagadisha',
    sandhiType: 'jashtva',
    partA: { devanagari: 'जगत्', iast: 'jagat', english: 'World / Universe', emoji: '🌍' },
    partB: { devanagari: 'ईशः', iast: 'īśaḥ', english: 'Lord / Ruler', emoji: '👑' },
    result: {
      devanagari: 'जगदीशः',
      iast: 'jagadīśaḥ',
      phonetic: 'jagadeeshaha',
      english: 'Lord of the Universe',
      emoji: '🌌',
    },
    distractors: [
      { devanagari: 'जगतीशः', iast: 'jagatīśaḥ' },
      { devanagari: 'जगचेशः', iast: 'jagaceśaḥ' },
    ],
    missingDistractors: [
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
      { devanagari: 'चित्', iast: 'cit', english: 'Awareness', emoji: '💡' },
    ],
    ruleHint: 'Final hard t (त्) softens into voiced d (द्) before ī (जगत् + ईशः → जगदीशः).',
    level: 'explorer',
  },
  {
    id: 'vagisha',
    sandhiType: 'jashtva',
    partA: { devanagari: 'वाक्', iast: 'vāk', english: 'Speech / Voice', emoji: '🗣️' },
    partB: { devanagari: 'ईशः', iast: 'īśaḥ', english: 'Master / Lord', emoji: '👑' },
    result: {
      devanagari: 'वागीशः',
      iast: 'vāgīśaḥ',
      phonetic: 'vaageeshaha',
      english: 'Master of Speech',
      emoji: '🎙️',
    },
    distractors: [
      { devanagari: 'वाकीशः', iast: 'vākīśaḥ' },
      { devanagari: 'वाचेशः', iast: 'vāceśaḥ' },
    ],
    missingDistractors: [
      { devanagari: 'अर्थम्', iast: 'artham', english: 'Meaning', emoji: '📖' },
      { devanagari: 'उदयः', iast: 'udayaḥ', english: 'Rising', emoji: '🌅' },
    ],
    ruleHint: 'Final hard k (क्) softens into voiced g (ग्) before ī (वाक् + ईशः → वागीशः).',
    level: 'scholar',
  },

  // ==================== 7. SHCUTVA CONSONANT SANDHI (स्तोः श्चुना श्चुः · Pāṇini 8.4.40) ====================
  {
    id: 'saccit',
    sandhiType: 'shcutva',
    partA: { devanagari: 'सत्', iast: 'sat', english: 'Truth / Goodness', emoji: '💎' },
    partB: { devanagari: 'चित्', iast: 'cit', english: 'Awareness / Mind', emoji: '🧠' },
    result: {
      devanagari: 'सच्चित्',
      iast: 'saccit',
      phonetic: 'sachchit',
      english: 'Truth & Awareness',
      emoji: '✨',
    },
    distractors: [
      { devanagari: 'सत्चित्', iast: 'satcit' },
      { devanagari: 'सद्चित्', iast: 'sadcit' },
    ],
    missingDistractors: [
      { devanagari: 'ईशः', iast: 'īśaḥ', english: 'Lord', emoji: '👑' },
      { devanagari: 'ते', iast: 'te', english: 'To You', emoji: '🙏' },
    ],
    ruleHint: 'Dental t (त्) transforms to match palatal c (च्): सत् + चित् → सच्चित्!',
    level: 'scholar',
  },

  // ==================== 8. VISARGA SATVA SANDHI (विसर्जनीयस्य सः · Pāṇini 8.3.34) ====================
  {
    id: 'namaste_sandhi',
    sandhiType: 'visarga-satva',
    partA: { devanagari: 'नमः', iast: 'namaḥ', english: 'Respectful Bow', emoji: '🙏' },
    partB: { devanagari: 'ते', iast: 'te', english: 'To You', emoji: '🤝' },
    result: {
      devanagari: 'नमस्ते',
      iast: 'namaste',
      phonetic: 'namastay',
      english: 'Namaste (I Bow to You!)',
      emoji: '🌟',
    },
    distractors: [
      { devanagari: 'नमोते', iast: 'namote' },
      { devanagari: 'नमर्ते', iast: 'namarte' },
    ],
    missingDistractors: [
      { devanagari: 'आलयः', iast: 'ālayaḥ', english: 'Home', emoji: '🏛️' },
      { devanagari: 'चित्', iast: 'cit', english: 'Mind', emoji: '🧠' },
    ],
    ruleHint: 'Visarga (ः) turns into a crisp s (स्) before t (त्): नमः + ते → नमस्ते!',
    level: 'starter',
  },
];

export const CATEGORIES: WordCategory[] = [
  'Animals & Birds',
  'Plants & Nature',
  'Body Parts',
  'Food & Fruits',
  'House & Utensils',
  'Clothes & Ornaments',
  'People & Professions',
  'Education & Science',
  'Culture, Music & Play',
  'Transport & Space',
  'Tools & Crafts',
  'Numbers & Fractions',
  'Colors & Adjectives',
  'Plural Words',
  'Kriyapadani',
  'Actions & Magic',
];
