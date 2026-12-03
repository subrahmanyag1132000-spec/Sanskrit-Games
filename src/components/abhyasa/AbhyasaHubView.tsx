import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Play, Sparkles, Volume2, BookOpenCheck, Settings2 } from 'lucide-react';
import type { AbhyasaExercise } from '../../../shared/abhyasaTypes';
import { createSeedAbhyasaExercises } from '../../../shared/abhyasaSeedData';
import {
  AbhyasaExercisePlayer,
  loadAbhyasaProgress,
  type AbhyasaSavedRecord,
} from './AbhyasaExercisePlayer';
import { SafeImage } from '../SafeImage';
import { playPop, speakSanskrit } from '../../utils/sound';

interface AbhyasaHubViewProps {
  onExerciseReward?: (exercise: AbhyasaExercise, score: number, total: number) => void;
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

export const AbhyasaHubView: React.FC<AbhyasaHubViewProps> = ({
  onExerciseReward,
  onOpenAdmin,
}) => {
  const [exercises, setExercises] = useState<AbhyasaExercise[]>(() => createSeedAbhyasaExercises());
  const [activeExerciseId, setActiveExerciseId] = useState<string | null>(null);
  const [savedProgress, setSavedProgress] = useState<Record<string, AbhyasaSavedRecord>>(() =>
    loadAbhyasaProgress(),
  );

  useEffect(() => {
    let mounted = true;
    fetch('/api/abhyasa/exercises')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { exercises?: AbhyasaExercise[] } | null) => {
        if (mounted && data?.exercises && data.exercises.length === 7) {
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
          setSavedProgress(loadAbhyasaProgress());
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onExerciseComplete={(ex, score, total) => {
          setSavedProgress(loadAbhyasaProgress());
          onExerciseReward?.(ex, score, total);
        }}
      />
    );
  }

  const publishedCount = exercises.filter((e) => e.status === 'published').length;
  const totalReadyQuestions = exercises.reduce(
    (sum, ex) => sum + (ex.status === 'published' ? ex.questions.length : 0),
    0,
  );

  return (
    <div className="space-y-8">
      {/* Apple HIG Header Banner */}
      <section className="bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/10 rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-bold text-[#007AFF] dark:text-[#0A84FF]">
            <BookOpenCheck className="w-4 h-4" />
            <span>Visual Sanskrit Practice</span>
            <span aria-hidden="true">·</span>
            <span>Ages 5–14</span>
            <span aria-hidden="true">·</span>
            <span>Picture &amp; Sentence Learning</span>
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
            <div className="text-slate-500 dark:text-zinc-400">Ready Exercises</div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-white">
              {publishedCount} / 7 · {totalReadyQuestions} Questions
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

      {/* 7 Visual Exercise Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {exercises.map((ex) => {
          const rec = savedProgress[ex.id];
          const isPublished = ex.status === 'published';
          const pct = rec && rec.totalQuestions > 0 ? Math.round((rec.bestScore / rec.totalQuestions) * 100) : 0;

          return (
            <motion.article
              key={ex.id}
              whileHover={{ y: -4 }}
              transition={{ type: 'spring', stiffness: 380, damping: 26 }}
              className={`bg-white dark:bg-[#1C1C1E] rounded-3xl border-2 overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow ${ACCENT_RING[ex.accentTheme]}`}
            >
              <div>
                {/* Cover Artwork */}
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-zinc-900">
                  <SafeImage
                    src={ex.coverImageUrl}
                    alt={`${ex.titleEnglish} visual illustration`}
                    fallbackTitle={ex.titleEnglish}
                    fallbackAccent="#007AFF"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent" />
                  <div className="absolute top-3 left-3 px-2.5 py-1 rounded-xl bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xs text-xs font-extrabold text-slate-900 dark:text-white shadow-xs">
                    अभ्यासः {ex.number}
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
                      : `Draft · ${ex.questions.length} Samples`}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakSanskrit(ex.titleDevanagari, undefined, 'sentence');
                    }}
                    aria-label={`Hear title ${ex.titleDevanagari}`}
                    className="absolute bottom-3 right-3 w-10 h-10 rounded-xl bg-white/90 hover:bg-white text-[#007AFF] flex items-center justify-center shadow-sm cursor-pointer active:scale-95 transition-transform"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Title & Description */}
                <div className="p-5 space-y-2">
                  <h2 className="font-devanagari text-xl font-extrabold text-slate-900 dark:text-white leading-snug">
                    {ex.titleDevanagari}
                  </h2>
                  <div className="text-xs font-bold text-slate-700 dark:text-zinc-300">
                    {ex.titleEnglish}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                    {ex.subtitle}
                  </p>
                </div>
              </div>

              {/* Saved Progress & Launch CTA */}
              <div className="px-5 pb-5 pt-2 space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                    <span className="text-slate-500 dark:text-zinc-400">
                      {rec
                        ? `Best: ${rec.bestScore}/${rec.totalQuestions} (${pct}%)`
                        : isPublished
                          ? 'Not practiced yet'
                          : 'Awaiting Ayanam import'}
                    </span>
                    {rec && rec.bestScore === rec.totalQuestions && (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Mastered
                      </span>
                    )}
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#007AFF] to-emerald-500 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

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
                      {rec ? 'Practice Again' : 'Start 25 Questions'}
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
    </div>
  );
};
