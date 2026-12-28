import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { QUESTION_STAGE_TRANSITION } from '../../utils/motionTokens';
import { RotateCcw, Lightbulb, Trophy, Shuffle, Undo2 } from 'lucide-react';
import {
  CATEGORIES,
  SANSKRIT_WORDS,
  type SanskritWord,
  type SyllableTile,
  type WordCategory,
} from '../../data/sanskritData';
import {
  playNextWordFrogCroak,
  playPop,
  playVictory,
  speakCompanionFeedback,
} from '../../utils/sound';
import { AudioSpeakerButton } from '../AudioSpeakerButton';
import { DeveloperEditTrigger } from '../developer/DeveloperEditTrigger';
import { WordVisual } from '../WordVisual';
import { FrogCompanionBanner, type CompanionMood } from '../FrogCompanionBanner';
import type { FrogFeedbackEmotion } from '../../../shared/frogFeedbackEngine';
import {
  deduplicateWordsByMeaning,
  getWordTopicLabel,
  pickContextualDecoySyllable,
} from '../../utils/quizOptions';

type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';
type WordCountOption = 6 | 10 | 15;

interface TileInstance {
  uid: string;
  tile: SyllableTile;
}

interface ShabdaBlocksGameProps {
  onComplete: (score: number, starsEarned: number) => void;
}

