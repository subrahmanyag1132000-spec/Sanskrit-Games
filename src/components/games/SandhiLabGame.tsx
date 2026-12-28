import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { QUESTION_STAGE_TRANSITION } from '../../utils/motionTokens';
import {
  RotateCcw,
  Trophy,
  Plus,
  ArrowRight,
  Zap,
  BookOpen,
} from 'lucide-react';
import {
  PANINI_SUTRAS,
  SANDHI_PUZZLES,
  type PaniniSutraInfo,
  type SandhiPuzzle,
  type SandhiTypeId,
} from '../../data/sanskritData';
import {
  playNextWordFrogCroak,
  playPop,
  playVictory,
  speakCompanionFeedback,
} from '../../utils/sound';
import { AudioSpeakerButton } from '../AudioSpeakerButton';
import { DeveloperEditTrigger } from '../developer/DeveloperEditTrigger';
import { FrogCompanionBanner, type CompanionMood } from '../FrogCompanionBanner';
import type { FrogFeedbackEmotion } from '../../../shared/frogFeedbackEngine';
import { MINI_TILE_SPRING } from '../ArcadeTileElements';

type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER' | 'SUTRA_GUIDE';
type LabMode = 'fuse' | 'missing' | 'identify-sutra';
type FusionCountOption = 8 | 12 | 20;

interface SandhiLabGameProps {
  onComplete: (score: number, starsEarned: number) => void;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const SUTRA_BY_ID: Record<SandhiTypeId, PaniniSutraInfo> = PANINI_SUTRAS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SandhiTypeId, PaniniSutraInfo>,
);

interface LabOption {
  id: string;
  devanagari: string;
  iast: string;
  sublabel?: string;
  secondaryDetail?: string;
  emoji?: string;
  isCorrect: boolean;
}

