export type KriyapadaAnimClass =
  | 'read'
  | 'write'
  | 'walk'
  | 'run'
  | 'play'
  | 'dance'
  | 'sing'
  | 'laugh'
  | 'eat'
  | 'drink'
  | 'see'
  | 'speak'
  | 'listen'
  | 'glow'
  | 'grow'
  | 'work'
  | 'bow'
  | 'stand'
  | 'sit'
  | 'sleep'
  | 'wake'
  | 'fall'
  | 'lead'
  | 'give'
  | 'wave'
  | 'guard'
  | 'think'
  | 'win'
  | 'vanish'
  | 'home'
  | 'throw'
  | 'point'
  | 'clean'
  | 'cook'
  | 'spin';

export interface KriyapadaLoaderEntry {
  /** Conjugated Sanskrit क्रियापदम् (प्रथमपुरुषः एकवचनम् लट् लकारः) */
  verb: string;
  /** Verified Sanskrit धातुः (with उपसर्गः where applicable) */
  dhatu: string;
  /** Concise English meaning */
  meaning: string;
  /** Native emoji representing the action */
  emoji: string;
  /** Meaningful CSS animation key */
  anim: KriyapadaAnimClass;
}

/**
 * Verified 50 Sanskrit धातवः + क्रियापदानि (plus उप + विश् → उपविशति)
 * Strictly verified classical Pāṇinian forms — zero invented forms, zero द्विवचनम्.
 * Note:
 * - आ + गम् → आगच्छति (आङ् is the upasarga; written cleanly as आ + गम् for learners)
 * - उत् + स्था → उत्तिष्ठति (written clearly as उत् + स्था)
 */
