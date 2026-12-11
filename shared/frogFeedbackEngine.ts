/**
 * Intelligent Context-Aware Frog Feedback Engine for ShabdaFun.
 *
 * Implements weighted, anti-repetitive randomization for:
 * - Correct answers: speaks the actual correct Sanskrit answer FIRST, then a praise expression
 *   ("उत्तमम्!" default, randomly varied with "सुन्दरम्!" and "अत्युत्तमम्!").
 * - Wrong answers: weighted natural variation across:
 *     A. "पुनः प्रयत्नं करोतु।" (gentle encouragement — most frequent in learning/practice)
 *     B. "न न न!" (playful frog reaction — three crisp short-a syllables, occasional)
 *     C. "न!" (short quick response — used more in fast-paced games, rare in learning)
 */

export type FrogFeedbackActivityContext = 'learning' | 'fast-paced';
export type FrogFeedbackAgeGroup = '5-7' | '8-10' | '11-14';

export type FrogFeedbackEmotion =
  | 'happy-praise'
  | 'happy-warm'
  | 'happy-excited'
  | 'gentle-encourage'
  | 'playful-wrong'
  | 'short-wrong';

export interface FrogFeedbackExpression {
  id: string;
  assetId: string;
  outcome: 'correct' | 'wrong';
  text: string;
  iast: string;
  english: string;
  ttsKind: 'companion-correct' | 'companion-wrong';
  languageCode: 'sa';
  emotion: FrogFeedbackEmotion;
  isDefault?: boolean;
  /** Base probability weights per activity context */
  weights: Record<FrogFeedbackActivityContext, number>;
  /** Maximum consecutive repetitions allowed before forcing natural variety */
  maxConsecutive: number;
  description: string;
}

export const CORRECT_FROG_EXPRESSIONS: readonly FrogFeedbackExpression[] = [
  {
    id: 'praise-uttamam',
    assetId: 'p1-companion-uttamam',
    outcome: 'correct',
    text: 'उत्तमम्!',
    iast: 'Uttamam!',
    english: 'Excellent!',
    ttsKind: 'companion-correct',
    languageCode: 'sa',
    emotion: 'happy-praise',
    isDefault: true,
    weights: {
      learning: 0.56,
      'fast-paced': 0.62,
    },
    maxConsecutive: 2,
    description: 'Default cheerful Sanskrit praise (used most frequently without repeating continuously).',
  },
  {
    id: 'praise-sundaram',
    assetId: 'p1-companion-sundaram',
    outcome: 'correct',
    text: 'सुन्दरम्!',
    iast: 'Sundaram!',
    english: 'Beautiful!',
    ttsKind: 'companion-correct',
    languageCode: 'sa',
    emotion: 'happy-warm',
    weights: {
      learning: 0.24,
      'fast-paced': 0.22,
    },
    maxConsecutive: 1,
    description: 'Warm, appreciative praise for natural variety.',
  },
  {
    id: 'praise-atyuttamam',
    assetId: 'p1-companion-atyuttamam',
    outcome: 'correct',
    text: 'अत्युत्तमम्!',
    iast: 'Atyuttamam!',
    english: 'Superb!',
    ttsKind: 'companion-correct',
    languageCode: 'sa',
    emotion: 'happy-excited',
    weights: {
      learning: 0.2,
      'fast-paced': 0.16,
    },
    maxConsecutive: 1,
    description: 'Excited celebratory praise for standout answers.',
  },
] as const;

export const WRONG_FROG_EXPRESSIONS: readonly FrogFeedbackExpression[] = [
  {
    id: 'wrong-gentle',
    assetId: 'p1-companion-wrong-gentle',
    outcome: 'wrong',
    text: 'पुनः प्रयत्नं करोतु।',
    iast: 'Punaḥ prayatnaṁ karotu.',
    english: 'Please try again.',
    ttsKind: 'companion-wrong',
    languageCode: 'sa',
    emotion: 'gentle-encourage',
    isDefault: true,
    weights: {
      learning: 0.58,
      'fast-paced': 0.36,
    },
    maxConsecutive: 2,
    description: 'Gentle, encouraging Sanskrit prompt to try again (most frequent).',
  },
  {
    id: 'wrong-playful',
    assetId: 'p1-companion-wrong-playful',
    outcome: 'wrong',
    text: 'न न न!',
    iast: 'Na na na!',
    english: 'No, no, no! Try again!',
    ttsKind: 'companion-wrong',
    languageCode: 'sa',
    emotion: 'playful-wrong',
    weights: {
      learning: 0.28,
      'fast-paced': 0.26,
    },
    maxConsecutive: 1,
    description: 'Playful frog reaction with three crisp short-a syllables ("न न न!").',
  },
  {
    id: 'wrong-short',
    assetId: 'p1-companion-wrong-short',
    outcome: 'wrong',
    text: 'न!',
    iast: 'Na!',
    english: 'Nope!',
    ttsKind: 'companion-wrong',
    languageCode: 'sa',
    emotion: 'short-wrong',
    weights: {
      learning: 0.14,
      'fast-paced': 0.38,
    },
    maxConsecutive: 1,
    description: 'Short, quick Sanskrit response suited to fast-paced games.',
  },
] as const;

