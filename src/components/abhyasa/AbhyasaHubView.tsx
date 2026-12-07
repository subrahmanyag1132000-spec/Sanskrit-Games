import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  CloudCheck,
  Play,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { AbhyasaExercise, AbhyasaTopicId } from '../../../shared/abhyasaTypes';
import { createSeedAbhyasaExercises } from '../../../shared/abhyasaSeedData';
import {
  AbhyasaExercisePlayer,
  loadAbhyasaProgress,
  loadGuestExerciseDraft,
  type AbhyasaSavedRecord,
} from './AbhyasaExercisePlayer';
import { AudioSpeakerButton } from '../AudioSpeakerButton';
import { SafeImage } from '../SafeImage';
import { ARCADE_TILE_SPRING, PALETTE_STYLES, TileProgressBar } from '../ArcadeTileElements';
import { useLearnerAuth } from '../../contexts/LearnerAuthContext';
import { useDeveloperMode } from '../../contexts/DeveloperModeContext';
import { DeveloperEditTrigger } from '../developer/DeveloperEditTrigger';
import { playPop } from '../../utils/sound';

interface AbhyasaHubViewProps {
  selectedSection?: 1 | 2 | 3 | 4 | null;
  activeExerciseId?: AbhyasaTopicId | null;
  onSelectSection?: (section: 1 | 2 | 3 | 4 | null) => void;
  onSelectExercise?: (exerciseId: AbhyasaTopicId, section: 1 | 2 | 3 | 4) => void;
  onExitExercise?: (section: 1 | 2 | 3 | 4) => void;
  onBackHome?: () => void;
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
  sky: 'bg-[#1D4ED8] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#1E3A8A]',
  emerald: 'bg-[#15803D] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#14532D]',
  rose: 'bg-[#E11D48] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#9F1239]',
  amber: 'bg-[#D97706] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#92400E]',
  violet: 'bg-[#6D28D9] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#4C1D95]',
  teal: 'bg-[#0F766E] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#115E59]',
  orange: 'bg-[#EA580C] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#9A3412]',
};

const SECTION_META: Array<{
  section: 1 | 2 | 3 | 4;
  sanskrit: string;
  english: string;
  shortTitle: string;
  rangeLabel: string;
  palette: keyof typeof PALETTE_STYLES;
  emoji: string;
}> = [
  {
    section: 1,
    sanskrit: 'प्रथमः विभागः',
    english: 'Introductions & Demonstratives',
    shortTitle: 'Section 1',
    rangeLabel: '1.1 – 1.5',
    palette: 'sky',
    emoji: '👋',
  },
  {
    section: 2,
    sanskrit: 'द्वितीयः विभागः',
    english: 'Pronouns & Yes/No Questions',
    shortTitle: 'Section 2',
    rangeLabel: '2.1 – 2.2',
    palette: 'teal',
    emoji: '🗣️',
  },
  {
    section: 3,
    sanskrit: 'तृतीयः विभागः',
    english: 'Objects, Places & Possession',
    shortTitle: 'Section 3',
    rangeLabel: '3.1 – 3.7',
    palette: 'amber',
    emoji: '🏡',
  },
  {
    section: 4,
    sanskrit: 'चतुर्थः विभागः',
    english: 'Action Verbs, Gender & Plurals',
    shortTitle: 'Section 4',
    rangeLabel: '4.1 – 4.7',
    palette: 'violet',
    emoji: '🚀',
  },
];

