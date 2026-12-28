import type { AbhyasaQuestion } from '../../shared/abhyasaTypes';

export const MAX_QUESTION_ATTEMPTS = 2;

export type QuestionResolutionStatus =
  | 'first_attempt_correct'
  | 'second_attempt_correct'
  | 'revealed_after_two_wrong';

export interface QuestionAttemptEntry {
  optionIndex: number;
  optionId: string;
  isCorrect: boolean;
  submittedAt: number;
}

/**
 * Per-question submission & attempt state for Abhyāsa lessons.
 * - Maximum 2 attempts per question (`MAX_QUESTION_ATTEMPTS = 2`).
 * - After 1 wrong attempt: `locked === false`, `attempts === 1`, wrong option is marked tried
 *   while remaining options stay selectable for the second chance.
 * - After 1st correct, 2nd correct, OR 2nd wrong (answer revealed): `locked === true` permanently.
 *   Locked questions can never be modified, re-submitted, or re-scored.
 */
export interface SubmittedQuestionAnswer {
  questionId: string;
  attemptHistory: readonly QuestionAttemptEntry[];
  attempts: number;
  wrongOptionIndices: readonly number[];
  selectedOptionIndex: number;
  selectedOptionId: string;
  correctOptionIndex: number;
  correctOptionId: string;
  /** Final correctness of the last submitted attempt (true on 1st or 2nd attempt correct, false when revealed after 2 wrong tries) */
  isCorrect: boolean;
  /** Whether the first attempt was correct (used by existing server-authoritative scoring rules) */
  firstTryCorrect: boolean;
  firstSelectedOptionId: string;
  finalSelectedOptionId: string;
  /** Exact resolution once completed, or null while awaiting second attempt */
  resolution: QuestionResolutionStatus | null;
  /** True only once the question is finished and permanently read-only */
  readonly locked: boolean;
  feedbackTitle: string;
  feedbackDetail: string;
  submittedAt: number;
}

export type AnswerMapByQuestionId = Readonly<Record<string, SubmittedQuestionAnswer>>;

export type ForwardNavigationTarget =
  | { type: 'question'; index: number }
  | { type: 'results' }
  | { type: 'none' };

export type AttemptTransitionOutcome =
  | 'first_attempt_correct'
  | 'first_attempt_wrong_retry'
  | 'second_attempt_correct'
  | 'second_attempt_wrong_reveal'
  | 'already_locked'
  | 'duplicate_wrong_option';

/**
 * Pure, idempotent two-attempt state transition for a single Abhyāsa question.
 *
 * Enforces:
 * - Max 2 attempts per question (never allows a 3rd attempt).
 * - Blocks re-tapping an already-failed option on attempt 2 so children do not waste their second chance.
 * - Locks immediately on 1st correct, 2nd correct, or 2nd wrong (reveal).
 * - Never overwrites a locked question or resets attempt counts.
 */
