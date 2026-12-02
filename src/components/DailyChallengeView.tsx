import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Play,
  RotateCcw,
  Star,
  Trophy,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  calculateDailyBonusStars,
  computeDailyStreak,
  generateDailyChallenge,
  type DailyChallengeOption,
} from '../utils/dailyChallenge';
import {
  addDailyLeaderboardScore,
  getTopDailyScores,
  LEADERBOARD_AVATARS,
  loadSavedPlayerAvatar,
  loadSavedPlayerName,
  savePlayerProfile,
  type DailyLeaderboardEntry,
} from '../utils/dailyLeaderboard';
import type { PlayerProgress } from '../utils/progress';
import { MINI_TILE_SPRING } from './ArcadeTileElements';
import {
  playCorrect,
  playHop,
  playNextWordFrogCroak,
  playPop,
  playVictory,
  speakCompanionFeedback,
  speakSanskrit,
} from '../utils/sound';
import { DailyLeaderboard } from './DailyLeaderboard';
import { FrogWordTrack } from './FrogWordTrack';
import { WordVisual } from './WordVisual';
import { FrogCompanionBanner, type CompanionMood } from './FrogCompanionBanner';

type DailyPhase = 'INTRO' | 'PLAYING' | 'SUMMARY';

interface DailyChallengeViewProps {
  progress: PlayerProgress;
  onCompleteDaily: (dateKey: string, score: number, total: number, bonusStarsEarned: number) => void;
  onLeaderboardChange?: () => void;
  onToggleLearned: (wordId: string) => void;
  onBackHome: () => void;
}

