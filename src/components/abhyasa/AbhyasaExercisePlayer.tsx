import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { AbhyasaExercise, AbhyasaQuestion } from '../../../shared/abhyasaTypes';
import { AbhyasaMediaPlayer } from './AbhyasaMediaPlayer';
import { MandukaFrog } from '../MandukaFrog';
import {
  playNextWordFrogCroak,
  playPop,
  playVictory,
  speakCompanionFeedback,
  speakSanskrit,
  type CompanionSpeechState,
} from '../../utils/sound';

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

interface QuestionOutcome {
  question: AbhyasaQuestion;
  firstTryCorrect: boolean;
  attempts: number;
}

interface AbhyasaExercisePlayerProps {
  exercise: AbhyasaExercise;
  onExit: () => void;
  onExerciseComplete?: (exercise: AbhyasaExercise, score: number, total: number) => void;
}

export const AbhyasaExercisePlayer: React.FC<AbhyasaExercisePlayerProps> = ({
  exercise,
  onExit,
  onExerciseComplete,
}) => {
  const [questionList, setQuestionList] = useState<AbhyasaQuestion[]>(exercise.questions);
  const [isRevisionMode, setIsRevisionMode] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [wrongAttemptsOnCurrent, setWrongAttemptsOnCurrent] = useState<number[]>([]);
  const [solvedCurrent, setSolvedCurrent] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [outcomes, setOutcomes] = useState<QuestionOutcome[]>([]);
  const [completed, setCompleted] = useState(false);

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
  const isVideoQuestion = currentQuestion?.questionMedia.type === 'video';
  const showQuestionAndChoices = !isVideoQuestion || videoWatched || videoForceRevealed;

  useEffect(() => {
    setQuestionList(exercise.questions);
    setIsRevisionMode(false);
    setCurrentIdx(0);
    setWrongAttemptsOnCurrent([]);
    setSolvedCurrent(false);
    setSelectedIndex(null);
    setOutcomes([]);
    setCompleted(false);
    setVideoWatched(false);
    setVideoForceRevealed(false);
    setFeedbackBanner(null);
    setFrogPose('idle');
  }, [exercise]);

  const firstTryScore = useMemo(
    () => outcomes.filter((o) => o.firstTryCorrect).length,
    [outcomes],
  );

  const missedOutcomes = useMemo(
    () => outcomes.filter((o) => !o.firstTryCorrect),
    [outcomes],
  );

  const handleSelectOption = useCallback(
    (optIdx: number) => {
      if (!currentQuestion || solvedCurrent) return;
      setSelectedIndex(optIdx);

      const isCorrect = optIdx === currentQuestion.correctIndex;
      if (isCorrect) {
        const hadWrongBefore = wrongAttemptsOnCurrent.length > 0;
        setSolvedCurrent(true);
        setFrogPose('happy');
        setFeedbackBanner({
          kind: 'correct',
          title: 'उत्तमम्!',
          detail:
            currentQuestion.grammarNote ||
            `${currentQuestion.options[optIdx].sentence} — Great observation!`,
        });
        speakCompanionFeedback('correct', setFrogSpeech);
        setOutcomes((prev) => [
          ...prev,
          {
            question: currentQuestion,
            firstTryCorrect: !hadWrongBefore,
            attempts: wrongAttemptsOnCurrent.length + 1,
          },
        ]);
      } else {
        setFrogPose('wrong');
        setWrongAttemptsOnCurrent((prev) => (prev.includes(optIdx) ? prev : [...prev, optIdx]));
        setFeedbackBanner({
          kind: 'wrong',
          title: 'Try once more!',
          detail: 'Look closely at the picture and listen to each Sanskrit sentence, then pick again.',
        });
        speakCompanionFeedback('wrong', setFrogSpeech);
      }
    },
    [currentQuestion, solvedCurrent, wrongAttemptsOnCurrent],
  );

  const handleNext = useCallback(() => {
    if (currentIdx + 1 >= totalCount) {
      playVictory();
      setCompleted(true);
      if (!isRevisionMode) {
        const finalScore = outcomes.filter((o) => o.firstTryCorrect).length;
        saveAbhyasaRecord(exercise.id, finalScore, totalCount);
        onExerciseComplete?.(exercise, finalScore, totalCount);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    playNextWordFrogCroak();
    setFrogPose('jumping');
    window.setTimeout(() => setFrogPose('idle'), 520);

    setCurrentIdx((i) => i + 1);
    setWrongAttemptsOnCurrent([]);
    setSolvedCurrent(false);
    setSelectedIndex(null);
    setFeedbackBanner(null);
    setVideoWatched(false);
    setVideoForceRevealed(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentIdx, totalCount, isRevisionMode, outcomes, exercise, onExerciseComplete]);

  const handleStartRetry = () => {
    playPop();
    setQuestionList(exercise.questions);
    setIsRevisionMode(false);
    setCurrentIdx(0);
    setWrongAttemptsOnCurrent([]);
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

  const handleStartRevision = () => {
    if (missedOutcomes.length === 0) return;
    playPop();
    setQuestionList(missedOutcomes.map((m) => m.question));
    setIsRevisionMode(true);
    setCurrentIdx(0);
    setWrongAttemptsOnCurrent([]);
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
  // Completion & Visual Revision Summary Screen
  // =========================================================================
  if (completed) {
    const pct = totalCount > 0 ? Math.round((firstTryScore / totalCount) * 100) : 0;
    return (
      <div className="space-y-6">
        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-center shrink-0">
                <MandukaFrog pose="happy" className="w-14 h-12" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  {isRevisionMode ? 'Visual Revision Complete' : 'अभ्यासः पूर्णः · Practice Complete'}
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {exercise.titleDevanagari}
                </h1>
                <p className="text-sm text-slate-600 dark:text-zinc-400">
                  {exercise.titleEnglish}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30">
              <Trophy className="w-7 h-7 text-amber-500 shrink-0" />
              <div>
                <div className="text-xs font-bold text-amber-800 dark:text-amber-300">First-Try Score</div>
                <div className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {firstTryScore} / {totalCount}{' '}
                  <span className="text-sm font-bold text-amber-700 dark:text-amber-300">({pct}%)</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
            {missedOutcomes.length > 0 && (
              <button
                type="button"
                onClick={handleStartRevision}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold cursor-pointer active:scale-[0.98] transition-all"
              >
                <Sparkles className="w-4 h-4" />
                Visual Revision Round ({missedOutcomes.length} to review)
              </button>
            )}
            <button
              type="button"
              onClick={handleStartRetry}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-sm font-bold cursor-pointer active:scale-[0.98] transition-all"
            >
              <RotateCcw className="w-4 h-4" />
              Practice Again
            </button>
            <button
              type="button"
              onClick={() => {
                playPop();
                onExit();
              }}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 text-sm font-bold cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              All 7 अभ्यासाः
            </button>
          </div>
        </div>

        {/* Visual Answer Review Grid (Correct & Needs Practice) */}
        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/10 rounded-3xl p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
            Visual Answer Review ({outcomes.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {outcomes.map((item, idx) => {
              const correctOpt = item.question.options[item.question.correctIndex];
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
                    <span className="text-slate-600 dark:text-zinc-300 tabular-nums">
                      Q{item.question.order} · {item.question.questionSentence}
                    </span>
                    {item.firstTryCorrect ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <span className="text-amber-700 dark:text-amber-300 shrink-0">Review</span>
                    )}
                  </div>
                  <div className="aspect-[5/3] rounded-xl overflow-hidden border border-slate-200/70 dark:border-white/10">
                    <AbhyasaMediaPlayer media={correctOpt.media} compact />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-devanagari text-base font-bold text-slate-900 dark:text-white truncate">
                        {correctOpt.sentence}
                      </div>
                      {correctOpt.englishHint && (
                        <div className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                          {correctOpt.englishHint}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => speakSanskrit(correctOpt.audioText || correctOpt.sentence, undefined, 'sentence')}
                      aria-label={`Listen to ${correctOpt.sentence}`}
                      className="w-9 h-9 rounded-xl bg-white dark:bg-zinc-800 border border-slate-200 dark:border-white/10 flex items-center justify-center text-[#007AFF] dark:text-[#0A84FF] shrink-0 cursor-pointer hover:scale-105 transition-transform"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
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
    <div className="space-y-5">
      {/* Top Exercise Bar + Progress */}
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                playPop();
                onExit();
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs sm:text-sm font-bold cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              All अभ्यासाः
            </button>
            <div className="min-w-0">
              <div className="font-devanagari text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                {exercise.titleDevanagari}
              </div>
              <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 truncate">
                {isRevisionMode ? 'Visual Revision Round' : exercise.titleEnglish}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs sm:text-sm font-bold tabular-nums shrink-0">
            <span className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-800 dark:text-sky-300 border border-sky-200/80 dark:border-sky-500/30">
              {currentIdx + 1} / {totalCount}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30">
              Score: {firstTryScore}
            </span>
          </div>
        </div>

        {/* Smooth Apple HIG Progress Bar */}
        <div
          role="progressbar"
          aria-valuenow={currentIdx + 1}
          aria-valuemin={1}
          aria-valuemax={totalCount}
          aria-label={`Question ${currentIdx + 1} of ${totalCount}`}
          className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden"
        >
          <motion.div
            initial={false}
            animate={{ width: `${progressPct}%` }}
            transition={{ type: 'spring', stiffness: 260, damping: 28 }}
            className="h-full rounded-full bg-gradient-to-r from-[#007AFF] to-emerald-500"
          />
        </div>

        {currentQuestion.isSampleTemplate && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-3.5 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
            Sample Visual Preview — Authentic Ayanam lesson content can be imported in Admin &gt; Abhyāsa Content Manager.
          </div>
        )}
      </div>

      {/* Main Question Card: Large Visual Media + Sanskrit Question + Speaker */}
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/10 rounded-3xl overflow-hidden shadow-sm">
        {/* Large 16:9 / 5:3 Question Visual Stage */}
        <div className="relative aspect-[16/10] sm:aspect-[16/9] max-h-[380px] w-full bg-slate-100 dark:bg-zinc-900 overflow-hidden">
          <AbhyasaMediaPlayer
            media={currentQuestion.questionMedia}
            onVideoEnded={() => setVideoWatched(true)}
          />
        </div>

        {/* Question Prompt & Audio Row */}
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-100 dark:border-white/10">
          <div className="space-y-1 min-w-0">
            {showQuestionAndChoices ? (
              <>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <h2 className="font-devanagari text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-snug">
                    {currentQuestion.questionSentence}
                  </h2>
                  {currentQuestion.questionIast && (
                    <span className="text-sm font-semibold text-slate-500 dark:text-zinc-400">
                      ({currentQuestion.questionIast})
                    </span>
                  )}
                </div>
                {currentQuestion.instructionEn && (
                  <p className="text-sm text-slate-600 dark:text-zinc-400">
                    {currentQuestion.instructionEn}
                  </p>
                )}
              </>
            ) : (
              <div className="space-y-2">
                <p className="text-base font-bold text-slate-900 dark:text-white">
                  Watch the short clip carefully — the Sanskrit question will appear right after!
                </p>
                <button
                  type="button"
                  onClick={() => setVideoForceRevealed(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#007AFF] dark:text-[#0A84FF] hover:underline cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Reveal question &amp; answer cards now
                </button>
              </div>
            )}
          </div>

          {showQuestionAndChoices && (
            <button
              type="button"
              onClick={() =>
                speakSanskrit(
                  currentQuestion.audioText || currentQuestion.questionSentence,
                  undefined,
                  'sentence',
                )
              }
              aria-label={`Listen to Sanskrit question ${currentQuestion.questionSentence}`}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#007AFF] hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#389BFF] text-white text-sm font-bold shadow-xs cursor-pointer active:scale-[0.97] transition-all shrink-0"
            >
              <Volume2 className="w-4 h-4" />
              Listen
            </button>
          )}
        </div>
      </div>

      {/* Manduka Frog Mascot Feedback Banner */}
      <AnimatePresence mode="wait">
        {feedbackBanner && (
          <motion.div
            key={`${feedbackBanner.kind}-${wrongAttemptsOnCurrent.length}-${solvedCurrent}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              feedbackBanner.kind === 'correct'
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/35 text-emerald-950 dark:text-emerald-100'
                : 'bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/35 text-amber-950 dark:text-amber-100'
            }`}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-14 h-12 shrink-0 flex items-center justify-center">
                <MandukaFrog
                  pose={frogPose}
                  mouthOpen={frogSpeech.mouthOpen}
                  reactionKey={`${currentIdx}-${wrongAttemptsOnCurrent.length}-${solvedCurrent}`}
                  className="w-14 h-12"
                />
              </div>
              <div className="min-w-0">
                <div className="font-devanagari text-lg font-extrabold leading-tight">
                  {feedbackBanner.title}
                </div>
                <p className="text-xs sm:text-sm opacity-90 mt-0.5 leading-snug">
                  {feedbackBanner.detail}
                </p>
              </div>
            </div>

            {solvedCurrent && (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-xs cursor-pointer active:scale-[0.97] transition-all shrink-0"
              >
                {currentIdx + 1 >= totalCount ? 'See My Results' : 'Next Question'}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Four Visually Distinct Tap-to-Select Answer Cards (Each with Own Image/Video + Complete Sanskrit Sentence + Speaker) */}
      {showQuestionAndChoices && (
        <div
          role="radiogroup"
          aria-label="Visual Sanskrit answer options"
          className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5"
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
                whileHover={!solvedCurrent ? { y: -3 } : undefined}
                whileTap={!solvedCurrent ? { scale: 0.985 } : undefined}
                onClick={() => handleSelectOption(idx)}
                role="radio"
                tabIndex={solvedCurrent ? -1 : 0}
                aria-checked={isSelected}
                aria-label={`Option ${cardLetter}: ${opt.sentence}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectOption(idx);
                  }
                }}
                className={`group relative rounded-3xl border-2 overflow-hidden transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007AFF] ${
                  showAsCorrect
                    ? 'bg-emerald-50/90 dark:bg-emerald-500/15 border-emerald-500 ring-4 ring-emerald-400/30 shadow-md'
                    : isMarkedWrong
                      ? 'bg-rose-50/70 dark:bg-rose-500/10 border-rose-300 dark:border-rose-500/40 opacity-80'
                      : 'bg-white dark:bg-[#1C1C1E] border-slate-200/90 dark:border-white/12 hover:border-[#007AFF] dark:hover:border-[#0A84FF] shadow-xs hover:shadow-md'
                }`}
              >
                {/* Option Visual Media Frame */}
                <div className="relative aspect-[16/10] w-full bg-slate-100 dark:bg-zinc-900 overflow-hidden">
                  <AbhyasaMediaPlayer media={opt.media} compact />

                  {/* Corner letter index */}
                  <span
                    className={`absolute top-2.5 left-2.5 w-8 h-8 rounded-xl text-xs font-extrabold flex items-center justify-center shadow-sm ${
                      showAsCorrect
                        ? 'bg-emerald-600 text-white'
                        : isMarkedWrong
                          ? 'bg-rose-500 text-white'
                          : 'bg-white/90 dark:bg-zinc-900/85 text-slate-800 dark:text-white border border-slate-200/80 dark:border-white/15'
                    }`}
                  >
                    {cardLetter}
                  </span>

                  {showAsCorrect && (
                    <span className="absolute top-2.5 right-2.5 w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                      <CheckCircle2 className="w-5 h-5" />
                    </span>
                  )}
                  {isMarkedWrong && !showAsCorrect && (
                    <span className="absolute top-2.5 right-2.5 w-8 h-8 rounded-xl bg-rose-500 text-white flex items-center justify-center shadow-sm">
                      <XCircle className="w-5 h-5" />
                    </span>
                  )}
                </div>

                {/* Complete Sanskrit Sentence + Independent Speaker Button */}
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-devanagari text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-snug">
                      {opt.sentence}
                    </div>
                    {opt.iast && (
                      <div className="text-xs font-semibold text-slate-500 dark:text-zinc-400 mt-0.5">
                        {opt.iast}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakSanskrit(opt.audioText || opt.sentence, undefined, 'sentence');
                    }}
                    aria-label={`Listen to ${opt.sentence}`}
                    className="w-11 h-11 rounded-2xl bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 text-[#007AFF] dark:text-[#0A84FF] border border-sky-200/80 dark:border-sky-500/30 flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
                  >
                    <Volume2 className="w-5 h-5" />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};
