import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  Sparkles,
  Star,
} from 'lucide-react';
import { MandukaFrog } from './MandukaFrog';
import { ARCADE_TILE_SPRING } from './ArcadeTileElements';
import { PROGRESS_BAR_TRANSITION } from '../utils/motionTokens';
import { playPop } from '../utils/sound';

interface HomeDailyPathCardProps {
  lessonStepDone: boolean;
  lessonStepLabel: string;
  lessonStepSub: string;
  wordsStepDone: boolean;
  learnedWordCount: number;
  dailyQuizDone: boolean;
  dailyStreak: number;
  onStartLesson: () => void;
  onExploreWords: () => void;
  onStartDailyQuiz: () => void;
}

export const HomeDailyPathCard: React.FC<HomeDailyPathCardProps> = ({
  lessonStepDone,
  lessonStepLabel,
  lessonStepSub,
  wordsStepDone,
  learnedWordCount,
  dailyQuizDone,
  dailyStreak,
  onStartLesson,
  onExploreWords,
  onStartDailyQuiz,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const steps = [
    {
      id: 'lesson',
      number: '1',
      sanskrit: 'अभ्यासः',
      title: lessonStepLabel,
      subtitle: lessonStepSub,
      done: lessonStepDone,
      icon: BookOpenCheck,
      accentBg: 'bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8]',
      surface:
        'border-blue-200/90 dark:border-blue-500/35 bg-gradient-to-b from-[#EFF6FF] to-white dark:from-[#17294A]/70 dark:to-[#151F33] hover:border-blue-400',
      badgeText: 'text-[#1D4ED8] dark:text-[#60A5FA]',
      action: onStartLesson,
      ctaLabel: lessonStepDone ? 'Done' : 'Start',
    },
    {
      id: 'words',
      number: '2',
      sanskrit: 'शब्दाः',
      title: 'Explore Words',
      subtitle: `${learnedWordCount} learned · Flashcards`,
      done: wordsStepDone,
      icon: BookOpen,
      accentBg: 'bg-gradient-to-br from-[#14B8A6] to-[#0F766E]',
      surface:
        'border-teal-200/90 dark:border-teal-500/35 bg-gradient-to-b from-[#F0FDFA] to-white dark:from-[#113131]/70 dark:to-[#151F33] hover:border-teal-400',
      badgeText: 'text-[#0F766E] dark:text-teal-300',
      action: onExploreWords,
      ctaLabel: wordsStepDone ? 'Done' : 'Open',
    },
    {
      id: 'daily',
      number: '3',
      sanskrit: 'दैनिकम्',
      title: 'Daily Quiz',
      subtitle: dailyQuizDone
        ? `Completed · ${dailyStreak}d streak`
        : '5 quick fun questions',
      done: dailyQuizDone,
      icon: Star,
      accentBg: 'bg-gradient-to-br from-[#F59E0B] to-[#EA580C]',
      surface:
        'border-amber-200/90 dark:border-amber-500/35 bg-gradient-to-b from-[#FFFBEB] to-white dark:from-[#2F2112]/70 dark:to-[#151F33] hover:border-amber-400',
      badgeText: 'text-[#B45309] dark:text-amber-300',
      action: onStartDailyQuiz,
      ctaLabel: dailyQuizDone ? 'Done' : 'Play',
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const pct = Math.round((completedCount / steps.length) * 100);
  const allDone = completedCount === steps.length;

  return (
    <section
      aria-label="Today's Guided Learning Path"
      className="rounded-[22px] sm:rounded-[26px] border-2 border-sky-200/80 dark:border-sky-500/25 bg-gradient-to-br from-white via-[#F5FAFF] to-[#FFFBEB] dark:from-[#152035] dark:via-[#141E31] dark:to-[#1D2030] p-3.5 sm:p-4.5 shadow-[0_8px_24px_-16px_rgba(29,78,216,0.22)] space-y-3"
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            aria-hidden="true"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-[#DBEAFE] via-[#CCFBF1] to-[#FEF9C3] dark:from-[#1E3A8A]/70 dark:to-[#134E4A]/70 border border-white/90 dark:border-sky-400/25 flex items-center justify-center shrink-0 sf-gentle-hop"
          >
            <MandukaFrog pose={allDone ? 'happy' : 'idle'} className="w-8 h-7 sm:w-9 sm:h-8" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight flex flex-wrap items-baseline gap-1.5">
              <span lang="sa" className="font-devanagari text-[#1D4ED8] dark:text-[#60A5FA]">
                अद्यतनः पाठः
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600 text-xs">
                ·
              </span>
              <span className="font-display text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                Today&apos;s Path
              </span>
            </h2>
            <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 leading-snug truncate">
              {allDone
                ? 'Amazing job! You completed all 3 steps today.'
                : '3 small steps to build a happy Sanskrit habit.'}
            </p>
          </div>
        </div>

        <div className="text-right shrink-0 tabular-nums">
          <div className="inline-flex items-center gap-1 text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
            {allDone && <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-hidden="true" />}
            <span>{completedCount}/3</span>
          </div>
          <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
            {allDone ? 'Complete' : 'Today'}
          </div>
        </div>
      </div>

      {/* Smooth Progress Bar */}
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Daily learning path progress"
        className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-700/60 overflow-hidden"
      >
        <motion.div
          initial={false}
          animate={{ width: `${Math.max(allDone ? 100 : pct, completedCount === 0 ? 4 : pct)}%` }}
          transition={PROGRESS_BAR_TRANSITION}
          className={`h-full rounded-full ${
            allDone
              ? 'bg-gradient-to-r from-[#10B981] via-[#F59E0B] to-[#3B82F6]'
              : 'bg-gradient-to-r from-[#2563EB] via-[#0D9488] to-[#F59E0B]'
          }`}
        />
      </div>

      {/* 3 Guided Step Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5">
        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <motion.button
              key={step.id}
              type="button"
              onClick={() => {
                playPop();
                step.action();
              }}
              whileHover={prefersReducedMotion ? undefined : { y: -2, scale: 1.01 }}
              whileTap={prefersReducedMotion ? undefined : { y: 1, scale: 0.985 }}
              transition={ARCADE_TILE_SPRING}
              className={`group w-full min-h-[58px] text-left rounded-2xl border-[1.5px] px-3 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${
                step.done
                  ? 'border-emerald-300/90 dark:border-emerald-500/40 bg-emerald-50/75 dark:bg-emerald-950/35'
                  : step.surface
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 shadow-xs ${
                    step.done ? 'bg-[#15803D]' : step.accentBg
                  }`}
                >
                  {step.done ? <CheckCircle2 className="w-4.5 h-4.5" /> : <Icon className="w-4 h-4" />}
                </span>
                <div className="min-w-0">
                  <div className={`text-[10px] font-bold leading-tight truncate ${step.done ? 'text-[#15803D] dark:text-emerald-300' : step.badgeText}`}>
                    Step {step.number} · <span lang="sa" className="font-devanagari">{step.sanskrit}</span>
                  </div>
                  <div className="text-xs sm:text-[13px] font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                    {step.title}
                  </div>
                  <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 leading-tight truncate">
                    {step.subtitle}
                  </div>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-0.5 text-[11px] font-extrabold whitespace-nowrap shrink-0 ${
                  step.done ? 'text-[#15803D] dark:text-emerald-300' : step.badgeText
                }`}
              >
                {step.ctaLabel}
                {!step.done && (
                  <ArrowRight
                    className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                )}
              </span>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
};
