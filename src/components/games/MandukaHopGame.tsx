import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  MOTION_EASE_SMOOTH,
  QUESTION_STAGE_TRANSITION,
} from '../../utils/motionTokens';
import {
  RotateCcw,
  Trophy,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Volume2,
  Loader2,
  Star,
  Clock,
  Compass,
} from 'lucide-react';
import {
  CATEGORIES,
  SANSKRIT_WORDS,
  type SanskritWord,
  type WordCategory,
} from '../../data/sanskritData';
import {
  getSpeechPlaybackState,
  playHop,
  playNextWordFrogCroak,
  playPop,
  playPreparedSanskritClue,
  playVictory,
  prepareSanskritClueAudio,
  speakCompanionFeedback,
  speakSanskrit,
  subscribeSpeechPlaybackState,
  type SpeechPlaybackState,
} from '../../utils/sound';
import { useStarEconomy } from '../../contexts/StarEconomyContext';
import { useLearnerAuth } from '../../contexts/LearnerAuthContext';
import { DeveloperEditTrigger } from '../developer/DeveloperEditTrigger';
import { MandukaFrog, type FrogPose } from '../MandukaFrog';
import type { FrogFeedbackEmotion } from '../../../shared/frogFeedbackEngine';
import { WordVisual } from '../WordVisual';
import {
  deduplicateWordsByMeaning,
  generateContextQuizOptions,
  getWordTopicLabel,
  validateQuizOptions,
} from '../../utils/quizOptions';
import {
  formatCooldownDuration,
  selectEligibleRecognitionWords,
  type WordRecognitionHistoryState,
} from '../../../shared/wordRecognitionHistory';

type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER' | 'COOLDOWN_WAIT';
type ReadingMode = 'with-sounds' | 'devanagari-only';
type RoundCountOption = 8 | 12 | 16;

interface MandukaHopGameProps {
  onComplete: (score: number, starsEarned: number) => void;
}

interface Point {
  x: number;
  y: number;
}

interface FrogFlight {
  id: number;
  kind: 'idle' | 'correct' | 'wrong';
  from: Point;
  to: Point;
}

interface RoundQuestion {
  target: SanskritWord;
  topicLabel: string;
  options: SanskritWord[];
}

interface BuiltRoundsResult {
  rounds: RoundQuestion[];
  eligibleCount: number;
  blockedCount: number;
  totalPoolCount: number;
  allExhausted: boolean;
  nextEligibleAtMs: number | null;
  remainingCooldownMs: number;
}

function getPoolForCategory(category: WordCategory | 'All'): SanskritWord[] {
  const rawPool =
    category === 'All'
      ? SANSKRIT_WORDS
      : SANSKRIT_WORDS.filter((w) => w.category === category);
  return deduplicateWordsByMeaning(rawPool);
}

function buildRounds(
  count: number,
  category: WordCategory | 'All',
  history: WordRecognitionHistoryState,
  nowMs = Date.now(),
): BuiltRoundsResult {
  const pool = getPoolForCategory(category);
  const selection = selectEligibleRecognitionWords({
    pool,
    count,
    history,
    nowMs,
  });

  const rounds = selection.selected.map((target) => {
    // Generate 1 correct + 3 strictly same-topic distractors and validate before displaying
    let options = generateContextQuizOptions(target, 3);
    if (!validateQuizOptions(target, options, 4, true).valid) {
      options = generateContextQuizOptions(target, 3);
    }
    return {
      target,
      topicLabel: getWordTopicLabel(target),
      options,
    };
  });

  return {
    rounds,
    eligibleCount: selection.eligibleCount,
    blockedCount: selection.blockedCount,
    totalPoolCount: selection.totalPoolCount,
    allExhausted: selection.allExhausted,
    nextEligibleAtMs: selection.nextEligibleAtMs,
    remainingCooldownMs: selection.remainingCooldownMs,
  };
}

const SPLASH_DROPS = [
  { id: 'd1', x: -34, y: -26 },
  { id: 'd2', x: -16, y: -38 },
  { id: 'd3', x: 18, y: -36 },
  { id: 'd4', x: 34, y: -24 },
] as const;

