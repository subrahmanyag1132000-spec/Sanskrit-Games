import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  BookOpenCheck,
  CheckCircle2,
  CloudCheck,
  Play,
  Settings2,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { AbhyasaExercise, AbhyasaTopicId } from '../../../shared/abhyasaTypes';
import { createSeedAbhyasaExercises } from '../../../shared/abhyasaSeedData';
import {
  AbhyasaExercisePlayer,
  loadAbhyasaProgress,
  type AbhyasaSavedRecord,
} from './AbhyasaExercisePlayer';
import { AudioSpeakerButton } from '../AudioSpeakerButton';
import { SafeImage } from '../SafeImage';
import { useLearnerAuth } from '../../contexts/LearnerAuthContext';
import { playPop } from '../../utils/sound';

interface AbhyasaHubViewProps {
  initialExerciseId?: AbhyasaTopicId | null;
  onClearInitialExercise?: () => void;
  onExerciseReward?: (exercise: AbhyasaExercise, score: number, total: number) => void;
  onOpenDashboard?: () => void;
  onOpenAdmin?: () => void;
}

const ACCENT_RING: Record<AbhyasaExercise['accentTheme'], string> = {
  sky: 'border-sky-200/90 dark:border-sky-500/30 hover:border-sky-400',
  emerald: 'border-emerald-200/90 dark:border-emerald-500/30 hover:border-emerald-400',
  rose: 'border-rose-200/90 dark:border-rose-500/30 hover:border-rose-400',
  amber: 'border-amber-200/90 dark:border-amber-500/30 hover:border-amber-400',
  violet: 'border-violet-200/90 dark:border-violet-500/30 hover:border-violet-400',
  teal: 'border-teal-200/90 dark:border-teal-500/30 hover:border-teal-400',
  orange: 'border-orange-200/90 dark:border-orange-500/30 hover:border-orange-400',
};

const ACCENT_CTA: Record<AbhyasaExercise['accentTheme'], string> = {
  sky: 'bg-[#007AFF] hover:bg-[#0066D6] text-white',
  emerald: 'bg-emerald-600 hover:bg-emerald-700 text-white',
  rose: 'bg-rose-600 hover:bg-rose-700 text-white',
  amber: 'bg-amber-600 hover:bg-amber-700 text-white',
  violet: 'bg-violet-600 hover:bg-violet-700 text-white',
  teal: 'bg-teal-600 hover:bg-teal-700 text-white',
  orange: 'bg-orange-600 hover:bg-orange-700 text-white',
};

const SECTION_META: Array<{
  section: 1 | 2 | 3 | 4;
  sanskrit: string;
  english: string;
  rangeLabel: string;
}> = [
  {
    section: 1,
    sanskrit: 'प्रथमः विभागः',
    english: 'Section 1 — Introductions & Demonstratives',
    rangeLabel: '1.1 – 1.5',
  },
  {
    section: 2,
    sanskrit: 'द्वितीयः विभागः',
    english: 'Section 2 — Pronouns & Yes/No Questions',
    rangeLabel: '2.1 – 2.2',
  },
  {
    section: 3,
    sanskrit: 'तृतीयः विभागः',
    english: 'Section 3 — Everyday Objects, Existence, Places & Possession',
    rangeLabel: '3.1 – 3.7',
  },
  {
    section: 4,
    sanskrit: 'चतुर्थः विभागः',
    english: 'Section 4 — Action Verbs (Present, Command, Self), Gender & Plurals',
    rangeLabel: '4.1 – 4.7',
  },
];