export function recordQuestionAttempt(
  answersById: AnswerMapByQuestionId,
  params: {
    questionId: string;
    selectedOptionIndex: number;
    selectedOptionId: string;
    correctOptionIndex: number;
    correctOptionId: string;
    isCorrect: boolean;
    feedbackTitle: string;
    feedbackDetail: string;
    submittedAt: number;
  },
): {
  nextAnswers: AnswerMapByQuestionId;
  accepted: boolean;
  outcome: AttemptTransitionOutcome;
  record: SubmittedQuestionAnswer | null;
} {
  const existing = answersById[params.questionId];

  // Hard lock: completed questions can never be changed or accept a 3rd attempt
  if (existing?.locked || (existing && existing.attempts >= MAX_QUESTION_ATTEMPTS)) {
    return {
      nextAnswers: answersById,
      accepted: false,
      outcome: 'already_locked',
      record: existing ?? null,
    };
  }

  // Prevent accidentally tapping the exact same failed option on the second chance
  if (existing && existing.wrongOptionIndices.includes(params.selectedOptionIndex)) {
    return {
      nextAnswers: answersById,
      accepted: false,
      outcome: 'duplicate_wrong_option',
      record: existing,
    };
  }

  const nextAttemptNumber = (existing?.attempts ?? 0) + 1;
  const entry: QuestionAttemptEntry = {
    optionIndex: params.selectedOptionIndex,
    optionId: params.selectedOptionId,
    isCorrect: params.isCorrect,
    submittedAt: params.submittedAt,
  };
  const attemptHistory: readonly QuestionAttemptEntry[] = existing
    ? [...existing.attemptHistory, entry]
    : [entry];

  const wrongOptionIndices: readonly number[] = params.isCorrect
    ? existing?.wrongOptionIndices ?? []
    : [...(existing?.wrongOptionIndices ?? []), params.selectedOptionIndex];

  const firstSelectedOptionId = existing?.firstSelectedOptionId ?? params.selectedOptionId;
  const firstTryCorrect = nextAttemptNumber === 1 ? params.isCorrect : false;

  let outcome: AttemptTransitionOutcome;
  let resolution: QuestionResolutionStatus | null;
  let locked: boolean;

  if (nextAttemptNumber === 1) {
    if (params.isCorrect) {
      outcome = 'first_attempt_correct';
      resolution = 'first_attempt_correct';
      locked = true;
    } else {
      outcome = 'first_attempt_wrong_retry';
      resolution = null;
      locked = false;
    }
  } else if (params.isCorrect) {
    outcome = 'second_attempt_correct';
    resolution = 'second_attempt_correct';
    locked = true;
  } else {
    outcome = 'second_attempt_wrong_reveal';
    resolution = 'revealed_after_two_wrong';
    locked = true;
  }

  const nextRecord: SubmittedQuestionAnswer = {
    questionId: params.questionId,
    attemptHistory,
    attempts: nextAttemptNumber,
    wrongOptionIndices,
    selectedOptionIndex: params.selectedOptionIndex,
    selectedOptionId: params.selectedOptionId,
    correctOptionIndex: params.correctOptionIndex,
    correctOptionId: params.correctOptionId,
    isCorrect: params.isCorrect,
    firstTryCorrect,
    firstSelectedOptionId,
    finalSelectedOptionId: params.selectedOptionId,
    resolution,
    locked,
    feedbackTitle: params.feedbackTitle,
    feedbackDetail: params.feedbackDetail,
    submittedAt: params.submittedAt,
  };

  return {
    nextAnswers: {
      ...answersById,
      [params.questionId]: nextRecord,
    },
    accepted: true,
    outcome,
    record: nextRecord,
  };
}

/**
 * Returns true strictly when the question is completed and permanently locked.
 */
export function isQuestionLocked(
  answersById: AnswerMapByQuestionId,
  questionId: string | undefined,
): boolean {
  if (!questionId) return false;
  return Boolean(answersById[questionId]?.locked);
}

/**
 * Returns how many attempts remain for this question (2, 1, or 0).
 */
export function getRemainingAttempts(
  answersById: AnswerMapByQuestionId,
  questionId: string | undefined,
): number {
  if (!questionId) return MAX_QUESTION_ATTEMPTS;
  const record = answersById[questionId];
  if (!record) return MAX_QUESTION_ATTEMPTS;
  if (record.locked) return 0;
  return Math.max(0, MAX_QUESTION_ATTEMPTS - record.attempts);
}

/**
 * Returns true if the correct answer should be revealed on screen for this question
 * (ONLY when the question is locked: correct on 1st/2nd attempt, OR after 2 wrong attempts).
 * Never reveals the correct answer after just 1 wrong attempt.
 */
export function shouldRevealCorrectAnswer(
  answer: SubmittedQuestionAnswer | null | undefined,
): boolean {
  return Boolean(answer?.locked);
}

/**
 * Returns the index of the first incomplete (unlocked) question in the ordered sequence,
 * or -1 if every question in the lesson has been completed and locked.
 */
export function getNextUnansweredIndex(
  questions: readonly AbhyasaQuestion[],
  answersById: AnswerMapByQuestionId,
): number {
  return questions.findIndex((q) => !answersById[q.id]?.locked);
}

