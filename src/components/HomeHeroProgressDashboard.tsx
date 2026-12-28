import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  Coins,
  Flame,
  Gamepad2,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  ABHYASA_TOPIC_IDS,
  ABHYASA_TOPIC_SECTION_MAP,
  type AbhyasaTopicId,
} from '../../shared/abhyasaTypes';
import {
  SANSKRIT_BADGE_CATALOG,
  calculateAccuracyPercent,
  type LearnerProfile,
  type LearnerRewardRecord,
} from '../../shared/learnerTypes';
import { GAME_CATALOG, type GameId } from '../data/sanskritData';
import { STICKER_BADGES, type PlayerProgress } from '../utils/progress';
import { PROGRESS_BAR_TRANSITION } from '../utils/motionTokens';
import { playPop } from '../utils/sound';

interface LevelInfoSummary {
  current: {
    level: number;
    sanskritTitle: string;
    englishTitle: string;
  };
}

interface HomeHeroProgressDashboardProps {
  isSignedIn: boolean;
  profile: LearnerProfile | null;
  profileLoading: boolean;
  rewards: LearnerRewardRecord[];
  progress: PlayerProgress;
  levelInfo: LevelInfoSummary;
  dailyStreak: number;
  onOpenStudyDashboard: () => void;
  onOpenPassport: () => void;
  onOpenMap: () => void;
  onOpenRanks: () => void;
  onOpenSection: (section: 1 | 2 | 3 | 4) => void;
}

const SECTION_PROGRESS_META: Array<{
  section: 1 | 2 | 3 | 4;
  sanskrit: string;
  english: string;
  barClass: string;
  trackClass: string;
}> = [
  {
    section: 1,
    sanskrit: 'प्रथमः विभागः',
    english: 'Sec 1',
    barClass: 'bg-gradient-to-r from-[#2563EB] to-sky-400',
    trackClass: 'bg-blue-100/80 dark:bg-blue-950/60',
  },
  {
    section: 2,
    sanskrit: 'द्वितीयः विभागः',
    english: 'Sec 2',
    barClass: 'bg-gradient-to-r from-teal-500 to-emerald-400',
    trackClass: 'bg-teal-100/80 dark:bg-teal-950/60',
  },
  {
    section: 3,
    sanskrit: 'तृतीयः विभागः',
    english: 'Sec 3',
    barClass: 'bg-gradient-to-r from-amber-500 to-orange-400',
    trackClass: 'bg-amber-100/80 dark:bg-amber-950/60',
  },
  {
    section: 4,
    sanskrit: 'चतुर्थः विभागः',
    english: 'Sec 4',
    barClass: 'bg-gradient-to-r from-violet-500 to-indigo-400',
    trackClass: 'bg-violet-100/80 dark:bg-violet-950/60',
  },
];

