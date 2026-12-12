import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Gamepad2,
  Mic,
  Play,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  GAME_CATALOG,
  SANSKRIT_WORDS,
  type GameId,
} from '../data/sanskritData';
import {
  getEarnedStarsForGame,
  type PlayerProgress,
} from '../utils/progress';
import type { ArcadeCategoryId } from '../utils/navigationHistory';
import { SafeImage } from './SafeImage';
import { MandukaFrog } from './MandukaFrog';
import { MilestoneStreakFlame } from './MilestoneStreakFlame';
import {
  ARCADE_TILE_SPRING,
  EarnedStarsRow,
  GAME_TILE_THEMES,
  PALETTE_STYLES,
  TileProgressBar,
} from './ArcadeTileElements';
import { playPop } from '../utils/sound';
import { useDeveloperMode } from '../contexts/DeveloperModeContext';
import { DeveloperEditTrigger } from './developer/DeveloperEditTrigger';

interface ArcadeHubViewProps {
  progress: PlayerProgress;
  activeCategory: ArcadeCategoryId;
  currentQuestGameId: GameId | null;
  dailyStreak: number;
  isDailyDoneToday: boolean;
  todayDisplayDate: string;
  onSelectCategory: (category: ArcadeCategoryId) => void;
  onLaunchGame: (id: GameId) => void;
  onOpenSpeak: () => void;
  onOpenDaily: () => void;
  onBack: () => void;
}

const ARCADE_SUBCATEGORIES: Array<{
  id: ArcadeCategoryId;
  label: string;
  sanskrit: string;
  gameIds: GameId[];
}> = [
  {
    id: 'all',
    label: 'All Games',
    sanskrit: 'सर्वाः क्रीडाः',
    gameIds: ['manduka-hop', 'chitra-match', 'shabda-blocks', 'smriti-cards', 'sandhi-lab', 'word-seek'],
  },
  {
    id: 'vocabulary',
    label: 'Vocabulary & Pictures',
    sanskrit: 'शब्द-चित्रम्',
    gameIds: ['manduka-hop', 'chitra-match'],
  },
  {
    id: 'memory-script',
    label: 'Syllables & Memory',
    sanskrit: 'अक्षर-स्मृतिः',
    gameIds: ['shabda-blocks', 'smriti-cards'],
  },
  {
    id: 'sandhi-search',
    label: 'Sandhi & Word Hunt',
    sanskrit: 'सन्धि-खोजः',
    gameIds: ['sandhi-lab', 'word-seek'],
  },
];

