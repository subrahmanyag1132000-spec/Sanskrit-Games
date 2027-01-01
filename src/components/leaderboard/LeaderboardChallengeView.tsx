import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MODAL_OVERLAY_VARIANTS, MODAL_PANEL_VARIANTS, MOTION_EASE_SMOOTH } from '../../utils/motionTokens';
import {
  Award,
  BookOpenCheck,
  Calendar,
  Check,
  Clock,
  Crown,
  EyeOff,
  Flame,
  Medal,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Swords,
  Trophy,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { createSeedAbhyasaExercises } from '../../../shared/abhyasaSeedData';
import type { AbhyasaExercise, AbhyasaTopicId } from '../../../shared/abhyasaTypes';
import {
  AGE_GROUP_LABELS,
  getUtcDayKey,
  getUtcWeekKey,
  type ChallengeMatchRecord,
  type LeaderboardEntryRecord,
  type LearnerAgeGroup,
} from '../../../shared/learnerTypes';
import { useLearnerAuth } from '../../contexts/LearnerAuthContext';
import {
  createChallengeInvitation,
  fetchGlobalLeaderboard,
  fetchMyChallengeMatches,
  respondToChallengeInvitation,
  syncOwnLeaderboardEntry,
  type LeaderboardCategory,
  type LeaderboardTimeframe,
} from '../../services/learnerCloudService';
import { AbhyasaExercisePlayer } from '../abhyasa/AbhyasaExercisePlayer';
import { MandukaFrog } from '../MandukaFrog';
import { playPop, playVictory } from '../../utils/sound';

const AVATAR_EMBLEMS = ['🐸', '🪷', '☀️', '🦚', '🐘', '🌙', '⭐', '📚'];

const PAGE_SIZE = 25;

interface LeaderboardChallengeViewProps {
  onOpenAbhyasa: (exerciseId?: AbhyasaTopicId) => void;
  onOpenDashboard: () => void;
}

function getMetricValue(
  entry: LeaderboardEntryRecord,
  timeframe: LeaderboardTimeframe,
  category: LeaderboardCategory,
  todayKey: string,
  weekKey: string,
): number {
  if (category !== 'overall') {
    return entry.exerciseBestScores?.[category] ?? 0;
  }
  if (timeframe === 'daily') {
    return entry.dailyKey === todayKey ? entry.dailyPoints : 0;
  }
  if (timeframe === 'weekly') {
    return entry.weekKey === weekKey ? entry.weeklyPoints : 0;
  }
  return entry.totalPoints;
}

function formatDuration(sec?: number): string {
  if (typeof sec !== 'number' || !Number.isFinite(sec)) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}m ${s}s`;
}

export const LeaderboardChallengeView: React.FC<LeaderboardChallengeViewProps> = ({
  onOpenAbhyasa,
  onOpenDashboard,
}) => {
  const {
    firebaseUser,
    authReady,
    profile,
    needsEmailVerification,
    openAuthModal,
    refreshLearnerData,
  } = useLearnerAuth();

  const [exercises, setExercises] = useState<AbhyasaExercise[]>(() => createSeedAbhyasaExercises());
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'challenges'>('leaderboard');

  // Leaderboard filters — default to All Ages so every opted-in player's name and score is visible
  const [timeframe, setTimeframe] = useState<LeaderboardTimeframe>('all-time');
  const [category, setCategory] = useState<LeaderboardCategory>('overall');
  const [categorySection, setCategorySection] = useState<'all' | 1 | 2 | 3 | 4>('all');
  const [ageGroupFilter, setAgeGroupFilter] = useState<LearnerAgeGroup | 'all'>('all');

  // Leaderboard state
  const [entries, setEntries] = useState<LeaderboardEntryRecord[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Challenges state
  const [matches, setMatches] = useState<ChallengeMatchRecord[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [busyMatchId, setBusyMatchId] = useState<string | null>(null);

  // Challenge composer modal state
  const [challengeModalOpen, setChallengeModalOpen] = useState(false);
  const [selectedOpponent, setSelectedOpponent] = useState<LeaderboardEntryRecord | null>(null);
  const [selectedExerciseId, setSelectedExerciseId] = useState<AbhyasaTopicId>('sah-kah');
  const [selectedQuestionCount, setSelectedQuestionCount] = useState<6 | 10 | 25>(10);
  const [creatingChallenge, setCreatingChallenge] = useState(false);
  const [challengeNotice, setChallengeNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Active challenge gameplay
  const [playingMatch, setPlayingMatch] = useState<ChallengeMatchRecord | null>(null);

  const todayKey = useMemo(() => getUtcDayKey(), []);
  const weekKey = useMemo(() => getUtcWeekKey(), []);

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
        // Seed exercises already loaded
      });
    return () => {
      mounted = false;
    };
  }, []);

  const publishedExercises = useMemo(
    () => exercises.filter((ex) => ex.status === 'published' && ex.questions.length > 0),
    [exercises],
  );

  const visibleCategoryExercises = useMemo(
    () =>
      categorySection === 'all'
        ? publishedExercises
        : publishedExercises.filter((ex) => ex.section === categorySection),
    [publishedExercises, categorySection],
  );

  const selectedChallengeExercise = useMemo(
    () => publishedExercises.find((ex) => ex.id === selectedExerciseId) ?? publishedExercises[0] ?? null,
    [publishedExercises, selectedExerciseId],
  );

  const selectedCategoryExercise = useMemo(
    () => (category === 'overall' ? null : exercises.find((ex) => ex.id === category) ?? null),
    [category, exercises],
  );

  const categoryMaxScore = selectedCategoryExercise
    ? Math.max(1, selectedCategoryExercise.questions.length || selectedCategoryExercise.targetQuestionCount || 25)
    : 25;

  const loadLeaderboard = useCallback(async () => {
    if (!authReady) {
      setLoadingBoard(true);
      return;
    }
    if (!firebaseUser) {
      setEntries([]);
      setBoardError(null);
      setLoadingBoard(false);
      return;
    }
    setLoadingBoard(true);
    setBoardError(null);
    try {
      let list = await fetchGlobalLeaderboard({
        ageGroupFilter,
        timeframe,
        category,
      });

      // Self-heal signed-in opted-in learner's own leaderboard row if missing or out of sync
      const canSeeSelfInFilter =
        timeframe === 'all-time' &&
        category === 'overall' &&
        (ageGroupFilter === 'all' || (profile && ageGroupFilter === profile.ageGroup));
      if (firebaseUser.emailVerified && profile?.leaderboardOptIn && canSeeSelfInFilter) {
        const mine = list.find((e) => e.uid === profile.uid);
        const outOfSync =
          !mine ||
          mine.nickname !== profile.nickname ||
          mine.ageGroup !== profile.ageGroup ||
          mine.totalPoints !== profile.totalPoints ||
          mine.totalStars !== profile.totalStars ||
          mine.exercisesCompleted !== profile.totalExercisesCompleted ||
          mine.challengeWins !== profile.challengeWins;
        if (outOfSync) {
          try {
            await syncOwnLeaderboardEntry(profile);
            list = await fetchGlobalLeaderboard({
              ageGroupFilter,
              timeframe,
              category,
            });
          } catch {
            // Keep fetched list visible even if self-sync write fails
          }
        }
      }

      setEntries(list);
      setVisibleCount(PAGE_SIZE);
    } catch (err) {
      setBoardError(err instanceof Error ? err.message : 'Could not load leaderboard right now.');
    } finally {
      setLoadingBoard(false);
    }
  }, [authReady, firebaseUser, profile, ageGroupFilter, timeframe, category]);

  const loadChallenges = useCallback(async () => {
    if (!profile) {
      setMatches([]);
      return;
    }
    setLoadingMatches(true);
    setMatchError(null);
    try {
      const list = await fetchMyChallengeMatches(profile.uid);
      setMatches(list);
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : 'Could not load challenges right now.');
    } finally {
      setLoadingMatches(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  useEffect(() => {
    void loadChallenges();
  }, [loadChallenges]);

  const incomingInvites = useMemo(
    () =>
      matches.filter(
        (m) => m.status === 'pending' && profile && m.opponentUid === profile.uid,
      ),
    [matches, profile],
  );

  const outgoingInvites = useMemo(
    () =>
      matches.filter(
        (m) => m.status === 'pending' && profile && m.challengerUid === profile.uid,
      ),
    [matches, profile],
  );

  const activeAcceptedMatches = useMemo(
    () => matches.filter((m) => m.status === 'accepted'),
    [matches],
  );

  const completedMatches = useMemo(
    () => matches.filter((m) => m.status === 'completed' || m.status === 'declined'),
    [matches],
  );

  const myRankIndex = useMemo(() => {
    if (!profile) return -1;
    return entries.findIndex((e) => e.uid === profile.uid);
  }, [entries, profile]);

  const myEntry = myRankIndex >= 0 ? entries[myRankIndex] : null;
  const topThree = entries.slice(0, 3);
  const visibleEntries = entries.slice(0, visibleCount);
  const hasMore = visibleCount < entries.length;

  const eligibleOpponents = useMemo(
    () => entries.filter((e) => !profile || e.uid !== profile.uid),
    [entries, profile],
  );

  const openChallengeModalFor = (opponent: LeaderboardEntryRecord | null) => {
    if (!profile) {
      openAuthModal('login');
      return;
    }
    playPop();
    setSelectedOpponent(opponent ?? eligibleOpponents[0] ?? null);
    const defaultEx =
      publishedExercises.find((ex) => ex.questions.length >= 10) ?? publishedExercises[0];
    setSelectedExerciseId(defaultEx?.id ?? 'sah-kah');
    setSelectedQuestionCount(defaultEx && defaultEx.questions.length < 10 ? 6 : 10);
    setChallengeNotice(null);
    setChallengeModalOpen(true);
  };

  const handleSendChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !selectedOpponent) return;
    setCreatingChallenge(true);
    setChallengeNotice(null);
    try {
      await createChallengeInvitation({
        challenger: profile,
        opponent: selectedOpponent,
        exerciseId: selectedExerciseId,
        questionCount: selectedQuestionCount,
      });
      playVictory();
      setChallengeModalOpen(false);
      setActiveTab('challenges');
      setChallengeNotice({
        kind: 'success',
        text: `Challenge sent to ${selectedOpponent.nickname}! Both of you will get the exact same ${selectedQuestionCount} questions.`,
      });
      await loadChallenges();
    } catch (err) {
      setChallengeNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not send challenge invitation.',
      });
    } finally {
      setCreatingChallenge(false);
    }
  };

  const handleRespondInvite = async (matchId: string, action: 'accepted' | 'declined') => {
    setBusyMatchId(matchId);
    setChallengeNotice(null);
    try {
      playPop();
      await respondToChallengeInvitation(matchId, action);
      setChallengeNotice({
        kind: 'success',
        text:
          action === 'accepted'
            ? 'Challenge accepted! Tap Play Challenge whenever you are ready.'
            : 'Challenge invitation declined.',
      });
      await loadChallenges();
    } catch (err) {
      setChallengeNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not update challenge.',
      });
    } finally {
      setBusyMatchId(null);
    }
  };

  // ===========================================================================
  // Active Challenge Match Gameplay Overlay
  // ===========================================================================
  if (playingMatch) {
    const matchedExercise =
      exercises.find((ex) => ex.id === playingMatch.exerciseId) ?? exercises[0];
    return (
      <AbhyasaExercisePlayer
        exercise={matchedExercise}
        challengeMatch={playingMatch}
        onExit={() => {
          setPlayingMatch(null);
          void loadChallenges();
          void loadLeaderboard();
          void refreshLearnerData();
        }}
        onOpenDashboard={onOpenDashboard}
        onChallengeCompleted={() => {
          void loadChallenges();
          void loadLeaderboard();
          void refreshLearnerData();
        }}
      />
    );
  }

  const metricLabel =
    category === 'overall'
      ? timeframe === 'daily'
        ? 'Today Pts'
        : timeframe === 'weekly'
          ? 'Week Pts'
          : 'Total Pts'
      : `Best / ${categoryMaxScore}`;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Compact Top Arena Header */}
      <section className="glass-panel relative overflow-hidden rounded-2xl sm:rounded-[28px] p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-violet-700 dark:text-violet-300 leading-relaxed">
              <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
              <span lang="sa" className="font-devanagari tracking-normal normal-case">अग्रसूची</span>
              <span aria-hidden="true">·</span>
              <span>Verified Rankings</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-relaxed">
              <span lang="sa" className="sf-sanskrit-title">संस्कृतस्पर्धा</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              See all opted-in players&apos; names and verified अभ्यासः scores, filter by age group, climb the podium, or challenge another learner!
            </p>
          </div>

          {/* Mode Switcher */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              role="tablist"
              aria-label="Leaderboard and Challenge views"
              className="glass-inset w-full sm:w-auto grid grid-cols-2 sm:inline-flex p-1 rounded-2xl gap-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'leaderboard'}
                onClick={() => {
                  playPop();
                  setActiveTab('leaderboard');
                }}
                className={`arcade-press inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'leaderboard'
                    ? 'bevel-highlight bg-gradient-to-b from-amber-500 to-orange-500 text-white shadow-[0_3px_0_#C2410C]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Trophy className="w-4 h-4 shrink-0" />
                <span lang="sa" className="font-devanagari">अग्रणीसूची</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'challenges'}
                onClick={() => {
                  playPop();
                  setActiveTab('challenges');
                }}
                className={`arcade-press relative inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'challenges'
                    ? 'bevel-highlight bg-gradient-to-b from-violet-600 to-purple-700 text-white shadow-[0_3px_0_#4C1D95]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Swords className="w-4 h-4 shrink-0" />
                <span lang="sa" className="font-devanagari">स्पर्धाः</span>
                {incomingInvites.length > 0 && (
                  <span className="ml-0.5 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-black">
                    {incomingInvites.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {challengeNotice && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-sm font-bold flex items-center justify-between gap-3 border ${
            challengeNotice.kind === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-700 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{challengeNotice.text}</span>
          <button
            type="button"
            onClick={() => setChallengeNotice(null)}
            className="text-xs font-extrabold opacity-75 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: GLOBAL 3D LEADERBOARD                                          */}
      {/* ===================================================================== */}
      {activeTab === 'leaderboard' && (
        <div className="space-y-6">
          {/* Controls Bar: Timeframe, Age Group, Refresh & Topic */}
          <div className="glass-panel rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* Timeframe Switch (for Overall Points) */}
              <div
                role="group"
                aria-label="Leaderboard timeframe"
                className="glass-inset inline-flex p-1 rounded-xl gap-1"
              >
                {(
                  [
                    { id: 'daily', label: 'Daily' },
                    { id: 'weekly', label: 'Weekly' },
                    { id: 'all-time', label: 'All-Time' },
                  ] as const
                ).map((tf) => (
                  <button
                    key={tf.id}
                    type="button"
                    disabled={category !== 'overall'}
                    onClick={() => {
                      playPop();
                      setTimeframe(tf.id);
                    }}
                    className={`min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      timeframe === tf.id && category === 'overall'
                        ? 'bg-white dark:bg-[#212A3E] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>

              {/* Age Group Filter (Visible so all players across every age group are easy to find) */}
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <div
                  role="group"
                  aria-label="Leaderboard age group filter"
                  className="glass-inset inline-flex flex-wrap p-1 rounded-xl gap-1"
                >
                  {(
                    [
                      { id: 'all', label: 'All Ages' },
                      { id: '5-7', label: AGE_GROUP_LABELS['5-7'].label },
                      { id: '8-10', label: AGE_GROUP_LABELS['8-10'].label },
                      { id: '11-14', label: AGE_GROUP_LABELS['11-14'].label },
                    ] as const
                  ).map((ag) => (
                    <button
                      key={ag.id}
                      type="button"
                      onClick={() => {
                        playPop();
                        setAgeGroupFilter(ag.id);
                      }}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        ageGroupFilter === ag.id
                          ? 'bg-[#1D4ED8] dark:bg-blue-500 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {ag.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void loadLeaderboard()}
                  disabled={loadingBoard}
                  aria-label="Refresh leaderboard"
                  className="arcade-press min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#2A364F] text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingBoard ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
              </div>
            </div>

            {/* Category Selector: Overall + Published Abhyāsas across Sections 1–4 */}
            <div className="pt-2.5 border-t border-slate-100 dark:border-white/10 space-y-2">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap">
                <span className="text-[11px] font-extrabold uppercase tracking-wide text-slate-400 dark:text-slate-400 mr-1 shrink-0">
                  Topic:
                </span>
                {(
                  [
                    { id: 'all', label: `All (${publishedExercises.length})` },
                    { id: 1, label: 'Sec 1' },
                    { id: 2, label: 'Sec 2' },
                    { id: 3, label: 'Sec 3' },
                    { id: 4, label: 'Sec 4' },
                  ] as const
                ).map((sec) => (
                  <button
                    key={String(sec.id)}
                    type="button"
                    onClick={() => {
                      playPop();
                      setCategorySection(sec.id);
                    }}
                    className={`arcade-press min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      categorySection === sec.id
                        ? 'bg-[#1D4ED8] dark:bg-blue-500 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-[#212A3E] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#2A364F]'
                    }`}
                  >
                    {sec.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    playPop();
                    setCategory('overall');
                  }}
                  className={`arcade-press shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    category === 'overall'
                      ? 'bg-amber-500 text-white border-amber-500 shadow-[0_2px_0_#B45309]'
                      : 'bg-white dark:bg-[#212A3E] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-300'
                  }`}
                >
                  Overall Points
                </button>
                {visibleCategoryExercises.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      playPop();
                      setCategory(ex.id);
                    }}
                    className={`arcade-press shrink-0 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                      category === ex.id
                        ? 'bg-[#1D4ED8] text-white border-[#1D4ED8] shadow-[0_2px_0_#1E3A8A]'
                        : 'bg-white dark:bg-[#212A3E] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-300'
                    }`}
                  >
                    <span>{ex.code}</span>
                    <span className="font-devanagari">{ex.titleDevanagari}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Logged-in Learner's Own Rank Banner (Shown even if outside Top 10) */}
          {firebaseUser && profile ? (
            profile.leaderboardOptIn ? (
              <div className="bevel-highlight rounded-2xl border-2 border-blue-300/90 dark:border-blue-500/40 bg-gradient-to-r from-blue-50 via-white to-violet-50/75 dark:from-[#152236] dark:via-[#182030] dark:to-[#1E1932] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-[0_4px_0_rgba(29,78,216,0.2)]">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-900/50 border-2 border-blue-200 dark:border-blue-700 flex items-center justify-center text-2xl shrink-0">
                    {AVATAR_EMBLEMS[profile.avatarSeed % AVATAR_EMBLEMS.length]}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#1D4ED8] dark:text-[#60A5FA]">
                        Your Current Standing
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200">
                        {AGE_GROUP_LABELS[profile.ageGroup]?.label ?? profile.ageGroup}
                      </span>
                    </div>
                    <p className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                      {profile.nickname}{' '}
                      <span className="text-sm font-bold text-slate-500 dark:text-slate-400">
                        {myRankIndex >= 0
                          ? `· Rank #${myRankIndex + 1} of ${entries.length}`
                          : '· Complete an अभ्यासः to enter this ranking'}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-sm font-extrabold tabular-nums">
                  <div className="text-center px-3 py-1.5 rounded-xl bg-white dark:bg-[#212A3E] border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] font-bold uppercase text-slate-400">{metricLabel}</div>
                    <div className="text-base text-amber-600 dark:text-amber-400">
                      {myEntry
                        ? getMetricValue(myEntry, timeframe, category, todayKey, weekKey)
                        : category === 'overall'
                          ? profile.totalPoints
                          : profile.exerciseSummaries?.[category]?.bestScore ?? 0}
                    </div>
                  </div>
                  <div className="text-center px-3 py-1.5 rounded-xl bg-white dark:bg-[#212A3E] border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Stars</div>
                    <div className="text-base text-slate-900 dark:text-white">{profile.totalStars} ⭐</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openChallengeModalFor(null)}
                    disabled={eligibleOpponents.length === 0}
                    className="arcade-press bevel-highlight inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-b from-violet-600 to-purple-700 hover:from-violet-700 hover:to-purple-800 disabled:opacity-45 text-white text-xs font-extrabold shadow-[0_3px_0_#4C1D95] cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Swords className="w-4 h-4" />
                    Challenge a Learner
                  </button>
                </div>
              </div>
            ) : (
              <div className="bevel-highlight rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#182030] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#212A3E] flex items-center justify-center shrink-0">
                    <EyeOff className="w-5 h-5 text-slate-500" />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Private Mode Active — You are hidden from the public leaderboard
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Your scores are permanently saved in मम अध्ययनम्. You can opt in anytime using only your safe nickname.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openAuthModal('settings')}
                  className="arcade-press px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold cursor-pointer"
                >
                  Privacy Settings
                </button>
              </div>
            )
          ) : firebaseUser && needsEmailVerification ? (
            <div className="rounded-2xl border-2 border-dashed border-amber-300 dark:border-amber-600/50 bg-amber-50/70 dark:bg-amber-950/30 p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <UserCheck className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0" />
                <div>
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Verify your email to add your own name &amp; scores to the leaderboard
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    You can view all ranked learners below right now. Complete email verification to save scores and join the podium.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openAuthModal('onboarding')}
                className="arcade-press bevel-highlight px-4 py-2.5 rounded-xl bg-gradient-to-b from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white text-xs font-extrabold shadow-[0_3px_0_#C2410C] cursor-pointer"
              >
                Check Verification
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-blue-300 dark:border-blue-600/50 bg-blue-50/70 dark:bg-blue-950/30 p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <UserCheck className="w-6 h-6 text-[#1D4ED8] dark:text-[#60A5FA] shrink-0" />
                <div>
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Sign in to view all players&apos; rankings &amp; challenge learners
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Only chosen Sanskrit nicknames and age groups ever appear on the leaderboard — never emails or real names.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="arcade-press bevel-highlight px-4 py-2.5 rounded-xl bg-gradient-to-b from-[#1D4ED8] to-[#1E40AF] hover:from-[#1E40AF] hover:to-[#1E3A8A] text-white text-xs font-extrabold shadow-[0_3px_0_#1E3A8A] cursor-pointer"
              >
                Sign In / Create Account
              </button>
            </div>
          )}

          {boardError && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-700 p-4 text-sm font-semibold text-rose-700 dark:text-rose-200">
              {boardError}
            </div>
          )}

          {/* Loading State */}
          {loadingBoard ? (
            <div className="bevel-highlight bg-white dark:bg-[#182030] border border-slate-200 dark:border-slate-700/80 rounded-3xl p-12 text-center space-y-3">
              <RefreshCw className="w-7 h-7 text-[#1D4ED8] dark:text-[#60A5FA] animate-spin mx-auto" />
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                Loading verified Sanskrit rankings...
              </p>
            </div>
          ) : !firebaseUser ? (
            /* Honest Sign-In Gate — Never mislead guests with "0 players" */
            <div className="bevel-highlight bg-white dark:bg-[#182030] border-2 border-slate-200 dark:border-slate-700/80 rounded-[28px] p-8 sm:p-12 text-center space-y-5">
              <div className="w-24 h-24 rounded-3xl bg-blue-50 dark:bg-blue-950/40 border-2 border-blue-200 dark:border-blue-700/40 mx-auto flex items-center justify-center">
                <Trophy className="w-11 h-11 text-[#1D4ED8] dark:text-[#60A5FA]" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  Sign In to View All Players &amp; Scores
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  For child safety, player nicknames and scores on the global leaderboard are only
                  shown to signed-in accounts.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="arcade-press bevel-highlight inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-2xl bg-gradient-to-b from-[#1D4ED8] to-[#1E40AF] hover:from-[#1E40AF] hover:to-[#1E3A8A] text-white text-sm font-extrabold shadow-[0_4px_0_#1E3A8A] cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  Sign In / Create Account
                </button>
              </div>
            </div>
          ) : entries.length === 0 ? (
            /* Honest Empty State — Zero Mock Learners */
            <div className="bevel-highlight bg-white dark:bg-[#182030] border-2 border-slate-200 dark:border-slate-700/80 rounded-[28px] p-8 sm:p-12 text-center space-y-5">
              <div className="w-24 h-24 rounded-3xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-200 dark:border-amber-700/40 mx-auto flex items-center justify-center">
                <MandukaFrog pose="happy" className="w-16 h-14" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  Be the First on This Podium!
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  No opted-in learners have recorded a verified score in this filter yet. Try
                  switching to <strong>All Ages</strong> or <strong>All-Time</strong>, or complete an
                  अभ्यासः while signed in to claim the Gold Trophy!
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    playPop();
                    onOpenAbhyasa(category === 'overall' ? undefined : category);
                  }}
                  className="arcade-press bevel-highlight inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-2xl bg-gradient-to-b from-[#1D4ED8] to-[#1E40AF] hover:from-[#1E40AF] hover:to-[#1E3A8A] text-white text-sm font-extrabold shadow-[0_4px_0_#1E3A8A] cursor-pointer"
                >
                  <BookOpenCheck className="w-4 h-4" />
                  Start अभ्यासः Now
                </button>
                {ageGroupFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      setAgeGroupFilter('all');
                    }}
                    className="arcade-press inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-[#212A3E] text-slate-700 dark:text-slate-200 text-sm font-bold cursor-pointer"
                  >
                    <Users className="w-4 h-4" />
                    Show All Learners
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* 3D Animated Top 3 Podium (Gold / Silver / Bronze) */}
              <section aria-label="Top 3 Sanskrit Learners Podium" className="pt-2">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                  {/* Re-order visually on desktop: 2nd (left), 1st (center elevated), 3rd (right) */}
                  {[
                    { rank: 2, entry: topThree[1], orderClass: 'order-2 md:order-1' },
                    { rank: 1, entry: topThree[0], orderClass: 'order-1 md:order-2' },
                    { rank: 3, entry: topThree[2], orderClass: 'order-3 md:order-3' },
                  ].map(({ rank, entry, orderClass }) => {
                    if (!entry) {
                      return (
                        <div
                          key={`empty-${rank}`}
                          className={`${orderClass} hidden md:flex flex-col items-center justify-center rounded-[26px] border-2 border-dashed border-slate-200 dark:border-white/10 p-6 min-h-[190px] text-slate-400 dark:text-zinc-500 text-xs font-bold`}
                        >
                          <Medal className="w-6 h-6 mb-2 opacity-40" />
                          Rank #{rank} Open
                        </div>
                      );
                    }
                    const scoreVal = getMetricValue(entry, timeframe, category, todayKey, weekKey);
                    const isMe = profile?.uid === entry.uid;

                    const styles =
                      rank === 1
                        ? {
                            card: 'bevel-highlight bg-gradient-to-b from-amber-50 via-yellow-50/80 to-white dark:from-[#332710] dark:via-[#261E11] dark:to-[#182030] border-amber-400 dark:border-amber-500/70 shadow-[0_8px_0_#D97706,0_20px_32px_-12px_rgba(217,119,6,0.35)] md:min-h-[260px]',
                            badge: 'bg-amber-500 text-white',
                            trophyColor: 'text-amber-500',
                            label: '1st · Gold Trophy',
                          }
                        : rank === 2
                          ? {
                              card: 'bevel-highlight bg-gradient-to-b from-slate-100 via-slate-50 to-white dark:from-[#262D3B] dark:via-[#1E2638] dark:to-[#182030] border-slate-300 dark:border-slate-500/60 shadow-[0_6px_0_#64748B,0_16px_26px_-12px_rgba(100,116,139,0.28)] md:min-h-[224px]',
                              badge: 'bg-slate-500 text-white',
                              trophyColor: 'text-slate-400',
                              label: '2nd · Silver Trophy',
                            }
                          : {
                              card: 'bevel-highlight bg-gradient-to-b from-orange-50 via-amber-50/40 to-white dark:from-[#2C1E15] dark:via-[#231A14] dark:to-[#182030] border-orange-300 dark:border-orange-500/50 shadow-[0_6px_0_#C2410C,0_16px_26px_-12px_rgba(194,65,12,0.25)] md:min-h-[208px]',
                              badge: 'bg-orange-600 text-white',
                              trophyColor: 'text-orange-500',
                              label: '3rd · Bronze Trophy',
                            };

                    return (
                      <motion.div
                        key={entry.uid}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.42, delay: Math.min(rank, 8) * 0.055, ease: MOTION_EASE_SMOOTH }}
                        whileHover={{ y: -4 }}
                        className={`${orderClass} relative rounded-[28px] border-2 p-5 flex flex-col items-center justify-between text-center gap-3 ${styles.card} ${
                          isMe ? 'ring-4 ring-blue-400/50' : ''
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          {rank === 1 ? (
                            <Crown className={`w-5 h-5 ${styles.trophyColor}`} />
                          ) : (
                            <Trophy className={`w-4 h-4 ${styles.trophyColor}`} />
                          )}
                          <span
                            className={`text-[11px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${styles.badge}`}
                          >
                            {styles.label}
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="w-16 h-16 mx-auto rounded-2xl bg-white dark:bg-[#212A3E] border-2 border-slate-200 dark:border-white/15 flex items-center justify-center text-3xl shadow-sm">
                            {AVATAR_EMBLEMS[entry.avatarSeed % AVATAR_EMBLEMS.length]}
                          </div>
                          <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white truncate max-w-[200px]">
                            {entry.nickname}
                            {isMe && (
                              <span className="ml-1.5 text-[11px] font-bold text-[#1D4ED8] dark:text-[#60A5FA]">(You)</span>
                            )}
                          </h3>
                          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                            {AGE_GROUP_LABELS[entry.ageGroup]?.label ?? entry.ageGroup}
                          </p>
                        </div>

                        <div className="w-full pt-2 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between text-xs font-extrabold tabular-nums">
                          <span className="text-amber-600 dark:text-amber-400 text-base">
                            {scoreVal}{' '}
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                              {category === 'overall' ? 'pts' : `/${categoryMaxScore}`}
                            </span>
                          </span>
                          <span className="text-slate-600 dark:text-slate-300">
                            {entry.totalStars} ⭐ · {entry.challengeWins}W
                          </span>
                        </div>

                        {profile && !isMe && (
                          <button
                            type="button"
                            onClick={() => openChallengeModalFor(entry)}
                            className="arcade-press w-full min-h-[36px] py-1.5 px-3 rounded-xl bg-white/90 dark:bg-[#212A3E] hover:bg-violet-600 hover:text-white border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Swords className="w-3.5 h-3.5" />
                            Challenge
                          </button>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              </section>

              {/* Full Ranked List with Load More Pagination */}
              <section className="bevel-highlight bg-white dark:bg-[#182030] border border-slate-200 dark:border-slate-700/80 rounded-3xl overflow-hidden shadow-xs">
                <div className="px-5 py-4 border-b border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                    Verified Learner Standings ({entries.length})
                  </h2>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    Showing {visibleEntries.length} of {entries.length} · {metricLabel}
                  </span>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-white/10">
                  {visibleEntries.map((entry, idx) => {
                    const rank = idx + 1;
                    const scoreVal = getMetricValue(entry, timeframe, category, todayKey, weekKey);
                    const isMe = profile?.uid === entry.uid;

                    return (
                      <div
                        key={entry.uid}
                        className={`px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                          isMe
                            ? 'bg-blue-50/90 dark:bg-blue-950/40'
                            : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-black tabular-nums shrink-0 ${
                              rank === 1
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                                : rank === 2
                                  ? 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100'
                                  : rank === 3
                                    ? 'bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-300'
                                    : 'bg-slate-100 text-slate-600 dark:bg-[#212A3E] dark:text-slate-300'
                            }`}
                          >
                            #{rank}
                          </div>

                          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#212A3E] flex items-center justify-center text-xl shrink-0">
                            {AVATAR_EMBLEMS[entry.avatarSeed % AVATAR_EMBLEMS.length]}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                                {entry.nickname}
                              </span>
                              {isMe && (
                                <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-[#1D4ED8] text-white">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span>{AGE_GROUP_LABELS[entry.ageGroup]?.label ?? entry.ageGroup}</span>
                              <span aria-hidden="true">·</span>
                              <span>{entry.exercisesCompleted} completed</span>
                              <span aria-hidden="true">·</span>
                              <span>{entry.challengeWins} challenge wins</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 sm:gap-4 shrink-0">
                          <div className="text-right tabular-nums">
                            <div className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                              {scoreVal}
                              <span className="text-xs font-bold text-slate-400 ml-1">
                                {category === 'overall' ? 'pts' : `/${categoryMaxScore}`}
                              </span>
                            </div>
                            <div className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                              {entry.totalStars} ⭐
                            </div>
                          </div>

                          {profile && !isMe && (
                            <button
                              type="button"
                              onClick={() => openChallengeModalFor(entry)}
                              className="arcade-press min-h-[36px] px-3 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-950/50 hover:bg-violet-600 text-violet-700 dark:text-violet-300 hover:text-white border border-violet-200 dark:border-violet-700 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Swords className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Challenge</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {hasMore && (
                  <div className="p-4 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        playPop();
                        setVisibleCount((c) => c + PAGE_SIZE);
                      }}
                      className="arcade-press min-h-[40px] px-5 py-2 rounded-xl bg-slate-100 dark:bg-[#212A3E] hover:bg-slate-200 dark:hover:bg-[#2A364F] text-slate-800 dark:text-slate-100 text-xs font-extrabold cursor-pointer"
                    >
                      Load More Learners ({entries.length - visibleCount} remaining)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playPop();
                        setVisibleCount(entries.length);
                      }}
                      className="arcade-press min-h-[40px] px-5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Show All ({entries.length})
                    </button>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: CHALLENGE MODE (संस्कृतस्पर्धा)                                  */}
      {/* ===================================================================== */}
      {activeTab === 'challenges' && (
        <div className="space-y-6">
          {!firebaseUser || !profile ? (
            <div className="bevel-highlight bg-white dark:bg-[#182030] border-2 border-slate-200 dark:border-slate-700/80 rounded-[28px] p-8 sm:p-12 text-center space-y-4">
              <Swords className="w-10 h-10 text-violet-600 dark:text-violet-400 mx-auto" />
              <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Sign In to Challenge Other Sanskrit Learners
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                Both learners receive the exact same server-seeded visual questions and equal time
                limit. Results, winners, and challenge points are permanently saved.
              </p>
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="arcade-press bevel-highlight min-h-[44px] px-5 py-2.5 rounded-2xl bg-gradient-to-b from-violet-600 to-purple-700 hover:from-violet-700 hover:to-purple-800 text-white text-sm font-extrabold shadow-[0_4px_0_#4C1D95] cursor-pointer"
              >
                Sign In / Create Learner Account
              </button>
            </div>
          ) : (
            <>
              {/* Challenge Action Bar */}
              <div className="bevel-highlight bg-white dark:bg-[#182030] border border-slate-200 dark:border-slate-700/80 rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-violet-50 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-700 flex items-center justify-center shrink-0">
                    <Swords className="w-6 h-6 text-violet-600 dark:text-violet-400" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                      Your Challenge Record: {profile.challengeWins} Wins · {profile.challengePlayed} Played
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Challenge Points: <strong className="text-violet-700 dark:text-violet-300">{profile.challengePoints} pts</strong> · Equal question sets · Server-verified scoring
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void loadChallenges()}
                    disabled={loadingMatches}
                    className="arcade-press min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#212A3E] text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingMatches ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={() => openChallengeModalFor(null)}
                    className="arcade-press bevel-highlight min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-b from-violet-600 to-purple-700 hover:from-violet-700 hover:to-purple-800 text-white text-xs font-extrabold shadow-[0_3px_0_#4C1D95] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Swords className="w-4 h-4" />
                    New Challenge
                  </button>
                </div>
              </div>

              {matchError && (
                <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-700 p-4 text-sm font-semibold text-rose-700 dark:text-rose-200">
                  {matchError}
                </div>
              )}

              {/* Incoming Invitations */}
              {incomingInvites.length > 0 && (
                <section className="space-y-3">
                  <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Flame className="w-4 h-4 text-rose-500" />
                    Incoming Challenge Invitations ({incomingInvites.length})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {incomingInvites.map((m) => (
                      <div
                        key={m.matchId}
                        className="bevel-highlight rounded-2xl border-2 border-amber-300 dark:border-amber-600/60 bg-amber-50/70 dark:bg-amber-950/25 p-5 space-y-3.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="text-[11px] font-black uppercase text-amber-700 dark:text-amber-300">
                              Challenged You!
                            </span>
                            <h4 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                              {m.challengerNickname}
                            </h4>
                            <p className="font-devanagari text-sm font-bold text-[#1D4ED8] dark:text-[#60A5FA]">
                              {m.exerciseTitle}
                            </p>
                          </div>
                          <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-white dark:bg-[#212A3E] border border-amber-200 dark:border-white/10 tabular-nums">
                            {m.questionIds.length} Q · {Math.round(m.timeLimitSec / 60)}m
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            disabled={busyMatchId === m.matchId}
                            onClick={() => void handleRespondInvite(m.matchId, 'accepted')}
                            className="arcade-press bevel-highlight flex-1 min-h-[40px] py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-[0_3px_0_#047857] cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-4 h-4" />
                            Accept Challenge
                          </button>
                          <button
                            type="button"
                            disabled={busyMatchId === m.matchId}
                            onClick={() => void handleRespondInvite(m.matchId, 'declined')}
                            className="arcade-press min-h-[40px] py-2 px-3.5 rounded-xl bg-white dark:bg-[#212A3E] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-4 h-4" />
                            Decline
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Active Accepted Challenges */}
              <section className="space-y-3">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                  Active Challenges ({activeAcceptedMatches.length})
                </h3>

                {activeAcceptedMatches.length === 0 ? (
                  <div className="bevel-highlight rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#182030] p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    No active challenges right now. Pick a learner from the Leaderboard or tap{' '}
                    <strong>New Challenge</strong> above!
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeAcceptedMatches.map((m) => {
                      const amChallenger = m.challengerUid === profile.uid;
                      const myDone = amChallenger ? m.challengerSubmitted : m.opponentSubmitted;
                      const otherName = amChallenger ? m.opponentNickname : m.challengerNickname;
                      const otherDone = amChallenger ? m.opponentSubmitted : m.challengerSubmitted;

                      return (
                        <div
                          key={m.matchId}
                          className="bevel-highlight rounded-2xl border-2 border-violet-200 dark:border-violet-500/40 bg-white dark:bg-[#182030] p-5 space-y-4 shadow-[0_4px_0_rgba(109,40,217,0.16)]"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <span className="text-[11px] font-black uppercase text-violet-700 dark:text-violet-300">
                                Head-to-Head Match
                              </span>
                              <h4 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                                You vs. {otherName}
                              </h4>
                              <p className="font-devanagari text-sm font-bold text-slate-600 dark:text-slate-300">
                                {m.exerciseTitle}
                              </p>
                            </div>
                            <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 tabular-nums">
                              {m.questionIds.length} Q · {Math.round(m.timeLimitSec / 60)}m
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs font-bold">
                            <div className="rounded-xl bg-slate-50 dark:bg-[#212A3E] p-2.5">
                              <div className="text-slate-400">Your Turn</div>
                              <div className={myDone ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                                {myDone ? 'Submitted ✓' : 'Ready to Play'}
                              </div>
                            </div>
                            <div className="rounded-xl bg-slate-50 dark:bg-[#212A3E] p-2.5">
                              <div className="text-slate-400">{otherName}</div>
                              <div className={otherDone ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}>
                                {otherDone ? 'Submitted ✓' : 'Waiting...'}
                              </div>
                            </div>
                          </div>

                          {!myDone ? (
                            <button
                              type="button"
                              onClick={() => {
                                playPop();
                                setPlayingMatch(m);
                              }}
                              className="arcade-press bevel-highlight w-full min-h-[42px] py-2.5 px-4 rounded-xl bg-gradient-to-b from-violet-600 to-purple-700 hover:from-violet-700 hover:to-purple-800 text-white text-sm font-extrabold shadow-[0_3px_0_#4C1D95] inline-flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <Play className="w-4 h-4 fill-current" />
                              Play Challenge Now
                            </button>
                          ) : (
                            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                              <Clock className="w-4 h-4 shrink-0" />
                              Your verified score is locked! Waiting for {otherName} to complete their turn.
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Outgoing Pending Invites */}
              {outgoingInvites.length > 0 && (
                <section className="space-y-3">
                  <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                    Sent Invitations Waiting for Response ({outgoingInvites.length})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {outgoingInvites.map((m) => (
                      <div
                        key={m.matchId}
                        className="bevel-highlight rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#182030] p-4 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                            Waiting for {m.opponentNickname}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-devanagari">{m.exerciseTitle}</span> · {m.questionIds.length} Q
                          </div>
                        </div>
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#212A3E] text-slate-600 dark:text-slate-300">
                          Pending
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Completed Challenge History (Permanently Stored) */}
              <section className="space-y-3">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-500" />
                  Completed Challenge Results ({completedMatches.length})
                </h3>

                {completedMatches.length === 0 ? (
                  <div className="bevel-highlight rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#182030] p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    Completed challenge results and trophies will be permanently saved here.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {completedMatches.map((m) => {
                      if (m.status === 'declined') {
                        return (
                          <div
                            key={m.matchId}
                            className="rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white/70 dark:bg-[#182030] p-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400"
                          >
                            <span>
                              {m.challengerNickname} vs. {m.opponentNickname} (<span className="font-devanagari">{m.exerciseTitle}</span>)
                            </span>
                            <span className="font-bold">Declined</span>
                          </div>
                        );
                      }

                      const iWon = m.winnerUid === profile.uid;
                      const isDraw = m.winnerUid === 'draw';
                      const winnerName =
                        m.winnerUid === m.challengerUid
                          ? m.challengerNickname
                          : m.winnerUid === m.opponentUid
                            ? m.opponentNickname
                            : 'Draw';

                      return (
                        <div
                          key={m.matchId}
                          className={`bevel-highlight rounded-2xl border-2 p-5 space-y-4 ${
                            iWon
                              ? 'border-amber-300 dark:border-amber-600/60 bg-gradient-to-r from-amber-50/80 via-white to-emerald-50/60 dark:from-[#2A2212] dark:via-[#182030] dark:to-[#13241D]'
                              : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#182030]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-black uppercase px-2.5 py-0.5 rounded-full ${
                                  iWon
                                    ? 'bg-amber-500 text-white'
                                    : isDraw
                                      ? 'bg-[#1D4ED8] text-white'
                                      : 'bg-slate-200 dark:bg-[#212A3E] text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                <Trophy className="w-3.5 h-3.5" />
                                {iWon
                                  ? 'Victory · उत्तमम्!'
                                  : isDraw
                                    ? 'Friendly Draw'
                                    : `Winner: ${winnerName}`}
                              </span>
                              <p className="font-devanagari text-sm font-bold text-slate-700 dark:text-slate-200 mt-1">
                                {m.exerciseTitle} · {m.questionIds.length} Questions
                              </p>
                            </div>
                            <span className="text-xs font-bold text-slate-400">
                              <Calendar className="w-3.5 h-3.5 inline mr-1" />
                              {new Date(m.completedAtIso || m.updatedAtIso).toLocaleDateString()}
                            </span>
                          </div>

                          {/* Side-by-side verified scores */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 tabular-nums">
                            {[
                              {
                                uid: m.challengerUid,
                                name: m.challengerNickname,
                                score: m.challengerScore,
                                acc: m.challengerAccuracy,
                                dur: m.challengerDurationSec,
                              },
                              {
                                uid: m.opponentUid,
                                name: m.opponentNickname,
                                score: m.opponentScore,
                                acc: m.opponentAccuracy,
                                dur: m.opponentDurationSec,
                              },
                            ].map((p) => {
                              const isWinnerRow = m.winnerUid === p.uid;
                              return (
                                <div
                                  key={p.uid}
                                  className={`rounded-xl p-3.5 border flex items-center justify-between ${
                                    isWinnerRow
                                      ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700'
                                      : 'bg-slate-50 dark:bg-[#212A3E] border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  <div>
                                    <div className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                                      {isWinnerRow && <Crown className="w-4 h-4 text-amber-500" />}
                                      {p.name}
                                      {p.uid === profile.uid && (
                                        <span className="text-[10px] font-bold text-[#1D4ED8] dark:text-[#60A5FA]">(You)</span>
                                      )}
                                    </div>
                                    <div className="text-xs text-slate-500 dark:text-slate-400">
                                      Accuracy: {p.acc ?? 0}% · Time: {formatDuration(p.dur)}
                                    </div>
                                  </div>
                                  <div className="text-lg font-black text-slate-900 dark:text-white">
                                    {p.score ?? 0}/{m.questionIds.length}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* CREATE CHALLENGE MODAL                                                */}
      {/* ===================================================================== */}
      <AnimatePresence>
        {challengeModalOpen && (
          <motion.div
            variants={MODAL_OVERLAY_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={() => setChallengeModalOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[6px]"
          >
            <motion.div
              variants={MODAL_PANEL_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
              onClick={(e) => e.stopPropagation()}
              className="glass-modal w-full max-w-lg rounded-3xl p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                    Fair Head-to-Head Match
                  </span>
                  <h3 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                    Send a Sanskrit Challenge
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setChallengeModalOpen(false)}
                  aria-label="Close challenge modal"
                  className="glass-control arcade-press p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {eligibleOpponents.length === 0 ? (
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700 p-4 text-sm text-amber-900 dark:text-amber-200 space-y-2">
                  <p className="font-bold">No other opted-in learners found in this age filter yet.</p>
                  <p className="text-xs">
                    Try switching the Leaderboard Age Group filter to <strong>All Ages</strong> or
                    invite a classmate to sign in and opt into the leaderboard!
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSendChallenge} className="space-y-4">
                  <div>
                    <label className="block text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-1.5">
                      Choose Opponent
                    </label>
                    <select
                      value={selectedOpponent?.uid ?? ''}
                      onChange={(e) => {
                        const found =
                          eligibleOpponents.find((op) => op.uid === e.target.value) ?? null;
                        setSelectedOpponent(found);
                      }}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#212A3E] text-sm font-bold text-slate-900 dark:text-white"
                    >
                      {eligibleOpponents.map((op) => (
                        <option key={op.uid} value={op.uid}>
                          {op.nickname} ({AGE_GROUP_LABELS[op.ageGroup]?.label ?? op.ageGroup} · {op.totalPoints} pts)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-1.5">
                      Choose अभ्यासः Topic
                    </label>
                    <select
                      value={selectedExerciseId}
                      onChange={(e) => {
                        const nextId = e.target.value as AbhyasaTopicId;
                        setSelectedExerciseId(nextId);
                        const nextEx = publishedExercises.find((ex) => ex.id === nextId);
                        if (nextEx && nextEx.questions.length < 10) {
                          setSelectedQuestionCount(6);
                        } else if (selectedQuestionCount === 6) {
                          setSelectedQuestionCount(10);
                        }
                      }}
                      required
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#212A3E] text-sm font-bold text-slate-900 dark:text-white font-devanagari"
                    >
                      {([1, 2, 3, 4] as const).map((sec) => {
                        const secItems = publishedExercises.filter((ex) => ex.section === sec);
                        if (secItems.length === 0) return null;
                        return (
                          <optgroup key={sec} label={`Section ${sec}`}>
                            {secItems.map((ex) => (
                              <option key={ex.id} value={ex.id}>
                                {ex.code} · {ex.titleDevanagari} ({ex.questions.length} Q)
                              </option>
                            ))}
                          </optgroup>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-400 mb-1.5">
                      Match Length (Equal Rules &amp; Timer)
                    </label>
                    {selectedChallengeExercise && selectedChallengeExercise.questions.length < 10 ? (
                      <div className="p-3 rounded-xl border-2 border-violet-600 bg-violet-50 dark:bg-violet-950/50">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                          Full Topic Duel
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {selectedChallengeExercise.questions.length} Questions · 3 min
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        {(
                          [
                            { count: 10 as const, title: 'Quick Duel', sub: '10 Questions · 5 min' },
                            { count: 25 as const, title: 'Full Abhyāsa', sub: '25 Questions · 12.5 min' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.count}
                            type="button"
                            onClick={() => setSelectedQuestionCount(opt.count)}
                            className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                              selectedQuestionCount === opt.count
                                ? 'border-violet-600 bg-violet-50 dark:bg-violet-950/50'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#212A3E]'
                            }`}
                          >
                            <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                              {opt.title}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">{opt.sub}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-slate-50 dark:bg-[#212A3E] px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      The server generates one fair random question set so both learners answer the
                      exact same visual Sanskrit questions under identical rules.
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setChallengeModalOpen(false)}
                      className="arcade-press min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#212A3E] text-slate-700 dark:text-slate-200 text-sm font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creatingChallenge || !selectedOpponent}
                      className="arcade-press bevel-highlight min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-b from-violet-600 to-purple-700 hover:from-violet-700 hover:to-purple-800 disabled:opacity-50 text-white text-sm font-extrabold shadow-[0_3px_0_#4C1D95] inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Swords className="w-4 h-4" />
                      {creatingChallenge ? 'Sending...' : 'Send Challenge Invite'}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
