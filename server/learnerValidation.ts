import crypto from 'node:crypto';
import type { AbhyasaStore } from './abhyasaStore.ts';
import type { AbhyasaTopicId } from '../shared/abhyasaTypes.ts';
import {
  calculateAccuracyPercent,
  type AttemptMode,
  type VerifiedAttemptResult,
} from '../shared/learnerTypes.ts';
import { signServerAttestation } from './firebaseTokenVerifier.ts';

export interface SubmittedResponseInput {
  questionId: string;
  selectedAnswerId: string;
  firstSelectedAnswerId?: string;
  attemptsCount?: number;
}

export function validateSingleAnswerOnServer(
  abhyasaStore: AbhyasaStore,
  uid: string,
  input: {
    exerciseId: string;
    questionId: string;
    selectedOptionId: string;
  },
):
  | {
      ok: true;
      isCorrect: boolean;
      correctOptionId: string;
      canonicalSentence: string;
      grammarNote: string;
      verificationToken: string;
    }
  | { ok: false; status: number; error: string } {
  const exercise = abhyasaStore.listPublicExercises().find((e) => e.id === input.exerciseId);
  if (!exercise) {
    return { ok: false, status: 404, error: 'Exercise not found.' };
  }
  const question = exercise.questions.find((q) => q.id === input.questionId);
  if (!question) {
    return { ok: false, status: 404, error: 'Question not found in this exercise.' };
  }
  const selectedOpt = question.options.find((o) => o.id === input.selectedOptionId);
  if (!selectedOpt) {
    return { ok: false, status: 400, error: 'Selected option does not belong to this question.' };
  }

  const correctOpt = question.options[question.correctIndex];
  const isCorrect = correctOpt.id === selectedOpt.id;
  const verificationToken = signServerAttestation([
    'ans',
    uid,
    exercise.id,
    question.id,
    selectedOpt.id,
    isCorrect,
  ]);

  return {
    ok: true,
    isCorrect,
    correctOptionId: correctOpt.id,
    canonicalSentence: correctOpt.sentence,
    grammarNote: question.grammarNote || `${correctOpt.sentence} — Great observation!`,
    verificationToken,
  };
}

/**
 * Authoritatively re-grades an entire Abhyāsa attempt (practice or challenge)
 * against the server's question bank. Deduplicates responses by questionId,
 * ignores any browser-supplied scores or isCorrect flags, and enforces fair
 * anti-farming point scoring.
 */
