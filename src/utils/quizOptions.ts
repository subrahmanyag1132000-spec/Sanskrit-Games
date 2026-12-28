import {
  SANSKRIT_WORDS,
  type DifficultyLevel,
  type SanskritWord,
  type SyllableTile,
  type WordCategory,
} from '../data/sanskritData';

/**
 * Fine-grained semantic topics derived from each word's meaning & book chapter.
 * Ensures quiz options NEVER mix unrelated items (e.g. Fruits stay with Fruits,
 * Birds stay with Birds, Animals stay with Animals, Colors stay with Colors,
 * Numbers stay with Numbers, Shapes stay with Shapes).
 */
export type SemanticTopicId =
  | 'fruits'
  | 'vegetables'
  | 'spices_foods'
  | 'land_animals'
  | 'birds'
  | 'animal_bird_parts'
  | 'insects_bugs'
  | 'aquatic_reptiles'
  | 'colors'
  | 'adjectives'
  | 'shapes_geometry'
  | 'math_operations'
  | 'numbers_small'
  | 'numbers_large'
  | 'flowers'
  | 'trees_plants'
  | 'sky_weather'
  | 'water_landforms'
  | 'body_head_face'
  | 'body_limbs_outer'
  | 'body_internal_health'
  | 'house_architecture'
  | 'house_furniture_items'
  | 'kitchen_utensils'
  | 'clothes_garments'
  | 'jewelry_ornaments'
  | 'family_people'
  | 'professions_roles'
  | 'school_stationery'
  | 'science_time'
  | 'medical_health'
  | 'temple_culture'
  | 'music_instruments'
  | 'games_toys_everyday'
  | 'vehicles_transport'
  | 'tools_farming'
  | 'weapons_crafts'
  | 'plural_animals'
  | 'plural_plants'
  | 'plural_people'
  | 'plural_objects'
  | 'action_verbs'
  | 'magic_concepts';

export const SEMANTIC_TOPIC_LABELS: Record<SemanticTopicId, string> = {
  fruits: 'Fruits',
  vegetables: 'Vegetables',
  spices_foods: 'Foods & Spices',
  land_animals: 'Animals',
  birds: 'Birds',
  animal_bird_parts: 'Animal & Bird Parts',
  insects_bugs: 'Insects & Bugs',
  aquatic_reptiles: 'Aquatic & Reptiles',
  colors: 'Colors',
  adjectives: 'Describing Words',
  shapes_geometry: 'Shapes',
  math_operations: 'Math Operations',
  numbers_small: 'Numbers',
  numbers_large: 'Big Numbers',
  flowers: 'Flowers',
  trees_plants: 'Trees & Plants',
  sky_weather: 'Sky & Weather',
  water_landforms: 'Nature & Landforms',
  body_head_face: 'Head & Face',
  body_limbs_outer: 'Body Parts',
  body_internal_health: 'Inside the Body',
  house_architecture: 'House & Rooms',
  house_furniture_items: 'Home Objects',
  kitchen_utensils: 'Kitchen & Utensils',
  clothes_garments: 'Clothes',
  jewelry_ornaments: 'Jewelry & Ornaments',
  family_people: 'Family & People',
  professions_roles: 'Professions',
  school_stationery: 'School & Study',
  science_time: 'Science & Time',
  medical_health: 'Health & Medicine',
  temple_culture: 'Temple & Culture',
  music_instruments: 'Musical Instruments',
  games_toys_everyday: 'Games & Everyday Culture',
  vehicles_transport: 'Transport & Travel',
  tools_farming: 'Tools & Farming',
  weapons_crafts: 'Crafts & Armour',
  plural_animals: 'Animals (बहुवचनम्)',
  plural_plants: 'Plants (बहुवचनम्)',
  plural_people: 'People (बहुवचनम्)',
  plural_objects: 'Objects (बहुवचनम्)',
  action_verbs: 'Action Verbs',
  magic_concepts: 'Greetings & Ideas',
};

const DIFFICULTY_RANK: Record<DifficultyLevel, number> = {
  starter: 0,
  explorer: 1,
  scholar: 2,
};

const topicCache = new Map<string, SemanticTopicId>();

