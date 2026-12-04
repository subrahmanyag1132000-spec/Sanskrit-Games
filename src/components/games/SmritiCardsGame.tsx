import React, { useCallback, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { RotateCcw, Trophy, CheckCircle2 } from 'lucide-react';
import {
  CATEGORIES,
  SANSKRIT_WORDS,
  type SanskritWord,
  type WordCategory,
} from '../../data/sanskritData';
import { playCorrect, playPop, playVictory, playWrong, speakSanskrit } from '../../utils/sound';
import { WordVisual } from '../WordVisual';
import { MINI_TILE_SPRING } from '../ArcadeTileElements';
import { deduplicateWordsByMeaning } from '../../utils/quizOptions';
import { AudioSpeakerButton } from '../AudioSpeakerButton';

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
      speakSanskrit(card.word.devanagari, card.word.phonetic);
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
          playCorrect();
          const nextMatched = [...matchedWordIds, second.wordId];
          setMatchedWordIds(nextMatched);
          setFlippedUids([]);
          setLastMatch(second.word);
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
          playWrong();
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
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 max-w-3xl mx-auto">
        <div className="flex flex-col md:flex-row gap-8 items-start">
          <div className="w-full md:w-5/12 aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 shrink-0">
            <img
              src="/src/assets/images/game_smriti_cards_1795848754011.jpg"
              alt="Smriti Cards illustrated tabletop memory game"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 space-y-5">
            <div>
              <p className="text-sm font-medium text-sky-700">
                Memory & Recall <span aria-hidden="true">·</span> {SANSKRIT_WORDS.length} Words Pool <span aria-hidden="true">·</span> 3 Board Sizes
              </p>
              <h2 className="font-display text-3xl font-extrabold text-slate-900 mt-1">
                Smriti Cards <span className="font-devanagari font-semibold text-sky-700 text-2xl ml-1">स्मृति क्रीडा</span>
              </h2>
              <p className="text-slate-600 mt-2 leading-relaxed">
                Flip two cards at a time to pair each Sanskrit word card with its matching picture and English meaning. Every Sanskrit card speaks out loud when flipped!
              </p>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-500">Pick tabletop size</span>
              <div className="inline-flex p-1 bg-slate-100 rounded-xl gap-1">
                {([6, 8, 10] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPairCount(n)}
                    className={`px-3 py-1.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                      pairCount === n ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {n} Pairs
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="smriti-chapter" className="block text-xs font-semibold text-slate-500">
                Book chapter (संस्कृत चित्रपदकोशः)
              </label>
              <select
                id="smriti-chapter"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value as WordCategory | 'All')}
                className="w-full sm:w-80 px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:border-sky-500 cursor-pointer"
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
              className="px-6 py-3 bg-sky-600 hover:bg-sky-700 text-white font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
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
      <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10 max-w-2xl mx-auto text-center animate-pop">
        <div className="w-16 h-16 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center mx-auto mb-4">
          <Trophy className="w-8 h-8" />
        </div>
        <h2 className="font-display text-3xl font-extrabold text-slate-900">All Pairs Matched!</h2>
        <p className="text-slate-600 mt-2">
          Super sharp memory! You matched every Sanskrit word in {moves} moves.
        </p>

        <div className="flex items-center justify-center gap-2 my-6">
          {[1, 2, 3].map((n) => (
            <span key={n} className={`text-4xl ${n <= earnedStars ? '' : 'opacity-25 grayscale'}`}>
              ⭐
            </span>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-4 border-y border-slate-100 py-5 mb-7 max-w-sm mx-auto">
          <div>
            <div className="text-xs font-medium text-slate-500">Score</div>
            <div className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-0.5">{finalScore}</div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Moves</div>
            <div className="font-display text-2xl font-bold text-sky-700 tabular-nums mt-0.5">{moves}</div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => startGame(pairCount, topicFilter)}
            className="inline-flex items-center gap-2 px-6 py-3 bg-sky-600 hover:bg-sky-700 text-white font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            Play Again
          </button>
          <button
            type="button"
            onClick={() => setPhase('TITLE_MENU')}
            className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            Change Size / Theme
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* HUD */}
      <div className="bg-white border border-slate-200 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 text-sm font-semibold text-slate-700 tabular-nums">
          <span>
            Matched: <strong className="text-emerald-700">{matchedWordIds.length}</strong> / {actualPairs}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            Moves: <strong className="text-slate-900">{moves}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>{topicFilter === 'All' ? 'All Worlds' : topicFilter}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPhase('TITLE_MENU')}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            Options
          </button>
          <button
            type="button"
            onClick={() => startGame(pairCount, topicFilter)}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            aria-label="Restart memory game"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Classic Tabletop Felt Grid */}
      <div className="rounded-2xl bg-[#0F5132] p-5 sm:p-7 border border-emerald-900">
        <div
          className={`grid gap-3 sm:gap-4 ${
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
                whileHover={!isFaceUp ? { y: -5, scale: 1.03 } : undefined}
                whileTap={!isFaceUp ? { y: 3, scale: 0.96 } : undefined}
                transition={MINI_TILE_SPRING}
                aria-label={
                  isFaceUp
                    ? card.kind === 'sanskrit'
                      ? `${card.word.devanagari} (${card.word.phonetic})`
                      : card.word.english
                    : 'Face-down card'
                }
                className={`relative min-h-[112px] sm:min-h-[126px] rounded-[20px] p-3 flex flex-col items-center justify-center text-center border-2 transition-shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 will-change-transform ${
                  isMatched
                    ? 'bg-gradient-to-b from-emerald-50 to-teal-50 border-emerald-400 text-emerald-950 shadow-[0_4px_0_#059669] ring-2 ring-emerald-300/70'
                    : isFaceUp
                      ? 'bg-gradient-to-b from-white to-sky-50 border-sky-300 text-slate-900 shadow-[0_5px_0_#0284C7] ring-2 ring-sky-200/80 animate-pop'
                      : 'bg-gradient-to-b from-sky-600 to-sky-700 hover:from-sky-500 hover:to-sky-600 border-sky-300/70 text-sky-100 shadow-[0_6px_0_#075985,0_10px_18px_-6px_rgba(2,132,199,0.45)] cursor-pointer'
                }`}
              >
                {!isFaceUp ? (
                  <div className="flex flex-col items-center justify-center gap-1">
                    <span className="font-devanagari text-2xl sm:text-3xl font-extrabold text-amber-300 drop-shadow-xs">
                      अ
                    </span>
                    <span className="text-[11px] font-bold tracking-wide text-sky-100">Flip</span>
                  </div>
                ) : card.kind === 'sanskrit' ? (
                  <div className="flex flex-col items-center justify-center">
                    <span className="text-[11px] font-bold text-sky-700 mb-0.5">Sanskrit</span>
                    <span className="font-devanagari text-xl sm:text-2xl font-extrabold text-slate-900">
                      {card.word.devanagari}
                    </span>
                    <span className="text-xs font-semibold text-slate-500 mt-0.5">{card.word.phonetic}</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center">
                    <WordVisual word={card.word} size="md" className="mb-1" />
                    <span className="font-display text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                      {card.word.english}
                    </span>
                  </div>
                )}
              </motion.button>
            );
          })}
        </div>

        {/* Last matched celebration bar */}
        <div className="min-h-[44px] mt-5 flex items-center justify-center">
          {lastMatch && (
            <div className="inline-flex items-center gap-3 px-4 py-2 rounded-xl bg-white/95 text-slate-900 text-sm font-semibold animate-pop">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Matched! <span className="font-devanagari text-base">{lastMatch.devanagari}</span> ({lastMatch.phonetic}) ={' '}
                {lastMatch.english}
              </span>
              <AudioSpeakerButton
                text={lastMatch.devanagari}
                phoneticHint={lastMatch.phonetic}
                kind="sanskrit"
                controlId={`smriti-match-${lastMatch.id}`}
                size="xs"
                variant="sky"
                ariaLabel={`Hear ${lastMatch.english} in Sanskrit`}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
