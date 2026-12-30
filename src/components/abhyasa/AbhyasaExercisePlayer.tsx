import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  CloudCheck,
  CloudOff,
  Eye,
  LayoutDashboard,
  Lock,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Star,
  Swords,
  XCircle,
} from 'lucide-react';
import type { AbhyasaExercise, AbhyasaQuestion } from '../../../shared/abhyasaTypes';
import type {
  ChallengeMatchRecord,
  ExerciseAttemptRecord,
  LearnerRewardRecord,
  QuestionResponseRecord,
  VerifiedAttemptResult,
} from '../../../shared/learnerTypes';
import { calculateAccuracyPercent } from '../../../shared/learnerTypes';
import { AbhyasaMediaPlayer } from './AbhyasaMediaPlayer';
import { AudioSpeakerButton } from '../AudioSpeakerButton';
import { MandukaFrog } from '../MandukaFrog';
import { useLearnerAuth } from '../../contexts/LearnerAuthContext';
import {
  CARD_MOTION_TRANSITION,
  MOTION_EASE_SMOOTH,
  PROGRESS_BAR_TRANSITION,
  SCREEN_SLIDE_ENTER_TRANSITION,
  SCREEN_SLIDE_EXIT_TRANSITION,
} from '../../utils/motionTokens';
import { useDeveloperMode } from '../../contexts/DeveloperModeContext';
import { DeveloperEditTrigger } from '../developer/DeveloperEditTrigger';
import type { AbhyasaMediaRef } from '../../../shared/abhyasaTypes';
import type { ContextualMediaOverride } from '../../../shared/contextualMediaTypes';
import {
  abandonExerciseAttempt,
  enqueueOfflineAttempt,
  fetchUnfinishedAttempt,
  finalizeAndPersistAttempt,
  saveQuestionResponseCheckpoint,
  startExerciseAttempt,
  submitChallengeAttemptResult,
  validateAnswerWithServer,
} from '../../services/learnerCloudService';
import {
  playNextWordFrogCroak,
  playPop,
  playVictory,
  preloadUpcomingSanskritAudio,
  speakCompanionFeedback,
  speakSanskrit,
  stopActiveSpeech,
  subscribeSpeechPlaybackState,
  type CompanionSpeechState,
} from '../../utils/sound';
import {
  buildRestoredLockedAnswer,
  computeAutoAdvanceDelayMs,
  countAnsweredQuestions,
  countCorrectAnswers,
  getNextUnansweredIndex,
  getRemainingAttempts,
  isQuestionLocked,
  MAX_QUESTION_ATTEMPTS,
  recordQuestionAttempt,
  resolveForwardTarget,
  resolvePreviousIndex,
  shouldRevealCorrectAnswer,
  type AnswerMapByQuestionId,
  type QuestionResolutionStatus,
  type SubmittedQuestionAnswer,
} from '../../utils/abhyasaQuestionNav';

/**
 * Strictly resolves ONLY the question text for question speaker playback.
 * Never returns any answer option text, combined Q&A block, or explanation.
 */
function getQuestionOnlyAudioText(question: AbhyasaQuestion): string {
  const qSent = (question.questionSentence || '').trim();
  const qAudio = (question.audioText || '').trim();
  const candidate = qAudio || qSent;

  const leaksOption = question.options.some((opt) => {
    const optSent = (opt.sentence || '').trim();
    return Boolean(optSent) && optSent !== qSent && candidate.includes(optSent);
  });

  if (!leaksOption && candidate) {
    return candidate;
  }

  return qSent.replace(/_{2,}/g, '').replace(/\s*—\s*/g, '। ').replace(/\s+/g, ' ').trim();
}

function resolveAbhyasaMedia(
  baseMedia: AbhyasaMediaRef,
  override: ContextualMediaOverride | null,
): AbhyasaMediaRef {
  if (!override) return baseMedia;
  if (override.activeVisualMode === 'video' && override.video?.url) {
    return {
      ...baseMedia,
      type: 'video',
      url: override.video.url,
      alt: override.video.altText || baseMedia.alt,
    };
  }
  if (override.activeVisualMode === 'image' && override.image?.url) {
    return {
      ...baseMedia,
      type: 'image',
      url: override.image.url,
      alt: override.image.altText || baseMedia.alt,
    };
  }
  return baseMedia;
}

export interface AbhyasaSavedRecord {
  bestScore: number;
  totalQuestions: number;
  lastScore: number;
  completedCount: number;
  lastPlayedAt: string;
}

const STORAGE_KEY = 'shabdafun_abhyasa_progress_v1';

export function loadAbhyasaProgress(): Record<string, AbhyasaSavedRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, AbhyasaSavedRecord>) : {};
  } catch {
    return {};
  }
}

export function saveAbhyasaRecord(exerciseId: string, score: number, total: number): void {
  if (typeof window === 'undefined') return;
  try {
    const all = loadAbhyasaProgress();
    const prev = all[exerciseId];
    all[exerciseId] = {
      bestScore: Math.max(prev?.bestScore ?? 0, score),
      totalQuestions: total,
      lastScore: score,
      completedCount: (prev?.completedCount ?? 0) + 1,
      lastPlayedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage issues
  }
}

interface GuestExerciseDraftItem {
  questionId: string;
  firstTryCorrect: boolean;
  firstSelectedOptionId: string;
  finalSelectedOptionId: string;
  attempts: number;
}

interface GuestExerciseDraft {
  exerciseId: string;
  currentIdx: number;
  elapsedSec: number;
  items: GuestExerciseDraftItem[];
  updatedAt: string;
}

const GUEST_DRAFT_KEY = 'shabdafun_abhyasa_guest_drafts_v1';

export function loadGuestExerciseDraft(exerciseId: string): GuestExerciseDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(GUEST_DRAFT_KEY);
    if (!raw) return null;
    const all = JSON.parse(raw) as Record<string, GuestExerciseDraft>;
    const entry = all?.[exerciseId];
    return entry && Array.isArray(entry.items) && entry.items.length > 0 ? entry : null;
  } catch {
    return null;
  }
}

function saveGuestExerciseDraft(draft: GuestExerciseDraft): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(GUEST_DRAFT_KEY);
    const all: Record<string, GuestExerciseDraft> = raw ? JSON.parse(raw) : {};
    all[draft.exerciseId] = draft;
    window.localStorage.setItem(GUEST_DRAFT_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage issues
  }
}

function clearGuestExerciseDraft(exerciseId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(GUEST_DRAFT_KEY);
    if (!raw) return;
    const all: Record<string, GuestExerciseDraft> = JSON.parse(raw);
    if (all[exerciseId]) {
      delete all[exerciseId];
      window.localStorage.setItem(GUEST_DRAFT_KEY, JSON.stringify(all));
    }
  } catch {
    // Ignore storage issues
  }
}

interface QuestionOutcome {
  question: AbhyasaQuestion;
  firstTryCorrect: boolean;
  finalIsCorrect: boolean;
  resolution: QuestionResolutionStatus;
  firstSelectedOptionId: string;
  finalSelectedOptionId: string;
  attempts: number;
}

interface AbhyasaExercisePlayerProps {
  exercise: AbhyasaExercise;
  challengeMatch?: ChallengeMatchRecord | null;
  onExit: () => void;
  onOpenDashboard?: () => void;
  onExerciseComplete?: (exercise: AbhyasaExercise, score: number, total: number) => void;
  onChallengeCompleted?: (updatedMatch: ChallengeMatchRecord) => void;
}

