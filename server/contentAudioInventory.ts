import {
  GAME_CATALOG,
  PANINI_SUTRAS,
  SANDHI_PUZZLES,
  SANSKRIT_WORDS,
  VACHANA_PAIRS,
} from '../src/data/sanskritData.ts';
import { createSeedAbhyasaExercises } from '../shared/abhyasaSeedData.ts';
import type { AbhyasaExercise } from '../shared/abhyasaTypes.ts';
import type { DevGameConfig, DevSanskritContentItem } from '../shared/developerTypes.ts';
import { ALL_FROG_FEEDBACK_EXPRESSIONS } from '../shared/frogFeedbackEngine.ts';
import {
  normalizeSourceText,
  resolveDefaultEmotionForContent,
  type AudioContentType,
  type AudioPriority,
  type SpeechLanguage,
  type TtsKind,
} from './audioTypes.ts';

export interface CompleteInventoryEntry {
  suggestedIdPrefix: string;
  explicitId?: string;
  sourceText: string;
  languageCode: SpeechLanguage;
  kind: TtsKind;
  contentType: AudioContentType;
  priority: AudioPriority;
  category: string;
  section: string;
  linkedWordId?: string;
  linkedLesson?: string;
  emotion?: string;
  notes?: string;
}

export interface CompleteInventoryReport {
  scannedAt: string;
  totalUniqueEntries: number;
  sanskritEntries: number;
  englishSupportEntries: number;
  sanskritBreakdown: Record<AudioContentType, number>;
  bySection: Record<string, number>;
  entries: CompleteInventoryEntry[];
}

const DVIVACHANA_GUARD_PATTERN = /द्विवचन|dvivachana/i;

/**
 * Returns true ONLY when the text is genuinely Sanskrit (Devanagari-dominant),
 * preventing English prose that quotes 1–2 Sanskrit examples (e.g.
 * `"Use भवतः नाम किम्? when asking a boy's name."`) from being misclassified as `sa`.
 */
export function isPrimarilySanskrit(text: string): boolean {
  const devanagariMatches = text.match(/[\u0900-\u097F]/g);
  const devanagariCount = devanagariMatches ? devanagariMatches.length : 0;
  if (devanagariCount === 0) return false;
  const latinMatches = text.match(/[A-Za-z]/g);
  const latinCount = latinMatches ? latinMatches.length : 0;
  if (latinCount === 0) return true;
  return devanagariCount >= latinCount * 1.5;
}

export function classifyAudioContentType(params: {
  sourceText: string;
  kind: TtsKind;
  category?: string;
  explicitContentType?: AudioContentType;
}): AudioContentType {
  if (params.explicitContentType) return params.explicitContentType;
  const cat = (params.category ?? '').toLowerCase();
  const text = params.sourceText.trim();

  if (
    params.kind === 'companion-correct' ||
    params.kind === 'companion-wrong' ||
    params.kind === 'sfx' ||
    cat.includes('feedback')
  ) {
    return 'feedback';
  }
  if (cat.includes('question') || text.includes('?')) {
    return 'question';
  }
  if (cat.includes('answer') || cat.includes('option')) {
    return 'answer';
  }
  if (params.kind === 'instruction' || /instruction|prompt|explanation/.test(cat)) {
    return 'instruction';
  }
  if (
    params.kind === 'sentence' ||
    params.kind === 'shloka' ||
    params.kind === 'subhashita' ||
    params.kind === 'sutra' ||
    /\s|[।॥]/.test(text)
  ) {
    return 'sentence';
  }
  if (params.kind === 'sanskrit') {
    return 'word';
  }
  return 'other';
}

