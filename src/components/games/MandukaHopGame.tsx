import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  RotateCcw,
  Trophy,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Volume2,
  Loader2,
  Star,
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
import { WordVisual } from '../WordVisual';
import {
  deduplicateWordsByMeaning,
  generateContextQuizOptions,
  getWordTopicLabel,
  validateQuizOptions,
} from '../../utils/quizOptions';

type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';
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

function pickShuffled<T>(items: T[], count: number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

interface RoundQuestion {
  target: SanskritWord;
  topicLabel: string;
  options: SanskritWord[];
}

function buildRounds(count: number, category: WordCategory | 'All'): RoundQuestion[] {
  const rawPool =
    category === 'All'
      ? SANSKRIT_WORDS
      : SANSKRIT_WORDS.filter((w) => w.category === category);
  // Deduplicate by meaning so a single game never repeats ambiguous synonyms
  const pool = deduplicateWordsByMeaning(rawPool);
  const actualCount = Math.min(count, pool.length);
  const targets = pickShuffled(pool, actualCount);

  return targets.map((target) => {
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
  const { openAuthModal } = useLearnerAuth();

  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [readingMode, setReadingMode] = useState<ReadingMode>('with-sounds');
  const [questionCount, setQuestionCount] = useState<RoundCountOption>(12);
  const [topicFilter, setTopicFilter] = useState<WordCategory | 'All'>('All');
  const [rounds, setRounds] = useState<RoundQuestion[]>(() => buildRounds(12, 'All'));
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

  // Frog animation & pond geometry state
  const [lastSolvedWord, setLastSolvedWord] = useState<SanskritWord | null>(null);
  const [frogPose, setFrogPose] = useState<FrogPose>('idle');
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
    const updatePosition = () => {
      const measured = measureHomePoint();
      if (measured) {
        setHomePos(measured);
      }
    };
    updatePosition();

    const arenaEl = arenaRef.current;
    let observer: ResizeObserver | null = null;
    if (arenaEl && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updatePosition);
      observer.observe(arenaEl);
    }
    window.addEventListener('resize', updatePosition);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updatePosition);
    };
  }, [phase, roundIdx, measureHomePoint]);

  const startGame = useCallback(
    (count: RoundCountOption = questionCount, topic: WordCategory | 'All' = topicFilter) => {
      clearTimers();
      playPop();
      const built = buildRounds(count, topic);
      setRounds(built);
      setRoundSessionId(`mh_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`);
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
    [questionCount, topicFilter, clearTimers],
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
          message: `उत्तमम्! (Uttamam!) ${word.devanagari} (${word.phonetic}) means ${word.english}.`,
        });

        // Landing beat right when frog touches down on the chosen Sanskrit word lily pad
        const landDelay = prefersReducedMotion ? 160 : 440;
        scheduleTimer(() => {
          setFrogPose('happy');
          setReactionKey((k) => k + 1);
          setLandedPadId(word.id);
          // Speaks "उत्तमम्!" first in studio voice, then plays short happy frog croak cleanly after
          speakCompanionFeedback('correct', ({ mouthOpen: nextMouth }) => {
            setMouthOpen(nextMouth);
          });
        }, landDelay);

        // Advance to next set of Sanskrit words, with realistic double "Croak! Croak!" + playful hop
        scheduleTimer(() => {
          setLandedPadId(null);
          setFlight(null);
          setMouthOpen(0);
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
        }, prefersReducedMotion ? 2150 : 2650);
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
        setFeedback({
          type: 'wrong',
          message: `Uh-un! Na-na-na-na! ${word.devanagari} means “${word.english}”. Pick another lily pad for ${currentRound.target.english}!`,
        });

        // Soft splash on wrong lily pad before frog springs back to shake head & wag finger NO
        scheduleTimer(() => {
          setFrogPose('splash');
          setWobbleId(word.id);
          setSplashPadId(word.id);
        }, prefersReducedMotion ? 80 : 280);

        // Frog settles back on home pad, shakes head + raises hand NO + speaks "Uh-un! Na-na-na-na!" then gentle croak
        scheduleTimer(() => {
          setWobbleId(null);
          setSplashPadId(null);
          setFlight(null);
          setFrogPose('wrong');
          setReactionKey((k) => k + 1);
          setIsSplashing(false);
          speakCompanionFeedback('wrong', ({ mouthOpen: nextMouth }) => {
            setMouthOpen(nextMouth);
          });
        }, prefersReducedMotion ? 260 : 680);

        // Gently relax back to idle after the rhythmic head-shake finishes
        scheduleTimer(() => {
          setFrogPose((curr) => (curr === 'wrong' ? 'idle' : curr));
        }, prefersReducedMotion ? 1350 : 2150);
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

  if (phase === 'TITLE_MENU') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-7 max-w-3xl mx-auto">
        <div className="flex flex-col md:flex-row gap-4 sm:gap-7 items-start">
          <div className="w-full md:w-5/12 aspect-[16/10] md:aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 shrink-0">
            <img
              src="/src/assets/images/game_manduka_hop_1795848752614.jpg"
              alt="Manduka Hop frog leaping on lily pads"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 w-full space-y-4">
            <div>
              <p className="text-xs sm:text-sm font-medium text-emerald-700">
                Word Matching <span aria-hidden="true">·</span> {SANSKRIT_WORDS.length} Words Pool <span aria-hidden="true">·</span> Keys 1–4
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                Manduka Hop <span className="font-devanagari font-semibold text-emerald-700 text-xl sm:text-2xl ml-1">मण्डूक प्लवन</span>
              </h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Help Manduka leap across the pond from one Sanskrit word lily pad to the next! Pick how many words to hop across and choose a chapter or mix them all.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-500">Questions per round</span>
                <div className="inline-flex p-1 bg-slate-100 rounded-xl gap-1">
                  {([8, 12, 16] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setQuestionCount(n)}
                      className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                        questionCount === n ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {n} Pads
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-500">Reading helper</span>
                <div className="inline-flex p-1 bg-slate-100 rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() => setReadingMode('with-sounds')}
                    className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      readingMode === 'with-sounds' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    + Sounds
                  </button>
                  <button
                    type="button"
                    onClick={() => setReadingMode('devanagari-only')}
                    className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      readingMode === 'devanagari-only' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Script Only
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="manduka-chapter" className="block text-xs font-semibold text-slate-500">
                Book chapter (संस्कृत चित्रपदकोशः)
              </label>
              <select
                id="manduka-chapter"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value as WordCategory | 'All')}
                className="w-full sm:w-80 px-3.5 py-2.5 min-h-[42px] bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:border-emerald-500 cursor-pointer"
              >
                <option value="All">All Chapters ({SANSKRIT_WORDS.length} words)</option>
                {CATEGORIES.map((cat) => {
                  const count = SANSKRIT_WORDS.filter((w) => w.category === cat).length;
                  return (
                    <option key={cat} value={cat}>
                      {cat} ({count} words)
                    </option>
                  );
                })}
              </select>
            </div>

            <button
              type="button"
              onClick={() => startGame(questionCount, topicFilter)}
              className="w-full sm:w-auto px-6 py-3 min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              Start Pond Adventure
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'GAME_OVER') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-8 max-w-2xl mx-auto text-center animate-pop">
        <div className="flex justify-center mb-2.5">
          <MandukaFrog pose="happy" className="w-16 h-14 sm:w-20 sm:h-18" />
        </div>
        <div className="inline-flex items-center gap-1.5 text-amber-600 text-xs sm:text-sm font-bold mb-1">
          <Trophy className="w-4 h-4" /> Pond Complete
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">Golden Lotus Reached!</h2>
        <p className="text-sm sm:text-base text-slate-600 mt-1.5">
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

        <div className="grid grid-cols-3 gap-2.5 sm:gap-4 border-y border-slate-100 py-4 mb-5 sm:mb-7">
          <div>
            <div className="text-[11px] sm:text-xs font-medium text-slate-500">Score</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-0.5">{score}</div>
          </div>
          <div>
            <div className="text-[11px] sm:text-xs font-medium text-slate-500">First-Try Hops</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-emerald-700 tabular-nums mt-0.5">
              {firstTryCorrect}/{totalHops}
            </div>
          </div>
          <div>
            <div className="text-[11px] sm:text-xs font-medium text-slate-500">Best Streak</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-sky-700 tabular-nums mt-0.5">{bestStreak}</div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2.5 sm:gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => startGame(questionCount, topicFilter)}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Play Again
          </button>
          <button
            type="button"
            onClick={() => setPhase('TITLE_MENU')}
            className="px-4 py-2.5 min-h-[44px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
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
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          <div className="relative flex flex-col items-center">
            <MandukaFrog
              pose={frogPose}
              mouthOpen={mouthOpen}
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
      {/* Tidy HUD strip */}
      <div className="bg-white border border-slate-200 rounded-2xl px-3.5 sm:px-5 py-2.5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3.5 text-xs sm:text-sm font-semibold text-slate-700 tabular-nums">
          <span>
            Pad <strong className="text-slate-900">{roundIdx + 1}</strong>/{totalHops}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            Score: <strong className="text-emerald-700">{score}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            Streak: <strong className="text-amber-600">{streak}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          {isSignedIn ? (
            <span
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-bold"
              title="Available stars for Sanskrit clues"
            >
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
              <span>{starWalletLoaded ? availableStars : '…'}</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold transition-colors cursor-pointer"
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
            className="px-2.5 sm:px-3 py-1.5 min-h-[36px] text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {readingMode === 'with-sounds' ? 'Hide Sounds' : 'Show Sounds'}
          </button>
          <button
            type="button"
            onClick={() => setPhase('TITLE_MENU')}
            className="px-2.5 sm:px-3 py-1.5 min-h-[36px] text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Options
          </button>
          <button
            type="button"
            onClick={() => startGame(questionCount, topicFilter)}
            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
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
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className="bg-white/95 rounded-2xl p-3.5 sm:p-5 border border-sky-200/80 text-center max-w-xl mx-auto mb-4 sm:mb-6 shadow-sm"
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
                    transition={{ duration: 0.34, ease: 'easeOut' }}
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