export const HomeHeroProgressDashboard: React.FC<HomeHeroProgressDashboardProps> = ({
  isSignedIn,
  profile,
  profileLoading,
  rewards,
  progress,
  levelInfo,
  dailyStreak,
  onOpenStudyDashboard,
  onOpenPassport,
  onOpenMap,
  onOpenRanks,
  onOpenSection,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);

  const isLoadingCloud = isSignedIn && !profile && profileLoading;
  const hasProfile = Boolean(isSignedIn && profile);

  const metrics = useMemo(() => {
    const validGameIds = new Set<GameId>(GAME_CATALOG.map((g) => g.id));
    const completedGamesCount = new Set(
      progress.gamesPlayedIds.filter((id) => validGameIds.has(id)),
    ).size;
    const totalGamesCount = GAME_CATALOG.length;

    // Single source of truth matching Ranks (LeaderboardChallengeView reads profile.totalStars)
    const totalStars = hasProfile ? profile!.totalStars : progress.stars;
    const totalCoins = progress.coins;

    const totalLessons = ABHYASA_TOPIC_IDS.length;
    const summaries = hasProfile ? profile!.exerciseSummaries ?? {} : {};
    const completedLessons = hasProfile
      ? Object.values(summaries).filter((s) => s?.status === 'completed').length
      : 0;

    const questionsAttempted = hasProfile ? profile!.totalQuestionsAttempted : 0;
    const correctAnswers = hasProfile ? profile!.totalCorrectAnswers : 0;
    const accuracyPercent = hasProfile
      ? typeof profile!.overallAccuracy === 'number' && Number.isFinite(profile!.overallAccuracy)
        ? Math.round(profile!.overallAccuracy)
        : calculateAccuracyPercent(correctAnswers, questionsAttempted)
      : 0;

    const streak = hasProfile
      ? Math.max(profile!.currentStreak ?? 0, dailyStreak)
      : dailyStreak;

    const overallPercent = hasProfile
      ? Math.min(
          100,
          Math.round(
            ((completedGamesCount + completedLessons) /
              Math.max(1, totalGamesCount + totalLessons)) *
              100,
          ),
        )
      : Math.min(
          100,
          Math.round((completedGamesCount / Math.max(1, totalGamesCount)) * 100),
        );

    const sectionStats = SECTION_PROGRESS_META.map((meta) => {
      const topicIds = ABHYASA_TOPIC_IDS.filter(
        (id) => ABHYASA_TOPIC_SECTION_MAP[id] === meta.section,
      );
      const completed = hasProfile
        ? topicIds.filter((id: AbhyasaTopicId) => summaries[id]?.status === 'completed').length
        : 0;
      const total = topicIds.length;
      const pct = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
      return { ...meta, completed, total, pct };
    });

    // Unlocked cloud badges (from existing rewards collection, exact match to Dashboard/Ranks)
    const unlockedCloudCodes = new Set<string>();
    const recentCloudBadges: Array<{
      id: string;
      sanskrit: string;
      english: string;
      earnedAtIso?: string;
    }> = [];

    if (hasProfile) {
      const sortedRewards = [...rewards]
        .filter((r) => r.rewardType === 'badge' && r.badgeCode)
        .sort((a, b) => (b.earnedAtIso || '').localeCompare(a.earnedAtIso || ''));

      for (const reward of sortedRewards) {
        const code = reward.badgeCode!;
        if (unlockedCloudCodes.has(code)) continue;
        unlockedCloudCodes.add(code);
        const def = SANSKRIT_BADGE_CATALOG[code];
        recentCloudBadges.push({
          id: reward.rewardId,
          sanskrit: def?.titleSanskrit || reward.titleSanskrit,
          english: def?.titleEnglish || reward.titleEnglish,
          earnedAtIso: reward.earnedAtIso,
        });
      }
    }

    // Unlocked arcade sticker badges (real progress only)
    const unlockedStickers = STICKER_BADGES.filter((b) => b.check(progress)).map((b) => ({
      id: `sticker-${b.id}`,
      sanskrit: b.sanskritName,
      english: b.title,
      emoji: b.emoji,
    }));

    const totalUnlockedBadges = unlockedCloudCodes.size + unlockedStickers.length;
    const totalPossibleBadges =
      (hasProfile ? Object.keys(SANSKRIT_BADGE_CATALOG).length : 0) + STICKER_BADGES.length;

    // Personal bests from actual saved game scores
    const personalBests = GAME_CATALOG.filter(
      (game) => typeof progress.bestScores[game.id] === 'number' && (progress.bestScores[game.id] ?? 0) > 0,
    )
      .map((game) => ({
        id: game.id,
        sanskritTitle: game.sanskritTitle,
        title: game.title,
        score: progress.bestScores[game.id] ?? 0,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    return {
      completedGamesCount,
      totalGamesCount,
      totalStars,
      totalCoins,
      totalLessons,
      completedLessons,
      questionsAttempted,
      correctAnswers,
      accuracyPercent,
      streak,
      overallPercent,
      sectionStats,
      recentCloudBadges,
      unlockedStickers,
      totalUnlockedBadges,
      totalPossibleBadges,
      personalBests,
    };
  }, [hasProfile, profile, rewards, progress, dailyStreak]);

  const skeletonTile = (
    <div
      aria-hidden="true"
      className="min-h-[54px] rounded-xl bg-slate-200/60 dark:bg-slate-700/40 animate-pulse"
    />
  );

  return (
    <div
      aria-label="मम प्रगतिः — My Progress"
      className="pt-3 border-t border-slate-200/70 dark:border-white/10 space-y-2.5 tabular-nums"
    >
      {/* Compact My Progress heading + Ranks link */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            aria-hidden="true"
            className="w-5 h-5 rounded-md bg-violet-100 dark:bg-violet-950/70 text-[#6D28D9] dark:text-violet-300 inline-flex items-center justify-center shrink-0"
          >
            <Trophy className="w-3 h-3" />
          </span>
          <h2 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 leading-tight truncate">
            <span lang="sa" className="font-devanagari">मम प्रगतिः</span>
            <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
            <span className="font-display font-semibold text-slate-500 dark:text-slate-400">
              My Progress
            </span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            playPop();
            onOpenRanks();
          }}
          className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span lang="sa" className="font-devanagari">श्रेणीः</span>
          <ArrowRight className="w-3 h-3 shrink-0" aria-hidden="true" />
        </button>
      </div>

      {/* 1. Key Achievement Tiles (2 cols mobile, 4 cols sm+) */}
      {isLoadingCloud ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" aria-busy="true" aria-label="Loading learner progress">
          {skeletonTile}
          {skeletonTile}
          {skeletonTile}
          {skeletonTile}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {/* क्रीडाः - Games Completed (Fresh Green) */}
          <button
            type="button"
            onClick={() => {
              playPop();
              onOpenRanks();
            }}
            className="arcade-press min-w-0 min-h-[54px] flex items-center gap-2 px-2.5 py-2 rounded-2xl bg-gradient-to-b from-emerald-50 to-white dark:from-emerald-950/50 dark:to-[#172133] border border-emerald-200/90 dark:border-emerald-500/35 shadow-[0_2px_0_rgba(21,128,61,0.22)] text-left hover:from-emerald-100/80 dark:hover:from-emerald-950/70 cursor-pointer transition-colors"
          >
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-xl bg-[#15803D] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] flex items-center justify-center shrink-0"
            >
              <Gamepad2 className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex flex-col">
              <span lang="sa" className="font-devanagari text-[10px] font-bold text-[#166534] dark:text-emerald-300 leading-tight truncate">
                क्रीडाः
              </span>
              <span className="text-[13px] font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                {metrics.completedGamesCount}/{metrics.totalGamesCount}
              </span>
            </span>
          </button>

          {/* नक्षत्राणि - Total Stars Earned (Sunshine Yellow) */}
          <button
            type="button"
            onClick={() => {
              playPop();
              onOpenPassport();
            }}
            className="arcade-press min-w-0 min-h-[54px] flex items-center gap-2 px-2.5 py-2 rounded-2xl bg-gradient-to-b from-amber-50 to-white dark:from-amber-950/50 dark:to-[#172133] border border-amber-200/95 dark:border-amber-500/35 shadow-[0_2px_0_rgba(217,119,6,0.22)] text-left hover:from-amber-100/80 dark:hover:from-amber-950/70 cursor-pointer transition-colors"
          >
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-xl bg-gradient-to-b from-[#FBBF24] to-[#D97706] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] flex items-center justify-center shrink-0"
            >
              <Star className="w-4 h-4 fill-white text-white" />
            </span>
            <span className="min-w-0 flex flex-col">
              <span lang="sa" className="font-devanagari text-[10px] font-bold text-[#92400E] dark:text-amber-300 leading-tight truncate">
                नक्षत्राणि
              </span>
              <span className="text-[13px] font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                {metrics.totalStars}
              </span>
            </span>
          </button>

          {/* मुद्राः - Coins Earned (Coral Orange) */}
          <button
            type="button"
            onClick={() => {
              playPop();
              onOpenMap();
            }}
            className="arcade-press min-w-0 min-h-[54px] flex items-center gap-2 px-2.5 py-2 rounded-2xl bg-gradient-to-b from-orange-50 to-white dark:from-orange-950/50 dark:to-[#172133] border border-orange-200/95 dark:border-orange-500/35 shadow-[0_2px_0_rgba(234,88,12,0.22)] text-left hover:from-orange-100/80 dark:hover:from-orange-950/70 cursor-pointer transition-colors"
          >
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-xl bg-gradient-to-b from-[#FB923C] to-[#EA580C] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] flex items-center justify-center shrink-0"
            >
              <Coins className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex flex-col">
              <span lang="sa" className="font-devanagari text-[10px] font-bold text-[#9A3412] dark:text-orange-300 leading-tight truncate">
                मुद्राः
              </span>
              <span className="text-[13px] font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                {metrics.totalCoins}
              </span>
            </span>
          </button>

          {/* स्तरः - Current Learner Level (Royal Blue) */}
          <button
            type="button"
            onClick={() => {
              playPop();
              onOpenStudyDashboard();
            }}
            className="arcade-press min-w-0 min-h-[54px] flex items-center gap-2 px-2.5 py-2 rounded-2xl bg-gradient-to-b from-blue-50 to-white dark:from-[#1E3A8A]/45 dark:to-[#172133] border border-blue-200/95 dark:border-blue-500/35 shadow-[0_2px_0_rgba(29,78,216,0.22)] text-left hover:from-blue-100/80 dark:hover:from-[#1E3A8A]/65 cursor-pointer transition-colors"
          >
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-xl bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] flex items-center justify-center shrink-0"
            >
              <Sparkles className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex flex-col">
              <span lang="sa" className="font-devanagari text-[10px] font-bold text-[#1E40AF] dark:text-[#93C5FD] leading-tight truncate">
                स्तरः
              </span>
              <span className="text-[13px] font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                L{levelInfo.current.level}{' '}
                <span className="font-devanagari text-[#1D4ED8] dark:text-[#60A5FA]">
                  {levelInfo.current.sanskritTitle}
                </span>
              </span>
            </span>
          </button>
        </div>
      )}

      {/* 2. Compact Learning Performance Row + Overall Progress Bar */}
      <div className="rounded-2xl bg-white/70 dark:bg-[#152033]/65 border border-slate-200/75 dark:border-white/10 px-3 py-2 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
            <span className="inline-flex items-center gap-1 font-extrabold text-slate-900 dark:text-white">
              <TrendingUp className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
              <span lang="sa" className="font-devanagari">प्रगतिः</span>
              <span>{isLoadingCloud ? '—' : `${metrics.overallPercent}%`}</span>
            </span>

            {hasProfile ? (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <span className="inline-flex items-center gap-1">
                  <BookOpenCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
                  <span>
                    {metrics.completedLessons}/{metrics.totalLessons} lessons
                  </span>
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <span className="inline-flex items-center gap-1">
                  <Target className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>
                    {metrics.questionsAttempted > 0
                      ? `${metrics.correctAnswers}/${metrics.questionsAttempted} (${metrics.accuracyPercent}%)`
                      : '0 Qs'}
                  </span>
                </span>
              </>
            ) : !isSignedIn ? (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <span>Guest session</span>
              </>
            ) : null}

            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
            <span className="inline-flex items-center gap-1 font-bold text-orange-700 dark:text-orange-300">
              <Flame className="w-3.5 h-3.5 text-[#EA580C] dark:text-orange-400 shrink-0" aria-hidden="true" />
              <span>{metrics.streak}d streak</span>
            </span>
          </div>
        </div>

        <div
          role="progressbar"
          aria-valuenow={isLoadingCloud ? 0 : metrics.overallPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Overall learning progress"
          className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-700/60 overflow-hidden"
        >
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-[#2563EB] via-teal-500 to-emerald-500"
            initial={false}
            animate={{ width: `${isLoadingCloud ? 0 : metrics.overallPercent}%` }}
            transition={PROGRESS_BAR_TRANSITION}
          />
        </div>
      </div>

      {/* 3. Expandable Section-wise Progress, Achievements & Personal Bests */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => {
            playPop();
            setExpanded((prev) => !prev);
          }}
          aria-expanded={expanded}
          className="w-full min-h-[34px] flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-white/5 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
            <span lang="sa" className="font-devanagari">विभागाः · उपलब्धयः</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="truncate">
              {metrics.totalUnlockedBadges} unlocked
            </span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              key="hero-progress-details"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="space-y-3 pt-1 pb-0.5">
                {/* Section-wise Completion Progress */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400 px-0.5">
                    <span>Section-wise Progress</span>
                    {!hasProfile && <span>Sign in to track</span>}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {metrics.sectionStats.map((sec) => (
                      <button
                        key={sec.section}
                        type="button"
                        onClick={() => {
                          playPop();
                          onOpenSection(sec.section);
                        }}
                        className="text-left rounded-lg bg-white/60 dark:bg-[#172133]/60 border border-slate-200/70 dark:border-white/10 px-2.5 py-1.5 hover:border-blue-300 dark:hover:border-blue-500/40 transition-colors cursor-pointer space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                            <span lang="sa" className="font-devanagari">{sec.sanskrit}</span>{' '}
                            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                              ({sec.english})
                            </span>
                          </span>
                          <span className="text-[10px] font-extrabold text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                            {hasProfile ? `${sec.completed}/${sec.total}` : `0/${sec.total}`}
                          </span>
                        </div>
                        <div className={`h-1 w-full rounded-full overflow-hidden ${sec.trackClass}`}>
                          <div
                            className={`h-full rounded-full transition-[width] duration-300 ${sec.barClass}`}
                            style={{ width: `${sec.pct}%` }}
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Unlocked Badges & Recent Achievements */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400 px-0.5">
                    <span>Achievements</span>
                    <span className="tabular-nums">
                      {metrics.totalUnlockedBadges}/{metrics.totalPossibleBadges} unlocked
                    </span>
                  </div>
                  {metrics.recentCloudBadges.length === 0 && metrics.unlockedStickers.length === 0 ? (
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                      Complete a game or lesson to unlock your first achievement.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {metrics.recentCloudBadges.slice(0, 4).map((badge) => (
                        <div
                          key={badge.id}
                          className="flex items-center gap-2 rounded-lg bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-500/25 px-2.5 py-1.5 min-w-0"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <div lang="sa" className="font-devanagari text-[11px] font-extrabold text-slate-900 dark:text-white truncate leading-tight">
                              {badge.sanskrit}
                            </div>
                            <div className="text-[10px] text-slate-600 dark:text-slate-400 truncate leading-tight">
                              {badge.english}
                            </div>
                          </div>
                        </div>
                      ))}
                      {metrics.unlockedStickers.slice(0, 4).map((sticker) => (
                        <div
                          key={sticker.id}
                          className="flex items-center gap-2 rounded-lg bg-white/60 dark:bg-[#172133]/60 border border-slate-200/70 dark:border-white/10 px-2.5 py-1.5 min-w-0"
                        >
                          <span className="text-sm leading-none shrink-0" aria-hidden="true">
                            {sticker.emoji}
                          </span>
                          <div className="min-w-0">
                            <div lang="sa" className="font-devanagari text-[11px] font-extrabold text-slate-900 dark:text-white truncate leading-tight">
                              {sticker.sanskrit}
                            </div>
                            <div className="text-[10px] text-slate-600 dark:text-slate-400 truncate leading-tight">
                              {sticker.english}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Personal Bests (shown only when real saved game scores exist) */}
                {metrics.personalBests.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400 px-0.5">
                      <Trophy className="w-3 h-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      <span>Personal Bests</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                      {metrics.personalBests.map((pb) => (
                        <div
                          key={pb.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-white/60 dark:bg-[#172133]/60 border border-slate-200/70 dark:border-white/10 px-2.5 py-1.5 min-w-0 text-[11px]"
                        >
                          <span lang="sa" className="font-devanagari font-bold text-slate-800 dark:text-slate-100 truncate">
                            {pb.sanskritTitle}
                          </span>
                          <span className="font-extrabold text-[#1D4ED8] dark:text-[#60A5FA] tabular-nums shrink-0">
                            {pb.score}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
