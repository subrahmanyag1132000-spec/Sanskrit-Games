import React, { Suspense, lazy, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  BookOpenCheck,
  CheckCircle2,
  CloudCheck,
  Eye,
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
import { ARCADE_TILE_SPRING } from '../ArcadeTileElements';
import { useLearnerAuth } from '../../contexts/LearnerAuthContext';
import { useDeveloperMode } from '../../contexts/DeveloperModeContext';
import { DeveloperEditTrigger } from '../developer/DeveloperEditTrigger';
import { playPop } from '../../utils/sound';
import { loadOfflineLessons, saveOfflineLessons } from '../../utils/offlineDb';

const AbhyasaVisualAuditModal = lazy(() =>
  import('./AbhyasaVisualAuditModal').then((m) => ({ default: m.AbhyasaVisualAuditModal })),
);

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

const ACCENT_SURFACE: Record<AbhyasaExercise['accentTheme'], string> = {
  sky: 'bg-gradient-to-b from-white via-white to-sky-50/75 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/35',
  emerald: 'bg-gradient-to-b from-white via-white to-emerald-50/75 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/35',
  rose: 'bg-gradient-to-b from-white via-white to-rose-50/75 dark:from-slate-900 dark:via-slate-900 dark:to-rose-950/35',
  amber: 'bg-gradient-to-b from-white via-white to-amber-50/75 dark:from-slate-900 dark:via-slate-900 dark:to-amber-950/35',
  violet: 'bg-gradient-to-b from-white via-white to-violet-50/75 dark:from-slate-900 dark:via-slate-900 dark:to-violet-950/35',
  teal: 'bg-gradient-to-b from-white via-white to-teal-50/75 dark:from-slate-900 dark:via-slate-900 dark:to-teal-950/35',
  orange: 'bg-gradient-to-b from-white via-white to-orange-50/75 dark:from-slate-900 dark:via-slate-900 dark:to-orange-950/35',
};

const ACCENT_FRAME: Record<AbhyasaExercise['accentTheme'], string> = {
  sky: 'bg-gradient-to-br from-sky-100/90 via-blue-50/80 to-indigo-100/70 dark:from-sky-950/70 dark:to-slate-900',
  emerald: 'bg-gradient-to-br from-emerald-100/90 via-green-50/80 to-teal-100/70 dark:from-emerald-950/70 dark:to-slate-900',
  rose: 'bg-gradient-to-br from-rose-100/90 via-pink-50/80 to-orange-100/70 dark:from-rose-950/70 dark:to-slate-900',
  amber: 'bg-gradient-to-br from-amber-100/90 via-yellow-50/80 to-orange-100/70 dark:from-amber-950/70 dark:to-slate-900',
  violet: 'bg-gradient-to-br from-violet-100/90 via-purple-50/80 to-sky-100/70 dark:from-violet-950/70 dark:to-slate-900',
  teal: 'bg-gradient-to-br from-teal-100/90 via-cyan-50/80 to-emerald-100/70 dark:from-teal-950/70 dark:to-slate-900',
  orange: 'bg-gradient-to-br from-orange-100/90 via-amber-50/80 to-rose-100/70 dark:from-orange-950/70 dark:to-slate-900',
};

const ACCENT_RING: Record<AbhyasaExercise['accentTheme'], string> = {
  sky: 'border-sky-200/90 dark:border-sky-500/35 hover:border-sky-400',
  emerald: 'border-emerald-200/90 dark:border-emerald-500/35 hover:border-emerald-400',
  rose: 'border-rose-200/90 dark:border-rose-500/35 hover:border-rose-400',
  amber: 'border-amber-200/90 dark:border-amber-500/35 hover:border-amber-400',
  violet: 'border-violet-200/90 dark:border-violet-500/35 hover:border-violet-400',
  teal: 'border-teal-200/90 dark:border-teal-500/35 hover:border-teal-400',
  orange: 'border-orange-200/90 dark:border-orange-500/35 hover:border-orange-400',
};

const ACCENT_BADGE: Record<AbhyasaExercise['accentTheme'], string> = {
  sky: 'bg-white/95 text-[#1D4ED8] dark:bg-slate-900/90 dark:text-sky-300',
  emerald: 'bg-white/95 text-[#15803D] dark:bg-slate-900/90 dark:text-emerald-300',
  rose: 'bg-white/95 text-[#BE123C] dark:bg-slate-900/90 dark:text-rose-300',
  amber: 'bg-white/95 text-[#B45309] dark:bg-slate-900/90 dark:text-amber-300',
  violet: 'bg-white/95 text-[#6D28D9] dark:bg-slate-900/90 dark:text-violet-300',
  teal: 'bg-white/95 text-[#0F766E] dark:bg-slate-900/90 dark:text-teal-300',
  orange: 'bg-white/95 text-[#C2410C] dark:bg-slate-900/90 dark:text-orange-300',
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
  const { getItemOverride, isDeveloperAuthenticated, isTemporaryDeveloper } = useDeveloperMode();
  const [exercises, setExercises] = useState<AbhyasaExercise[]>(() => createSeedAbhyasaExercises());
  const [localExerciseId, setLocalExerciseId] = useState<AbhyasaTopicId | null>(activeExerciseId);
  const [showVisualAudit, setShowVisualAudit] = useState(false);
  const [savedLocalProgress, setSavedLocalProgress] = useState<Record<string, AbhyasaSavedRecord>>(
    () => loadAbhyasaProgress(),
  );

  // Preserve unused prop references cleanly for backwards-compatible caller contract
  void selectedSection;
  void onSelectSection;

  useEffect(() => {
    setLocalExerciseId(activeExerciseId);
  }, [activeExerciseId]);

  useEffect(() => {
    let mounted = true;
    // Immediately hydrate any structured lessons cached in IndexedDB for fast offline startup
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

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 10_000) : null;
    fetch('/api/abhyasa/exercises', { signal: controller?.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { exercises?: AbhyasaExercise[] } | null) => {
        if (mounted && data?.exercises && data.exercises.length > 0) {
          setExercises(data.exercises);
          void saveOfflineLessons(data.exercises);
        }
      })
      .catch(() => {
        // Keep IndexedDB/seeded fallback cleanly
      })
      .finally(() => {
        if (timer !== null) window.clearTimeout(timer);
      });
    return () => {
      mounted = false;
      if (timer !== null) window.clearTimeout(timer);
      controller?.abort();
    };
  }, []);

  const currentExerciseId = onSelectExercise ? activeExerciseId : localExerciseId;

  const openExercise = (exId: AbhyasaTopicId, sec: 1 | 2 | 3 | 4) => {
    playPop();
    if (onSelectExercise) {
      onSelectExercise(exId, sec);
    } else {
      setLocalExerciseId(exId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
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
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }}
        onOpenDashboard={onOpenDashboard}
        onExerciseComplete={(ex, score, total) => {
          setSavedLocalProgress(loadAbhyasaProgress());
          onExerciseReward?.(ex, score, total);
        }}
      />
    );
  }

  const allExercises = [...exercises].sort((a, b) => a.number - b.number);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Parent Breadcrumb + Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              playPop();
              onBackHome?.();
            }}
            className="arcade-press glass-control inline-flex items-center gap-1.5 min-h-[42px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-100 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Home</span>
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-[#1D4ED8] dark:text-[#60A5FA]">
              <BookOpenCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Visual Practice</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{allExercises.length} Lessons</span>
            </div>
            <h1 className="text-lg sm:text-2xl font-extrabold leading-relaxed mt-0.5">
              <span lang="sa" className="sf-sanskrit-title">
                अभ्यासः
              </span>
            </h1>
          </div>
        </div>

        {(isDeveloperAuthenticated || isTemporaryDeveloper) && (
          <button
            type="button"
            onClick={() => {
              playPop();
              setShowVisualAudit(true);
            }}
            className="arcade-press glass-control inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold text-[#1D4ED8] dark:text-[#60A5FA] cursor-pointer shrink-0"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Visual Audit</span>
          </button>
        )}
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
            className="glass-hud w-full text-left rounded-2xl px-3.5 py-3 sm:px-4 flex items-center justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <CloudCheck className="w-5 h-5 text-[#15803D] dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#1D4ED8] dark:text-[#60A5FA] truncate">
                  {continueTarget.kind === 'resume_attempt'
                    ? `Resume · ${continueTarget.topicCode} · Q${continueTarget.nextQuestionNumber}/${continueTarget.totalQuestions}`
                    : `Up Next · ${continueTarget.topicCode}`}
                </div>
                <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-relaxed">
                  <span lang="sa" className="sf-sanskrit-title-sm mr-1">
                    {continueTarget.titleDevanagari}
                  </span>{' '}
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
          className="arcade-press w-full text-left rounded-2xl bg-[#EFF6FF]/55 dark:bg-[#1E3A8A]/40 backdrop-blur-md border border-[#BFDBFE]/80 dark:border-[#3B82F6]/35 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-xs sm:text-sm cursor-pointer hover:border-[#3B82F6] transition-colors duration-300"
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

      {/* Vertical full-width stack on mobile, responsive multi-column grid on tablet/desktop */}
      <section aria-label="Abhyāsa lessons">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 sm:gap-4 w-full">
          {allExercises.map((ex, idx) => {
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
                  initial={{ opacity: 0.92, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  whileHover={{ y: -3, scale: 1.01 }}
                  whileTap={{ y: 2, scale: 0.985 }}
                  transition={{ ...ARCADE_TILE_SPRING, delay: idx < 4 ? idx * 0.035 : 0 }}
                  aria-label={`Open topic ${ex.code} ${ex.titleEnglish}`}
                  className={`group w-full h-full rounded-[22px] border-[1.5px] overflow-hidden flex flex-col justify-between cursor-pointer shadow-[0_8px_24px_-12px_rgba(15,23,42,0.18),0_2px_6px_-2px_rgba(15,23,42,0.08)] dark:shadow-[0_10px_28px_-14px_rgba(0,0,0,0.55)] hover:shadow-[0_14px_30px_-14px_rgba(29,78,216,0.25),0_4px_10px_-3px_rgba(15,23,42,0.1)] transition-[border-color,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${ACCENT_SURFACE[ex.accentTheme]} ${ACCENT_RING[ex.accentTheme]}`}
                >
                  <div>
                    {/* Uniform 3:2 full-bleed frame keeps 16:9 and 4:3 covers flush edge-to-edge with badges and controls */}
                    <div
                      className={`relative aspect-[3/2] w-full overflow-hidden ${ACCENT_FRAME[ex.accentTheme]}`}
                    >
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
                              className="w-full h-full object-cover object-center block"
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
                            className="w-full h-full object-cover object-center block group-hover:scale-[1.03] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                          />
                        );
                      })()}
                      <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-slate-950/30 via-slate-950/8 to-transparent pointer-events-none" />
                      <div
                        className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-xl text-xs font-extrabold shadow-sm tabular-nums ${ACCENT_BADGE[ex.accentTheme]}`}
                      >
                        {ex.code}
                      </div>
                      <div
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                        className="absolute top-2.5 right-2.5 z-10"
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
                        className="absolute bottom-2.5 right-2.5"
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

                    <div className="px-3.5 pt-3.5 pb-1.5 sm:px-3 sm:pt-3 sm:pb-1 space-y-1">
                      <h3 className="text-[17px] sm:text-base font-extrabold leading-relaxed">
                        <span lang="sa" className="sf-sanskrit-title-sm">
                          {ex.titleDevanagari}
                        </span>
                      </h3>
                      <div className="text-[13px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 line-clamp-2 sm:line-clamp-1 leading-snug">
                        {ex.titleEnglish}
                      </div>
                    </div>
                  </div>

                  <div className="px-3.5 pb-3.5 pt-2 sm:px-3 sm:pb-3 sm:pt-1.5 space-y-2.5 sm:space-y-2">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-[11px] font-bold tabular-nums">
                        <span className="text-slate-600 dark:text-slate-300 truncate">{statusLabel}</span>
                        {clampedBest === totalQ && totalQ > 0 && isPublished && (
                          <CheckCircle2 className="w-4 h-4 text-[#15803D] dark:text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <div className="h-2 sm:h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-[#212A3E] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#1D4ED8] to-[#10B981] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <span
                      className={`w-full min-h-[44px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm sm:text-xs font-extrabold whitespace-nowrap ${ACCENT_CTA[ex.accentTheme]}`}
                    >
                      {isPublished ? (
                        <>
                          <Play className="w-3.5 h-3.5 sm:w-3 sm:h-3 fill-current shrink-0" />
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
                          <Sparkles className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" />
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

      {showVisualAudit && (
        <Suspense fallback={null}>
          <AbhyasaVisualAuditModal
            exercises={exercises}
            onClose={() => setShowVisualAudit(false)}
          />
        </Suspense>
      )}
    </div>
  );
};