export const SandhiLabGame: React.FC<SandhiLabGameProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [labMode, setLabMode] = useState<LabMode>('fuse');
  const [fusionCount, setFusionCount] = useState<FusionCountOption>(12);
  const [sandhiFilter, setSandhiFilter] = useState<SandhiTypeId | 'all'>('all');
  const [showSutraClue, setShowSutraClue] = useState(true);
  const [puzzles, setPuzzles] = useState<SandhiPuzzle[]>([]);
  const [roundIdx, setRoundIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [firstTryCount, setFirstTryCount] = useState(0);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'correct' | 'wrong'; text: string } | null>(null);
  const [companionMood, setCompanionMood] = useState<CompanionMood>('idle');
  const [companionEmotion, setCompanionEmotion] = useState<FrogFeedbackEmotion | undefined>(undefined);
  const [companionHeadline, setCompanionHeadline] = useState<string | null>(null);
  const [mouthOpen, setMouthOpen] = useState(0);
  const [reactionKey, setReactionKey] = useState(0);
  const hopTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (hopTimerRef.current !== null) {
        window.clearTimeout(hopTimerRef.current);
      }
    };
  }, []);

  const totalRounds = puzzles.length;
  const currentPuzzle = puzzles[roundIdx];
  const currentSutra = currentPuzzle ? SUTRA_BY_ID[currentPuzzle.sandhiType] : null;

  const options = useMemo<LabOption[]>(() => {
    if (!currentPuzzle || !currentSutra) return [];

    const validateAndFinalize = (candidates: LabOption[]): LabOption[] => {
      const seenDev = new Set<string>();
      const unique: LabOption[] = [];
      let correctCount = 0;

      for (const item of candidates) {
        const key = item.devanagari.trim();
        if (seenDev.has(key)) continue;
        if (item.isCorrect) {
          if (correctCount >= 1) continue;
          correctCount += 1;
        }
        seenDev.add(key);
        unique.push(item);
      }

      // Guarantee the correct answer is always present exactly once
      if (correctCount !== 1) {
        const correctItem = candidates.find((c) => c.isCorrect);
        if (correctItem) {
          return shuffle([correctItem, ...unique.filter((u) => !u.isCorrect).slice(0, 2)]);
        }
      }
      return shuffle(unique);
    };

    if (labMode === 'fuse') {
      return validateAndFinalize([
        {
          id: 'correct',
          devanagari: currentPuzzle.result.devanagari,
          iast: currentPuzzle.result.iast,
          isCorrect: true,
        },
        ...currentPuzzle.distractors.map((d, idx) => ({
          id: `dist-${idx}`,
          devanagari: d.devanagari,
          iast: d.iast,
          isCorrect: false,
        })),
      ]);
    }

    if (labMode === 'missing') {
      return validateAndFinalize([
        {
          id: 'correct',
          devanagari: currentPuzzle.partB.devanagari,
          iast: currentPuzzle.partB.iast,
          sublabel: currentPuzzle.partB.english,
          emoji: currentPuzzle.partB.emoji,
          isCorrect: true,
        },
        ...currentPuzzle.missingDistractors.map((d, idx) => ({
          id: `mdist-${idx}`,
          devanagari: d.devanagari,
          iast: d.iast,
          sublabel: d.english,
          emoji: d.emoji,
          isCorrect: false,
        })),
      ]);
    }

    // identify-sutra mode: pick the matching Sandhi Name + Pāṇini Sūtra with 2 distinct Pāṇini Sūtra distractors
    const otherSutras = shuffle(PANINI_SUTRAS.filter((s) => s.id !== currentSutra.id)).slice(0, 2);
    return validateAndFinalize(
      [currentSutra, ...otherSutras].map((s) => ({
        id: s.id,
        devanagari: s.sandhiDevanagari,
        iast: s.sandhiEnglish,
        sublabel: s.sutraDevanagari,
        secondaryDetail: `${s.sutraIast} · ${s.sutraRef}`,
        isCorrect: s.id === currentSutra.id,
      })),
    );
  }, [currentPuzzle, currentSutra, labMode]);

  const startGame = useCallback(
    (
      mode: LabMode = labMode,
      count: FusionCountOption = fusionCount,
      filter: SandhiTypeId | 'all' = sandhiFilter,
    ) => {
      playPop();
      setLabMode(mode);
      setFusionCount(count);
      setSandhiFilter(filter);

      // In identify-sutra mode, always draw across all Sandhi types so questions have variety
      const pool =
        mode === 'identify-sutra' || filter === 'all'
          ? SANDHI_PUZZLES
          : SANDHI_PUZZLES.filter((p) => p.sandhiType === filter);

      setPuzzles(shuffle(pool).slice(0, Math.min(count, pool.length)));
      setRoundIdx(0);
      setScore(0);
      setFirstTryCount(0);
      setWrongIds([]);
      setSolved(false);
      setFeedback(null);
      setCompanionMood('idle');
      setMouthOpen(0);
      setPhase('PLAYING');
    },
    [labMode, fusionCount, sandhiFilter],
  );

  const handleSelect = (opt: LabOption) => {
    if (solved || !currentPuzzle || !currentSutra) return;

    if (opt.isCorrect) {
      setSolved(true);
      setCompanionMood('correct');
      setReactionKey((k) => k + 1);
      const answerSpoken =
        labMode === 'identify-sutra'
          ? currentSutra.sutraDevanagari
          : currentPuzzle.result.devanagari;
      const selection = speakCompanionFeedback(
        'correct',
        ({ mouthOpen: nextMouth }) => {
          setMouthOpen(nextMouth);
        },
        {
          correctAnswerText: answerSpoken,
          correctAnswerKind: labMode === 'identify-sutra' ? 'sutra' : 'sanskrit',
          context: 'learning',
        },
      );
      setCompanionEmotion(selection.emotion);
      setCompanionHeadline(selection.spokenLine);

      const clean = wrongIds.length === 0;
      const gained = clean ? 150 : 75;
      const nextScore = score + gained;
      setScore(nextScore);
      if (clean) setFirstTryCount((c) => c + 1);

      setFeedback({
        type: 'correct',
        text: `${currentSutra.sandhiEnglish} (${currentSutra.sutraDevanagari}, ${currentSutra.sutraRef}) — ${currentPuzzle.ruleHint}`,
      });
    } else {
      setCompanionMood('wrong');
      setReactionKey((k) => k + 1);
      const selection = speakCompanionFeedback(
        'wrong',
        ({ mouthOpen: nextMouth }) => {
          setMouthOpen(nextMouth);
        },
        { context: 'learning' },
      );
      setCompanionEmotion(selection.emotion);
      setCompanionHeadline(selection.spokenLine);
      setWrongIds((prev) => (prev.includes(opt.id) ? prev : [...prev, opt.id]));
      setFeedback({
        type: 'wrong',
        text:
          labMode === 'identify-sutra'
            ? `${selection.expression.english} Look closely at the meeting sounds: ${currentPuzzle.ruleHint}`
            : `${selection.expression.english} Apply ${currentSutra.sutraDevanagari} (${currentSutra.sutraRef}): ${currentPuzzle.ruleHint}`,
      });
    }
  };

  const handleNext = () => {
    if (hopTimerRef.current !== null) {
      window.clearTimeout(hopTimerRef.current);
      hopTimerRef.current = null;
    }
    if (roundIdx + 1 >= totalRounds) {
      playPop();
      const ratio = firstTryCount / Math.max(1, totalRounds);
      const stars = ratio >= 0.8 ? 3 : ratio >= 0.5 ? 2 : 1;
      playVictory();
      onComplete(score, stars);
      setPhase('GAME_OVER');
    } else {
      playNextWordFrogCroak();
      setRoundIdx((i) => i + 1);
      setWrongIds([]);
      setSolved(false);
      setFeedback(null);
      setCompanionMood('hopping');
      setReactionKey((k) => k + 1);
      setMouthOpen(0);
      hopTimerRef.current = window.setTimeout(() => {
        hopTimerRef.current = null;
        setCompanionMood((curr) => (curr === 'hopping' ? 'idle' : curr));
      }, 480);
    }
  };

  const earnedStars = useMemo(() => {
    const ratio = firstTryCount / Math.max(1, totalRounds);
    return ratio >= 0.8 ? 3 : ratio >= 0.5 ? 2 : 1;
  }, [firstTryCount, totalRounds]);

  // ==================== PANINI SUTRA GUIDE VIEW ====================
  if (phase === 'SUTRA_GUIDE') {
    return (
      <div className="max-w-4xl mx-auto space-y-4 sm:space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div>
            <p className="text-xs sm:text-sm font-medium text-violet-700">
              Aṣṭādhyāyī Quick Reference <span aria-hidden="true">·</span> Ages 8–14
            </p>
            <h2 className="text-xl sm:text-3xl font-extrabold mt-1 leading-relaxed">
              <span lang="sa" className="sf-sanskrit-title">पाणिनीयानि सन्धिसूत्राणि</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Over 2,400 years ago, the Sanskrit scholar Pāṇini wrote super-short formulas called Sūtras that explain how sounds join together.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              playPop();
              setPhase('TITLE_MENU');
            }}
            className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Back to Sandhi Lab
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          {PANINI_SUTRAS.map((s) => (
            <article
              key={s.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2.5 sm:space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-extrabold text-slate-900">
                    {s.sandhiEnglish}
                  </h3>
                  <div className="font-devanagari text-sm font-semibold text-violet-700">
                    {s.sandhiDevanagari}
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                  {s.sutraRef}
                </span>
              </div>

              <div className="rounded-xl bg-violet-50/70 border border-violet-200/80 px-4 py-3">
                <div className="text-[11px] font-semibold text-violet-700">Pāṇini Sūtra</div>
                <div className="font-devanagari text-xl font-bold text-slate-900 mt-0.5">
                  {s.sutraDevanagari}
                </div>
                <div className="text-xs font-medium text-slate-600">{s.sutraIast}</div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">{s.simpleRule}</p>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <span className="font-devanagari font-bold text-slate-800 text-sm">{s.example}</span>
                <AudioSpeakerButton
                  text={s.sutraDevanagari}
                  phoneticHint={s.sutraIast}
                  kind="sutra"
                  size="xs"
                  variant="violet"
                  label="Hear Sūtra"
                  ariaLabel={`Hear Pāṇini Sūtra ${s.sutraDevanagari}`}
                />
              </div>
            </article>
          ))}
        </div>
      </div>
    );
  }

  // ==================== TITLE MENU ====================
  if (phase === 'TITLE_MENU') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-7 max-w-4xl mx-auto">
        <div className="flex flex-col md:flex-row gap-4 sm:gap-7 items-start">
          <div className="w-full md:w-5/12 space-y-3 shrink-0">
            <div className="aspect-[16/10] md:aspect-[4/3] rounded-xl overflow-hidden border border-slate-200">
              <img
                src="/src/assets/images/game_sandhi_lab_1795848754564.jpg"
                alt="Sandhi Sparks word fusion machine illustration"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                playPop();
                setPhase('SUTRA_GUIDE');
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] bg-violet-50 hover:bg-violet-100 text-violet-900 border border-violet-200 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-violet-700" />
              Read All 8 Pāṇini Sūtras
            </button>
          </div>

          <div className="flex-1 w-full space-y-4">
            <div>
              <p className="text-xs sm:text-sm font-medium text-violet-700">
                Ages 8–14 <span aria-hidden="true">·</span> {SANDHI_PUZZLES.length} Sandhi Puzzles <span aria-hidden="true">·</span> 8 Pāṇini Sūtras
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold mt-1 leading-relaxed flex flex-wrap items-baseline gap-2">
                <span lang="sa" className="sf-sanskrit-title">सन्धिक्रीडा</span>
                <span className="font-display text-sm sm:text-base font-semibold text-slate-500">Sandhi Sparks</span>
              </h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Combine Sanskrit words using real Pāṇini Aṣṭādhyāyī sūtras — from Savarṇa-Dīrgha and Guṇa to Vṛddhi, Yaṇ, Ayādi, Consonant, and Visarga Sandhis!
              </p>
            </div>

            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-500">Pick challenge mode</span>
                <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-xl gap-1">
                  {(
                    [
                      { id: 'fuse', label: 'Fuse Words' },
                      { id: 'missing', label: 'Missing Piece' },
                      { id: 'identify-sutra', label: 'Name Sandhi & Sūtra' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setLabMode(m.id)}
                      className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        labMode === m.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-500">Questions per round</span>
                <div className="inline-flex p-1 bg-slate-100 rounded-xl gap-1">
                  {([8, 12, 20] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setFusionCount(n)}
                      className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                        fusionCount === n ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {n} Questions
                    </button>
                  ))}
                </div>
              </div>

              {labMode !== 'identify-sutra' && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-500">Practice specific Sandhi</span>
                  <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap gap-1.5 pb-1 sm:pb-0">
                    <button
                      type="button"
                      onClick={() => setSandhiFilter('all')}
                      className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        sandhiFilter === 'all'
                          ? 'bg-violet-600 border-violet-600 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-violet-400'
                      }`}
                    >
                      All 8 Sandhis
                    </button>
                    {PANINI_SUTRAS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSandhiFilter(s.id)}
                        className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          sandhiFilter === s.id
                            ? 'bg-violet-600 border-violet-600 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-violet-400'
                        }`}
                      >
                        {s.sandhiEnglish.replace(' Sandhi', '')}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => startGame(labMode, fusionCount, sandhiFilter)}
              className="w-full sm:w-auto px-6 py-3 min-h-[44px] bg-violet-600 hover:bg-violet-700 text-white font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              Start Word Machine
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== GAME OVER ====================
  if (phase === 'GAME_OVER') {
    return (
      <div className="glass-panel rounded-2xl p-5 sm:p-8 max-w-2xl mx-auto text-center animate-pop">
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-violet-100/80 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300 flex items-center justify-center mx-auto mb-3.5">
          <Trophy className="w-7 h-7 sm:w-8 sm:h-8" />
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">Pāṇini Sandhi Master!</h2>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1.5">
          You completed {totalRounds} Sanskrit Sandhi challenges!
        </p>

        <div className="flex items-center justify-center gap-2 my-4 sm:my-6">
          {[1, 2, 3].map((n) => (
            <span key={n} className={`text-3xl sm:text-4xl ${n <= earnedStars ? '' : 'opacity-25 grayscale'}`}>
              ⭐
            </span>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 border-y border-slate-200/60 dark:border-white/10 py-4 mb-5 sm:mb-7 max-w-sm mx-auto">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Lab Score</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">{score}</div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">First-Try Sparks</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-violet-700 dark:text-violet-300 tabular-nums mt-0.5">
              {firstTryCount}/{totalRounds}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2.5 sm:gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => startGame(labMode, fusionCount, sandhiFilter)}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-violet-600 hover:bg-violet-700 text-white font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Play Again
          </button>
          <button
            type="button"
            onClick={() => setPhase('TITLE_MENU')}
            className="px-4 py-2.5 min-h-[44px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            Change Mode / Sandhi
          </button>
          <button
            type="button"
            onClick={() => setPhase('SUTRA_GUIDE')}
            className="px-4 py-2.5 min-h-[44px] bg-violet-50 hover:bg-violet-100 text-violet-900 font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            Sūtra Guide
          </button>
        </div>
      </div>
    );
  }

  // ==================== ACTIVE GAME STAGE ====================
  return (
    <div className="max-w-4xl mx-auto space-y-3.5 sm:space-y-5">
      {/* HUD */}
      <div className="glass-hud rounded-2xl px-3.5 sm:px-5 py-2.5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-4 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
          <span>
            Q <strong className="text-slate-900 dark:text-white">{roundIdx + 1}</strong>/{totalRounds}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span>
            Score: <strong className="text-violet-700 dark:text-violet-300">{score}</strong>
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          {labMode !== 'identify-sutra' && (
            <button
              type="button"
              onClick={() => setShowSutraClue((v) => !v)}
              className="px-2.5 sm:px-3 py-1.5 min-h-[36px] text-xs font-semibold text-violet-800 dark:text-violet-200 bg-violet-50/75 hover:bg-violet-100/85 dark:bg-violet-500/20 dark:hover:bg-violet-500/30 rounded-lg transition-colors duration-250 cursor-pointer whitespace-nowrap"
            >
              {showSutraClue ? 'Hide Sūtra' : 'Show Sūtra'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setPhase('SUTRA_GUIDE')}
            className="glass-control px-2.5 sm:px-3 py-1.5 min-h-[36px] text-xs font-semibold text-slate-700 dark:text-slate-100 rounded-lg cursor-pointer whitespace-nowrap"
          >
            Sūtra Guide
          </button>
          <button
            type="button"
            onClick={() => setPhase('TITLE_MENU')}
            className="glass-control px-2.5 sm:px-3 py-1.5 min-h-[36px] text-xs font-semibold text-slate-700 dark:text-slate-100 rounded-lg cursor-pointer whitespace-nowrap"
          >
            Options
          </button>
          <button
            type="button"
            onClick={() => startGame(labMode, fusionCount, sandhiFilter)}
            className="glass-control p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-600 dark:text-slate-200 rounded-lg cursor-pointer"
            aria-label="Restart Sandhi Lab"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Fusion Machine Stage */}
      {currentPuzzle && currentSutra && (
        <div className="glass-panel rounded-2xl p-3.5 sm:p-6 space-y-4 sm:space-y-6">
          {/* Sandhi Name & Pāṇini Sūtra Header Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 pb-3 sm:pb-4 border-b border-slate-200/60 dark:border-white/10">
            <div>
              <p className="text-[11px] sm:text-xs font-semibold text-violet-700 dark:text-violet-300">
                {labMode === 'fuse'
                  ? 'Fuse both words using Pāṇini’s Sandhi rule'
                  : labMode === 'missing'
                    ? 'Pick the missing second word to complete the Sandhi'
                    : 'Identify the Sandhi Name & Pāṇini Sūtra behind this fusion!'}
              </p>

              {(labMode !== 'identify-sutra' && showSutraClue) || solved ? (
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                    {currentSutra.sandhiEnglish}
                  </span>
                  <span className="font-devanagari text-sm sm:text-base font-bold text-violet-700 dark:text-violet-300">
                    ({currentSutra.sandhiDevanagari})
                  </span>
                </div>
              ) : (
                <div className="mt-1 font-display text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100">
                  Mystery Sandhi & Pāṇini Sūtra
                </div>
              )}
            </div>

            {((labMode !== 'identify-sutra' && showSutraClue) || solved) && (
              <div className="rounded-xl bg-violet-50 border border-violet-200 px-3 py-2 flex items-center justify-between gap-2.5 shrink-0">
                <div className="min-w-0">
                  <div className="text-[10px] sm:text-[11px] font-semibold text-violet-700">
                    Pāṇini Sūtra <span aria-hidden="true">·</span> {currentSutra.sutraRef}
                  </div>
                  <div className="font-devanagari text-base sm:text-lg font-bold text-slate-900 leading-tight">
                    {currentSutra.sutraDevanagari}{' '}
                    <span className="font-sans text-[11px] sm:text-xs font-medium text-slate-600">
                      ({currentSutra.sutraIast})
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <AudioSpeakerButton
                    text={currentSutra.sutraDevanagari}
                    phoneticHint={currentSutra.sutraIast}
                    kind="sutra"
                    audioItemKey={`sandhi:sutra:${currentSutra.id}`}
                    size="sm"
                    variant="violet"
                    ariaLabel={`Hear Pāṇini Sūtra ${currentSutra.sutraDevanagari}`}
                    title="Hear Pāṇini Sūtra"
                  />
                  <DeveloperEditTrigger
                    size="xs"
                    target={{
                      itemKey: `sandhi:sutra:${currentSutra.id}`,
                      sectionLabel: 'Games',
                      topicLabel: 'Sandhi Lab',
                      itemLabel: `Pāṇini Sūtra: ${currentSutra.sutraDevanagari}`,
                      sanskritText: currentSutra.sutraDevanagari,
                      phoneticHint: currentSutra.sutraIast,
                      supportsVisual: false,
                      supportsAudio: true,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Visual Sandhi Equation — 2-col Part A + Part B on mobile, horizontal row on md+ */}
          <motion.div
            key={`sandhi-eq-${roundIdx}-${currentPuzzle.id}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={QUESTION_STAGE_TRANSITION}
            className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:flex md:flex-row items-center justify-center gap-2 sm:gap-4"
          >
            {/* Part A */}
            <div className="w-full md:w-52 rounded-2xl bg-amber-50 border border-amber-200 p-2.5 sm:p-4 text-center">
              <div className="text-2xl sm:text-3xl mb-0.5" aria-hidden="true">
                {currentPuzzle.partA.emoji}
              </div>
              <div className="font-devanagari text-lg sm:text-2xl font-bold text-slate-900 break-words">
                {currentPuzzle.partA.devanagari}
              </div>
              <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mt-0.5 truncate">{currentPuzzle.partA.iast}</div>
              <div className="text-xs sm:text-sm font-bold text-amber-900 mt-0.5 truncate">{currentPuzzle.partA.english}</div>
              <div className="mt-1.5 flex items-center justify-center gap-1.5">
                <AudioSpeakerButton
                  text={currentPuzzle.partA.devanagari}
                  phoneticHint={currentPuzzle.partA.iast}
                  audioItemKey={`sandhi:${currentPuzzle.id}:partA`}
                  size="xs"
                  variant="amber"
                  label="Listen"
                  ariaLabel={`Hear first word ${currentPuzzle.partA.devanagari}`}
                />
                <DeveloperEditTrigger
                  size="xs"
                  target={{
                    itemKey: `sandhi:${currentPuzzle.id}:partA`,
                    sectionLabel: 'Games',
                    topicLabel: 'Sandhi Lab',
                    itemLabel: `Part A: ${currentPuzzle.partA.devanagari} (${currentPuzzle.partA.english})`,
                    sanskritText: currentPuzzle.partA.devanagari,
                    phoneticHint: currentPuzzle.partA.iast,
                    defaultEmoji: currentPuzzle.partA.emoji,
                    supportsVisual: true,
                    supportsAudio: true,
                  }}
                />
              </div>
            </div>

            <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>

            {/* Part B */}
            {labMode !== 'missing' || solved ? (
              <div className="w-full md:w-52 rounded-2xl bg-sky-50 border border-sky-200 p-2.5 sm:p-4 text-center animate-pop">
                <div className="text-2xl sm:text-3xl mb-0.5" aria-hidden="true">
                  {currentPuzzle.partB.emoji}
                </div>
                <div className="font-devanagari text-lg sm:text-2xl font-bold text-slate-900 break-words">
                  {currentPuzzle.partB.devanagari}
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-slate-500 mt-0.5 truncate">{currentPuzzle.partB.iast}</div>
                <div className="text-xs sm:text-sm font-bold text-sky-900 mt-0.5 truncate">{currentPuzzle.partB.english}</div>
                <div className="mt-1.5 flex items-center justify-center gap-1.5">
                  <AudioSpeakerButton
                    text={currentPuzzle.partB.devanagari}
                    phoneticHint={currentPuzzle.partB.iast}
                    audioItemKey={`sandhi:${currentPuzzle.id}:partB`}
                    size="xs"
                    variant="sky"
                    label="Listen"
                    ariaLabel={`Hear second word ${currentPuzzle.partB.devanagari}`}
                  />
                  <DeveloperEditTrigger
                    size="xs"
                    target={{
                      itemKey: `sandhi:${currentPuzzle.id}:partB`,
                      sectionLabel: 'Games',
                      topicLabel: 'Sandhi Lab',
                      itemLabel: `Part B: ${currentPuzzle.partB.devanagari} (${currentPuzzle.partB.english})`,
                      sanskritText: currentPuzzle.partB.devanagari,
                      phoneticHint: currentPuzzle.partB.iast,
                      defaultEmoji: currentPuzzle.partB.emoji,
                      supportsVisual: true,
                      supportsAudio: true,
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="w-full md:w-52 rounded-2xl bg-violet-50 border-2 border-dashed border-violet-300 p-2.5 sm:p-4 text-center flex flex-col items-center justify-center min-h-[118px] sm:min-h-[136px]">
                <Zap className="w-6 h-6 text-violet-500 mb-1" />
                <div className="font-display text-sm sm:text-lg font-bold text-violet-900">Missing Word?</div>
                <div className="text-[11px] sm:text-xs text-violet-700 mt-0.5">Choose below</div>
              </div>
            )}

            <div className="col-span-3 md:col-auto flex md:block items-center justify-center">
              <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-violet-100 text-violet-700 flex items-center justify-center shrink-0 rotate-90 md:rotate-0">
                <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            </div>

            {/* Result Output */}
            <div className="col-span-3 md:col-auto w-full md:w-56">
              {labMode !== 'fuse' || solved ? (
                <div
                  className={`w-full rounded-2xl p-3 sm:p-4 text-center border-2 transition-all ${
                    solved ? 'bg-emerald-50 border-emerald-400 animate-pop' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex md:flex-col items-center justify-center gap-2.5 md:gap-0">
                    <div className="text-2xl sm:text-3xl md:mb-1" aria-hidden="true">
                      {currentPuzzle.result.emoji}
                    </div>
                    <div>
                      <div className="font-devanagari text-xl sm:text-2xl font-bold text-slate-900">
                        {currentPuzzle.result.devanagari}
                      </div>
                      <div className="text-xs font-semibold text-slate-500 mt-0.5">{currentPuzzle.result.phonetic}</div>
                      <div className="text-xs sm:text-sm font-bold text-emerald-900 mt-0.5">{currentPuzzle.result.english}</div>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-center gap-1.5">
                    <AudioSpeakerButton
                      text={currentPuzzle.result.devanagari}
                      phoneticHint={currentPuzzle.result.phonetic}
                      audioItemKey={`sandhi:${currentPuzzle.id}:result`}
                      size="xs"
                      variant="emerald"
                      label="Listen"
                      ariaLabel={`Hear fused Sanskrit word ${currentPuzzle.result.devanagari}`}
                    />
                    <DeveloperEditTrigger
                      size="xs"
                      target={{
                        itemKey: `sandhi:${currentPuzzle.id}:result`,
                        sectionLabel: 'Games',
                        topicLabel: 'Sandhi Lab',
                        itemLabel: `Result: ${currentPuzzle.result.devanagari} (${currentPuzzle.result.english})`,
                        sanskritText: currentPuzzle.result.devanagari,
                        phoneticHint: currentPuzzle.result.phonetic,
                        defaultEmoji: currentPuzzle.result.emoji,
                        supportsVisual: true,
                        supportsAudio: true,
                      }}
                    />
                  </div>
                </div>
              ) : (
                <div className="w-full rounded-2xl bg-violet-50 border-2 border-dashed border-violet-300 p-3 sm:p-4 text-center flex flex-row md:flex-col items-center justify-center gap-2.5 md:gap-1 min-h-[68px] md:min-h-[136px]">
                  <div className="text-2xl sm:text-3xl" aria-hidden="true">
                    {currentPuzzle.result.emoji}
                  </div>
                  <div>
                    <div className="font-display text-sm sm:text-base font-bold text-violet-950">
                      = {currentPuzzle.result.english}
                    </div>
                    <div className="text-[11px] sm:text-xs font-medium text-violet-700">Pick the fused Sanskrit word!</div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>

          {/* Tactile 3D Choice Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-4 pt-1">
            {options.map((opt) => {
              const isWrong = wrongIds.includes(opt.id);
              const isWinner = solved && opt.isCorrect;
              const isInteractive = !solved && !isWrong;

              return (
                <motion.button
                  key={opt.id}
                  type="button"
                  disabled={solved}
                  onClick={() => handleSelect(opt)}
                  whileHover={isInteractive ? { y: -4, scale: 1.02 } : undefined}
                  whileTap={isInteractive ? { y: 2, scale: 0.98 } : undefined}
                  transition={MINI_TILE_SPRING}
                  className={`p-3.5 sm:p-5 rounded-[18px] sm:rounded-[22px] border-2 text-center transition-shadow min-h-[84px] sm:min-h-[116px] flex flex-col items-center justify-center will-change-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 ${
                    isWinner
                      ? 'bg-gradient-to-b from-emerald-500 to-emerald-600 border-emerald-700 text-white shadow-[0_5px_0_#047857] ring-4 ring-emerald-300/70'
                      : isWrong
                        ? 'bg-slate-50 border-rose-200 text-slate-400 opacity-70 shadow-[0_3px_0_#FDA4AF]'
                        : 'bg-gradient-to-b from-white to-violet-50/75 border-violet-300 hover:border-violet-400 text-slate-900 shadow-[0_5px_0_#7C3AED,0_10px_18px_-8px_rgba(124,58,237,0.22)] hover:shadow-[0_7px_0_#6D28D9,0_14px_24px_-8px_rgba(124,58,237,0.3)] active:shadow-[0_2px_0_#6D28D9] cursor-pointer'
                  }`}
                >
                  {opt.emoji && <span className="text-xl sm:text-2xl mb-0.5">{opt.emoji}</span>}
                  <span
                    className={`font-devanagari font-extrabold break-words max-w-full ${
                      labMode === 'identify-sutra' ? 'text-lg sm:text-2xl' : 'text-xl sm:text-3xl'
                    }`}
                  >
                    {opt.devanagari}
                  </span>
                  <span className={`text-xs font-bold mt-0.5 ${isWinner ? 'text-emerald-100' : 'text-slate-600'}`}>
                    {opt.iast}
                  </span>
                  {opt.sublabel && (
                    <span
                      className={`mt-1 text-xs sm:text-sm font-devanagari font-extrabold ${
                        isWinner ? 'text-amber-200' : 'text-violet-700'
                      }`}
                    >
                      {opt.sublabel}
                    </span>
                  )}
                  {opt.secondaryDetail && (
                    <span className={`text-[11px] mt-0.5 ${isWinner ? 'text-emerald-100' : 'text-slate-500'}`}>
                      {opt.secondaryDetail}
                    </span>
                  )}
                </motion.button>
              );
            })}
          </div>

          {/* Interactive Frog Companion Feedback & Next Button */}
          <div className="space-y-3 pt-2.5 border-t border-slate-100">
            <FrogCompanionBanner
              mood={companionMood}
              mouthOpen={mouthOpen}
              emotion={companionEmotion}
              reactionKey={reactionKey}
              message={
                companionMood === 'correct'
                  ? companionHeadline || 'उत्तमम्!'
                  : companionMood === 'wrong'
                    ? companionHeadline || 'पुनः प्रयत्नं करोतु!'
                    : companionMood === 'hopping'
                      ? 'Croak! Croak! Hopping to the next Sandhi!'
                      : 'Choose the right Sandhi match — Manduka is cheering you on!'
              }
              subtext={feedback?.text}
            />

            {solved && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleNext}
                  className="w-full sm:w-auto px-5 py-2.5 min-h-[44px] bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {roundIdx + 1 >= totalRounds ? 'See Results' : 'Next Sandhi →'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