const BLOCK_COLORS = [
  'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100',
  'bg-sky-50 border-sky-300 text-sky-950 hover:bg-sky-100',
  'bg-emerald-50 border-emerald-300 text-emerald-950 hover:bg-emerald-100',
  'bg-rose-50 border-rose-300 text-rose-950 hover:bg-rose-100',
  'bg-violet-50 border-violet-300 text-violet-950 hover:bg-violet-100',
];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeDeckForWord(word: SanskritWord): TileInstance[] {
  // Choose a plausible decoy syllable from another Sanskrit word in the same semantic topic
  const extra = pickContextualDecoySyllable(word);
  const raw = [...word.syllables, ...(extra ? [extra] : [])].map((tile, idx) => ({
    uid: `${word.id}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    tile,
  }));

  let shuffled = shuffleArray(raw);
  if (
    word.syllables.length >= 2 &&
    shuffled.slice(0, word.syllables.length).every((t, i) => t.tile.dev === word.syllables[i].dev)
  ) {
    shuffled = [...shuffled.slice(1), shuffled[0]];
  }
  return shuffled;
}

export const ShabdaBlocksGame: React.FC<ShabdaBlocksGameProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [showPhonetics, setShowPhonetics] = useState(true);
  const [wordCount, setWordCount] = useState<WordCountOption>(10);
  const [topicFilter, setTopicFilter] = useState<WordCategory | 'All'>('All');
  const [words, setWords] = useState<SanskritWord[]>([]);
  const [wordIdx, setWordIdx] = useState(0);
  const [bank, setBank] = useState<TileInstance[]>([]);
  const [placed, setPlaced] = useState<TileInstance[]>([]);
  const [score, setScore] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'correct' | 'hint' | 'wrong'; text: string } | null>(null);
  const [solvedNow, setSolvedNow] = useState(false);
  const [companionMood, setCompanionMood] = useState<CompanionMood>('idle');
  const [companionEmotion, setCompanionEmotion] = useState<FrogFeedbackEmotion | undefined>(undefined);
  const [companionHeadline, setCompanionHeadline] = useState<string | null>(null);
  const [mouthOpen, setMouthOpen] = useState(0);
  const [reactionKey, setReactionKey] = useState(0);
  const timersRef = useRef<number[]>([]);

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
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const totalWords = words.length;
  const currentWord = words[wordIdx];

  const loadWord = useCallback((word: SanskritWord, withNextHop = false) => {
    setBank(makeDeckForWord(word));
    setPlaced([]);
    setFeedback(null);
    setSolvedNow(false);
    setMouthOpen(0);
    if (withNextHop) {
      setCompanionMood('hopping');
      setReactionKey((k) => k + 1);
      scheduleTimer(() => {
        setCompanionMood((curr) => (curr === 'hopping' ? 'idle' : curr));
      }, 480);
    } else {
      setCompanionMood('idle');
    }
  }, [scheduleTimer]);

  const startGame = useCallback(
    (count: WordCountOption = wordCount, topic: WordCategory | 'All' = topicFilter) => {
      clearTimers();
      playPop();
      const candidates = deduplicateWordsByMeaning(
        SANSKRIT_WORDS.filter(
          (w) =>
            w.syllables.length >= 2 &&
            w.syllables.length <= 5 &&
            (topic === 'All' || w.category === topic),
        ),
      );
      const selected = shuffleArray(candidates).slice(0, Math.min(count, candidates.length));
      setWords(selected);
      setWordIdx(0);
      setScore(0);
      setHintsUsed(0);
      if (selected[0]) {
        loadWord(selected[0], false);
      }
      setPhase('PLAYING');
    },
    [wordCount, topicFilter, loadWord, clearTimers],
  );

  const checkSolved = useCallback(
    (nextPlaced: TileInstance[], word: SanskritWord) => {
      if (nextPlaced.length !== word.syllables.length) return;

      const isMatch = nextPlaced.every((item, i) => item.tile.dev === word.syllables[i].dev);
      if (isMatch) {
        setSolvedNow(true);
        setCompanionMood('correct');
        setReactionKey((k) => k + 1);
        const selection = speakCompanionFeedback(
          'correct',
          ({ mouthOpen: nextMouth }) => {
            setMouthOpen(nextMouth);
          },
          {
            correctAnswerText: word.devanagari,
            correctAnswerItemKey: `word:${word.id}`,
            context: 'learning',
          },
        );
        setCompanionEmotion(selection.emotion);
        setCompanionHeadline(selection.spokenLine);
        const nextScore = score + 120;
        setScore(nextScore);
        setFeedback({
          type: 'correct',
          text: `${word.devanagari} (${word.phonetic}) means ${word.english}!`,
        });

        scheduleTimer(() => {
          if (wordIdx + 1 >= totalWords) {
            const stars = hintsUsed <= 2 ? 3 : hintsUsed <= 5 ? 2 : 1;
            playVictory();
            onComplete(nextScore, stars);
            setPhase('GAME_OVER');
          } else {
            const next = words[wordIdx + 1];
            playNextWordFrogCroak();
            setCompanionHeadline(null);
            setCompanionEmotion(undefined);
            setWordIdx((prev) => prev + 1);
            if (next) loadWord(next, true);
          }
        }, 3100);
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
        setFeedback({
          type: 'wrong',
          text: `${selection.expression.english} Tap a placed block to swap it, or listen to the word for a sound clue.`,
        });
      }
    },
    [score, wordIdx, totalWords, words, hintsUsed, onComplete, loadWord, scheduleTimer],
  );

  const handlePlaceTile = (item: TileInstance) => {
    if (!currentWord || solvedNow) return;
    if (placed.length >= currentWord.syllables.length) return;
    playPop();
    const nextPlaced = [...placed, item];
    setPlaced(nextPlaced);
    setBank((prev) => prev.filter((b) => b.uid !== item.uid));
    setFeedback(null);
    checkSolved(nextPlaced, currentWord);
  };

  const handleRemovePlaced = (item: TileInstance) => {
    if (solvedNow) return;
    playPop();
    setPlaced((prev) => prev.filter((p) => p.uid !== item.uid));
    setBank((prev) => [...prev, item]);
    setFeedback(null);
  };

  const handleHint = () => {
    if (!currentWord || solvedNow) return;
    setHintsUsed((h) => h + 1);
    playPop();

    let targetSlot = placed.findIndex((p, i) => p.tile.dev !== currentWord.syllables[i]?.dev);
    let workingPlaced = [...placed];
    let workingBank = [...bank];

    if (targetSlot !== -1) {
      const returned = workingPlaced.slice(targetSlot);
      workingPlaced = workingPlaced.slice(0, targetSlot);
      workingBank = [...workingBank, ...returned];
    } else {
      targetSlot = workingPlaced.length;
    }

    const neededDev = currentWord.syllables[targetSlot]?.dev;
    const foundIdx = workingBank.findIndex((b) => b.tile.dev === neededDev);
    if (foundIdx !== -1) {
      const [chosen] = workingBank.splice(foundIdx, 1);
      const nextPlaced = [...workingPlaced, chosen];
      setPlaced(nextPlaced);
      setBank(workingBank);
      setFeedback({
        type: 'hint',
        text: `Hint placed block #${targetSlot + 1}: ${chosen.tile.dev} (${chosen.tile.rom})!`,
      });
      checkSolved(nextPlaced, currentWord);
    }
  };

  const earnedStars = useMemo(() => (hintsUsed <= 2 ? 3 : hintsUsed <= 5 ? 2 : 1), [hintsUsed]);

  if (phase === 'TITLE_MENU') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-7 max-w-3xl mx-auto">
        <div className="flex flex-col md:flex-row gap-4 sm:gap-7 items-start">
          <div className="w-full md:w-5/12 aspect-[16/10] md:aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 shrink-0">
            <img
              src="/src/assets/images/game_shabda_blocks_1795848753790.jpg"
              alt="Shabda Blocks colorful wooden letter blocks"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 w-full space-y-4">
            <div>
              <p className="text-xs sm:text-sm font-medium text-amber-700">
                Syllables & Script <span aria-hidden="true">·</span>{' '}
                {SANSKRIT_WORDS.filter((w) => w.syllables.length >= 2 && w.syllables.length <= 5).length} Buildable Words{' '}
                <span aria-hidden="true">·</span> Audio Helper
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold mt-1 leading-relaxed flex flex-wrap items-baseline gap-2">
                <span lang="sa" className="sf-sanskrit-title">शब्दनिर्माणम्</span>
                <span className="font-display text-sm sm:text-base font-semibold text-slate-500">Shabda Blocks</span>
              </h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Snap wooden Devanagari syllable blocks together in order to build each Sanskrit word — watch out for the extra decoy block!
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-500">Words per round</span>
                <div className="inline-flex p-1 bg-slate-100 rounded-xl gap-1">
                  {([6, 10, 15] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setWordCount(n)}
                      className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                        wordCount === n ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {n} Words
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-500">Tile labels</span>
                <div className="inline-flex p-1 bg-slate-100 rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() => setShowPhonetics(true)}
                    className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      showPhonetics ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    + Sounds
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPhonetics(false)}
                    className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      !showPhonetics ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Script Only
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="blocks-chapter" className="block text-xs font-semibold text-slate-500">
                Book chapter (संस्कृत चित्रपदकोशः)
              </label>
              <select
                id="blocks-chapter"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value as WordCategory | 'All')}
                className="w-full sm:w-80 px-3.5 py-2.5 min-h-[42px] bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:border-amber-500 cursor-pointer"
              >
                <option value="All">
                  All Chapters ({SANSKRIT_WORDS.filter((w) => w.syllables.length >= 2 && w.syllables.length <= 5).length} words)
                </option>
                {CATEGORIES.map((cat) => {
                  const count = SANSKRIT_WORDS.filter(
                    (w) => w.category === cat && w.syllables.length >= 2 && w.syllables.length <= 5,
                  ).length;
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
              onClick={() => startGame(wordCount, topicFilter)}
              className="w-full sm:w-auto px-6 py-3 min-h-[44px] bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              Start Building Words
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'GAME_OVER') {
    return (
      <div className="glass-panel rounded-2xl p-5 sm:p-8 max-w-2xl mx-auto text-center animate-pop">
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-amber-100/80 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center mx-auto mb-3.5">
          <Trophy className="w-7 h-7 sm:w-8 sm:h-8" />
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">Master Block Builder!</h2>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1.5">
          You assembled all {totalWords} Sanskrit words out of Devanagari syllables!
        </p>

        <div className="flex items-center justify-center gap-2 my-4 sm:my-6" aria-label={`Earned ${earnedStars} out of 3 stars`}>
          {[1, 2, 3].map((n) => (
            <span key={n} className={`text-3xl sm:text-4xl ${n <= earnedStars ? '' : 'opacity-25 grayscale'}`}>
              ⭐
            </span>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 border-y border-slate-200/60 dark:border-white/10 py-4 mb-5 sm:mb-7 max-w-sm mx-auto">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Score</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">{score}</div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Hints Used</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums mt-0.5">{hintsUsed}</div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2.5 sm:gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => startGame(wordCount, topicFilter)}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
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

  return (
    <div className="max-w-3xl mx-auto space-y-3.5 sm:space-y-5">
      {/* HUD */}
      <div className="glass-hud rounded-2xl px-3.5 sm:px-5 py-2.5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-4 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
          <span>
            Word <strong className="text-slate-900 dark:text-white">{wordIdx + 1}</strong>/{totalWords}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span>
            Score: <strong className="text-amber-700 dark:text-amber-400">{score}</strong>
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowPhonetics((s) => !s)}
            className="glass-control px-2.5 sm:px-3 py-1.5 min-h-[36px] text-xs font-semibold text-slate-700 dark:text-slate-100 rounded-lg cursor-pointer whitespace-nowrap"
          >
            {showPhonetics ? 'Hide Sounds' : 'Show Sounds'}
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
            onClick={handleHint}
            disabled={solvedNow}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[36px] text-xs font-semibold text-amber-800 dark:text-amber-200 bg-amber-100/75 hover:bg-amber-200/80 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 rounded-lg transition-colors duration-250 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            Hint
          </button>
        </div>
      </div>

      {/* Wooden Table Stage */}
      {currentWord && (
        <div className="glass-panel rounded-2xl p-4 sm:p-7 space-y-4 sm:space-y-6">
          <motion.div
            key={`blocks-word-${wordIdx}-${currentWord.id}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={QUESTION_STAGE_TRANSITION}
            className="text-center space-y-1.5"
          >
            <div className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">
              {getWordTopicLabel(currentWord)} <span aria-hidden="true">·</span> {currentWord.syllables.length} syllables
            </div>
            <div className="flex items-center justify-center gap-2.5 sm:gap-3">
              <WordVisual word={currentWord} size="lg" />
              <h3 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
                {currentWord.english}
              </h3>
            </div>
            <div className="flex items-center justify-center gap-2 pt-0.5">
              <AudioSpeakerButton
                text={currentWord.devanagari}
                phoneticHint={currentWord.phonetic}
                audioItemKey={`word:${currentWord.id}`}
                size="sm"
                variant="sky"
                label={`Hear Word (${showPhonetics ? currentWord.phonetic : 'Audio'})`}
                ariaLabel={`Listen to Sanskrit word ${currentWord.devanagari}`}
              />
              <DeveloperEditTrigger
                size="xs"
                target={{
                  itemKey: `word:${currentWord.id}`,
                  sectionLabel: 'Games',
                  topicLabel: 'Śabda Blocks',
                  itemLabel: `${currentWord.devanagari} (${currentWord.english})`,
                  sanskritText: currentWord.devanagari,
                  phoneticHint: currentWord.phonetic,
                  defaultEmoji: currentWord.emoji,
                  supportsVisual: true,
                  supportsAudio: true,
                }}
              />
            </div>
          </motion.div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 sm:p-5">
            <div className="text-[11px] sm:text-xs font-semibold text-slate-500 text-center mb-2.5">
              Your Sanskrit Word Tray (tap a placed block to remove)
            </div>
            <div className="flex items-center justify-center flex-wrap gap-2 sm:gap-3">
              {currentWord.syllables.map((_, slotIdx) => {
                const filled = placed[slotIdx];
                return filled ? (
                  <button
                    key={filled.uid}
                    type="button"
                    disabled={solvedNow}
                    onClick={() => handleRemovePlaced(filled)}
                    className={`min-w-[60px] sm:min-w-[78px] min-h-[60px] sm:min-h-[78px] px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl sm:rounded-2xl border-2 flex flex-col items-center justify-center transition-all cursor-pointer animate-pop ${
                      solvedNow
                        ? 'bg-emerald-600 border-emerald-700 text-white'
                        : 'bg-sky-600 border-sky-700 text-white hover:bg-sky-700'
                    }`}
                  >
                    <span className="font-devanagari text-2xl sm:text-3xl font-bold">{filled.tile.dev}</span>
                    {showPhonetics && (
                      <span className="text-[11px] sm:text-xs font-semibold opacity-90 mt-0.5">{filled.tile.rom}</span>
                    )}
                  </button>
                ) : (
                  <div
                    key={slotIdx}
                    className="min-w-[60px] sm:min-w-[78px] min-h-[60px] sm:min-h-[78px] px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl sm:rounded-2xl border-2 border-dashed border-slate-300 bg-white flex flex-col items-center justify-center text-slate-400"
                  >
                    <span className="text-base sm:text-lg font-bold tabular-nums">{slotIdx + 1}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[11px] sm:text-xs font-semibold text-slate-500">Tap blocks to build the word</span>
              <div className="flex items-center gap-3">
                {placed.length > 0 && !solvedNow && (
                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      setBank((prev) => [...prev, ...placed]);
                      setPlaced([]);
                      setFeedback(null);
                    }}
                    className="inline-flex items-center gap-1 min-h-[34px] text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    playPop();
                    setBank((prev) => shuffleArray(prev));
                  }}
                  className="inline-flex items-center gap-1 min-h-[34px] text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Shuffle
                </button>
              </div>
            </div>

            <div className="flex items-center justify-center flex-wrap gap-2.5 sm:gap-3.5 min-h-[72px] sm:min-h-[88px]">
              {bank.map((item, idx) => (
                <button
                  key={item.uid}
                  type="button"
                  disabled={solvedNow}
                  onClick={() => handlePlaceTile(item)}
                  className={`min-w-[60px] sm:min-w-[78px] min-h-[60px] sm:min-h-[78px] px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl sm:rounded-2xl border-2 flex flex-col items-center justify-center transition-all hover:-translate-y-0.5 active:scale-95 cursor-pointer ${
                    BLOCK_COLORS[idx % BLOCK_COLORS.length]
                  }`}
                >
                  <span className="font-devanagari text-2xl sm:text-3xl font-bold">{item.tile.dev}</span>
                  {showPhonetics && (
                    <span className="text-[11px] sm:text-xs font-semibold opacity-80 mt-0.5">{item.tile.rom}</span>
                  )}
                </button>
              ))}
            </div>
          </div>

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
                    ? 'Croak! Croak! Hopping to the next word!'
                    : feedback?.type === 'hint'
                      ? feedback.text
                      : 'Tap the Devanagari syllable blocks in order to build the word!'
            }
            subtext={
              feedback && feedback.type !== 'hint' ? feedback.text : undefined
            }
          />
        </div>
      )}
    </div>
  );
};
