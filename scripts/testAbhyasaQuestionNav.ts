import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createSeedAbhyasaExercises } from '../shared/abhyasaSeedData.ts';
import {
  MAX_QUESTION_ATTEMPTS,
  buildRestoredLockedAnswer,
  computeAutoAdvanceDelayMs,
  countAnsweredQuestions,
  countCorrectAnswers,
  getNextUnansweredIndex,
  getRemainingAttempts,
  isLessonFullyAnswered,
  isQuestionLocked,
  recordQuestionAttempt,
  resolveForwardTarget,
  resolvePreviousIndex,
  shouldRevealCorrectAnswer,
  type AnswerMapByQuestionId,
} from '../src/utils/abhyasaQuestionNav.ts';

function run() {
  const exercises = createSeedAbhyasaExercises();
  const sectionsCovered = new Set(exercises.map((e) => e.section));
  assert.deepEqual([...sectionsCovered].sort(), [1, 2, 3, 4], 'All 4 Abhyāsa sections must be present');

  const sampleExercise = exercises.find((e) => e.status === 'published' && e.questions.length >= 10);
  assert.ok(sampleExercise, 'Expected published Abhyāsa exercise with >= 10 questions');
  const questions = sampleExercise.questions;

  assert.equal(MAX_QUESTION_ATTEMPTS, 2, 'Maximum attempts per question must be strictly 2');

  // 1. Previous is disabled on Q1
  assert.equal(resolvePreviousIndex(0, false, questions.length), null, 'Previous must be disabled on Question 1');

  let answers: AnswerMapByQuestionId = {};

  // 2. Scenario A — First attempt correct: locks immediately, reveals correct, advances to Q2
  const q1 = questions[0];
  const q1CorrectOpt = q1.options[q1.correctIndex];
  const q1Try1 = recordQuestionAttempt(answers, {
    questionId: q1.id,
    selectedOptionIndex: q1.correctIndex,
    selectedOptionId: q1CorrectOpt.id,
    correctOptionIndex: q1.correctIndex,
    correctOptionId: q1CorrectOpt.id,
    isCorrect: true,
    feedbackTitle: 'उत्तमम्!',
    feedbackDetail: q1CorrectOpt.sentence,
    submittedAt: 1000,
  });
  assert.equal(q1Try1.accepted, true);
  assert.equal(q1Try1.outcome, 'first_attempt_correct');
  answers = q1Try1.nextAnswers;
  assert.equal(isQuestionLocked(answers, q1.id), true, 'Q1 must lock after 1st correct attempt');
  assert.equal(shouldRevealCorrectAnswer(answers[q1.id]), true);
  assert.equal(getRemainingAttempts(answers, q1.id), 0);
  assert.equal(answers[q1.id].firstTryCorrect, true);
  assert.equal(answers[q1.id].resolution, 'first_attempt_correct');
  assert.deepEqual(resolveForwardTarget(questions, answers, 0), { type: 'question', index: 1 });

  // 3. Scenario B — First attempt wrong -> stays unlocked & hides correct answer -> duplicate tap blocked -> second attempt correct
  const q2 = questions[1];
  const q2Wrong1Idx = (q2.correctIndex + 1) % 4;
  const q2Wrong1Opt = q2.options[q2Wrong1Idx];
  const q2CorrectOpt = q2.options[q2.correctIndex];

  const q2Try1 = recordQuestionAttempt(answers, {
    questionId: q2.id,
    selectedOptionIndex: q2Wrong1Idx,
    selectedOptionId: q2Wrong1Opt.id,
    correctOptionIndex: q2.correctIndex,
    correctOptionId: q2CorrectOpt.id,
    isCorrect: false,
    feedbackTitle: 'न न न!',
    feedbackDetail: 'पुनः प्रयत्नं करोतु।',
    submittedAt: 2000,
  });
  assert.equal(q2Try1.accepted, true);
  assert.equal(q2Try1.outcome, 'first_attempt_wrong_retry');
  answers = q2Try1.nextAnswers;

  // CRITICAL: After 1st wrong attempt, question stays unlocked, correct answer MUST NOT be revealed, cannot skip forward
  assert.equal(isQuestionLocked(answers, q2.id), false, 'Q2 must stay unlocked after 1st wrong attempt');
  assert.equal(shouldRevealCorrectAnswer(answers[q2.id]), false, 'Must NOT reveal correct answer after 1st wrong');
  assert.equal(getRemainingAttempts(answers, q2.id), 1, 'Exactly 1 try must remain');
  assert.deepEqual(answers[q2.id].wrongOptionIndices, [q2Wrong1Idx]);
  assert.equal(countAnsweredQuestions(questions, answers), 1, 'Unlocked in-progress question is not yet completed');
  assert.deepEqual(resolveForwardTarget(questions, answers, 1), { type: 'none' }, 'Cannot skip past Q2 mid-retry');

  // Re-tapping the same failed option must be rejected without burning attempt 2
  const q2DupWrong = recordQuestionAttempt(answers, {
    questionId: q2.id,
    selectedOptionIndex: q2Wrong1Idx,
    selectedOptionId: q2Wrong1Opt.id,
    correctOptionIndex: q2.correctIndex,
    correctOptionId: q2CorrectOpt.id,
    isCorrect: false,
    feedbackTitle: 'dup',
    feedbackDetail: 'dup',
    submittedAt: 2100,
  });
  assert.equal(q2DupWrong.accepted, false, 'Re-selecting already-wrong option must be blocked');
  assert.equal(q2DupWrong.outcome, 'duplicate_wrong_option');
  assert.equal(getRemainingAttempts(answers, q2.id), 1, 'Duplicate tap must NOT consume 2nd attempt');

  // Visiting Previous (Q1) and returning to Q2 must preserve attempt count (1 used, 1 remaining) — NEVER reset!
  assert.equal(resolvePreviousIndex(1, false, questions.length), 0);
  assert.deepEqual(resolveForwardTarget(questions, answers, 0), { type: 'question', index: 1 });
  assert.equal(answers[q2.id].attempts, 1, 'Revisiting via Previous must NOT reset attempt count');
  assert.equal(getRemainingAttempts(answers, q2.id), 1);

  // Second attempt on Q2 is correct -> locks permanently with resolution 'second_attempt_correct'
  const q2Try2 = recordQuestionAttempt(answers, {
    questionId: q2.id,
    selectedOptionIndex: q2.correctIndex,
    selectedOptionId: q2CorrectOpt.id,
    correctOptionIndex: q2.correctIndex,
    correctOptionId: q2CorrectOpt.id,
    isCorrect: true,
    feedbackTitle: 'समीचीनम्!',
    feedbackDetail: q2CorrectOpt.sentence,
    submittedAt: 2500,
  });
  assert.equal(q2Try2.accepted, true);
  assert.equal(q2Try2.outcome, 'second_attempt_correct');
  answers = q2Try2.nextAnswers;
  assert.equal(isQuestionLocked(answers, q2.id), true, 'Q2 must lock permanently after 2nd attempt correct');
  assert.equal(shouldRevealCorrectAnswer(answers[q2.id]), true);
  assert.equal(answers[q2.id].attempts, 2);
  assert.equal(answers[q2.id].isCorrect, true);
  assert.equal(answers[q2.id].firstTryCorrect, false, 'First-try score rule must stay intact');
  assert.equal(answers[q2.id].resolution, 'second_attempt_correct');
  assert.equal(countCorrectAnswers(questions, answers), 1, 'First-try score only counts Q1');
  assert.deepEqual(resolveForwardTarget(questions, answers, 1), { type: 'question', index: 2 });

  // 4. Scenario C — First attempt wrong -> Second attempt wrong -> Reveals & locks -> Third attempt rejected!
  const q3 = questions[2];
  const q3Wrong1Idx = (q3.correctIndex + 1) % 4;
  const q3Wrong2Idx = (q3.correctIndex + 2) % 4;
  const q3CorrectOpt = q3.options[q3.correctIndex];

  const q3Try1 = recordQuestionAttempt(answers, {
    questionId: q3.id,
    selectedOptionIndex: q3Wrong1Idx,
    selectedOptionId: q3.options[q3Wrong1Idx].id,
    correctOptionIndex: q3.correctIndex,
    correctOptionId: q3CorrectOpt.id,
    isCorrect: false,
    feedbackTitle: 'न!',
    feedbackDetail: 'पुनः प्रयत्नं करोतु।',
    submittedAt: 3000,
  });
  assert.equal(q3Try1.accepted, true);
  assert.equal(q3Try1.outcome, 'first_attempt_wrong_retry');
  answers = q3Try1.nextAnswers;
  assert.equal(shouldRevealCorrectAnswer(answers[q3.id]), false);

  const q3Try2 = recordQuestionAttempt(answers, {
    questionId: q3.id,
    selectedOptionIndex: q3Wrong2Idx,
    selectedOptionId: q3.options[q3Wrong2Idx].id,
    correctOptionIndex: q3.correctIndex,
    correctOptionId: q3CorrectOpt.id,
    isCorrect: false,
    feedbackTitle: 'न न न!',
    feedbackDetail: `समीचीनम् उत्तरम्: ${q3CorrectOpt.sentence}`,
    submittedAt: 3500,
  });
  assert.equal(q3Try2.accepted, true);
  assert.equal(q3Try2.outcome, 'second_attempt_wrong_reveal');
  answers = q3Try2.nextAnswers;

  assert.equal(isQuestionLocked(answers, q3.id), true, 'Q3 must permanently lock after 2nd wrong attempt');
  assert.equal(shouldRevealCorrectAnswer(answers[q3.id]), true, 'Correct answer MUST be revealed after 2nd wrong');
  assert.equal(getRemainingAttempts(answers, q3.id), 0, 'Zero attempts may remain after 2nd wrong');
  assert.equal(answers[q3.id].resolution, 'revealed_after_two_wrong');
  assert.deepEqual(answers[q3.id].wrongOptionIndices, [q3Wrong1Idx, q3Wrong2Idx]);
  assert.equal(answers[q3.id].isCorrect, false);
  assert.equal(answers[q3.id].firstTryCorrect, false);

  // CRITICAL: Third attempt (even with the correct option!) MUST be rejected
  const q3Try3 = recordQuestionAttempt(answers, {
    questionId: q3.id,
    selectedOptionIndex: q3.correctIndex,
    selectedOptionId: q3CorrectOpt.id,
    correctOptionIndex: q3.correctIndex,
    correctOptionId: q3CorrectOpt.id,
    isCorrect: true,
    feedbackTitle: 'hack',
    feedbackDetail: 'hack',
    submittedAt: 4000,
  });
  assert.equal(q3Try3.accepted, false, 'Third attempt MUST NEVER be allowed');
  assert.equal(q3Try3.outcome, 'already_locked');
  assert.equal(q3Try3.nextAnswers, answers, 'Locked answers map reference must not mutate');
  assert.equal(answers[q3.id].attempts, 2);

  // 5. Smart forward navigation from reviewed Q1 (index 0) when Q1–Q3 are completed jumps straight to Q4 (index 3)
  assert.equal(countAnsweredQuestions(questions, answers), 3);
  assert.equal(getNextUnansweredIndex(questions, answers), 3);
  assert.deepEqual(resolveForwardTarget(questions, answers, 0), { type: 'question', index: 3 });

  // 6. Complete all remaining questions through the final question
  for (let i = 3; i < questions.length; i += 1) {
    const q = questions[i];
    const correctOpt = q.options[q.correctIndex];
    const res = recordQuestionAttempt(answers, {
      questionId: q.id,
      selectedOptionIndex: q.correctIndex,
      selectedOptionId: correctOpt.id,
      correctOptionIndex: q.correctIndex,
      correctOptionId: correctOpt.id,
      isCorrect: true,
      feedbackTitle: 'उत्तमम्!',
      feedbackDetail: correctOpt.sentence,
      submittedAt: 5000 + i * 100,
    });
    assert.equal(res.accepted, true);
    answers = res.nextAnswers;
  }

  assert.equal(isLessonFullyAnswered(questions, answers), true);

  // 7. Final question opens Results; Previous from Results opens final question read-only
  const finalIdx = questions.length - 1;
  assert.deepEqual(resolveForwardTarget(questions, answers, finalIdx), { type: 'results' });
  assert.equal(resolvePreviousIndex(finalIdx, true, questions.length), finalIdx);
  assert.deepEqual(resolveForwardTarget(questions, answers, 0), { type: 'results' });

  // 8. Auto-advance timing gives learners a generous observation window on 2nd-wrong reveal
  const fastFirstCorrect = computeAutoAdvanceDelayMs({
    resolution: 'first_attempt_correct',
    elapsedSinceSubmitMs: 400,
    audioCompleted: true,
  });
  assert.ok(fastFirstCorrect >= 850, `Expected >= 850ms remaining for 1st correct, got ${fastFirstCorrect}`);

  const revealWait = computeAutoAdvanceDelayMs({
    resolution: 'revealed_after_two_wrong',
    elapsedSinceSubmitMs: 500,
    audioCompleted: true,
  });
  assert.ok(revealWait >= 1700, `Expected >= 1700ms observation window for revealed answer, got ${revealWait}`);

  const revealSafetyCap = computeAutoAdvanceDelayMs({
    resolution: 'revealed_after_two_wrong',
    elapsedSinceSubmitMs: 0,
    audioCompleted: false,
  });
  assert.ok(revealSafetyCap >= 5500 && revealSafetyCap <= 7500, `Unexpected reveal safety cap: ${revealSafetyCap}`);

  // 9. Cloud / guest restoration reconstructs all 3 resolution types cleanly as locked answers
  const restoredSecondTryWin = buildRestoredLockedAnswer(q2, {
    firstSelectedOptionId: q2Wrong1Opt.id,
    finalSelectedOptionId: q2CorrectOpt.id,
    firstTryCorrect: false,
    attempts: 2,
  });
  assert.equal(restoredSecondTryWin.locked, true);
  assert.equal(restoredSecondTryWin.isCorrect, true);
  assert.equal(restoredSecondTryWin.firstTryCorrect, false);
  assert.equal(restoredSecondTryWin.resolution, 'second_attempt_correct');
  assert.deepEqual(restoredSecondTryWin.wrongOptionIndices, [q2Wrong1Idx]);

  const restoredRevealed = buildRestoredLockedAnswer(q3, {
    firstSelectedOptionId: q3.options[q3Wrong1Idx].id,
    finalSelectedOptionId: q3.options[q3Wrong2Idx].id,
    firstTryCorrect: false,
    attempts: 2,
  });
  assert.equal(restoredRevealed.locked, true);
  assert.equal(restoredRevealed.isCorrect, false);
  assert.equal(restoredRevealed.resolution, 'revealed_after_two_wrong');
  assert.deepEqual(restoredRevealed.wrongOptionIndices, [q3Wrong1Idx, q3Wrong2Idx]);

  // 10. Verify AbhyasaExercisePlayer wires two-attempt state, hidden-answer retry, VEXYL reveal & locking guards
  const playerSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'components', 'abhyasa', 'AbhyasaExercisePlayer.tsx'),
    'utf8',
  );
  assert.ok(playerSrc.includes('recordQuestionAttempt'), 'Must use two-attempt recordQuestionAttempt engine');
  assert.ok(playerSrc.includes('shouldRevealCorrectAnswer'), 'Must gate correct answer reveal via shouldRevealCorrectAnswer');
  assert.ok(playerSrc.includes('MAX_QUESTION_ATTEMPTS'), 'Must enforce MAX_QUESTION_ATTEMPTS');
  assert.ok(playerSrc.includes('पुनः प्रयत्नं करोतु।'), 'Must show gentle Sanskrit retry message on 1st wrong');
  assert.ok(playerSrc.includes('उत्तरम् अस्ति।'), 'Must announce उत्तरम् अस्ति। on 2nd wrong reveal');
  assert.ok(playerSrc.includes('playUttaramAstiThenCorrectAnswer'), 'Must chain उत्तरम् अस्ति। before VEXYL answer pronunciation');
  assert.ok(playerSrc.includes('playRevealedCorrectPronunciation'), 'Must play VEXYL pronunciation on 2nd wrong reveal');
  assert.ok(playerSrc.includes('hasFinalizedAttemptRef'), 'Missing single-finalization reward guard');
  assert.ok(playerSrc.includes('advancedQuestionIdsRef'), 'Missing single-auto-advance guard');
  assert.ok(playerSrc.includes('Question {currentIdx + 1} of {totalCount}'), 'Missing Question X of Y display');
  assert.ok(playerSrc.includes('disabled={!canGoPrevious}'), 'Previous button must disable on first question');
  assert.ok(playerSrc.includes('Answer locked · Read-only'), 'Missing read-only locked indicator');
  assert.ok(playerSrc.includes('SCREEN_SLIDE_ENTER_TRANSITION'), 'Must use shared horizontal slide transition');
  assert.ok(playerSrc.includes('speakCompanionFeedback'), 'Must preserve frog feedback audio & animations');

  console.log(
    `ALL 10 TWO-ATTEMPT, SECOND-CHANCE, ANSWER-LOCK & AUTO-ADVANCE TESTS PASSED across ${exercises.length} topics (Sections 1–4)!`,
  );
}

run();
