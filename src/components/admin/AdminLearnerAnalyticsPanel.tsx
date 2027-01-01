import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Lock,
  Mic,
  RefreshCw,
  Search,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { createSeedAbhyasaExercises } from '../../../shared/abhyasaSeedData';
import type { AbhyasaExercise } from '../../../shared/abhyasaTypes';
import {
  AGE_GROUP_LABELS,
  type ChallengeMatchRecord,
  type LearnerAgeGroup,
  type LearnerProfile,
} from '../../../shared/learnerTypes';
import { db } from '../../firebase';
import { useLearnerAuth } from '../../contexts/LearnerAuthContext';
import {
  fetchAdminLearnerAnalytics,
  type AdminLearnerAnalytics,
} from '../../services/learnerCloudService';

interface LeaderboardEntry {
  uid: string;
  nickname: string;
  ageGroup: LearnerAgeGroup;
  isPublic?: boolean;
  totalPoints: number;
  totalStars: number;
  exercisesCompleted?: number;
  overallAccuracy?: number;
}

interface PronunciationHistoryRow {
  id: string;
  wordDevanagari: string;
  score: number;
  passed: boolean;
  feedback?: string;
  createdAtIso?: string;
}

export const AdminLearnerAnalyticsPanel: React.FC<{
  mode?: 'learners' | 'leaderboard-challenges';
}> = ({ mode = 'learners' }) => {
  const { firebaseUser, isAdmin, openAuthModal } = useLearnerAuth();
  const [analytics, setAnalytics] = useState<AdminLearnerAnalytics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [learnerFilter, setLearnerFilter] = useState<'all' | 'incomplete'>('all');
  const [sectionFilter, setSectionFilter] = useState<'all' | 1 | 2 | 3 | 4>('all');
  const [selectedLearnerUid, setSelectedLearnerUid] = useState<string | null>(null);
  const [pronunciationRows, setPronunciationRows] = useState<PronunciationHistoryRow[]>([]);
  const [loadingPronunciation, setLoadingPronunciation] = useState(false);
  const [leaderboardRows, setLeaderboardRows] = useState<LeaderboardEntry[]>([]);
  const [challengeRows, setChallengeRows] = useState<ChallengeMatchRecord[]>([]);
  const [exercises, setExercises] = useState<AbhyasaExercise[]>(() => createSeedAbhyasaExercises());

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

  const exerciseById = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises],
  );

  const publishedCount = useMemo(
    () => exercises.filter((e) => e.status === 'published').length,
    [exercises],
  );

  const loadAnalytics = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const [data, lbResult, chResult] = await Promise.all([
        fetchAdminLearnerAnalytics(),
        getDocs(query(collection(db, 'leaderboardEntries'), limit(500)))
          .then((snap) => ({ snap, err: null as Error | null }))
          .catch((err: unknown) => ({
            snap: null,
            err: err instanceof Error ? err : new Error('Could not read leaderboard entries.'),
          })),
        getDocs(query(collection(db, 'challengeMatches'), limit(100)))
          .then((snap) => ({ snap, err: null as Error | null }))
          .catch((err: unknown) => ({
            snap: null,
            err: err instanceof Error ? err : new Error('Could not read challenge matches.'),
          })),
      ]);
      setAnalytics(data);
      const partialErrors: string[] = [];
      if (lbResult.snap) {
        const lbList = lbResult.snap.docs
          .map((d) => d.data() as LeaderboardEntry)
          .sort((a, b) => (b.totalPoints ?? 0) - (a.totalPoints ?? 0) || (b.totalStars ?? 0) - (a.totalStars ?? 0));
        setLeaderboardRows(lbList);
      } else if (lbResult.err) {
        partialErrors.push(lbResult.err.message);
      }
      if (chResult.snap) {
        const list = chResult.snap.docs.map((d) => d.data() as ChallengeMatchRecord);
        list.sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
        setChallengeRows(list);
      } else if (chResult.err) {
        partialErrors.push(chResult.err.message);
      }
      if (partialErrors.length > 0) {
        setError(partialErrors.join(' · '));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load learner analytics.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void loadAnalytics();
    }
  }, [isAdmin, loadAnalytics]);

  // Fetch per-learner Pronunciation Assessment History when a learner is selected
  useEffect(() => {
    if (!isAdmin || !selectedLearnerUid) {
      setPronunciationRows([]);
      return;
    }
    let active = true;
    setLoadingPronunciation(true);
    getDocs(query(collection(db, 'users', selectedLearnerUid, 'pronunciationHistory'), limit(20)))
      .then((snap) => {
        if (!active) return;
        const rows = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            wordDevanagari: String(data.wordDevanagari || data.word || '—'),
            score: Number(data.score ?? data.overallScore ?? 0),
            passed: Boolean(data.passed ?? Number(data.score ?? 0) >= 85),
            feedback: typeof data.feedback === 'string' ? data.feedback : undefined,
            createdAtIso: typeof data.createdAtIso === 'string' ? data.createdAtIso : undefined,
          };
        });
        setPronunciationRows(rows);
      })
      .catch(() => {
        if (active) setPronunciationRows([]);
      })
      .finally(() => {
        if (active) setLoadingPronunciation(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin, selectedLearnerUid]);

  const filteredLearners = useMemo<LearnerProfile[]>(() => {
    if (!analytics) return [];
    const base = learnerFilter === 'incomplete' ? analytics.incompleteLearners : analytics.learners;
    if (!search.trim()) return base;
    const q = search.trim().toLowerCase();
    return base.filter(
      (l) =>
        l.nickname.toLowerCase().includes(q) ||
        l.ageGroup.toLowerCase().includes(q) ||
        l.uid.toLowerCase().includes(q),
    );
  }, [analytics, learnerFilter, search]);

  const selectedLearner = useMemo(
    () => analytics?.learners.find((l) => l.uid === selectedLearnerUid) ?? null,
    [analytics, selectedLearnerUid],
  );

  const selectedLearnerAttempts = useMemo(() => {
    if (!analytics || !selectedLearnerUid) return [];
    return analytics.attempts.filter((a) => a.userId === selectedLearnerUid);
  }, [analytics, selectedLearnerUid]);

  const mergedAdminLeaderboardRows = useMemo(() => {
    const byUid = new Map<
      string,
      {
        uid: string;
        nickname: string;
        ageGroup: LearnerAgeGroup;
        totalPoints: number;
        overallAccuracy: number | null;
        totalStars: number;
        visibility: 'public' | 'private' | 'unsynced';
      }
    >();

    for (const lb of leaderboardRows) {
      byUid.set(lb.uid, {
        uid: lb.uid,
        nickname: lb.nickname || 'Learner',
        ageGroup: lb.ageGroup,
        totalPoints: Number(lb.totalPoints ?? 0),
        overallAccuracy: typeof lb.overallAccuracy === 'number' ? lb.overallAccuracy : null,
        totalStars: Number(lb.totalStars ?? 0),
        visibility: lb.isPublic === false ? 'private' : 'public',
      });
    }

    for (const learner of analytics?.learners ?? []) {
      const existing = byUid.get(learner.uid);
      if (existing) {
        byUid.set(learner.uid, {
          ...existing,
          nickname: learner.nickname || existing.nickname,
          ageGroup: learner.ageGroup || existing.ageGroup,
          totalPoints: Math.max(existing.totalPoints, learner.totalPoints ?? 0),
          overallAccuracy: learner.overallAccuracy,
          totalStars: Math.max(existing.totalStars, learner.totalStars ?? 0),
          visibility: learner.leaderboardOptIn ? existing.visibility : 'private',
        });
      } else {
        byUid.set(learner.uid, {
          uid: learner.uid,
          nickname: learner.nickname || 'Learner',
          ageGroup: learner.ageGroup,
          totalPoints: learner.totalPoints ?? 0,
          overallAccuracy: learner.overallAccuracy,
          totalStars: learner.totalStars ?? 0,
          visibility: learner.leaderboardOptIn ? 'unsynced' : 'private',
        });
      }
    }

    return Array.from(byUid.values()).sort(
      (a, b) => b.totalPoints - a.totalPoints || b.totalStars - a.totalStars,
    );
  }, [leaderboardRows, analytics?.learners]);

  // Role-based access check: only verified Firebase admin may inspect learner analytics
  if (!firebaseUser || !isAdmin) {
    return (
      <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/12 rounded-2xl p-6 sm:p-8 max-w-xl mx-auto space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5 text-amber-700 dark:text-amber-400" />
          </div>
          <div>
            <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
              Administrator Role Required
            </h2>
            <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed">
              Learner Progress Analytics is protected by Firebase role-based security rules. Sign in
              with your verified administrator account to inspect learner progress, exercise
              averages, and missed questions.
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-[#2C2C2E] px-4 py-3 text-xs text-slate-600 dark:text-zinc-300 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>
            Privacy protection: Administrator analytics shows only child-safe nicknames, age groups,
            and exercise performance — never passwords, raw emails, or private account credentials.
          </span>
        </div>

        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-sm font-extrabold cursor-pointer"
        >
          {firebaseUser ? 'Switch to Administrator Account' : 'Sign In with Administrator Account'}
        </button>
      </div>
    );
  }

  if (mode === 'leaderboard-challenges') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              Leaderboard &amp; Challenge Match Management
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Live verified rankings and peer Sanskrit challenge matches (child-safe nicknames only)
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAnalytics()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-[#2C2C2E] border border-slate-300 dark:border-white/12 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-700 p-3.5 text-xs font-semibold text-rose-700 dark:text-rose-200">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Global Leaderboard Rankings (All Registered Learners Merged) */}
          <section className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-white/10 text-sm font-extrabold text-slate-900 dark:text-white flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                Global Leaderboard ({mergedAdminLeaderboardRows.length})
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                {leaderboardRows.length} public synced
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-white/10 max-h-[420px] overflow-y-auto tabular-nums">
              {mergedAdminLeaderboardRows.length === 0 ? (
                <div className="p-6 text-xs text-slate-500 text-center">No ranked learners yet.</div>
              ) : (
                mergedAdminLeaderboardRows.map((row, idx) => (
                  <div key={row.uid} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                      <span className="font-black text-[#007AFF]">#{idx + 1}</span>
                      <span className="font-extrabold text-slate-900 dark:text-white">{row.nickname}</span>
                      <span className="text-[11px] text-slate-500">
                        ({AGE_GROUP_LABELS[row.ageGroup]?.label ?? row.ageGroup})
                      </span>
                      {row.visibility !== 'public' && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300">
                          {row.visibility === 'private' ? 'Private' : 'Needs Sync'}
                        </span>
                      )}
                    </div>
                    <div className="font-extrabold text-slate-800 dark:text-zinc-200 shrink-0">
                      {row.totalPoints} pts · {row.overallAccuracy ?? 0}% · {row.totalStars} ⭐
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Sanskrit Challenge Matches */}
          <section className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-white/10 text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Swords className="w-4 h-4 text-violet-500" />
              Recent Sanskrit Challenge Matches ({challengeRows.length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-white/10 max-h-[420px] overflow-y-auto tabular-nums">
              {challengeRows.length === 0 ? (
                <div className="p-6 text-xs text-slate-500 text-center">No challenge matches created yet.</div>
              ) : (
                challengeRows.map((m) => (
                  <div key={m.matchId} className="px-4 py-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {m.challengerNickname} vs {m.opponentNickname}
                      </span>
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300">
                        {m.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                      {m.exerciseTitle} · {m.challengerScore ?? 0}/{m.questionIds.length} vs{' '}
                      {m.opponentScore ?? 0}/{m.questionIds.length}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#007AFF]" />
            Learner Progress &amp; Abhyāsa Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Live verified metrics from Firestore · Child-safe nicknames only (zero password or PII access)
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAnalytics()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-[#2C2C2E] border border-slate-300 dark:border-white/12 text-slate-700 dark:text-zinc-200 text-xs font-bold cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Analytics
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-700 p-4 text-sm font-semibold text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {loading && !analytics ? (
        <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-2xl p-10 text-center space-y-2">
          <RefreshCw className="w-6 h-6 text-[#007AFF] animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-500 dark:text-zinc-400">
            Loading learner analytics...
          </p>
        </div>
      ) : analytics ? (
        <>
          {/* 4 Summary KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 tabular-nums">
            <div className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-2xl p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-500 dark:text-zinc-400">
                <Users className="w-4 h-4 text-[#007AFF]" />
                Registered Learners
              </div>
              <div className="text-3xl font-black text-slate-900 dark:text-white mt-1.5">
                {analytics.totalRegisteredLearners}
              </div>
            </div>

            <div className="bg-white dark:bg-[#1C1C1E] border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                Completed Attempts
              </div>
              <div className="text-3xl font-black text-emerald-900 dark:text-emerald-200 mt-1.5">
                {analytics.totalCompletedAttempts}
              </div>
            </div>

            <div className="bg-white dark:bg-[#1C1C1E] border border-amber-200 dark:border-amber-800/60 rounded-2xl p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400">
                <Clock className="w-4 h-4" />
                In-Progress Saves
              </div>
              <div className="text-3xl font-black text-amber-900 dark:text-amber-200 mt-1.5">
                {analytics.totalInProgressAttempts}
              </div>
            </div>

            <div className="bg-white dark:bg-[#1C1C1E] border border-rose-200 dark:border-rose-800/60 rounded-2xl p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-400">
                <AlertTriangle className="w-4 h-4" />
                Incomplete Core Topics
              </div>
              <div className="text-3xl font-black text-rose-900 dark:text-rose-200 mt-1.5">
                {analytics.incompleteLearners.length}
              </div>
            </div>
          </div>

          {/* Exercise Completion & Average Scores Across All 4 Sections */}
          <section className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <BookOpenCheck className="w-4 h-4 text-[#007AFF]" />
                Exercise-Wise Completion &amp; Average Scores (Sections 1–4 · {exercises.length} अभ्यासाः)
              </h3>
              <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] gap-1 text-xs font-bold">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 1, label: 'Sec 1' },
                    { id: 2, label: 'Sec 2' },
                    { id: 3, label: 'Sec 3' },
                    { id: 4, label: 'Sec 4' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={String(tab.id)}
                    type="button"
                    onClick={() => setSectionFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                      sectionFilter === tab.id
                        ? 'bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 dark:bg-[#2C2C2E] text-slate-500 dark:text-zinc-400 text-[11px] uppercase font-bold">
                  <tr>
                    <th className="px-4 py-3">Exercise</th>
                    <th className="px-4 py-3">Unique Learners</th>
                    <th className="px-4 py-3">Completed Attempts</th>
                    <th className="px-4 py-3">Avg Score</th>
                    <th className="px-4 py-3">Avg Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/10 tabular-nums">
                  {analytics.exerciseStats
                    .filter((stat) => {
                      if (sectionFilter === 'all') return true;
                      const ex = exerciseById.get(stat.exerciseId);
                      return ex?.section === sectionFilter;
                    })
                    .map((stat) => {
                      const ex = exerciseById.get(stat.exerciseId);
                      const maxQ = ex?.questions.length || ex?.targetQuestionCount || 25;
                      return (
                        <tr key={stat.exerciseId} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02]">
                          <td className="px-4 py-3">
                            <div className="font-devanagari font-bold text-slate-900 dark:text-white flex items-center gap-2">
                              <span>
                                {ex?.code ?? ''} · {ex?.titleDevanagari ?? stat.exerciseId}
                              </span>
                              {ex?.status === 'draft' && (
                                <span className="font-sans text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">
                                  Draft
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {ex?.titleEnglish}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-700 dark:text-zinc-200">
                            {stat.uniqueLearners}
                          </td>
                          <td className="px-4 py-3 font-bold text-slate-700 dark:text-zinc-200">
                            {stat.completedCount}
                          </td>
                          <td className="px-4 py-3 font-extrabold text-slate-900 dark:text-white">
                            {stat.completedCount > 0 ? `${stat.averageScore} / ${maxQ}` : '—'}
                          </td>
                          <td className="px-4 py-3">
                            {stat.completedCount > 0 ? (
                              <div className="flex items-center gap-2">
                                <div className="w-24 h-2 rounded-full bg-slate-200 dark:bg-[#2C2C2E] overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      stat.averageAccuracy >= 80
                                        ? 'bg-emerald-500'
                                        : stat.averageAccuracy >= 60
                                          ? 'bg-amber-500'
                                          : 'bg-rose-500'
                                    }`}
                                    style={{ width: `${Math.min(100, stat.averageAccuracy)}%` }}
                                  />
                                </div>
                                <span className="font-extrabold text-slate-700 dark:text-zinc-200">
                                  {stat.averageAccuracy}%
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400">
                                {ex?.status === 'draft' ? 'Not scored (draft)' : 'No data yet'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Most Frequently Missed Questions */}
          <section className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500" />
              Most Frequently Missed Questions (Revision Insights)
            </h3>
            {analytics.hardestQuestions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                No missed question patterns recorded yet. Once learners complete exercises, the most
                challenging questions will appear here automatically.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {analytics.hardestQuestions.map((hq) => {
                  const ex = exerciseById.get(hq.exerciseId);
                  return (
                    <div
                      key={`${hq.exerciseId}-${hq.questionId}`}
                      className="rounded-xl border border-rose-200/80 dark:border-rose-800/50 bg-rose-50/40 dark:bg-rose-950/20 p-3.5 space-y-1 tabular-nums"
                    >
                      <div className="flex items-center justify-between text-xs font-extrabold">
                        <span className="font-devanagari text-slate-900 dark:text-white truncate">
                          {ex?.titleDevanagari ?? hq.exerciseId} · Q{hq.questionOrder}
                        </span>
                        <span className="text-rose-700 dark:text-rose-300">{hq.missRate}% missed</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Missed on first try {hq.incorrectCount} of {hq.totalCount} responses (ID:{' '}
                        <code className="font-mono">{hq.questionId}</code>)
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Individual Learners Directory & Attempt History Inspector */}
          <section className="bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-500" />
                Learner Directory &amp; Attempt History ({filteredLearners.length})
              </h3>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-[#2C2C2E] gap-1 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setLearnerFilter('all')}
                    className={`px-3 py-1 rounded-lg cursor-pointer ${
                      learnerFilter === 'all'
                        ? 'bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    All ({analytics.learners.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLearnerFilter('incomplete')}
                    className={`px-3 py-1 rounded-lg cursor-pointer ${
                      learnerFilter === 'incomplete'
                        ? 'bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    Incomplete ({analytics.incompleteLearners.length})
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter nickname..."
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#2C2C2E] text-xs font-medium text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {filteredLearners.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400 py-4 text-center">
                No learners match this filter yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Learner List */}
                <div className="lg:col-span-7 divide-y divide-slate-100 dark:divide-white/10 border border-slate-200 dark:border-white/10 rounded-xl max-h-[420px] overflow-y-auto">
                  {filteredLearners.map((learner) => {
                    const isSelected = selectedLearnerUid === learner.uid;
                    const completedDistinct = Object.values(learner.exerciseSummaries || {}).filter(
                      (s) => s && s.status === 'completed',
                    ).length;

                    return (
                      <button
                        key={learner.uid}
                        type="button"
                        onClick={() => setSelectedLearnerUid(learner.uid)}
                        className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-sky-50 dark:bg-sky-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {learner.nickname}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                            {AGE_GROUP_LABELS[learner.ageGroup].label} · {completedDistinct}/{publishedCount} published topics ·
                            Last active {new Date(learner.lastActivityAtIso).toLocaleDateString()}
                          </div>
                        </div>
                        <div className="text-right tabular-nums shrink-0">
                          <div className="text-xs font-black text-slate-900 dark:text-white">
                            {learner.overallAccuracy}% acc · {learner.totalPoints} pts
                          </div>
                          <div className="text-[11px] text-amber-600 dark:text-amber-400 font-bold">
                            {learner.totalStars} ⭐ · {learner.totalExercisesCompleted} runs
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Learner Inspector */}
                <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#2C2C2E]/60 p-4 space-y-3">
                  {selectedLearner ? (
                    <>
                      <div>
                        <h4 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                          {selectedLearner.nickname}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-zinc-400">
                          {AGE_GROUP_LABELS[selectedLearner.ageGroup].label} · Joined{' '}
                          {new Date(selectedLearner.createdAtIso).toLocaleDateString()}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
                        <div className="rounded-lg bg-white dark:bg-[#1C1C1E] p-2 border border-slate-200 dark:border-white/10">
                          <div className="text-[10px] text-slate-400 font-bold">Correct</div>
                          <div className="font-black text-emerald-600">
                            {selectedLearner.totalCorrectAnswers}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white dark:bg-[#1C1C1E] p-2 border border-slate-200 dark:border-white/10">
                          <div className="text-[10px] text-slate-400 font-bold">Incorrect</div>
                          <div className="font-black text-rose-600">
                            {selectedLearner.totalIncorrectAnswers}
                          </div>
                        </div>
                        <div className="rounded-lg bg-white dark:bg-[#1C1C1E] p-2 border border-slate-200 dark:border-white/10">
                          <div className="text-[10px] text-slate-400 font-bold">Challenges</div>
                          <div className="font-black text-indigo-600">
                            {selectedLearner.challengeWins}W/{selectedLearner.challengePlayed}P
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-xs font-extrabold text-slate-700 dark:text-zinc-300">
                          Recent Attempts ({selectedLearnerAttempts.length})
                        </div>
                        {selectedLearnerAttempts.length === 0 ? (
                          <p className="text-xs text-slate-500">No recorded attempts yet.</p>
                        ) : (
                          <div className="space-y-1.5 max-h-[230px] overflow-y-auto pr-1">
                            {selectedLearnerAttempts.slice(0, 15).map((att) => (
                              <div
                                key={att.attemptId}
                                className="rounded-lg bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 px-3 py-2 flex items-center justify-between text-xs tabular-nums"
                              >
                                <div className="min-w-0">
                                  <div className="font-devanagari font-bold text-slate-900 dark:text-white truncate">
                                    {att.exerciseTitle}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    {att.mode === 'challenge' ? 'Challenge' : 'Practice'} ·{' '}
                                    {att.status} · {new Date(att.startedAtIso).toLocaleDateString()}
                                  </div>
                                </div>
                                <div className="font-extrabold text-slate-900 dark:text-white shrink-0 ml-2">
                                  {att.score}/{att.totalQuestions} ({att.accuracy}%)
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Pronunciation Assessment History for Selected Learner */}
                      <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-white/10">
                        <div className="text-xs font-extrabold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                          <Mic className="w-3.5 h-3.5 text-[#007AFF]" />
                          Pronunciation Assessment History ({pronunciationRows.length})
                        </div>
                        {loadingPronunciation ? (
                          <p className="text-xs text-slate-400">Loading pronunciation records...</p>
                        ) : pronunciationRows.length === 0 ? (
                          <p className="text-xs text-slate-500">No pronunciation studio checks saved yet.</p>
                        ) : (
                          <div className="space-y-1 max-h-[160px] overflow-y-auto pr-1">
                            {pronunciationRows.slice(0, 10).map((row) => (
                              <div
                                key={row.id}
                                className="rounded-lg bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/10 px-2.5 py-1.5 flex items-center justify-between text-xs tabular-nums"
                              >
                                <span className="font-devanagari font-bold text-slate-900 dark:text-white truncate">
                                  {row.wordDevanagari}
                                </span>
                                <span
                                  className={`font-extrabold shrink-0 ml-2 ${
                                    row.passed ? 'text-emerald-600' : 'text-amber-600'
                                  }`}
                                >
                                  {row.score}% {row.passed ? 'Mastered' : 'Practice'}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="h-full flex items-center justify-center text-center text-xs text-slate-500 dark:text-zinc-400 py-12">
                      Select any learner on the left to inspect their exercise scores, pronunciation history, and attempt history.
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
};