export const MandukaHopGame: React.FC<MandukaHopGameProps> = ({ onComplete }) => {
  const prefersReducedMotion = useReducedMotion();
  const {
    wallet: starWallet,
    walletLoaded: starWalletLoaded,
    isSignedIn,
    getClueCost,
    unlockClue,
    refundClue,
  } = useStarEconomy();
  const { openAuthModal, wordRecognitionHistory, recordRecognizedWords } = useLearnerAuth();

  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [readingMode, setReadingMode] = useState<ReadingMode>('with-sounds');
  const [questionCount, setQuestionCount] = useState<RoundCountOption>(12);
  const [topicFilter, setTopicFilter] = useState<WordCategory | 'All'>('All');
  const [rounds, setRounds] = useState<RoundQuestion[]>([]);
  const [cooldownInfo, setCooldownInfo] = useState<{
    nextEligibleAtMs: number | null;
    remainingCooldownMs: number;
    blockedCount: number;
    totalPoolCount: number;
  } | null>(null);
  const [clockTick, setClockTick] = useState(0);
  const [roundSessionId, setRoundSessionId] = useState<string>(
    () => `mh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
  );
  const [roundIdx, setRoundIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [firstTryCorrect, setFirstTryCorrect] = useState(0);
  const [triedWrongIds, setTriedWrongIds] = useState<string[]>([]);
  const [wobbleId, setWobbleId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'correct' | 'wrong'; message: string } | null>(null);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [isSplashing, setIsSplashing] = useState(false);

  // Star-gated Sanskrit clue state (strictly scoped per question within the current round session)
  const [unlockedQuestionKeys, setUnlockedQuestionKeys] = useState<Record<string, boolean>>({});
  const [showClueConfirm, setShowClueConfirm] = useState(false);
  const [isUnlockingClue, setIsUnlockingClue] = useState(false);
  const [clueNotice, setClueNotice] = useState<{ kind: 'error' | 'info'; message: string } | null>(null);
  const [speechState, setSpeechState] = useState<SpeechPlaybackState>(() => getSpeechPlaybackState());
  const unlockInFlightRef = useRef(false);
  const recordedExposureKeysRef = useRef<Set<string>>(new Set());

  // Frog animation & pond geometry state
  const [lastSolvedWord, setLastSolvedWord] = useState<SanskritWord | null>(null);
  const [frogPose, setFrogPose] = useState<FrogPose>('idle');
  const [frogEmotion, setFrogEmotion] = useState<FrogFeedbackEmotion | undefined>(undefined);
  const [mouthOpen, setMouthOpen] = useState(0);
  const [reactionKey, setReactionKey] = useState(0);
  const [landedPadId, setLandedPadId] = useState<string | null>(null);
  const [splashPadId, setSplashPadId] = useState<string | null>(null);
  const [homePos, setHomePos] = useState<Point | null>(null);
  const [flight, setFlight] = useState<FrogFlight | null>(null);

  const arenaRef = useRef<HTMLDivElement | null>(null);
  const homePadRef = useRef<HTMLDivElement | null>(null);
  const padRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const flightCounterRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  const totalHops = rounds.length;
  const currentRound = rounds[roundIdx];

  // Live eligibility snapshot for the currently selected chapter & across all chapters
  const selectedTopicEligibility = useMemo(() => {
    void clockTick;
    const pool = getPoolForCategory(topicFilter);
    return selectEligibleRecognitionWords({
      pool,
      count: pool.length,
      history: wordRecognitionHistory,
      nowMs: Date.now(),
    });
  }, [topicFilter, wordRecognitionHistory, clockTick]);

  const allChaptersEligibility = useMemo(() => {
    void clockTick;
    const pool = getPoolForCategory('All');
    return selectEligibleRecognitionWords({
      pool,
      count: pool.length,
      history: wordRecognitionHistory,
      nowMs: Date.now(),
    });
  }, [wordRecognitionHistory, clockTick]);

  // Refresh cooldown countdown every 30s while waiting
  useEffect(() => {
    if (phase !== 'COOLDOWN_WAIT' && !selectedTopicEligibility.allExhausted) return;
    const id = window.setInterval(() => setClockTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, [phase, selectedTopicEligibility.allExhausted]);

  // Record each word the moment it is actually shown to this learner (6-hour repeat shield)
  useEffect(() => {
    if (phase !== 'PLAYING' || !currentRound) return;
    const key = `${roundSessionId}:${roundIdx}:${currentRound.target.id}`;
    if (recordedExposureKeysRef.current.has(key)) return;
    recordedExposureKeysRef.current.add(key);
    recordRecognizedWords(currentRound.target.id);
  }, [phase, roundSessionId, roundIdx, currentRound, recordRecognizedWords]);

  useEffect(() => subscribeSpeechPlaybackState(setSpeechState), []);

  useEffect(() => {
    setShowClueConfirm(false);
    setClueNotice(null);
  }, [roundIdx, phase]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const measureHomePoint = useCallback((): Point | null => {
    const arena = arenaRef.current;
    const homeEl = homePadRef.current;
    if (!arena || !homeEl) return null;
    const arenaRect = arena.getBoundingClientRect();
    const homeRect = homeEl.getBoundingClientRect();
    return {
      x: homeRect.left - arenaRect.left + homeRect.width / 2,
      y: homeRect.top - arenaRect.top - 4,
    };
  }, []);

  const measurePadPoint = useCallback((wordId: string): Point | null => {
    const arena = arenaRef.current;
    const padEl = padRefs.current[wordId];
    if (!arena || !padEl) return null;
    const arenaRect = arena.getBoundingClientRect();
    const padRect = padEl.getBoundingClientRect();
    return {
      x: padRect.left - arenaRect.left + padRect.width / 2,
      y: padRect.top - arenaRect.top + 10,
    };
  }, []);

  // Keep resting frog anchored accurately above the home lily pad across resizes and rounds
  useLayoutEffect(() => {
    if (phase !== 'PLAYING') return;
    let rafId: number | null = null;
    const updatePosition = () => {
      const measured = measureHomePoint();
      if (!measured) return;
      setHomePos((prev) => {
        if (
          prev &&
          Math.abs(prev.x - measured.x) < 0.5 &&
          Math.abs(prev.y - measured.y) < 0.5
        ) {
          return prev;
        }
        return measured;
      });
    };
    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        updatePosition();
      });
    };
    updatePosition();

    const arenaEl = arenaRef.current;
    let observer: ResizeObserver | null = null;
    if (arenaEl && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(scheduleUpdate);
      observer.observe(arenaEl);
    }
    window.addEventListener('resize', scheduleUpdate);
    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      observer?.disconnect();
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [phase, roundIdx, measureHomePoint]);

  const startGame = useCallback(
    (count: RoundCountOption = questionCount, topic: WordCategory | 'All' = topicFilter) => {
      clearTimers();
      playPop();
      const built = buildRounds(count, topic, wordRecognitionHistory, Date.now());
      if (built.allExhausted || built.rounds.length === 0) {
        setRounds([]);
        setCooldownInfo({
          nextEligibleAtMs: built.nextEligibleAtMs,
          remainingCooldownMs: built.remainingCooldownMs,
          blockedCount: built.blockedCount,
          totalPoolCount: built.totalPoolCount,
        });
        setPhase('COOLDOWN_WAIT');
        return;
      }
      setTopicFilter(topic);
      setCooldownInfo(null);
      setRounds(built.rounds);
      setRoundSessionId(`mh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`);
      recordedExposureKeysRef.current.clear();
      setUnlockedQuestionKeys({});
      setShowClueConfirm(false);
      setClueNotice(null);
      setIsUnlockingClue(false);
      unlockInFlightRef.current = false;
      setRoundIdx(0);
      setScore(0);
      setStreak(0);
      setBestStreak(0);
      setFirstTryCorrect(0);
      setTriedWrongIds([]);
      setFeedback(null);
      setIsAdvancing(false);
      setIsSplashing(false);
      setLastSolvedWord(null);
      setFrogPose('idle');
      setMouthOpen(0);
      setLandedPadId(null);
      setSplashPadId(null);
      setWobbleId(null);
      setFlight(null);
      setPhase('PLAYING');
    },
    [questionCount, topicFilter, clearTimers, wordRecognitionHistory],
  );

  const currentClueKey = currentRound ? `word:${currentRound.target.id}` : '';
  const currentQuestionUnlockKey = currentRound ? `${roundIdx}:${currentRound.target.id}` : '';
  const currentClueControlId = currentRound
    ? `manduka-clue-${roundSessionId}-${roundIdx}-${currentRound.target.id}`
    : '';
  const { cost: currentClueCost } = currentClueKey ? getClueCost(currentClueKey) : { cost: 3 };
  const isCurrentClueUnlocked = Boolean(
    currentQuestionUnlockKey && unlockedQuestionKeys[currentQuestionUnlockKey],
  );
  const isClueControlActive =
    Boolean(currentClueControlId) &&
    speechState.activeControlId === currentClueControlId &&
    speechState.status !== 'idle';
  const isClueLoading =
    isUnlockingClue || (isClueControlActive && speechState.status === 'loading');
  const isCluePlaying = isClueControlActive && speechState.status === 'playing';
  const availableStars = starWallet?.balance ?? 0;

  const handleConfirmUnlockClue = useCallback(async () => {
    if (!currentRound || unlockInFlightRef.current) return;

    const targetWord = currentRound.target;
    const targetRoundIdx = roundIdx;
    const targetClueKey = `word:${targetWord.id}`;
    const targetUnlockKey = `${targetRoundIdx}:${targetWord.id}`;
    const targetControlId = `manduka-clue-${roundSessionId}-${targetRoundIdx}-${targetWord.id}`;
    const { cost: effectiveCost } = getClueCost(targetClueKey);

    if (effectiveCost > 0 && !isSignedIn) {
      setShowClueConfirm(true);
      return;
    }

    unlockInFlightRef.current = true;
    setIsUnlockingClue(true);
    setClueNotice(null);

    try {
      // Step 1: Preflight-verify approved Sanskrit clue audio BEFORE deducting any stars
      const prep = await prepareSanskritClueAudio(targetWord.devanagari, targetClueKey);
      if (!prep.ok) {
        const errorMsg =
          prep.reason === 'muted'
            ? 'Voice audio is currently muted. No stars were charged.'
            : 'Sanskrit clue audio is unavailable right now. No stars were charged.';
        setClueNotice({ kind: 'error', message: errorMsg });
        setShowClueConfirm(false);
        return;
      }

      // Free clue while signed out: play directly and mark unlocked for this question
      if (effectiveCost === 0 && !isSignedIn) {
        const started = await playPreparedSanskritClue(prep.prepared, targetControlId);
        if (!started) {
          setClueNotice({
            kind: 'error',
            message: 'Could not start the Sanskrit clue right now. No stars were charged.',
          });
          setShowClueConfirm(false);
          return;
        }
        setUnlockedQuestionKeys((prev) => ({ ...prev, [targetUnlockKey]: true }));
        setShowClueConfirm(false);
        return;
      }

      // Step 2: Server-authoritative atomic balance verification & star deduction
      const unlockResult = await unlockClue({
        clueKey: targetClueKey,
        roundSessionId,
        questionIndex: targetRoundIdx,
        wordLabel: `${targetWord.devanagari} (${targetWord.english})`,
      });

      if (!unlockResult.ok) {
        if (unlockResult.code === 'INSUFFICIENT_STARS' && 'shortfall' in unlockResult) {
          setClueNotice({
            kind: 'error',
            message: `You need ${unlockResult.shortfall} more ⭐ to unlock this clue.`,
          });
        } else {
          setClueNotice({
            kind: 'error',
            message: unlockResult.error,
          });
        }
        setShowClueConfirm(false);
        return;
      }

      // Step 3: Play the preflighted Sanskrit clue; refund immediately if playback fails to start
      const started = await playPreparedSanskritClue(prep.prepared, targetControlId);
      if (!started) {
        if (!unlockResult.alreadyUnlocked && unlockResult.costCharged > 0 && unlockResult.unlockReceiptId) {
          await refundClue(
            unlockResult.unlockReceiptId,
            'Sanskrit clue audio failed to start playback',
          );
          setClueNotice({
            kind: 'error',
            message: `Could not start the Sanskrit clue. Your ${unlockResult.costCharged} ⭐ were refunded.`,
          });
        } else {
          setClueNotice({
            kind: 'error',
            message: 'Could not start the Sanskrit clue right now. No stars were charged.',
          });
        }
        setShowClueConfirm(false);
        return;
      }

      setUnlockedQuestionKeys((prev) => ({ ...prev, [targetUnlockKey]: true }));
      setShowClueConfirm(false);
      setClueNotice(null);
    } finally {
      unlockInFlightRef.current = false;
      setIsUnlockingClue(false);
    }
  }, [currentRound, roundIdx, roundSessionId, getClueCost, isSignedIn, unlockClue, refundClue]);

  const handleClueButtonClick = useCallback(() => {
    if (!currentRound || isUnlockingClue) return;

    // Already unlocked for this exact question -> free replay without spending more stars
    if (isCurrentClueUnlocked) {
      setClueNotice(null);
      setShowClueConfirm(false);
      void speakSanskrit(
        currentRound.target.devanagari,
        currentRound.target.phonetic,
        'sanskrit',
        currentClueControlId,
        currentClueKey,
      );
      return;
    }

    // Free clue (developer set cost to 0) -> play immediately without star confirmation prompt
    if (currentClueCost === 0) {
      void handleConfirmUnlockClue();
      return;
    }

    // Paid clue -> show compact confirmation prompt showing exact star cost
    setClueNotice(null);
    setShowClueConfirm((prev) => !prev);
  }, [
    currentRound,
    isUnlockingClue,
    isCurrentClueUnlocked,
    currentClueControlId,
    currentClueKey,
    currentClueCost,
    handleConfirmUnlockClue,
  ]);

  const handleChoosePad = useCallback(
    (word: SanskritWord) => {
      if (phase !== 'PLAYING' || isAdvancing || isSplashing || !currentRound) return;

      const fromPoint = measureHomePoint() ?? homePos;
      const toPoint = measurePadPoint(word.id);

      if (word.id === currentRound.target.id) {
        setIsAdvancing(true);
        setFrogPose('jumping');
        playHop();

        if (fromPoint && toPoint) {
          flightCounterRef.current += 1;
          setFlight({
            id: flightCounterRef.current,
            kind: 'correct',
            from: fromPoint,
            to: toPoint,
          });
        }

        const cleanFirstTry = triedWrongIds.length === 0;
        const pointsEarned = cleanFirstTry ? 100 + streak * 20 : 50;
        const nextScore = score + pointsEarned;
        const nextStreak = cleanFirstTry ? streak + 1 : 1;
        const nextFirstTryTotal = firstTryCorrect + (cleanFirstTry ? 1 : 0);

        setScore(nextScore);
        setStreak(nextStreak);
        setBestStreak((prev) => Math.max(prev, nextStreak));
        if (cleanFirstTry) {
          setFirstTryCorrect(nextFirstTryTotal);
        }

        setFeedback({
          type: 'correct',
          message: `${word.devanagari}। (${word.phonetic}) means ${word.english}.`,
        });

        // Landing beat right when frog touches down on the chosen Sanskrit word lily pad
        const landDelay = prefersReducedMotion ? 160 : 440;
        scheduleTimer(() => {
          setFrogPose('happy');
          setReactionKey((k) => k + 1);
          setLandedPadId(word.id);
          // Speaks the exact correct answer FIRST, then randomized Sanskrit praise + happy frog croak
          const selection = speakCompanionFeedback(
            'correct',
            ({ mouthOpen: nextMouth }) => {
              setMouthOpen(nextMouth);
            },
            {
              correctAnswerText: word.devanagari,
              correctAnswerItemKey: `word:${word.id}`,
              context: 'fast-paced',
            },
          );
          setFrogEmotion(selection.emotion);
          setFeedback({
            type: 'correct',
            message: `${selection.spokenLine} (${word.phonetic} = ${word.english})`,
          });
        }, landDelay);

        // Advance to next set of Sanskrit words after answer + praise finishes cleanly
        scheduleTimer(() => {
          setLandedPadId(null);
          setFlight(null);
          setMouthOpen(0);
          setFrogEmotion(undefined);
          if (roundIdx + 1 >= totalHops) {
            setFrogPose('idle');
            const ratio = nextFirstTryTotal / Math.max(1, totalHops);
            const starsEarned = ratio >= 0.85 ? 3 : ratio >= 0.55 ? 2 : 1;
            playVictory();
            onComplete(nextScore, starsEarned);
            setPhase('GAME_OVER');
          } else {
            playNextWordFrogCroak();
            setFrogPose('jumping');
            setLastSolvedWord(word);
            setRoundIdx((prev) => prev + 1);
            setTriedWrongIds([]);
            setFeedback(null);
            setIsAdvancing(false);
            scheduleTimer(() => {
              setFrogPose((curr) => (curr === 'jumping' ? 'idle' : curr));
            }, 460);
          }
        }, prefersReducedMotion ? 2600 : 3250);
      } else {
        setIsSplashing(true);
        setStreak(0);
        setFrogPose('jumping');
        playHop();

        if (fromPoint && toPoint) {
          flightCounterRef.current += 1;
          setFlight({
            id: flightCounterRef.current,
            kind: 'wrong',
            from: fromPoint,
            to: toPoint,
          });
        }

        setTriedWrongIds((prev) => (prev.includes(word.id) ? prev : [...prev, word.id]));

        // Soft splash on wrong lily pad before frog springs back to shake head & speak weighted wrong feedback
        scheduleTimer(() => {
          setFrogPose('splash');
          setWobbleId(word.id);
          setSplashPadId(word.id);
        }, prefersReducedMotion ? 80 : 280);

        // Frog settles back on home pad, shakes head matching emotion + speaks randomized Sanskrit wrong response
        scheduleTimer(() => {
          setWobbleId(null);
          setSplashPadId(null);
          setFlight(null);
          setFrogPose('wrong');
          setReactionKey((k) => k + 1);
          setIsSplashing(false);
          const selection = speakCompanionFeedback(
            'wrong',
            ({ mouthOpen: nextMouth }) => {
              setMouthOpen(nextMouth);
            },
            {
              context: 'fast-paced',
              onSequenceComplete: () => {
                setFrogPose((curr) => (curr === 'wrong' ? 'idle' : curr));
              },
            },
          );
          setFrogEmotion(selection.emotion);
          setFeedback({
            type: 'wrong',
            message: `${selection.spokenLine} ${word.devanagari} means “${word.english}”. Pick another lily pad for ${currentRound.target.english}!`,
          });
        }, prefersReducedMotion ? 260 : 680);

        // Fallback relax back to idle if audio is muted or shorter than expected
        scheduleTimer(() => {
          setFrogPose((curr) => (curr === 'wrong' ? 'idle' : curr));
        }, prefersReducedMotion ? 1600 : 2500);
      }
    },
    [
      phase,
      isAdvancing,
      isSplashing,
      currentRound,
      measureHomePoint,
      homePos,
      measurePadPoint,
      triedWrongIds,
      streak,
      score,
      firstTryCorrect,
      prefersReducedMotion,
      scheduleTimer,
      roundIdx,
      totalHops,
      onComplete,
    ],
  );

  useEffect(() => {
    if (phase !== 'PLAYING' || !currentRound) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1' && currentRound.options[0]) handleChoosePad(currentRound.options[0]);
      if (e.key === '2' && currentRound.options[1]) handleChoosePad(currentRound.options[1]);
      if (e.key === '3' && currentRound.options[2]) handleChoosePad(currentRound.options[2]);
      if (e.key === '4' && currentRound.options[3]) handleChoosePad(currentRound.options[3]);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, currentRound, handleChoosePad]);

  const earnedStars = useMemo(() => {
    const ratio = firstTryCorrect / Math.max(1, totalHops);
    if (ratio >= 0.85) return 3;
    if (ratio >= 0.55) return 2;
    return 1;
  }, [firstTryCorrect, totalHops]);

  if (phase === 'COOLDOWN_WAIT') {
    const remainingMs =
      cooldownInfo?.nextEligibleAtMs != null
        ? Math.max(0, cooldownInfo.nextEligibleAtMs - Date.now())
        : selectedTopicEligibility.remainingCooldownMs;
    const formattedWait = formatCooldownDuration(remainingMs);
    const hasOtherChapterWords = topicFilter !== 'All' && allChaptersEligibility.eligibleCount > 0;
    const chapterName = topicFilter === 'All' ? 'All Chapters' : topicFilter;

    return (
      <div className="glass-panel rounded-3xl p-5 sm:p-8 max-w-2xl mx-auto text-center space-y-4">
        <div className="flex justify-center">
          <MandukaFrog pose="happy" className="w-16 h-14 sm:w-20 sm:h-18" />
        </div>
        <div className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-bold">
          <Clock className="w-4 h-4" /> Fresh Word Cooldown Active
        </div>
        <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
          All words in {chapterName} practised recently!
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
          To keep learning fresh and avoid repetitive drills, every word rests for{' '}
          <strong className="text-slate-900 dark:text-white">6 hours</strong> after you see it.
          {remainingMs > 0 ? (
            <>
              {' '}Your next word in this chapter unlocks in{' '}
              <strong className="text-emerald-700 dark:text-emerald-300">{formattedWait}</strong>.
            </>
          ) : (
            <> Fresh words are ready now!</>
          )}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          {hasOtherChapterWords && (
            <button
              type="button"
              onClick={() => startGame(questionCount, 'All')}
              className="arcade-press inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              Play All Chapters ({allChaptersEligibility.eligibleCount} fresh words)
            </button>
          )}
          <button
            type="button"
            onClick={() => setPhase('TITLE_MENU')}
            className="arcade-press px-4 py-2.5 min-h-[44px] glass-control text-slate-800 dark:text-slate-100 font-semibold rounded-xl cursor-pointer"
          >
            Choose Another Chapter
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'TITLE_MENU') {
    const eligibleInTopic = selectedTopicEligibility.eligibleCount;
    const totalInTopic = selectedTopicEligibility.totalPoolCount;
    const topicAllExhausted = selectedTopicEligibility.allExhausted;
    const topicWaitLabel = formatCooldownDuration(selectedTopicEligibility.remainingCooldownMs);

    return (
      <div className="glass-panel rounded-3xl p-4 sm:p-7 max-w-3xl mx-auto">
        <div className="flex flex-col md:flex-row gap-4 sm:gap-7 items-start">
          <div className="w-full md:w-5/12 aspect-[16/10] md:aspect-[4/3] rounded-2xl overflow-hidden border border-white/60 dark:border-white/12 shadow-sm shrink-0">
            <img
              src="/src/assets/images/game_manduka_hop_1795848752614.jpg"
              alt="Manduka Hop frog leaping on lily pads"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 w-full space-y-4">
            <div>
              <p className="text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                Word Recognition <span aria-hidden="true">·</span> {eligibleInTopic}/{totalInTopic} Fresh Ready <span aria-hidden="true">·</span> 6h No-Repeat
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold mt-1 leading-relaxed flex flex-wrap items-baseline gap-2">
                <span lang="sa" className="sf-sanskrit-title">मण्डूकप्लवनम्</span>
                <span className="font-display text-sm sm:text-base font-semibold text-slate-500 dark:text-slate-400">Manduka Hop</span>
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                Help Manduka leap across the pond from one Sanskrit word lily pad to the next! Words you see rest for 6 hours so every session stays fresh.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">Questions per round</span>
                <div className="inline-flex p-1 glass-inset rounded-xl gap-1">
                  {([8, 12, 16] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setQuestionCount(n)}
                      className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                        questionCount === n
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {n} Pads
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400">Reading helper</span>
                <div className="inline-flex p-1 glass-inset rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() => setReadingMode('with-sounds')}
                    className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      readingMode === 'with-sounds'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    + Sounds
                  </button>
                  <button
                    type="button"
                    onClick={() => setReadingMode('devanagari-only')}
                    className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      readingMode === 'devanagari-only'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Script Only
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="manduka-chapter" className="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                Book chapter (संस्कृत चित्रपदकोशः)
              </label>
              <select
                id="manduka-chapter"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value as WordCategory | 'All')}
                className="w-full sm:w-80 px-3.5 py-2.5 min-h-[42px] glass-control rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
              >
                <option value="All">
                  All Chapters ({allChaptersEligibility.eligibleCount}/{allChaptersEligibility.totalPoolCount} fresh)
                </option>
                {CATEGORIES.map((cat) => {
                  const catPool = getPoolForCategory(cat);
                  const catRes = selectEligibleRecognitionWords({
                    pool: catPool,
                    count: catPool.length,
                    history: wordRecognitionHistory,
                    nowMs: Date.now(),
                  });
                  return (
                    <option key={cat} value={cat}>
                      {cat} ({catRes.eligibleCount}/{catRes.totalPoolCount} fresh)
                    </option>
                  );
                })}
              </select>
            </div>

            {topicAllExhausted ? (
              <div className="rounded-2xl border border-amber-300/70 dark:border-amber-500/35 bg-amber-50/75 dark:bg-amber-950/30 p-3.5 space-y-2.5 text-left">
                <p className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 shrink-0" />
                  All words in this chapter were practised within the last 6 hours. Next unlocks in {topicWaitLabel}.
                </p>
                {topicFilter !== 'All' && allChaptersEligibility.eligibleCount > 0 && (
                  <button
                    type="button"
                    onClick={() => startGame(questionCount, 'All')}
                    className="arcade-press px-4 py-2 min-h-[40px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer"
                  >
                    Play All Chapters ({allChaptersEligibility.eligibleCount} fresh words)
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => startGame(questionCount, topicFilter)}
                className="arcade-press w-full sm:w-auto px-6 py-3 min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_3px_0_#047857] transition-colors cursor-pointer whitespace-nowrap"
              >
                Start Pond Adventure
                {eligibleInTopic < questionCount ? ` (${eligibleInTopic} Fresh Pads)` : ''}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'GAME_OVER') {
    return (
      <div className="glass-panel rounded-3xl p-5 sm:p-8 max-w-2xl mx-auto text-center animate-pop">
        <div className="flex justify-center mb-2.5">
          <MandukaFrog pose="happy" className="w-16 h-14 sm:w-20 sm:h-18" />
        </div>
        <div className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 text-xs sm:text-sm font-bold mb-1">
          <Trophy className="w-4 h-4" /> Pond Complete
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">Golden Lotus Reached!</h2>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1.5">
          Manduka hopped cleanly across all {totalHops} Sanskrit word lily pads!
        </p>

        <div className="flex items-center justify-center gap-2 my-4 sm:my-6" aria-label={`Earned ${earnedStars} out of 3 stars`}>
          {[1, 2, 3].map((n) => (
            <span
              key={n}
              className={`text-3xl sm:text-4xl transition-transform ${n <= earnedStars ? 'scale-110' : 'opacity-25 grayscale'}`}
            >
              ⭐
            </span>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-4 border-y border-slate-200/70 dark:border-white/10 py-4 mb-5 sm:mb-7">
          <div>
            <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">Score</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">{score}</div>
          </div>
          <div>
            <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">First-Try Hops</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
              {firstTryCorrect}/{totalHops}
            </div>
          </div>
          <div>
            <div className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">Best Streak</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-sky-700 dark:text-sky-400 tabular-nums mt-0.5">{bestStreak}</div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2.5 sm:gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => startGame(questionCount, topicFilter)}
            className="arcade-press inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Play Again
          </button>
          <button
            type="button"
            onClick={() => setPhase('TITLE_MENU')}
            className="arcade-press px-4 py-2.5 min-h-[44px] glass-control text-slate-800 dark:text-slate-100 font-semibold rounded-xl cursor-pointer whitespace-nowrap"
          >
            Change Topic / Length
          </button>
        </div>
      </div>
    );
  }

  // Compute parabolic jump keyframes for the active frog flight
  const renderFrogAnimation = () => {
    if (!homePos) return null;

    if (!flight) {
      return (
        <motion.div
          key="frog-resting"
          className="pointer-events-none absolute top-0 left-0 z-30 -translate-x-1/2 -translate-y-1/2"
          animate={{ x: homePos.x, y: homePos.y, scaleX: 1, scaleY: 1, rotate: 0 }}
          transition={{ duration: 0.36, ease: MOTION_EASE_SMOOTH }}
        >
          <div className="relative flex flex-col items-center">
            <MandukaFrog
              pose={frogPose}
              mouthOpen={mouthOpen}
              emotion={frogEmotion}
              reactionKey={reactionKey}
              className="w-[72px] h-16 sm:w-20 sm:h-[70px]"
            />
            <div
              aria-hidden="true"
              className="w-11 h-2.5 -mt-2 rounded-full bg-emerald-950/25 blur-[1px]"
            />
          </div>
        </motion.div>
      );
    }

    const { from, to, kind } = flight;
    const midX = (from.x + to.x) / 2;
    const peakY = Math.min(from.y, to.y) - 78;
    const dx = to.x - from.x;
    const tilt = dx > 18 ? 14 : dx < -18 ? -14 : 0;
    const flipX = dx < -18;

    if (kind === 'correct') {
      return (
        <motion.div
          key={`flight-${flight.id}`}
          className="pointer-events-none absolute top-0 left-0 z-30 -translate-x-1/2 -translate-y-1/2"
          initial={{ x: from.x, y: from.y, scaleX: 1, scaleY: 1, rotate: 0 }}
          animate={
            prefersReducedMotion
              ? { x: to.x, y: to.y }
              : {
                  x: [from.x, midX, to.x, to.x],
                  y: [from.y, peakY, to.y, to.y],
                  scaleX: [1.18, 0.86, 1.16, 1],
                  scaleY: [0.78, 1.22, 0.82, 1],
                  rotate: [0, tilt, tilt * 0.25, 0],
                }
          }
          transition={
            prefersReducedMotion
              ? { duration: 0.18 }
              : {
                  duration: 0.48,
                  times: [0, 0.46, 0.84, 1],
                  ease: 'easeInOut',
                }
          }
        >
          <div className="relative flex flex-col items-center">
            <MandukaFrog
              pose={frogPose}
              mouthOpen={mouthOpen}
              emotion={frogEmotion}
              reactionKey={reactionKey}
              flipX={flipX}
              className="w-[72px] h-16 sm:w-20 sm:h-[70px]"
            />
            <motion.div
              aria-hidden="true"
              className="w-11 h-2.5 -mt-2 rounded-full bg-emerald-950/25 blur-[1px]"
              animate={
                prefersReducedMotion
                  ? { scale: 1, opacity: 0.8 }
                  : { scale: [1, 0.45, 1.08, 1], opacity: [0.85, 0.2, 0.9, 0.85] }
              }
              transition={{ duration: 0.48, times: [0, 0.46, 0.84, 1] }}
            />
          </div>
        </motion.div>
      );
    }

    // Wrong answer: leaps to the wrong lily pad, splashes, and springs right back!
    return (
      <motion.div
        key={`flight-${flight.id}`}
        className="pointer-events-none absolute top-0 left-0 z-30 -translate-x-1/2 -translate-y-1/2"
        initial={{ x: from.x, y: from.y, scaleX: 1, scaleY: 1, rotate: 0 }}
        animate={
          prefersReducedMotion
            ? { x: from.x, y: from.y }
            : {
                x: [from.x, midX, to.x, midX, from.x],
                y: [from.y, peakY, to.y, peakY + 20, from.y],
                scaleX: [1.14, 0.88, 1.22, 0.9, 1],
                scaleY: [0.82, 1.16, 0.74, 1.1, 1],
                rotate: [0, tilt, -tilt * 0.9, 0, 0],
              }
        }
        transition={
          prefersReducedMotion
            ? { duration: 0.15 }
            : {
                duration: 0.68,
                times: [0, 0.24, 0.46, 0.74, 1],
                ease: 'easeInOut',
              }
        }
      >
        <div className="relative flex flex-col items-center">
          <MandukaFrog
            pose={frogPose}
            mouthOpen={mouthOpen}
            emotion={frogEmotion}
            reactionKey={reactionKey}
            flipX={flipX}
            className="w-[72px] h-16 sm:w-20 sm:h-[70px]"
          />
        </div>
      </motion.div>
    );
  };

  const progressSteps = roundIdx + (isAdvancing ? 1 : 0);

  return (
    <div className="max-w-4xl mx-auto space-y-3.5 sm:space-y-5">
      {/* Tidy Glass HUD strip */}
      <div className="glass-hud rounded-2xl px-3.5 sm:px-5 py-2.5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
          <span>
            Pad <strong className="text-slate-900 dark:text-white">{roundIdx + 1}</strong>/{totalHops}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span>
            Score: <strong className="text-emerald-700 dark:text-emerald-400">{score}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span>
            Streak: <strong className="text-amber-600 dark:text-amber-400">{streak}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          {isSignedIn ? (
            <span
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-50/85 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-500/35 text-amber-800 dark:text-amber-200 font-bold"
              title="Available stars for Sanskrit clues"
            >
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
              <span>{starWalletLoaded ? availableStars : '…'}</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-50/85 hover:bg-amber-100/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-500/35 text-amber-800 dark:text-amber-200 font-bold transition-colors cursor-pointer"
              title="Sign in with Google to use your earned stars"
            >
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
              <span>Sign in</span>
            </button>
          )}
          {currentRound && (
            <DeveloperEditTrigger
              size="xs"
              label="Clue ⭐"
              target={{
                itemKey: `word:${currentRound.target.id}`,
                sectionLabel: 'Games',
                topicLabel: 'Maṇḍūka Hop',
                itemLabel: `${currentRound.target.devanagari} (${currentRound.target.english})`,
                sanskritText: currentRound.target.devanagari,
                phoneticHint: currentRound.target.phonetic,
                defaultEmoji: currentRound.target.emoji,
                supportsVisual: true,
                supportsAudio: true,
                supportsClueStars: true,
                initialTab: 'stars',
              }}
            />
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() =>
              setReadingMode((m) => (m === 'with-sounds' ? 'devanagari-only' : 'with-sounds'))
            }
            className="glass-control px-2.5 sm:px-3 py-1.5 min-h-[36px] text-xs font-semibold text-slate-700 dark:text-slate-100 rounded-lg cursor-pointer whitespace-nowrap"
          >
            {readingMode === 'with-sounds' ? 'Hide Sounds' : 'Show Sounds'}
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
            onClick={() => startGame(questionCount, topicFilter)}
            className="glass-control p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-600 dark:text-slate-200 rounded-lg cursor-pointer"
            title="Restart game"
            aria-label="Restart game"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Interactive Pond Stage */}
      <div className="rounded-2xl overflow-hidden border border-sky-200 bg-gradient-to-b from-[#E0F4FF] via-[#BEE9F7] to-[#8FD3EC] p-3.5 sm:p-6">
        {/* Pond Stepping-Stone Trail */}
        <div className="mb-3.5 sm:mb-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-bold text-sky-900 tabular-nums">
            <span className="truncate">
              Manduka’s Pond ({topicFilter === 'All' ? 'All Chapters' : topicFilter})
            </span>
            <span className="shrink-0">🪷 Lotus ({progressSteps}/{totalHops})</span>
          </div>

          <div className="relative flex items-center justify-between gap-1 bg-white/55 rounded-full px-2 py-1.5 border border-sky-300/60">
            {rounds.map((r, idx) => {
              const isSolved = idx < progressSteps;
              const isCurrent = idx === roundIdx && !isAdvancing;
              return (
                <div
                  key={`${r.target.id}-${idx}`}
                  className="relative flex-1 flex items-center justify-center"
                  title={isSolved ? `${r.target.devanagari} (${r.target.english})` : `Pad ${idx + 1}`}
                >
                  <span
                    className={`block h-2 sm:h-2.5 w-full max-w-[34px] rounded-full transition-all duration-300 ${
                      isSolved
                        ? 'bg-emerald-600'
                        : isCurrent
                          ? 'bg-emerald-400 ring-2 ring-white'
                          : 'bg-sky-200/90'
                    }`}
                  />
                </div>
              );
            })}
            <span className="ml-1 text-sm leading-none shrink-0" aria-hidden="true">
              🪷
            </span>
          </div>
        </div>

        {/* Target Word Clue Banner with Smooth Next-Word Transition */}
        {currentRound && (
          <motion.div
            key={`manduka-clue-${roundIdx}-${currentRound.target.id}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={QUESTION_STAGE_TRANSITION}
            className="glass-panel rounded-2xl p-3.5 sm:p-5 text-center max-w-xl mx-auto mb-4 sm:mb-6"
          >
            <div className="text-[11px] sm:text-xs font-semibold text-sky-700">
              {currentRound.topicLabel} <span aria-hidden="true">·</span> Tap the matching Sanskrit lily pad!
            </div>
            <div className="flex items-center justify-center gap-2.5 sm:gap-3 mt-1.5">
              <WordVisual word={currentRound.target} size="md" />
              <h3 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 break-words">
                {currentRound.target.english}
              </h3>
            </div>
            <div className="mt-2.5 flex flex-col items-center gap-2">
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleClueButtonClick}
                  disabled={isUnlockingClue}
                  aria-label={
                    isCurrentClueUnlocked
                      ? `Replay unlocked Sanskrit clue for ${currentRound.target.english}`
                      : currentClueCost === 0
                        ? `Hear free Sanskrit clue for ${currentRound.target.english}`
                        : `Hear Sanskrit clue for ${currentRound.target.english} for ${currentClueCost} stars`
                  }
                  aria-pressed={isClueControlActive}
                  className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs sm:text-sm font-bold rounded-xl border transition-all cursor-pointer select-none whitespace-nowrap disabled:opacity-60 disabled:cursor-wait ${
                    isCluePlaying
                      ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm'
                      : isCurrentClueUnlocked
                        ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800'
                        : 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-900'
                  }`}
                >
                  {isClueLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Volume2 className={`w-4 h-4 shrink-0 ${isCluePlaying ? 'animate-pulse' : ''}`} />
                  )}
                  <span>
                    {isClueLoading
                      ? 'Preparing Clue…'
                      : isCluePlaying
                        ? 'Playing Clue'
                        : isCurrentClueUnlocked
                          ? 'Replay Sanskrit Clue · Unlocked ✓'
                          : currentClueCost === 0
                            ? 'Hear Sanskrit Clue – Free'
                            : `Hear Sanskrit Clue – ${currentClueCost} ⭐`}
                  </span>
                </button>
                <DeveloperEditTrigger
                  size="xs"
                  target={{
                    itemKey: `word:${currentRound.target.id}`,
                    sectionLabel: 'Games',
                    topicLabel: 'Maṇḍūka Hop',
                    itemLabel: `${currentRound.target.devanagari} (${currentRound.target.english})`,
                    sanskritText: currentRound.target.devanagari,
                    phoneticHint: currentRound.target.phonetic,
                    defaultEmoji: currentRound.target.emoji,
                    supportsVisual: true,
                    supportsAudio: true,
                    supportsClueStars: true,
                  }}
                />
              </div>

              {/* Compact star confirmation box when learner taps a paid Sanskrit clue */}
              {showClueConfirm && !isCurrentClueUnlocked && currentClueCost > 0 && (
                <div
                  role="dialog"
                  aria-label="Confirm Sanskrit clue star cost"
                  className="w-full max-w-sm rounded-xl border border-amber-200 bg-amber-50/95 px-3.5 py-2.5 text-center shadow-xs animate-pop"
                >
                  {!isSignedIn ? (
                    <>
                      <p className="text-xs sm:text-sm font-semibold text-amber-950">
                        Sign in with Google to use your ⭐ stars for Sanskrit clues.
                      </p>
                      <div className="mt-2 flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowClueConfirm(false);
                            openAuthModal('login');
                          }}
                          className="px-3 py-1.5 min-h-[34px] rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          Sign In
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowClueConfirm(false)}
                          className="px-3 py-1.5 min-h-[34px] rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-xs sm:text-sm font-bold text-amber-950">
                        Listen to the Sanskrit clue for {currentClueCost} ⭐?
                      </p>
                      <p className="text-[11px] font-medium text-amber-800 mt-0.5 tabular-nums">
                        Your balance: {starWalletLoaded ? availableStars : '…'} ⭐
                      </p>
                      <div className="mt-2 flex items-center justify-center gap-2">
                        <button
                          type="button"
                          disabled={isUnlockingClue}
                          onClick={() => void handleConfirmUnlockClue()}
                          className="px-3.5 py-1.5 min-h-[34px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {isUnlockingClue ? 'Checking…' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          disabled={isUnlockingClue}
                          onClick={() => setShowClueConfirm(false)}
                          className="px-3.5 py-1.5 min-h-[34px] rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Clear inline notice for insufficient stars or unavailable audio (no negative balance) */}
              {clueNotice && (
                <div
                  role="status"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-semibold"
                >
                  <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>{clueNotice.message}</span>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* Interactive Lily-Pad Pond Arena (Target Word Pads + Jumping Frog + Resting Word Pad) */}
        {currentRound && (
          <div ref={arenaRef} className="relative pt-3 sm:pt-5 pb-1">
            {/* Subtle decorative water ripples in pond */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 bottom-14 h-px bg-white/40 rounded-full"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-24 bottom-9 h-px bg-white/30 rounded-full"
            />

            {/* 4 Contextually Relevant Clickable Sanskrit Word Lily Pads */}
            <div className="relative z-10 grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
              {currentRound.options.map((option, idx) => {
                const isWrongTried = triedWrongIds.includes(option.id);
                const isSolvedChoice = isAdvancing && option.id === currentRound.target.id;
                const isLandedHere = landedPadId === option.id;
                const isSplashedHere = splashPadId === option.id;

                return (
                  <motion.button
                    key={`${roundIdx}-${option.id}`}
                    ref={(el) => {
                      padRefs.current[option.id] = el;
                    }}
                    type="button"
                    disabled={isAdvancing || isSplashing}
                    onClick={() => handleChoosePad(option)}
                    animate={
                      isLandedHere && !prefersReducedMotion
                        ? { scale: [1, 0.94, 1.05, 1] }
                        : undefined
                    }
                    transition={{ duration: 0.4, ease: MOTION_EASE_SMOOTH }}
                    className={`group relative rounded-[20px] sm:rounded-[28px] px-2.5 sm:px-5 pt-6 sm:pt-7 pb-3.5 sm:pb-5 text-center border-2 transition-colors cursor-pointer min-h-[108px] sm:min-h-[136px] flex flex-col items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
                      wobbleId === option.id ? 'animate-wobble' : ''
                    } ${
                      isSolvedChoice
                        ? 'bg-emerald-600 border-emerald-200 text-white shadow-md'
                        : isWrongTried
                          ? 'bg-white/65 border-rose-300 text-slate-500 opacity-75'
                          : 'bg-[#15803D] hover:bg-[#166534] border-[#86EFAC]/80 text-white shadow-[0_5px_0_rgba(20,83,45,0.35)] hover:-translate-y-1 active:scale-[0.98]'
                    }`}
                  >
                    {/* Subtle lily-pad V-notch accent on top-right */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-2 right-2.5 w-2.5 h-2.5 rounded-full bg-sky-200/35"
                    />

                    {/* Expanding water ripple rings when Manduka lands */}
                    <AnimatePresence>
                      {isLandedHere && !prefersReducedMotion && (
                        <>
                          <motion.span
                            key="ripple-1"
                            aria-hidden="true"
                            className="pointer-events-none absolute -inset-1.5 rounded-[26px] sm:rounded-[32px] border-2 border-white/90"
                            initial={{ scale: 0.88, opacity: 0.95 }}
                            animate={{ scale: 1.14, opacity: 0 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.55, ease: 'easeOut' }}
                          />
                          <motion.span
                            key="ripple-2"
                            aria-hidden="true"
                            className="pointer-events-none absolute -inset-1.5 rounded-[26px] sm:rounded-[32px] border-2 border-amber-300/90"
                            initial={{ scale: 0.92, opacity: 0.9 }}
                            animate={{ scale: 1.24, opacity: 0 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.65, delay: 0.08, ease: 'easeOut' }}
                          />
                        </>
                      )}
                    </AnimatePresence>

                    {/* Blue splash droplets on a wrong lily pad */}
                    <AnimatePresence>
                      {isSplashedHere &&
                        !prefersReducedMotion &&
                        SPLASH_DROPS.map((drop) => (
                          <motion.span
                            key={drop.id}
                            aria-hidden="true"
                            className="pointer-events-none absolute top-4 left-1/2 w-2.5 h-2.5 rounded-full bg-sky-300 border border-white/80"
                            initial={{ x: 0, y: 0, opacity: 1, scale: 0.6 }}
                            animate={{ x: drop.x, y: drop.y, opacity: 0, scale: 1.1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.42, ease: 'easeOut' }}
                          />
                        ))}
                    </AnimatePresence>

                    <span
                      className={`absolute top-2 left-3 text-[11px] sm:text-xs font-bold tabular-nums ${
                        isWrongTried ? 'text-slate-400' : 'text-emerald-200'
                      }`}
                    >
                      {idx + 1}
                    </span>

                    <span className="font-devanagari text-xl sm:text-3xl lg:text-4xl font-bold tracking-wide leading-tight break-words max-w-full">
                      {option.devanagari}
                    </span>
                    {readingMode === 'with-sounds' && (
                      <span
                        className={`text-xs sm:text-sm font-semibold mt-1 break-words max-w-full ${
                          isWrongTried ? 'text-slate-500' : 'text-emerald-100'
                        }`}
                      >
                        {option.phonetic}
                      </span>
                    )}
                    {isSolvedChoice && (
                      <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-amber-200">
                        <Sparkles className="w-3.5 h-3.5" /> Landed!
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>

            {/* Manduka's Resting / Previous Word Lily Pad */}
            <div className="relative z-10 mt-8 sm:mt-11 flex flex-col items-center">
              <div
                ref={homePadRef}
                className="relative min-w-[175px] sm:min-w-[235px] max-w-full px-4 sm:px-6 pt-4 sm:pt-5 pb-2.5 sm:pb-3 rounded-full bg-[#166534] border-2 border-[#86EFAC]/80 text-center shadow-[0_5px_0_rgba(20,83,45,0.35)]"
              >
                <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wide text-emerald-200">
                  {lastSolvedWord ? 'Manduka is on' : 'Start Lily Pad'}
                </div>
                <div className="font-devanagari text-base sm:text-xl font-bold text-white leading-snug mt-0.5">
                  {lastSolvedWord ? (
                    <>
                      {lastSolvedWord.devanagari}{' '}
                      <span className="font-sans text-[11px] sm:text-xs font-semibold text-emerald-100">
                        ({lastSolvedWord.english})
                      </span>
                    </>
                  ) : (
                    <>
                      आरम्भः{' '}
                      <span className="font-sans text-[11px] sm:text-xs font-semibold text-emerald-100">
                        (Ready to jump!)
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Animated Jumping Manduka Frog Layer */}
            {renderFrogAnimation()}
          </div>
        )}

        {/* Dual-coded Feedback Strip */}
        <div className="min-h-[44px] mt-3.5 sm:mt-5 flex items-center justify-center">
          {feedback && (
            <div
              role="status"
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold animate-pop ${
                feedback.type === 'correct'
                  ? 'bg-emerald-900 text-white'
                  : 'bg-amber-50 text-amber-950 border border-amber-300'
              }`}
            >
              {feedback.type === 'correct' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