/**
 * Returns true when every question in the lesson is completed and locked.
 */
export function isLessonFullyAnswered(
  questions: readonly AbhyasaQuestion[],
  answersById: AnswerMapByQuestionId,
): boolean {
  return questions.length > 0 && questions.every((q) => Boolean(answersById[q.id]?.locked));
}

/**
 * Resolves the target index when the learner clicks "Previous".
 * - From the Results screen: returns the last question index (`totalCount - 1`) in read-only mode.
 * - From question index > 0: returns `currentIdx - 1`.
 * - From question index 0 (or empty list): returns `null` (Previous disabled).
 */
export function resolvePreviousIndex(
  currentIdx: number,
  isResultsScreen: boolean,
  totalCount: number,
): number | null {
  if (totalCount <= 0) return null;
  if (isResultsScreen) return totalCount - 1;
  if (currentIdx > 0) return currentIdx - 1;
  return null;
}

/**
 * Resolves where to navigate after a question completes (automatic advancement)
 * OR when the learner clicks Continue / Forward while reviewing a locked previous question.
 */
export function resolveForwardTarget(
  questions: readonly AbhyasaQuestion[],
  answersById: AnswerMapByQuestionId,
  currentIdx: number,
): ForwardNavigationTarget {
  if (questions.length === 0) return { type: 'none' };

  const currentQuestion = questions[currentIdx];
  if (!currentQuestion || !answersById[currentQuestion.id]?.locked) {
    return { type: 'none' };
  }

  const nextUnanswered = getNextUnansweredIndex(questions, answersById);
  if (nextUnanswered >= 0 && nextUnanswered < questions.length) {
    return { type: 'question', index: nextUnanswered };
  }

  if (isLessonFullyAnswered(questions, answersById)) {
    return { type: 'results' };
  }

  return { type: 'none' };
}

/**
 * Counts first-try correct answers strictly from completed/locked records,
 * matching ShabdaFun's existing authoritative server scoring rules.
 */
export function countCorrectAnswers(
  questions: readonly AbhyasaQuestion[],
  answersById: AnswerMapByQuestionId,
): number {
  let score = 0;
  for (const q of questions) {
    const rec = answersById[q.id];
    if (rec?.locked && rec.firstTryCorrect) {
      score += 1;
    }
  }
  return score;
}

/**
 * Counts how many questions in the lesson are completed and locked.
 */
export function countAnsweredQuestions(
  questions: readonly AbhyasaQuestion[],
  answersById: AnswerMapByQuestionId,
): number {
  let count = 0;
  for (const q of questions) {
    if (answersById[q.id]?.locked) {
      count += 1;
    }
  }
  return count;
}

/**
 * Computes auto-advance delay so visual feedback, frog animation, and VEXYL pronunciation audio
 * finish cleanly before sliding to the next question.
 */
export function computeAutoAdvanceDelayMs(params: {
  resolution: QuestionResolutionStatus;
  elapsedSinceSubmitMs: number;
  audioCompleted: boolean;
  reducedMotion?: boolean;
}): number {
  const isReveal = params.resolution === 'revealed_after_two_wrong';
  const minVisualMs = params.reducedMotion
    ? isReveal
      ? 1600
      : 850
    : isReveal
      ? 2200
      : 1250;
  const postAudioBufferMs = params.reducedMotion
    ? isReveal
      ? 450
      : 220
    : isReveal
      ? 900
      : 420;
  const maxTotalMs = params.reducedMotion
    ? isReveal
      ? 4200
      : 2800
    : isReveal
      ? 6800
      : 4600;

  if (params.audioCompleted) {
    const remainingForMinVisual = Math.max(0, minVisualMs - params.elapsedSinceSubmitMs);
    return Math.max(remainingForMinVisual, postAudioBufferMs);
  }

  return Math.max(minVisualMs, maxTotalMs - params.elapsedSinceSubmitMs);
}

/**
 * Reconstructs a locked SubmittedQuestionAnswer from restored cloud or local draft records
 * so revisiting earlier questions after resuming a session still displays exact attempt history
 * and read-only feedback accurately.
 */
