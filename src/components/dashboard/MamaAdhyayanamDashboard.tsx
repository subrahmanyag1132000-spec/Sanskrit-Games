import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Copy,
  Flame,
  HeartHandshake,
  Mic,
  Play,
  RefreshCw,
  Settings,
  Sparkles,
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
import { CARD_MOTION_TRANSITION } from '../../utils/motionTokens';
import { playPop } from '../../utils/sound';
import { loadOfflineLessons, saveOfflineLessons } from '../../utils/offlineDb';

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
    pronunciationHistory,
    continueTarget,
    syncStatus,
    lastSyncedAtIso,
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
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    let mounted = true;
    void loadOfflineLessons().then((cached) => {
      if (mounted && cached.length > 0) {
        setExercises(cached);
      }
    });
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return () => {
        mounted = false;
      };
    }
    fetch('/api/abhyasa/exercises')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { exercises?: AbhyasaExercise[] } | null) => {
        if (mounted && data?.exercises && data.exercises.length > 0) {
          setExercises(data.exercises);
          void saveOfflineLessons(data.exercises);
        }
      })
      .catch(() => {
        // IndexedDB/seed fallback already loaded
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
      <div className="bevel-highlight bg-white dark:bg-[#182030] border border-slate-200 dark:border-slate-700/80 rounded-3xl p-10 text-center space-y-3">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-500/15 mx-auto flex items-center justify-center">
          <MandukaFrog pose="jumping" className="w-12 h-10" />
        </div>
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
          Loading your मम अध्ययनम् progress...
        </p>
      </div>
    );
  }

  // Signed-Out Gate
  if (!firebaseUser || !profile) {
    return (
      <div className="bevel-highlight max-w-3xl mx-auto bg-white dark:bg-[#182030] border-2 border-slate-200/90 dark:border-slate-700/80 rounded-3xl p-8 sm:p-10 text-center space-y-6 shadow-[0_5px_0_rgba(148,163,184,0.28)] dark:shadow-[0_5px_0_rgba(0,0,0,0.45)]">
        <div className="bevel-highlight w-20 h-20 rounded-3xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 mx-auto flex items-center justify-center">
          <MandukaFrog pose="happy" className="w-16 h-14" />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#1D4ED8] dark:text-[#60A5FA]">
            Personal Sanskrit Learning Dashboard
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold leading-relaxed">
            <span lang="sa" className="sf-sanskrit-title">मम अध्ययनम्</span>
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
            My Sanskrit Study
          </p>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-xl mx-auto leading-relaxed">
            Sign in or create a child-safe learner account to permanently store every अभ्यासः score, track attempt-by-attempt improvement, resume unfinished exercises on any device, and unlock Sanskrit achievement badges.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="arcade-press bevel-highlight inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-2xl bg-gradient-to-b from-[#1D4ED8] to-[#1E40AF] hover:from-[#1E40AF] hover:to-[#1E3A8A] text-white text-sm font-extrabold shadow-[0_4px_0_#1E3A8A] cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            Sign In / Create Account
          </button>
          <button
            type="button"
            onClick={onOpenArcadePassport}
            className="arcade-press inline-flex items-center gap-2 min-h-[48px] px-5 py-3 rounded-2xl bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#2A364F] text-slate-800 dark:text-slate-100 text-sm font-bold cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-amber-500" />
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

  const publishedAnalytics = perExerciseAnalytics.filter((e) => e.exercise.status === 'published');
  const completedLessonsCount = publishedAnalytics.filter((e) => e.status === 'completed').length;
  const publishedLessonsCount = publishedAnalytics.length;
  const topStrength = strongestTopics[0] ?? null;
  const suggestedNextFocus =
    publishedAnalytics.find((e) => e.status === 'in_progress') ??
    publishedAnalytics.find((e) => e.status !== 'completed') ??
    revisionTopics[0] ??
    null;

  const handleCopyParentSummary = async () => {
    const lines = [
      `ShabdaFun Progress Summary — ${profile.nickname}`,
      `Lessons completed: ${completedLessonsCount}/${publishedLessonsCount}`,
      `Overall accuracy: ${profile.overallAccuracy}%`,
      `Current streak: ${profile.currentStreak ?? 0} day${(profile.currentStreak ?? 0) === 1 ? '' : 's'}`,
      `Stars earned: ${profile.totalStars}`,
      topStrength
        ? `Strongest topic: ${topStrength.exercise.titleDevanagari} (${topStrength.exercise.titleEnglish}) — ${topStrength.bestAccuracy}%`
        : 'Strongest topic: Getting started!',
      suggestedNextFocus
        ? `Suggested next focus: ${suggestedNextFocus.exercise.titleDevanagari} (${suggestedNextFocus.exercise.titleEnglish})`
        : 'Suggested next focus: Keep revising favorite lessons!',
    ];
    const summaryText = lines.join('\n');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summaryText);
      }
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      setCopiedSummary(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Compact Top Learner Profile Hero Card */}
      <section className="bevel-highlight bg-white dark:bg-[#182030] border-2 border-slate-200/90 dark:border-slate-700/80 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-[0_5px_0_rgba(148,163,184,0.25)] dark:shadow-[0_5px_0_rgba(0,0,0,0.45)] space-y-4 sm:space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="bevel-highlight w-14 h-14 sm:w-18 sm:h-18 rounded-2xl sm:rounded-3xl bg-gradient-to-br from-blue-100 to-indigo-100 dark:from-blue-500/20 dark:to-indigo-500/20 border-2 border-blue-200 dark:border-blue-500/35 flex items-center justify-center text-2xl sm:text-4xl shrink-0">
              {avatarEmblem}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#1D4ED8] dark:text-[#60A5FA]">
                <span lang="sa" className="sf-sanskrit-title-sm font-bold">मम अध्ययनम्</span>
                <span aria-hidden="true">·</span>
                <span>{ageMeta.label}</span>
                <span aria-hidden="true">·</span>
                <span>{profile.leaderboardOptIn ? 'Leaderboard On' : 'Private'}</span>
                {(profile.currentStreak ?? 0) > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
                      <Flame className="w-3.5 h-3.5" />
                      {profile.currentStreak}d streak
                    </span>
                  </>
                )}
              </div>
              <h1 className="font-devanagari font-display text-xl sm:text-3xl font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                {profile.nickname}
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  <Cloud className="w-3.5 h-3.5" />
                  {syncStatus === 'syncing'
                    ? 'Syncing…'
                    : syncStatus === 'offline'
                      ? 'Offline'
                      : lastSyncedAtIso
                        ? `Synced ${new Date(lastSyncedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                        : 'Cloud Synced'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Active {new Date(profile.lastActivityAtIso).toLocaleDateString()}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void refreshLearnerData()}
              aria-label="Sync cloud progress now"
              title="Refresh cloud progress"
              className="arcade-press inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 py-2 rounded-2xl bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#2A364F] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playPop();
                onOpenLeaderboard();
              }}
              className="arcade-press bevel-highlight flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-2xl bg-gradient-to-b from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-xs sm:text-sm font-extrabold shadow-[0_3px_0_#C2410C] cursor-pointer"
            >
              <Trophy className="w-4 h-4" />
              Leaderboard
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('settings')}
              className="arcade-press flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#2A364F] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              Account
            </button>
          </div>
        </div>

        {/* Pending Offline Sync Notice (only shown if items queued) */}
        {pendingSyncCount > 0 && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs font-bold text-amber-900 dark:text-amber-200">
            <span className="inline-flex items-center gap-2">
              <CloudOff className="w-4 h-4 shrink-0" />
              {pendingSyncCount} offline result(s) waiting to sync.
            </span>
            <button
              type="button"
              disabled={syncingOffline}
              onClick={() => void handleManualSync()}
              className="arcade-press inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingOffline ? 'animate-spin' : ''}`} />
              Sync Now
            </button>
          </div>
        )}

        {/* 5 Core Metric 3D Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5 tabular-nums">
          <div className="bevel-highlight rounded-2xl bg-blue-50/80 dark:bg-blue-500/10 border-2 border-blue-200/90 dark:border-blue-500/30 p-3 sm:p-4 shadow-[0_3px_0_rgba(29,78,216,0.22)]">
            <div className="text-[11px] sm:text-xs font-bold text-[#1D4ED8] dark:text-[#60A5FA]">Exercises Done</div>
            <div className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white mt-0.5">
              {profile.totalExercisesCompleted}
            </div>
          </div>

          <div className="bevel-highlight rounded-2xl bg-teal-50/80 dark:bg-teal-500/10 border-2 border-teal-200/90 dark:border-teal-500/30 p-3 sm:p-4 shadow-[0_3px_0_rgba(15,118,110,0.22)]">
            <div className="text-[11px] sm:text-xs font-bold text-teal-700 dark:text-teal-300">Questions</div>
            <div className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 dark:text-white mt-0.5">
              {profile.totalQuestionsAttempted}
            </div>
            <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {profile.totalCorrectAnswers} ✓ · {profile.totalIncorrectAnswers} ✗
            </div>
          </div>

          <div className="bevel-highlight rounded-2xl bg-emerald-50/80 dark:bg-emerald-500/10 border-2 border-emerald-200/90 dark:border-emerald-500/30 p-3 sm:p-4 shadow-[0_3px_0_rgba(21,128,61,0.22)]">
            <div className="text-[11px] sm:text-xs font-bold text-emerald-700 dark:text-emerald-300">Accuracy</div>
            <div className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
              {profile.overallAccuracy}%
            </div>
          </div>

          <div className="bevel-highlight rounded-2xl bg-amber-50/85 dark:bg-amber-500/10 border-2 border-amber-200/90 dark:border-amber-500/30 p-3 sm:p-4 shadow-[0_3px_0_rgba(217,119,6,0.24)]">
            <div className="text-[11px] sm:text-xs font-bold text-amber-700 dark:text-amber-300">Total Stars</div>
            <div className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5 flex items-center gap-1">
              {profile.totalStars} <Star className="w-4 h-4 sm:w-5 sm:h-5 fill-amber-400 text-amber-500" />
            </div>
          </div>

          <div className="bevel-highlight col-span-2 sm:col-span-1 rounded-2xl bg-violet-50/80 dark:bg-violet-500/10 border-2 border-violet-200/90 dark:border-violet-500/30 p-3 sm:p-4 shadow-[0_3px_0_rgba(109,40,217,0.22)]">
            <div className="text-[11px] sm:text-xs font-bold text-violet-700 dark:text-violet-300">Verified Points</div>
            <div className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-violet-700 dark:text-violet-300 mt-0.5">
              {profile.totalPoints}
            </div>
            <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Practice {profile.practicePoints} · Chall. {profile.challengePoints}
            </div>
          </div>
        </div>

        {/* Parent & Teacher Summary Card (अभिभावक-सारांशः) */}
        <div className="rounded-2xl bg-gradient-to-br from-[#F0F9FF] via-white to-[#F0FDFA] dark:from-[#12253A]/85 dark:via-[#1B2537] dark:to-[#102A2A]/80 border border-sky-200/90 dark:border-sky-500/30 p-3.5 sm:p-4.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0284C7] to-[#0D9488] text-white flex items-center justify-center shrink-0 shadow-xs"
              >
                <HeartHandshake className="w-4.5 h-4.5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight flex flex-wrap items-baseline gap-1.5">
                  <span lang="sa" className="font-devanagari text-[#0369A1] dark:text-sky-300">
                    अभिभावक-सारांशः
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600 text-xs">·</span>
                  <span className="font-display text-xs sm:text-sm font-bold">Parent &amp; Teacher Summary</span>
                </h2>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  A quick home snapshot of {profile.nickname}&apos;s Sanskrit practice.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyParentSummary()}
              className="arcade-press min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#182030] border border-sky-200 dark:border-sky-500/35 hover:border-sky-400 text-[#0369A1] dark:text-sky-300 text-xs font-extrabold cursor-pointer shrink-0"
            >
              {copiedSummary ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Summary
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl bg-white/90 dark:bg-[#151E2E] border border-slate-200/80 dark:border-white/10 p-2.5 space-y-0.5">
              <div className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">Progress at a Glance</div>
              <div className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                {completedLessonsCount}/{publishedLessonsCount} lessons · {profile.overallAccuracy}% accuracy
              </div>
              <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                {profile.currentStreak ?? 0}-day streak · {pronunciationHistory.length} mic checks
              </div>
            </div>

            <div className="rounded-xl bg-white/90 dark:bg-[#151E2E] border border-slate-200/80 dark:border-white/10 p-2.5 space-y-0.5">
              <div className="text-[10.5px] font-bold text-[#15803D] dark:text-emerald-400">Strongest Topic</div>
              <div className="font-devanagari font-extrabold text-slate-900 dark:text-white truncate">
                {topStrength ? topStrength.exercise.titleDevanagari : 'Ready to begin'}
              </div>
              <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                {topStrength
                  ? `${topStrength.exercise.titleEnglish} · ${topStrength.bestAccuracy}%`
                  : 'Complete a lesson to see strengths.'}
              </div>
            </div>

            <div className="rounded-xl bg-white/90 dark:bg-[#151E2E] border border-slate-200/80 dark:border-white/10 p-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <div className="text-[10.5px] font-bold text-[#B45309] dark:text-amber-300 inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  Suggested Next Focus
                </div>
                <div className="font-devanagari font-extrabold text-slate-900 dark:text-white truncate">
                  {suggestedNextFocus ? suggestedNextFocus.exercise.titleDevanagari : 'Keep Practicing'}
                </div>
                <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate">
                  {suggestedNextFocus
                    ? suggestedNextFocus.exercise.titleEnglish
                    : 'All published topics completed!'}
                </div>
              </div>
              {suggestedNextFocus && (
                <button
                  type="button"
                  onClick={() => {
                    playPop();
                    onOpenExercise(suggestedNextFocus.exercise.id);
                  }}
                  className="arcade-press min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-[11px] font-extrabold cursor-pointer shrink-0"
                >
                  Practice
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Exact Cross-Device Continue Learning Strip */}
        {(continueTarget || continueItem) && (
          <div className="bevel-highlight rounded-2xl bg-gradient-to-r from-blue-50 via-white to-emerald-50/80 dark:from-blue-500/10 dark:via-[#212A3E] dark:to-emerald-500/10 border-2 border-blue-200/80 dark:border-blue-500/30 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-b from-[#1D4ED8] to-[#1E40AF] text-white shadow-[0_3px_0_#1E3A8A] flex items-center justify-center shrink-0">
                <BookOpenCheck className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#1D4ED8] dark:text-[#60A5FA]">
                  {continueTarget?.kind === 'resume_attempt'
                    ? `Resume Section ${continueTarget.section} · Topic ${continueTarget.topicCode} · Q${continueTarget.nextQuestionNumber}/${continueTarget.totalQuestions}`
                    : continueTarget
                      ? `Up Next · Section ${continueTarget.section} · Topic ${continueTarget.topicCode}`
                      : continueItem?.kind === 'resume'
                        ? `Resume Unfinished Exercise · Q${continueItem.attempt.answeredCount + 1} / ${continueItem.attempt.totalQuestions}`
                        : 'Recommended Next Exercise'}
                </div>
                <div className="font-devanagari text-lg font-extrabold text-slate-900 dark:text-white truncate">
                  {continueTarget
                    ? `${continueTarget.titleDevanagari} (${continueTarget.titleEnglish})`
                    : continueItem?.kind === 'resume'
                      ? continueItem.attempt.exerciseTitle
                      : continueItem?.title}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                playPop();
                const targetId =
                  continueTarget?.topicId ??
                  (continueItem?.kind === 'resume'
                    ? continueItem.attempt.exerciseId
                    : continueItem!.exerciseId);
                onOpenExercise(targetId);
              }}
              className="arcade-press bevel-highlight inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-2xl bg-gradient-to-b from-[#1D4ED8] to-[#1E40AF] hover:from-[#1E40AF] hover:to-[#1E3A8A] text-white text-sm font-extrabold shadow-[0_3px_0_#1E3A8A] cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Continue Learning
            </button>
          </div>
        )}
      </section>

      {/* All अभ्यासाः Individual 3D Progress Cards across 4 Sections — 2 Mobile / 3 Tablet / 4 Desktop */}
      <section className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold leading-relaxed">
              <span lang="sa" className="sf-sanskrit-title-sm">सर्वे अभ्यासाः</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Best score, latest score, and instant resume across all 4 sections.
            </p>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5">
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
                className={`arcade-press min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  sectionFilter === tab.id
                    ? 'bg-[#1D4ED8] text-white border-[#1D4ED8] shadow-[0_2px_0_#1E3A8A]'
                    : 'bg-white dark:bg-[#182030] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {perExerciseAnalytics
            .filter((item) => sectionFilter === 'all' || item.exercise.section === sectionFilter)
            .map((item) => {
              const { exercise: ex, status, bestScore, latestScore, attemptsCount, totalQ, progressPct, attemptHistory, improvementDelta } = item;
              const isPublished = ex.status === 'published';
              return (
                <motion.div
                  key={ex.id}
                  whileHover={{ y: -2 }}
                  transition={CARD_MOTION_TRANSITION}
                  className="bevel-highlight bg-white/52 dark:bg-[#182030]/52 backdrop-blur-md border-2 border-white/70 dark:border-slate-700/75 rounded-2xl sm:rounded-3xl p-3 sm:p-4 shadow-[0_4px_0_rgba(148,163,184,0.22)] dark:shadow-[0_4px_0_rgba(0,0,0,0.4)] flex flex-col justify-between gap-2.5 sm:gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] sm:text-xs font-extrabold text-[#1D4ED8] dark:text-[#60A5FA] tabular-nums">
                        {ex.code}
                      </span>
                      <span
                        className={`text-[10px] sm:text-xs font-bold truncate ${
                          !isPublished
                            ? 'text-amber-600 dark:text-amber-400'
                            : status === 'completed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : status === 'in_progress'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {!isPublished
                          ? 'Draft'
                          : status === 'completed'
                            ? 'Done'
                            : status === 'in_progress'
                              ? 'Active'
                              : 'New'}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-devanagari text-sm sm:text-base lg:text-lg font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-2">
                        {ex.titleDevanagari}
                      </h3>
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        {ex.titleEnglish}
                      </p>
                    </div>

                    {/* Compact Score Metrics Row */}
                    <div className="grid grid-cols-3 gap-1 sm:gap-1.5 text-center tabular-nums">
                      <div className="rounded-lg bg-slate-50 dark:bg-[#212A3E] p-1.5">
                        <div className="text-[9px] sm:text-[10px] font-bold text-slate-500 dark:text-slate-400">Best</div>
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {attemptsCount > 0 ? `${bestScore}/${totalQ}` : '—'}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50 dark:bg-[#212A3E] p-1.5">
                        <div className="text-[9px] sm:text-[10px] font-bold text-slate-500 dark:text-slate-400">Last</div>
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {attemptsCount > 0 ? `${latestScore}/${totalQ}` : '—'}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50 dark:bg-[#212A3E] p-1.5">
                        <div className="text-[9px] sm:text-[10px] font-bold text-slate-500 dark:text-slate-400">Tries</div>
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {attemptsCount}
                        </div>
                      </div>
                    </div>

                    {/* Visual Progress Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>Progress</span>
                        <span>{progressPct}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#212A3E] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#1D4ED8] to-emerald-500 transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>

                    {attemptHistory.length > 0 && improvementDelta !== null && improvementDelta > 0 && (
                      <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        +{improvementDelta} improved
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      onOpenExercise(ex.id);
                    }}
                    className="arcade-press bevel-highlight w-full min-h-[40px] sm:min-h-[42px] px-3 py-2 rounded-xl sm:rounded-2xl bg-gradient-to-b from-[#1D4ED8] to-[#1E40AF] hover:from-[#1E40AF] hover:to-[#1E3A8A] text-white text-xs font-extrabold shadow-[0_3px_0_#1E3A8A] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                    <span className="truncate">
                      {status === 'in_progress'
                        ? 'Resume'
                        : status === 'completed'
                          ? 'Retry'
                          : ex.status === 'published'
                            ? 'Start'
                            : 'Preview'}
                    </span>
                  </button>
                </motion.div>
              );
            })}
        </div>
      </section>

      {/* Progress Analytics: Strongest Topics, Topics Needing Revision & Sanskrit Badges */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bevel-highlight bg-white dark:bg-[#182030] border border-slate-200/90 dark:border-slate-700/80 rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-700 dark:text-emerald-400">
            <TrendingUp className="w-4 h-4" />
            Strongest Topics
          </div>
          {strongestTopics.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Complete your first अभ्यासः to see your strongest Sanskrit topics here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {strongestTopics.map((t) => (
                <div
                  key={t.exercise.id}
                  className="flex items-center justify-between gap-2 text-xs font-bold p-2.5 rounded-xl bg-emerald-50/75 dark:bg-emerald-500/10"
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

        <div className="bevel-highlight bg-white dark:bg-[#182030] border border-slate-200/90 dark:border-slate-700/80 rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-amber-700 dark:text-amber-400">
            <Clock className="w-4 h-4" />
            Topics Needing Revision
          </div>
          {revisionTopics.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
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

        <div className="bevel-highlight bg-white dark:bg-[#182030] border border-slate-200/90 dark:border-slate-700/80 rounded-3xl p-5 space-y-3">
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
                      : 'bg-slate-50 dark:bg-[#212A3E] border-slate-200/70 dark:border-slate-700 opacity-55'
                  }`}
                >
                  <div className="font-devanagari text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {badge.titleSanskrit}
                  </div>
                  <div className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 truncate">
                    {badge.titleEnglish}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Complete Attempt & Learning History Table (Paginated) */}
      <section className="bevel-highlight bg-white dark:bg-[#182030] border border-slate-200/90 dark:border-slate-700/80 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold leading-relaxed">
              <span lang="sa" className="sf-sanskrit-title-sm">प्रयत्नेतिहासः</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every attempt is preserved permanently — retrying an exercise never deletes previous scores.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenArcadePassport}
            className="text-xs font-bold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline cursor-pointer"
          >
            View Arcade Passport &amp; Certificates →
          </button>
        </div>

        {allAttempts.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 dark:bg-[#212A3E] p-8 text-center space-y-2">
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
              No अभ्यासः attempts recorded yet.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Start any published अभ्यासः exercise above and your verified scores will appear here permanently!
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 text-xs">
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
                    <td className="py-3 px-3 font-semibold text-slate-600 dark:text-slate-300">
                      #{att.attemptNumber}
                    </td>
                    <td className="py-3 px-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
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
                    <td className="py-3 px-3 font-bold text-[#1D4ED8] dark:text-[#60A5FA]">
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
                    <td className="py-3 pl-3 text-right text-xs text-slate-500 dark:text-slate-400">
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
              className="arcade-press px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#2A364F] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {loadingMore ? 'Loading...' : 'Load More History'}
            </button>
          </div>
        )}
      </section>

      {/* Permanent Cloud-Synced Pronunciation Assessment History */}
      <section className="bevel-highlight bg-white dark:bg-[#182030] border border-slate-200/90 dark:border-slate-700/80 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold flex items-center gap-2 leading-relaxed">
              <Mic className="w-5 h-5 text-rose-500 shrink-0" />
              <span lang="sa" className="sf-sanskrit-title-sm">उच्चारणपरीक्षेतिहासः</span>
              <span className="text-sm font-bold text-slate-500 dark:text-slate-400 tabular-nums">({pronunciationHistory.length})</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every spoken Sanskrit attempt is synced to your Google account across devices.
            </p>
          </div>
        </div>

        {pronunciationHistory.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 dark:bg-[#212A3E] p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Practise speaking Sanskrit words in the Pronunciation Studio and your cloud assessment scores will appear here.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
            {pronunciationHistory.slice(0, 12).map((rec) => (
              <div
                key={rec.attemptId}
                className={`rounded-2xl border p-3.5 space-y-1.5 ${
                  rec.mastered
                    ? 'bg-emerald-50/60 dark:bg-emerald-500/10 border-emerald-200/90 dark:border-emerald-500/30'
                    : 'bg-slate-50/80 dark:bg-[#212A3E] border-slate-200/80 dark:border-slate-700/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-devanagari text-base font-extrabold text-slate-900 dark:text-white truncate">
                      {rec.devanagari}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                      {rec.iast} · {rec.english}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-xs font-extrabold tabular-nums shrink-0 ${
                      rec.mastered
                        ? 'bg-emerald-600 text-white'
                        : rec.score >= 70
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {rec.score}%
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                  {rec.feedback}
                </p>
                <div className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 flex items-center justify-between">
                  <span>{rec.mastered ? 'Mastered' : 'Practising'}</span>
                  <span>{new Date(rec.attemptedAtIso).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
