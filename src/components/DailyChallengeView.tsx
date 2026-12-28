import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { QUESTION_STAGE_TRANSITION } from '../utils/motionTokens';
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
import { AudioSpeakerButton } from './AudioSpeakerButton';
import { DailyLeaderboard } from './DailyLeaderboard';
import { FrogWordTrack } from './FrogWordTrack';
import { WordVisual } from './WordVisual';
import { FrogCompanionBanner, type CompanionMood } from './FrogCompanionBanner';
import type { FrogFeedbackEmotion } from '../../shared/frogFeedbackEngine';
import { DeveloperEditTrigger } from './developer/DeveloperEditTrigger';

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
  const [companionEmotion, setCompanionEmotion] = useState<FrogFeedbackEmotion | undefined>(undefined);
  const [companionHeadline, setCompanionHeadline] = useState<string | null>(null);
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
    setCompanionEmotion(undefined);
    setCompanionHeadline(null);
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
        speakSanskrit(
          currentQuestion.target.devanagari,
          currentQuestion.target.phonetic,
          'sanskrit',
          undefined,
          `word:${currentQuestion.target.id}`,
        );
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
        // Speaks exact correct Sanskrit answer first, then randomized praise + happy frog croak
        const selection = speakCompanionFeedback(
          'correct',
          ({ mouthOpen: nextMouth }) => {
            setMouthOpen(nextMouth);
          },
          {
            correctAnswerText: option.word.devanagari,
            correctAnswerItemKey: `word:${option.word.id}`,
            context: 'learning',
          },
        );
        setCompanionEmotion(selection.emotion);
        setCompanionHeadline(selection.spokenLine);
        if (cleanFirstTry) {
          setCorrectCount((prev) => prev + 1);
        }
        setAnswersLog((prev) => [...prev, cleanFirstTry]);
      } else {
        // Gentle encouragement & another opportunity to answer!
        setTriedWrongIds((prev) => (prev.includes(option.word.id) ? prev : [...prev, option.word.id]));
        setCompanionMood('wrong');
        setReactionKey((k) => k + 1);
        const selection = speakCompanionFeedback(
          'wrong',
          ({ mouthOpen: nextMouth }) => {
            setMouthOpen(nextMouth);
          },
          { context: 'learning' },
        );
        setCompanionEmotion(selection.emotion);
        setCompanionHeadline(selection.spokenLine);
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
      setCompanionEmotion(undefined);
      setCompanionHeadline(null);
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
    <section className="space-y-4 sm:space-y-6 max-w-3xl mx-auto">
      {/* Compact Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              playPop();
              onBackHome();
            }}
            className="arcade-press glass-control inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-100 rounded-xl cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Games
          </button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-extrabold leading-relaxed">
              <span lang="sa" className="sf-sanskrit-title">
                दैनिकम् आह्वानम्
              </span>
            </h1>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Daily Challenge
            </p>
          </div>
        </div>

        <div className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400">
            <Flame className="w-4 h-4 text-orange-500" />
            {currentStreak}d streak
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
            ·
          </span>
          <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
            {progress.stars}
          </span>
        </div>
      </div>

      {/* INTRO PHASE */}
      {phase === 'INTRO' && (
        <div className="space-y-4 sm:space-y-6">
          <div className="glass-panel rounded-2xl sm:rounded-[28px] p-4 sm:p-7 space-y-5">
            <div className="space-y-1.5">
              <p className="text-xs sm:text-sm font-bold text-orange-700 dark:text-orange-400 flex items-center gap-1.5 flex-wrap">
                <Calendar className="w-4 h-4 shrink-0" />
                <span>{challenge.displayDate}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">#{challenge.challengeNumber}</span>
                <span aria-hidden="true">·</span>
                <span>5 Questions</span>
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white text-balance">
                {isAlreadyDoneToday
                  ? 'You completed today’s Sanskrit challenge!'
                  : 'Take today’s 5-word Sanskrit quiz for bonus stars.'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
                Every day at midnight, ShabdaFun picks 5 fresh words from{' '}
                <span className="font-devanagari font-semibold text-slate-800 dark:text-slate-100">संस्कृत चित्रपदकोशः</span>{' '}
                mixing meaning matches, listening clues, and Devanagari reading.
              </p>
            </div>

            {/* Bonus Stars & Chapters Info Row */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 py-3.5 border-y border-orange-100 dark:border-white/10">
              <div>
                <div className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">Reward</div>
                <div className="font-display text-base sm:text-xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                  +3–8 ⭐
                </div>
                <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5">+3 perfect score bonus</p>
              </div>

              <div>
                <div className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">Streak</div>
                <div className="font-display text-base sm:text-xl font-extrabold text-[#1D4ED8] dark:text-[#60A5FA] tabular-nums mt-0.5">
                  +2 ⭐
                </div>
                <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5">2+ days in a row</p>
              </div>

              <div>
                <div className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">Chapters</div>
                <div className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 mt-0.5 leading-snug line-clamp-2">
                  {featuredChapters.slice(0, 2).join(', ')}
                  {featuredChapters.length > 2 ? ` +${featuredChapters.length - 2}` : ''}
                </div>
              </div>
            </div>

            {isAlreadyDoneToday && alreadyCompletedRecord && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/35 rounded-xl p-3 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    Score: {alreadyCompletedRecord.score}/{alreadyCompletedRecord.total} · +
                    {alreadyCompletedRecord.bonusStarsEarned} ⭐ Claimed
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={startQuiz}
                className="arcade-press bevel-highlight min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-b from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white text-sm font-extrabold rounded-xl shadow-[0_4px_0_#C2410C] transition-all cursor-pointer whitespace-nowrap"
              >
                {isAlreadyDoneToday ? (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    Practice Again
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
                  className="arcade-press min-h-[46px] px-5 py-2.5 bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#28334A] text-slate-800 dark:text-slate-100 text-sm font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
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
        <div className="glass-panel rounded-2xl sm:rounded-[28px] p-3.5 sm:p-6 space-y-4 sm:space-y-5">
          {/* Quiz HUD */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="truncate">
                Q{questionIdx + 1}/{totalQuestions} <span aria-hidden="true">·</span>{' '}
                {currentQuestion.topicLabel}
              </span>
              <span className="shrink-0">
                Score: <strong className="text-slate-900 dark:text-white">{correctCount}</strong>/{totalQuestions}{' '}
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
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={QUESTION_STAGE_TRANSITION}
            className="py-2 sm:py-4 text-center space-y-2.5 sm:space-y-3"
          >
            <p className="text-xs sm:text-sm font-bold text-[#1D4ED8] dark:text-[#60A5FA]">{currentQuestion.promptLabel}</p>

            {currentQuestion.kind === 'sanskrit-to-english' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-center gap-2.5">
                  <span className="font-devanagari text-3xl sm:text-5xl font-extrabold text-slate-900 dark:text-white">
                    {currentQuestion.target.devanagari}
                  </span>
                  <AudioSpeakerButton
                    text={currentQuestion.target.devanagari}
                    phoneticHint={currentQuestion.target.phonetic}
                    audioItemKey={`word:${currentQuestion.target.id}`}
                    size="md"
                    variant="sky"
                    ariaLabel={`Hear Sanskrit pronunciation of ${currentQuestion.target.devanagari}`}
                  />
                  <DeveloperEditTrigger
                    size="xs"
                    target={{
                      itemKey: `word:${currentQuestion.target.id}`,
                      sectionLabel: 'Daily Challenge',
                      topicLabel: currentQuestion.topicLabel,
                      itemLabel: `${currentQuestion.target.devanagari} (${currentQuestion.target.english})`,
                      sanskritText: currentQuestion.target.devanagari,
                      phoneticHint: currentQuestion.target.phonetic,
                      defaultEmoji: currentQuestion.target.emoji,
                    }}
                  />
                </div>
                <p className="text-sm sm:text-base font-semibold text-slate-500 dark:text-slate-300">
                  {currentQuestion.target.phonetic}{' '}
                  <span className="text-slate-400 font-normal">({currentQuestion.target.iast})</span>
                </p>
              </div>
            )}

            {currentQuestion.kind === 'script-only' && (
              <div className="space-y-1.5">
                <div className="font-devanagari text-3xl sm:text-5xl font-extrabold text-slate-900 dark:text-white">
                  {currentQuestion.target.devanagari}
                </div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Script-reading challenge — sound guide reveals after you pick!
                </p>
              </div>
            )}

            {currentQuestion.kind === 'english-to-sanskrit' && (
              <div className="space-y-1 flex flex-col items-center">
                <WordVisual word={currentQuestion.target} size="lg" />
                <div className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
                  {currentQuestion.target.english}
                </div>
              </div>
            )}

            {currentQuestion.kind === 'audio-match' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-center gap-2">
                  <AudioSpeakerButton
                    text={currentQuestion.target.devanagari}
                    phoneticHint={currentQuestion.target.phonetic}
                    audioItemKey={`word:${currentQuestion.target.id}`}
                    size="lg"
                    variant="solid-sky"
                    label="Play Sanskrit Word Again"
                    ariaLabel="Play Sanskrit audio word again"
                    className="px-5 py-3"
                  />
                  <DeveloperEditTrigger
                    size="sm"
                    target={{
                      itemKey: `word:${currentQuestion.target.id}`,
                      sectionLabel: 'Daily Challenge',
                      topicLabel: currentQuestion.topicLabel,
                      itemLabel: `${currentQuestion.target.devanagari} (${currentQuestion.target.english})`,
                      sanskritText: currentQuestion.target.devanagari,
                      phoneticHint: currentQuestion.target.phonetic,
                      defaultEmoji: currentQuestion.target.emoji,
                    }}
                  />
                </div>
                <div>
                  {revealAudioHint || selectedWordId ? (
                    <p className="text-sm sm:text-base font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                      Sound clue: {currentQuestion.target.phonetic}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        playPop();
                        setRevealAudioHint(true);
                      }}
                      className="min-h-[36px] text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] underline underline-offset-2 cursor-pointer"
                    >
                      Can’t hear audio? Show phonetic sound clue
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.div>

          {/* 4 Tactile 3D Answer Choice Tiles — 2 Columns on Mobile & Desktop */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
            {currentQuestion.options.map((opt, idx) => {
              const isSolved = selectedWordId !== null;
              const isTriedWrong = triedWrongIds.includes(opt.word.id);
              const showAsCorrect = isSolved && opt.isCorrect;
              const showAsWrong = isTriedWrong;
              const isInteractive = !isSolved && !isTriedWrong;

              let stateClasses =
                'bevel-highlight bg-gradient-to-b from-white to-blue-50/60 dark:from-[#212A3E] dark:to-[#18253C] hover:from-blue-50/75 hover:to-blue-100/50 dark:hover:from-[#26324A] dark:hover:to-[#1D2D48] border-blue-200 dark:border-blue-500/35 hover:border-blue-400 text-slate-900 dark:text-white shadow-[0_4px_0_#93C5FD,0_8px_14px_-8px_rgba(29,78,216,0.16)] dark:shadow-[0_4px_0_#1E3A8A] hover:shadow-[0_6px_0_#1D4ED8] active:shadow-[0_2px_0_#1D4ED8]';
              if (showAsCorrect) {
                stateClasses =
                  'bevel-highlight bg-gradient-to-b from-emerald-50 to-emerald-100/80 dark:from-emerald-950/70 dark:to-emerald-900/60 border-emerald-500 text-emerald-950 dark:text-emerald-100 shadow-[0_4px_0_#059669] ring-2 sm:ring-4 ring-emerald-300/70';
              } else if (showAsWrong) {
                stateClasses =
                  'bg-rose-50/80 dark:bg-rose-950/35 border-rose-300 dark:border-rose-500/40 text-slate-500 dark:text-slate-400 opacity-80 shadow-[0_2px_0_#E11D48]';
              } else if (isSolved) {
                stateClasses =
                  'bg-slate-50/60 dark:bg-[#141B29] border-slate-200 dark:border-slate-700/70 text-slate-400 dark:text-slate-500 shadow-[0_2px_0_#CBD5E1] dark:shadow-[0_2px_0_#0F172A]';
              }

              const showDevanagariChoice = currentQuestion.kind === 'english-to-sanskrit';

              return (
                <motion.button
                  key={opt.word.id}
                  type="button"
                  disabled={isSolved || isTriedWrong}
                  onClick={() => handleSelectOption(opt)}
                  whileHover={isInteractive ? { y: -3, scale: 1.01 } : undefined}
                  whileTap={isInteractive ? { y: 2, scale: 0.98 } : undefined}
                  transition={MINI_TILE_SPRING}
                  className={`min-h-[68px] sm:min-h-[76px] p-2.5 sm:p-4 rounded-2xl sm:rounded-[20px] border-2 text-left transition-shadow flex items-center justify-between gap-2 will-change-transform ${stateClasses} ${
                    isInteractive ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <span className="hidden sm:flex w-7 h-7 rounded-lg bg-white dark:bg-[#182030] border-2 border-slate-200 dark:border-slate-700 text-xs font-extrabold text-slate-600 dark:text-slate-300 items-center justify-center shrink-0 tabular-nums shadow-xs">
                      {idx + 1}
                    </span>

                    {showDevanagariChoice ? (
                      <div className="min-w-0">
                        <div className="font-devanagari text-lg sm:text-2xl font-extrabold leading-snug break-words">
                          {opt.word.devanagari}
                        </div>
                        <div className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                          {opt.word.phonetic}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        <span className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-white dark:bg-[#182030] border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0 shadow-xs">
                          <WordVisual word={opt.word} size="xs" />
                        </span>
                        <div className="min-w-0">
                          <div className="font-display text-xs sm:text-base font-extrabold leading-snug break-words">
                            {opt.word.english}
                          </div>
                          {currentQuestion.kind === 'audio-match' && (
                            <div className="font-devanagari text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">
                              {opt.word.devanagari}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {showAsCorrect && (
                    <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-label="Correct" />
                  )}
                  {showAsWrong && (
                    <XCircle className="w-4 h-4 sm:w-5 sm:h-5 text-rose-500 dark:text-rose-400 shrink-0" aria-label="Try another" />
                  )}
                </motion.button>
              );
            })}
          </div>

          {/* Interactive Frog Companion Feedback & Advance Row */}
          <div className="space-y-2.5 pt-1">
            <FrogCompanionBanner
              mood={companionMood}
              emotion={companionEmotion}
              mouthOpen={mouthOpen}
              reactionKey={reactionKey}
              message={
                companionMood === 'correct'
                  ? companionHeadline || `${currentQuestion.target.devanagari}। उत्तमम्!`
                  : companionMood === 'wrong'
                    ? companionHeadline || 'पुनः प्रयत्नं करोतु!'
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
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 animate-pop">
                <AudioSpeakerButton
                  text={currentQuestion.target.devanagari}
                  phoneticHint={currentQuestion.target.phonetic}
                  audioItemKey={`word:${currentQuestion.target.id}`}
                  size="md"
                  variant="sky"
                  label={`Hear ${currentQuestion.target.devanagari}`}
                  ariaLabel={`Listen to ${currentQuestion.target.devanagari}`}
                />

                <button
                  type="button"
                  onClick={handleNext}
                  className="arcade-press bevel-highlight flex-1 sm:flex-initial min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-b from-[#1D4ED8] to-[#1E40AF] hover:from-[#1E40AF] hover:to-[#1E3A8A] text-white text-sm font-extrabold rounded-xl shadow-[0_3px_0_#1E3A8A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
          <div className="bevel-highlight bg-gradient-to-b from-amber-50/70 via-white to-orange-50/35 dark:from-[#261D12] dark:via-[#182030] dark:to-[#182030] border-2 border-amber-300 dark:border-amber-500/40 rounded-2xl sm:rounded-[28px] p-6 sm:p-10 text-center shadow-[0_5px_0_#D97706] space-y-6">
            <div className="bevel-highlight w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-950/60 border-2 border-amber-200 dark:border-amber-500/35 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <Trophy className="w-8 h-8" />
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-bold text-orange-700 dark:text-orange-400">
                {challenge.displayDate} <span aria-hidden="true">·</span> Edition #{challenge.challengeNumber}
              </p>
              <h2 className="font-display text-3xl font-extrabold text-slate-900 dark:text-white">
                Daily Challenge Complete!
              </h2>
              {lastRunReward ? (
                lastRunReward.wasFirstToday ? (
                  <p className="text-slate-600 dark:text-slate-300">
                    Amazing job! You earned{' '}
                    <strong className="text-amber-700 dark:text-amber-300">+{lastRunReward.totalStars} Bonus Stars</strong>{' '}
                    for completing today’s Sanskrit quiz.
                  </p>
                ) : (
                  <p className="text-slate-600 dark:text-slate-300">
                    Great extra practice! You already claimed today’s{' '}
                    <strong className="text-amber-700 dark:text-amber-300">
                      +{alreadyCompletedRecord?.bonusStarsEarned ?? 0} bonus stars
                    </strong>
                    —come back tomorrow for a brand-new reward!
                  </p>
                )
              ) : (
                <p className="text-slate-600 dark:text-slate-300">
                  Here is today’s completed challenge record and all 5 featured Sanskrit words.
                </p>
              )}
            </div>

            {/* Metrics Strip */}
            <div className="grid grid-cols-3 gap-4 border-y border-slate-100 dark:border-white/10 py-5 max-w-lg mx-auto tabular-nums">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Today’s Score</div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {lastRunReward
                    ? `${correctCount}/${totalQuestions}`
                    : `${alreadyCompletedRecord?.score ?? 0}/${totalQuestions}`}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Bonus Stars</div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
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
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {lastRunReward ? 'Finish Time' : 'Daily Streak'}
                </div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#1D4ED8] dark:text-[#60A5FA] mt-0.5 flex items-center justify-center gap-1">
                  {lastRunReward ? (
                    <>
                      <Clock className="w-5 h-5 text-[#1D4ED8] dark:text-[#60A5FA]" />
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
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                <span>Completion: +{lastRunReward.baseStars} ⭐</span>
                {lastRunReward.perfectBonus > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-700 dark:text-emerald-400">
                      Perfect 5/5 Bonus: +{lastRunReward.perfectBonus} ⭐
                    </span>
                  </>
                )}
                {lastRunReward.streakBonus > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#1D4ED8] dark:text-[#60A5FA]">Streak Bonus: +{lastRunReward.streakBonus} ⭐</span>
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
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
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
                      className="flex-1 min-h-[42px] px-3.5 py-2.5 bg-slate-50 dark:bg-[#212A3E] border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:bg-white dark:focus:bg-[#212A3E]"
                    />
                    <button
                      type="submit"
                      className="arcade-press min-h-[42px] px-4 py-2.5 bg-gradient-to-b from-[#1D4ED8] to-[#1E40AF] hover:from-[#1E40AF] hover:to-[#1E3A8A] text-white text-sm font-extrabold rounded-xl shadow-[0_3px_0_#1E3A8A] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Save Score
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap" role="radiogroup" aria-label="Choose mascot avatar">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">Avatar:</span>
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
                          ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-500'
                          : 'bg-white dark:bg-[#212A3E] border-slate-200 dark:border-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </form>
            )}

            {submittedEntryId && submittedRank !== null && (
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                Score saved! You placed <span className="tabular-nums">#{submittedRank}</span> on today’s leaderboard.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={startQuiz}
                className="arcade-press bevel-highlight min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-b from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white text-sm font-extrabold rounded-xl shadow-[0_3px_0_#C2410C] transition-colors cursor-pointer whitespace-nowrap"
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
                className="arcade-press min-h-[44px] px-5 py-2.5 bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#2A364F] text-slate-800 dark:text-slate-100 text-sm font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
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
          <div className="bevel-highlight bg-white dark:bg-[#182030] border-2 border-slate-200 dark:border-slate-700/80 rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Today’s 5 Sanskrit Words
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tap any speaker button to hear it again, or save it to your Wordbook learned list.
              </p>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-white/10">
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
                          <span className="font-devanagari text-xl font-bold text-slate-900 dark:text-white">
                            {q.target.devanagari}
                          </span>
                          <span className="text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                            {q.target.phonetic}
                          </span>
                          <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                            — {q.target.english}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {q.target.category} <span aria-hidden="true">·</span>{' '}
                          <span className="font-devanagari">
                            {q.target.syllables.map((s) => s.dev).join(' + ')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <DeveloperEditTrigger
                        size="xs"
                        target={{
                          itemKey: `word:${q.target.id}`,
                          sectionLabel: 'Daily Challenge',
                          topicLabel: q.target.category,
                          itemLabel: `${q.target.devanagari} (${q.target.english})`,
                          sanskritText: q.target.devanagari,
                          phoneticHint: q.target.phonetic,
                          defaultEmoji: q.target.emoji,
                        }}
                      />
                      <AudioSpeakerButton
                        text={q.target.devanagari}
                        phoneticHint={q.target.phonetic}
                        audioItemKey={`word:${q.target.id}`}
                        size="sm"
                        variant="sky"
                        ariaLabel={`Listen to ${q.target.english} (${q.target.devanagari})`}
                        className="w-9 h-9 p-0"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          playPop();
                          onToggleLearned(q.target.id);
                        }}
                        className={`arcade-press inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                          isLearned
                            ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50'
                            : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#2A364F]'
                        }`}
                      >
                        {isLearned ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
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