export function buildRestoredLockedAnswer(
  question: AbhyasaQuestion,
  params: {
    firstSelectedOptionId: string;
    finalSelectedOptionId: string;
    firstTryCorrect: boolean;
    attempts?: number;
  },
): SubmittedQuestionAnswer {
  const correctOpt = question.options[question.correctIndex] ?? question.options[0];
  const firstId = params.firstSelectedOptionId || params.finalSelectedOptionId;
  const finalId = params.finalSelectedOptionId || firstId;
  const firstIdx = Math.max(
    0,
    question.options.findIndex((o) => o.id === firstId),
  );
  const finalIdx = Math.max(
    0,
    question.options.findIndex((o) => o.id === finalId),
  );
  const resolvedFirst = question.options[firstIdx] ?? question.options[0];
  const resolvedFinal = question.options[finalIdx] ?? resolvedFirst;

  const firstCorrect =
    typeof params.firstTryCorrect === 'boolean'
      ? params.firstTryCorrect
      : resolvedFirst.id === correctOpt.id;
  const finalCorrect = resolvedFinal.id === correctOpt.id;

  let resolution: QuestionResolutionStatus;
  let attempts: number;
  let wrongOptionIndices: number[];
  let attemptHistory: QuestionAttemptEntry[];

  if (firstCorrect) {
    resolution = 'first_attempt_correct';
    attempts = 1;
    wrongOptionIndices = [];
    attemptHistory = [
      { optionIndex: firstIdx, optionId: resolvedFirst.id, isCorrect: true, submittedAt: 0 },
    ];
  } else if (finalCorrect) {
    resolution = 'second_attempt_correct';
    attempts = Math.min(MAX_QUESTION_ATTEMPTS, Math.max(2, params.attempts ?? 2));
    wrongOptionIndices = firstIdx !== question.correctIndex ? [firstIdx] : [];
    attemptHistory = [
      { optionIndex: firstIdx, optionId: resolvedFirst.id, isCorrect: false, submittedAt: 0 },
      { optionIndex: finalIdx, optionId: resolvedFinal.id, isCorrect: true, submittedAt: 0 },
    ];
  } else {
    resolution = 'revealed_after_two_wrong';
    attempts = Math.min(MAX_QUESTION_ATTEMPTS, Math.max(2, params.attempts ?? 2));
    wrongOptionIndices = Array.from(
      new Set([firstIdx, finalIdx].filter((idx) => idx !== question.correctIndex)),
    );
    attemptHistory =
      firstIdx === finalIdx
        ? [{ optionIndex: firstIdx, optionId: resolvedFirst.id, isCorrect: false, submittedAt: 0 }]
        : [
            { optionIndex: firstIdx, optionId: resolvedFirst.id, isCorrect: false, submittedAt: 0 },
            { optionIndex: finalIdx, optionId: resolvedFinal.id, isCorrect: false, submittedAt: 0 },
          ];
  }

  return {
    questionId: question.id,
    attemptHistory,
    attempts,
    wrongOptionIndices,
    selectedOptionIndex: finalIdx,
    selectedOptionId: resolvedFinal.id,
    correctOptionIndex: question.correctIndex,
    correctOptionId: correctOpt.id,
    isCorrect: finalCorrect,
    firstTryCorrect: firstCorrect,
    firstSelectedOptionId: resolvedFirst.id,
    finalSelectedOptionId: resolvedFinal.id,
    resolution,
    locked: true,
    feedbackTitle:
      resolution === 'first_attempt_correct'
        ? 'उत्तमम्!'
        : resolution === 'second_attempt_correct'
          ? 'सुन्दरम्!'
          : 'उत्तरम् अस्ति।',
    feedbackDetail:
      resolution === 'revealed_after_two_wrong'
        ? question.grammarNote
          ? `उत्तरम् अस्ति। ${correctOpt.sentence} · ${question.grammarNote}`
          : `उत्तरम् अस्ति। ${correctOpt.sentence}`
        : question.grammarNote || `${correctOpt.sentence} — Correct answer!`,
    submittedAt: 0,
  };
}