export const DailyChallengeView: React.FC<DailyChallengeViewProps> = ({
  progress,
  onCompleteDaily,
  onLeaderboardChange,
  onToggleLearned,
  onBackHome,
}) => {
  const challenge = useMemo(() => generateDailyChallenge(), []);
  const alreadyCompletedRecord = progress.dailyResults[challenge.dateKey] ?? null;
  const isAlreadyDoneToday = progress.completedDailyDates.includes(challenge.dateKey);
  const currentStreak = useMemo(
    () => computeDailyStreak(progress.completedDailyDates),
    [progress.completedDailyDates],
  );

  const [phase, setPhase] = useState<DailyPhase>('INTRO');
  const [questionIdx, setQuestionIdx] = useState(0);
  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [triedWrongIds, setTriedWrongIds] = useState<string[]>([]);
  const [correctCount, setCorrectCount] = useState(0);
  const [answersLog, setAnswersLog] = useState<boolean[]>([]);
  const [revealAudioHint, setRevealAudioHint] = useState(false);
  const [companionMood, setCompanionMood] = useState<CompanionMood>('idle');
  const [mouthOpen, setMouthOpen] = useState(0);
  const [reactionKey, setReactionKey] = useState(0);

  const quizStartRef = useRef<number>(Date.now());
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  const [topFive, setTopFive] = useState<DailyLeaderboardEntry[]>(() =>
    getTopDailyScores(challenge.dateKey, 5),
  );
  const [playerName, setPlayerName] = useState<string>(() => loadSavedPlayerName());
  const [playerAvatar, setPlayerAvatar] = useState<string>(() => loadSavedPlayerAvatar());
  const [submittedEntryId, setSubmittedEntryId] = useState<string | null>(null);
  const [submittedRank, setSubmittedRank] = useState<number | null>(null);

  const [lastRunReward, setLastRunReward] = useState<{
    wasFirstToday: boolean;
    baseStars: number;
    perfectBonus: number;
    streakBonus: number;
    totalStars: number;
    resultingStreak: number;
  } | null>(null);

  const totalQuestions = challenge.questions.length;
  const currentQuestion = challenge.questions[questionIdx];

  const startQuiz = useCallback(() => {
    playPop();
    quizStartRef.current = Date.now();
    setElapsedSeconds(0);
    setQuestionIdx(0);
    setSelectedWordId(null);
    setTriedWrongIds([]);
    setCorrectCount(0);
    setAnswersLog([]);
    setRevealAudioHint(false);
    setCompanionMood('idle');
    setMouthOpen(0);
    setLastRunReward(null);
    setSubmittedEntryId(null);
    setSubmittedRank(null);
    setPhase('PLAYING');
  }, []);

  // Automatically pronounce audio-match questions when they appear
  useEffect(() => {
    if (phase === 'PLAYING' && currentQuestion?.kind === 'audio-match' && !selectedWordId) {
      const timer = setTimeout(() => {
        speakSanskrit(currentQuestion.target.devanagari, currentQuestion.target.phonetic);
      }, 180);
      return () => clearTimeout(timer);
    }
  }, [phase, questionIdx, currentQuestion, selectedWordId]);

  const handleSelectOption = useCallback(
    (option: DailyChallengeOption) => {
      if (phase !== 'PLAYING' || !currentQuestion || selectedWordId !== null) return;
      if (triedWrongIds.includes(option.word.id)) return;

      if (option.isCorrect) {
        const cleanFirstTry = triedWrongIds.length === 0;
        setSelectedWordId(option.word.id);
        setCompanionMood('correct');
        setReactionKey((k) => k + 1);
        playHop();
        // Speaks "उत्तमम्!" first in studio voice, then plays short happy frog croak cleanly after
        speakCompanionFeedback('correct', ({ mouthOpen: nextMouth }) => {
          setMouthOpen(nextMouth);
        });
        if (cleanFirstTry) {
          setCorrectCount((prev) => prev + 1);
        }
        setAnswersLog((prev) => [...prev, cleanFirstTry]);
      } else {
        // Gentle encouragement & another opportunity to answer!
        setTriedWrongIds((prev) => (prev.includes(option.word.id) ? prev : [...prev, option.word.id]));
        setCompanionMood('wrong');
        setReactionKey((k) => k + 1);
        // Speaks "Uh-un! Na-na-na-na!" playfully, then plays gentle frog croak cleanly after
        speakCompanionFeedback('wrong', ({ mouthOpen: nextMouth }) => {
          setMouthOpen(nextMouth);
        });
      }
    },
    [phase, currentQuestion, selectedWordId, triedWrongIds],
  );

  const handleNext = useCallback(() => {
    if (phase !== 'PLAYING' || selectedWordId === null) return;

    if (questionIdx + 1 >= totalQuestions) {
      const durationSec = Math.max(1, Math.round((Date.now() - quizStartRef.current) / 1000));
      setElapsedSeconds(durationSec);

      const wasFirstToday = !isAlreadyDoneToday;
      const simulatedDates = wasFirstToday
        ? [...progress.completedDailyDates, challenge.dateKey]
        : progress.completedDailyDates;
      const resultingStreak = computeDailyStreak(simulatedDates);
      const reward = calculateDailyBonusStars(correctCount, totalQuestions, resultingStreak);

      setLastRunReward({
        wasFirstToday,
        ...reward,
        resultingStreak,
      });

      playVictory();
      if (wasFirstToday) {
        onCompleteDaily(challenge.dateKey, correctCount, totalQuestions, reward.totalStars);
      }
      setTopFive(getTopDailyScores(challenge.dateKey, 5));
      setPhase('SUMMARY');
    } else {
      playNextWordFrogCroak();
      setQuestionIdx((prev) => prev + 1);
      setSelectedWordId(null);
      setTriedWrongIds([]);
      setRevealAudioHint(false);
      setCompanionMood('hopping');
      setReactionKey((k) => k + 1);
      setMouthOpen(0);
      window.setTimeout(() => {
        setCompanionMood((curr) => (curr === 'hopping' ? 'idle' : curr));
      }, 480);
    }
  }, [
    phase,
    selectedWordId,
    questionIdx,
    totalQuestions,
    isAlreadyDoneToday,
    progress.completedDailyDates,
    challenge.dateKey,
    correctCount,
    onCompleteDaily,
  ]);

  const handlePostToLeaderboard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lastRunReward || submittedEntryId) return;

    const cleanName = playerName.trim() || 'Sanskrit Explorer';
    savePlayerProfile(cleanName, playerAvatar);

    const { created, topFive: updatedTop, rank } = addDailyLeaderboardScore({
      dateKey: challenge.dateKey,
      playerName: cleanName,
      avatarEmoji: playerAvatar,
      score: correctCount,
      total: totalQuestions,
      timeSeconds: elapsedSeconds || 1,
      bonusStars: lastRunReward.wasFirstToday
        ? lastRunReward.totalStars
        : alreadyCompletedRecord?.bonusStarsEarned ?? lastRunReward.totalStars,
      streak: lastRunReward.resultingStreak,
    });

    playCorrect();
    setTopFive(updatedTop);
    setSubmittedEntryId(created.id);
    setSubmittedRank(rank);
    onLeaderboardChange?.();
  };

  // Keyboard support: 1–4 to answer, Enter/Space to advance
  useEffect(() => {
    if (phase !== 'PLAYING' || !currentQuestion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (selectedWordId === null) {
        const idx = Number(e.key) - 1;
        if (idx >= 0 && idx < currentQuestion.options.length) {
          handleSelectOption(currentQuestion.options[idx]);
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, currentQuestion, selectedWordId, handleSelectOption, handleNext]);

  const featuredChapters = useMemo(
    () => Array.from(new Set(challenge.questions.map((q) => q.target.category))),
    [challenge.questions],
  );

  return (
    <section className="space-y-6 max-w-3xl mx-auto">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              playPop();
              onBackHome();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            All Games
          </button>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
              Daily Sanskrit Challenge{' '}
              <span className="font-devanagari text-base sm:text-lg font-semibold text-amber-700 ml-1">
                दैनिक आव्हानम्
              </span>
            </h1>
          </div>
        </div>

        <div className="text-xs font-semibold text-slate-600 tabular-nums flex items-center gap-3">
          <span className="inline-flex items-center gap-1 text-amber-700">
            <Flame className="w-4 h-4 text-amber-500" />
            {currentStreak} day streak
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="inline-flex items-center gap-1 text-slate-700">
            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
            {progress.stars} stars
          </span>
        </div>
      </div>

      {/* INTRO PHASE */}
      {phase === 'INTRO' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 space-y-7">
            <div className="space-y-2.5">
              <p className="text-sm font-medium text-amber-700 flex items-center gap-2 flex-wrap">
                <Calendar className="w-4 h-4 shrink-0" />
                <span>{challenge.displayDate}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Edition #{challenge.challengeNumber}</span>
                <span aria-hidden="true">·</span>
                <span>5 Daily Questions</span>
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 text-balance">
                {isAlreadyDoneToday
                  ? 'You completed today’s Sanskrit challenge!'
                  : 'Take today’s 5-word Sanskrit quiz for bonus stars.'}
              </h2>
              <p className="text-slate-600 leading-relaxed max-w-2xl">
                Every day at midnight, ShabdaFun picks a brand-new set of 5 words from our 887-word{' '}
                <span className="font-devanagari font-semibold text-slate-800">संस्कृत चित्रपदकोशः</span>{' '}
                library—mixing meaning matches, listening clues, and Devanagari script reading.
              </p>
            </div>

            {/* Bonus Stars & Chapters Info Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 py-5 border-y border-slate-100">
              <div>
                <div className="text-xs font-semibold text-slate-500">Completion Reward</div>
                <div className="font-display text-xl font-extrabold text-amber-600 tabular-nums mt-1">
                  +3 to +8 ⭐
                </div>
                <p className="text-xs text-slate-500 mt-0.5">Includes +3 perfect score bonus</p>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-500">Streak Bonus</div>
                <div className="font-display text-xl font-extrabold text-sky-700 tabular-nums mt-1">
                  +2 ⭐ Daily
                </div>
                <p className="text-xs text-slate-500 mt-0.5">Play 2+ days in a row for extra stars</p>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-500">Today’s Chapters</div>
                <div className="text-sm font-semibold text-slate-800 mt-1 leading-snug">
                  {featuredChapters.slice(0, 3).join(', ')}
                  {featuredChapters.length > 3 ? ` +${featuredChapters.length - 3} more` : ''}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">Fresh words every day</p>
              </div>
            </div>

            {isAlreadyDoneToday && alreadyCompletedRecord && (
              <div className="flex flex-wrap items-center justify-between gap-4 bg-emerald-50/70 rounded-xl p-4 text-sm text-emerald-900">
                <div className="flex items-center gap-2.5 font-semibold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>
                    Today’s Score: {alreadyCompletedRecord.score}/{alreadyCompletedRecord.total} · +
                    {alreadyCompletedRecord.bonusStarsEarned} Bonus Stars Claimed
                  </span>
                </div>
                <span className="text-xs font-medium text-emerald-700">
                  Come back tomorrow for a brand-new set!
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={startQuiz}
                className="inline-flex items-center gap-2 px-6 py-3 bg-amber-600 hover:bg-amber-700 active:scale-[0.98] text-white text-sm font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap"
              >
                {isAlreadyDoneToday ? (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    Practice Today’s Quiz Again
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    Start Daily Challenge
                  </>
                )}
              </button>

              {isAlreadyDoneToday && (
                <button
                  type="button"
                  onClick={() => {
                    playPop();
                    setLastRunReward(null);
                    setTopFive(getTopDailyScores(challenge.dateKey, 5));
                    setPhase('SUMMARY');
                  }}
                  className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                >
                  Review Today’s 5 Words
                </button>
              )}
            </div>
          </div>

          {/* Today's Top 5 Daily Leaderboard */}
          <DailyLeaderboard
            entries={topFive}
            displayDate={challenge.displayDate}
            challengeNumber={challenge.challengeNumber}
            highlightEntryId={submittedEntryId}
            onStartChallenge={startQuiz}
          />
        </div>
      )}

      {/* PLAYING PHASE */}
      {phase === 'PLAYING' && currentQuestion && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          {/* Quiz HUD */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-4 text-xs font-semibold text-slate-500 tabular-nums">
              <span>
                Question {questionIdx + 1} of {totalQuestions} <span aria-hidden="true">·</span>{' '}
                {currentQuestion.topicLabel}
              </span>
              <span>
                Score: <strong className="text-slate-900">{correctCount}</strong>/{totalQuestions}{' '}
                <span className="hidden sm:inline text-slate-400 font-normal ml-2">Keys 1–4</span>
              </span>
            </div>
            <FrogWordTrack
              words={challenge.questions.map((q) => ({
                id: q.target.id,
                devanagari: q.target.devanagari,
                english: q.target.english,
              }))}
              frogIndex={questionIdx + (selectedWordId ? 1 : 0)}
              results={answersLog}
            />
          </div>

          {/* Prompt Stage with Smooth Next-Word Transition */}
          <motion.div
            key={`daily-prompt-${questionIdx}-${currentQuestion.target.id}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className="py-5 text-center space-y-4"
          >
            <p className="text-sm font-semibold text-sky-700">{currentQuestion.promptLabel}</p>

            {currentQuestion.kind === 'sanskrit-to-english' && (
              <div className="space-y-2">
                <div className="flex items-center justify-center gap-3">
                  <span className="font-devanagari text-4xl sm:text-5xl font-extrabold text-slate-900">
                    {currentQuestion.target.devanagari}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      speakSanskrit(
                        currentQuestion.target.devanagari,
                        currentQuestion.target.phonetic,
                      )
                    }
                    className="w-11 h-11 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    aria-label="Hear Sanskrit pronunciation"
                  >
                    <Volume2 className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-base font-semibold text-slate-500">
                  {currentQuestion.target.phonetic}{' '}
                  <span className="text-slate-400 font-normal">({currentQuestion.target.iast})</span>
                </p>
              </div>
            )}

            {currentQuestion.kind === 'script-only' && (
              <div className="space-y-2">
                <div className="font-devanagari text-4xl sm:text-5xl font-extrabold text-slate-900">
                  {currentQuestion.target.devanagari}
                </div>
                <p className="text-xs font-medium text-slate-500">
                  Script-reading challenge — sound guide reveals after you pick!
                </p>
              </div>
            )}

            {currentQuestion.kind === 'english-to-sanskrit' && (
              <div className="space-y-1.5 flex flex-col items-center">
                <WordVisual word={currentQuestion.target} size="xl" />
                <div className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900">
                  {currentQuestion.target.english}
                </div>
              </div>
            )}

            {currentQuestion.kind === 'audio-match' && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() =>
                    speakSanskrit(
                      currentQuestion.target.devanagari,
                      currentQuestion.target.phonetic,
                    )
                  }
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-sky-600 hover:bg-sky-700 active:scale-[0.98] text-white font-semibold rounded-xl transition-all cursor-pointer"
                >
                  <Volume2 className="w-5 h-5" />
                  Play Sanskrit Word Again
                </button>
                <div>
                  {revealAudioHint || selectedWordId ? (
                    <p className="text-base font-semibold text-sky-800">
                      Sound clue: {currentQuestion.target.phonetic}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        playPop();
                        setRevealAudioHint(true);
                      }}
                      className="text-xs font-semibold text-slate-500 hover:text-sky-700 underline underline-offset-2 cursor-pointer"
                    >
                      Can’t hear audio? Show phonetic sound clue
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.div>

          {/* 4 Tactile 3D Answer Choice Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {currentQuestion.options.map((opt, idx) => {
              const isSolved = selectedWordId !== null;
              const isTriedWrong = triedWrongIds.includes(opt.word.id);
              const showAsCorrect = isSolved && opt.isCorrect;
              const showAsWrong = isTriedWrong;
              const isInteractive = !isSolved && !isTriedWrong;

              let stateClasses =
                'bg-gradient-to-b from-white to-sky-50/70 hover:from-sky-50/70 hover:to-sky-100/60 border-sky-200 hover:border-sky-400 text-slate-900 shadow-[0_5px_0_#94A3B8,0_10px_18px_-8px_rgba(15,23,42,0.14)] hover:shadow-[0_7px_0_#0284C7,0_14px_22px_-8px_rgba(2,132,199,0.25)] active:shadow-[0_2px_0_#0284C7]';
              if (showAsCorrect) {
                stateClasses =
                  'bg-gradient-to-b from-emerald-50 to-emerald-100/80 border-emerald-500 text-emerald-950 shadow-[0_5px_0_#059669,0_12px_22px_-8px_rgba(5,150,105,0.3)] ring-4 ring-emerald-300/70';
              } else if (showAsWrong) {
                stateClasses =
                  'bg-amber-50/80 border-amber-300 text-slate-500 opacity-75 shadow-[0_3px_0_#F59E0B]';
              } else if (isSolved) {
                stateClasses =
                  'bg-slate-50/60 border-slate-200 text-slate-400 shadow-[0_2px_0_#CBD5E1]';
              }

              const showDevanagariChoice = currentQuestion.kind === 'english-to-sanskrit';

              return (
                <motion.button
                  key={opt.word.id}
                  type="button"
                  disabled={isSolved || isTriedWrong}
                  onClick={() => handleSelectOption(opt)}
                  whileHover={isInteractive ? { y: -4, scale: 1.018 } : undefined}
                  whileTap={isInteractive ? { y: 3, scale: 0.985 } : undefined}
                  transition={MINI_TILE_SPRING}
                  className={`min-h-[76px] p-4 rounded-[20px] border-2 text-left transition-shadow flex items-center justify-between gap-3 will-change-transform ${stateClasses} ${
                    isInteractive ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-white border-2 border-slate-200 text-xs font-extrabold text-slate-600 flex items-center justify-center shrink-0 tabular-nums shadow-xs">
                      {idx + 1}
                    </span>

                    {showDevanagariChoice ? (
                      <div className="min-w-0">
                        <div className="font-devanagari text-2xl font-extrabold leading-snug break-words">
                          {opt.word.devanagari}
                        </div>
                        <div className="text-xs font-semibold text-slate-500 truncate">
                          {opt.word.phonetic}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center shrink-0 shadow-xs">
                          <WordVisual word={opt.word} size="sm" />
                        </span>
                        <div className="min-w-0">
                          <div className="font-display text-base sm:text-lg font-extrabold leading-snug break-words">
                            {opt.word.english}
                          </div>
                          {currentQuestion.kind === 'audio-match' && (
                            <div className="font-devanagari text-sm text-slate-500">
                              {opt.word.devanagari}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {showAsCorrect && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" aria-label="Correct" />
                  )}
                  {showAsWrong && (
                    <XCircle className="w-5 h-5 text-amber-600 shrink-0" aria-label="Try another" />
                  )}
                </motion.button>
              );
            })}
          </div>

          {/* Interactive Frog Companion Feedback & Advance Row */}
          <div className="space-y-3 pt-2">
            <FrogCompanionBanner
              mood={companionMood}
              mouthOpen={mouthOpen}
              reactionKey={reactionKey}
              message={
                companionMood === 'correct'
                  ? 'उत्तमम्! (Uttamam!)'
                  : companionMood === 'wrong'
                    ? 'Uh-un! Na-na-na-na!'
                    : companionMood === 'hopping'
                      ? 'Croak! Croak! Hopping to the next word!'
                      : 'Pick the matching Sanskrit answer and watch Manduka leap!'
              }
              subtext={
                companionMood === 'correct'
                  ? `${currentQuestion.target.devanagari} (${currentQuestion.target.phonetic}) = ${currentQuestion.target.english}. ${currentQuestion.target.funFact}`
                  : companionMood === 'wrong'
                    ? 'That pad was a different word — pick another one!'
                    : undefined
              }
            />

            {selectedWordId !== null && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 animate-pop">
                <button
                  type="button"
                  onClick={() =>
                    speakSanskrit(
                      currentQuestion.target.devanagari,
                      currentQuestion.target.phonetic,
                    )
                  }
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                  Hear {currentQuestion.target.devanagari}
                </button>

                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {questionIdx + 1 >= totalQuestions ? 'See Bonus Stars' : 'Next Question'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUMMARY PHASE */}
      {phase === 'SUMMARY' && (
        <div className="space-y-6 animate-pop">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
              <Trophy className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-amber-700">
                {challenge.displayDate} <span aria-hidden="true">·</span> Edition #{challenge.challengeNumber}
              </p>
              <h2 className="font-display text-3xl font-extrabold text-slate-900">
                Daily Challenge Complete!
              </h2>
              {lastRunReward ? (
                lastRunReward.wasFirstToday ? (
                  <p className="text-slate-600">
                    Amazing job! You earned{' '}
                    <strong className="text-amber-700">+{lastRunReward.totalStars} Bonus Stars</strong>{' '}
                    for completing today’s Sanskrit quiz.
                  </p>
                ) : (
                  <p className="text-slate-600">
                    Great extra practice! You already claimed today’s{' '}
                    <strong className="text-amber-700">
                      +{alreadyCompletedRecord?.bonusStarsEarned ?? 0} bonus stars
                    </strong>
                    —come back tomorrow for a brand-new reward!
                  </p>
                )
              ) : (
                <p className="text-slate-600">
                  Here is today’s completed challenge record and all 5 featured Sanskrit words.
                </p>
              )}
            </div>

            {/* Metrics Strip */}
            <div className="grid grid-cols-3 gap-4 border-y border-slate-100 py-5 max-w-lg mx-auto tabular-nums">
              <div>
                <div className="text-xs font-medium text-slate-500">Today’s Score</div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 mt-0.5">
                  {lastRunReward
                    ? `${correctCount}/${totalQuestions}`
                    : `${alreadyCompletedRecord?.score ?? 0}/${totalQuestions}`}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">Bonus Stars</div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold text-amber-600 mt-0.5">
                  +
                  {lastRunReward
                    ? lastRunReward.wasFirstToday
                      ? lastRunReward.totalStars
                      : alreadyCompletedRecord?.bonusStarsEarned ?? 0
                    : alreadyCompletedRecord?.bonusStarsEarned ?? 0}{' '}
                  ⭐
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500">
                  {lastRunReward ? 'Finish Time' : 'Daily Streak'}
                </div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold text-sky-700 mt-0.5 flex items-center justify-center gap-1">
                  {lastRunReward ? (
                    <>
                      <Clock className="w-5 h-5 text-sky-500" />
                      {elapsedSeconds}s
                    </>
                  ) : (
                    `${currentStreak}d`
                  )}
                </div>
              </div>
            </div>

            {/* Bonus Breakdown when earned */}
            {lastRunReward && lastRunReward.wasFirstToday && (
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-600 tabular-nums">
                <span>Completion: +{lastRunReward.baseStars} ⭐</span>
                {lastRunReward.perfectBonus > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-700">
                      Perfect 5/5 Bonus: +{lastRunReward.perfectBonus} ⭐
                    </span>
                  </>
                )}
                {lastRunReward.streakBonus > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-sky-700">Streak Bonus: +{lastRunReward.streakBonus} ⭐</span>
                  </>
                )}
              </div>
            )}

            {/* Save Score to Daily Leaderboard Form */}
            {lastRunReward && !submittedEntryId && (
              <form
                onSubmit={handlePostToLeaderboard}
                className="max-w-md mx-auto pt-3 space-y-3.5 text-left"
              >
                <div className="space-y-1">
                  <label
                    htmlFor="leaderboard-player-name"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Add your score to today’s Top 5 Daily Leaderboard
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="leaderboard-player-name"
                      type="text"
                      maxLength={24}
                      value={playerName}
                      onChange={(e) => setPlayerName(e.target.value)}
                      placeholder="Enter your explorer name..."
                      className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-500 focus:bg-white"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Save Score
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap" role="radiogroup" aria-label="Choose mascot avatar">
                  <span className="text-xs font-medium text-slate-500 mr-1">Avatar:</span>
                  {LEADERBOARD_AVATARS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        playPop();
                        setPlayerAvatar(emoji);
                      }}
                      aria-label={`Select ${emoji} avatar`}
                      aria-checked={playerAvatar === emoji}
                      role="radio"
                      className={`w-9 h-9 rounded-lg text-lg flex items-center justify-center border transition-colors cursor-pointer ${
                        playerAvatar === emoji
                          ? 'bg-amber-50 border-amber-500'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </form>
            )}

            {submittedEntryId && submittedRank !== null && (
              <p className="text-sm font-semibold text-emerald-700">
                Score saved! You placed <span className="tabular-nums">#{submittedRank}</span> on today’s leaderboard.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={startQuiz}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Practice Again
              </button>
              <button
                type="button"
                onClick={() => {
                  playPop();
                  onBackHome();
                }}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                Back to Arcade
              </button>
            </div>
          </div>

          {/* Daily Top 5 Leaderboard */}
          <DailyLeaderboard
            entries={topFive}
            displayDate={challenge.displayDate}
            challengeNumber={challenge.challengeNumber}
            highlightEntryId={submittedEntryId}
          />

          {/* Today's 5 Featured Words Review */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="font-display text-xl font-bold text-slate-900">
                Today’s 5 Sanskrit Words
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tap any speaker button to hear it again, or save it to your Wordbook learned list.
              </p>
            </div>

            <div className="divide-y divide-slate-100">
              {challenge.questions.map((q) => {
                const isLearned = progress.learnedWordIds.includes(q.target.id);
                return (
                  <div
                    key={q.target.id}
                    className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <WordVisual word={q.target} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="font-devanagari text-xl font-bold text-slate-900">
                            {q.target.devanagari}
                          </span>
                          <span className="text-xs font-semibold text-sky-700">
                            {q.target.phonetic}
                          </span>
                          <span className="text-sm font-bold text-slate-800">
                            — {q.target.english}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">
                          {q.target.category} <span aria-hidden="true">·</span>{' '}
                          <span className="font-devanagari">
                            {q.target.syllables.map((s) => s.dev).join(' + ')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => speakSanskrit(q.target.devanagari, q.target.phonetic)}
                        className="w-9 h-9 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 flex items-center justify-center transition-colors cursor-pointer"
                        aria-label={`Listen to ${q.target.english}`}
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playPop();
                          onToggleLearned(q.target.id);
                        }}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                          isLearned
                            ? 'text-emerald-700 bg-emerald-50'
                            : 'text-slate-600 bg-slate-100 hover:bg-slate-200'
                        }`}
                      >
                        {isLearned ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            Learned
                          </>
                        ) : (
                          <>
                            <Circle className="w-3.5 h-3.5 text-slate-400" />
                            Save Word
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