export const ALL_FROG_FEEDBACK_EXPRESSIONS: readonly FrogFeedbackExpression[] = [
  ...CORRECT_FROG_EXPRESSIONS,
  ...WRONG_FROG_EXPRESSIONS,
];

export function formatCorrectAnswerWithPraise(
  correctAnswerText: string | undefined,
  praise: FrogFeedbackExpression,
): string {
  const cleanAnswer = (correctAnswerText ?? '')
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .trim();
  if (!cleanAnswer) return praise.text;
  const endsWithPunct = /[।॥!?.]$/.test(cleanAnswer);
  const answerWithPunct = endsWithPunct ? cleanAnswer : `${cleanAnswer}।`;
  return `${answerWithPunct} ${praise.text}`;
}

export interface FeedbackSelectionOptions {
  context?: FrogFeedbackActivityContext;
  ageGroup?: FrogFeedbackAgeGroup;
  /** Optional deterministic RNG (0..1) for automated testing */
  rng?: () => number;
}

function countTrailingRepeats(history: string[], candidateId: string): number {
  let count = 0;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i] === candidateId) {
      count += 1;
    } else {
      break;
    }
  }
  return count;
}

function adjustWeightForAge(
  expr: FrogFeedbackExpression,
  baseWeight: number,
  ageGroup?: FrogFeedbackAgeGroup,
): number {
  if (!ageGroup) return baseWeight;
  if (expr.outcome === 'wrong') {
    if (ageGroup === '5-7') {
      if (expr.id === 'wrong-playful') return baseWeight * 1.25;
      if (expr.id === 'wrong-short') return baseWeight * 0.75;
    } else if (ageGroup === '11-14') {
      if (expr.id === 'wrong-playful') return baseWeight * 0.78;
      if (expr.id === 'wrong-short') return baseWeight * 1.15;
    }
  } else if (expr.outcome === 'correct') {
    if (ageGroup === '5-7' && expr.id === 'praise-atyuttamam') {
      return baseWeight * 1.15;
    }
  }
  return baseWeight;
}

export class FrogFeedbackRandomizer {
  private correctHistory: string[] = [];
  private wrongHistory: string[] = [];
  private readonly maxHistory = 12;

  private pickFromPool(
    pool: readonly FrogFeedbackExpression[],
    history: string[],
    options: FeedbackSelectionOptions = {},
  ): FrogFeedbackExpression {
    const context: FrogFeedbackActivityContext = options.context ?? 'learning';
    const rng = options.rng ?? Math.random;

    // Filter out expressions that hit their maxConsecutive cap so the frog never sounds repetitive
    let eligible = pool.filter(
      (expr) => countTrailingRepeats(history, expr.id) < expr.maxConsecutive,
    );
    if (eligible.length === 0) {
      eligible = [...pool];
    }

    // Apply soft recency decay if an expression was just used once (encourages organic variety)
    const weighted = eligible.map((expr) => {
      let w = adjustWeightForAge(expr, expr.weights[context], options.ageGroup);
      const lastUsed = history[history.length - 1] === expr.id;
      if (lastUsed) {
        w *= 0.45;
      }
      return { expr, weight: Math.max(0.01, w) };
    });

    const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
    let roll = Math.max(0, Math.min(0.999999, rng())) * totalWeight;
    let chosen = weighted[0].expr;
    for (const item of weighted) {
      roll -= item.weight;
      if (roll <= 0) {
        chosen = item.expr;
        break;
      }
    }

    history.push(chosen.id);
    if (history.length > this.maxHistory) {
      history.shift();
    }
    return chosen;
  }

  pickCorrectPraise(options?: FeedbackSelectionOptions): FrogFeedbackExpression {
    return this.pickFromPool(CORRECT_FROG_EXPRESSIONS, this.correctHistory, options);
  }

  pickWrongResponse(options?: FeedbackSelectionOptions): FrogFeedbackExpression {
    return this.pickFromPool(WRONG_FROG_EXPRESSIONS, this.wrongHistory, options);
  }

  reset(): void {
    this.correctHistory = [];
    this.wrongHistory = [];
  }
}

export const sharedFrogFeedbackRandomizer = new FrogFeedbackRandomizer();
