import {
  devanagariToPhonetic,
  devanagariToRomanSearch,
  splitDevanagariSyllables,
  transliterateDevanagariToIAST,
} from '../utils/devanagari.ts';
import {
  KRIYAPADA_LOADER_ENTRIES,
  type KriyapadaAnimClass,
} from './kriyapadaLoaderData.ts';
import type { DifficultyLevel, SanskritWord } from './sanskritData.ts';

interface KriyapadaMeta {
  /** Stable ID (preserves existing curated IDs where already used!) */
  id: string;
  /** Optional curated phonetic override for crystal-clear reading */
  phoneticOverride?: string;
  /** Optional curated IAST override */
  iastOverride?: string;
  /** Child-friendly English note explaining the धातुः and everyday usage */
  funFact: string;
  /** Accent color matching the action */
  accentHex: string;
  /** Optional difficulty override */
  level?: DifficultyLevel;
}

/**
 * Metadata for all 51 verified classical Sanskrit क्रियापदानि (50 धातवः + उपविशति).
 * Existing IDs (pathati, dhavati, gayati, nrityati, hasati) are preserved verbatim so
 * learner progress, favourites, quizzes, and audio/SVG mappings stay 100% intact.
 */
const KRIYAPADA_META_BY_VERB: Record<string, KriyapadaMeta> = {
  'पठति': {
    id: 'pathati',
    phoneticOverride: 'pathati',
    iastOverride: 'paṭhati',
    funFact: 'धातुः : पठ् · “बालकः पठति” means “The boy reads” — you can make a full Sanskrit sentence already!',
    accentHex: '#2563EB',
    level: 'explorer',
  },
  'लिखति': {
    id: 'kp-likhati',
    phoneticOverride: 'likhati',
    iastOverride: 'likhati',
    funFact: 'धातुः : लिख् · “बालिका लिखति” means “The girl writes”!',
    accentHex: '#2563EB',
    level: 'starter',
  },
  'गच्छति': {
    id: 'kp-gacchati',
    phoneticOverride: 'gachchhati',
    iastOverride: 'gacchati',
    funFact: 'धातुः : गम् · In present tense, the root गम् transforms into गच्छ् to form गच्छति (goes).',
    accentHex: '#0F766E',
    level: 'starter',
  },
  'आगच्छति': {
    id: 'kp-agacchati',
    phoneticOverride: 'aagachchhati',
    iastOverride: 'āgacchati',
    funFact: 'धातुः : आ + गम् · Adding the prefix आ (towards) turns “goes” (गच्छति) into “comes” (आगच्छति)!',
    accentHex: '#0D9488',
    level: 'explorer',
  },
  'धावति': {
    id: 'dhavati',
    phoneticOverride: 'dhaavati',
    iastOverride: 'dhāvati',
    funFact: 'धातुः : धाव् · “अश्वः धावति” means “The horse runs fast!” — try saying it out loud!',
    accentHex: '#EA580C',
    level: 'explorer',
  },
  'क्रीडति': {
    id: 'kp-kridati',
    phoneticOverride: 'kreedati',
    iastOverride: 'krīḍati',
    funFact: 'धातुः : क्रीड् · Same joyful root as क्रीडा (play/game) — “मित्रं क्रीडति” means “The friend plays”!',
    accentHex: '#059669',
    level: 'starter',
  },
  'नृत्यति': {
    id: 'nrityati',
    phoneticOverride: 'nrityati',
    iastOverride: 'nṛtyati',
    funFact: 'धातुः : नृत् · “मयूरः नृत्यति” means “The peacock dances!”',
    accentHex: '#7C3AED',
    level: 'scholar',
  },
  'गायति': {
    id: 'gayati',
    phoneticOverride: 'gaayati',
    iastOverride: 'gāyati',
    funFact: 'धातुः : गै · गीतम् (song) and गायति (sings) are built from the same musical root गै!',
    accentHex: '#DB2777',
    level: 'explorer',
  },
  'हसति': {
    id: 'hasati',
    phoneticOverride: 'hasati',
    iastOverride: 'hasati',
    funFact: 'धातुः : हस् · Notice it starts with “ha” — just like “ha-ha!” when someone laughs!',
    accentHex: '#059669',
    level: 'scholar',
  },
  'खादति': {
    id: 'kp-khadati',
    phoneticOverride: 'khaadati',
    iastOverride: 'khādati',
    funFact: 'धातुः : खाद् · “वानरः कदलीफलं खादति” means “The monkey eats a banana!”',
    accentHex: '#EA580C',
    level: 'starter',
  },
  'पिबति': {
    id: 'kp-pibati',
    phoneticOverride: 'pibati',
    iastOverride: 'pibati',
    funFact: 'धातुः : पा · In present tense, the root पा changes to पिब् to form पिबति (drinks).',
    accentHex: '#0284C7',
    level: 'starter',
  },
  'पश्यति': {
    id: 'kp-pashyati',
    phoneticOverride: 'pashyati',
    iastOverride: 'paśyati',
    funFact: 'धातुः : दृश् · The classic root दृश् (to see) becomes पश्य् in present tense: पश्यति (sees).',
    accentHex: '#0284C7',
    level: 'explorer',
  },
  'वदति': {
    id: 'kp-vadati',
    phoneticOverride: 'vadati',
    iastOverride: 'vadati',
    funFact: 'धातुः : वद् · “सत्यं वदति” means “Speaks the truth.”',
    accentHex: '#0D9488',
    level: 'starter',
  },
  'शृणोति': {
    id: 'kp-shrinoti',
    phoneticOverride: 'shrinoti',
    iastOverride: 'śṛṇoti',
    funFact: 'धातुः : श्रु · Means “listens” — the same root behind श्रुतिः (that which is heard)!',
    accentHex: '#7C3AED',
    level: 'scholar',
  },
  'अस्ति': {
    id: 'kp-asti',
    phoneticOverride: 'asti',
    iastOverride: 'asti',
    funFact: 'धातुः : अस् · One of the most useful Sanskrit words — “अत्र पुस्तकम् अस्ति” means “There is a book here.”',
    accentHex: '#D97706',
    level: 'starter',
  },
  'भवति': {
    id: 'kp-bhavati',
    phoneticOverride: 'bhavati',
    iastOverride: 'bhavati',
    funFact: 'धातुः : भू · Means “becomes” or “happens” — as in “सूर्योदयः भवति” (Sunrise happens).',
    accentHex: '#15803D',
    level: 'starter',
  },
  'करोति': {
    id: 'kp-karoti',
    phoneticOverride: 'karoti',
    iastOverride: 'karoti',
    funFact: 'धातुः : कृ · Means “does” or “makes” — the root behind कर्म (action) and कार्यम् (work)!',
    accentHex: '#B45309',
    level: 'explorer',
  },
  'नमति': {
    id: 'kp-namati',
    phoneticOverride: 'namati',
    iastOverride: 'namati',
    funFact: 'धातुः : नम् · The same root behind नमस्ते (namaste) — bowing with warmth and respect!',
    accentHex: '#D97706',
    level: 'starter',
  },
  'तिष्ठति': {
    id: 'kp-tishthati',
    phoneticOverride: 'tishthati',
    iastOverride: 'tiṣṭhati',
    funFact: 'धातुः : स्था · Means “stands” or “stays” — related to स्थानम् (place) and English “stand”!',
    accentHex: '#0F766E',
    level: 'explorer',
  },
  'आस्ते': {
    id: 'kp-aste',
    phoneticOverride: 'aastay',
    iastOverride: 'āste',
    funFact: 'धातुः : आस् · An आत्मनेपदम् verb meaning “sits” or “rests calmly”.',
    accentHex: '#0D9488',
    level: 'explorer',
  },
  'उपविशति': {
    id: 'kp-upavishati',
    phoneticOverride: 'upavishati',
    iastOverride: 'upaviśati',
    funFact: 'धातुः : उप + विश् · Everyday classroom word meaning “sits down” — “आसन्दे उपविशति” (Sits on a chair).',
    accentHex: '#0284C7',
    level: 'explorer',
  },
  'स्वपिति': {
    id: 'kp-svapiti',
    phoneticOverride: 'svapiti',
    iastOverride: 'svapiti',
    funFact: 'धातुः : स्वप् · Related to स्वप्नः (dream) — “शिशुः स्वपिति” means “The baby sleeps.”',
    accentHex: '#6366F1',
    level: 'explorer',
  },
  'जागर्ति': {
    id: 'kp-jagarti',
    phoneticOverride: 'jaagarti',
    iastOverride: 'jāgarti',
    funFact: 'धातुः : जागृ · Means “wakes up” or “stays awake” — the cheerful opposite of स्वपिति (sleeps)!',
    accentHex: '#EA580C',
    level: 'scholar',
  },
  'उत्तिष्ठति': {
    id: 'kp-uttishthati',
    phoneticOverride: 'uttishthati',
    iastOverride: 'uttiṣṭhati',
    funFact: 'धातुः : उत् + स्था · Adding उत् (up) to स्था (stand) creates उत्तिष्ठति — “stands up / gets up”!',
    accentHex: '#059669',
    level: 'scholar',
  },
  'पतति': {
    id: 'kp-patati',
    phoneticOverride: 'patati',
    iastOverride: 'patati',
    funFact: 'धातुः : पत् · “पर्णं पतति” means “A leaf falls down” — gentle and poetic!',
    accentHex: '#D97706',
    level: 'starter',
  },
  'चलति': {
    id: 'kp-chalati',
    phoneticOverride: 'chalati',
    iastOverride: 'calati',
    funFact: 'धातुः : चल् · Means “moves” or “walks” — “वायुः चलति” means “The breeze blows.”',
    accentHex: '#0F766E',
    level: 'starter',
  },
  'नयति': {
    id: 'kp-nayati',
    phoneticOverride: 'nayati',
    iastOverride: 'nayati',
    funFact: 'धातुः : नी · Means “leads” or “guides” — the same root behind नयनम् (eye, that which guides us)!',
    accentHex: '#2563EB',
    level: 'starter',
  },
  'क्रीणाति': {
    id: 'kp-krinati',
    phoneticOverride: 'kreenaati',
    iastOverride: 'krīṇāti',
    funFact: 'धातुः : क्री · Means “buys” — “आपणे फलं क्रीणाति” means “Buys a fruit at the shop.”',
    accentHex: '#DB2777',
    level: 'scholar',
  },
  'ददाति': {
    id: 'kp-dadati',
    phoneticOverride: 'dadaati',
    iastOverride: 'dadāti',
    funFact: 'धातुः : दा · Means “gives” — related to दानम् (generous gift) and English “donate”!',
    accentHex: '#059669',
    level: 'explorer',
  },
  'गृह्णाति': {
    id: 'kp-grihnati',
    phoneticOverride: 'grihnaati',
    iastOverride: 'gṛhṇāti',
    funFact: 'धातुः : ग्रह् · Means “takes” or “receives” — the helpful partner verb to ददाति (gives)!',
    accentHex: '#0284C7',
    level: 'scholar',
  },
  'त्यजति': {
    id: 'kp-tyajati',
    phoneticOverride: 'tyajati',
    iastOverride: 'tyajati',
    funFact: 'धातुः : त्यज् · Means “leaves behind” or “lets go” — related to त्यागः (letting go).',
    accentHex: '#64748B',
    level: 'explorer',
  },
  'रक्षति': {
    id: 'kp-rakshati',
    phoneticOverride: 'rakshati',
    iastOverride: 'rakṣati',
    funFact: 'धातुः : रक्ष् · Means “protects” or “guards” — related to रक्षा (protection)!',
    accentHex: '#0F766E',
    level: 'explorer',
  },
  'पूजयति': {
    id: 'kp-pujayati',
    phoneticOverride: 'poojayati',
    iastOverride: 'pūjayati',
    funFact: 'धातुः : पूज् · Means “worships” or “honours” — from the same root as पूजा (worship).',
    accentHex: '#D97706',
    level: 'explorer',
  },
  'वन्दते': {
    id: 'kp-vandate',
    phoneticOverride: 'vandatay',
    iastOverride: 'vandate',
    funFact: 'धातुः : वन्द् · An आत्मनेपदम् verb meaning “salutes” or “greets respectfully” — as in वन्दनम्!',
    accentHex: '#EA580C',
    level: 'explorer',
  },
  'सेवते': {
    id: 'kp-sevate',
    phoneticOverride: 'sayvatay',
    iastOverride: 'sevate',
    funFact: 'धातुः : सेव् · An आत्मनेपदम् verb meaning “serves” or “cares for” — from the root of सेवा (service)!',
    accentHex: '#0D9488',
    level: 'explorer',
  },
  'मिलति': {
    id: 'kp-milati',
    phoneticOverride: 'milati',
    iastOverride: 'milati',
    funFact: 'धातुः : मिल् · Means “meets” — “मित्रं मिलति” means “A friend meets!”',
    accentHex: '#059669',
    level: 'starter',
  },
  'कथयति': {
    id: 'kp-kathayati',
    phoneticOverride: 'kathayati',
    iastOverride: 'kathayati',
    funFact: 'धातुः : कथ् · Means “tells” — built from the same storytelling root as कथा (story)!',
    accentHex: '#7C3AED',
    level: 'explorer',
  },
  'स्मरति': {
    id: 'kp-smarati',
    phoneticOverride: 'smarati',
    iastOverride: 'smarati',
    funFact: 'धातुः : स्मृ · Means “remembers” — related to स्मृतिः (memory, just like the Smriti Cards game!).',
    accentHex: '#9333EA',
    level: 'explorer',
  },
  'चिन्तयति': {
    id: 'kp-chintayati',
    phoneticOverride: 'chintayati',
    iastOverride: 'cintayati',
    funFact: 'धातुः : चिन्त् · Means “thinks” or “ponders carefully” — related to चिन्तनम् (reflection).',
    accentHex: '#2563EB',
    level: 'scholar',
  },
  'जानाति': {
    id: 'kp-janati',
    phoneticOverride: 'jaanaati',
    iastOverride: 'jānāti',
    funFact: 'धातुः : ज्ञा · Means “knows” — related to ज्ञानम् (knowledge) and English “know”!',
    accentHex: '#D97706',
    level: 'explorer',
  },
  'जयति': {
    id: 'kp-jayati',
    phoneticOverride: 'jayati',
    iastOverride: 'jayati',
    funFact: 'धातुः : जि · Means “wins” — “सत्यमेव जयति” celebrates the victory of truth!',
    accentHex: '#CA8A04',
    level: 'starter',
  },
  'नश्यति': {
    id: 'kp-nashyati',
    phoneticOverride: 'nashyati',
    iastOverride: 'naśyati',
    funFact: 'धातुः : नश् · Means “disappears” or “fades away” — like mist disappearing in the morning sun!',
    accentHex: '#64748B',
    level: 'explorer',
  },
  'वसति': {
    id: 'kp-vasati',
    phoneticOverride: 'vasati',
    iastOverride: 'vasati',
    funFact: 'धातुः : वस् · Means “lives” or “dwells” — related to आवासः (home / residence).',
    accentHex: '#0F766E',
    level: 'starter',
  },
  'तुदति': {
    id: 'kp-tudati',
    phoneticOverride: 'tudati',
    iastOverride: 'tudati',
    funFact: 'धातुः : तुद् · Means “strikes” or “nudges” — the model root of Sanskrit’s sixth verb group (तुदादिगणः)!',
    accentHex: '#B45309',
    level: 'starter',
  },
  'क्षिपति': {
    id: 'kp-kshipati',
    phoneticOverride: 'kshipati',
    iastOverride: 'kṣipati',
    funFact: 'धातुः : क्षिप् · Means “throws” or “tosses” — “कन्दुकं क्षिपति” means “Throws the ball!”',
    accentHex: '#EA580C',
    level: 'explorer',
  },
  'स्पृशति': {
    id: 'kp-sprishati',
    phoneticOverride: 'sprishati',
    iastOverride: 'spṛśati',
    funFact: 'धातुः : स्पृश् · Means “touches” — related to स्पर्शः (gentle touch).',
    accentHex: '#DB2777',
    level: 'explorer',
  },
  'मार्ष्टि': {
    id: 'kp-marshti',
    phoneticOverride: 'maarshti',
    iastOverride: 'mārṣṭi',
    funFact: 'धातुः : मृज् · Classic Pāṇinian form meaning “cleans” or “wipes bright”.',
    accentHex: '#0284C7',
    level: 'scholar',
  },
  'पचति': {
    id: 'kp-pachati',
    phoneticOverride: 'pachati',
    iastOverride: 'pacati',
    funFact: 'धातुः : पच् · Means “cooks” — related to पाकशाला (kitchen) and पाचकः (chef)!',
    accentHex: '#EA580C',
    level: 'starter',
  },
  'हरति': {
    id: 'kp-harati',
    phoneticOverride: 'harati',
    iastOverride: 'harati',
    funFact: 'धातुः : हृ · Means “carries away” or “takes along” — as a river carries leaves downstream.',
    accentHex: '#0D9488',
    level: 'starter',
  },
  'रोहति': {
    id: 'kp-rohati',
    phoneticOverride: 'rohati',
    iastOverride: 'rohati',
    funFact: 'धातुः : रुह् · Means “grows” or “sprouts upward” — “वृक्षः रोहति” means “The tree grows!”',
    accentHex: '#15803D',
    level: 'starter',
  },
  'वर्तते': {
    id: 'kp-vartate',
    phoneticOverride: 'vartatay',
    iastOverride: 'vartate',
    funFact: 'धातुः : वृत् · An आत्मनेपदम् verb meaning “exists” or “turns” — related to वर्तमानः (the present time)!',
    accentHex: '#7C3AED',
    level: 'explorer',
  },
};