function cleanTextForSpeech(raw: string | undefined | null): string {
  if (!raw) return '';
  return normalizeSourceText(
    raw
      .replace(/_+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

/**
 * Core ShabdaFun headings, section titles, navigation prompts, and learning instructions used across screens.
 */
const CORE_HEADINGS_AND_PROMPTS: Array<{
  text: string;
  languageCode: SpeechLanguage;
  kind: TtsKind;
  contentType: AudioContentType;
  priority: AudioPriority;
  category: string;
  notes: string;
}> = [
  { text: 'नमस्ते', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'ShabdaFun greeting' },
  { text: 'अभ्यासः', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Abhyasa section heading' },
  { text: 'शब्दकोशः', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Wordbook heading' },
  { text: 'चित्रपदकोशः', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Picture dictionary heading' },
  { text: 'एकवचनम्', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Singular grammar heading' },
  { text: 'बहुवचनम्', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Plural grammar heading' },
  { text: 'पुंल्लिङ्गम्', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Masculine gender heading' },
  { text: 'स्त्रीलिङ्गम्', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Feminine gender heading' },
  { text: 'नपुंसकलिङ्गम्', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Neuter gender heading' },
  { text: 'दिनचर्या', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Daily challenge heading' },
  { text: 'दैनिक आव्हानम्', languageCode: 'sa', kind: 'sentence', contentType: 'other', priority: 1, category: 'Headings & Greetings', notes: 'Daily challenge banner heading' },
  { text: 'सन्धि-प्रयोगशाला', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Sandhi Lab heading' },
  { text: 'उच्चारण-अभ्यासः', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Pronunciation Studio heading' },
  { text: 'वाक्-अभ्यासः', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Speech practice heading' },
  { text: 'मम अध्ययनम्', languageCode: 'sa', kind: 'sentence', contentType: 'other', priority: 1, category: 'Headings & Greetings', notes: 'My Learning dashboard heading' },
  { text: 'संस्कृतस्पर्धा', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Sanskrit leaderboard heading' },
  { text: 'अभ्यासः पूर्णः', languageCode: 'sa', kind: 'sentence', contentType: 'other', priority: 1, category: 'Headings & Greetings', notes: 'Exercise completed heading' },
  { text: 'प्रथमः विभागः', languageCode: 'sa', kind: 'sentence', contentType: 'other', priority: 1, category: 'Abhyasa Section Titles', notes: 'Abhyasa Section 1 title' },
  { text: 'द्वितीयः विभागः', languageCode: 'sa', kind: 'sentence', contentType: 'other', priority: 1, category: 'Abhyasa Section Titles', notes: 'Abhyasa Section 2 title' },
  { text: 'तृतीयः विभागः', languageCode: 'sa', kind: 'sentence', contentType: 'other', priority: 1, category: 'Abhyasa Section Titles', notes: 'Abhyasa Section 3 title' },
  { text: 'चतुर्थः विभागः', languageCode: 'sa', kind: 'sentence', contentType: 'other', priority: 1, category: 'Abhyasa Section Titles', notes: 'Abhyasa Section 4 title' },
  { text: 'वस्तूनां लिङ्गभेदः', languageCode: 'sa', kind: 'sentence', contentType: 'other', priority: 1, category: 'Headings & Greetings', notes: 'Gender of objects heading' },
  { text: 'चित्रं दृष्ट्वा उचितं वाक्यं चिनोतु।', languageCode: 'sa', kind: 'sentence', contentType: 'instruction', priority: 1, category: 'Learning Prompts', notes: 'Abhyasa core instruction prompt' },
  { text: 'समीचीनं पदं चिनुत!', languageCode: 'sa', kind: 'sentence', contentType: 'instruction', priority: 1, category: 'Learning Prompts', notes: 'Choose the right word prompt' },
  { text: 'शृणुत वदत च।', languageCode: 'sa', kind: 'sentence', contentType: 'instruction', priority: 1, category: 'Learning Prompts', notes: 'Listen and speak prompt' },
  { text: 'उचितं उत्तरं चिनोतु।', languageCode: 'sa', kind: 'sentence', contentType: 'instruction', priority: 1, category: 'Learning Prompts', notes: 'Choose the correct answer prompt' },
  { text: 'स्वागतम्!', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Welcome greeting' },
  { text: 'धन्यवादः!', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Thank you expression' },
  { text: 'शुभम्!', languageCode: 'sa', kind: 'sanskrit', contentType: 'word', priority: 1, category: 'Headings & Greetings', notes: 'Well done completion greeting' },
];

/**
 * Scans EVERY learning section, vocabulary bank, game, grammar rule, Abhyāsa exercise,
 * and dynamic CMS/Studio content item in ShabdaFun to produce a complete deduplicated audio inventory.
 *
 * Strictly skips any द्विवचनम् text to honor ShabdaFun's curriculum convention.
 */
export function buildCompleteShabdaFunAudioInventory(options?: {
  liveAbhyasaExercises?: AbhyasaExercise[];
  liveCmsItems?: DevSanskritContentItem[];
  liveCmsGames?: DevGameConfig[];
}): CompleteInventoryReport {
  const dedupeMap = new Map<string, CompleteInventoryEntry>();

  const register = (entry: Omit<CompleteInventoryEntry, 'contentType'> & { contentType?: AudioContentType }) => {
    const clean = cleanTextForSpeech(entry.sourceText);
    if (!clean || clean.length < 1) return;
    if (DVIVACHANA_GUARD_PATTERN.test(clean)) return;

    const resolvedContentType = classifyAudioContentType({
      sourceText: clean,
      kind: entry.kind,
      category: entry.category,
      explicitContentType: entry.contentType,
    });

    // Deduplicate identical text per language so one WAV file serves all modules cleanly
    const dedupeKey = `${entry.languageCode}|${clean}`;
    const existing = dedupeMap.get(dedupeKey);
    if (existing) {
      if (entry.priority < existing.priority) existing.priority = entry.priority;
      if (entry.explicitId && !existing.explicitId) existing.explicitId = entry.explicitId;
      if (entry.emotion && !existing.emotion) existing.emotion = entry.emotion;
      if (entry.linkedWordId && !existing.linkedWordId) existing.linkedWordId = entry.linkedWordId;
      // Preserve explicit feedback/sutra/shloka/subhashita kind over generic sanskrit/sentence
      if (
        (entry.kind === 'companion-correct' ||
          entry.kind === 'companion-wrong' ||
          entry.kind === 'sutra' ||
          entry.kind === 'shloka' ||
          entry.kind === 'subhashita') &&
        (existing.kind === 'sanskrit' || existing.kind === 'sentence')
      ) {
        existing.kind = entry.kind;
      }
      if (resolvedContentType === 'feedback') {
        existing.contentType = 'feedback';
      }
      return;
    }

    dedupeMap.set(dedupeKey, {
      ...entry,
      sourceText: clean,
      contentType: resolvedContentType,
    });
  };

  // 1. All 6 Frog Feedback Expressions (Priority 1)
  for (const expr of ALL_FROG_FEEDBACK_EXPRESSIONS) {
    register({
      suggestedIdPrefix: 'frog-fb',
      explicitId: expr.assetId,
      sourceText: expr.text,
      languageCode: expr.languageCode,
      kind: expr.ttsKind,
      contentType: 'feedback',
      priority: 1,
      category: 'Frog Feedback',
      section: 'Frog Feedback',
      emotion: expr.emotion,
      notes: `${expr.outcome === 'correct' ? 'Correct praise' : 'Wrong response'}: ${expr.english}`,
    });
  }

  // 2. Core UI Headings, Section Titles & Learning Prompts (Priority 1)
  for (const item of CORE_HEADINGS_AND_PROMPTS) {
    register({
      suggestedIdPrefix: 'core-prompt',
      sourceText: item.text,
      languageCode: item.languageCode,
      kind: item.kind,
      contentType: item.contentType,
      priority: item.priority,
      category: item.category,
      section: 'Headings & Prompts',
      emotion: 'neutral-teaching',
      notes: item.notes,
    });
  }

  // 3. Game Catalog Titles & Activity Descriptions (Static + Live CMS Games)
  const allGames: Array<{ id: string; title: string; sanskritTitle: string; tagline?: string }> = [
    ...GAME_CATALOG.map((g) => ({
      id: g.id,
      title: g.title,
      sanskritTitle: g.sanskritTitle,
      tagline: g.tagline,
    })),
    ...(options?.liveCmsGames ?? []).map((g) => ({
      id: g.id,
      title: g.title,
      sanskritTitle: g.sanskritTitle,
      tagline: g.description,
    })),
  ];

  for (const game of allGames) {
    if (game.sanskritTitle && isPrimarilySanskrit(game.sanskritTitle)) {
      register({
        suggestedIdPrefix: `game-title-${game.id}`,
        sourceText: game.sanskritTitle,
        languageCode: 'sa',
        kind: /\s/.test(game.sanskritTitle.trim()) ? 'sentence' : 'sanskrit',
        contentType: 'other',
        priority: 1,
        category: 'Game Titles',
        section: 'Games & Activities',
        linkedLesson: game.title,
        emotion: 'happy-warm',
        notes: `Sanskrit title for ${game.title}`,
      });
    }
    if (game.tagline) {
      const isSa = isPrimarilySanskrit(game.tagline);
      register({
        suggestedIdPrefix: `game-desc-${game.id}`,
        sourceText: game.tagline,
        languageCode: isSa ? 'sa' : 'en',
        kind: isSa ? 'sentence' : 'instruction',
        contentType: 'instruction',
        priority: 3,
        category: 'Activity Descriptions',
        section: 'Games & Activities',
        linkedLesson: game.title,
        emotion: 'neutral-teaching',
        notes: `Activity description for ${game.title}`,
      });
    }
  }

  // 4. Complete Vocabulary Bank (`SANSKRIT_WORDS` — includes all Chitra Pada Kosha words)
  for (const word of SANSKRIT_WORDS) {
    register({
      suggestedIdPrefix: `vocab-${word.id}`,
      sourceText: word.devanagari,
      languageCode: 'sa',
      kind: /\s|[।॥?!]/.test(word.devanagari) ? 'sentence' : 'sanskrit',
      contentType: /\s|[।॥?!]/.test(word.devanagari) ? 'sentence' : 'word',
      priority: word.level === 'starter' ? 1 : 2,
      category: word.category,
      section: 'Vocabulary & Chitra Pada Kosha',
      linkedWordId: word.id,
      linkedLesson: word.category,
      emotion: 'neutral-teaching',
      notes: `${word.english} (${word.iast})`,
    });

    if (word.english) {
      register({
        suggestedIdPrefix: `vocab-meaning-${word.id}`,
        sourceText: word.english,
        languageCode: 'en',
        kind: 'instruction',
        contentType: 'instruction',
        priority: 3,
        category: 'Vocabulary Meanings',
        section: 'Vocabulary Explanations',
        linkedWordId: word.id,
        linkedLesson: word.category,
        emotion: 'neutral-teaching',
        notes: `English meaning for ${word.devanagari}`,
      });
    }

    if (word.funFact) {
      register({
        suggestedIdPrefix: `vocab-fact-${word.id}`,
        sourceText: word.funFact,
        languageCode: 'en',
        kind: 'instruction',
        contentType: 'instruction',
        priority: 3,
        category: 'Learning Explanations',
        section: 'Vocabulary Explanations',
        linkedWordId: word.id,
        linkedLesson: word.category,
        emotion: 'neutral-teaching',
        notes: `Fun fact for ${word.devanagari}`,
      });
    }
  }

  // 5. Vachana Pairs (Strictly Ekavachana & Bahuvachana — Zero Dvivachana)
  for (const pair of VACHANA_PAIRS) {
    register({
      suggestedIdPrefix: `vachana-sg-${pair.id}`,
      sourceText: pair.singularDevanagari,
      languageCode: 'sa',
      kind: 'sanskrit',
      contentType: 'word',
      priority: 2,
      category: 'Vachana Pairs',
      section: 'Vachana & Grammar',
      linkedWordId: pair.id,
      linkedLesson: pair.gender,
      emotion: 'neutral-teaching',
      notes: `Singular: ${pair.singularEnglish}`,
    });
    register({
      suggestedIdPrefix: `vachana-pl-${pair.id}`,
      sourceText: pair.pluralDevanagari,
      languageCode: 'sa',
      kind: 'sanskrit',
      contentType: 'word',
      priority: 2,
      category: 'Vachana Pairs',
      section: 'Vachana & Grammar',
      linkedWordId: pair.id,
      linkedLesson: pair.gender,
      emotion: 'neutral-teaching',
      notes: `Plural: ${pair.pluralEnglish}`,
    });
    if (pair.grammarTip) {
      register({
        suggestedIdPrefix: `vachana-tip-${pair.id}`,
        sourceText: pair.grammarTip,
        languageCode: 'en',
        kind: 'instruction',
        contentType: 'instruction',
        priority: 3,
        category: 'Grammar Explanations',
        section: 'Vachana & Grammar',
        linkedWordId: pair.id,
        linkedLesson: pair.gender,
        emotion: 'neutral-teaching',
        notes: `Grammar tip for ${pair.singularDevanagari} -> ${pair.pluralDevanagari}`,
      });
    }
  }

  // 6. Pāṇini Sūtras & Sandhi Rules
  for (const sutra of PANINI_SUTRAS) {
    register({
      suggestedIdPrefix: `sutra-name-${sutra.id}`,
      sourceText: sutra.sandhiDevanagari,
      languageCode: 'sa',
      kind: 'sanskrit',
      contentType: 'word',
      priority: 2,
      category: 'Panini Sutras',
      section: 'Sandhi Lab & Sutras',
      linkedLesson: sutra.sandhiEnglish,
      emotion: 'neutral-teaching',
      notes: `Sandhi name (${sutra.sutraRef})`,
    });
    register({
      suggestedIdPrefix: `sutra-rule-${sutra.id}`,
      sourceText: sutra.sutraDevanagari,
      languageCode: 'sa',
      kind: 'sutra',
      contentType: 'sentence',
      priority: 2,
      category: 'Panini Sutras',
      section: 'Sandhi Lab & Sutras',
      linkedLesson: sutra.sandhiEnglish,
      emotion: 'neutral-teaching',
      notes: `${sutra.sutraRef}: ${sutra.sutraIast}`,
    });
    if (sutra.simpleRule) {
      register({
        suggestedIdPrefix: `sutra-explain-${sutra.id}`,
        sourceText: sutra.simpleRule,
        languageCode: 'en',
        kind: 'instruction',
        contentType: 'instruction',
        priority: 3,
        category: 'Sandhi Explanations',
        section: 'Sandhi Lab & Sutras',
        linkedLesson: sutra.sandhiEnglish,
        emotion: 'neutral-teaching',
        notes: `Simple rule for ${sutra.sutraDevanagari}`,
      });
    }
    if (sutra.example) {
      const cleanEx = sutra.example.replace(/[+=]/g, ' ').replace(/\s+/g, ' ').trim();
      if (isPrimarilySanskrit(cleanEx)) {
        register({
          suggestedIdPrefix: `sutra-ex-${sutra.id}`,
          sourceText: cleanEx,
          languageCode: 'sa',
          kind: 'sentence',
          contentType: 'sentence',
          priority: 2,
          category: 'Sandhi Examples',
          section: 'Sandhi Lab & Sutras',
          linkedLesson: sutra.sandhiEnglish,
          emotion: 'neutral-teaching',
          notes: `Sandhi example: ${sutra.example}`,
        });
      }
    }
  }

  // 7. Sandhi Puzzles (Parts, Results, Distractors & Rule Hints)
  for (const puzzle of SANDHI_PUZZLES) {
    const lesson = `Sandhi Lab (${puzzle.sandhiType})`;
    for (const part of [puzzle.partA.devanagari, puzzle.partB.devanagari, puzzle.result.devanagari]) {
      register({
        suggestedIdPrefix: `sandhi-${puzzle.id}`,
        sourceText: part,
        languageCode: 'sa',
        kind: 'sanskrit',
        contentType: 'word',
        priority: 2,
        category: 'Sandhi Puzzles',
        section: 'Sandhi Lab & Sutras',
        linkedLesson: lesson,
        emotion: 'neutral-teaching',
        notes: `Sandhi puzzle ${puzzle.id}`,
      });
    }
    for (const d of [...puzzle.distractors, ...puzzle.missingDistractors]) {
      register({
        suggestedIdPrefix: `sandhi-opt-${puzzle.id}`,
        sourceText: d.devanagari,
        languageCode: 'sa',
        kind: 'sanskrit',
        contentType: 'answer',
        priority: 3,
        category: 'Sandhi Options',
        section: 'Sandhi Lab & Sutras',
        linkedLesson: lesson,
        emotion: 'neutral-teaching',
        notes: `Sandhi option for ${puzzle.id}`,
      });
    }
    if (puzzle.ruleHint) {
      register({
        suggestedIdPrefix: `sandhi-hint-${puzzle.id}`,
        sourceText: puzzle.ruleHint,
        languageCode: 'en',
        kind: 'instruction',
        contentType: 'instruction',
        priority: 3,
        category: 'Sandhi Explanations',
        section: 'Sandhi Lab & Sutras',
        linkedLesson: lesson,
        emotion: 'neutral-teaching',
        notes: `Rule hint for ${puzzle.id}`,
      });
    }
  }

  // 8. Complete Abhyāsa Exercises (Merge Live Store + Seed Sections 1–4 so nothing is ever missed)
  const seedExercises = createSeedAbhyasaExercises();
  const mergedExerciseMap = new Map<string, AbhyasaExercise>();
  for (const ex of seedExercises) mergedExerciseMap.set(ex.id, ex);
  for (const ex of options?.liveAbhyasaExercises ?? []) mergedExerciseMap.set(ex.id, ex);
  const abhyasaExercises = Array.from(mergedExerciseMap.values());

  for (const ex of abhyasaExercises) {
    const lessonLabel = `Abhyāsa ${ex.code} — ${ex.titleEnglish}`;
    if (ex.titleDevanagari && isPrimarilySanskrit(ex.titleDevanagari)) {
      register({
        suggestedIdPrefix: 'abhyasa-title',
        sourceText: ex.titleDevanagari,
        languageCode: 'sa',
        kind: /\s|[।॥?!]/.test(ex.titleDevanagari) ? 'sentence' : 'sanskrit',
        contentType: 'other',
        priority: 2,
        category: 'abhyasa-titles',
        section: `Abhyāsa Section ${ex.section}`,
        linkedLesson: lessonLabel,
        emotion: 'neutral-teaching',
        notes: `Topic ${ex.code} Sanskrit heading`,
      });
    }

    if (ex.subtitle) {
      const isSa = isPrimarilySanskrit(ex.subtitle);
      register({
        suggestedIdPrefix: 'abhyasa-instr',
        sourceText: ex.subtitle,
        languageCode: isSa ? 'sa' : 'en',
        kind: isSa ? 'sentence' : 'instruction',
        contentType: 'instruction',
        priority: 3,
        category: 'abhyasa-instructions',
        section: `Abhyāsa Section ${ex.section}`,
        linkedLesson: lessonLabel,
        emotion: 'neutral-teaching',
        notes: `Description for ${ex.code}`,
      });
    }

    for (const q of ex.questions) {
      const questionText = cleanTextForSpeech(q.audioText || q.questionSentence);
      if (questionText) {
        const isSa = isPrimarilySanskrit(questionText);
        register({
          suggestedIdPrefix: 'abhyasa-q',
          sourceText: questionText,
          languageCode: isSa ? 'sa' : 'en',
          kind: isSa
            ? /\s|[।॥?!]/.test(questionText)
              ? 'sentence'
              : 'sanskrit'
            : 'instruction',
          contentType: 'question',
          priority: 2,
          category: 'abhyasa-questions',
          section: `Abhyāsa Section ${ex.section}`,
          linkedLesson: lessonLabel,
          emotion: 'neutral-teaching',
          notes: `Question ${q.order} of ${ex.code}`,
        });
      }

      if (q.instructionEn) {
        const isSa = isPrimarilySanskrit(q.instructionEn);
        register({
          suggestedIdPrefix: 'abhyasa-hint',
          sourceText: q.instructionEn,
          languageCode: isSa ? 'sa' : 'en',
          kind: isSa ? 'sentence' : 'instruction',
          contentType: 'instruction',
          priority: 3,
          category: 'abhyasa-instructions',
          section: `Abhyāsa Section ${ex.section}`,
          linkedLesson: lessonLabel,
          emotion: 'neutral-teaching',
          notes: `Question instruction for ${ex.code} Q${q.order}`,
        });
      }

      for (let i = 0; i < q.options.length; i += 1) {
        const opt = q.options[i];
        const optText = cleanTextForSpeech(opt.audioText || opt.sentence);
        if (!optText) continue;
        const isCorrect = i === q.correctIndex;
        const isSa = isPrimarilySanskrit(optText);
        register({
          suggestedIdPrefix: isCorrect ? 'abhyasa-ans' : 'abhyasa-opt',
          sourceText: optText,
          languageCode: isSa ? 'sa' : 'en',
          kind: isSa
            ? /\s|[।॥?!]/.test(optText)
              ? 'sentence'
              : 'sanskrit'
            : 'instruction',
          contentType: 'answer',
          priority: isCorrect ? 2 : 3,
          category: isCorrect ? 'abhyasa-correct-answers' : 'abhyasa-answers',
          section: `Abhyāsa Section ${ex.section}`,
          linkedLesson: lessonLabel,
          emotion: 'neutral-teaching',
          notes: `${isCorrect ? 'Correct answer' : 'Answer option'} for ${ex.code} Q${q.order}`,
        });
      }

      if (q.grammarNote) {
        const isSa = isPrimarilySanskrit(q.grammarNote);
        register({
          suggestedIdPrefix: 'abhyasa-note',
          sourceText: q.grammarNote,
          languageCode: isSa ? 'sa' : 'en',
          kind: isSa ? 'sentence' : 'instruction',
          contentType: 'instruction',
          priority: 3,
          category: 'abhyasa-explanations',
          section: `Abhyāsa Section ${ex.section}`,
          linkedLesson: lessonLabel,
          emotion: 'neutral-teaching',
          notes: `Grammar explanation for ${ex.code} Q${q.order}`,
        });
      }
    }
  }

  // 9. Dynamic Custom Content Added via Developer CMS / Studio (including singular & plural forms)
  for (const item of options?.liveCmsItems ?? []) {
    if (item.status !== 'published') continue;
    const lessonRef = item.section ? `Section ${item.section}` : item.category;
    const isSentenceCat =
      item.category === 'sentence' ||
      item.category === 'shloka' ||
      item.category === 'subhashita' ||
      item.category === 'story' ||
      item.category === 'instruction' ||
      item.category === 'game_instruction';

    if (item.sanskritText && isPrimarilySanskrit(item.sanskritText)) {
      const kind: TtsKind =
        item.category === 'shloka'
          ? 'shloka'
          : item.category === 'subhashita'
            ? 'subhashita'
            : isSentenceCat || /\s|[।॥?!]/.test(item.sanskritText)
              ? 'sentence'
              : 'sanskrit';
      const contentType: AudioContentType =
        item.category === 'instruction' || item.category === 'game_instruction'
          ? 'instruction'
          : kind === 'sanskrit'
            ? 'word'
            : 'sentence';

      const cmsEmotion = resolveDefaultEmotionForContent({
        sourceText: item.sanskritText,
        kind,
        contentType,
        category: `CMS ${item.category}`,
        section: 'Custom Studio Content',
      });
      register({
        explicitId: `cms-${item.id}`,
        suggestedIdPrefix: `cms-${item.id}`,
        sourceText: item.sanskritText,
        languageCode: 'sa',
        kind,
        contentType,
        priority: 2,
        category: `CMS ${item.category}`,
        section: 'Custom Studio Content',
        linkedWordId: `cms:${item.id}`,
        linkedLesson: lessonRef,
        emotion: cmsEmotion,
        notes: item.englishMeaning || `Custom CMS item ${item.id}`,
      });
    }

    if (item.singularForm && isPrimarilySanskrit(item.singularForm)) {
      register({
        explicitId: `cms-sg-${item.id}`,
        suggestedIdPrefix: `cms-sg-${item.id}`,
        sourceText: item.singularForm,
        languageCode: 'sa',
        kind: /\s|[।॥?!]/.test(item.singularForm) ? 'sentence' : 'sanskrit',
        contentType: /\s|[।॥?!]/.test(item.singularForm) ? 'sentence' : 'word',
        priority: 2,
        category: `CMS ${item.category}`,
        section: 'Custom Studio Content',
        linkedWordId: `cms:${item.id}`,
        linkedLesson: lessonRef,
        emotion: 'default',
        notes: `Singular form of ${item.title || item.id}`,
      });
    }

    if (item.pluralForm && isPrimarilySanskrit(item.pluralForm)) {
      register({
        explicitId: `cms-pl-${item.id}`,
        suggestedIdPrefix: `cms-pl-${item.id}`,
        sourceText: item.pluralForm,
        languageCode: 'sa',
        kind: /\s|[।॥?!]/.test(item.pluralForm) ? 'sentence' : 'sanskrit',
        contentType: /\s|[।॥?!]/.test(item.pluralForm) ? 'sentence' : 'word',
        priority: 2,
        category: `CMS ${item.category}`,
        section: 'Custom Studio Content',
        linkedWordId: `cms:${item.id}`,
        linkedLesson: lessonRef,
        emotion: 'default',
        notes: `Plural form of ${item.title || item.id}`,
      });
    }

    if (item.englishMeaning) {
      register({
        suggestedIdPrefix: `cms-en-${item.id}`,
        sourceText: item.englishMeaning,
        languageCode: 'en',
        kind: 'instruction',
        contentType: 'instruction',
        priority: 3,
        category: 'CMS Meanings',
        section: 'Custom Studio Content',
        linkedWordId: `cms:${item.id}`,
        linkedLesson: lessonRef,
        emotion: 'gentle',
        notes: `English meaning for CMS item ${item.id}`,
      });
    }
  }

  const entries = Array.from(dedupeMap.values());
  const bySection: Record<string, number> = {};
  const sanskritBreakdown: Record<AudioContentType, number> = {
    word: 0,
    sentence: 0,
    question: 0,
    answer: 0,
    instruction: 0,
    feedback: 0,
    other: 0,
  };
  let sanskritEntries = 0;
  let englishSupportEntries = 0;
  for (const e of entries) {
    bySection[e.section] = (bySection[e.section] ?? 0) + 1;
    if (e.languageCode === 'sa') {
      sanskritEntries += 1;
      sanskritBreakdown[e.contentType] = (sanskritBreakdown[e.contentType] ?? 0) + 1;
    } else {
      englishSupportEntries += 1;
    }
  }

  return {
    scannedAt: new Date().toISOString(),
    totalUniqueEntries: entries.length,
    sanskritEntries,
    englishSupportEntries,
    sanskritBreakdown,
    bySection,
    entries,
  };
}