export const AbhyasaHubView: React.FC<AbhyasaHubViewProps> = ({
  selectedSection = null,
  activeExerciseId = null,
  onSelectSection,
  onSelectExercise,
  onExitExercise,
  onBackHome,
  onExerciseReward,
  onOpenDashboard,
  onOpenAdmin,
}) => {
  const { profile, attempts, continueTarget, openAuthModal } = useLearnerAuth();
  const { getItemOverride } = useDeveloperMode();
  const [exercises, setExercises] = useState<AbhyasaExercise[]>(() => createSeedAbhyasaExercises());
  const [localSection, setLocalSection] = useState<1 | 2 | 3 | 4 | null>(selectedSection);
  const [localExerciseId, setLocalExerciseId] = useState<AbhyasaTopicId | null>(activeExerciseId);
  const [savedLocalProgress, setSavedLocalProgress] = useState<Record<string, AbhyasaSavedRecord>>(
    () => loadAbhyasaProgress(),
  );

  useEffect(() => {
    setLocalSection(selectedSection);
  }, [selectedSection]);

  useEffect(() => {
    setLocalExerciseId(activeExerciseId);
  }, [activeExerciseId]);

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

  const currentSection = onSelectSection ? selectedSection : localSection;
  const currentExerciseId = onSelectExercise ? activeExerciseId : localExerciseId;

  const openSection = (sec: 1 | 2 | 3 | 4 | null) => {
    playPop();
    if (onSelectSection) {
      onSelectSection(sec);
    } else {
      setLocalSection(sec);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openExercise = (exId: AbhyasaTopicId, sec: 1 | 2 | 3 | 4) => {
    playPop();
    if (onSelectExercise) {
      onSelectExercise(exId, sec);
    } else {
      setLocalSection(sec);
      setLocalExerciseId(exId);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeExercise = exercises.find((e) => e.id === currentExerciseId) ?? null;

  if (activeExercise) {
    return (
      <AbhyasaExercisePlayer
        exercise={activeExercise}
        onExit={() => {
          setSavedLocalProgress(loadAbhyasaProgress());
          if (onExitExercise) {
            onExitExercise(activeExercise.section);
          } else {
            setLocalExerciseId(null);
            setLocalSection(activeExercise.section);
          }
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

  const activeSectionMeta = currentSection
    ? SECTION_META.find((s) => s.section === currentSection) ?? null
    : null;

  const sectionExercises = currentSection
    ? exercises.filter((ex) => ex.section === currentSection).sort((a, b) => a.number - b.number)
    : [];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Parent Breadcrumb + Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              playPop();
              if (currentSection !== null) {
                openSection(null);
              } else {
                onBackHome?.();
              }
            }}
            className="arcade-press inline-flex items-center gap-1.5 min-h-[42px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#182030] border border-slate-200 dark:border-white/12 hover:bg-slate-50 dark:hover:bg-[#212A3E] text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 transition-all cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{currentSection !== null ? 'All Sections' : 'Home'}</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1D4ED8] dark:text-[#60A5FA]">
              <BookOpenCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="font-devanagari">
                {activeSectionMeta ? activeSectionMeta.sanskrit : 'अभ्यासः'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeSectionMeta ? activeSectionMeta.rangeLabel : '4 Sections'}</span>
            </div>
            <h1 className="font-display text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight truncate">
              {activeSectionMeta
                ? `${activeSectionMeta.shortTitle} — ${activeSectionMeta.english}`
                : 'अभ्यासः — Visual Practice'}
            </h1>
          </div>
        </div>
      </div>

      {/* Compact Continue Learning Bar */}
      {profile ? (
        continueTarget && (
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.985 }}
            transition={ARCADE_TILE_SPRING}
            onClick={() => {
              const targetEx = exercises.find((e) => e.id === continueTarget.topicId);
              openExercise(continueTarget.topicId, targetEx?.section ?? (continueTarget.section as 1 | 2 | 3 | 4));
            }}
            className="bevel-highlight w-full text-left rounded-2xl bg-gradient-to-r from-[#EFF6FF] via-white to-emerald-50/85 dark:from-[#172554]/55 dark:via-[#182030] dark:to-emerald-950/35 border-2 border-[#BFDBFE] dark:border-[#3B82F6]/35 px-3.5 py-3 sm:px-4 flex items-center justify-between gap-3 cursor-pointer shadow-[0_4px_0_rgba(29,78,216,0.16)]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <CloudCheck className="w-5 h-5 text-[#15803D] dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#1D4ED8] dark:text-[#60A5FA] truncate">
                  {continueTarget.kind === 'resume_attempt'
                    ? `Resume Section ${continueTarget.section} · ${continueTarget.topicCode} · Q${continueTarget.nextQuestionNumber}/${continueTarget.totalQuestions}`
                    : `Up Next · Section ${continueTarget.section} · ${continueTarget.topicCode}`}
                </div>
                <div className="font-devanagari text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                  {continueTarget.titleDevanagari}{' '}
                  <span className="font-sans text-xs font-semibold text-slate-500 dark:text-slate-400">
                    ({continueTarget.titleEnglish})
                  </span>
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1D4ED8] text-white text-xs font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#1E3A8A] shrink-0 whitespace-nowrap">
              <Play className="w-3 h-3 fill-current" />
              Continue
            </span>
          </motion.button>
        )
      ) : (
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="arcade-press w-full text-left rounded-2xl bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 border border-[#BFDBFE] dark:border-[#3B82F6]/35 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-xs sm:text-sm cursor-pointer hover:border-[#3B82F6] transition-colors"
        >
          <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
            Sign in with Google to save &amp; resume अभ्यासः across devices
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1D4ED8] dark:text-[#60A5FA] shrink-0 whitespace-nowrap">
            <UserCheck className="w-3.5 h-3.5" />
            Sign in →
          </span>
        </button>
      )}

      {/* LEVEL 1: 4 Clean Section Tiles (Home -> अभ्यासः -> Section) */}
      {currentSection === null ? (
        <section aria-label="Abhyāsa curriculum sections">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
            {SECTION_META.map((sec) => {
              const secExs = exercises.filter((ex) => ex.section === sec.section);
              const publishedExs = secExs.filter((ex) => ex.status === 'published');
              const completedCount = publishedExs.filter((ex) => {
                if (profile) {
                  return profile.exerciseSummaries?.[ex.id]?.status === 'completed';
                }
                return (savedLocalProgress[ex.id]?.completedCount ?? 0) > 0;
              }).length;
              const style = PALETTE_STYLES[sec.palette];

              return (
                <motion.button
                  key={sec.section}
                  type="button"
                  onClick={() => openSection(sec.section)}
                  whileHover={{ y: -3, scale: 1.01 }}
                  whileTap={{ y: 2, scale: 0.975 }}
                  transition={ARCADE_TILE_SPRING}
                  className={`group text-left h-full rounded-[20px] sm:rounded-[24px] border-2 p-3.5 sm:p-4 flex flex-col justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${style.surface} ${style.border} ${style.shadow3D}`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl border-2 flex items-center justify-center text-lg sm:text-xl shrink-0 shadow-xs ${style.medallion}`}
                      >
                        {sec.emoji}
                      </span>
                      <span className={`text-[11px] font-extrabold tabular-nums ${style.accentText}`}>
                        {sec.rangeLabel}
                      </span>
                    </div>

                    <div>
                      <div className={`font-devanagari text-[11px] sm:text-xs font-bold ${style.accentText}`}>
                        {sec.sanskrit}
                      </div>
                      <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">
                        {sec.shortTitle}
                      </h2>
                      <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-snug line-clamp-2">
                        {sec.english}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <TileProgressBar
                      current={completedCount}
                      target={Math.max(1, publishedExs.length)}
                      trackClass="bg-slate-200/80 dark:bg-[#212A3E]"
                      fillClass="bg-gradient-to-r from-[#1D4ED8] to-[#10B981]"
                      statusText={`${publishedExs.length} topics`}
                      rightText={`${completedCount}/${publishedExs.length}`}
                    />
                    <div className="flex items-center justify-between text-xs font-extrabold text-slate-700 dark:text-slate-200 group-hover:text-[#1D4ED8] dark:group-hover:text-[#60A5FA] transition-colors">
                      <span>Open {sec.shortTitle}</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>
      ) : (
        /* LEVEL 2: Topics Inside Selected Section (Every Entire Tile is Clickable!) */
        <section aria-label={`Section ${currentSection} topics`} className="space-y-3">
          {/* Quick Section Switcher Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {SECTION_META.map((sec) => (
              <button
                key={sec.section}
                type="button"
                onClick={() => openSection(sec.section)}
                className={`arcade-press min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold border whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                  currentSection === sec.section
                    ? 'bg-[#1D4ED8] text-white border-[#1E40AF] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#1E3A8A]'
                    : 'bg-white dark:bg-[#182030] border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-[#60A5FA]'
                }`}
              >
                {sec.shortTitle} ({sec.rangeLabel})
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
            {sectionExercises.map((ex) => {
              const isPublished = ex.status === 'published';
              const cloudSummary = isPublished ? profile?.exerciseSummaries?.[ex.id] : undefined;
              const inProgressAttempt = isPublished
                ? attempts.find(
                    (a) => a.exerciseId === ex.id && a.status === 'in_progress' && a.mode === 'practice',
                  )
                : undefined;
              const guestDraft = isPublished && !profile ? loadGuestExerciseDraft(ex.id) : null;
              const localRec = isPublished && !profile ? savedLocalProgress[ex.id] : undefined;

              const totalQ = ex.questions.length || ex.targetQuestionCount || 25;
              const bestScore = cloudSummary?.bestScore ?? localRec?.bestScore ?? 0;
              const attemptsCount = cloudSummary?.attemptsCount ?? localRec?.completedCount ?? 0;
              const clampedBest = Math.min(bestScore, totalQ);
              const inProgressCount = inProgressAttempt?.answeredCount ?? guestDraft?.items.length ?? 0;
              const pct =
                inProgressCount > 0 && !cloudSummary
                  ? Math.min(100, Math.round((inProgressCount / totalQ) * 100))
                  : totalQ > 0
                    ? Math.min(100, Math.round((clampedBest / totalQ) * 100))
                    : 0;

              const statusLabel = !isPublished
                ? 'Draft'
                : inProgressCount > 0
                  ? `Q${inProgressCount}/${totalQ}`
                  : attemptsCount > 0
                    ? `Best ${clampedBest}/${totalQ}`
                    : `${totalQ} Qs`;

              return (
                <motion.div
                  key={ex.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openExercise(ex.id, ex.section)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openExercise(ex.id, ex.section);
                    }
                  }}
                  whileHover={{ y: -3, scale: 1.01 }}
                  whileTap={{ y: 2, scale: 0.975 }}
                  transition={ARCADE_TILE_SPRING}
                  aria-label={`Open topic ${ex.code} ${ex.titleEnglish}`}
                  className={`bevel-highlight group bg-white dark:bg-[#182030] rounded-[20px] sm:rounded-[22px] border-2 overflow-hidden flex flex-col justify-between shadow-[0_4px_0_rgba(15,23,42,0.07)] dark:shadow-[0_4px_0_rgba(0,0,0,0.4)] hover:shadow-md transition-shadow cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${ACCENT_RING[ex.accentTheme]}`}
                >
                  <div>
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-zinc-900">
                      {(() => {
                        const topicOv = getItemOverride(`abhyasa:${ex.id}:title`);
                        if (topicOv?.activeVisualMode === 'video' && topicOv.video?.url) {
                          return (
                            <video
                              src={topicOv.video.url}
                              muted
                              loop
                              autoPlay
                              playsInline
                              className="w-full h-full object-cover"
                            />
                          );
                        }
                        return (
                          <SafeImage
                            src={
                              topicOv?.activeVisualMode === 'image' && topicOv.image?.url
                                ? topicOv.image.url
                                : ex.coverImageUrl
                            }
                            alt={`${ex.titleEnglish} visual illustration`}
                            fallbackTitle={ex.titleEnglish}
                            fallbackAccent="#007AFF"
                            className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                          />
                        );
                      })()}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                      <div className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-white/95 dark:bg-zinc-900/90 text-[10px] sm:text-xs font-extrabold text-slate-900 dark:text-white shadow-xs tabular-nums">
                        {ex.code}
                      </div>
                      <div
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                        className="absolute top-2 right-2 z-10"
                      >
                        <DeveloperEditTrigger
                          size="xs"
                          target={{
                            itemKey: `abhyasa:${ex.id}:title`,
                            sectionLabel: `Section ${ex.section}`,
                            topicLabel: `${ex.code} ${ex.titleEnglish}`,
                            itemLabel: `Topic: ${ex.titleDevanagari}`,
                            sanskritText: ex.titleDevanagari,
                            defaultImageUrl: ex.coverImageUrl,
                          }}
                        />
                      </div>
                      <div
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                        className="absolute bottom-1.5 right-1.5"
                      >
                        <AudioSpeakerButton
                          text={ex.titleDevanagari}
                          audioItemKey={`abhyasa:${ex.id}:title`}
                          kind="sentence"
                          size="sm"
                          variant="white"
                          ariaLabel={`Hear title ${ex.titleDevanagari}`}
                          title="Hear topic title"
                        />
                      </div>
                    </div>

                    <div className="p-2.5 sm:p-3 space-y-0.5">
                      <h3 className="font-devanagari text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-2">
                        {ex.titleDevanagari}
                      </h3>
                      <div className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-400 line-clamp-1">
                        {ex.titleEnglish}
                      </div>
                    </div>
                  </div>

                  <div className="px-2.5 pb-2.5 sm:px-3 sm:pb-3 pt-1 space-y-2">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold tabular-nums">
                        <span className="text-slate-600 dark:text-slate-300 truncate">{statusLabel}</span>
                        {clampedBest === totalQ && totalQ > 0 && isPublished && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#212A3E] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#1D4ED8] to-[#10B981] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <span
                      className={`w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap ${ACCENT_CTA[ex.accentTheme]}`}
                    >
                      {isPublished ? (
                        <>
                          <Play className="w-3 h-3 fill-current shrink-0" />
                          <span className="truncate">
                            {inProgressCount > 0
                              ? `Resume Q${inProgressCount + 1}`
                              : attemptsCount > 0
                                ? 'Practice Again'
                                : 'Start'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3 h-3 shrink-0" />
                          <span>Preview</span>
                        </>
                      )}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
