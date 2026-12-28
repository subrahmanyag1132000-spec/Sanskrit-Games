import React, { useCallback, useMemo, useState } from 'react';
import { Lightbulb, RotateCcw, Trophy, CheckCircle2 } from 'lucide-react';
import { CATEGORIES, SANSKRIT_WORDS, type SanskritWord, type WordCategory } from '../../data/sanskritData';
import { playPop, playVictory, speakCompanionFeedback } from '../../utils/sound';
import { WordVisual } from '../WordVisual';
import { deduplicateWordsByMeaning } from '../../utils/quizOptions';
import { AudioSpeakerButton } from '../AudioSpeakerButton';
import { DeveloperEditTrigger } from '../developer/DeveloperEditTrigger';
import { useLearnerAuth } from '../../contexts/LearnerAuthContext';
import {
  selectEligibleRecognitionWords,
  type WordRecognitionHistoryState,
} from '../../../shared/wordRecognitionHistory';

type GamePhase = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';
type GridMode = 'phonetic' | 'devanagari';
type PuzzleSize = 5 | 7 | 9;

interface PlacedWord {
  word: SanskritWord;
  cells: { r: number; c: number }[];
  directionLabel: 'Across →' | 'Down ↓';
}

interface PuzzleBoard {
  size: number;
  grid: string[][];
  placed: PlacedWord[];
}

interface WordSeekGameProps {
  onComplete: (score: number, starsEarned: number) => void;
}

const ROMAN_FILL = 'AEIOUKGMNPRSTVLHYD';
const DEV_FILL = ['क', 'म', 'ल', 'स', 'न', 'र', 'त', 'प', 'ग', 'ज', 'व', 'ह', 'द', 'च', 'ता', 'रा', 'शा', 'नी'];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateBoard(
  mode: GridMode,
  targetCount: PuzzleSize,
  topic: WordCategory | 'All' = 'All',
  history?: WordRecognitionHistoryState,
): PuzzleBoard {
  const size =
    mode === 'phonetic'
      ? targetCount === 5
        ? 7
        : 8
      : targetCount === 5
        ? 6
        : 7;

  const grid: string[][] = Array.from({ length: size }, () => Array(size).fill(''));
  const placed: PlacedWord[] = [];

  const fitsGrid = (w: SanskritWord) =>
    mode === 'phonetic'
      ? w.romanSearch.length >= 4 && w.romanSearch.length <= size - 1
      : w.syllables.length >= 2 && w.syllables.length <= 3;

  const rawPrimary = deduplicateWordsByMeaning(
    SANSKRIT_WORDS.filter((w) => fitsGrid(w) && (topic === 'All' || w.category === topic)),
  );
  const rawFallback =
    topic === 'All'
      ? []
      : deduplicateWordsByMeaning(
          SANSKRIT_WORDS.filter((w) => fitsGrid(w) && w.category !== topic),
        );

  const primaryEligible = selectEligibleRecognitionWords({
    pool: rawPrimary,
    count: rawPrimary.length,
    history,
  }).selected;
  const fallbackEligible = selectEligibleRecognitionWords({
    pool: rawFallback,
    count: rawFallback.length,
    history,
  }).selected;

  const pool = deduplicateWordsByMeaning([...primaryEligible, ...fallbackEligible]);

  for (const word of pool) {
    if (placed.length >= targetCount) break;
    const tokens =
      mode === 'phonetic' ? word.romanSearch.split('') : word.syllables.map((s) => s.dev);

    let success = false;
    for (let attempt = 0; attempt < 70 && !success; attempt++) {
      const horizontal = Math.random() < 0.55;
      const dr = horizontal ? 0 : 1;
      const dc = horizontal ? 1 : 0;
      const maxR = horizontal ? size - 1 : size - tokens.length;
      const maxC = horizontal ? size - tokens.length : size - 1;
      if (maxR < 0 || maxC < 0) continue;

      const startR = Math.floor(Math.random() * (maxR + 1));
      const startC = Math.floor(Math.random() * (maxC + 1));

      let fits = true;
      for (let i = 0; i < tokens.length; i++) {
        const rr = startR + dr * i;
        const cc = startC + dc * i;
        if (grid[rr][cc] !== '' && grid[rr][cc] !== tokens[i]) {
          fits = false;
          break;
        }
      }

      if (fits) {
        const cells: { r: number; c: number }[] = [];
        for (let i = 0; i < tokens.length; i++) {
          const rr = startR + dr * i;
          const cc = startC + dc * i;
          grid[rr][cc] = tokens[i];
          cells.push({ r: rr, c: cc });
        }
        placed.push({
          word,
          cells,
          directionLabel: horizontal ? 'Across →' : 'Down ↓',
        });
        success = true;
      }
    }
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] === '') {
        grid[r][c] =
          mode === 'phonetic'
            ? ROMAN_FILL[Math.floor(Math.random() * ROMAN_FILL.length)]
            : DEV_FILL[Math.floor(Math.random() * DEV_FILL.length)];
      }
    }
  }

  return { size, grid, placed };
}

