import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CheckCircle2,
  Coins,
  RotateCcw,
  Sparkles,
  Star,
  ArrowRight,
} from 'lucide-react';
import {
  SANSKRIT_WORDS,
  VACHANA_PAIRS,
  type SanskritWord,
  type VachanaPair,
} from '../../data/sanskritData';
import {
  deduplicateWordsByMeaning,
  getWordSemanticTopic,
  SEMANTIC_TOPIC_LABELS,
  verifyWordGrammar,
  type SemanticTopicId,
} from '../../utils/quizOptions';
import {
  playNextWordFrogCroak,
  playPop,
  playVictory,
  speakCompanionFeedback,
  speakSanskrit,
} from '../../utils/sound';
import { FrogCompanionBanner, type CompanionMood } from '../FrogCompanionBanner';
import type { FrogFeedbackEmotion } from '../../../shared/frogFeedbackEngine';
import { WordVisual } from '../WordVisual';
import { EarnedStarsRow } from '../ArcadeTileElements';
import { AudioSpeakerButton } from '../AudioSpeakerButton';
import { DeveloperEditTrigger } from '../developer/DeveloperEditTrigger';
import { useLearnerAuth } from '../../contexts/LearnerAuthContext';
import {
  formatCooldownDuration,
  selectEligibleRecognitionWords,
  type WordRecognitionHistoryState,
} from '../../../shared/wordRecognitionHistory';

export type ChitraMatchMode = 'picture-match' | 'vachana-match';

interface ChitraDragMatchGameProps {
  initialMode?: ChitraMatchMode;
  onComplete: (score: number, starsEarned: number) => void;
}

interface MatchItem {
  id: string;
  slotTitle: string;
  slotSub: string;
  slotDevanagari?: string;
  slotEmoji: string;
  wordRef?: SanskritWord;
  tileDevanagari: string;
  tilePhonetic: string;
  tileIast: string;
  tileMeaning: string;
  grammarTip: string;
  vachanaLabel: string;
}

interface MatchRound {
  topicLabel: string;
  items: MatchItem[];
  tiles: MatchItem[];
}

const TOTAL_ROUNDS = 4;
const SMOOTH_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const PICTURE_MATCH_TOPICS: SemanticTopicId[] = [
  'fruits',
  'land_animals',
  'birds',
  'colors',
  'numbers_small',
  'flowers',
  'shapes_geometry',
  'music_instruments',
  'vehicles_transport',
  'plural_plants',
  'plural_people',
  'plural_objects',
  'plural_animals',
  'vegetables',
  'sky_weather',
];