type SavePhase = 'idle' | 'saving' | 'saved' | 'queued_offline' | 'error' | 'guest_local';

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const AbhyasaExercisePlayer: React.FC<AbhyasaExercisePlayerProps> = ({
  exercise,
  challengeMatch = null,
  onExit,
  onOpenDashboard,
  onExerciseComplete,
  onChallengeCompleted,
}) => {
  const { firebaseUser, profile, openAuthModal, refreshLearnerData, setProfileDirect } =
    useLearnerAuth();
  const { getItemOverride } = useDeveloperMode();
  const prefersReducedMotion = useReducedMotion();

  const isChallengeMode = Boolean(challengeMatch);

  // Ordered question list (full published set for practice, or exact server-seeded questionIds for challenge)
  const baseQuestions = useMemo<AbhyasaQuestion[]>(() => {
    if (challengeMatch && challengeMatch.questionIds.length > 0) {
      const byId = new Map(exercise.questions.map((q) => [q.id, q]));
      return challengeMatch.questionIds
        .map((id) => byId.get(id))
        .filter((q): q is AbhyasaQuestion => Boolean(q));
    }
    return exercise.questions;
  }, [exercise.questions, challengeMatch]);

  const isDraftPreview =
    exercise.status !== 'published' || baseQuestions.some((q) => q.isSampleTemplate);

  // Stable session key so parent rerenders or background exercise refetches never reset an active lesson
  const sessionKey = `${exercise.id}:${challengeMatch?.matchId ?? 'practice'}:${firebaseUser?.uid ?? 'guest'}:${firebaseUser?.emailVerified ? '1' : '0'}`;

  const [questionList, setQuestionList] = useState<AbhyasaQuestion[]>(baseQuestions);
  const [isRevisionMode, setIsRevisionMode] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const [answersById, setAnswersById] = useState<AnswerMapByQuestionId>({});
  const [completed, setCompleted] = useState(false);

  // Tracks freshly submitted question during its live auto-advance feedback window
  const [autoAdvancingQuestionId, setAutoAdvancingQuestionId] = useState<string | null>(null);
  const [liveFeedbackQuestionId, setLiveFeedbackQuestionId] = useState<string | null>(null);

  // Cloud Attempt & Resume State
  const [activeAttempt, setActiveAttempt] = useState<ExerciseAttemptRecord | null>(null);
  const [resumeCandidate, setResumeCandidate] = useState<{
    attempt: ExerciseAttemptRecord;
    responses: QuestionResponseRecord[];
  } | null>(null);
  const [checkingResume, setCheckingResume] = useState(false);
  const [checkpointState, setCheckpointState] = useState<'idle' | 'saving' | 'saved' | 'offline'>('idle');

  // Completion & Authoritative Backend Save State
  const [savePhase, setSavePhase] = useState<SavePhase>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [verifiedResult, setVerifiedResult] = useState<VerifiedAttemptResult | null>(null);
  const [newlyEarnedBadges, setNewlyEarnedBadges] = useState<LearnerRewardRecord[]>([]);
  const [completedChallengeMatch, setCompletedChallengeMatch] =
    useState<ChallengeMatchRecord | null>(null);

  // Timer state
  const [elapsedSec, setElapsedSec] = useState(0);
  const elapsedSecRef = useRef<number>(0);

  // Video completion tracking for video-based questions
  const [videoWatched, setVideoWatched] = useState(false);
  const [videoForceRevealed, setVideoForceRevealed] = useState(false);

  // Frog companion state
  const [frogPose, setFrogPose] = useState<'idle' | 'happy' | 'wrong' | 'jumping'>('idle');
  const [frogSpeech, setFrogSpeech] = useState<CompanionSpeechState>({ speaking: false, mouthOpen: 0 });

  // Synchronized refs to prevent stale closures, race conditions, double submissions, and duplicate rewards
  const questionListRef = useRef<AbhyasaQuestion[]>(questionList);
  const answersByIdRef = useRef<AnswerMapByQuestionId>(answersById);
  const selectingOptionRef = useRef(false);
  const lastNavTapAtRef = useRef(0);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const revealSpeechTimerRef = useRef<number | null>(null);
  const revealSpeechUnsubRef = useRef<(() => void) | null>(null);
  const frogIdleTimerRef = useRef<number | null>(null);
  const autoAdvanceTokenRef = useRef<number>(0);
  const advancedQuestionIdsRef = useRef<Set<string>>(new Set());
  const hasFinalizedAttemptRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);
  const activeSessionKeyRef = useRef<string>(sessionKey);

  useEffect(() => {
    questionListRef.current = questionList;
  }, [questionList]);

  useEffect(() => {
    answersByIdRef.current = answersById;
  }, [answersById]);

  useEffect(() => {
    elapsedSecRef.current = elapsedSec;
  }, [elapsedSec]);

  const cleanupRevealSpeech = useCallback(() => {
    if (revealSpeechTimerRef.current !== null) {
      window.clearTimeout(revealSpeechTimerRef.current);
      revealSpeechTimerRef.current = null;
    }
    if (revealSpeechUnsubRef.current) {
      revealSpeechUnsubRef.current();
      revealSpeechUnsubRef.current = null;
    }
  }, []);

  const cancelPendingAutoAdvance = useCallback(() => {
    autoAdvanceTokenRef.current += 1;
    cleanupRevealSpeech();
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    setAutoAdvancingQuestionId(null);
  }, [cleanupRevealSpeech]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanupRevealSpeech();
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
      if (frogIdleTimerRef.current !== null) {
        window.clearTimeout(frogIdleTimerRef.current);
        frogIdleTimerRef.current = null;
      }
      stopActiveSpeech();
    };
  }, [cleanupRevealSpeech]);

  // Derive completed outcomes strictly in curriculum order from locked entries
  const buildOutcomesFromMap = useCallback(
    (questions: readonly AbhyasaQuestion[], map: AnswerMapByQuestionId): QuestionOutcome[] => {
      const list: QuestionOutcome[] = [];
      for (const q of questions) {
        const ans = map[q.id];
        if (!ans?.locked) continue;
        list.push({
          question: q,
          firstTryCorrect: ans.firstTryCorrect,
          finalIsCorrect: ans.isCorrect,
          resolution: ans.resolution ?? (ans.firstTryCorrect ? 'first_attempt_correct' : 'revealed_after_two_wrong'),
          firstSelectedOptionId: ans.firstSelectedOptionId,
          finalSelectedOptionId: ans.finalSelectedOptionId,
          attempts: ans.attempts,
        });
      }
      return list;
    },
    [],
  );

  const outcomes = useMemo(
    () => buildOutcomesFromMap(questionList, answersById),
    [buildOutcomesFromMap, questionList, answersById],
  );

  const firstTryScore = useMemo(
    () => countCorrectAnswers(questionList, answersById),
    [questionList, answersById],
  );

  const answeredCount = useMemo(
    () => countAnsweredQuestions(questionList, answersById),
    [questionList, answersById],
  );

  const missedOutcomes = useMemo(
    () => outcomes.filter((o) => !o.firstTryCorrect),
    [outcomes],
  );

  const currentQuestion = questionList[currentIdx];
  const totalCount = questionList.length;
  const currentAnswer: SubmittedQuestionAnswer | null = currentQuestion
    ? answersById[currentQuestion.id] ?? null
    : null;
  const isCurrentLocked = Boolean(currentAnswer?.locked);
  const remainingAttemptsOnCurrent = getRemainingAttempts(answersById, currentQuestion?.id);
  const revealCorrectOnCurrent = shouldRevealCorrectAnswer(currentAnswer);
  const isReviewingPrevious = Boolean(
    isCurrentLocked && currentQuestion && liveFeedbackQuestionId !== currentQuestion.id,
  );
  const nextUnansweredIdx = useMemo(
    () => getNextUnansweredIndex(questionList, answersById),
    [questionList, answersById],
  );

  const currentQuestionItemKey = currentQuestion
    ? `abhyasa:${exercise.id}:q:${currentQuestion.id}:question`
    : '';
  const currentQuestionMedia = currentQuestion
    ? resolveAbhyasaMedia(
        currentQuestion.questionMedia,
        getItemOverride(currentQuestionItemKey),
      )
    : null;
  const isVideoQuestion = currentQuestionMedia?.type === 'video';
  // Always reveal question & options immediately when revisiting an already-answered video question
  const showQuestionAndChoices =
    !isVideoQuestion || videoWatched || videoForceRevealed || isCurrentLocked;

  // Silently warm up manifest-backed audio for the next 2 questions for instant playback
  useEffect(() => {
    if (completed) return;
    const upcoming: Array<{ text: string; kind: 'sentence'; itemKey: string }> = [];
    for (const offset of [1, 2]) {
      const nextQ = questionList[currentIdx + offset];
      if (!nextQ) continue;
      const text = getQuestionOnlyAudioText(nextQ);
      if (text) {
        upcoming.push({
          text,
          kind: 'sentence',
          itemKey: `abhyasa:${exercise.id}:q:${nextQ.id}`,
        });
      }
    }
    if (upcoming.length > 0) {
      preloadUpcomingSanskritAudio(upcoming);
    }
  }, [completed, currentIdx, exercise.id, questionList]);

  const ensureCloudAttemptStarted = useCallback(async (): Promise<ExerciseAttemptRecord | null> => {
    if (isDraftPreview || !firebaseUser || !profile || !firebaseUser.emailVerified || isRevisionMode) {
      return null;
    }
    if (activeAttempt) return activeAttempt;
    const prevCount = profile.exerciseSummaries?.[exercise.id]?.attemptsCount ?? 0;
    try {
      const created = await startExerciseAttempt({
        uid: profile.uid,
        exercise,
        attemptNumber: prevCount + 1,
        mode: isChallengeMode ? 'challenge' : 'practice',
        challengeMatchId: challengeMatch?.matchId,
        totalQuestionsOverride: baseQuestions.length,
      });
      setActiveAttempt(created);
      return created;
    } catch {
      setCheckpointState('offline');
      return null;
    }
  }, [
    isDraftPreview,
    firebaseUser,
    profile,
    isRevisionMode,
    activeAttempt,
    exercise,
    isChallengeMode,
    challengeMatch,
    baseQuestions.length,
  ]);

  // Initialize / restore session strictly when sessionKey changes (never on unrelated rerenders)
  useEffect(() => {
    activeSessionKeyRef.current = sessionKey;
    cancelPendingAutoAdvance();
    stopActiveSpeech();
    selectingOptionRef.current = false;
    advancedQuestionIdsRef.current = new Set();
    hasFinalizedAttemptRef.current = false;

    setQuestionList(baseQuestions);
    questionListRef.current = baseQuestions;
    setIsRevisionMode(false);
    setCurrentIdx(0);
    setSlideDirection(1);
    setAnswersById({});
    answersByIdRef.current = {};
    setCompleted(false);
    setLiveFeedbackQuestionId(null);
    setActiveAttempt(null);
    setResumeCandidate(null);
    setSavePhase('idle');
    setSaveError(null);
    setVerifiedResult(null);
    setNewlyEarnedBadges([]);
    setCompletedChallengeMatch(null);
    setVideoWatched(false);
    setVideoForceRevealed(false);
    setFrogPose('idle');
    setFrogSpeech({ speaking: false, mouthOpen: 0 });
    setElapsedSec(0);
    elapsedSecRef.current = 0;

    if (!isDraftPreview && !isChallengeMode && firebaseUser?.emailVerified && profile) {
      let active = true;
      setCheckingResume(true);
      fetchUnfinishedAttempt(profile.uid, exercise.id)
        .then((found) => {
          if (!active || activeSessionKeyRef.current !== sessionKey) return;
          if (found && found.responses.length > 0 && found.responses.length < baseQuestions.length) {
            const byQId = new Map(baseQuestions.map((q) => [q.id, q]));
            const restoredMap: Record<string, SubmittedQuestionAnswer> = {};

            for (const r of found.responses) {
              const q = byQId.get(r.questionId);
              if (!q) continue;
              restoredMap[q.id] = buildRestoredLockedAnswer(q, {
                firstSelectedOptionId: r.firstSelectedAnswerId,
                finalSelectedOptionId: r.selectedAnswerId,
                firstTryCorrect: r.firstTryCorrect,
                attempts: r.attemptsCount,
              });
              advancedQuestionIdsRef.current.add(q.id);
            }

            const nextIdx = getNextUnansweredIndex(baseQuestions, restoredMap);
            setActiveAttempt(found.attempt);
            setAnswersById(restoredMap);
            answersByIdRef.current = restoredMap;
            setElapsedSec(found.attempt.durationSec || 0);
            elapsedSecRef.current = found.attempt.durationSec || 0;
            setCurrentIdx(nextIdx >= 0 ? nextIdx : Math.max(0, baseQuestions.length - 1));
            setResumeCandidate(found);
            setCheckpointState('saved');
          } else {
            setResumeCandidate(null);
          }
        })
        .catch(() => {
          // Safe fallback if offline
        })
        .finally(() => {
          if (active) setCheckingResume(false);
        });
      return () => {
        active = false;
      };
    } else if (!isDraftPreview && !isChallengeMode) {
      // Restore guest mid-exercise draft so pressing Back never loses locked answers
      const draft = loadGuestExerciseDraft(exercise.id);
      if (draft && draft.items.length > 0 && draft.items.length < baseQuestions.length) {
        const byQId = new Map(baseQuestions.map((q) => [q.id, q]));
        const restoredMap: Record<string, SubmittedQuestionAnswer> = {};
        for (const item of draft.items) {
          const q = byQId.get(item.questionId);
          if (!q) continue;
          restoredMap[q.id] = buildRestoredLockedAnswer(q, {
            firstSelectedOptionId: item.firstSelectedOptionId,
            finalSelectedOptionId: item.finalSelectedOptionId,
            firstTryCorrect: item.firstTryCorrect,
            attempts: item.attempts,
          });
          advancedQuestionIdsRef.current.add(q.id);
        }
        if (Object.keys(restoredMap).length > 0) {
          const nextIdx = getNextUnansweredIndex(baseQuestions, restoredMap);
          setAnswersById(restoredMap);
          answersByIdRef.current = restoredMap;
          setElapsedSec(draft.elapsedSec || 0);
          elapsedSecRef.current = draft.elapsedSec || 0;
          setCurrentIdx(nextIdx >= 0 ? nextIdx : Math.max(0, baseQuestions.length - 1));
          setCheckpointState('saved');
        }
      }
    }
    // Intentionally keyed on stable `sessionKey` so rerenders never reset active lessons
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionKey]);

  // Live timer for elapsed seconds (pauses once the lesson has finalized)
  const isLessonCompletedOnce = completed || hasFinalizedAttemptRef.current;
  useEffect(() => {
    if (isLessonCompletedOnce) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isLessonCompletedOnce]);

  const handleDiscardUnfinishedAndStartNew = async () => {
    cancelPendingAutoAdvance();
    stopActiveSpeech();
    playPop();
    clearGuestExerciseDraft(exercise.id);
    const attemptToAbandon = activeAttempt ?? resumeCandidate?.attempt ?? null;
    if (attemptToAbandon) {
      await abandonExerciseAttempt(attemptToAbandon.attemptId).catch(() => {});
    }
    selectingOptionRef.current = false;
    advancedQuestionIdsRef.current = new Set();
    hasFinalizedAttemptRef.current = false;
    setResumeCandidate(null);
    setActiveAttempt(null);
    setAnswersById({});
    answersByIdRef.current = {};
    setCurrentIdx(0);
    setSlideDirection(1);
    setLiveFeedbackQuestionId(null);
    setFrogPose('idle');
    setFrogSpeech({ speaking: false, mouthOpen: 0 });
    setElapsedSec(0);
    elapsedSecRef.current = 0;
    setCheckpointState('idle');
  };

  const persistFinalResult = useCallback(
    async (finalOutcomes: QuestionOutcome[], totalDurationSec: number) => {
      if (isDraftPreview || isRevisionMode) {
        setSavePhase('guest_local');
        return;
      }

      const localScore = finalOutcomes.filter((o) => o.firstTryCorrect).length;
      saveAbhyasaRecord(exercise.id, localScore, questionListRef.current.length);
      clearGuestExerciseDraft(exercise.id);

      if (!firebaseUser || !profile || !firebaseUser.emailVerified) {
        setSavePhase('guest_local');
        onExerciseComplete?.(exercise, localScore, questionListRef.current.length);
        return;
      }

      setSavePhase('saving');
      setSaveError(null);

      const responsePayload = finalOutcomes.map((o) => ({
        questionId: o.question.id,
        selectedAnswerId: o.finalSelectedOptionId,
        firstSelectedAnswerId: o.firstSelectedOptionId,
        attemptsCount: o.attempts,
      }));

      try {
        let attemptToFinalize = activeAttempt;
        if (!attemptToFinalize) {
          attemptToFinalize = await ensureCloudAttemptStarted();
        }
        const attemptId =
          attemptToFinalize?.attemptId ??
          `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

        if (!navigator.onLine) {
          enqueueOfflineAttempt(profile.uid, {
            attemptId,
            exerciseId: exercise.id,
            exerciseTitle: exercise.titleDevanagari,
            mode: isChallengeMode ? 'challenge' : 'practice',
            durationSec: totalDurationSec,
            allowedQuestionIds: challengeMatch?.questionIds,
            responses: responsePayload,
          });
          setSavePhase('queued_offline');
          return;
        }

        if (isChallengeMode && challengeMatch) {
          const outcome = await submitChallengeAttemptResult({
            profile,
            match: challengeMatch,
            attemptId,
            durationSec: totalDurationSec,
            responses: responsePayload,
          });
          setVerifiedResult(outcome.verified);
          setCompletedChallengeMatch(outcome.updatedMatch);
          setProfileDirect(outcome.updatedProfile);
          setSavePhase('saved');
          onChallengeCompleted?.(outcome.updatedMatch);
          void refreshLearnerData();
          return;
        }

        const outcome = await finalizeAndPersistAttempt(profile, {
          attemptId,
          exerciseId: exercise.id,
          exerciseTitle: exercise.titleDevanagari,
          mode: 'practice',
          durationSec: totalDurationSec,
          responses: responsePayload,
        });

        setVerifiedResult(outcome.verified);
        setNewlyEarnedBadges(outcome.newlyEarnedBadges);
        setProfileDirect(outcome.updatedProfile);
        setSavePhase('saved');
        onExerciseComplete?.(exercise, outcome.verified.score, outcome.verified.totalQuestions);
        void refreshLearnerData();
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Could not save your score to the server right now.';
        setSaveError(msg);
        setSavePhase('error');
      }
    },
    [
      isDraftPreview,
      isRevisionMode,
      exercise,
      firebaseUser,
      profile,
      activeAttempt,
      ensureCloudAttemptStarted,
      isChallengeMode,
      challengeMatch,
      onExerciseComplete,
      onChallengeCompleted,
      refreshLearnerData,
      setProfileDirect,
    ],
  );

  // Idempotently opens the Results screen and submits completion rewards strictly ONCE per attempt
  const openResultsScreen = useCallback(
    (finalMap: AnswerMapByQuestionId, durationOverrideSec?: number) => {
      cancelPendingAutoAdvance();
      setCompleted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (!hasFinalizedAttemptRef.current) {
        hasFinalizedAttemptRef.current = true;
        playVictory();
        const finalOutcomes = buildOutcomesFromMap(questionListRef.current, finalMap);
        void persistFinalResult(finalOutcomes, durationOverrideSec ?? elapsedSecRef.current);
      }
    },
    [buildOutcomesFromMap, cancelPendingAutoAdvance, persistFinalResult],
  );

  // Auto-finalize challenge if countdown timer reaches zero
  const timeRemainingSec = challengeMatch
    ? Math.max(0, challengeMatch.timeLimitSec - elapsedSec)
    : null;

  useEffect(() => {
    if (
      isChallengeMode &&
      challengeMatch &&
      timeRemainingSec === 0 &&
      !hasFinalizedAttemptRef.current &&
      savePhase === 'idle'
    ) {
      openResultsScreen(answersByIdRef.current, challengeMatch.timeLimitSec);
    }
  }, [isChallengeMode, challengeMatch, timeRemainingSec, savePhase, openResultsScreen]);

  // Smoothly executes a single forward auto-transition after feedback completes
  const executeAutoAdvance = useCallback(
    (submittedQuestionId: string, submittedIdx: number, token: number) => {
      if (!mountedRef.current || token !== autoAdvanceTokenRef.current) return;
      if (advancedQuestionIdsRef.current.has(submittedQuestionId)) return;

      advancedQuestionIdsRef.current.add(submittedQuestionId);
      autoAdvanceTimerRef.current = null;
      setAutoAdvancingQuestionId(null);

      const target = resolveForwardTarget(
        questionListRef.current,
        answersByIdRef.current,
        submittedIdx,
      );

      if (target.type === 'results') {
        openResultsScreen(answersByIdRef.current);
        return;
      }

      if (target.type === 'question') {
        playNextWordFrogCroak();
        setSlideDirection(1);
        setLiveFeedbackQuestionId(null);
        setFrogPose('jumping');
        if (frogIdleTimerRef.current !== null) {
          window.clearTimeout(frogIdleTimerRef.current);
        }
        frogIdleTimerRef.current = window.setTimeout(() => {
          if (mountedRef.current) setFrogPose('idle');
          frogIdleTimerRef.current = null;
        }, 440);

        setCurrentIdx(target.index);
        setVideoWatched(false);
        setVideoForceRevealed(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [openResultsScreen],
  );

  const handleSelectOption = useCallback(
    async (optIdx: number) => {
      if (
        !currentQuestion ||
        completed ||
        selectingOptionRef.current ||
        isQuestionLocked(answersByIdRef.current, currentQuestion.id)
      ) {
        return;
      }

      // Block re-selecting an option already tried and marked wrong on attempt 1
      const existingProgress = answersByIdRef.current[currentQuestion.id];
      if (existingProgress?.wrongOptionIndices.includes(optIdx)) {
        return;
      }

      const chosenOption = currentQuestion.options[optIdx];
      if (!chosenOption) return;

      const submittedQuestion = currentQuestion;
      const submittedIdx = currentIdx;
      const sessionAtStart = activeSessionKeyRef.current;

      selectingOptionRef.current = true;
      try {
        // Server-side authoritative validation when signed in and online
        let isCorrect = optIdx === submittedQuestion.correctIndex;
        let correctOptIndex: number = submittedQuestion.correctIndex;
        let correctOptId = submittedQuestion.options[submittedQuestion.correctIndex].id;
        let serverNote = submittedQuestion.grammarNote;

        if (firebaseUser && navigator.onLine) {
          const serverCheck = await validateAnswerWithServer({
            exerciseId: exercise.id,
            questionId: submittedQuestion.id,
            selectedOptionId: chosenOption.id,
          });
          if (!mountedRef.current || activeSessionKeyRef.current !== sessionAtStart) return;
          if (serverCheck) {
            isCorrect = serverCheck.isCorrect;
            correctOptId = serverCheck.correctOptionId;
            const foundCorrectIdx = submittedQuestion.options.findIndex((o) => o.id === correctOptId);
            if (foundCorrectIdx >= 0) correctOptIndex = foundCorrectIdx;
            serverNote = serverCheck.grammarNote;
          }
        }

        // Idempotent re-check after async validation so rapid taps never cause duplicate attempts
        const latestExisting = answersByIdRef.current[submittedQuestion.id];
        if (
          isQuestionLocked(answersByIdRef.current, submittedQuestion.id) ||
          latestExisting?.wrongOptionIndices.includes(optIdx)
        ) {
          return;
        }

        const attemptNumber = (latestExisting?.attempts ?? 0) + 1;
        const correctOpt =
          submittedQuestion.options[correctOptIndex] ??
          submittedQuestion.options[submittedQuestion.correctIndex];
        const submittedAt = Date.now();
        const isFirstWrongRetry = !isCorrect && attemptNumber < MAX_QUESTION_ATTEMPTS;

        setLiveFeedbackQuestionId(submittedQuestion.id);

        // Prepare auto-advance token strictly for completing attempts (1st correct, 2nd correct, 2nd wrong reveal)
        let advanceToken = autoAdvanceTokenRef.current;
        if (!isFirstWrongRetry) {
          cancelPendingAutoAdvance();
          advanceToken = autoAdvanceTokenRef.current;
          setAutoAdvancingQuestionId(submittedQuestion.id);
        }

        const scheduleAdvanceAfterAudio = (resolution: QuestionResolutionStatus) => {
          if (!mountedRef.current || advanceToken !== autoAdvanceTokenRef.current) return;
          if (advancedQuestionIdsRef.current.has(submittedQuestion.id)) return;
          if (autoAdvanceTimerRef.current !== null) {
            window.clearTimeout(autoAdvanceTimerRef.current);
          }
          const delayMs = computeAutoAdvanceDelayMs({
            resolution,
            elapsedSinceSubmitMs: Date.now() - submittedAt,
            audioCompleted: true,
            reducedMotion: Boolean(prefersReducedMotion),
          });
          autoAdvanceTimerRef.current = window.setTimeout(() => {
            executeAutoAdvance(submittedQuestion.id, submittedIdx, advanceToken);
          }, delayMs);
        };

        // Play existing frog animation & feedback speech/croak cleanly for all 4 attempt paths
        let feedbackTitle: string;
        let feedbackDetail: string;

        if (isCorrect) {
          const targetResolution: QuestionResolutionStatus =
            attemptNumber === 1 ? 'first_attempt_correct' : 'second_attempt_correct';
          setFrogPose('happy');
          const correctSpoken = chosenOption.audioText || chosenOption.sentence;
          const praiseSelection = speakCompanionFeedback('correct', setFrogSpeech, {
            correctAnswerText: correctSpoken,
            context: 'learning',
            onSequenceComplete: () => scheduleAdvanceAfterAudio(targetResolution),
          });
          feedbackTitle = praiseSelection.spokenLine;
          feedbackDetail =
            attemptNumber === 2
              ? serverNote || `${chosenOption.sentence} — Well done on your second try!`
              : serverNote || `${chosenOption.sentence} — Great observation!`;
        } else if (isFirstWrongRetry) {
          // 1st wrong attempt: gentle encouragement, DO NOT reveal correct answer, keep same question active
          setFrogPose('wrong');
          const wrongSelection = speakCompanionFeedback('wrong', setFrogSpeech, {
            context: 'learning',
          });
          feedbackTitle = wrongSelection.spokenLine;
          feedbackDetail = wrongSelection.spokenLine.includes('पुनः')
            ? `${wrongSelection.expression.english} You have 1 more try — choose another option.`
            : `पुनः प्रयत्नं करोतु। ${wrongSelection.expression.english} You have 1 more try — choose another option.`;
        } else {
          // 2nd wrong attempt: lock permanently, show gentle feedback, announce `उत्तरम् अस्ति।`,
          // highlight & display correct Sanskrit answer, play VEXYL pronunciation, then auto-advance
          setFrogPose('wrong');
          const correctAudioText = (correctOpt.audioText || correctOpt.sentence).trim();
          const correctAudioKind = /\s|[।॥?!]/.test(correctAudioText) ? 'sentence' : 'sanskrit';
          const correctAudioItemKey = `abhyasa:${exercise.id}:q:${submittedQuestion.id}:opt:${correctOptIndex}`;

          const playRevealedCorrectPronunciation = () => {
            if (!mountedRef.current || advanceToken !== autoAdvanceTokenRef.current) return;
            if (advancedQuestionIdsRef.current.has(submittedQuestion.id)) return;

            cleanupRevealSpeech();
            const revealControlId = `abhyasa-reveal-${submittedQuestion.id}-${advanceToken}`;
            let sawPlaybackStart = false;

            const finishRevealAudio = () => {
              cleanupRevealSpeech();
              scheduleAdvanceAfterAudio('revealed_after_two_wrong');
            };

            revealSpeechUnsubRef.current = subscribeSpeechPlaybackState((state) => {
              if (!mountedRef.current || advanceToken !== autoAdvanceTokenRef.current) {
                cleanupRevealSpeech();
                return;
              }
              const isThisControl = state.activeControlId === revealControlId;
              if (isThisControl && (state.status === 'loading' || state.status === 'playing')) {
                sawPlaybackStart = true;
              } else if (sawPlaybackStart && (!isThisControl || state.status === 'idle')) {
                finishRevealAudio();
              }
            });

            speakSanskrit(
              correctAudioText,
              correctOpt.iast,
              correctAudioKind,
              revealControlId,
              correctAudioItemKey,
            );

            // If voice is muted or the audio clip did not start playback, advance cleanly after brief observation pause
            revealSpeechTimerRef.current = window.setTimeout(() => {
              revealSpeechTimerRef.current = null;
              if (!sawPlaybackStart) {
                finishRevealAudio();
              }
            }, 1250);
          };

          const playUttaramAstiThenCorrectAnswer = () => {
            if (!mountedRef.current || advanceToken !== autoAdvanceTokenRef.current) return;
            if (advancedQuestionIdsRef.current.has(submittedQuestion.id)) return;

            cleanupRevealSpeech();
            const introControlId = `abhyasa-uttaram-asti-${submittedQuestion.id}-${advanceToken}`;
            let sawIntroStart = false;
            let movedToAnswer = false;

            const proceedToCorrectAnswer = () => {
              if (movedToAnswer) return;
              movedToAnswer = true;
              cleanupRevealSpeech();
              playRevealedCorrectPronunciation();
            };

            revealSpeechUnsubRef.current = subscribeSpeechPlaybackState((state) => {
              if (!mountedRef.current || advanceToken !== autoAdvanceTokenRef.current) {
                cleanupRevealSpeech();
                return;
              }
              const isIntro = state.activeControlId === introControlId;
              if (isIntro && (state.status === 'loading' || state.status === 'playing')) {
                sawIntroStart = true;
              } else if (sawIntroStart && (!isIntro || state.status === 'idle')) {
                proceedToCorrectAnswer();
              }
            });

            speakSanskrit('उत्तरम् अस्ति।', 'uttaram asti', 'sentence', introControlId);

            // If the intro phrase has no stored VEXYL clip or voice is muted, move immediately to the correct answer audio
            revealSpeechTimerRef.current = window.setTimeout(() => {
              revealSpeechTimerRef.current = null;
              if (!sawIntroStart) {
                proceedToCorrectAnswer();
              }
            }, 450);
          };

          const wrongSelection = speakCompanionFeedback('wrong', setFrogSpeech, {
            context: 'learning',
            onSequenceComplete: playUttaramAstiThenCorrectAnswer,
          });
          feedbackTitle = wrongSelection.spokenLine;
          feedbackDetail = serverNote
            ? `उत्तरम् अस्ति। ${correctOpt.sentence} · ${serverNote}`
            : `उत्तरम् अस्ति। ${correctOpt.sentence}`;
        }

        // Commit immutable per-question attempt state (locks automatically on 1st correct, 2nd correct, or 2nd wrong)
        const transition = recordQuestionAttempt(answersByIdRef.current, {
          questionId: submittedQuestion.id,
          selectedOptionIndex: optIdx,
          selectedOptionId: chosenOption.id,
          correctOptionIndex: correctOptIndex,
          correctOptionId: correctOptId,
          isCorrect,
          feedbackTitle,
          feedbackDetail,
          submittedAt,
        });

        if (!transition.accepted || !transition.record) return;

        const nextAnswers = transition.nextAnswers;
        const nextRecord = transition.record;
        answersByIdRef.current = nextAnswers;
        setAnswersById(nextAnswers);

        // First wrong attempt stays on the same question (no auto-advance, no completed checkpoint yet)
        if (!nextRecord.locked || !nextRecord.resolution) {
          return;
        }

        // Safety cap timer guarantees smooth auto-advance even if audio stalls or is unavailable
        if (autoAdvanceTimerRef.current === null && advanceToken === autoAdvanceTokenRef.current) {
          const fallbackWaitMs = computeAutoAdvanceDelayMs({
            resolution: nextRecord.resolution,
            elapsedSinceSubmitMs: 0,
            audioCompleted: false,
            reducedMotion: Boolean(prefersReducedMotion),
          });
          autoAdvanceTimerRef.current = window.setTimeout(() => {
            executeAutoAdvance(submittedQuestion.id, submittedIdx, advanceToken);
          }, fallbackWaitMs);
        }

        // Persist mid-exercise checkpoint asynchronously ONLY once the question is completed & locked
        const nextOutcomes = buildOutcomesFromMap(questionListRef.current, nextAnswers);
        const nextUnanswered = getNextUnansweredIndex(questionListRef.current, nextAnswers);
        const resumeIdx =
          nextUnanswered >= 0 ? nextUnanswered : Math.max(0, questionListRef.current.length - 1);

        if (!isDraftPreview && firebaseUser?.emailVerified && profile && !isRevisionMode) {
          setCheckpointState('saving');
          void (async () => {
            const attempt = await ensureCloudAttemptStarted();
            if (!attempt || !mountedRef.current) return;
            const correctSoFar = nextOutcomes.filter((o) => o.firstTryCorrect).length;
            const incorrectSoFar = nextOutcomes.length - correctSoFar;
            const retriesSoFar = nextOutcomes.reduce(
              (sum, o) => sum + Math.max(0, o.attempts - 1),
              0,
            );
            try {
              await saveQuestionResponseCheckpoint({
                attemptId: attempt.attemptId,
                userId: profile.uid,
                exerciseId: exercise.id,
                exerciseSection: exercise.section,
                exerciseTitle: exercise.titleDevanagari,
                questionId: submittedQuestion.id,
                questionOrder: submittedQuestion.order,
                selectedAnswerId: nextRecord.finalSelectedOptionId,
                firstSelectedAnswerId: nextRecord.firstSelectedOptionId,
                correctAnswerId: correctOptId,
                isCorrect: nextRecord.isCorrect,
                firstTryCorrect: nextRecord.firstTryCorrect,
                attemptsCount: nextRecord.attempts,
                completed: true,
                progressSnapshot: {
                  answeredCount: nextOutcomes.length,
                  correctCount: correctSoFar,
                  incorrectCount: incorrectSoFar,
                  retriesCount: retriesSoFar,
                  score: correctSoFar,
                  accuracy: calculateAccuracyPercent(correctSoFar, nextOutcomes.length),
                  durationSec: elapsedSecRef.current,
                  currentQuestionIndex: Math.min(questionListRef.current.length, resumeIdx),
                },
              });
              if (mountedRef.current) setCheckpointState('saved');
            } catch {
              if (mountedRef.current) setCheckpointState('offline');
            }
          })();
        } else if (!isDraftPreview && !isChallengeMode && !isRevisionMode) {
          saveGuestExerciseDraft({
            exerciseId: exercise.id,
            currentIdx: resumeIdx,
            elapsedSec: elapsedSecRef.current,
            items: nextOutcomes.map((o) => ({
              questionId: o.question.id,
              firstTryCorrect: o.firstTryCorrect,
              firstSelectedOptionId: o.firstSelectedOptionId,
              finalSelectedOptionId: o.finalSelectedOptionId,
              attempts: o.attempts,
            })),
            updatedAt: new Date().toISOString(),
          });
          setCheckpointState('saved');
        }
      } finally {
        selectingOptionRef.current = false;
      }
    },
    [
      currentQuestion,
      completed,
      currentIdx,
      firebaseUser,
      exercise.id,
      exercise.section,
      exercise.titleDevanagari,
      cancelPendingAutoAdvance,
      cleanupRevealSpeech,
      prefersReducedMotion,
      executeAutoAdvance,
      buildOutcomesFromMap,
      isDraftPreview,
      profile,
      isRevisionMode,
      isChallengeMode,
      ensureCloudAttemptStarted,
    ],
  );

  // Revisit the immediately preceding question in read-only locked mode (works from active stage & Results!)
  const handlePrevious = useCallback(() => {
    const now = Date.now();
    if (now - lastNavTapAtRef.current < 220) return;
    lastNavTapAtRef.current = now;

    const prevIdx = resolvePreviousIndex(currentIdx, completed, totalCount);
    if (prevIdx === null) return;

    cancelPendingAutoAdvance();
    stopActiveSpeech();
    playPop();

    const targetQ = questionList[prevIdx];
    const targetAnswer = targetQ ? answersByIdRef.current[targetQ.id] : null;

    setSlideDirection(-1);
    setCompleted(false);
    setLiveFeedbackQuestionId(null);
    setFrogSpeech({ speaking: false, mouthOpen: 0 });
    setFrogPose(targetAnswer ? (targetAnswer.isCorrect ? 'happy' : 'wrong') : 'idle');
    setCurrentIdx(prevIdx);
    setVideoWatched(false);
    setVideoForceRevealed(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentIdx, completed, totalCount, cancelPendingAutoAdvance, questionList]);

  // Return forward from a reviewed previous question directly to the next unanswered question (or Results)
  const handleContinueForward = useCallback(() => {
    const now = Date.now();
    if (now - lastNavTapAtRef.current < 220) return;
    lastNavTapAtRef.current = now;

    const target = resolveForwardTarget(questionList, answersByIdRef.current, currentIdx);
    if (target.type === 'none') return;

    cancelPendingAutoAdvance();
    stopActiveSpeech();
    playPop();

    setSlideDirection(1);
    setLiveFeedbackQuestionId(null);
    setFrogSpeech({ speaking: false, mouthOpen: 0 });

    if (target.type === 'results') {
      openResultsScreen(answersByIdRef.current);
      return;
    }

    const nextQ = questionList[target.index];
    const nextAnswer = nextQ ? answersByIdRef.current[nextQ.id] : null;
    setFrogPose(nextAnswer ? (nextAnswer.isCorrect ? 'happy' : 'wrong') : 'idle');
    setCurrentIdx(target.index);
    setVideoWatched(false);
    setVideoForceRevealed(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [questionList, currentIdx, cancelPendingAutoAdvance, openResultsScreen]);

  const handleStartRetry = () => {
    cancelPendingAutoAdvance();
    stopActiveSpeech();
    playPop();
    selectingOptionRef.current = false;
    advancedQuestionIdsRef.current = new Set();
    hasFinalizedAttemptRef.current = false;
    setQuestionList(baseQuestions);
    questionListRef.current = baseQuestions;
    setIsRevisionMode(false);
    setCurrentIdx(0);
    setSlideDirection(1);
    setAnswersById({});
    answersByIdRef.current = {};
    setCompleted(false);
    setLiveFeedbackQuestionId(null);
    setActiveAttempt(null);
    setSavePhase('idle');
    setSaveError(null);
    setVerifiedResult(null);
    setNewlyEarnedBadges([]);
    setVideoWatched(false);
    setVideoForceRevealed(false);
    setFrogPose('idle');
    setFrogSpeech({ speaking: false, mouthOpen: 0 });
    setElapsedSec(0);
    elapsedSecRef.current = 0;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartRevision = () => {
    if (missedOutcomes.length === 0) return;
    cancelPendingAutoAdvance();
    stopActiveSpeech();
    playPop();
    selectingOptionRef.current = false;
    advancedQuestionIdsRef.current = new Set();
    hasFinalizedAttemptRef.current = false;
    const revQuestions = missedOutcomes.map((m) => m.question);
    setQuestionList(revQuestions);
    questionListRef.current = revQuestions;
    setIsRevisionMode(true);
    setCurrentIdx(0);
    setSlideDirection(1);
    setAnswersById({});
    answersByIdRef.current = {};
    setCompleted(false);
    setLiveFeedbackQuestionId(null);
    setVideoWatched(false);
    setVideoForceRevealed(false);
    setFrogPose('idle');
    setFrogSpeech({ speaking: false, mouthOpen: 0 });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (checkingResume) {
    return (
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-3xl p-8 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-500/15 mx-auto flex items-center justify-center">
          <MandukaFrog pose="jumping" className="w-10 h-9" />
        </div>
        <p className="text-sm font-bold text-slate-700 dark:text-zinc-200">
          Checking your saved cloud progress...
        </p>
      </div>
    );
  }

  if (!currentQuestion && !completed) {
    return (
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-3xl p-8 text-center space-y-4">
        <p className="text-base font-semibold text-slate-700 dark:text-zinc-300">
          No questions are available in this exercise yet.
        </p>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#007AFF] text-white text-sm font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Abhyāsa Hub
        </button>
      </div>
    );
  }

  // =========================================================================
  // Completion & Authoritative Visual Score Report Screen
  // =========================================================================
  if (completed) {
    const displayScore = verifiedResult ? verifiedResult.score : firstTryScore;
    const displayTotal = verifiedResult ? verifiedResult.totalQuestions : totalCount;
    const displayCorrect = verifiedResult ? verifiedResult.correctCount : firstTryScore;
    const displayIncorrect = verifiedResult
      ? verifiedResult.incorrectCount
      : Math.max(0, totalCount - firstTryScore);
    const displayAccuracy = verifiedResult
      ? verifiedResult.accuracy
      : calculateAccuracyPercent(firstTryScore, totalCount);
    const displayStars = verifiedResult
      ? verifiedResult.earnedStars
      : displayAccuracy >= 88
        ? 3
        : displayAccuracy >= 60
          ? 2
          : 1;
    const displayPoints = verifiedResult?.pointsAwarded ?? 0;

    return (
      <motion.div
        key="abhyasa-results-screen"
        initial={{ opacity: 0, x: prefersReducedMotion ? 0 : 28 }}
        animate={{ opacity: 1, x: 0 }}
        transition={SCREEN_SLIDE_ENTER_TRANSITION}
        className="space-y-3.5 sm:space-y-5"
      >
        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/10 rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 shadow-sm space-y-3.5 sm:space-y-5">
          {/* Save Verification Status Banner (Never lies if save failed!) */}
          {savePhase === 'saving' && (
            <div className="rounded-2xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 px-4 py-3 flex items-center gap-3 text-sm font-bold text-sky-900 dark:text-sky-200">
              <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
              Verifying answers with server and permanently saving your score...
            </div>
          )}

          {savePhase === 'saved' && (
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/35 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-200">
              <span className="inline-flex items-center gap-2">
                <CloudCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                Verified by server &amp; permanently saved to your account!
              </span>
              {displayPoints > 0 && (
                <span className="tabular-nums text-emerald-700 dark:text-emerald-300">
                  +{displayPoints} Leaderboard Points
                </span>
              )}
            </div>
          )}

          {savePhase === 'queued_offline' && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200">
              <span className="inline-flex items-center gap-2">
                <CloudOff className="w-4 h-4 shrink-0" />
                You appear offline. Your score is queued safely and will sync automatically when internet returns.
              </span>
              <button
                type="button"
                onClick={() => void persistFinalResult(outcomes, elapsedSec)}
                className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer"
              >
                Retry Sync Now
              </button>
            </div>
          )}

          {savePhase === 'error' && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/35 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm font-bold text-rose-900 dark:text-rose-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div>Your score has NOT been saved to the cloud yet.</div>
                  {saveError && <div className="text-xs font-medium opacity-85 mt-0.5">{saveError}</div>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void persistFinalResult(outcomes, elapsedSec)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer shrink-0"
              >
                Retry Save
              </button>
            </div>
          )}

          {isDraftPreview && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 px-4 py-3 text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200">
              Draft Preview Complete — Draft exercises are not scored and are excluded from your profile totals and the Global Leaderboard.
            </div>
          )}

          {savePhase === 'guest_local' && !isRevisionMode && !isDraftPreview && (
            <div className="rounded-2xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm font-semibold text-sky-900 dark:text-sky-200">
              <span>
                Playing as Guest — sign in to permanently save your अभ्यासः scores across devices and join the Leaderboard!
              </span>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="arcade-press px-3.5 py-1.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-extrabold cursor-pointer shadow-[0_2px_0_#1E3A8A]"
              >
                Sign In / Create Account
              </button>
            </div>
          )}

          {/* Header Celebration + Frog Mascot */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <motion.div
                initial={{ scale: 0.8, rotate: -6 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                className="w-20 h-20 rounded-3xl bg-emerald-50 dark:bg-emerald-500/15 border-2 border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center shrink-0"
              >
                <MandukaFrog pose="happy" className="w-16 h-14" />
              </motion.div>
              <div>
                <p className="text-xs font-bold text-[#15803D] dark:text-emerald-400">
                  {isChallengeMode
                    ? 'संस्कृतस्पर्धा · Challenge Submitted'
                    : isRevisionMode
                      ? 'Visual Revision Complete'
                      : `अभ्यासः पूर्णः · Attempt #${activeAttempt?.attemptNumber ?? 1}`}
                </p>
                <h1 className="font-display text-xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1 leading-relaxed">
                  <span lang="sa" className="sf-sanskrit-title">
                    अभ्यासः – {exercise.titleDevanagari}
                  </span>
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400">{exercise.titleEnglish}</p>
              </div>
            </div>

            {/* Earned Golden Stars Display */}
            <div className="flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 shrink-0">
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((s) => (
                  <Star
                    key={s}
                    className={`w-6 h-6 ${
                      s <= displayStars
                        ? 'text-[#D97706] fill-amber-400'
                        : 'text-slate-300 dark:text-slate-700'
                    }`}
                  />
                ))}
              </div>
              <div>
                <div className="text-xs font-bold text-amber-800 dark:text-amber-300">Earned Stars</div>
                <div className="font-display text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {displayStars} / 3 ⭐
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Verified Visual Score Report Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5 tabular-nums">
            <div className="rounded-2xl bg-[#FAF7F0] dark:bg-[#212A3E]/80 border border-slate-200/80 dark:border-white/10 p-3 sm:p-4">
              <div className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">Score</div>
              <div className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                {displayScore}/{displayTotal}
              </div>
            </div>
            <div className="rounded-2xl bg-emerald-50/75 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/25 p-3 sm:p-4">
              <div className="text-[11px] sm:text-xs font-semibold text-[#15803D] dark:text-emerald-300">Correct</div>
              <div className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-[#15803D] dark:text-emerald-300 mt-0.5">
                {displayCorrect}
              </div>
            </div>
            <div className="rounded-2xl bg-rose-50/75 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/25 p-3 sm:p-4">
              <div className="text-[11px] sm:text-xs font-semibold text-[#BE123C] dark:text-rose-300">Incorrect</div>
              <div className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-[#BE123C] dark:text-rose-300 mt-0.5">
                {displayIncorrect}
              </div>
            </div>
            <div className="rounded-2xl bg-[#EFF6FF] dark:bg-[#1E3A8A]/30 border border-[#BFDBFE] dark:border-[#3B82F6]/30 p-3 sm:p-4">
              <div className="text-[11px] sm:text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">Accuracy · Time</div>
              <div className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-[#1D4ED8] dark:text-[#60A5FA] mt-0.5">
                {displayAccuracy}%{' '}
                <span className="text-[11px] sm:text-xs font-bold text-slate-500 dark:text-slate-400">
                  · {formatSeconds(elapsedSec)}
                </span>
              </div>
            </div>
          </div>

          {/* Friendly Review Mistakes Mode Highlight */}
          {!isChallengeMode && missedOutcomes.length > 0 && (
            <div className="rounded-2xl bg-gradient-to-br from-amber-50 via-[#FFFBEB] to-orange-50/70 dark:from-[#2B2012]/90 dark:via-[#231B12] dark:to-[#291C16] border-2 border-amber-200/90 dark:border-amber-500/35 p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-extrabold text-amber-950 dark:text-amber-100 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#D97706] shrink-0" aria-hidden="true" />
                    <span lang="sa" className="font-devanagari">पुनः अभ्यासः</span>
                    <span aria-hidden="true" className="text-amber-400">·</span>
                    <span>Review Mistakes ({missedOutcomes.length})</span>
                  </h2>
                  <p className="text-xs font-medium text-amber-900/80 dark:text-amber-200/80 mt-0.5">
                    Listen to the right answers below, then practice just these questions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleStartRevision}
                  className="arcade-press min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-xs sm:text-sm font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_3px_0_#92400E] cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Review Mistakes ({missedOutcomes.length})
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {missedOutcomes.slice(0, 6).map((item, idx) => {
                  const correctOpt = item.question.options[item.question.correctIndex];
                  const answerAudio = (correctOpt?.audioText || correctOpt?.sentence || '').trim();
                  return (
                    <div
                      key={`mistake-preview-${item.question.id}-${idx}`}
                      className="rounded-xl bg-white/95 dark:bg-[#182030] border border-amber-200/80 dark:border-amber-500/25 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-devanagari text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {item.question.questionSentence || item.question.instructionEn}
                        </div>
                        <div className="text-[11px] font-bold text-[#15803D] dark:text-emerald-300 truncate">
                          ✓ <span lang="sa" className="font-devanagari">{correctOpt?.sentence || correctOpt?.englishHint}</span>
                        </div>
                      </div>
                      {answerAudio && (
                        <AudioSpeakerButton
                          text={answerAudio}
                          size="xs"
                          variant="sky"
                          audioItemKey={`abhyasa:${exercise.id}:q:${item.question.id}:answer`}
                          ariaLabel={`Listen to correct answer ${answerAudio}`}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              {missedOutcomes.length > 6 && (
                <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                  +{missedOutcomes.length - 6} more ready inside Review Mistakes mode.
                </p>
              )}
            </div>
          )}

          {!isChallengeMode && missedOutcomes.length === 0 && totalCount > 0 && (
            <div className="rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200/90 dark:border-emerald-500/35 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-extrabold text-emerald-900 dark:text-emerald-200">
              <Sparkles className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
              <span>First-Try Star! You got every question right on the first try.</span>
            </div>
          )}

          {/* Challenge Match Result Banner */}
          {completedChallengeMatch && (
            <div className="rounded-2xl bg-violet-50 dark:bg-violet-500/15 border border-violet-200 dark:border-violet-500/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Swords className="w-6 h-6 text-[#6D28D9] dark:text-violet-300 shrink-0" />
                <div>
                  <div className="text-sm font-extrabold text-violet-950 dark:text-violet-100">
                    {completedChallengeMatch.status === 'completed'
                      ? completedChallengeMatch.winnerUid === profile?.uid
                        ? 'You won this Sanskrit Challenge!'
                        : completedChallengeMatch.winnerUid === 'draw'
                          ? 'It is a tie! Great match!'
                          : 'Challenge Complete — Well Played!'
                      : 'Your score is locked! Waiting for your opponent to finish.'}
                  </div>
                  <div className="text-xs text-violet-800 dark:text-violet-300 mt-0.5 tabular-nums">
                    {completedChallengeMatch.challengerNickname}:{' '}
                    {completedChallengeMatch.challengerSubmitted
                      ? `${completedChallengeMatch.challengerScore}/${completedChallengeMatch.questionIds.length} (${completedChallengeMatch.challengerAccuracy}%)`
                      : 'Pending'}{' '}
                    · {completedChallengeMatch.opponentNickname}:{' '}
                    {completedChallengeMatch.opponentSubmitted
                      ? `${completedChallengeMatch.opponentScore}/${completedChallengeMatch.questionIds.length} (${completedChallengeMatch.opponentAccuracy}%)`
                      : 'Pending'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Newly Unlocked Sanskrit Achievement Badges */}
          {newlyEarnedBadges.length > 0 && (
            <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-800 dark:text-amber-300">
                <Award className="w-4 h-4" />
                New Sanskrit Achievement Unlocked!
              </div>
              <div className="flex flex-wrap gap-2.5">
                {newlyEarnedBadges.map((b) => (
                  <div
                    key={b.rewardId}
                    className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#182030] border border-amber-200 dark:border-amber-500/30 text-xs font-bold"
                  >
                    <span className="font-devanagari text-amber-700 dark:text-amber-300">
                      {b.titleSanskrit}
                    </span>{' '}
                    <span className="text-slate-600 dark:text-slate-300">· {b.titleEnglish}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Primary Actions — includes Previous Question read-only review */}
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
            {totalCount > 0 && (
              <button
                type="button"
                onClick={handlePrevious}
                className="arcade-press inline-flex items-center gap-2 min-h-[44px] px-4 sm:px-5 py-2.5 rounded-xl bg-white dark:bg-[#212A3E] border border-slate-300 dark:border-white/15 hover:border-[#1D4ED8] text-slate-800 dark:text-slate-100 text-sm font-bold cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Previous Question (Review)
              </button>
            )}
            {missedOutcomes.length > 0 && !isChallengeMode && (
              <button
                type="button"
                onClick={handleStartRevision}
                className="arcade-press inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-sm font-bold cursor-pointer transition-all shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_3px_0_#92400E]"
              >
                <Sparkles className="w-4 h-4" />
                Visual Revision ({missedOutcomes.length} to review)
              </button>
            )}
            {!isChallengeMode && (
              <button
                type="button"
                onClick={handleStartRetry}
                className="arcade-press inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold cursor-pointer transition-all shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_3px_0_#1E3A8A]"
              >
                <RotateCcw className="w-4 h-4" />
                Retry Exercise
              </button>
            )}
            {onOpenDashboard && (
              <button
                type="button"
                onClick={() => {
                  playPop();
                  onOpenDashboard();
                }}
                className="arcade-press inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-bold cursor-pointer transition-all shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_3px_0_#14532D]"
              >
                <LayoutDashboard className="w-4 h-4" />
                मम अध्ययनम् Dashboard
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                stopActiveSpeech();
                playPop();
                onExit();
              }}
              className="arcade-press inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#F2EDE2] dark:bg-[#212A3E] hover:bg-[#E7E0D0] dark:hover:bg-[#2B3650] text-slate-800 dark:text-slate-200 text-sm font-bold cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {isChallengeMode ? 'Back to Challenges' : 'All अभ्यासाः'}
            </button>
          </div>
        </div>

        {/* Visual Answer Review Grid (Correct & Incorrect) */}
        <div className="bevel-highlight bg-white dark:bg-[#182030] border border-slate-200/90 dark:border-white/10 rounded-3xl p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
            Correct &amp; Incorrect Visual Answer Review ({outcomes.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {outcomes.map((item, idx) => {
              const correctOpt = item.question.options[item.question.correctIndex];
              const firstChosenOpt =
                item.question.options.find((o) => o.id === item.firstSelectedOptionId) ?? correctOpt;
              const finalChosenOpt =
                item.question.options.find((o) => o.id === item.finalSelectedOptionId) ??
                firstChosenOpt;
              const isSecondTryWin = item.resolution === 'second_attempt_correct';
              const reviewQuestionAudio = getQuestionOnlyAudioText(item.question);
              const reviewAnswerAudio = (correctOpt.audioText || correctOpt.sentence).trim();
              return (
                <div
                  key={`${item.question.id}-${idx}`}
                  className={`rounded-2xl border p-3.5 space-y-2.5 ${
                    item.firstTryCorrect
                      ? 'bg-emerald-50/50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30'
                      : isSecondTryWin
                        ? 'bg-sky-50/55 dark:bg-sky-500/10 border-sky-200 dark:border-sky-500/30'
                        : 'bg-rose-50/55 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-slate-600 dark:text-zinc-300 tabular-nums truncate">
                        Q{item.question.order} · {item.question.questionSentence}
                      </span>
                      <AudioSpeakerButton
                        text={reviewQuestionAudio}
                        audioItemKey={`abhyasa:${exercise.id}:q:${item.question.id}:question`}
                        kind={/\s|[।॥?!]/.test(reviewQuestionAudio) ? 'sentence' : 'sanskrit'}
                        size="xs"
                        variant="subtle"
                        ariaLabel={`Listen to question ${item.question.questionSentence}`}
                        title="Hear question only"
                      />
                    </div>
                    {item.firstTryCorrect ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        1st try
                      </span>
                    ) : isSecondTryWin ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-sky-700 dark:text-sky-300 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        2nd try
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-rose-700 dark:text-rose-300 shrink-0">
                        <XCircle className="w-3.5 h-3.5" />
                        Revealed
                      </span>
                    )}
                  </div>
                  <div className="aspect-[5/3] rounded-xl overflow-hidden border border-slate-200/70 dark:border-white/10">
                    <AbhyasaMediaPlayer
                      media={resolveAbhyasaMedia(
                        correctOpt.media,
                        getItemOverride(
                          `abhyasa:${exercise.id}:q:${item.question.id}:opt:${item.question.correctIndex}`,
                        ),
                      )}
                      compact
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="font-devanagari text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug break-words">
                        {correctOpt.sentence}
                      </div>
                      {!item.firstTryCorrect && firstChosenOpt.id !== correctOpt.id && (
                        <div className="font-devanagari text-xs font-semibold text-rose-700 dark:text-rose-300 leading-snug break-words mt-0.5">
                          {isSecondTryWin
                            ? `1st try: ${firstChosenOpt.sentence}`
                            : finalChosenOpt.id !== firstChosenOpt.id &&
                                finalChosenOpt.id !== correctOpt.id
                              ? `Your tries: ${firstChosenOpt.sentence} · ${finalChosenOpt.sentence}`
                              : `Your try: ${firstChosenOpt.sentence}`}
                        </div>
                      )}
                      {correctOpt.englishHint && (
                        <div className="text-xs text-slate-500 dark:text-zinc-400 leading-snug break-words mt-0.5">
                          {correctOpt.englishHint}
                        </div>
                      )}
                    </div>
                    <AudioSpeakerButton
                      text={reviewAnswerAudio}
                      audioItemKey={`abhyasa:${exercise.id}:q:${item.question.id}:opt:${item.question.correctIndex}`}
                      kind={/\s|[।॥?!]/.test(reviewAnswerAudio) ? 'sentence' : 'sanskrit'}
                      size="sm"
                      variant="white"
                      ariaLabel={`Listen to answer ${correctOpt.sentence}`}
                      title="Hear answer sentence"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </motion.div>
    );
  }

  // =========================================================================
  // Active Visual Question Stage
  // =========================================================================
  const progressPct = Math.round((answeredCount / Math.max(1, totalCount)) * 100);
  const canGoPrevious = currentIdx > 0;
  const forwardTarget = resolveForwardTarget(questionList, answersById, currentIdx);
  const isWaitingAutoAdvance = autoAdvancingQuestionId === currentQuestion.id;
  const showContinueForwardButton =
    isCurrentLocked && !isWaitingAutoAdvance && forwardTarget.type !== 'none';

  const slideOffsetPx = prefersReducedMotion ? 0 : 42;

  return (
    <div className="space-y-3.5 sm:space-y-4">
      {resumeCandidate && (
        <div className="rounded-2xl bg-sky-50/90 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-sky-950 dark:text-sky-100">
            <CloudCheck className="w-4 h-4 text-[#007AFF] dark:text-[#0A84FF] shrink-0" />
            <span>
              Resumed from cloud at Question <strong>{currentIdx + 1} of {totalCount}</strong> ({outcomes.length} saved)
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleDiscardUnfinishedAndStartNew()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-sky-200 dark:border-sky-500/35 text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 font-bold cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Start Over
            </button>
            <button
              type="button"
              onClick={() => setResumeCandidate(null)}
              aria-label="Dismiss resumed notice"
              className="px-1.5 py-1 font-bold text-sky-700 dark:text-sky-300 hover:opacity-75 cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Compact Top Exercise Bar + Progress + Consistent Question Navigation Controls */}
      <div className="bevel-highlight bg-white dark:bg-[#182030] border border-slate-200/90 dark:border-white/10 rounded-2xl p-3 sm:p-4 space-y-2.5 shadow-[0_3px_0_rgba(15,23,42,0.05)] dark:shadow-[0_3px_0_rgba(0,0,0,0.3)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => {
                cancelPendingAutoAdvance();
                stopActiveSpeech();
                playPop();
                onExit();
              }}
              className="arcade-press inline-flex items-center gap-1 min-h-[42px] px-3 py-1.5 rounded-xl bg-[#F2EDE2] dark:bg-[#212A3E] hover:bg-[#E7E0D0] dark:hover:bg-[#2B3650] text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden xs:inline sm:inline">
                {isChallengeMode ? 'Challenges' : 'अभ्यासाः'}
              </span>
            </button>
            <div className="min-w-0 flex items-center gap-1.5">
              <div className="min-w-0">
                <div className="font-devanagari text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                  {exercise.code} · {exercise.titleDevanagari}
                </div>
                <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                  {isChallengeMode && challengeMatch
                    ? `Challenge vs ${
                        challengeMatch.challengerUid === profile?.uid
                          ? challengeMatch.opponentNickname
                          : challengeMatch.challengerNickname
                      }`
                    : isRevisionMode
                      ? 'Visual Revision Round'
                      : exercise.titleEnglish}
                </div>
              </div>
              <AudioSpeakerButton
                text={exercise.titleDevanagari}
                audioItemKey={`abhyasa:${exercise.id}:title`}
                kind="sentence"
                size="xs"
                variant="subtle"
                ariaLabel={`Listen to topic title ${exercise.titleDevanagari}`}
                title="Hear topic title"
                className="shrink-0"
              />
              <DeveloperEditTrigger
                size="xs"
                target={{
                  itemKey: `abhyasa:${exercise.id}:title`,
                  sectionLabel: `Section ${exercise.section}`,
                  topicLabel: `${exercise.code} ${exercise.titleEnglish}`,
                  itemLabel: `Topic Title: ${exercise.titleDevanagari}`,
                  sanskritText: exercise.titleDevanagari,
                  defaultImageUrl: exercise.coverImageUrl,
                }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 text-xs font-bold tabular-nums shrink-0">
            {isChallengeMode && timeRemainingSec !== null && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border ${
                  timeRemainingSec <= 30
                    ? 'bg-rose-50 dark:bg-rose-500/15 text-[#BE123C] dark:text-rose-300 border-rose-200 dark:border-rose-500/35'
                    : 'bg-violet-50 dark:bg-violet-500/15 text-[#6D28D9] dark:text-violet-300 border-violet-200 dark:border-violet-500/35'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {formatSeconds(timeRemainingSec)}
              </span>
            )}
            <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-[#15803D] dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30">
              ✓ {firstTryScore}
            </span>
          </div>
        </div>

        {/* Smooth Progress Bar */}
        <div
          role="progressbar"
          aria-valuenow={currentIdx + 1}
          aria-valuemin={1}
          aria-valuemax={totalCount}
          aria-label={`Question ${currentIdx + 1} of ${totalCount}`}
          className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#212A3E] overflow-hidden shadow-inner"
        >
          <motion.div
            initial={false}
            animate={{ width: `${progressPct}%` }}
            transition={PROGRESS_BAR_TRANSITION}
            className="h-full rounded-full bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#10B981]"
          />
        </div>

        {/* Consistent Question Navigation Strip: Previous | Question X of Y | Continue / Auto-Advance Status */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={handlePrevious}
            disabled={!canGoPrevious}
            aria-label="Go to previous question"
            className={`arcade-press inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 sm:px-3.5 py-1.5 rounded-xl border text-xs sm:text-sm font-bold transition-all shrink-0 ${
              canGoPrevious
                ? 'bg-white dark:bg-[#212A3E] border-slate-200/90 dark:border-white/15 text-slate-800 dark:text-slate-100 hover:border-[#1D4ED8] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] cursor-pointer shadow-[0_2px_0_rgba(15,23,42,0.06)]'
                : 'bg-slate-50 dark:bg-[#141B29] border-slate-200/60 dark:border-white/5 text-slate-400 dark:text-slate-600 cursor-not-allowed opacity-65'
            }`}
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Previous</span>
          </button>

          <div className="min-w-0 text-center flex flex-col items-center justify-center">
            <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white tabular-nums leading-tight">
              Question {currentIdx + 1} of {totalCount}
            </div>
            {isReviewingPrevious ? (
              <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                <Lock className="w-3 h-3 shrink-0" />
                <span>Answer locked · Read-only</span>
              </div>
            ) : currentAnswer && !currentAnswer.locked && remainingAttemptsOnCurrent > 0 ? (
              <div className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                <span>1 try left · Attempt 2 of {MAX_QUESTION_ATTEMPTS}</span>
              </div>
            ) : null}
          </div>

          <div className="shrink-0 flex items-center justify-end min-w-[96px] sm:min-w-[136px]">
            {showContinueForwardButton ? (
              <button
                type="button"
                onClick={handleContinueForward}
                aria-label={
                  forwardTarget.type === 'results'
                    ? 'Return to Results'
                    : `Continue to Question ${forwardTarget.index + 1}`
                }
                className="arcade-press inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 sm:px-3.5 py-1.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs sm:text-sm font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#1E3A8A] cursor-pointer transition-all whitespace-nowrap"
              >
                <span>
                  {forwardTarget.type === 'results'
                    ? 'Results'
                    : `Continue · Q${forwardTarget.index + 1}`}
                </span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            ) : isWaitingAutoAdvance ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-[11px] sm:text-xs font-bold text-[#15803D] dark:text-emerald-300 whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                {nextUnansweredIdx < 0 ? 'Opening results…' : 'Next question…'}
              </span>
            ) : (
              <span className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                {answeredCount}/{totalCount} done
              </span>
            )}
          </div>
        </div>

        {/* Subtle Progress Sync Line */}
        {!isDraftPreview && firebaseUser && profile && !isRevisionMode && (
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="truncate">
              {checkpointState === 'saved'
                ? 'Saved to your account'
                : checkpointState === 'saving'
                  ? 'Saving progress...'
                  : checkpointState === 'offline'
                    ? 'Offline — will sync when connected'
                    : 'Auto-save active'}
            </span>
            <span className="tabular-nums shrink-0">{formatSeconds(elapsedSec)}</span>
          </div>
        )}

        {(isDraftPreview || currentQuestion.isSampleTemplate) && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
            Draft Preview (Not Scored) — Publish in Admin to enable scoring.
          </div>
        )}
      </div>

      {/* Horizontal GPU-Accelerated Sliding Question Stage */}
      <div className="overflow-x-hidden">
        <AnimatePresence mode="wait" initial={false} custom={slideDirection}>
          <motion.div
            key={currentQuestion.id}
            custom={slideDirection}
            variants={{
              enter: (dir: number) => ({
                opacity: 0,
                x: dir > 0 ? slideOffsetPx : -slideOffsetPx,
              }),
              center: {
                opacity: 1,
                x: 0,
                transition: SCREEN_SLIDE_ENTER_TRANSITION,
              },
              exit: (dir: number) => ({
                opacity: 0,
                x: dir > 0 ? -slideOffsetPx : slideOffsetPx,
                transition: SCREEN_SLIDE_EXIT_TRANSITION,
              }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            className="space-y-3.5 sm:space-y-5 will-change-transform"
          >
            {/* Main Question Card: Appropriately Sized Visual Media + Sanskrit Question + Speaker */}
            <div className="bevel-highlight glass-panel rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_4px_0_rgba(15,23,42,0.06)] dark:shadow-[0_4px_0_rgba(0,0,0,0.35)]">
              <div className="relative aspect-[16/9] max-h-[220px] sm:max-h-[268px] lg:max-h-[312px] w-full bg-slate-100 dark:bg-[#0E131D] overflow-hidden">
                <AbhyasaMediaPlayer
                  media={currentQuestionMedia ?? currentQuestion.questionMedia}
                  onVideoEnded={() => setVideoWatched(true)}
                />
                <div className="absolute top-2.5 right-2.5 z-10">
                  <DeveloperEditTrigger
                    size="sm"
                    label="Edit"
                    target={{
                      itemKey: currentQuestionItemKey,
                      sectionLabel: `Section ${exercise.section}`,
                      topicLabel: `${exercise.code} · ${exercise.titleDevanagari}`,
                      itemLabel: `Q${currentQuestion.order}: ${currentQuestion.questionSentence}`,
                      sanskritText: getQuestionOnlyAudioText(currentQuestion),
                      phoneticHint: currentQuestion.questionIast,
                      defaultImageUrl:
                        currentQuestion.questionMedia.type === 'image'
                          ? currentQuestion.questionMedia.url
                          : undefined,
                      defaultVideoUrl:
                        currentQuestion.questionMedia.type === 'video'
                          ? currentQuestion.questionMedia.url
                          : undefined,
                      abhyasaBinding: {
                        exerciseId: exercise.id,
                        questionId: currentQuestion.id,
                      },
                    }}
                  />
                </div>
              </div>

              <div className="p-3 sm:p-4 lg:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 border-t border-slate-100 dark:border-white/10">
                <div className="space-y-1 min-w-0">
                  {showQuestionAndChoices ? (
                    <>
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <h2 className="font-devanagari text-lg sm:text-2xl lg:text-[1.75rem] font-extrabold text-slate-900 dark:text-white leading-snug break-words">
                          {currentQuestion.questionSentence}
                        </h2>
                        {currentQuestion.questionIast && (
                          <span className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-zinc-400">
                            ({currentQuestion.questionIast})
                          </span>
                        )}
                      </div>
                      {currentQuestion.instructionEn && (
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-snug">
                            {currentQuestion.instructionEn}
                          </p>
                          <AudioSpeakerButton
                            text={currentQuestion.instructionEn}
                            audioItemKey={`abhyasa:${exercise.id}:q:${currentQuestion.id}:instruction`}
                            language="en"
                            size="xs"
                            variant="subtle"
                            ariaLabel="Listen to English instruction"
                            title="Hear instruction"
                            className="shrink-0"
                          />
                          <DeveloperEditTrigger
                            size="xs"
                            target={{
                              itemKey: `abhyasa:${exercise.id}:q:${currentQuestion.id}:instruction`,
                              sectionLabel: `Section ${exercise.section}`,
                              topicLabel: `${exercise.code} · Q${currentQuestion.order}`,
                              itemLabel: `Instruction: ${currentQuestion.instructionEn}`,
                              sanskritText: currentQuestion.instructionEn,
                              language: 'en',
                              supportsVisual: false,
                              supportsAudio: true,
                            }}
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                        Watch the short clip carefully — the Sanskrit question will appear right after!
                      </p>
                      <button
                        type="button"
                        onClick={() => setVideoForceRevealed(true)}
                        className="inline-flex items-center gap-1.5 min-h-[40px] text-xs font-bold text-[#007AFF] dark:text-[#0A84FF] hover:underline cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Reveal question &amp; answer cards now
                      </button>
                    </div>
                  )}
                </div>

                {showQuestionAndChoices &&
                  (() => {
                    const questionOnlyAudio = getQuestionOnlyAudioText(currentQuestion);
                    return (
                      <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                        <AudioSpeakerButton
                          text={questionOnlyAudio}
                          audioItemKey={currentQuestionItemKey}
                          kind={/\s|[।॥?!]/.test(questionOnlyAudio) ? 'sentence' : 'sanskrit'}
                          size="md"
                          variant="solid-sky"
                          label="Listen"
                          ariaLabel={`Listen to Sanskrit question only: ${currentQuestion.questionSentence}`}
                          title="Hear question only"
                          className="flex-1 sm:flex-initial min-h-[44px] px-4 shrink-0"
                        />
                        <DeveloperEditTrigger
                          size="sm"
                          target={{
                            itemKey: currentQuestionItemKey,
                            sectionLabel: `Section ${exercise.section}`,
                            topicLabel: `${exercise.code} · ${exercise.titleDevanagari}`,
                            itemLabel: `Q${currentQuestion.order}: ${currentQuestion.questionSentence}`,
                            sanskritText: questionOnlyAudio,
                            phoneticHint: currentQuestion.questionIast,
                            defaultImageUrl:
                              currentQuestion.questionMedia.type === 'image'
                                ? currentQuestion.questionMedia.url
                                : undefined,
                            defaultVideoUrl:
                              currentQuestion.questionMedia.type === 'video'
                                ? currentQuestion.questionMedia.url
                                : undefined,
                            abhyasaBinding: {
                              exerciseId: exercise.id,
                              questionId: currentQuestion.id,
                            },
                          }}
                        />
                      </div>
                    );
                  })()}
              </div>
            </div>

            {/* Manduka Frog Mascot Feedback Banner — 1st-Try Retry, Correct Praise, or 2nd-Try Answer Reveal */}
            <AnimatePresence mode="wait">
              {currentAnswer &&
                (() => {
                  const isFirstWrongRetryBanner = !currentAnswer.locked;
                  const isSolvedCorrectBanner = currentAnswer.locked && currentAnswer.isCorrect;
                  const isRevealedBanner =
                    currentAnswer.resolution === 'revealed_after_two_wrong';
                  const solvedCorrectOpt =
                    currentQuestion.options[currentAnswer.correctOptionIndex] ??
                    currentQuestion.options[currentQuestion.correctIndex];
                  const solvedText = (solvedCorrectOpt.audioText || solvedCorrectOpt.sentence).trim();

                  return (
                    <motion.div
                      key={`${currentAnswer.questionId}-a${currentAnswer.attempts}-${currentAnswer.resolution ?? 'retry'}`}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.3, ease: MOTION_EASE_SMOOTH }}
                      className={`rounded-2xl border backdrop-blur-md p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isSolvedCorrectBanner
                          ? 'bg-emerald-50/65 dark:bg-emerald-500/18 border-emerald-300/80 dark:border-emerald-500/35 text-emerald-950 dark:text-emerald-100'
                          : isFirstWrongRetryBanner
                            ? 'bg-amber-50/75 dark:bg-amber-500/18 border-amber-300/85 dark:border-amber-500/40 text-amber-950 dark:text-amber-100'
                            : 'bg-rose-50/65 dark:bg-rose-500/18 border-rose-300/80 dark:border-rose-500/35 text-rose-950 dark:text-rose-100'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-10 shrink-0 flex items-center justify-center">
                          <MandukaFrog
                            pose={
                              liveFeedbackQuestionId === currentQuestion.id
                                ? frogPose
                                : isSolvedCorrectBanner
                                  ? 'happy'
                                  : 'wrong'
                            }
                            mouthOpen={
                              liveFeedbackQuestionId === currentQuestion.id
                                ? frogSpeech.mouthOpen
                                : 0
                            }
                            emotion={
                              liveFeedbackQuestionId === currentQuestion.id
                                ? frogSpeech.emotion
                                : undefined
                            }
                            reactionKey={
                              liveFeedbackQuestionId === currentQuestion.id
                                ? `live-${currentAnswer.questionId}-${currentAnswer.attempts}`
                                : `review-${currentAnswer.questionId}-${currentAnswer.attempts}`
                            }
                            className="w-12 h-10"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center flex-wrap gap-2">
                            <span className="font-devanagari text-base sm:text-lg font-extrabold leading-tight">
                              {currentAnswer.feedbackTitle}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-extrabold ${
                                isSolvedCorrectBanner
                                  ? 'text-[#15803D] dark:text-emerald-300'
                                  : isFirstWrongRetryBanner
                                    ? 'text-amber-800 dark:text-amber-300'
                                    : 'text-[#BE123C] dark:text-rose-300'
                              }`}
                            >
                              {isSolvedCorrectBanner ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {currentAnswer.resolution === 'second_attempt_correct'
                                    ? 'Correct · 2nd try'
                                    : 'Correct · 1st try'}
                                </>
                              ) : isFirstWrongRetryBanner ? (
                                <>
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  1 more try
                                </>
                              ) : (
                                <>
                                  <XCircle className="w-3.5 h-3.5" />
                                  Correct answer revealed
                                </>
                              )}
                            </span>
                          </div>
                          {isRevealedBanner ? (
                            <div className="mt-1.5 space-y-1">
                              <div className="font-devanagari text-sm sm:text-base font-extrabold text-amber-900 dark:text-amber-300 leading-snug">
                                उत्तरम् अस्ति।
                              </div>
                              <div className="font-devanagari text-base sm:text-lg font-extrabold text-[#15803D] dark:text-emerald-200 leading-snug break-words">
                                {solvedCorrectOpt.sentence}
                              </div>
                              {solvedCorrectOpt.iast && (
                                <p className="text-xs opacity-85 leading-snug">
                                  {solvedCorrectOpt.iast}
                                </p>
                              )}
                            </div>
                          ) : (
                            <p className="text-xs sm:text-sm opacity-90 mt-0.5 leading-snug">
                              {currentAnswer.feedbackDetail}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Only allow replaying the correct answer once revealed/locked (never leak on 1st wrong try!) */}
                      {revealCorrectOnCurrent && (
                        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                          <AudioSpeakerButton
                            text={solvedText}
                            audioItemKey={`abhyasa:${exercise.id}:q:${currentQuestion.id}:opt:${currentAnswer.correctOptionIndex}`}
                            kind={/\s|[।॥?!]/.test(solvedText) ? 'sentence' : 'sanskrit'}
                            size="md"
                            variant={isSolvedCorrectBanner ? 'emerald' : 'white'}
                            label="Hear"
                            ariaLabel={`Listen to correct Sanskrit sentence ${solvedCorrectOpt.sentence}`}
                            title="Replay correct Sanskrit sentence"
                            className="min-h-[44px] shrink-0"
                          />
                        </div>
                      )}
                    </motion.div>
                  );
                })()}
            </AnimatePresence>

            {/* Four Visually Distinct Tap-to-Select Answer Cards (Max 2 Attempts · Locked Read-Only After Completion) */}
            {showQuestionAndChoices && (
              <div
                role="radiogroup"
                aria-label="Visual Sanskrit answer options"
                aria-disabled={isCurrentLocked}
                className="grid grid-cols-2 gap-2.5 sm:gap-4"
              >
                {currentQuestion.options.map((opt, idx) => {
                  const isCorrectChoice =
                    idx === (currentAnswer?.correctOptionIndex ?? currentQuestion.correctIndex);
                  const isSelectedFinal = Boolean(
                    currentAnswer && currentAnswer.selectedOptionIndex === idx,
                  );
                  const isTriedWrong = Boolean(
                    currentAnswer?.wrongOptionIndices.includes(idx),
                  );
                  // CRITICAL: Never highlight the correct answer after attempt 1 wrong!
                  const showAsCorrect = Boolean(revealCorrectOnCurrent && isCorrectChoice);
                  const showAsSelectedWrong = isTriedWrong;
                  const isMutedUnselected = Boolean(
                    isCurrentLocked && !showAsCorrect && !showAsSelectedWrong,
                  );
                  const isCardDisabled = isCurrentLocked || isTriedWrong;
                  const cardLetter = String.fromCharCode(65 + idx);
                  const wrongTryOrder =
                    currentAnswer ? currentAnswer.wrongOptionIndices.indexOf(idx) + 1 : 0;

                  return (
                    <motion.div
                      key={opt.id}
                      whileHover={!isCardDisabled ? { y: -3, scale: 1.01 } : undefined}
                      whileTap={!isCardDisabled ? { y: 2, scale: 0.98 } : undefined}
                      transition={CARD_MOTION_TRANSITION}
                      onClick={() => {
                        if (isCardDisabled) return;
                        void handleSelectOption(idx);
                      }}
                      role="radio"
                      tabIndex={isCardDisabled ? -1 : 0}
                      aria-checked={isSelectedFinal || isTriedWrong}
                      aria-disabled={isCardDisabled}
                      aria-label={`Option ${cardLetter}: ${opt.sentence}${
                        isTriedWrong
                          ? ' (Incorrect attempt)'
                          : isSelectedFinal && currentAnswer?.isCorrect
                            ? ' (Your correct answer)'
                            : ''
                      }${showAsCorrect ? ' (Correct answer)' : ''}`}
                      onKeyDown={(e) => {
                        if (isCardDisabled) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          void handleSelectOption(idx);
                        }
                      }}
                      className={`bevel-highlight group relative rounded-2xl sm:rounded-3xl border-2 overflow-hidden flex flex-col justify-between transition-all duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                        isCardDisabled ? 'cursor-default select-none' : 'cursor-pointer'
                      } ${
                        showAsCorrect
                          ? 'bg-emerald-50/75 dark:bg-emerald-500/20 backdrop-blur-md border-[#15803D] ring-2 sm:ring-4 ring-emerald-400/35 shadow-[0_4px_0_#15803D]'
                          : showAsSelectedWrong
                            ? 'bg-rose-50/75 dark:bg-rose-500/20 backdrop-blur-md border-[#E11D48] ring-2 sm:ring-4 ring-rose-400/35 shadow-[0_4px_0_#BE123C]'
                            : isMutedUnselected
                              ? 'bg-white/40 dark:bg-[#182030]/40 backdrop-blur-md border-slate-200/70 dark:border-white/10 opacity-60'
                              : 'bg-white/54 dark:bg-[#182030]/54 backdrop-blur-md border-white/70 dark:border-white/14 hover:border-[#1D4ED8] dark:hover:border-[#60A5FA] shadow-[0_4px_0_rgba(15,23,42,0.07)] dark:shadow-[0_4px_0_rgba(0,0,0,0.38)] hover:shadow-md'
                      }`}
                    >
                      <div className="relative aspect-[16/10] w-full bg-slate-100 dark:bg-[#0E131D] overflow-hidden">
                        <AbhyasaMediaPlayer
                          media={resolveAbhyasaMedia(
                            opt.media,
                            getItemOverride(`abhyasa:${exercise.id}:q:${currentQuestion.id}:opt:${idx}`),
                          )}
                          compact
                        />

                        <span
                          className={`absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 w-6 h-6 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-extrabold flex items-center justify-center shadow-sm ${
                            showAsCorrect
                              ? 'bg-[#15803D] text-white'
                              : showAsSelectedWrong
                                ? 'bg-[#E11D48] text-white'
                                : 'bg-white/95 dark:bg-[#182030]/90 text-slate-800 dark:text-white border border-slate-200/80 dark:border-white/15'
                          }`}
                        >
                          {cardLetter}
                        </span>

                        {showAsCorrect && (
                          <span className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 px-2 h-6 sm:h-8 rounded-lg sm:rounded-xl bg-[#15803D] text-white text-[10px] sm:text-xs font-extrabold inline-flex items-center gap-1 shadow-sm">
                            <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                            <span>
                              {isSelectedFinal && currentAnswer?.isCorrect
                                ? currentAnswer.resolution === 'second_attempt_correct'
                                  ? '2nd Try'
                                  : 'Your Answer'
                                : 'Correct Answer'}
                            </span>
                          </span>
                        )}
                        {showAsSelectedWrong && (
                          <span className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 px-2 h-6 sm:h-8 rounded-lg sm:rounded-xl bg-[#E11D48] text-white text-[10px] sm:text-xs font-extrabold inline-flex items-center gap-1 shadow-sm">
                            <XCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                            <span>
                              {!isCurrentLocked
                                ? 'Tried'
                                : currentAnswer && currentAnswer.wrongOptionIndices.length > 1
                                  ? `Try ${wrongTryOrder}`
                                  : '1st Try'}
                            </span>
                          </span>
                        )}
                      </div>

                      <div className="p-2.5 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 flex-1">
                        <div className="min-w-0 flex-1">
                          <div className="font-devanagari text-[13px] sm:text-base lg:text-lg font-extrabold text-slate-900 dark:text-white leading-snug break-words">
                            {opt.sentence}
                          </div>
                          {opt.iast && (
                            <div className="hidden sm:block text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5 leading-snug break-words">
                              {opt.iast}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-1.5 mt-auto pt-1 sm:pt-0 sm:mt-0 shrink-0">
                          {opt.iast && (
                            <span className="sm:hidden text-[10px] font-semibold text-slate-500 dark:text-slate-400 leading-tight line-clamp-2 break-words min-w-0">
                              {opt.iast}
                            </span>
                          )}
                          {(() => {
                            const optionAudio = (opt.audioText || opt.sentence).trim();
                            const optionItemKey = `abhyasa:${exercise.id}:q:${currentQuestion.id}:opt:${idx}`;
                            return (
                              <div className="flex items-center gap-1.5 ml-auto">
                                <DeveloperEditTrigger
                                  size="xs"
                                  target={{
                                    itemKey: optionItemKey,
                                    sectionLabel: `Section ${exercise.section}`,
                                    topicLabel: `${exercise.code} · Q${currentQuestion.order}`,
                                    itemLabel: `Option ${cardLetter}: ${opt.sentence}`,
                                    sanskritText: optionAudio,
                                    phoneticHint: opt.iast,
                                    defaultImageUrl:
                                      opt.media.type === 'image' ? opt.media.url : undefined,
                                    defaultVideoUrl:
                                      opt.media.type === 'video' ? opt.media.url : undefined,
                                    abhyasaBinding: {
                                      exerciseId: exercise.id,
                                      questionId: currentQuestion.id,
                                      optionIndex: idx as 0 | 1 | 2 | 3,
                                    },
                                  }}
                                />
                                <AudioSpeakerButton
                                  text={optionAudio}
                                  audioItemKey={optionItemKey}
                                  kind={/\s|[।॥?!]/.test(optionAudio) ? 'sentence' : 'sanskrit'}
                                  size="sm"
                                  variant="sky"
                                  ariaLabel={`Listen to option ${cardLetter}: ${opt.sentence}`}
                                  title={`Hear option ${cardLetter}`}
                                  className="shrink-0"
                                />
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};