export const KRIYAPADA_LOADER_ENTRIES: readonly KriyapadaLoaderEntry[] = [
  { verb: 'पठति', dhatu: 'पठ्', meaning: 'Reads', emoji: '📖', anim: 'read' },
  { verb: 'लिखति', dhatu: 'लिख्', meaning: 'Writes', emoji: '✍️', anim: 'write' },
  { verb: 'गच्छति', dhatu: 'गम्', meaning: 'Goes', emoji: '🚶', anim: 'walk' },
  { verb: 'आगच्छति', dhatu: 'आ + गम्', meaning: 'Comes', emoji: '👣', anim: 'walk' },
  { verb: 'धावति', dhatu: 'धाव्', meaning: 'Runs', emoji: '🏃', anim: 'run' },
  { verb: 'क्रीडति', dhatu: 'क्रीड्', meaning: 'Plays', emoji: '⚽', anim: 'play' },
  { verb: 'नृत्यति', dhatu: 'नृत्', meaning: 'Dances', emoji: '💃', anim: 'dance' },
  { verb: 'गायति', dhatu: 'गै', meaning: 'Sings', emoji: '🎤', anim: 'sing' },
  { verb: 'हसति', dhatu: 'हस्', meaning: 'Laughs', emoji: '😄', anim: 'laugh' },
  { verb: 'खादति', dhatu: 'खाद्', meaning: 'Eats', emoji: '🍎', anim: 'eat' },
  { verb: 'पिबति', dhatu: 'पा', meaning: 'Drinks', emoji: '🥛', anim: 'drink' },
  { verb: 'पश्यति', dhatu: 'दृश्', meaning: 'Sees', emoji: '👀', anim: 'see' },
  { verb: 'वदति', dhatu: 'वद्', meaning: 'Speaks', emoji: '🗣️', anim: 'speak' },
  { verb: 'शृणोति', dhatu: 'श्रु', meaning: 'Listens', emoji: '👂', anim: 'listen' },
  { verb: 'अस्ति', dhatu: 'अस्', meaning: 'Is', emoji: '✨', anim: 'glow' },
  { verb: 'भवति', dhatu: 'भू', meaning: 'Becomes', emoji: '🌱', anim: 'grow' },
  { verb: 'करोति', dhatu: 'कृ', meaning: 'Does', emoji: '🛠️', anim: 'work' },
  { verb: 'नमति', dhatu: 'नम्', meaning: 'Bows', emoji: '🙏', anim: 'bow' },
  { verb: 'तिष्ठति', dhatu: 'स्था', meaning: 'Stands', emoji: '🧍', anim: 'stand' },
  { verb: 'आस्ते', dhatu: 'आस्', meaning: 'Sits', emoji: '🪑', anim: 'sit' },
  { verb: 'उपविशति', dhatu: 'उप + विश्', meaning: 'Sits down', emoji: '🪑', anim: 'sit' },
  { verb: 'स्वपिति', dhatu: 'स्वप्', meaning: 'Sleeps', emoji: '😴', anim: 'sleep' },
  { verb: 'जागर्ति', dhatu: 'जागृ', meaning: 'Wakes up', emoji: '🌅', anim: 'wake' },
  { verb: 'उत्तिष्ठति', dhatu: 'उत् + स्था', meaning: 'Gets up', emoji: '🧍', anim: 'stand' },
  { verb: 'पतति', dhatu: 'पत्', meaning: 'Falls', emoji: '🍂', anim: 'fall' },
  { verb: 'चलति', dhatu: 'चल्', meaning: 'Moves', emoji: '🚶', anim: 'walk' },
  { verb: 'नयति', dhatu: 'नी', meaning: 'Leads', emoji: '🧭', anim: 'lead' },
  { verb: 'क्रीणाति', dhatu: 'क्री', meaning: 'Buys', emoji: '🛍️', anim: 'give' },
  { verb: 'ददाति', dhatu: 'दा', meaning: 'Gives', emoji: '🎁', anim: 'give' },
  { verb: 'गृह्णाति', dhatu: 'ग्रह्', meaning: 'Takes', emoji: '🤲', anim: 'give' },
  { verb: 'त्यजति', dhatu: 'त्यज्', meaning: 'Leaves', emoji: '👋', anim: 'wave' },
  { verb: 'रक्षति', dhatu: 'रक्ष्', meaning: 'Protects', emoji: '🛡️', anim: 'guard' },
  { verb: 'पूजयति', dhatu: 'पूज्', meaning: 'Worships', emoji: '🪔', anim: 'glow' },
  { verb: 'वन्दते', dhatu: 'वन्द्', meaning: 'Salutes', emoji: '🙏', anim: 'bow' },
  { verb: 'सेवते', dhatu: 'सेव्', meaning: 'Serves', emoji: '🤝', anim: 'wave' },
  { verb: 'मिलति', dhatu: 'मिल्', meaning: 'Meets', emoji: '🤝', anim: 'wave' },
  { verb: 'कथयति', dhatu: 'कथ्', meaning: 'Tells', emoji: '💬', anim: 'speak' },
  { verb: 'स्मरति', dhatu: 'स्मृ', meaning: 'Remembers', emoji: '🧠', anim: 'think' },
  { verb: 'चिन्तयति', dhatu: 'चिन्त्', meaning: 'Thinks', emoji: '🤔', anim: 'think' },
  { verb: 'जानाति', dhatu: 'ज्ञा', meaning: 'Knows', emoji: '💡', anim: 'glow' },
  { verb: 'जयति', dhatu: 'जि', meaning: 'Wins', emoji: '🏆', anim: 'win' },
  { verb: 'नश्यति', dhatu: 'नश्', meaning: 'Disappears', emoji: '💨', anim: 'vanish' },
  { verb: 'वसति', dhatu: 'वस्', meaning: 'Lives', emoji: '🏠', anim: 'home' },
  { verb: 'तुदति', dhatu: 'तुद्', meaning: 'Strikes', emoji: '🔨', anim: 'work' },
  { verb: 'क्षिपति', dhatu: 'क्षिप्', meaning: 'Throws', emoji: '🥎', anim: 'throw' },
  { verb: 'स्पृशति', dhatu: 'स्पृश्', meaning: 'Touches', emoji: '👆', anim: 'point' },
  { verb: 'मार्ष्टि', dhatu: 'मृज्', meaning: 'Cleans', emoji: '🧹', anim: 'clean' },
  { verb: 'पचति', dhatu: 'पच्', meaning: 'Cooks', emoji: '🍳', anim: 'cook' },
  { verb: 'हरति', dhatu: 'हृ', meaning: 'Carries away', emoji: '🎒', anim: 'give' },
  { verb: 'रोहति', dhatu: 'रुह्', meaning: 'Grows', emoji: '🌿', anim: 'grow' },
  { verb: 'वर्तते', dhatu: 'वृत्', meaning: 'Exists', emoji: '🔄', anim: 'spin' },
];

export const KRIYAPADA_LAST_INDEX_KEY = 'shabdafun_kp_last_idx';

export function pickNextKriyapadaIndex(currentIndex: number, total: number): number {
  if (total <= 1) return 0;
  let next = Math.floor(Math.random() * (total - 1));
  if (next >= currentIndex && currentIndex >= 0) {
    next += 1;
  }
  return next;
}

export function getInitialKriyapadaIndex(total: number): number {
  let prev = -1;
  try {
    const saved = window.sessionStorage?.getItem(KRIYAPADA_LAST_INDEX_KEY);
    if (saved !== null) {
      const parsed = Number(saved);
      if (Number.isInteger(parsed) && parsed >= 0 && parsed < total) {
        prev = parsed;
      }
    }
  } catch {
    // Ignore storage restriction errors
  }
  const idx = pickNextKriyapadaIndex(prev, total);
  try {
    window.sessionStorage?.setItem(KRIYAPADA_LAST_INDEX_KEY, String(idx));
  } catch {
    // Ignore storage restriction errors
  }
  return idx;
}