/**
 * Classifies any SanskritWord into an accurate, fine-grained SemanticTopicId
 * so distractors always share the exact logical category (Fruits with Fruits,
 * Animals with Animals, Birds with Birds, Colors with Colors, Shapes with Shapes, etc.).
 */
export function getWordSemanticTopic(word: SanskritWord): SemanticTopicId {
  const cached = topicCache.get(word.id);
  if (cached) return cached;

  const topic = classifyWordSemanticTopic(word);
  topicCache.set(word.id, topic);
  return topic;
}

export function getWordTopicLabel(word: SanskritWord): string {
  return SEMANTIC_TOPIC_LABELS[getWordSemanticTopic(word)];
}

function classifyWordSemanticTopic(word: SanskritWord): SemanticTopicId {
  const en = word.english.toLowerCase();
  const cat: WordCategory = word.category;

  // 1. Shapes (cross-listed across Education & Science and Colors & Adjectives)
  if (/\b(circle|triangle|square|rectangle|line)\b/.test(en) && (cat === 'Education & Science' || cat === 'Colors & Adjectives')) {
    return 'shapes_geometry';
  }

  switch (cat) {
    case 'Food & Fruits': {
      if (
        /\b(fruit|mango|banana|grapes?|pineapple|jackfruit|papaya|pomegranate|orange|apple|coconut|lemon|cashew apple)\b/.test(
          en,
        ) &&
        !en.includes('flower')
      ) {
        return 'fruits';
      }
      if (
        /\b(onion|garlic|potato|yam|peas|carrot|radish|beans|turnip|beetroot|greens|spinach|brinjal|eggplant|gourd|cucumber|drumstick|tomato|pumpkin|okra|lady's finger|mushroom|banana flower)\b/.test(
          en,
        )
      ) {
        return 'vegetables';
      }
      return 'spices_foods';
    }

    case 'Animals & Birds': {
      if (
        /\b(feather|wing|beak|egg|nest|cage|trunk|tail|horn|hood of snake|honeycomb)\b/.test(en)
      ) {
        return 'animal_bird_parts';
      }
      if (
        /\b(peacock|parrot|owl|swan|dove|pigeon|crow|hen|cock|rooster|turkey|ostrich|sparrow|woodpecker|crane|heron|eagle|hawk|vulture|duck|bat)\b/.test(
          en,
        )
      ) {
        return 'birds';
      }
      if (
        /\b(housefly|honeybee|wasp|bedbug|louse|mosquito|ant|beetle|bumblebee|butterfly|grasshopper|locust|termite|spider|cockroach|worm|caterpillar|earthworm|centipede|snail|leech|scorpion)\b/.test(
          en,
        )
      ) {
        return 'insects_bugs';
      }
      if (
        /\b(frog|fish|turtle|tortoise|tadpole|crocodile|shark|alligator|gharial|whale|crab|oyster|shell|snake|python|lizard|chameleon)\b/.test(
          en,
        )
      ) {
        return 'aquatic_reptiles';
      }
      return 'land_animals';
    }

    case 'Colors & Adjectives': {
      if (
        /\b(blue|yellow|green|red|white|black|dark|grey|gray|brown|saffron|orange|purple|violet|pink)\b/.test(
          en,
        )
      ) {
        return 'colors';
      }
      return 'adjectives';
    }

    case 'Numbers & Fractions': {
      if (typeof word.numericValue === 'number') {
        return word.numericValue <= 20 ? 'numbers_small' : 'numbers_large';
      }
      if (
        /\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/.test(en) ||
        /^([1-9]|1[0-9]|20)$/.test(en.trim()) ||
        en.includes('/')
      ) {
        return 'numbers_small';
      }
      return 'numbers_large';
    }

    case 'Plants & Nature': {
      if (
        /\b(lotus|flower|hibiscus|rose|chrysanthemum|sunflower|jasmine|bud|petal|bouquet|flowerpot)\b/.test(
          en,
        )
      ) {
        return 'flowers';
      }
      if (
        /\b(tree|plant|shrub|creeper|climber|grass|root|trunk|branch|leaf|frond|spathe|shell|stalk|stem|unripe fruit|seed|sprout|crop|seedling|thorn|cactus|log of wood|sugarcane|node|bamboo|cane|rattan|paddy|corn|maize|grain)\b/.test(
          en,
        )
      ) {
        return 'trees_plants';
      }
      if (
        /\b(sun|moon|star|cloud|sky|wind|fire|rain|rainbow|lightning|solar system|comet|earth|east|west|north|south|darkness|light|shadow|shade)\b/.test(
          en,
        )
      ) {
        return 'sky_weather';
      }
      return 'water_landforms';
    }

    case 'Body Parts': {
      if (
        /\b(head|face|forehead|cheek|eye|eyebrow|eyelash|pupil|iris|tear|nose|nostril|moustache|beard|lip|mouth|tongue|tooth|teeth|chin|jaw|ear|hair|braid|neck|throat)\b/.test(
          en,
        )
      ) {
        return 'body_head_face';
      }
      if (
        /\b(skull|brain|skeleton|spine|backbone|bone|heart|lungs|intestine|liver|blood|wound|mole|swelling|boil|pimple|vein|muscle|nerve|skin)\b/.test(
          en,
        )
      ) {
        return 'body_internal_health';
      }
      return 'body_limbs_outer';
    }

    case 'House & Utensils': {
      if (
        /\b(pot|kalasha|vessel|cauldron|plate|dish|bowl|cup|spoon|ladle|spatula|skimmer|pan|tumbler|glass|sieve|strainer|rolling|griddle|tawa|kadhai|grinding|mortar|pestle|nutcracker|cutter|sickle|knife|stove|hearth|matchbox|matchstick|smoke|thermos|flask|winnowing|churning|lid|cover|cork|bottle|casket|kumkum|drain)\b/.test(
          en,
        )
      ) {
        return 'kitchen_utensils';
      }
      if (
        /\b(home|house|mansion|building|hut|tent|palace|room|wall|crack|brick|pillar|roof|floor|beam|rafter|corner|angle|stairs|steps|door|gate|threshold|bolt|latch|handle|window|hinge|kitchen|chimney|dining|puja|bedroom|bathroom|toilet|lavatory|fence|entrance|festoon|rangoli|well)\b/.test(
          en,
        )
      ) {
        return 'house_architecture';
      }
      return 'house_furniture_items';
    }

    case 'Clothes & Ornaments': {
      if (
        /\b(ornament|jewellery|jewelry|nose-ring|ear-stud|earring|jhumka|choker|necklace|chain|bead|garland|amulet|talisman|bangle|ring|diamond|waistband|girdle|waist thread|anklet|ghungroo|tilak|bindi|spectacles|tassel|wristwatch|medal)\b/.test(
          en,
        )
      ) {
        return 'jewelry_ornaments';
      }
      return 'clothes_garments';
    }

    case 'People & Professions': {
      if (
        /\b(mother|father|brother|sister|friend|boy|kid|baby|infant|girl|man|woman|bride|bridegroom|old man|old woman|blind|hunchbacked|lame|patient|pregnant|student|king|queen|beggar)\b/.test(
          en,
        )
      ) {
        return 'family_people';
      }
      return 'professions_roles';
    }

    case 'Education & Science': {
      if (/\b(addition|subtraction|multiplication|division)\b/.test(en)) {
        return 'math_operations';
      }
      if (
        /\b(laboratory|magnifying|lens|microscope|telescope|calendar|date|month|year)\b/.test(en)
      ) {
        return 'science_time';
      }
      return 'school_stationery';
    }

    case 'Culture, Music & Play': {
      if (/\b(hospital|thermometer|syringe|medicine|tablet|pill)\b/.test(en)) {
        return 'medical_health';
      }
      if (
        /\b(cymbals|veena|tambura|flute|tabla|drum|nadaswaram|clarinet|harmonium|mridangam|gramophone|microphone|loudspeaker)\b/.test(
          en,
        )
      ) {
        return 'music_instruments';
      }
      if (
        /\b(temple|finial|flagstaff|tower|pavilion|lamp pillar|conch|church|cross|mosque|hundi|sacrificial|statue|idol|bell|chariot|flame|crown|mace|trident|mask|throne|fly-whisk|balcony|canopy|arch|tomb|grave|coffin)\b/.test(
          en,
        )
      ) {
        return 'temple_culture';
      }
      return 'games_toys_everyday';
    }

    case 'Transport & Space':
      return 'vehicles_transport';

    case 'Tools & Crafts': {
      if (
        /\b(bow|arrow|quiver|sword|shield|spear|lance|goad|gun|rifle|spindle|spinning wheel|charkha|sewing machine|loom|fishhook|fishing net|paintbrush)\b/.test(
          en,
        )
      ) {
        return 'weapons_crafts';
      }
      return 'tools_farming';
    }

    case 'Plural Words': {
      if (
        /\b(birds|hens|peacock|cows|honeybees)\b/.test(
          en,
        )
      ) {
        return 'plural_animals';
      }
      if (
        /\b(trees|roots|leaves|chillies|flowers|fruits|coconuts|stars)\b/.test(en)
      ) {
        return 'plural_plants';
      }
      if (
        /\b(men|women|boys|people|farmers|students|doctors|dancers|masons)\b/.test(
          en,
        )
      ) {
        return 'plural_people';
      }
      return 'plural_objects';
    }

    case 'Kriyapadani':
      return 'action_verbs';

    case 'Actions & Magic': {
      if (/\b(laughs|smiles|reads|runs|sings|dances)\b/.test(en)) {
        return 'action_verbs';
      }
      return 'magic_concepts';
    }
  }
}

