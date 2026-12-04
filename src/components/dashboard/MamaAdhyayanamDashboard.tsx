import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  CloudOff,
  Play,
  RefreshCw,
  Settings,
  Star,
  Swords,
  TrendingUp,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { createSeedAbhyasaExercises } from '../../../shared/abhyasaSeedData';
import type { AbhyasaExercise, AbhyasaTopicId } from '../../../shared/abhyasaTypes';
import {
  AGE_GROUP_LABELS,
  SANSKRIT_BADGE_CATALOG,
  type ExerciseAttemptRecord,
} from '../../../shared/learnerTypes';
import { useLearnerAuth } from '../../contexts/LearnerAuthContext';
import { fetchLearnerAttempts, flushOfflineAttemptQueue } from '../../services/learnerCloudService';
import { MandukaFrog } from '../MandukaFrog';
import { playPop } from '../../utils/sound';

const AVATAR_EMBLEMS = ['🐸', '🪷', '☀️', '🦚', '🐘', '🌙', '⭐', '📚'];

interface MamaAdhyayanamDashboardProps {
  onOpenExercise: (exerciseId: AbhyasaTopicId) => void;
  onOpenLeaderboard: () => void;
  onOpenArcadePassport: () => void;
}

export const MamaAdhyayanamDashboard: React.FC<MamaAdhyayanamDashboardProps> = ({
  onOpenExercise,
  onOpenLeaderboard,
  onOpenArcadePassport,
}) => {
  const {
    firebaseUser,
    profile,
    profileLoading,
    attempts,
    rewards,
    pendingSyncCount,
    openAuthModal,
    refreshLearnerData,
    setProfileDirect,
  } = useLearnerAuth();

  const [exercises, setExercises] = useState<AbhyasaExercise[]>(() => createSeedAbhyasaExercises());
  const [sectionFilter, setSectionFilter] = useState<'all' | 1 | 2 | 3 | 4>('all');
  const [extraAttempts, setExtraAttempts] = useState<ExerciseAttemptRecord[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [syncingOffline, setSyncingOffline] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetch('/api/abhyasa/exercises')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { exercises?: AbhyasaExercise[] } | null) => {
        if (mounted && data?.exercises && data.exercises.length > 0) {
          setExercises(data.exercises);
        }
      })
      .catch(() => {
        // Seed fallback already loaded
      });
    return () => {
      mounted = false;
    };
  }, []);

  const allAttempts = useMemo(() => {
    const map = new Map<string, ExerciseAttemptRecord>();
    for (const a of [...attempts, ...extraAttempts]) {
      map.set(a.attemptId, a);
    }
    return Array.from(map.values()).sort((a, b) => b.startedAtIso.localeCompare(a.startedAtIso));
  }, [attempts, extraAttempts]);

  const completedAttempts = useMemo(
    () => allAttempts.filter((a) => a.status === 'completed'),
    [allAttempts],
  );

  const inProgressAttempts = useMemo(
    () => allAttempts.filter((a) => a.status === 'in_progress' && a.mode === 'practice'),
    [allAttempts],
  );

  // Compute per-exercise attempt progression & improvement analytics
  const perExerciseAnalytics = useMemo(() => {
    return exercises.map((ex) => {
      const isPublished = ex.status === 'published';
      const exCompleted = isPublished
        ? completedAttempts
            .filter((a) => a.exerciseId === ex.id)
            .sort((a, b) => a.attemptNumber - b.attemptNumber)
        : [];
      const inProg = isPublished ? inProgressAttempts.find((a) => a.exerciseId === ex.id) : undefined;
      const summary = isPublished ? profile?.exerciseSummaries?.[ex.id] : undefined;

      const totalQ = ex.questions.length || ex.targetQuestionCount || 25;
      const bestScore = Math.min(
        totalQ,
        summary?.bestScore ?? Math.max(0, ...exCompleted.map((a) => a.score)),
      );
      const latestScore = Math.min(
        totalQ,
        summary?.latestScore ??
          (exCompleted.length > 0 ? exCompleted[exCompleted.length - 1].score : 0),
      );
      const attemptsCount = summary?.attemptsCount ?? exCompleted.length;
      const bestAccuracy =
        summary?.bestAccuracy ??
        (exCompleted.length > 0 ? Math.max(...exCompleted.map((a) => a.accuracy)) : 0);

      const firstScore = exCompleted.length >= 2 ? exCompleted[0].score : null;
      const improvementDelta =
        firstScore !== null ? exCompleted[exCompleted.length - 1].score - firstScore : null;

      const status: 'not_started' | 'in_progress' | 'completed' = inProg
        ? 'in_progress'
        : attemptsCount > 0
          ? 'completed'
          : 'not_started';

      const progressPct = !isPublished
        ? 0
        : status === 'in_progress' && inProg
          ? Math.min(100, Math.round((inProg.answeredCount / totalQ) * 100))
          : status === 'completed'
            ? Math.min(100, Math.round((bestScore / totalQ) * 100))
            : 0;

      return {
        exercise: ex,
        status,
        bestScore,
        latestScore,
        bestAccuracy,
        attemptsCount,
        totalQ,
        progressPct,
        inProg,
        attemptHistory: exCompleted,
        improvementDelta,
      };
    });
  }, [exercises, completedAttempts, inProgressAttempts, profile]);

  const strongestTopics = useMemo(
    () =>
      perExerciseAnalytics
        .filter((item) => item.exercise.status === 'published' && item.status === 'completed')
        .sort((a, b) => b.bestAccuracy - a.bestAccuracy || b.bestScore - a.bestScore)
        .slice(0, 3),
    [perExerciseAnalytics],
  );

  const revisionTopics = useMemo(
    () =>
      perExerciseAnalytics
        .filter(
          (item) =>
            item.exercise.status === 'published' &&
            (item.status === 'in_progress' ||
              (item.status === 'completed' && item.bestAccuracy < 85)),
        )
        .sort((a, b) => a.bestAccuracy - b.bestAccuracy)
        .slice(0, 3),
    [perExerciseAnalytics],
  );

  const handleManualSync = async () => {
    if (!profile) return;
    setSyncingOffline(true);
    try {
      const res = await flushOfflineAttemptQueue(profile);
      if (res.syncedCount > 0) {
        setProfileDirect(res.updatedProfile);
        await refreshLearnerData();
      }
    } finally {
      setSyncingOffline(false);
    }
  };

  const handleLoadMoreHistory = async () => {
    if (!profile) return;
    setLoadingMore(true);
    try {
      const res = await fetchLearnerAttempts(profile.uid, 80);
      setExtraAttempts(res.attempts);
    } finally {
      setLoadingMore(false);
    }
  };

  if (profileLoading) {
    return (
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-3xl p-10 text-center space-y-3">
        <div className="w-14 h-14 rounded-2xl bg-sky-50 dark:bg-sky-500/15 mx-auto flex items-center justify-center">
          <MandukaFrog pose="jumping" className="w-12 h-10" />
        </div>
        <p className="text-sm font-bold text-slate-700 dark:text-zinc-200">
          Loading your मम अध्ययनम् progress...
        </p>
      </div>
    );
  }

  // Signed-Out Gate
  if (!firebaseUser || !profile) {
    return (
      <div className="max-w-3xl mx-auto bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/12 rounded-3xl p-8 sm:p-10 text-center space-y-6 shadow-sm">
        <div className="w-20 h-20 rounded-3xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 mx-auto flex items-center justify-center">
          <MandukaFrog pose="happy" className="w-16 h-14" />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#007AFF] dark:text-[#0A84FF]">
            Personal Sanskrit Learning Dashboard
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
            मम अध्ययनम् — My Sanskrit Study
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-zinc-400 max-w-xl mx-auto leading-relaxed">
            Sign in or create a child-safe learner account to permanently store every अभ्यासः score, track attempt-by-attempt improvement, resume unfinished exercises on any device, and unlock Sanskrit achievement badges.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-2xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-sm font-extrabold shadow-[0_4px_0_#0051A8] cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            Sign In / Create Account
          </button>
          <button
            type="button"
            onClick={onOpenArcadePassport}
            className="inline-flex items-center gap-2 min-h-[48px] px-5 py-3 rounded-2xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 text-sm font-bold cursor-pointer"
          >
            <Trophy className="w-4 h-4" />
            View Local Arcade Passport
          </button>
        </div>
      </div>
    );
  }

  const avatarEmblem = AVATAR_EMBLEMS[profile.avatarSeed % AVATAR_EMBLEMS.length] ?? '🐸';
  const ageMeta = AGE_GROUP_LABELS[profile.ageGroup];
  const nextRecommended = perExerciseAnalytics.find(
    (e) => e.exercise.status === 'published' && e.status !== 'completed',
  )?.exercise;
  const continueItem = inProgressAttempts[0]
    ? { kind: 'resume' as const, attempt: inProgressAttempts[0] }
    : nextRecommended
      ? {
          kind: 'recommended' as const,
          exerciseId: nextRecommended.id,
          title: nextRecommended.titleDevanagari,
        }
      : null;

  return (
    <div className="space-y-8">
      {/* Top Learner Profile Hero Card */}
      <section className="bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-3xl bg-gradient-to-br from-sky-100 to-indigo-100 dark:from-sky-500/20 dark:to-indigo-500/20 border-2 border-sky-200 dark:border-sky-500/35 flex items-center justify-center text-3xl sm:text-4xl shrink-0">
              {avatarEmblem}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#007AFF] dark:text-[#0A84FF]">
                <span className="font-devanagari">मम अध्ययनम्</span>
                <span aria-hidden="true">·</span>
                <span>{ageMeta.label} ({ageMeta.sanskrit})</span>
                <span aria-hidden="true">·</span>
                <span>{profile.leaderboardOptIn ? 'Leaderboard On' : 'Private Mode'}</span>
              </div>
              <h1 className="font-devanagari font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                {profile.nickname}
              </h1>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Member since {new Date(profile.createdAtIso).toLocaleDateString()} · Last activity{' '}
                {new Date(profile.lastActivityAtIso).toLocaleDateString()}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                playPop();
                onOpenLeaderboard();
              }}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-extrabold shadow-[0_3px_0_#B45309] cursor-pointer"
            >
              <Trophy className="w-4 h-4" />
              Leaderboard &amp; Challenges
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('settings')}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-bold cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              Account &amp; Privacy
            </button>
          </div>
        </div>

        {/* Pending Offline Sync Notice (only shown if items queued) */}
        {pendingSyncCount > 0 && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-amber-900 dark:text-amber-200">
            <span className="inline-flex items-center gap-2">
              <CloudOff className="w-4 h-4" />
              {pendingSyncCount} offline exercise result(s) waiting to sync to the cloud.
            </span>
            <button
              type="button"
              disabled={syncingOffline}
              onClick={() => void handleManualSync()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingOffline ? 'animate-spin' : ''}`} />
              Sync Now
            </button>
          </div>
        )}

        {/* 5 Core Metric 3D Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 tabular-nums">
          <div className="rounded-2xl bg-sky-50/75 dark:bg-sky-500/10 border-2 border-sky-200/80 dark:border-sky-500/25 p-4 shadow-[0_4px_0_rgba(0,122,255,0.18)]">
            <div className="text-xs font-bold text-sky-700 dark:text-sky-300">Exercises Done</div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
              {profile.totalExercisesCompleted}
            </div>
          </div>

          <div className="rounded-2xl bg-indigo-50/75 dark:bg-indigo-500/10 border-2 border-indigo-200/80 dark:border-indigo-500/25 p-4 shadow-[0_4px_0_rgba(99,102,241,0.18)]">
            <div className="text-xs font-bold text-indigo-700 dark:text-indigo-300">Questions Answered</div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
              {profile.totalQuestionsAttempted}
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 mt-0.5">
              {profile.totalCorrectAnswers} ✓ · {profile.totalIncorrectAnswers} ✗
            </div>
          </div>

          <div className="rounded-2xl bg-emerald-50/75 dark:bg-emerald-500/10 border-2 border-emerald-200/80 dark:border-emerald-500/25 p-4 shadow-[0_4px_0_rgba(16,185,129,0.18)]">
            <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Overall Accuracy</div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-1">
              {profile.overallAccuracy}%
            </div>
          </div>

          <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-500/10 border-2 border-amber-200/80 dark:border-amber-500/25 p-4 shadow-[0_4px_0_rgba(245,158,11,0.2)]">
            <div className="text-xs font-bold text-amber-700 dark:text-amber-300">Total Stars</div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400 mt-1 flex items-center gap-1.5">
              {profile.totalStars} <Star className="w-5 h-5 fill-amber-400 text-amber-500" />
            </div>
          </div>

          <div className="col-span-2 sm:col-span-1 rounded-2xl bg-violet-50/75 dark:bg-violet-500/10 border-2 border-violet-200/80 dark:border-violet-500/25 p-4 shadow-[0_4px_0_rgba(139,92,246,0.18)]">
            <div className="text-xs font-bold text-violet-700 dark:text-violet-300">Verified Points</div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-violet-700 dark:text-violet-300 mt-1">
              {profile.totalPoints}
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 mt-0.5">
              Practice {profile.practicePoints} · Challenge {profile.challengePoints}
            </div>
          </div>
        </div>

        {/* Continue Learning Strip */}
        {continueItem && (
          <div className="rounded-2xl bg-gradient-to-r from-sky-50 via-white to-emerald-50/80 dark:from-sky-500/10 dark:via-zinc-900 dark:to-emerald-500/10 border border-sky-200/80 dark:border-sky-500/25 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#007AFF] text-white flex items-center justify-center shrink-0">
                <BookOpenCheck className="w-6 h-6" />
              </div>
              <div>
                <div className="text-xs font-bold text-[#007AFF] dark:text-[#0A84FF]">
                  {continueItem.kind === 'resume'
                    ? `Resume Unfinished Exercise · Q${continueItem.attempt.answeredCount + 1} / ${continueItem.attempt.totalQuestions}`
                    : 'Recommended Next Exercise'}
                </div>
                <div className="font-devanagari text-lg font-extrabold text-slate-900 dark:text-white">
                  {continueItem.kind === 'resume'
                    ? continueItem.attempt.exerciseTitle
                    : continueItem.title}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                playPop();
                onOpenExercise(
                  continueItem.kind === 'resume'
                    ? continueItem.attempt.exerciseId
                    : continueItem.exerciseId,
                );
              }}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-sm font-extrabold cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Continue Learning
            </button>
          </div>
        )}
      </section>

      {/* All अभ्यासाः Individual 3D Progress Cards across 4 Sections */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              All अभ्यासाः — Individual Progress
            </h2>
            <p className="text-sm text-slate-600 dark:text-zinc-400">
              Best score, latest score, attempt history, and instant resume across all 4 sections.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all' as const, label: 'All' },
                { id: 1 as const, label: 'Sec 1' },
                { id: 2 as const, label: 'Sec 2' },
                { id: 3 as const, label: 'Sec 3' },
                { id: 4 as const, label: 'Sec 4' },
              ] as const
            ).map((tab) => (
              <button
                key={String(tab.id)}
                type="button"
                onClick={() => {
                  playPop();
                  setSectionFilter(tab.id);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                  sectionFilter === tab.id
                    ? 'bg-[#007AFF] text-white border-[#007AFF]'
                    : 'bg-white dark:bg-[#1C1C1E] border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {perExerciseAnalytics
            .filter((item) => sectionFilter === 'all' || item.exercise.section === sectionFilter)
            .map((item) => {
            const { exercise: ex, status, bestScore, latestScore, attemptsCount, totalQ, progressPct, attemptHistory, improvementDelta } = item;
            const isPublished = ex.status === 'published';
            return (
              <motion.div
                key={ex.id}
                whileHover={{ y: -3 }}
                transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                className="bg-white dark:bg-[#1C1C1E] border-2 border-slate-200/90 dark:border-white/10 rounded-3xl p-5 shadow-[0_5px_0_rgba(15,23,42,0.06)] dark:shadow-[0_5px_0_rgba(0,0,0,0.35)] flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                      अभ्यासः {ex.code}
                    </span>
                    <span
                      className={`text-xs font-bold ${
                        !isPublished
                          ? 'text-amber-600 dark:text-amber-400'
                          : status === 'completed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : status === 'in_progress'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-400 dark:text-zinc-500'
                      }`}
                    >
                      {!isPublished
                        ? 'Draft · Not Scored'
                        : status === 'completed'
                          ? 'Completed'
                          : status === 'in_progress'
                            ? 'In Progress'
                            : 'Not Started'}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-devanagari text-xl font-extrabold text-slate-900 dark:text-white">
                      {ex.titleDevanagari}
                    </h3>
                    <p className="text-xs font-semibold text-slate-500 dark:text-zinc-400 mt-0.5">
                      {ex.titleEnglish}
                    </p>
                  </div>

                  {/* Score Metrics Row */}
                  <div className="grid grid-cols-3 gap-2 text-center tabular-nums pt-1">
                    <div className="rounded-xl bg-slate-50 dark:bg-zinc-900/90 p-2">
                      <div className="text-[10px] font-bold text-slate-500 dark:text-zinc-400">Best</div>
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {attemptsCount > 0 ? `${bestScore}/${totalQ}` : '—'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-zinc-900/90 p-2">
                      <div className="text-[10px] font-bold text-slate-500 dark:text-zinc-400">Latest</div>
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {attemptsCount > 0 ? `${latestScore}/${totalQ}` : '—'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-zinc-900/90 p-2">
                      <div className="text-[10px] font-bold text-slate-500 dark:text-zinc-400">Attempts</div>
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {attemptsCount}
                      </div>
                    </div>
                  </div>

                  {/* Visual Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-zinc-400 tabular-nums">
                      <span>Progress</span>
                      <span>{progressPct}%</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#007AFF] to-emerald-500 transition-all"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Attempt-by-Attempt Improvement Preview */}
                  {attemptHistory.length > 0 && (
                    <div className="pt-1 text-[11px] text-slate-600 dark:text-zinc-400 space-y-1 tabular-nums">
                      <div className="flex items-center justify-between font-bold">
                        <span>Score History</span>
                        {improvementDelta !== null && improvementDelta > 0 && (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            +{improvementDelta} improved
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {attemptHistory.slice(-4).map((att) => (
                          <span
                            key={att.attemptId}
                            className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-zinc-800 font-semibold text-slate-700 dark:text-zinc-200"
                          >
                            #{att.attemptNumber}: {att.score}/{att.totalQuestions}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    playPop();
                    onOpenExercise(ex.id);
                  }}
                  className="w-full min-h-[42px] px-4 py-2 rounded-2xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {status === 'in_progress'
                    ? 'Resume Exercise'
                    : status === 'completed'
                      ? 'Retry for Higher Score'
                      : ex.status === 'published'
                        ? 'Start Exercise'
                        : 'Preview Sample'}
                </button>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Progress Analytics: Strongest Topics, Topics Needing Revision & Sanskrit Badges */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/10 rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
            <TrendingUp className="w-4 h-4" />
            Strongest Topics
          </div>
          {strongestTopics.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Complete your first अभ्यासः to see your strongest Sanskrit topics here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {strongestTopics.map((t) => (
                <div
                  key={t.exercise.id}
                  className="flex items-center justify-between gap-2 text-xs font-bold p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10"
                >
                  <span className="font-devanagari text-slate-900 dark:text-white truncate">
                    {t.exercise.titleDevanagari}
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
                    {t.bestScore}/{t.totalQ} ({t.bestAccuracy}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/10 rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-amber-700 dark:text-amber-400">
            <Clock className="w-4 h-4" />
            Topics Needing Revision
          </div>
          {revisionTopics.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Wonderful! None of your practiced exercises currently fall below 85% accuracy.
            </p>
          ) : (
            <div className="space-y-2.5">
              {revisionTopics.map((t) => (
                <button
                  key={t.exercise.id}
                  type="button"
                  onClick={() => onOpenExercise(t.exercise.id)}
                  className="w-full flex items-center justify-between gap-2 text-xs font-bold p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-500/10 hover:bg-amber-100/80 dark:hover:bg-amber-500/20 text-left cursor-pointer"
                >
                  <span className="font-devanagari text-slate-900 dark:text-white truncate">
                    {t.exercise.titleDevanagari}
                  </span>
                  <span className="text-amber-800 dark:text-amber-300 tabular-nums shrink-0">
                    {t.status === 'in_progress' ? 'Resume →' : `${t.bestAccuracy}% · Practice →`}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/10 rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-violet-700 dark:text-violet-400">
            <Award className="w-4 h-4" />
            Sanskrit Achievement Badges ({rewards.length})
          </div>
          <div className="grid grid-cols-2 gap-2">
            {Object.values(SANSKRIT_BADGE_CATALOG).map((badge) => {
              const unlocked = rewards.some((r) => r.badgeCode === badge.code);
              return (
                <div
                  key={badge.code}
                  className={`p-2.5 rounded-xl border text-left ${
                    unlocked
                      ? 'bg-amber-50/80 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/35'
                      : 'bg-slate-50 dark:bg-zinc-900/60 border-slate-200/70 dark:border-white/10 opacity-55'
                  }`}
                >
                  <div className="font-devanagari text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {badge.titleSanskrit}
                  </div>
                  <div className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-400 truncate">
                    {badge.titleEnglish}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Complete Attempt & Learning History Table (Paginated) */}
      <section className="bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/10 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Recent Activities &amp; Permanent Attempt History
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Every attempt is preserved permanently — retrying an exercise never deletes previous scores.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenArcadePassport}
            className="text-xs font-bold text-[#007AFF] dark:text-[#0A84FF] hover:underline cursor-pointer"
          >
            View Arcade Passport &amp; Certificates →
          </button>
        </div>

        {allAttempts.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 dark:bg-zinc-900/70 p-8 text-center space-y-2">
            <p className="text-sm font-bold text-slate-700 dark:text-zinc-300">
              No अभ्यासः attempts recorded yet.
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Start any published अभ्यासः exercise above and your verified scores will appear here permanently!
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-zinc-400 text-xs">
                  <th className="py-2.5 pr-4 font-bold">Exercise</th>
                  <th className="py-2.5 px-3 font-bold">Attempt</th>
                  <th className="py-2.5 px-3 font-bold">Mode</th>
                  <th className="py-2.5 px-3 font-bold">Score</th>
                  <th className="py-2.5 px-3 font-bold">Accuracy</th>
                  <th className="py-2.5 px-3 font-bold">Status</th>
                  <th className="py-2.5 pl-3 font-bold text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/8">
                {allAttempts.map((att) => (
                  <tr key={att.attemptId} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                    <td className="py-3 pr-4 font-devanagari font-bold text-slate-900 dark:text-white">
                      {att.exerciseTitle}
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-600 dark:text-zinc-300">
                      #{att.attemptNumber}
                    </td>
                    <td className="py-3 px-3 text-xs font-semibold text-slate-600 dark:text-zinc-300">
                      {att.mode === 'challenge' ? (
                        <span className="inline-flex items-center gap-1 text-violet-700 dark:text-violet-300">
                          <Swords className="w-3.5 h-3.5" />
                          Challenge
                        </span>
                      ) : (
                        'Practice'
                      )}
                    </td>
                    <td className="py-3 px-3 font-extrabold text-slate-900 dark:text-white">
                      {att.score}/{att.totalQuestions}
                    </td>
                    <td className="py-3 px-3 font-bold text-[#007AFF] dark:text-[#0A84FF]">
                      {att.accuracy}%
                    </td>
                    <td className="py-3 px-3 text-xs font-bold">
                      {att.status === 'completed' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Completed
                        </span>
                      ) : att.status === 'in_progress' ? (
                        <button
                          type="button"
                          onClick={() => onOpenExercise(att.exerciseId)}
                          className="text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                        >
                          Resume ({att.answeredCount}/{att.totalQuestions})
                        </button>
                      ) : (
                        <span className="text-slate-400">Archived</span>
                      )}
                    </td>
                    <td className="py-3 pl-3 text-right text-xs text-slate-500 dark:text-zinc-400">
                      {new Date(att.completedAtIso || att.startedAtIso).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {allAttempts.length >= 40 && (
          <div className="pt-2 text-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void handleLoadMoreHistory()}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs font-bold text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              {loadingMore ? 'Loading...' : 'Load More History'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