export const ArcadeHubView: React.FC<ArcadeHubViewProps> = ({
  progress,
  activeCategory,
  currentQuestGameId,
  dailyStreak,
  isDailyDoneToday,
  todayDisplayDate,
  onSelectCategory,
  onLaunchGame,
  onOpenSpeak,
  onOpenDaily,
  onBack,
}) => {
  const { getItemOverride } = useDeveloperMode();
  const activeMeta =
    ARCADE_SUBCATEGORIES.find((c) => c.id === activeCategory) ?? ARCADE_SUBCATEGORIES[0];
  const visibleGames = GAME_CATALOG.filter((g) => activeMeta.gameIds.includes(g.id));

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Parent Breadcrumb & Arcade Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              playPop();
              onBack();
            }}
            className="glass-control arcade-press inline-flex items-center gap-1.5 min-h-[42px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{activeCategory !== 'all' ? 'All Games' : 'Home'}</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#EA580C] dark:text-orange-400">
              <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
              <span className="font-devanagari">संस्कृत क्रीडाङ्गणम्</span>
              <span aria-hidden="true">·</span>
              <span>{GAME_CATALOG.length} Games</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight truncate">
              {activeCategory === 'all' ? 'Arcade — Sanskrit Games' : activeMeta.label}
            </h1>
          </div>
        </div>
      </div>

      {/* Subcategory Filter Tabs (Home -> Arcade -> Subcategory -> Game) */}
      <div
        role="tablist"
        aria-label="Arcade game categories"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5 -mx-1 px-1"
      >
        {ARCADE_SUBCATEGORIES.map((cat) => {
          const isSelected = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => {
                playPop();
                onSelectCategory(cat.id);
              }}
              className={`arcade-press min-h-[40px] px-3 sm:px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-extrabold border whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#EA580C] text-white border-[#C2410C] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_2px_0_#9A3412]'
                  : 'glass-control text-slate-700 dark:text-slate-200 hover:border-orange-300 dark:hover:border-orange-500/40'
              }`}
            >
              {cat.label} ({cat.gameIds.length})
            </button>
          );
        })}
      </div>

      {/* Fully Clickable 3D Game Tiles Grid (2 cols Mobile, 3 cols Tablet & Desktop) */}
      <section aria-label="Sanskrit Games">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3.5 lg:gap-4">
          {visibleGames.map((game, idx) => {
            const theme = GAME_TILE_THEMES[game.id];
            const bestScore = progress.bestScores[game.id];
            const isCompleted =
              progress.gamesPlayedIds.includes(game.id) || bestScore !== undefined;
            const earnedStars = getEarnedStarsForGame(progress, game.id);
            const isCurrentQuest = currentQuestGameId === game.id;

            const gameOv = getItemOverride(`game:${game.id}`);
            return (
              <motion.div
                key={game.id}
                role="button"
                tabIndex={0}
                onClick={() => onLaunchGame(game.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onLaunchGame(game.id);
                  }
                }}
                initial={{ opacity: 0, y: 12, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                whileHover={{ y: -3, scale: 1.012 }}
                whileTap={{ y: 2, scale: 0.98 }}
                transition={{
                  ...ARCADE_TILE_SPRING,
                  opacity: { duration: 0.42, delay: Math.min(idx, 6) * 0.045, ease: [0.22, 1, 0.36, 1] },
                }}
                className={`group relative text-left h-full rounded-[18px] sm:rounded-[22px] border-2 p-2 sm:p-3 flex flex-col cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 will-change-transform ${theme.surface} ${theme.border} ${theme.shadow3D} ${
                  isCurrentQuest ? theme.activeGlow : ''
                }`}
              >
                <div
                  className={`relative aspect-[16/10] w-full rounded-[12px] sm:rounded-[16px] overflow-hidden border-2 shadow-inner ${theme.artworkFrame}`}
                >
                  {gameOv?.activeVisualMode === 'video' && gameOv.video?.url ? (
                    <video
                      src={gameOv.video.url}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <SafeImage
                      src={
                        gameOv?.activeVisualMode === 'image' && gameOv.image?.url
                          ? gameOv.image.url
                          : game.image
                      }
                      alt={`${game.title} game artwork`}
                      fallbackTitle={game.title}
                      fallbackAccent={game.accentColor}
                      className="w-full h-full object-cover group-hover:scale-[1.035] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-9 sm:h-11 bg-gradient-to-t from-slate-950/35 to-transparent"
                  />
                  <div
                    aria-hidden="true"
                    className={`absolute bottom-1.5 left-1.5 sm:bottom-2 sm:left-2 w-7 h-7 sm:w-9 sm:h-9 rounded-xl border-2 shadow-sm flex items-center justify-center overflow-hidden ${theme.medallionBg}`}
                  >
                    {game.id === 'manduka-hop' ? (
                      <MandukaFrog
                        pose={isCompleted ? 'happy' : 'idle'}
                        className="w-6 h-5 sm:w-8 sm:h-7"
                      />
                    ) : (
                      <span className="text-sm sm:text-base leading-none">{theme.mascotEmoji}</span>
                    )}
                  </div>

                  <div
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                    className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 z-10"
                  >
                    <DeveloperEditTrigger
                      size="xs"
                      target={{
                        itemKey: `game:${game.id}`,
                        sectionLabel: 'Arcade Games',
                        topicLabel: game.skillFocus,
                        itemLabel: `${game.title} (${game.sanskritTitle})`,
                        sanskritText: game.sanskritTitle,
                        defaultImageUrl: game.image,
                      }}
                    />
                  </div>

                  {isCompleted && (
                    <div className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 px-1.5 py-0.5 rounded-lg bg-white/65 dark:bg-[#182030]/65 backdrop-blur-md border border-white/70 dark:border-amber-500/30 shadow-xs flex items-center gap-0.5">
                      <EarnedStarsRow earned={earnedStars} size="sm" />
                    </div>
                  )}
                </div>

                <div className="pt-2 sm:pt-2.5 px-0.5 sm:px-1 pb-0.5 flex-1 flex flex-col justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      <span className="truncate">{game.skillFocus}</span>
                      {isCurrentQuest && (
                        <span
                          className={`hidden sm:inline-flex items-center gap-0.5 shrink-0 font-extrabold ${theme.accentText}`}
                        >
                          <Sparkles className="w-3 h-3" />
                          Next
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-1.5">
                      <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                        {game.title}
                      </h2>
                      <span
                        className={`font-devanagari text-[11px] sm:text-xs font-bold shrink-0 truncate ${theme.sanskritText}`}
                      >
                        {game.sanskritTitle}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="hidden sm:block">
                      <TileProgressBar
                        current={isCompleted ? 1 : 0}
                        target={1}
                        trackClass={theme.progressTrack}
                        fillClass={theme.progressFill}
                        statusText={isCompleted ? 'Played' : 'Ready'}
                        rightText={bestScore !== undefined ? `Best ${bestScore}` : 'Up to 3 ⭐'}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-1.5">
                      <span className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        {isCompleted ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            {earnedStars}/3
                          </>
                        ) : (
                          <EarnedStarsRow earned={0} size="sm" />
                        )}
                      </span>
                      <span
                        className={`w-full sm:w-auto min-h-[38px] inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold tracking-wide whitespace-nowrap ${theme.ctaButton}`}
                      >
                        <Play className="w-3 h-3 fill-current" />
                        {isCompleted ? 'Replay' : 'Play'}
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Bonus Interactive Studios Grouped Inside Arcade (Voice & Daily Quiz) */}
      <section aria-label="Voice and Daily Challenge" className="pt-1">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3.5">
          {/* Pronunciation Studio Tile */}
          <motion.button
            type="button"
            onClick={() => {
              playPop();
              onOpenSpeak();
            }}
            whileHover={{ y: -3, scale: 1.01 }}
            whileTap={{ y: 2, scale: 0.98 }}
            transition={ARCADE_TILE_SPRING}
            className={`group text-left rounded-[18px] sm:rounded-[22px] border-2 p-3 sm:p-4 flex items-center justify-between gap-3 cursor-pointer ${PALETTE_STYLES.rose.surface} ${PALETTE_STYLES.rose.border} ${PALETTE_STYLES.rose.shadow3D}`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-950/80 border-2 border-rose-200 dark:border-rose-700/70 flex items-center justify-center text-[#E11D48] dark:text-rose-300 shrink-0">
                <Mic className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="font-devanagari text-[11px] font-bold text-[#BE123C] dark:text-rose-300">
                  वाक्-अभ्यासः · {progress.practicedPronunciationIds.length} spoken
                </div>
                <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                  Pronunciation Studio
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 truncate">
                  Speak Sanskrit words &amp; check accuracy
                </p>
              </div>
            </div>
            <span className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#E11D48] text-white text-xs font-extrabold whitespace-nowrap shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#9F1239]">
              Speak
            </span>
          </motion.button>

          {/* Daily Sanskrit Challenge Tile */}
          <motion.button
            type="button"
            onClick={() => {
              playPop();
              onOpenDaily();
            }}
            whileHover={{ y: -3, scale: 1.01 }}
            whileTap={{ y: 2, scale: 0.98 }}
            transition={ARCADE_TILE_SPRING}
            className={`group text-left rounded-[20px] sm:rounded-[22px] border-2 p-3.5 sm:p-4 flex items-center justify-between gap-3 cursor-pointer ${
              isDailyDoneToday
                ? `${PALETTE_STYLES.emerald.surface} ${PALETTE_STYLES.emerald.border} ${PALETTE_STYLES.emerald.shadow3D}`
                : `${PALETTE_STYLES.orange.surface} ${PALETTE_STYLES.orange.border} ${PALETTE_STYLES.orange.shadow3D}`
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-11 h-11 rounded-2xl border-2 flex items-center justify-center shrink-0 ${
                  isDailyDoneToday
                    ? 'bg-emerald-100 dark:bg-emerald-950/80 border-emerald-200 dark:border-emerald-700/70 text-[#15803D] dark:text-emerald-300'
                    : 'bg-orange-100 dark:bg-orange-950/80 border-orange-200 dark:border-orange-700/70 text-[#EA580C] dark:text-orange-300'
                }`}
              >
                {isDailyDoneToday ? <CheckCircle2 className="w-5 h-5" /> : <Calendar className="w-5 h-5" />}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#C2410C] dark:text-orange-300">
                  <span>{todayDisplayDate}</span>
                  <span aria-hidden="true">·</span>
                  <MilestoneStreakFlame streak={dailyStreak} />
                </div>
                <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                  Daily Sanskrit Quiz
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 truncate">
                  {isDailyDoneToday
                    ? 'Completed today · View your score'
                    : `5 quick questions from ${SANSKRIT_WORDS.length} words`}
                </p>
              </div>
            </div>
            <span
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-white text-xs font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                isDailyDoneToday
                  ? 'bg-[#15803D] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#14532D]'
                  : 'bg-[#EA580C] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#9A3412]'
              }`}
            >
              <Star className="w-3 h-3 fill-current" />
              {isDailyDoneToday ? 'View' : 'Play'}
            </span>
          </motion.button>
        </div>
      </section>
    </div>
  );
};
