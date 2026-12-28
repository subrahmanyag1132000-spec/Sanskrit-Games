import React, { useCallback, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { RotateCcw, Trophy, CheckCircle2 } from 'lucide-react';
import {
  CATEGORIES,
  SANSKRIT_WORDS,
  type SanskritWord,
  type WordCategory,
} from '../../data/sanskritData';
import { playPop, playVictory, speakCompanionFeedback, speakSanskrit } from '../../utils/sound';
import { WordVisual } from '../WordVisual';
import { MINI_TILE_SPRING } from '../ArcadeTileElements';
import { deduplicateWordsByMeaning } from '../../utils/quizOptions';
import { AudioSpeakerButton } from '../AudioSpeakerButton';
import { DeveloperEditTrigger } from '../developer/DeveloperEditTrigger';

type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';
type GridSize = 6 | 8 | 10;

interface MemoryCard {
  uid: string;
  wordId: string;
  kind: 'sanskrit' | 'english';
  word: SanskritWord;
}

interface SmritiCardsGameProps {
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

function createDeck(pairCount: GridSize, topic: WordCategory | 'All'): MemoryCard[] {
  const rawPool =
    topic === 'All'
      ? SANSKRIT_WORDS
      : SANSKRIT_WORDS.filter((w) => w.category === topic);
  const pool = deduplicateWordsByMeaning(rawPool);
  const chosen = shuffle(pool).slice(0, Math.min(pairCount, pool.length));
  const cards: MemoryCard[] = [];
  chosen.forEach((word) => {
    cards.push({ uid: `${word.id}-sa`, wordId: word.id, kind: 'sanskrit', word });
    cards.push({ uid: `${word.id}-en`, wordId: word.id, kind: 'english', word });
  });
  return shuffle(cards);
}

export const SmritiCardsGame: React.FC<SmritiCardsGameProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [pairCount, setPairCount] = useState<GridSize>(8);
  const [topicFilter, setTopicFilter] = useState<WordCategory | 'All'>('All');
  const [deck, setDeck] = useState<MemoryCard[]>([]);
  const [flippedUids, setFlippedUids] = useState<string[]>([]);
  const [matchedWordIds, setMatchedWordIds] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [lastMatch, setLastMatch] = useState<SanskritWord | null>(null);
  const [lastPraise, setLastPraise] = useState<string | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  const actualPairs = deck.length / 2 || pairCount;

  const startGame = useCallback(
    (pairs: GridSize = pairCount, topic: WordCategory | 'All' = topicFilter) => {
      playPop();
      setPairCount(pairs);
      setTopicFilter(topic);
      setDeck(createDeck(pairs, topic));
      setFlippedUids([]);
      setMatchedWordIds([]);
      setMoves(0);
      setLastMatch(null);
      setLastPraise(null);
      setIsLocked(false);
      setPhase('PLAYING');
    },
    [pairCount, topicFilter],
  );

  const handleFlip = (card: MemoryCard) => {
    if (isLocked || flippedUids.includes(card.uid) || matchedWordIds.includes(card.wordId)) {
      return;
    }

    playPop();
    if (card.kind === 'sanskrit') {
      speakSanskrit(card.word.devanagari, card.word.phonetic, 'sanskrit', undefined, `word:${card.word.id}`);
    }

    const nextFlipped = [...flippedUids, card.uid];
    setFlippedUids(nextFlipped);

    if (nextFlipped.length === 2) {
      setIsLocked(true);
      const nextMoves = moves + 1;
      setMoves(nextMoves);

      const first = deck.find((c) => c.uid === nextFlipped[0]);
      const second = card;

      if (first && first.wordId === second.wordId && first.kind !== second.kind) {
        setTimeout(() => {
          const selection = speakCompanionFeedback('correct', undefined, {
            correctAnswerText: second.word.devanagari,
            correctAnswerItemKey: `word:${second.word.id}`,
            context: 'fast-paced',
          });
          const nextMatched = [...matchedWordIds, second.wordId];
          setMatchedWordIds(nextMatched);
          setFlippedUids([]);
          setLastMatch(second.word);
          setLastPraise(selection.expression.text);
          setIsLocked(false);

          if (nextMatched.length === actualPairs) {
            const finalScore = Math.max(200, actualPairs * 150 - Math.max(0, nextMoves - actualPairs) * 20);
            const stars = nextMoves <= actualPairs + 5 ? 3 : nextMoves <= actualPairs + 10 ? 2 : 1;
            setTimeout(() => {
              playVictory();
              onComplete(finalScore, stars);
              setPhase('GAME_OVER');
            }, 600);
          }
        }, 380);
      } else {
        setTimeout(() => {
          speakCompanionFeedback('wrong', undefined, { context: 'fast-paced' });
          setFlippedUids([]);
          setIsLocked(false);
        }, 850);
      }
    }
  };

  const finalScore = useMemo(
    () => Math.max(200, actualPairs * 150 - Math.max(0, moves - actualPairs) * 20),
    [actualPairs, moves],
  );
  const earnedStars = useMemo(
    () => (moves <= actualPairs + 5 ? 3 : moves <= actualPairs + 10 ? 2 : 1),
    [moves, actualPairs],
  );

  if (phase === 'TITLE_MENU') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-7 max-w-3xl mx-auto">
        <div className="flex flex-col md:flex-row gap-4 sm:gap-7 items-start">
          <div className="w-full md:w-5/12 aspect-[16/10] md:aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 shrink-0">
            <img
              src="/src/assets/images/game_smriti_cards_1795848754011.jpg"
              alt="Smriti Cards illustrated tabletop memory game"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 w-full space-y-4">
            <div>
              <p className="text-xs sm:text-sm font-medium text-sky-700">
                Memory & Recall <span aria-hidden="true">·</span> {SANSKRIT_WORDS.length} Words Pool <span aria-hidden="true">·</span> 3 Board Sizes
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold mt-1 leading-relaxed flex flex-wrap items-baseline gap-2">
                <span lang="sa" className="sf-sanskrit-title">स्मृतिक्रीडा</span>
                <span className="font-display text-sm sm:text-base font-semibold text-slate-500">Smriti Cards</span>
              </h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Flip two cards at a time to pair each Sanskrit word card with its matching picture and English meaning. Every Sanskrit card speaks out loud when flipped!
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-500">Pick tabletop size</span>
              <div className="inline-flex p-1 bg-slate-100 rounded-xl gap-1">
                {([6, 8, 10] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPairCount(n)}
                    className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                      pairCount === n ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {n} Pairs
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="smriti-chapter" className="block text-xs font-semibold text-slate-500">
                Book chapter (संस्कृत चित्रपदकोशः)
              </label>
              <select
                id="smriti-chapter"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value as WordCategory | 'All')}
                className="w-full sm:w-80 px-3.5 py-2.5 min-h-[42px] bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:border-sky-500 cursor-pointer"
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
              onClick={() => startGame(pairCount, topicFilter)}
              className="w-full sm:w-auto px-6 py-3 min-h-[44px] bg-sky-600 hover:bg-sky-700 text-white font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              Deal Cards
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'GAME_OVER') {
    return (
      <div className="glass-panel rounded-2xl p-5 sm:p-8 max-w-2xl mx-auto text-center animate-pop">
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-sky-100/80 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 flex items-center justify-center mx-auto mb-3.5">
          <Trophy className="w-7 h-7 sm:w-8 sm:h-8" />
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">All Pairs Matched!</h2>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1.5">
          Super sharp memory! You matched every Sanskrit word in {moves} moves.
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
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Score</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">{finalScore}</div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Moves</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-sky-700 dark:text-sky-300 tabular-nums mt-0.5">{moves}</div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2.5 sm:gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => startGame(pairCount, topicFilter)}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-sky-600 hover:bg-sky-700 text-white font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Play Again
          </button>
          <button
            type="button"
            onClick={() => setPhase('TITLE_MENU')}
            className="px-4 py-2.5 min-h-[44px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            Change Size / Theme
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-3.5 sm:space-y-5">
      {/* HUD */}
      <div className="bg-white border border-slate-200 rounded-2xl px-3.5 sm:px-5 py-2.5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-4 text-xs sm:text-sm font-semibold text-slate-700 tabular-nums flex-wrap">
          <span>
            Matched: <strong className="text-emerald-700">{matchedWordIds.length}</strong>/{actualPairs}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            Moves: <strong className="text-slate-900">{moves}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300 hidden sm:inline">·</span>
          <span className="hidden sm:inline">{topicFilter === 'All' ? 'All Worlds' : topicFilter}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setPhase('TITLE_MENU')}
            className="px-2.5 sm:px-3 py-1.5 min-h-[36px] text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Options
          </button>
          <button
            type="button"
            onClick={() => startGame(pairCount, topicFilter)}
            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            aria-label="Restart memory game"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Classic Tabletop Felt Grid */}
      <div className="rounded-2xl bg-[#0F5132] p-3 sm:p-6 border border-emerald-900">
        <div
          className={`grid gap-2 sm:gap-3.5 ${
            actualPairs >= 10
              ? 'grid-cols-4 sm:grid-cols-5'
              : 'grid-cols-3 sm:grid-cols-4'
          }`}
        >
          {deck.map((card) => {
            const isMatched = matchedWordIds.includes(card.wordId);
            const isFaceUp = isMatched || flippedUids.includes(card.uid);

            return (
              <motion.button
                key={card.uid}
                type="button"
                onClick={() => handleFlip(card)}
                disabled={isFaceUp}
                whileHover={!isFaceUp ? { y: -4, scale: 1.02 } : undefined}
                whileTap={!isFaceUp ? { y: 2, scale: 0.96 } : undefined}
                transition={MINI_TILE_SPRING}
                aria-label={
                  isFaceUp
                    ? card.kind === 'sanskrit'
                      ? `${card.word.devanagari} (${card.word.phonetic})`
                      : card.word.english
                    : 'Face-down card'
                }
                className={`relative min-h-[88px] sm:min-h-[120px] rounded-[14px] sm:rounded-[20px] p-1.5 sm:p-3 flex flex-col items-center justify-center text-center border-2 transition-shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 will-change-transform ${
                  isMatched
                    ? 'bg-gradient-to-b from-emerald-50 to-teal-50 border-emerald-400 text-emerald-950 shadow-[0_3px_0_#059669] ring-2 ring-emerald-300/70'
                    : isFaceUp
                      ? 'bg-gradient-to-b from-white to-sky-50 border-sky-300 text-slate-900 shadow-[0_4px_0_#0284C7] ring-2 ring-sky-200/80 animate-pop'
                      : 'bg-gradient-to-b from-sky-600 to-sky-700 hover:from-sky-500 hover:to-sky-600 border-sky-300/70 text-sky-100 shadow-[0_5px_0_#075985,0_8px_14px_-6px_rgba(2,132,199,0.45)] cursor-pointer'
                }`}
              >
                {!isFaceUp ? (
                  <div className="flex flex-col items-center justify-center gap-0.5">
                    <span className="font-devanagari text-xl sm:text-3xl font-extrabold text-amber-300 drop-shadow-xs">
                      अ
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-bold tracking-wide text-sky-100">Flip</span>
                  </div>
                ) : card.kind === 'sanskrit' ? (
                  <div className="flex flex-col items-center justify-center max-w-full">
                    <span className="text-[9px] sm:text-[11px] font-bold text-sky-700 mb-0.5 hidden sm:inline">Sanskrit</span>
                    <span className="font-devanagari text-base sm:text-2xl font-extrabold text-slate-900 leading-tight break-words max-w-full">
                      {card.word.devanagari}
                    </span>
                    <span className="text-[10px] sm:text-xs font-semibold text-slate-500 mt-0.5 truncate max-w-full">
                      {card.word.phonetic}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center max-w-full">
                    <WordVisual word={card.word} size="sm" className="mb-1" />
                    <span className="font-display text-xs sm:text-base font-extrabold text-slate-900 leading-tight break-words max-w-full">
                      {card.word.english}
                    </span>
                  </div>
                )}
              </motion.button>
            );
          })}
        </div>

        {/* Last matched celebration bar */}
        <div className="min-h-[42px] mt-3.5 sm:mt-5 flex items-center justify-center">
          {lastMatch && (
            <div className="inline-flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-white/95 text-slate-900 text-xs sm:text-sm font-semibold animate-pop">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                <span className="font-devanagari text-sm sm:text-base">{lastMatch.devanagari}</span> ({lastMatch.phonetic}) ={' '}
                {lastMatch.english}
                {lastPraise ? <span className="font-devanagari text-emerald-700 ml-1.5">{lastPraise}</span> : null}
              </span>
              <AudioSpeakerButton
                text={lastMatch.devanagari}
                phoneticHint={lastMatch.phonetic}
                kind="sanskrit"
                controlId={`smriti-match-${lastMatch.id}`}
                audioItemKey={`word:${lastMatch.id}`}
                size="xs"
                variant="sky"
                ariaLabel={`Hear ${lastMatch.english} in Sanskrit`}
              />
              <DeveloperEditTrigger
                size="xs"
                target={{
                  itemKey: `word:${lastMatch.id}`,
                  sectionLabel: 'Games',
                  topicLabel: 'Smṛti Cards',
                  itemLabel: `${lastMatch.devanagari} (${lastMatch.english})`,
                  sanskritText: lastMatch.devanagari,
                  phoneticHint: lastMatch.phonetic,
                  defaultEmoji: lastMatch.emoji,
                  supportsVisual: true,
                  supportsAudio: true,
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