function shuffleArray<T>(list: readonly T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildPictureMatchRounds(
  history: WordRecognitionHistoryState,
  nowMs = Date.now(),
): { rounds: MatchRound[]; remainingCooldownMs: number } {
  const rounds: MatchRound[] = [];
  const shuffledTopics = shuffleArray(PICTURE_MATCH_TOPICS);
  let earliestWait = 0;

  for (const topic of shuffledTopics) {
    if (rounds.length >= TOTAL_ROUNDS) break;
    const candidates = deduplicateWordsByMeaning(
      SANSKRIT_WORDS.filter(
        (w) => verifyWordGrammar(w) && getWordSemanticTopic(w) === topic,
      ),
    );
    if (candidates.length < 4) continue;

    // Prioritize starter & explorer words so children recognise them joyfully
    const preferred = candidates.filter((w) => w.level !== 'scholar');
    const pool = preferred.length >= 4 ? preferred : candidates;
    const selection = selectEligibleRecognitionWords({
      pool,
      count: 4,
      history,
      nowMs,
    });
    if (selection.selected.length < 4) {
      if (selection.remainingCooldownMs > 0 && (earliestWait === 0 || selection.remainingCooldownMs < earliestWait)) {
        earliestWait = selection.remainingCooldownMs;
      }
      continue;
    }
    const picked = selection.selected;

    const items: MatchItem[] = picked.map((w) => ({
      id: w.id,
      slotTitle: w.english,
      slotSub: w.vachana === 'bahuvachana' ? 'बहुवचनम् · Plural' : 'एकवचनम् · Singular',
      slotEmoji: w.emoji,
      wordRef: w,
      tileDevanagari: w.devanagari,
      tilePhonetic: w.phonetic,
      tileIast: w.iast,
      tileMeaning: w.english,
      grammarTip: w.funFact,
      vachanaLabel: w.vachana === 'bahuvachana' ? 'बहुवचनम्' : 'एकवचनम्',
    }));

    rounds.push({
      topicLabel: SEMANTIC_TOPIC_LABELS[topic],
      items,
      tiles: shuffleArray(items),
    });
  }

  return { rounds, remainingCooldownMs: earliestWait };
}

function buildVachanaMatchRounds(): MatchRound[] {
  const shuffledPairs: VachanaPair[] = shuffleArray(VACHANA_PAIRS);
  const rounds: MatchRound[] = [];

  for (let r = 0; r < TOTAL_ROUNDS; r++) {
    const slice = shuffledPairs.slice(r * 4, r * 4 + 4);
    if (slice.length < 4) break;
    const items: MatchItem[] = slice.map((pair) => ({
      id: pair.id,
      slotTitle: pair.singularEnglish,
      slotSub: pair.gender,
      slotDevanagari: pair.singularDevanagari,
      slotEmoji: pair.emoji,
      tileDevanagari: pair.pluralDevanagari,
      tilePhonetic: pair.pluralPhonetic,
      tileIast: pair.pluralIast,
      tileMeaning: pair.pluralEnglish,
      grammarTip: pair.grammarTip,
      vachanaLabel: 'एकवचनम् → बहुवचनम्',
    }));

    rounds.push({
      topicLabel: 'एकवचनम् → बहुवचनम् (Singular to Plural)',
      items,
      tiles: shuffleArray(items),
    });
  }

  return rounds;
}

export const ChitraDragMatchGame: React.FC<ChitraDragMatchGameProps> = ({
  initialMode = 'picture-match',
  onComplete,
}) => {
  const { wordRecognitionHistory, recordRecognizedWords } = useLearnerAuth();
  const [mode, setMode] = useState<ChitraMatchMode>(initialMode);
  const [cooldownWaitMs, setCooldownWaitMs] = useState<number>(0);
  const [rounds, setRounds] = useState<MatchRound[]>(() => {
    if (initialMode === 'vachana-match') return buildVachanaMatchRounds();
    const built = buildPictureMatchRounds(wordRecognitionHistory);
    return built.rounds;
  });
  const [roundIdx, setRoundIdx] = useState(0);
  const [matchedIds, setMatchedIds] = useState<Record<string, boolean>>({});
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [wrongSlotId, setWrongSlotId] = useState<string | null>(null);
  const [wrongTileId, setWrongTileId] = useState<string | null>(null);
  const [justMatchedId, setJustMatchedId] = useState<string | null>(null);
  const [lastTip, setLastTip] = useState<string | null>(null);

  const [score, setScore] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [streak, setStreak] = useState(0);
  const [finished, setFinished] = useState(false);

  const [companionMood, setCompanionMood] = useState<CompanionMood>('idle');
  const [companionMessage, setCompanionMessage] = useState(
    initialMode === 'vachana-match'
      ? 'Tap a बहुवचनम् (Plural) word tile, then tap its matching एकवचनम् (Singular) card!'
      : 'Tap a Sanskrit word tile, then tap its matching picture card!',
  );
  const [companionSubtext, setCompanionSubtext] = useState<string>(
    'Tap any speaker icon to hear the Sanskrit pronunciation anytime.',
  );
  const [reactionKey, setReactionKey] = useState(0);
  const [mouthOpen, setMouthOpen] = useState(0);
  const [companionEmotion, setCompanionEmotion] = useState<FrogFeedbackEmotion | undefined>(undefined);
  const completionFiredRef = useRef(false);
  const wrongTimerRef = useRef<number | null>(null);
  const matchedPulseTimerRef = useRef<number | null>(null);
  const recordedRoundKeyRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      if (wrongTimerRef.current !== null) window.clearTimeout(wrongTimerRef.current);
      if (matchedPulseTimerRef.current !== null) window.clearTimeout(matchedPulseTimerRef.current);
    };
  }, []);

  const currentRound = rounds[roundIdx];

  // Record shown words in Picture Match for 6-hour per-learner repeat protection
  useEffect(() => {
    if (mode !== 'picture-match' || !currentRound || finished) return;
    const wordIds = currentRound.items.map((it) => it.wordRef?.id).filter((id): id is string => Boolean(id));
    if (wordIds.length === 0) return;
    const key = `${roundIdx}:${wordIds.join(',')}`;
    if (recordedRoundKeyRef.current.has(key)) return;
    recordedRoundKeyRef.current.add(key);
    recordRecognizedWords(wordIds);
  }, [mode, currentRound, roundIdx, finished, recordRecognizedWords]);

  const matchedCountInRound = useMemo(
    () => (currentRound ? currentRound.items.filter((it) => matchedIds[it.id]).length : 0),
    [currentRound, matchedIds],
  );
  const isRoundComplete = currentRound ? matchedCountInRound === currentRound.items.length : false;
  const selectedTile = useMemo(
    () => (currentRound && selectedTileId ? currentRound.tiles.find((t) => t.id === selectedTileId) ?? null : null),
    [currentRound, selectedTileId],
  );

  const startNewSession = useCallback(
    (nextMode: ChitraMatchMode) => {
      playPop();
      completionFiredRef.current = false;
      recordedRoundKeyRef.current.clear();
      setMode(nextMode);
      if (nextMode === 'vachana-match') {
        setCooldownWaitMs(0);
        setRounds(buildVachanaMatchRounds());
      } else {
        const built = buildPictureMatchRounds(wordRecognitionHistory);
        setCooldownWaitMs(built.remainingCooldownMs);
        setRounds(built.rounds);
      }
      setRoundIdx(0);
    setMatchedIds({});
    setSelectedTileId(null);
    setSelectedSlotId(null);
    setWrongSlotId(null);
    setWrongTileId(null);
    setJustMatchedId(null);
    setLastTip(null);
    setScore(0);
    setMistakes(0);
    setStreak(0);
    setFinished(false);
    setCompanionMood('idle');
    setCompanionMessage(
      nextMode === 'vachana-match'
        ? 'Tap a बहुवचनम् (Plural) word tile, then tap its matching एकवचनम् (Singular) card!'
        : 'Tap a Sanskrit word tile, then tap its matching picture card!',
    );
    setCompanionSubtext('Every round uses strictly verified Sanskrit forms — zero द्विवचनम्!');
  }, [wordRecognitionHistory]);

  const handleMatchAttempt = useCallback(
    (slotId: string, tileId: string) => {
      if (!currentRound || matchedIds[slotId] || matchedIds[tileId]) return;

      const slotItem = currentRound.items.find((it) => it.id === slotId);
      const tileItem = currentRound.tiles.find((it) => it.id === tileId);
      if (!slotItem || !tileItem) return;

      setSelectedTileId(null);
      setSelectedSlotId(null);

      if (slotId === tileId) {
        const nextStreak = streak + 1;
        const pointsEarned = 100 + Math.min(50, (nextStreak - 1) * 15);
        const nextScore = score + pointsEarned;

        setWrongSlotId(null);
        setWrongTileId(null);
        setMatchedIds((prev) => ({ ...prev, [slotId]: true }));
        setJustMatchedId(slotId);
        setScore(nextScore);
        setStreak(nextStreak);
        setLastTip(slotItem.grammarTip);
        setCompanionMood('correct');
        setReactionKey((k) => k + 1);
        const selection = speakCompanionFeedback(
          'correct',
          (state) => setMouthOpen(state.mouthOpen),
          {
            correctAnswerText: slotItem.tileDevanagari,
            context: 'fast-paced',
          },
        );
        setCompanionEmotion(selection.emotion);
        setCompanionMessage(`${selection.spokenLine} (${slotItem.tileMeaning})`);
        setCompanionSubtext(slotItem.grammarTip);

        if (matchedPulseTimerRef.current !== null) {
          window.clearTimeout(matchedPulseTimerRef.current);
        }
        matchedPulseTimerRef.current = window.setTimeout(() => {
          setJustMatchedId(null);
        }, 550);

        // Check if this completed the final slot of the final round
        const nextMatchedCount = matchedCountInRound + 1;
        if (nextMatchedCount === currentRound.items.length && roundIdx === rounds.length - 1) {
          window.setTimeout(() => {
            if (completionFiredRef.current) return;
            completionFiredRef.current = true;
            setFinished(true);
            playVictory();
            const stars = mistakes <= 1 ? 3 : mistakes <= 4 ? 2 : 1;
            onComplete(nextScore, stars);
          }, 1650);
        }
      } else {
        setMistakes((m) => m + 1);
        setStreak(0);
        setWrongSlotId(slotId);
        setWrongTileId(tileId);
        setCompanionMood('wrong');
        setReactionKey((k) => k + 1);
        const selection = speakCompanionFeedback(
          'wrong',
          (state) => setMouthOpen(state.mouthOpen),
          { context: 'fast-paced' },
        );
        setCompanionEmotion(selection.emotion);
        setCompanionMessage(selection.spokenLine);
        setCompanionSubtext(
          `${selection.expression.english} Not quite a match for ${tileItem.tileDevanagari} (${tileItem.tilePhonetic}) — tap another card to try again!`,
        );

        if (wrongTimerRef.current !== null) window.clearTimeout(wrongTimerRef.current);
        wrongTimerRef.current = window.setTimeout(() => {
          setWrongSlotId(null);
          setWrongTileId(null);
        }, 680);
      }
    },
    [currentRound, matchedIds, matchedCountInRound, mistakes, onComplete, roundIdx, rounds.length, score, streak],
  );

  const handleTileTap = useCallback(
    (tile: MatchItem) => {
      if (matchedIds[tile.id]) {
        speakSanskrit(tile.tileDevanagari, tile.tilePhonetic);
        return;
      }

      playPop();

      // If a picture/singular card was tapped first, match directly into that card!
      if (selectedSlotId) {
        handleMatchAttempt(selectedSlotId, tile.id);
        return;
      }

      if (selectedTileId === tile.id) {
        setSelectedTileId(null);
        return;
      }

      setWrongTileId(null);
      setWrongSlotId(null);
      setSelectedTileId(tile.id);
      speakSanskrit(tile.tileDevanagari, tile.tilePhonetic);
    },
    [handleMatchAttempt, matchedIds, selectedSlotId, selectedTileId],
  );

  const handleSlotTap = useCallback(
    (item: MatchItem) => {
      if (matchedIds[item.id]) {
        speakSanskrit(item.tileDevanagari, item.tilePhonetic);
        return;
      }

      if (selectedTileId) {
        handleMatchAttempt(item.id, selectedTileId);
        return;
      }

      playPop();
      setWrongSlotId(null);
      setWrongTileId(null);
      setSelectedSlotId((prev) => (prev === item.id ? null : item.id));
    },
    [handleMatchAttempt, matchedIds, selectedTileId],
  );

  const handleNextRound = useCallback(() => {
    if (roundIdx + 1 >= rounds.length) return;
    playNextWordFrogCroak();
    setRoundIdx((r) => r + 1);
    setMatchedIds({});
    setSelectedTileId(null);
    setSelectedSlotId(null);
    setWrongSlotId(null);
    setWrongTileId(null);
    setJustMatchedId(null);
    setLastTip(null);
    setCompanionMood('hopping');
    setReactionKey((k) => k + 1);
    setCompanionMessage('Croak! Croak! Fresh Sanskrit puzzle board ready!');
    setCompanionSubtext('Tap a Sanskrit word tile, then tap its matching picture card.');
  }, [roundIdx, rounds.length]);

  const earnedStars = mistakes <= 1 ? 3 : mistakes <= 4 ? 2 : 1;
  const estimatedCoins = earnedStars * 20 + Math.round(score / 40);

  if (finished) {
    return (
      <div className="max-w-2xl mx-auto bg-white border-2 border-orange-200 rounded-[24px] sm:rounded-[28px] p-5 sm:p-8 text-center space-y-4 sm:space-y-6 shadow-[0_8px_0_#EA580C,0_20px_36px_-12px_rgba(234,88,12,0.22)]">
        <div className="inline-flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-2xl sm:rounded-3xl bg-gradient-to-br from-orange-100 to-amber-50 border-2 border-orange-300 text-3xl sm:text-4xl shadow-inner">
          🧩
        </div>

        <div className="space-y-1.5">
          <p className="text-xs sm:text-sm font-bold text-orange-700 leading-relaxed">
            <span lang="sa" className="sf-sanskrit-title-sm mr-1">चित्र-मिलनम्</span> Complete <span aria-hidden="true">·</span>{' '}
            {mode === 'vachana-match' ? 'एकवचनम् → बहुवचनम्' : 'Picture Vocabulary'}
          </p>
          <h2 className="text-2xl sm:text-4xl font-extrabold leading-relaxed">
            <span lang="sa" className="sf-sanskrit-title">उत्तमम्!</span>
          </h2>
          <p className="text-slate-600 text-xs sm:text-base">
            You matched all {rounds.length * 4} Sanskrit cards with{' '}
            {mistakes === 0 ? 'zero mistakes!' : `${mistakes} gentle retries.`}
          </p>
        </div>

        <div className="flex justify-center">
          <EarnedStarsRow earned={earnedStars} size="md" />
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 max-w-md mx-auto">
          <div className="rounded-xl sm:rounded-2xl bg-orange-50 border border-orange-200 p-2.5 sm:p-3.5">
            <div className="text-[11px] sm:text-xs font-bold text-orange-800">Score</div>
            <div className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">
              {score}
            </div>
          </div>
          <div className="rounded-xl sm:rounded-2xl bg-amber-50 border border-amber-200 p-2.5 sm:p-3.5">
            <div className="text-[11px] sm:text-xs font-bold text-amber-800">Stars</div>
            <div className="font-display text-xl sm:text-2xl font-extrabold text-amber-600 tabular-nums mt-0.5 inline-flex items-center gap-1">
              +{earnedStars} <Star className="w-4 h-4 sm:w-5 sm:h-5 fill-amber-400 text-amber-500" />
            </div>
          </div>
          <div className="rounded-xl sm:rounded-2xl bg-emerald-50 border border-emerald-200 p-2.5 sm:p-3.5">
            <div className="text-[11px] sm:text-xs font-bold text-emerald-800">Coins</div>
            <div className="font-display text-xl sm:text-2xl font-extrabold text-emerald-700 tabular-nums mt-0.5 inline-flex items-center gap-1">
              +{estimatedCoins} <Coins className="w-4 h-4 text-amber-500" />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 pt-1">
          <button
            type="button"
            onClick={() => startNewSession(mode)}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-gradient-to-b from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white text-sm font-extrabold rounded-2xl shadow-[0_4px_0_#C2410C] cursor-pointer transition-all duration-300"
          >
            <RotateCcw className="w-4 h-4" />
            Play Again
          </button>
          <button
            type="button"
            onClick={() =>
              startNewSession(mode === 'picture-match' ? 'vachana-match' : 'picture-match')
            }
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold rounded-2xl cursor-pointer transition-colors duration-300"
          >
            <Sparkles className="w-4 h-4 text-orange-600" />
            Try {mode === 'picture-match' ? 'एकवचनम् → बहुवचनम्' : 'Picture Word Match'}
          </button>
        </div>
      </div>
    );
  }

  if (!currentRound) {
    return (
      <div className="glass-panel rounded-3xl p-5 sm:p-8 max-w-xl mx-auto text-center space-y-4">
        <h3 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
          All Picture Match words practised within 6 hours!
        </h3>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Fresh words unlock automatically in{' '}
          <strong className="text-emerald-700 dark:text-emerald-300">
            {formatCooldownDuration(cooldownWaitMs)}
          </strong>
          . Meanwhile, practise singular-to-plural pairs or try another learning game!
        </p>
        <button
          type="button"
          onClick={() => startNewSession('vachana-match')}
          className="arcade-press inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold rounded-xl cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          Switch to एकवचनम् → बहुवचनम्
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Mode Switcher & Live HUD */}
      <div className="glass-hud flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-4 rounded-2xl sm:rounded-[24px] p-3 sm:p-4">
        <div
          role="group"
          aria-label="Choose matching game mode"
          className="glass-inset inline-flex items-center p-1 rounded-xl gap-1 self-start max-w-full overflow-x-auto no-scrollbar"
        >
          <button
            type="button"
            onClick={() => startNewSession('picture-match')}
            className={`px-3 py-1.5 min-h-[36px] text-xs sm:text-sm font-bold rounded-lg transition-all duration-300 cursor-pointer whitespace-nowrap ${
              mode === 'picture-match'
                ? 'bg-white dark:bg-slate-800 text-orange-800 dark:text-orange-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Picture Word Match
          </button>
          <button
            type="button"
            onClick={() => startNewSession('vachana-match')}
            className={`px-3 py-1.5 min-h-[36px] text-xs sm:text-sm font-bold rounded-lg transition-all duration-300 cursor-pointer whitespace-nowrap ${
              mode === 'vachana-match'
                ? 'bg-white dark:bg-slate-800 text-sky-800 dark:text-sky-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            एकवचनम् → बहुवचनम्
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-4 text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 tabular-nums">
          <span>
            Round <strong className="text-slate-900 dark:text-white">{roundIdx + 1}/{rounds.length}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-orange-700 dark:text-orange-300">{currentRound.topicLabel}</span>
          <span aria-hidden="true">·</span>
          <span>
            Score <strong className="text-slate-900 dark:text-white">{score}</strong>
          </span>
          {streak >= 2 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 dark:text-emerald-400">Streak ×{streak}</span>
            </>
          )}
        </div>
      </div>

      {/* Manduka Frog Interactive Companion */}
      <FrogCompanionBanner
        mood={companionMood}
        mouthOpen={mouthOpen}
        emotion={companionEmotion}
        reactionKey={reactionKey}
        message={companionMessage}
        subtext={companionSubtext}
      />

      {/* Main Tap-to-Match Board */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${mode}-round-${roundIdx}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.42, ease: SMOOTH_EASE }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start"
        >
          {/* Left 7 Columns: 4 Answer Cards — 2 columns on mobile too! */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-bold text-slate-500 px-1">
              <span className="truncate">
                {mode === 'vachana-match'
                  ? '1. एकवचनम् (Singular) Cards'
                  : '1. Picture Cards — Tap to match'}
              </span>
              <span className="tabular-nums shrink-0">
                {matchedCountInRound}/{currentRound.items.length} matched
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
              {currentRound.items.map((item) => {
                const isMatched = Boolean(matchedIds[item.id]);
                const isJustMatched = justMatchedId === item.id;
                const isSlotSelected = selectedSlotId === item.id;
                const isWrong = wrongSlotId === item.id;
                const isReadyForMatch = !isMatched && Boolean(selectedTileId);

                return (
                  <motion.div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSlotSelected}
                    aria-label={
                      isMatched
                        ? `${item.slotTitle} matched with ${item.tileDevanagari}. Tap to listen.`
                        : `Match card for ${item.slotTitle}`
                    }
                    onClick={() => handleSlotTap(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSlotTap(item);
                      }
                    }}
                    animate={
                      isWrong
                        ? { x: [0, -6, 6, -4, 4, 0], scale: 1, y: 0 }
                        : isJustMatched
                          ? { scale: [1, 1.035, 1], y: [0, -3, 0], x: 0 }
                          : isSlotSelected
                            ? { y: -3, scale: 1.015, x: 0 }
                            : { x: 0, y: 0, scale: 1 }
                    }
                    whileHover={isMatched ? undefined : { y: -2 }}
                    whileTap={isMatched ? undefined : { scale: 0.985 }}
                    transition={{ duration: 0.38, ease: SMOOTH_EASE }}
                    className={`relative rounded-[18px] sm:rounded-[24px] border-2 p-2.5 sm:p-4 flex flex-col justify-between gap-2 sm:gap-3 min-h-[138px] sm:min-h-[172px] cursor-pointer touch-manipulation select-none outline-none focus-visible:ring-4 focus-visible:ring-orange-300 transition-[background-color,border-color,box-shadow] duration-300 backdrop-blur-md ${
                      isMatched
                        ? 'bg-gradient-to-b from-emerald-50/75 via-white/60 to-teal-50/65 border-emerald-400 shadow-[0_6px_18px_-6px_rgba(16,185,129,0.28),0_4px_0_#059669]'
                        : isWrong
                          ? 'bg-rose-50/75 border-rose-300 shadow-[0_6px_16px_-6px_rgba(244,63,94,0.22),0_4px_0_#E11D48]'
                          : isSlotSelected
                            ? 'bg-gradient-to-b from-orange-50/75 via-white/62 to-amber-50/68 border-orange-400 shadow-[0_10px_24px_-6px_rgba(249,115,22,0.28),0_4px_0_#EA580C] ring-4 ring-orange-200/75'
                            : isReadyForMatch
                              ? 'bg-gradient-to-b from-amber-50/55 via-white/54 to-orange-50/48 border-orange-300 shadow-[0_6px_16px_-8px_rgba(234,88,12,0.2),0_4px_0_#F59E0B] hover:border-orange-400'
                              : 'bg-white/54 border-white/75 shadow-[0_4px_0_#CBD5E1] hover:border-amber-300'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-2 sm:gap-3 text-center sm:text-left">
                      <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-xl sm:rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border-2 border-amber-200 flex items-center justify-center shrink-0 shadow-sm">
                        {item.wordRef ? (
                          <WordVisual word={item.wordRef} size="sm" />
                        ) : (
                          <span
                            className="text-2xl sm:text-3xl leading-none"
                            role="img"
                            aria-label={item.slotTitle}
                          >
                            {item.slotEmoji}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 w-full">
                        <div className="text-[10px] sm:text-[11px] font-bold text-slate-500 truncate">
                          {item.slotSub}
                        </div>
                        {item.slotDevanagari && (
                          <div className="font-devanagari text-lg sm:text-2xl font-extrabold text-slate-900 leading-tight mt-0.5 break-words">
                            {item.slotDevanagari}
                          </div>
                        )}
                        <div className="font-display text-sm sm:text-lg font-extrabold text-slate-900 leading-snug mt-0.5 break-words">
                          {item.slotTitle}
                        </div>
                      </div>
                    </div>

                    {/* Smooth Answer Landing Zone */}
                    <AnimatePresence mode="wait">
                      {isMatched ? (
                        <motion.div
                          key={`matched-${item.id}`}
                          initial={{ opacity: 0, y: 10, scale: 0.94 }}
                          animate={{ opacity: 1, y: 0, scale: [0.94, 1.03, 1] }}
                          transition={{ duration: 0.4, ease: SMOOTH_EASE }}
                          className="rounded-xl sm:rounded-2xl bg-emerald-100/85 border border-emerald-300 px-2 sm:px-3 py-2 flex items-center justify-between gap-1.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 text-emerald-800 font-devanagari text-base sm:text-xl font-extrabold leading-tight">
                              <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 shrink-0" />
                              <span className="truncate">{item.tileDevanagari}</span>
                            </div>
                            <div className="text-[10px] sm:text-xs font-bold text-emerald-700 truncate">
                              {item.tilePhonetic}
                            </div>
                          </div>
                          <AudioSpeakerButton
                            text={item.tileDevanagari}
                            phoneticHint={item.tilePhonetic}
                            kind="sanskrit"
                            controlId={`chitra-matched-${item.id}`}
                            audioItemKey={`game:chitra:${item.id}`}
                            size="xs"
                            variant="emerald"
                            ariaLabel={`Hear ${item.tileMeaning}`}
                          />
                        </motion.div>
                      ) : (
                        <motion.div
                          key={`empty-${item.id}`}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.34, ease: SMOOTH_EASE }}
                          className={`rounded-xl sm:rounded-2xl border-2 px-2 py-2 sm:py-2.5 text-center text-[11px] sm:text-xs font-bold transition-all duration-300 ${
                            isWrong
                              ? 'bg-rose-100/75 border-rose-300 text-rose-800'
                              : isSlotSelected
                                ? 'bg-orange-100/75 border-orange-400 text-orange-900'
                                : isReadyForMatch
                                  ? 'bg-orange-50/90 border-orange-300 text-orange-800'
                                  : 'bg-slate-50/90 border-slate-200 text-slate-500'
                          }`}
                        >
                          {isWrong
                            ? 'Try another word'
                            : isSlotSelected
                              ? 'Selected — tap word'
                              : selectedTile
                                ? `Match ${selectedTile.tileDevanagari}`
                                : mode === 'vachana-match'
                                  ? 'Tap a plural word'
                                  : 'Tap a word to match'}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })}
            </div>
          </div>

          {/* Right 5 Columns: Smooth Tap-to-Select Sanskrit Word Tiles */}
          <div className="lg:col-span-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs font-bold text-slate-500 px-1">
              <span>2. Sanskrit Word Tiles — Tap to Select</span>
              <span className="shrink-0">Tap speaker</span>
            </div>

            <div className="bg-gradient-to-b from-amber-50/54 via-white/50 to-orange-50/46 backdrop-blur-md border-2 border-amber-200/80 rounded-[20px] sm:rounded-[24px] p-3 sm:p-4 space-y-2.5 sm:space-y-3 shadow-[0_5px_0_rgba(217,119,6,0.22)]">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                {currentRound.tiles.map((tile) => {
                  const isUsed = Boolean(matchedIds[tile.id]);
                  const isSelected = selectedTileId === tile.id;
                  const isWrong = wrongTileId === tile.id;

                  return (
                    <motion.div
                      key={tile.id}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={
                        isUsed
                          ? `${tile.tileDevanagari} (${tile.tilePhonetic}), matched. Tap to hear again.`
                          : `Select Sanskrit word ${tile.tileDevanagari} (${tile.tilePhonetic})`
                      }
                      onClick={() => handleTileTap(tile)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleTileTap(tile);
                        }
                      }}
                      animate={
                        isWrong
                          ? { x: [0, -6, 6, -4, 4, 0], y: 0, scale: 1 }
                          : isSelected
                            ? { y: -3, scale: 1.02, x: 0 }
                            : isUsed
                              ? { y: 0, scale: 0.99, x: 0 }
                              : { y: 0, scale: 1, x: 0 }
                      }
                      whileHover={isUsed ? undefined : { y: -2, scale: 1.01 }}
                      whileTap={isUsed ? undefined : { scale: 0.985 }}
                      transition={{ duration: 0.36, ease: SMOOTH_EASE }}
                      className={`rounded-2xl sm:rounded-[20px] border-2 px-3 sm:px-4 py-2.5 sm:py-3.5 min-h-[58px] flex items-center justify-between gap-2.5 cursor-pointer touch-manipulation select-none outline-none focus-visible:ring-4 focus-visible:ring-orange-300 transition-[background-color,border-color,box-shadow,opacity] duration-300 ${
                        isUsed
                          ? 'bg-emerald-50/70 border-emerald-200 opacity-70 shadow-none'
                          : isWrong
                            ? 'bg-rose-50 border-rose-300 shadow-[0_6px_16px_-6px_rgba(244,63,94,0.22),0_4px_0_#E11D48]'
                            : isSelected
                              ? 'bg-gradient-to-b from-orange-50 via-white to-amber-50/90 border-orange-400 shadow-[0_12px_26px_-6px_rgba(249,115,22,0.34),0_4px_0_#EA580C] ring-4 ring-orange-200/80'
                              : 'bg-white border-amber-200 hover:border-orange-300 shadow-[0_6px_14px_-8px_rgba(217,119,6,0.26),0_4px_0_#E5A93C]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isUsed && (
                          <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600 shrink-0" aria-hidden="true" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`font-devanagari text-xl sm:text-2xl font-extrabold leading-tight ${
                                isUsed ? 'text-emerald-900' : 'text-slate-900'
                              }`}
                            >
                              {tile.tileDevanagari}
                            </span>
                            {isSelected && !isUsed && (
                              <span className="text-[11px] font-extrabold text-orange-700">
                                · Selected
                              </span>
                            )}
                            {isUsed && (
                              <span className="text-[11px] font-bold text-emerald-700">
                                · Matched
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-xs font-bold truncate mt-0.5 ${
                              isUsed ? 'text-emerald-700' : 'text-orange-800'
                            }`}
                          >
                            {tile.tilePhonetic}{' '}
                            <span className="text-slate-400 font-medium">({tile.tileIast})</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <DeveloperEditTrigger
                          size="xs"
                          target={{
                            itemKey: `game:chitra:${tile.id}`,
                            sectionLabel: 'Games',
                            topicLabel: 'Chitra Drag & Match',
                            itemLabel: `${tile.tileDevanagari} (${tile.tileMeaning})`,
                            sanskritText: tile.tileDevanagari,
                            phoneticHint: tile.tilePhonetic,
                            supportsVisual: true,
                            supportsAudio: true,
                          }}
                        />
                        <AudioSpeakerButton
                          text={tile.tileDevanagari}
                          phoneticHint={tile.tilePhonetic}
                          kind="sanskrit"
                          controlId={`chitra-tile-${tile.id}`}
                          audioItemKey={`game:chitra:${tile.id}`}
                          size="sm"
                          variant={isUsed ? 'emerald' : isSelected ? 'solid-sky' : 'amber'}
                          ariaLabel={`Listen to ${tile.tileDevanagari}`}
                        />
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {lastTip && (
                <motion.div
                  key={lastTip}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.36, ease: SMOOTH_EASE }}
                  className="pt-2.5 border-t border-amber-200/70 text-xs font-medium text-slate-600 leading-relaxed"
                >
                  <strong className="text-amber-800">Grammar Note:</strong> {lastTip}
                </motion.div>
              )}
            </div>

            {isRoundComplete && roundIdx + 1 < rounds.length && (
              <motion.button
                type="button"
                initial={{ opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                whileHover={{ y: -2, scale: 1.015 }}
                whileTap={{ y: 1, scale: 0.985 }}
                transition={{ duration: 0.38, ease: SMOOTH_EASE }}
                onClick={handleNextRound}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[48px] bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white text-sm sm:text-base font-extrabold rounded-2xl shadow-[0_5px_0_#047857] cursor-pointer transition-colors duration-250"
              >
                Next Puzzle Round ({roundIdx + 2}/{rounds.length})
                <ArrowRight className="w-5 h-5" />
              </motion.button>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