/**
 * Extracts normalized English meaning tokens so near-duplicate entries like
 * "Banana" vs "Banana / Banana plant" or "Food / Meal" vs "Meal/Food"
 * can never collide in the same quiz question.
 */
export function extractMeaningTokens(english: string): Set<string> {
  const cleaned = english
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[’']/g, "'");

  const segments = cleaned
    .split(/[\/,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const tokens = new Set<string>();
  for (const seg of segments) {
    tokens.add(seg);
    // Also normalize simple plural trailing 's' for single words (e.g. "grape" vs "grapes")
    if (!seg.includes(' ') && seg.length > 3 && seg.endsWith('s')) {
      tokens.add(seg.slice(0, -1));
    }
  }
  return tokens;
}

/**
 * Returns true if two SanskritWord entries are identical or share an overlapping
 * Devanagari spelling, phonetic reading, or English meaning (which would create
 * duplicate or ambiguous quiz answers).
 */
export function areWordsConflicting(a: SanskritWord, b: SanskritWord): boolean {
  if (a.id === b.id) return true;
  if (a.devanagari.trim() === b.devanagari.trim()) return true;
  if (a.phonetic.trim().toLowerCase() === b.phonetic.trim().toLowerCase()) return true;
  if (a.english.trim().toLowerCase() === b.english.trim().toLowerCase()) return true;

  const tokensA = extractMeaningTokens(a.english);
  const tokensB = extractMeaningTokens(b.english);
  for (const tok of tokensA) {
    if (tokensB.has(tok)) return true;
  }
  return false;
}

function shuffleWithRng<T>(items: readonly T[], rand: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface QuizOptionValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * Verifies strict Sanskrit grammatical constraints before rendering any question:
 * - Non-empty Devanagari, IAST, and English meaning
 * - Valid vachana strictly limited to 'ekavachana' or 'bahuvachana' (zero द्विवचनम्)
 */
export function verifyWordGrammar(word: SanskritWord): boolean {
  if (!word.devanagari.trim() || !word.english.trim() || !word.iast.trim()) return false;
  if (word.vachana !== 'ekavachana' && word.vachana !== 'bahuvachana') return false;
  if (word.category === 'Plural Words' && /^two\b/i.test(word.english.trim())) return false;
  return true;
}

/**
 * Strictly validates a generated option set before displaying it in any quiz:
 * 1. Exact expected option count (e.g., 4 options = 1 correct + 3 distractors)
 * 2. Every word passes strict Sanskrit grammar verification (Ekavachana / Bahuvachana only)
 * 3. Correct answer is present exactly once
 * 4. Zero duplicate or semantically conflicting options (no duplicate IDs, Devanagari, or meanings)
 * 5. Every option belongs to the exact same semantic topic (or same parent category if a tiny topic needed padding)
 */
export function validateQuizOptions(
  target: SanskritWord,
  options: readonly SanskritWord[],
  expectedCount: number,
  requireStrictSubtopic = true,
): QuizOptionValidationResult {
  if (options.length !== expectedCount) {
    return { valid: false, reason: `Expected ${expectedCount} options, got ${options.length}` };
  }

  if (!verifyWordGrammar(target)) {
    return { valid: false, reason: `Target "${target.devanagari}" failed grammar check` };
  }

  const targetTopic = getWordSemanticTopic(target);
  const targetMatches = options.filter((o) => o.id === target.id);
  if (targetMatches.length !== 1) {
    return { valid: false, reason: `Target must appear exactly once, found ${targetMatches.length}` };
  }

  // Pairwise uniqueness, grammar, & meaning conflict check
  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    if (!verifyWordGrammar(opt)) {
      return { valid: false, reason: `Option "${opt.devanagari}" failed grammar check` };
    }
    const optTopic = getWordSemanticTopic(opt);

    if (requireStrictSubtopic) {
      if (optTopic !== targetTopic) {
        return {
          valid: false,
          reason: `Option "${opt.english}" (${optTopic}) does not match target topic "${targetTopic}"`,
        };
      }
    } else if (optTopic !== targetTopic && opt.category !== target.category) {
      return {
        valid: false,
        reason: `Option "${opt.english}" (${opt.category}) does not match target category "${target.category}"`,
      };
    }

    for (let j = i + 1; j < options.length; j++) {
      if (areWordsConflicting(opt, options[j])) {
        return {
          valid: false,
          reason: `Conflicting or duplicate options: "${opt.english}" and "${options[j].english}"`,
        };
      }
    }
  }

  return { valid: true };
}

const GENERIC_UMBRELLA_WORDS = new Set([
  'fruit',
  'flower',
  'tree',
  'food / meal',
  'meal/food',
  'ornaments/jewellery',
  'plant/shrub',
  'home / house',
]);

/**
 * Generates contextually relevant, difficulty-matched, strictly validated quiz options
 * for any SanskritWord. Never mixes unrelated words from different categories.
 * If an attempt fails validation, automatically regenerates before returning.
 */
export function generateContextQuizOptions(
  target: SanskritWord,
  distractorCount = 3,
  rand: () => number = Math.random,
  sourcePool: readonly SanskritWord[] = SANSKRIT_WORDS,
): SanskritWord[] {
  const expectedTotal = distractorCount + 1;
  const targetTopic = getWordSemanticTopic(target);
  const targetRank = DIFFICULTY_RANK[target.level];

  // Primary pool: exact same fine-grained semantic topic (e.g., Fruits -> Fruits, Birds -> Birds)
  const sameTopicCandidates = sourcePool.filter(
    (w) => getWordSemanticTopic(w) === targetTopic && !areWordsConflicting(target, w),
  );

  // Secondary pool (only used if a tiny sub-topic has < distractorCount unique non-conflicting words):
  // strictly confined to the SAME parent WordCategory (never unrelated categories!)
  const sameCategoryCandidates = sourcePool.filter(
    (w) =>
      w.category === target.category &&
      getWordSemanticTopic(w) !== targetTopic &&
      !areWordsConflicting(target, w),
  );

  // Check if strict sub-topic has enough unique non-conflicting words
  const distinctTopicCount = countMaxNonConflicting(sameTopicCandidates);
  const canUseStrictSubtopic = distinctTopicCount >= distractorCount;

  // Retry loop guarantees regeneration if any validation check fails
  for (let attempt = 0; attempt < 8; attempt++) {
    // Tier candidates by specificity & difficulty proximity:
    // specific sibling words first (same level -> adjacent -> farthest), generic umbrellas last
    const rankCandidates = (pool: SanskritWord[]): SanskritWord[] => {
      const specific = pool.filter((w) => !GENERIC_UMBRELLA_WORDS.has(w.english.trim().toLowerCase()));
      const umbrellas = pool.filter((w) => GENERIC_UMBRELLA_WORDS.has(w.english.trim().toLowerCase()));

      const sortByDifficulty = (subset: SanskritWord[]): SanskritWord[] => {
        const sameLevel = shuffleWithRng(
          subset.filter((w) => DIFFICULTY_RANK[w.level] === targetRank),
          rand,
        );
        const nearLevel = shuffleWithRng(
          subset.filter((w) => Math.abs(DIFFICULTY_RANK[w.level] - targetRank) === 1),
          rand,
        );
        const farLevel = shuffleWithRng(
          subset.filter((w) => Math.abs(DIFFICULTY_RANK[w.level] - targetRank) > 1),
          rand,
        );
        return [...sameLevel, ...nearLevel, ...farLevel];
      };

      return [...sortByDifficulty(specific), ...sortByDifficulty(umbrellas)];
    };

    const orderedCandidates = canUseStrictSubtopic
      ? rankCandidates(sameTopicCandidates)
      : [...rankCandidates(sameTopicCandidates), ...rankCandidates(sameCategoryCandidates)];

    const chosen: SanskritWord[] = [target];
    for (const candidate of orderedCandidates) {
      if (chosen.length >= expectedTotal) break;
      if (chosen.some((existing) => areWordsConflicting(existing, candidate))) {
        continue;
      }
      chosen.push(candidate);
    }

    const shuffledOptions = shuffleWithRng(chosen, rand);
    const check = validateQuizOptions(target, shuffledOptions, expectedTotal, canUseStrictSubtopic);
    if (check.valid) {
      return shuffledOptions;
    }
  }

  // Deterministic final pass (should never be needed since all 43 topics have >= 4 unique words)
  const fallbackChosen: SanskritWord[] = [target];
  for (const candidate of [...sameTopicCandidates, ...sameCategoryCandidates]) {
    if (fallbackChosen.length >= expectedTotal) break;
    if (!fallbackChosen.some((existing) => areWordsConflicting(existing, candidate))) {
      fallbackChosen.push(candidate);
    }
  }
  return shuffleWithRng(fallbackChosen, rand);
}

function countMaxNonConflicting(candidates: readonly SanskritWord[]): number {
  const unique: SanskritWord[] = [];
  for (const c of candidates) {
    if (!unique.some((u) => areWordsConflicting(u, c))) {
      unique.push(c);
    }
  }
  return unique.length;
}

/**
 * Deduplicates a list of SanskritWords so no two words share the same Devanagari,
 * phonetic reading, or overlapping English meaning (useful for Memory & Word Seek boards).
 */
export function deduplicateWordsByMeaning(words: readonly SanskritWord[]): SanskritWord[] {
  const result: SanskritWord[] = [];
  for (const w of words) {
    if (!result.some((existing) => areWordsConflicting(existing, w))) {
      result.push(w);
    }
  }
  return result;
}

/**
 * Picks a contextually relevant decoy Devanagari syllable for Shabda Blocks
 * drawn from other words in the SAME semantic topic / category (never duplicating
 * any syllable already in the target word).
 */
export function pickContextualDecoySyllable(
  word: SanskritWord,
  rand: () => number = Math.random,
): SyllableTile | null {
  const existingDevs = new Set(word.syllables.map((s) => s.dev));
  const targetTopic = getWordSemanticTopic(word);

  const sameTopicWords = SANSKRIT_WORDS.filter(
    (w) => w.id !== word.id && getWordSemanticTopic(w) === targetTopic,
  );
  const sameCategoryWords = SANSKRIT_WORDS.filter(
    (w) => w.id !== word.id && w.category === word.category,
  );

  const collectSyllables = (pool: readonly SanskritWord[]): SyllableTile[] => {
    const seen = new Set<string>();
    const list: SyllableTile[] = [];
    for (const w of pool) {
      for (const syl of w.syllables) {
        if (!existingDevs.has(syl.dev) && !seen.has(syl.dev) && syl.dev.length <= 4) {
          seen.add(syl.dev);
          list.push(syl);
        }
      }
    }
    return list;
  };

  let candidates = collectSyllables(sameTopicWords);
  if (candidates.length === 0) {
    candidates = collectSyllables(sameCategoryWords);
  }
  if (candidates.length === 0) {
    return null;
  }

  return candidates[Math.floor(rand() * candidates.length)];
}
