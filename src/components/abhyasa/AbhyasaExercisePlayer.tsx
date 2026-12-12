import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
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
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Star,
  Swords,
  Trophy,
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
  QUESTION_STAGE_TRANSITION,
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
  speakCompanionFeedback,
  stopActiveSpeech,
  type CompanionSpeechState,
} from '../../utils/sound';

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
  }, [exercise, challengeMatch]);

  const isDraftPreview =
    exercise.status !== 'published' || baseQuestions.some((q) => q.isSampleTemplate);

  const [questionList, setQuestionList] = useState<AbhyasaQuestion[]>(baseQuestions);
  const [isRevisionMode, setIsRevisionMode] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [wrongAttemptsOnCurrent, setWrongAttemptsOnCurrent] = useState<number[]>([]);
  const [firstSelectedOnCurrent, setFirstSelectedOnCurrent] = useState<string | null>(null);
  const [solvedCurrent, setSolvedCurrent] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [outcomes, setOutcomes] = useState<QuestionOutcome[]>([]);
  const [completed, setCompleted] = useState(false);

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
  const startTimeRef = useRef<number>(Date.now());

  // Video completion tracking for video-based questions
  const [videoWatched, setVideoWatched] = useState(false);
  const [videoForceRevealed, setVideoForceRevealed] = useState(false);

  // Frog companion state
  const [frogPose, setFrogPose] = useState<'idle' | 'happy' | 'wrong' | 'jumping'>('idle');
  const [frogSpeech, setFrogSpeech] = useState<CompanionSpeechState>({ speaking: false, mouthOpen: 0 });
  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: 'correct' | 'wrong';
    title: string;
    detail: string;
  } | null>(null);

  const currentQuestion = questionList[currentIdx];
  const totalCount = questionList.length;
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
  const showQuestionAndChoices = !isVideoQuestion || videoWatched || videoForceRevealed;

  useEffect(() => {
    return () => {
      stopActiveSpeech();
    };
  }, []);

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
  }, [isDraftPreview, firebaseUser, profile, isRevisionMode, activeAttempt, exercise, isChallengeMode, challengeMatch, baseQuestions.length]);

  // Reset state when exercise or challenge changes & check for unfinished cloud attempt
  useEffect(() => {
    setQuestionList(baseQuestions);
    setIsRevisionMode(false);
    setCurrentIdx(0);
    setWrongAttemptsOnCurrent([]);
    setFirstSelectedOnCurrent(null);
    setSolvedCurrent(false);
    setSelectedIndex(null);
    setOutcomes([]);
    setCompleted(false);
    setActiveAttempt(null);
    setResumeCandidate(null);
    setSavePhase('idle');
    setSaveError(null);
    setVerifiedResult(null);
    setNewlyEarnedBadges([]);
    setCompletedChallengeMatch(null);
    setVideoWatched(false);
    setVideoForceRevealed(false);
    setFeedbackBanner(null);
    setFrogPose('idle');
    setElapsedSec(0);
    startTimeRef.current = Date.now();

    if (!isDraftPreview && !isChallengeMode && firebaseUser?.emailVerified && profile) {
      let active = true;
      setCheckingResume(true);
      fetchUnfinishedAttempt(profile.uid, exercise.id)
        .then((found) => {
          if (!active) return;
          if (found && found.responses.length > 0 && found.responses.length < baseQuestions.length) {
            // Automatically restore the learner's exact cloud progress instead of restarting
            const byQId = new Map(baseQuestions.map((q) => [q.id, q]));
            const restoredOutcomes: QuestionOutcome[] = [];
            const answeredIds = new Set<string>();

            for (const r of found.responses) {
              const q = byQId.get(r.questionId);
              if (!q) continue;
              answeredIds.add(q.id);
              restoredOutcomes.push({
                question: q,
                firstTryCorrect: r.firstTryCorrect,
                firstSelectedOptionId: r.firstSelectedAnswerId,
                finalSelectedOptionId: r.selectedAnswerId,
                attempts: r.attemptsCount,
              });
            }

            const nextIdx = baseQuestions.findIndex((q) => !answeredIds.has(q.id));
            setActiveAttempt(found.attempt);
            setOutcomes(restoredOutcomes);
            setElapsedSec(found.attempt.durationSec || 0);
            setCurrentIdx(nextIdx >= 0 ? nextIdx : Math.min(restoredOutcomes.length, baseQuestions.length - 1));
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
      // Restore guest mid-exercise draft so pressing Back never loses completed answers
      const draft = loadGuestExerciseDraft(exercise.id);
      if (draft && draft.items.length > 0 && draft.items.length < baseQuestions.length) {
        const byQId = new Map(baseQuestions.map((q) => [q.id, q]));
        const restoredOutcomes: QuestionOutcome[] = [];
        const answeredIds = new Set<string>();
        for (const item of draft.items) {
          const q = byQId.get(item.questionId);
          if (!q) continue;
          answeredIds.add(q.id);
          restoredOutcomes.push({
            question: q,
            firstTryCorrect: item.firstTryCorrect,
            firstSelectedOptionId: item.firstSelectedOptionId,
            finalSelectedOptionId: item.finalSelectedOptionId,
            attempts: item.attempts,
          });
        }
        if (restoredOutcomes.length > 0) {
          const nextIdx = baseQuestions.findIndex((q) => !answeredIds.has(q.id));
          setOutcomes(restoredOutcomes);
          setElapsedSec(draft.elapsedSec || 0);
          setCurrentIdx(nextIdx >= 0 ? nextIdx : Math.min(restoredOutcomes.length, baseQuestions.length - 1));
          setCheckpointState('saved');
        }
      }
    }
  }, [exercise, baseQuestions, isDraftPreview, isChallengeMode, firebaseUser?.uid, firebaseUser?.emailVerified, profile?.uid]);

  // Live timer for elapsed seconds (and challenge countdown)
  useEffect(() => {
    if (completed) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [completed]);

  const handleDiscardUnfinishedAndStartNew = async () => {
    playPop();
    clearGuestExerciseDraft(exercise.id);
    const attemptToAbandon = activeAttempt ?? resumeCandidate?.attempt ?? null;
    if (attemptToAbandon) {
      await abandonExerciseAttempt(attemptToAbandon.attemptId).catch(() => {});
    }
    setResumeCandidate(null);
    setActiveAttempt(null);
    setOutcomes([]);
    setCurrentIdx(0);
    setWrongAttemptsOnCurrent([]);
    setFirstSelectedOnCurrent(null);
    setSolvedCurrent(false);
    setSelectedIndex(null);
    setFeedbackBanner(null);
    setElapsedSec(0);
    setCheckpointState('idle');
  };

  const firstTryScore = useMemo(
    () => outcomes.filter((o) => o.firstTryCorrect).length,
    [outcomes],
  );

  const missedOutcomes = useMemo(
    () => outcomes.filter((o) => !o.firstTryCorrect),
    [outcomes],
  );

  const persistFinalResult = useCallback(
    async (finalOutcomes: QuestionOutcome[], totalDurationSec: number) => {
      if (isDraftPreview || isRevisionMode) {
        setSavePhase('guest_local');
        return;
      }

      const localScore = finalOutcomes.filter((o) => o.firstTryCorrect).length;
      saveAbhyasaRecord(exercise.id, localScore, totalCount);
      clearGuestExerciseDraft(exercise.id);

      if (!firebaseUser || !profile || !firebaseUser.emailVerified) {
        setSavePhase('guest_local');
        onExerciseComplete?.(exercise, localScore, totalCount);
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
          attemptToFinalize?.attemptId ?? `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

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
      totalCount,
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

  // Auto-finalize challenge if countdown timer reaches zero
  const timeRemainingSec = challengeMatch
    ? Math.max(0, challengeMatch.timeLimitSec - elapsedSec)
    : null;

  useEffect(() => {
    if (
      isChallengeMode &&
      challengeMatch &&
      timeRemainingSec === 0 &&
      !completed &&
      savePhase === 'idle'
    ) {
      setCompleted(true);
      void persistFinalResult(outcomes, challengeMatch.timeLimitSec);
    }
  }, [isChallengeMode, challengeMatch, timeRemainingSec, completed, savePhase, outcomes, persistFinalResult]);

  const selectingOptionRef = useRef(false);
  const lastNextTapAtRef = useRef(0);

  const handleSelectOption = useCallback(
    async (optIdx: number) => {
      if (!currentQuestion || solvedCurrent || selectingOptionRef.current) return;
      const chosenOption = currentQuestion.options[optIdx];
      if (!chosenOption) return;

      selectingOptionRef.current = true;
      try {
        setSelectedIndex(optIdx);
        const firstId = firstSelectedOnCurrent ?? chosenOption.id;
        if (!firstSelectedOnCurrent) {
          setFirstSelectedOnCurrent(chosenOption.id);
        }

        // Server-side authoritative validation when signed in and online
        let isCorrect = optIdx === currentQuestion.correctIndex;
        let correctOptId = currentQuestion.options[currentQuestion.correctIndex].id;
        let serverNote = currentQuestion.grammarNote;

        if (firebaseUser && navigator.onLine) {
          const serverCheck = await validateAnswerWithServer({
            exerciseId: exercise.id,
            questionId: currentQuestion.id,
            selectedOptionId: chosenOption.id,
          });
          if (serverCheck) {
            isCorrect = serverCheck.isCorrect;
            correctOptId = serverCheck.correctOptionId;
            serverNote = serverCheck.grammarNote;
          }
        }

        if (isCorrect) {
          const hadWrongBefore = wrongAttemptsOnCurrent.length > 0;
          const attemptsOnThisQ = wrongAttemptsOnCurrent.length + 1;
          setSolvedCurrent(true);
        setFrogPose('happy');
        const correctSpoken = chosenOption.audioText || chosenOption.sentence;
        const praiseSelection = speakCompanionFeedback('correct', setFrogSpeech, {
          correctAnswerText: correctSpoken,
          context: 'learning',
        });
        setFeedbackBanner({
          kind: 'correct',
          title: praiseSelection.spokenLine,
          detail: serverNote || `${chosenOption.sentence} — Great observation!`,
        });

        const nextOutcome: QuestionOutcome = {
          question: currentQuestion,
          firstTryCorrect: !hadWrongBefore,
          firstSelectedOptionId: firstId,
          finalSelectedOptionId: chosenOption.id,
          attempts: attemptsOnThisQ,
        };

        const nextOutcomes = [...outcomes.filter((o) => o.question.id !== currentQuestion.id), nextOutcome];
        setOutcomes(nextOutcomes);

        // Save mid-exercise checkpoint immediately to Firestore so refresh/disconnect never loses progress
        if (!isDraftPreview && firebaseUser?.emailVerified && profile && !isRevisionMode) {
          setCheckpointState('saving');
          const attempt = await ensureCloudAttemptStarted();
          if (attempt) {
            const correctSoFar = nextOutcomes.filter((o) => o.firstTryCorrect).length;
            const incorrectSoFar = nextOutcomes.length - correctSoFar;
            const retriesSoFar = nextOutcomes.reduce((sum, o) => sum + Math.max(0, o.attempts - 1), 0);
            try {
              await saveQuestionResponseCheckpoint({
                attemptId: attempt.attemptId,
                userId: profile.uid,
                exerciseId: exercise.id,
                exerciseSection: exercise.section,
                exerciseTitle: exercise.titleDevanagari,
                questionId: currentQuestion.id,
                questionOrder: currentQuestion.order,
                selectedAnswerId: chosenOption.id,
                firstSelectedAnswerId: firstId,
                correctAnswerId: correctOptId,
                isCorrect: true,
                firstTryCorrect: !hadWrongBefore,
                attemptsCount: attemptsOnThisQ,
                completed: true,
                progressSnapshot: {
                  answeredCount: nextOutcomes.length,
                  correctCount: correctSoFar,
                  incorrectCount: incorrectSoFar,
                  retriesCount: retriesSoFar,
                  score: correctSoFar,
                  accuracy: calculateAccuracyPercent(correctSoFar, nextOutcomes.length),
                  durationSec: elapsedSec,
                  currentQuestionIndex: Math.min(totalCount, currentIdx + 1),
                },
              });
              setCheckpointState('saved');
            } catch {
              setCheckpointState('offline');
            }
          }
        } else if (!isDraftPreview && !isChallengeMode && !isRevisionMode) {
          saveGuestExerciseDraft({
            exerciseId: exercise.id,
            currentIdx: Math.min(totalCount - 1, currentIdx + 1),
            elapsedSec,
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
        } else {
          setFrogPose('wrong');
          setWrongAttemptsOnCurrent((prev) => (prev.includes(optIdx) ? prev : [...prev, optIdx]));
          const wrongSelection = speakCompanionFeedback('wrong', setFrogSpeech, {
            context: 'learning',
          });
          setFeedbackBanner({
            kind: 'wrong',
            title: wrongSelection.spokenLine,
            detail: `${wrongSelection.expression.english} Look closely at the picture and listen to each Sanskrit sentence, then pick again.`,
          });
        }
      } finally {
        selectingOptionRef.current = false;
      }
    },
    [
      currentQuestion,
      solvedCurrent,
      firstSelectedOnCurrent,
      firebaseUser,
      exercise.id,
      wrongAttemptsOnCurrent,
      outcomes,
      profile,
      isDraftPreview,
      isRevisionMode,
      ensureCloudAttemptStarted,
      elapsedSec,
      totalCount,
      currentIdx,
    ],
  );

  const handleNext = useCallback(() => {
    const now = Date.now();
    if (now - lastNextTapAtRef.current < 320) return;
    lastNextTapAtRef.current = now;

    if (currentIdx + 1 >= totalCount) {
      playVictory();
      setCompleted(true);
      void persistFinalResult(outcomes, elapsedSec);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    playNextWordFrogCroak();
    setFrogPose('jumping');
    window.setTimeout(() => setFrogPose('idle'), 520);

    setCurrentIdx((i) => i + 1);
    setWrongAttemptsOnCurrent([]);
    setFirstSelectedOnCurrent(null);
    setSolvedCurrent(false);
    setSelectedIndex(null);
    setFeedbackBanner(null);
    setVideoWatched(false);
    setVideoForceRevealed(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentIdx, totalCount, outcomes, elapsedSec, persistFinalResult]);

  const handleStartRetry = () => {
    playPop();
    setQuestionList(baseQuestions);
    setIsRevisionMode(false);
    setCurrentIdx(0);
    setWrongAttemptsOnCurrent([]);
    setFirstSelectedOnCurrent(null);
    setSolvedCurrent(false);
    setSelectedIndex(null);
    setOutcomes([]);
    setCompleted(false);
    setActiveAttempt(null);
    setSavePhase('idle');
    setSaveError(null);
    setVerifiedResult(null);
    setNewlyEarnedBadges([]);
    setVideoWatched(false);
    setVideoForceRevealed(false);
    setFeedbackBanner(null);
    setFrogPose('idle');
    setElapsedSec(0);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartRevision = () => {
    if (missedOutcomes.length === 0) return;
    playPop();
    setQuestionList(missedOutcomes.map((m) => m.question));
    setIsRevisionMode(true);
    setCurrentIdx(0);
    setWrongAttemptsOnCurrent([]);
    setFirstSelectedOnCurrent(null);
    setSolvedCurrent(false);
    setSelectedIndex(null);
    setOutcomes([]);
    setCompleted(false);
    setVideoWatched(false);
    setVideoForceRevealed(false);
    setFeedbackBanner(null);
    setFrogPose('idle');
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

  // Note: Unfinished cloud attempts are automatically resumed directly to the exact saved question.
  // An inline non-blocking notice lets the learner explicitly choose Start Over if desired.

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
    const displayIncorrect = verifiedResult ? verifiedResult.incorrectCount : Math.max(0, totalCount - firstTryScore);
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
      <div className="space-y-4 sm:space-y-6">
        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm space-y-4 sm:space-y-6">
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
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                  अभ्यासः – {exercise.titleDevanagari}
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

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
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
              const reviewQuestionAudio = getQuestionOnlyAudioText(item.question);
              const reviewAnswerAudio = (correctOpt.audioText || correctOpt.sentence).trim();
              return (
                <div
                  key={`${item.question.id}-${idx}`}
                  className={`rounded-2xl border p-3.5 space-y-2.5 ${
                    item.firstTryCorrect
                      ? 'bg-emerald-50/50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30'
                      : 'bg-amber-50/60 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30'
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
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <span className="text-amber-700 dark:text-amber-300 shrink-0">
                        {item.attempts} tries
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
      </div>
    );
  }

  // =========================================================================
  // Active Visual Question Stage
  // =========================================================================
  const progressPct = Math.round(((currentIdx + (solvedCurrent ? 1 : 0)) / totalCount) * 100);

  return (
    <div className="space-y-3.5 sm:space-y-5">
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

      {/* Compact Top Exercise Bar + Progress + Cloud Checkpoint Indicator */}
      <div className="bevel-highlight bg-white dark:bg-[#182030] border border-slate-200/90 dark:border-white/10 rounded-2xl p-3 sm:p-4 space-y-2.5 shadow-[0_3px_0_rgba(15,23,42,0.05)] dark:shadow-[0_3px_0_rgba(0,0,0,0.3)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => {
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
            <span className="px-2.5 py-1 rounded-xl bg-[#EFF6FF] dark:bg-[#1E3A8A]/45 text-[#1D4ED8] dark:text-[#60A5FA] border border-[#BFDBFE] dark:border-[#3B82F6]/30">
              {currentIdx + 1}/{totalCount}
            </span>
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

      <AnimatePresence mode="wait">
      <motion.div
        key={currentQuestion.id}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={QUESTION_STAGE_TRANSITION}
        className="space-y-3.5 sm:space-y-5"
      >
      {/* Main Question Card: Appropriately Sized Visual Media + Sanskrit Question + Speaker */}
      <div className="bevel-highlight glass-panel rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_4px_0_rgba(15,23,42,0.06)] dark:shadow-[0_4px_0_rgba(0,0,0,0.35)]">
        <div className="relative aspect-[16/9] max-h-[185px] sm:max-h-[255px] lg:max-h-[300px] w-full bg-slate-100 dark:bg-[#0E131D] overflow-hidden">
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
                  currentQuestion.questionMedia.type === 'image' ? currentQuestion.questionMedia.url : undefined,
                defaultVideoUrl:
                  currentQuestion.questionMedia.type === 'video' ? currentQuestion.questionMedia.url : undefined,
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

          {showQuestionAndChoices && (() => {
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
                      currentQuestion.questionMedia.type === 'image' ? currentQuestion.questionMedia.url : undefined,
                    defaultVideoUrl:
                      currentQuestion.questionMedia.type === 'video' ? currentQuestion.questionMedia.url : undefined,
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

      {/* Manduka Frog Mascot Feedback Banner — Clear and Never Covers the Question */}
      <AnimatePresence mode="wait">
        {feedbackBanner && (
          <motion.div
            key={`${feedbackBanner.kind}-${wrongAttemptsOnCurrent.length}-${solvedCurrent}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.36, ease: MOTION_EASE_SMOOTH }}
            className={`rounded-2xl border backdrop-blur-md p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              feedbackBanner.kind === 'correct'
                ? 'bg-emerald-50/58 dark:bg-emerald-500/18 border-emerald-300/80 dark:border-emerald-500/35 text-emerald-950 dark:text-emerald-100'
                : 'bg-amber-50/58 dark:bg-amber-500/18 border-amber-300/80 dark:border-amber-500/35 text-amber-950 dark:text-amber-100'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-10 shrink-0 flex items-center justify-center">
                <MandukaFrog
                  pose={frogPose}
                  mouthOpen={frogSpeech.mouthOpen}
                  emotion={frogSpeech.emotion}
                  reactionKey={`${currentIdx}-${wrongAttemptsOnCurrent.length}-${solvedCurrent}`}
                  className="w-12 h-10"
                />
              </div>
              <div className="min-w-0">
                <div className="font-devanagari text-base sm:text-lg font-extrabold leading-tight">
                  {feedbackBanner.title}
                </div>
                <p className="text-xs sm:text-sm opacity-90 mt-0.5 leading-snug">
                  {feedbackBanner.detail}
                </p>
              </div>
            </div>

            {solvedCurrent && (
              <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                {(() => {
                  const solvedCorrectOpt = currentQuestion.options[currentQuestion.correctIndex];
                  const solvedText = (solvedCorrectOpt.audioText || solvedCorrectOpt.sentence).trim();
                  return (
                    <AudioSpeakerButton
                      text={solvedText}
                      audioItemKey={`abhyasa:${exercise.id}:q:${currentQuestion.id}:opt:${currentQuestion.correctIndex}`}
                      kind={/\s|[।॥?!]/.test(solvedText) ? 'sentence' : 'sanskrit'}
                      size="md"
                      variant="emerald"
                      label="Hear"
                      ariaLabel={`Listen to correct Sanskrit sentence ${solvedCorrectOpt.sentence}`}
                      title="Replay correct Sanskrit sentence"
                      className="min-h-[44px] shrink-0"
                    />
                  );
                })()}
                <button
                  type="button"
                  onClick={handleNext}
                  className="arcade-press flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 sm:px-5 py-2.5 rounded-2xl bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_3px_0_#14532D] cursor-pointer transition-all shrink-0"
                >
                  {currentIdx + 1 >= totalCount
                    ? isDraftPreview
                      ? 'Finish Preview'
                      : 'See Results'
                    : 'Next Question'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Four Visually Distinct Tap-to-Select Answer Cards — 2 Columns on Mobile & Tablet */}
      {showQuestionAndChoices && (
        <div
          role="radiogroup"
          aria-label="Visual Sanskrit answer options"
          className="grid grid-cols-2 gap-2.5 sm:gap-4"
        >
          {currentQuestion.options.map((opt, idx) => {
            const isCorrectChoice = idx === currentQuestion.correctIndex;
            const isMarkedWrong = wrongAttemptsOnCurrent.includes(idx);
            const isSelected = selectedIndex === idx;
            const showAsCorrect = solvedCurrent && isCorrectChoice;
            const cardLetter = String.fromCharCode(65 + idx);

            return (
              <motion.div
                key={opt.id}
                whileHover={!solvedCurrent ? { y: -3, scale: 1.01 } : undefined}
                whileTap={!solvedCurrent ? { y: 2, scale: 0.98 } : undefined}
                transition={CARD_MOTION_TRANSITION}
                onClick={() => void handleSelectOption(idx)}
                role="radio"
                tabIndex={solvedCurrent ? -1 : 0}
                aria-checked={isSelected}
                aria-label={`Option ${cardLetter}: ${opt.sentence}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void handleSelectOption(idx);
                  }
                }}
                className={`bevel-highlight group relative rounded-2xl sm:rounded-3xl border-2 overflow-hidden flex flex-col justify-between transition-all duration-300 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                  showAsCorrect
                    ? 'bg-emerald-50/75 dark:bg-emerald-500/20 backdrop-blur-md border-[#15803D] ring-2 sm:ring-4 ring-emerald-400/35 shadow-[0_4px_0_#15803D]'
                    : isMarkedWrong
                      ? 'bg-rose-50/60 dark:bg-rose-500/14 backdrop-blur-md border-rose-300 dark:border-rose-500/40 opacity-85'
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
                        : isMarkedWrong
                          ? 'bg-[#E11D48] text-white'
                          : 'bg-white/95 dark:bg-[#182030]/90 text-slate-800 dark:text-white border border-slate-200/80 dark:border-white/15'
                    }`}
                  >
                    {cardLetter}
                  </span>

                  {showAsCorrect && (
                    <span className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 w-6 h-6 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-[#15803D] text-white flex items-center justify-center shadow-sm">
                      <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
                    </span>
                  )}
                  {isMarkedWrong && !showAsCorrect && (
                    <span className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 w-6 h-6 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-[#E11D48] text-white flex items-center justify-center shadow-sm">
                      <XCircle className="w-4 h-4 sm:w-5 sm:h-5" />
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
                              defaultImageUrl: opt.media.type === 'image' ? opt.media.url : undefined,
                              defaultVideoUrl: opt.media.type === 'video' ? opt.media.url : undefined,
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
  );
};