function buildKriyapadaWords(): SanskritWord[] {
  return KRIYAPADA_LOADER_ENTRIES.map((entry, idx) => {
    const meta = KRIYAPADA_META_BY_VERB[entry.verb];
    const syllables = splitDevanagariSyllables(entry.verb);
    const autoLevel: DifficultyLevel =
      syllables.length <= 2 ? 'starter' : syllables.length === 3 ? 'explorer' : 'scholar';

    return {
      id: meta?.id ?? `kp-${idx + 1}`,
      devanagari: entry.verb,
      iast: meta?.iastOverride ?? transliterateDevanagariToIAST(entry.verb),
      phonetic: meta?.phoneticOverride ?? devanagariToPhonetic(entry.verb),
      romanSearch: devanagariToRomanSearch(entry.verb),
      syllables,
      english: entry.meaning,
      category: 'Kriyapadani',
      level: meta?.level ?? autoLevel,
      vachana: 'ekavachana',
      emoji: entry.emoji,
      funFact: meta?.funFact ?? `धातुः : ${entry.dhatu} · Classical Sanskrit क्रियापदम् meaning “${entry.meaning}”.`,
      accentHex: meta?.accentHex ?? '#0F766E',
      dhatu: entry.dhatu,
      actionAnim: entry.anim as KriyapadaAnimClass,
    };
  });
}

export const KRIYAPADA_WORDS: readonly SanskritWord[] = buildKriyapadaWords();
export const KRIYAPADA_WORD_IDS: ReadonlySet<string> = new Set(KRIYAPADA_WORDS.map((w) => w.id));