export const AbhyasaHubView: React.FC<AbhyasaHubViewProps> = ({
  initialExerciseId = null,
  onClearInitialExercise,
  onExerciseReward,
  onOpenDashboard,
  onOpenAdmin,
}) => {
  const { profile, attempts, openAuthModal } = useLearnerAuth();
  const [exercises, setExercises] = useState<AbhyasaExercise[]>(() => createSeedAbhyasaExercises());
  const [sectionFilter, setSectionFilter] = useState<'all' | 1 | 2 | 3 | 4>('all');
  const [activeExerciseId, setActiveExerciseId] = useState<string | null>(initialExerciseId);
  const [savedLocalProgress, setSavedLocalProgress] = useState<Record<string, AbhyasaSavedRecord>>(
    () => loadAbhyasaProgress(),
  );

  useEffect(() => {
    if (initialExerciseId) {
      setActiveExerciseId(initialExerciseId);
    }
  }, [initialExerciseId]);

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
        // Keep seeded fallback cleanly
      });
    return () => {
      mounted = false;
    };
  }, []);

  const activeExercise = exercises.find((e) => e.id === activeExerciseId) ?? null;

  if (activeExercise) {
    return (
      <AbhyasaExercisePlayer
        exercise={activeExercise}
        onExit={() => {
          setActiveExerciseId(null);
          onClearInitialExercise?.();
          setSavedLocalProgress(loadAbhyasaProgress());
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenDashboard={onOpenDashboard}
        onExerciseComplete={(ex, score, total) => {
          setSavedLocalProgress(loadAbhyasaProgress());
          onExerciseReward?.(ex, score, total);
        }}
      />
    );
  }

  const publishedCount = exercises.filter((e) => e.status === 'published').length;
  const draftCount = exercises.length - publishedCount;
  const totalReadyQuestions = exercises.reduce(
    (sum, ex) => sum + (ex.status === 'published' ? ex.questions.length : 0),
    0,
  );

  const visibleSections =
    sectionFilter === 'all'
      ? SECTION_META
      : SECTION_META.filter((s) => s.section === sectionFilter);

  return (
    <div className="space-y-8">
      {/* Apple HIG Header Banner */}
      <section className="bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/10 rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#007AFF] dark:text-[#0A84FF]">
            <BookOpenCheck className="w-4 h-4" />
            <span>Visual Sanskrit Practice</span>
            <span aria-hidden="true">·</span>
            <span>4 Sections</span>
            <span aria-hidden="true">·</span>
            <span>Ages 5–14</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            अभ्यासः — Visual Sanskrit Exercises
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-zinc-400 leading-relaxed">
            Observe each scene, compare all four picture cards, listen to authentic Sanskrit audio, and choose the matching complete Sanskrit sentence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="px-4 py-3 rounded-2xl bg-slate-50 dark:bg-zinc-800/80 border border-slate-200/80 dark:border-white/10 text-xs font-bold tabular-nums">
            <div className="text-slate-500 dark:text-zinc-400">
              {draftCount > 0 ? `Published Curriculum (${draftCount} Drafts)` : 'Published Curriculum'}
            </div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-white">
              {publishedCount} Ready · {totalReadyQuestions} Questions
            </div>
          </div>

          {onOpenAdmin && (
            <button
              type="button"
              onClick={() => {
                playPop();
                onOpenAdmin();
              }}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-bold cursor-pointer transition-colors"
            >
              <Settings2 className="w-4 h-4" />
              Manage Content
            </button>
          )}
        </div>
      </section>

      {/* Account Cloud Persistence Banner */}
      {profile ? (
        <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/25 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center gap-2.5 font-semibold text-emerald-900 dark:text-emerald-200">
            <CloudCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              Signed in as <strong className="font-devanagari">{profile.nickname}</strong> — every question and score saves permanently to your account across devices.
            </span>
          </div>
          {onOpenDashboard && (
            <button
              type="button"
              onClick={() => {
                playPop();
                onOpenDashboard();
              }}
              className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300 hover:underline cursor-pointer"
            >
              Open मम अध्ययनम् →
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-sky-50/80 dark:bg-sky-500/10 border border-sky-200/90 dark:border-sky-500/30 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
          <span className="font-semibold text-sky-950 dark:text-sky-200">
            Sign in to save your अभ्यासः scores permanently across devices, resume unfinished exercises, and join the Global Leaderboard!
          </span>
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-extrabold cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            Sign In / Create Account
          </button>
        </div>
      )}

      {/* Section Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter Abhyāsa sections"
        className="flex flex-wrap items-center gap-2"
      >
        {(
          [
            { id: 'all' as const, label: `All 4 Sections (${exercises.length})` },
            { id: 1 as const, label: 'Section 1 (1.1–1.7)' },
            { id: 2 as const, label: 'Section 2 (2.1–2.7)' },
            { id: 3 as const, label: 'Section 3 (3.1–3.7)' },
            { id: 4 as const, label: 'Section 4 (4.1–4.7)' },
          ] as const
        ).map((tab) => (
          <button
            key={String(tab.id)}
            type="button"
            role="tab"
            aria-selected={sectionFilter === tab.id}
            onClick={() => {
              playPop();
              setSectionFilter(tab.id);
            }}
            className={`min-h-[40px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-extrabold border transition-all cursor-pointer ${
              sectionFilter === tab.id
                ? 'bg-[#007AFF] text-white border-[#007AFF] shadow-xs'
                : 'bg-white dark:bg-[#1C1C1E] border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:border-sky-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Grouped Sections 1 to 4 */}
      <div className="space-y-10">
        {visibleSections.map((sec) => {
          const secExercises = exercises.filter((ex) => ex.section === sec.section);
          if (secExercises.length === 0) return null;
          const secPublished = secExercises.filter((e) => e.status === 'published').length;

          return (
            <section key={sec.section} className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-white/10">
                <div>
                  <div className="flex items-center gap-2 text-xs font-extrabold text-[#007AFF] dark:text-[#0A84FF]">
                    <span className="font-devanagari text-sm">{sec.sanskrit}</span>
                    <AudioSpeakerButton
                      text={sec.sanskrit}
                      size="xs"
                      variant="subtle"
                      ariaLabel={`Listen to section heading ${sec.sanskrit}`}
                      title="Hear Sanskrit heading"
                    />
                    <span aria-hidden="true">·</span>
                    <span>{sec.rangeLabel}</span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                    {sec.english}
                  </h2>
                </div>
                <span className="text-xs font-bold text-slate-500 dark:text-zinc-400 tabular-nums">
                  {secPublished} published / {secExercises.length} exercises
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {secExercises.map((ex) => {
                  const isPublished = ex.status === 'published';
                  const cloudSummary = isPublished ? profile?.exerciseSummaries?.[ex.id] : undefined;
                  const inProgressAttempt = isPublished
                    ? attempts.find(
                        (a) => a.exerciseId === ex.id && a.status === 'in_progress' && a.mode === 'practice',
                      )
                    : undefined;
                  const localRec = isPublished && !profile ? savedLocalProgress[ex.id] : undefined;

                  const totalQ = ex.questions.length || ex.targetQuestionCount || 25;
                  const bestScore = cloudSummary?.bestScore ?? localRec?.bestScore ?? 0;
                  const latestScore = cloudSummary?.latestScore ?? localRec?.lastScore ?? null;
                  const attemptsCount = cloudSummary?.attemptsCount ?? localRec?.completedCount ?? 0;
                  const clampedBest = Math.min(bestScore, totalQ);
                  const pct =
                    inProgressAttempt && !cloudSummary
                      ? Math.min(100, Math.round((inProgressAttempt.answeredCount / totalQ) * 100))
                      : totalQ > 0
                        ? Math.min(100, Math.round((clampedBest / totalQ) * 100))
                        : 0;

                  const statusLabel = !isPublished
                    ? 'Draft · Not Scored'
                    : inProgressAttempt
                      ? `In progress (${inProgressAttempt.answeredCount}/${totalQ})`
                      : attemptsCount > 0
                        ? 'Completed'
                        : 'Not started';

                  return (
                    <motion.article
                      key={ex.id}
                      whileHover={{ y: -4 }}
                      transition={{ type: 'spring', stiffness: 380, damping: 26 }}
                      className={`bg-white dark:bg-[#1C1C1E] rounded-3xl border-2 overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow ${ACCENT_RING[ex.accentTheme]}`}
                    >
                      <div>
                        <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-zinc-900">
                          <SafeImage
                            src={ex.coverImageUrl}
                            alt={`${ex.titleEnglish} visual illustration`}
                            fallbackTitle={ex.titleEnglish}
                            fallbackAccent="#007AFF"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent" />
                          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-xl bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xs text-xs font-extrabold text-slate-900 dark:text-white shadow-xs tabular-nums">
                            अभ्यासः {ex.code}
                          </div>
                          <div
                            className={`absolute top-3 right-3 px-2.5 py-1 rounded-xl text-[11px] font-extrabold backdrop-blur-xs shadow-xs ${
                              isPublished
                                ? 'bg-emerald-600/90 text-white'
                                : 'bg-amber-500/95 text-white'
                            }`}
                          >
                            {isPublished
                              ? `${ex.questions.length} Questions`
                              : 'Draft · Not Scored'}
                          </div>
                          <AudioSpeakerButton
                            text={ex.titleDevanagari}
                            kind="sentence"
                            size="md"
                            variant="white"
                            ariaLabel={`Hear title ${ex.titleDevanagari}`}
                            title="Hear topic title"
                            className="absolute bottom-3 right-3 w-10 h-10 p-0"
                          />
                        </div>

                        <div className="p-5 space-y-2">
                          <h3 className="font-devanagari text-xl font-extrabold text-slate-900 dark:text-white leading-snug">
                            {ex.titleDevanagari}
                          </h3>
                          <div className="text-xs font-bold text-slate-700 dark:text-zinc-300">
                            {ex.titleEnglish}
                          </div>
                          <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                            {ex.subtitle}
                          </p>
                        </div>
                      </div>

                      <div className="px-5 pb-5 pt-2 space-y-3">
                        {isPublished ? (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                              <span className="text-slate-600 dark:text-zinc-300">{statusLabel}</span>
                              {attemptsCount > 0 ? (
                                <span className="text-slate-500 dark:text-zinc-400">
                                  Best {clampedBest}/{totalQ}
                                  {latestScore !== null
                                    ? ` · Latest ${Math.min(latestScore, totalQ)}/${totalQ}`
                                    : ''}{' '}
                                  · {attemptsCount}×
                                </span>
                              ) : clampedBest === totalQ && totalQ > 0 ? (
                                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Mastered
                                </span>
                              ) : null}
                            </div>
                            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#007AFF] to-emerald-500 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 px-3 py-2 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                            Draft exercise · Excluded from scores &amp; leaderboard until published by Admin.
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            playPop();
                            setActiveExerciseId(ex.id);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-extrabold shadow-xs cursor-pointer active:scale-[0.98] transition-all ${ACCENT_CTA[ex.accentTheme]}`}
                        >
                          {isPublished ? (
                            <>
                              <Play className="w-4 h-4 fill-current" />
                              {inProgressAttempt
                                ? `Resume (Q${inProgressAttempt.answeredCount + 1}/${totalQ})`
                                : attemptsCount > 0
                                  ? 'Practice Again'
                                  : `Start ${totalQ} Questions`}
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-4 h-4" />
                              Preview Sample Template
                            </>
                          )}
                        </button>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