export function finalizeAttemptOnServer(
  abhyasaStore: AbhyasaStore,
  uid: string,
  input: {
    attemptId: string;
    exerciseId: string;
    mode: AttemptMode;
    durationSec: number;
    previousBestScore?: number;
    allowedQuestionIds?: string[];
    responses: SubmittedResponseInput[];
  },
): { ok: true; result: VerifiedAttemptResult } | { ok: false; status: number; error: string } {
  if (!input.attemptId || !/^[a-zA-Z0-9_-]{4,128}$/.test(input.attemptId)) {
    return { ok: false, status: 400, error: 'Invalid attempt ID.' };
  }

  const exercise = abhyasaStore.listPublicExercises().find((e) => e.id === input.exerciseId);
  if (!exercise) {
    return { ok: false, status: 404, error: 'Exercise not found.' };
  }
  if (exercise.status !== 'published') {
    return {
      ok: false,
      status: 400,
      error: 'Draft exercises are preview-only and do not count toward learner scores or rankings.',
    };
  }

  const targetQuestions =
    Array.isArray(input.allowedQuestionIds) && input.allowedQuestionIds.length > 0
      ? exercise.questions.filter((q) => input.allowedQuestionIds!.includes(q.id))
      : exercise.questions;

  if (targetQuestions.length === 0) {
    return { ok: false, status: 400, error: 'No valid questions found for this attempt.' };
  }
  if (targetQuestions.some((q) => q.isSampleTemplate)) {
    return {
      ok: false,
      status: 400,
      error: 'Sample template questions cannot be scored.',
    };
  }

  // Deduplicate incoming responses by questionId so duplicate submissions cannot inflate counts
  const dedupedByQuestionId = new Map<string, SubmittedResponseInput>();
  for (const r of Array.isArray(input.responses) ? input.responses : []) {
    if (!r || typeof r.questionId !== 'string' || typeof r.selectedAnswerId !== 'string') continue;
    if (!dedupedByQuestionId.has(r.questionId)) {
      dedupedByQuestionId.set(r.questionId, r);
    }
  }

  let correctCount = 0;
  let incorrectCount = 0;
  let retriesCount = 0;
  const verifiedResponses: VerifiedAttemptResult['verifiedResponses'] = [];

  for (const q of targetQuestions) {
    const submitted = dedupedByQuestionId.get(q.id);
    const correctOpt = q.options[q.correctIndex];
    if (!submitted) {
      incorrectCount += 1;
      continue;
    }

    const validSelected = q.options.find((o) => o.id === submitted.selectedAnswerId);
    const firstId =
      typeof submitted.firstSelectedAnswerId === 'string' &&
      q.options.some((o) => o.id === submitted.firstSelectedAnswerId)
        ? submitted.firstSelectedAnswerId
        : validSelected?.id ?? submitted.selectedAnswerId;

    const firstTryCorrect = firstId === correctOpt.id;
    const finalIsCorrect = validSelected?.id === correctOpt.id;
    const attemptsCount = Math.max(
      1,
      Math.min(20, Number.isFinite(submitted.attemptsCount) ? Math.round(submitted.attemptsCount!) : 1),
    );

    if (firstTryCorrect) {
      correctCount += 1;
    } else {
      incorrectCount += 1;
    }
    if (attemptsCount > 1) {
      retriesCount += attemptsCount - 1;
    }

    verifiedResponses.push({
      questionId: q.id,
      questionOrder: q.order,
      selectedAnswerId: validSelected?.id ?? firstId,
      firstSelectedAnswerId: firstId,
      correctAnswerId: correctOpt.id,
      isCorrect: finalIsCorrect,
      firstTryCorrect,
      attemptsCount,
      completed: finalIsCorrect,
    });
  }

  const totalQuestions = targetQuestions.length;
  const answeredCount = verifiedResponses.length;
  const score = correctCount;
  const accuracy = calculateAccuracyPercent(correctCount, totalQuestions);
  const earnedStars = accuracy >= 88 ? 3 : accuracy >= 60 ? 2 : accuracy >= 20 ? 1 : 0;

  // Fair anti-farming point formula:
  // Practice mode rewards full points up to first completion + improvement delta on retries,
  // plus a small modest study bonus (max 15 pts) so repeating an easy exercise cannot farm leaderboard ranks.
  const prevBest = Math.max(0, Math.min(totalQuestions, Math.round(input.previousBestScore ?? 0)));
  let pointsAwarded: number;
  if (input.mode === 'challenge') {
    pointsAwarded = Math.min(400, score * 12 + (accuracy >= 85 ? 40 : 0));
  } else {
    const improvementDelta = Math.max(0, score - prevBest);
    if (prevBest === 0) {
      pointsAwarded = Math.min(350, score * 10 + earnedStars * 15);
    } else {
      pointsAwarded = Math.min(250, improvementDelta * 12 + Math.min(15, Math.floor(score / 3)));
    }
  }

  const coinsAwarded = earnedStars * 25 + score * 4;
  const safeDurationSec = Math.max(
    1,
    Math.min(14400, Number.isFinite(input.durationSec) ? Math.round(input.durationSec) : 1),
  );

  const verificationToken = signServerAttestation([
    'att',
    uid,
    input.attemptId,
    exercise.id,
    input.mode,
    score,
    accuracy,
    pointsAwarded,
  ]);

  return {
    ok: true,
    result: {
      attemptId: input.attemptId,
      exerciseId: exercise.id as AbhyasaTopicId,
      mode: input.mode,
      totalQuestions,
      answeredCount,
      correctCount,
      incorrectCount,
      retriesCount,
      score,
      accuracy,
      earnedStars,
      pointsAwarded,
      coinsAwarded,
      durationSec: safeDurationSec,
      verificationToken,
      verifiedResponses,
    },
  };
}

/**
 * Generates an equal, fair, server-seeded challenge question set for both participants.
 */
export function createChallengeSeedOnServer(
  abhyasaStore: AbhyasaStore,
  uid: string,
  input: {
    exerciseId: string;
    questionCount?: number;
  },
):
  | {
      ok: true;
      exerciseId: AbhyasaTopicId;
      exerciseTitle: string;
      questionIds: string[];
      timeLimitSec: number;
      seedToken: string;
    }
  | { ok: false; status: number; error: string } {
  const exercise = abhyasaStore.listPublicExercises().find((e) => e.id === input.exerciseId);
  if (!exercise) {
    return { ok: false, status: 404, error: 'Exercise not found.' };
  }
  if (
    exercise.status !== 'published' ||
    exercise.questions.length < 5 ||
    exercise.questions.some((q) => q.isSampleTemplate)
  ) {
    return {
      ok: false,
      status: 400,
      error: 'Only published exercises with full visual questions can be used in Challenge Mode.',
    };
  }

  const desiredCount =
    input.questionCount === 25 ? 25 : input.questionCount === 6 ? 6 : 10;
  const count = Math.min(desiredCount, exercise.questions.length);

  // Fisher-Yates shuffle using Node crypto randomInt for fair unbiased selection
  const pool = exercise.questions.map((q) => q.id);
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const questionIds = pool.slice(0, count);
  const timeLimitSec = Math.max(60, count * 30); // Equal 30 seconds per visual question (180s for 6Q, 300s for 10Q, 750s for 25Q)
  const seedToken = signServerAttestation([
    'chseed',
    uid,
    exercise.id,
    questionIds.join(','),
    timeLimitSec,
  ]);

  return {
    ok: true,
    exerciseId: exercise.id,
    exerciseTitle: exercise.titleDevanagari,
    questionIds,
    timeLimitSec,
    seedToken,
  };
}