function getLineCells(start: { r: number; c: number }, end: { r: number; c: number }): { r: number; c: number }[] {
  if (start.r === end.r) {
    const minC = Math.min(start.c, end.c);
    const maxC = Math.max(start.c, end.c);
    const cells: { r: number; c: number }[] = [];
    for (let c = minC; c <= maxC; c++) cells.push({ r: start.r, c });
    return cells;
  }
  if (start.c === end.c) {
    const minR = Math.min(start.r, end.r);
    const maxR = Math.max(start.r, end.r);
    const cells: { r: number; c: number }[] = [];
    for (let r = minR; r <= maxR; r++) cells.push({ r, c: start.c });
    return cells;
  }
  return [];
}

export const WordSeekGame: React.FC<WordSeekGameProps> = ({ onComplete }) => {
  const { wordRecognitionHistory, recordRecognizedWords } = useLearnerAuth();
  const [phase, setPhase] = useState<GamePhase>('TITLE_MENU');
  const [mode, setMode] = useState<GridMode>('phonetic');
  const [puzzleSize, setPuzzleSize] = useState<PuzzleSize>(7);
  const [topicFilter, setTopicFilter] = useState<WordCategory | 'All'>('All');
  const [board, setBoard] = useState<PuzzleBoard>(() =>
    generateBoard('phonetic', 7, 'All', wordRecognitionHistory),
  );
  const [foundIds, setFoundIds] = useState<string[]>([]);
  const [startCell, setStartCell] = useState<{ r: number; c: number } | null>(null);
  const [hoverCell, setHoverCell] = useState<{ r: number; c: number } | null>(null);
  const [hintLevel, setHintLevel] = useState<number>(0);
  const [hintsUsed, setHintsUsed] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Tap the first letter and then the last letter of a hidden Sanskrit word!',
  );

  const startGame = useCallback(
    (
      selectedMode: GridMode = mode,
      size: PuzzleSize = puzzleSize,
      topic: WordCategory | 'All' = topicFilter,
    ) => {
      playPop();
      setMode(selectedMode);
      setPuzzleSize(size);
      setTopicFilter(topic);
      const nextBoard = generateBoard(selectedMode, size, topic, wordRecognitionHistory);
      setBoard(nextBoard);
      if (nextBoard.placed.length > 0) {
        recordRecognizedWords(nextBoard.placed.map((p) => p.word.id));
      }
      setFoundIds([]);
      setStartCell(null);
      setHoverCell(null);
      setHintLevel(0);
      setHintsUsed(0);
      setStatusMessage('Tap the first tile, then tap the last tile of any word on the list!');
      setPhase('PLAYING');
    },
    [mode, puzzleSize, topicFilter, wordRecognitionHistory, recordRecognizedWords],
  );

  const nextUnfound = useMemo(
    () => board.placed.find((p) => !foundIds.includes(p.word.id)) ?? null,
    [board, foundIds],
  );

  const foundCellSet = useMemo(() => {
    const set = new Set<string>();
    board.placed.forEach((p) => {
      if (foundIds.includes(p.word.id)) {
        p.cells.forEach((cell) => set.add(`${cell.r}-${cell.c}`));
      }
    });
    return set;
  }, [board, foundIds]);

  const previewCellSet = useMemo(() => {
    const set = new Set<string>();
    if (!startCell) return set;
    set.add(`${startCell.r}-${startCell.c}`);
    if (hoverCell) {
      getLineCells(startCell, hoverCell).forEach((cell) => set.add(`${cell.r}-${cell.c}`));
    }
    return set;
  }, [startCell, hoverCell]);

  const hintCellSet = useMemo(() => {
    const set = new Set<string>();
    if (!nextUnfound || hintLevel === 0) return set;
    if (hintLevel === 1) {
      set.add(`${nextUnfound.cells[0].r}-${nextUnfound.cells[0].c}`);
    } else if (hintLevel >= 2) {
      nextUnfound.cells.forEach((c) => set.add(`${c.r}-${c.c}`));
    }
    return set;
  }, [nextUnfound, hintLevel]);

  const handleCellClick = (r: number, c: number) => {
    if (!startCell) {
      playPop();
      setStartCell({ r, c });
      setHoverCell({ r, c });
      return;
    }

    if (startCell.r === r && startCell.c === c) {
      setStartCell(null);
      setHoverCell(null);
      return;
    }

    const line = getLineCells(startCell, { r, c });
    if (line.length < 2) {
      playPop();
      setStartCell({ r, c });
      setHoverCell({ r, c });
      setStatusMessage('Words hide straight Across → or Down ↓. Try tapping in the same row or column!');
      return;
    }

    const matched = board.placed.find((p) => {
      if (foundIds.includes(p.word.id)) return false;
      if (p.cells.length !== line.length) return false;
      const forward = p.cells.every((cell, i) => cell.r === line[i].r && cell.c === line[i].c);
      const backward = p.cells.every(
        (cell, i) => cell.r === line[line.length - 1 - i].r && cell.c === line[line.length - 1 - i].c,
      );
      return forward || backward;
    });

    if (matched) {
      const selection = speakCompanionFeedback('correct', undefined, {
        correctAnswerText: matched.word.devanagari,
        correctAnswerItemKey: `word:${matched.word.id}`,
        context: 'fast-paced',
      });
      const nextFound = [...foundIds, matched.word.id];
      setFoundIds(nextFound);
      setStartCell(null);
      setHoverCell(null);
      setHintLevel(0);
      setStatusMessage(
        `${selection.spokenLine} (${matched.word.phonetic}) — ${matched.word.english}`,
      );

      if (nextFound.length === board.placed.length) {
        const finalScore = Math.max(250, board.placed.length * 140 - hintsUsed * 30);
        const stars = hintsUsed <= 1 ? 3 : hintsUsed <= 3 ? 2 : 1;
        setTimeout(() => {
          playVictory();
          onComplete(finalScore, stars);
          setPhase('GAME_OVER');
        }, 650);
      }
    } else {
      const selection = speakCompanionFeedback('wrong', undefined, { context: 'fast-paced' });
      setStartCell(null);
      setHoverCell(null);
      setStatusMessage(`${selection.spokenLine} — Not one of the hidden words, try tapping the first and last tile again!`);
    }
  };

  const handleHint = () => {
    if (!nextUnfound) return;
    playPop();
    setHintsUsed((h) => h + 1);
    const nextLevel = Math.min(2, hintLevel + 1);
    setHintLevel(nextLevel);
    if (nextLevel === 1) {
      setStatusMessage(
        `Owl Hint: Look for ${nextUnfound.word.english} (${nextUnfound.word.devanagari}) going ${nextUnfound.directionLabel} starting at the glowing amber tile!`,
      );
    } else {
      setStatusMessage(
        `Owl Hint: All tiles for ${nextUnfound.word.english} (${nextUnfound.word.devanagari}) are glowing! Tap the first and last glowing tile.`,
      );
    }
  };

  const finalScore = useMemo(
    () => Math.max(250, board.placed.length * 140 - hintsUsed * 30),
    [board.placed.length, hintsUsed],
  );
  const earnedStars = useMemo(() => (hintsUsed <= 1 ? 3 : hintsUsed <= 3 ? 2 : 1), [hintsUsed]);

  if (phase === 'TITLE_MENU') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-7 max-w-3xl mx-auto">
        <div className="flex flex-col md:flex-row gap-4 sm:gap-7 items-start">
          <div className="w-full md:w-5/12 aspect-[16/10] md:aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 shrink-0">
            <img
              src="/src/assets/images/game_word_seek_1795848755440.jpg"
              alt="Shabda Khoj owl with magnifying glass on treasure puzzle grid"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex-1 w-full space-y-4">
            <div>
              <p className="text-xs sm:text-sm font-medium text-teal-700">
                Word Search <span aria-hidden="true">·</span> Up to 9 Hidden Words <span aria-hidden="true">·</span> Owl Hints
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold mt-1 leading-relaxed flex flex-wrap items-baseline gap-2">
                <span lang="sa" className="sf-sanskrit-title">शब्दान्वेषणम्</span>
                <span className="font-display text-sm sm:text-base font-semibold text-slate-500">Shabda Khoj</span>
              </h2>
              <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                Join Uluka the Owl to spot hidden Sanskrit words tucked Across and Down in the treasure grid! Tap the first tile and last tile of each word to collect it.
              </p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-500">Choose puzzle script</span>
                <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() => setMode('phonetic')}
                    className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      mode === 'phonetic' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    ABC Sounds (Starter)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('devanagari')}
                    className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      mode === 'devanagari' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Devanagari Script
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-500">Hidden words per grid</span>
                <div className="inline-flex p-1 bg-slate-100 rounded-xl gap-1">
                  {([5, 7, 9] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPuzzleSize(n)}
                      className={`px-3 py-1.5 min-h-[38px] text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                        puzzleSize === n ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {n} Words
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="seek-chapter" className="block text-xs font-semibold text-slate-500">
                  Book chapter (संस्कृत चित्रपदकोशः)
                </label>
                <select
                  id="seek-chapter"
                  value={topicFilter}
                  onChange={(e) => setTopicFilter(e.target.value as WordCategory | 'All')}
                  className="w-full sm:w-80 px-3.5 py-2.5 min-h-[42px] bg-white border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:border-teal-500 cursor-pointer"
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
            </div>

            <button
              type="button"
              onClick={() => startGame(mode, puzzleSize, topicFilter)}
              className="w-full sm:w-auto px-6 py-3 min-h-[44px] bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              Start Treasure Hunt
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'GAME_OVER') {
    return (
      <div className="glass-panel rounded-2xl p-5 sm:p-8 max-w-2xl mx-auto text-center animate-pop">
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-teal-100/80 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300 flex items-center justify-center mx-auto mb-3.5">
          <Trophy className="w-7 h-7 sm:w-8 sm:h-8" />
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">Every Treasure Found!</h2>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 mt-1.5">
          Sharp eyes! You uncovered all {board.placed.length} hidden Sanskrit words!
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
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Hints Used</div>
            <div className="font-display text-xl sm:text-2xl font-bold text-teal-700 dark:text-teal-300 tabular-nums mt-0.5">{hintsUsed}</div>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2.5 sm:gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => startGame(mode, puzzleSize)}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            New Puzzle Grid
          </button>
          <button
            type="button"
            onClick={() => setPhase('TITLE_MENU')}
            className="px-4 py-2.5 min-h-[44px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
          >
            Change Script / Size
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-3.5 sm:space-y-5">
      {/* HUD */}
      <div className="bg-white border border-slate-200 rounded-2xl px-3.5 sm:px-5 py-2.5 sm:py-3.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-4 text-xs sm:text-sm font-semibold text-slate-700 tabular-nums">
          <span>
            Found: <strong className="text-teal-700">{foundIds.length}</strong>/{board.placed.length}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>{mode === 'phonetic' ? 'ABC Sounds' : 'Devanagari'}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => startGame(mode === 'phonetic' ? 'devanagari' : 'phonetic', puzzleSize)}
            className="px-2.5 sm:px-3 py-1.5 min-h-[36px] text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            {mode === 'phonetic' ? 'Devanagari' : 'ABC Sounds'}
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
            onClick={handleHint}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[36px] text-xs font-semibold text-amber-800 bg-amber-100 hover:bg-amber-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            Hint
          </button>
          <button
            type="button"
            onClick={() => startGame(mode, puzzleSize)}
            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            aria-label="New puzzle"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Two-zone Puzzle Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-3 sm:p-5">
          <div
            className="grid gap-1 sm:gap-1.5 mx-auto w-full"
            style={{
              gridTemplateColumns: `repeat(${board.size}, minmax(0, 1fr))`,
              maxWidth: board.size >= 8 ? '480px' : '430px',
            }}
          >
            {board.grid.map((row, r) =>
              row.map((letter, c) => {
                const key = `${r}-${c}`;
                const isFound = foundCellSet.has(key);
                const isSelected = previewCellSet.has(key);
                const isStart = startCell?.r === r && startCell?.c === c;
                const isHinted = hintCellSet.has(key);

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleCellClick(r, c)}
                    onMouseEnter={() => {
                      if (startCell) setHoverCell({ r, c });
                    }}
                    className={`aspect-square w-full min-h-[34px] sm:min-h-[48px] rounded-lg sm:rounded-xl font-bold border-2 transition-all flex items-center justify-center select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-600 ${
                      mode === 'devanagari' ? 'font-devanagari text-sm sm:text-xl' : 'text-sm sm:text-lg'
                    } ${
                      isStart || isSelected
                        ? 'bg-sky-600 border-sky-700 text-white scale-[1.03]'
                        : isFound
                          ? 'bg-emerald-100 border-emerald-400 text-emerald-950'
                          : isHinted
                            ? 'bg-amber-100 border-amber-400 text-amber-950'
                            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-900'
                    }`}
                  >
                    {letter}
                  </button>
                );
              }),
            )}
          </div>

          <p role="status" className="mt-3.5 sm:mt-4 text-xs sm:text-sm font-medium text-slate-600 text-center">
            {statusMessage}
          </p>
        </div>

        {/* Hidden Words Checklist */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-5 space-y-3">
          <div>
            <h3 className="text-lg sm:text-xl font-bold leading-relaxed">
              <span lang="sa" className="sf-sanskrit-title-sm">गूढपदानि</span>
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
              Tap the speaker to hear any Sanskrit word out loud
            </p>
          </div>

          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
            {board.placed.map(({ word }) => {
              const found = foundIds.includes(word.id);
              return (
                <li
                  key={word.id}
                  className={`p-2 sm:p-2.5 rounded-xl border flex items-center justify-between gap-2.5 ${
                    found ? 'bg-emerald-50/70 border-emerald-200' : 'bg-slate-50/60 border-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <WordVisual word={word} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`font-bold text-sm sm:text-base ${
                            found ? 'line-through text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {mode === 'phonetic' ? word.romanSearch : word.devanagari}
                        </span>
                        <span className="text-[11px] sm:text-xs text-slate-500 truncate">· {word.english}</span>
                      </div>
                      <div className="text-[11px] sm:text-xs text-slate-500 truncate">
                        <span className="font-devanagari">{word.devanagari}</span> ({word.phonetic})
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {found && <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" aria-label="Found" />}
                    <DeveloperEditTrigger
                      size="xs"
                      target={{
                        itemKey: `word:${word.id}`,
                        sectionLabel: 'Games',
                        topicLabel: 'Word Seek',
                        itemLabel: `${word.devanagari} (${word.english})`,
                        sanskritText: word.devanagari,
                        phoneticHint: word.phonetic,
                        defaultEmoji: word.emoji,
                        supportsVisual: true,
                        supportsAudio: true,
                      }}
                    />
                    <AudioSpeakerButton
                      text={word.devanagari}
                      phoneticHint={word.phonetic}
                      kind="sanskrit"
                      controlId={`wordseek-${word.id}`}
                      audioItemKey={`word:${word.id}`}
                      size="sm"
                      variant="sky"
                      ariaLabel={`Pronounce ${word.english} in Sanskrit`}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
};
