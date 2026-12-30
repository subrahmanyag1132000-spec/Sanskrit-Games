import React, { useCallback, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Gamepad2,
  Mic,
  Play,
  Search,
  Shuffle,
  Sparkles,
  Star,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import {
  GAME_CATALOG,
  SANSKRIT_WORDS,
  type GameCatalogItem,
  type GameId,
} from '../data/sanskritData';
import { ABHYASA_TOPIC_IDS } from '../../shared/abhyasaTypes';
import {
  getEarnedStarsForGame,
  type PlayerProgress,
} from '../utils/progress';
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
import { PROGRESS_BAR_TRANSITION } from '../utils/motionTokens';
import { playPop } from '../utils/sound';
import { useLearnerAuth } from '../contexts/LearnerAuthContext';
import { useDeveloperMode } from '../contexts/DeveloperModeContext';
import { DeveloperEditTrigger } from './developer/DeveloperEditTrigger';
import { PRONUNCIATION_STUDIO_ENABLED } from '../utils/featureFlags';
import { PronunciationStudioComingSoon } from './PronunciationStudioComingSoon';

interface ArcadeHubViewProps {
  progress: PlayerProgress;
  currentQuestGameId: GameId | null;
  dailyStreak: number;
  isDailyDoneToday: boolean;
  todayDisplayDate: string;
  onLaunchGame: (id: GameId) => void;
  onOpenSpeak: () => void;
  onOpenDaily: () => void;
  onOpenRanks: () => void;
}

const GAME_EMBLEM_ANIM: Record<GameId, string> = {
  'manduka-hop': 'sf-gentle-hop',
  'chitra-match': 'sf-gentle-tilt',
  'shabda-blocks': 'sf-gentle-float',
  'smriti-cards': 'sf-gentle-tilt',
  'sandhi-lab': 'sf-gentle-pulse',
  'word-seek': 'sf-gentle-float',
};

const FEATURED_HISTORY_KEY = 'shabdafun_featured_game_history_v1';

interface FeaturedHistoryState {
  lastId: GameId | null;
  seenIds: GameId[];
}

function readFeaturedHistory(): FeaturedHistoryState {
  try {
    if (typeof window === 'undefined') return { lastId: null, seenIds: [] };
    const raw = window.localStorage.getItem(FEATURED_HISTORY_KEY);
    if (!raw) return { lastId: null, seenIds: [] };
    const parsed = JSON.parse(raw) as Partial<FeaturedHistoryState>;
    const validIds = new Set<GameId>(GAME_CATALOG.map((g) => g.id));
    const seenIds = Array.isArray(parsed.seenIds)
      ? parsed.seenIds.filter((id): id is GameId => typeof id === 'string' && validIds.has(id as GameId))
      : [];
    const lastId =
      typeof parsed.lastId === 'string' && validIds.has(parsed.lastId as GameId)
        ? (parsed.lastId as GameId)
        : null;
    return { lastId, seenIds };
  } catch {
    return { lastId: null, seenIds: [] };
  }
}

function writeFeaturedHistory(state: FeaturedHistoryState): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(FEATURED_HISTORY_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function pickNextFeaturedGame(excludeId?: GameId | null): GameCatalogItem {
  const history = readFeaturedHistory();
  const effectiveExclude = excludeId ?? history.lastId;
  const seenSet = new Set<GameId>(history.seenIds);

  let candidates = GAME_CATALOG.filter(
    (g) => !seenSet.has(g.id) && g.id !== effectiveExclude,
  );
  let nextSeen = [...history.seenIds];

  if (candidates.length === 0) {
    // All games cycled through — start a fresh cycle without repeating the previous game
    nextSeen = [];
    candidates = GAME_CATALOG.filter((g) => g.id !== effectiveExclude);
    if (candidates.length === 0) candidates = GAME_CATALOG;
  }

  const chosen = candidates[0] ?? GAME_CATALOG[0];
  writeFeaturedHistory({
    lastId: chosen.id,
    seenIds: Array.from(new Set<GameId>([...nextSeen, chosen.id])),
  });
  return chosen;
}

function matchesGameQuery(game: GameCatalogItem, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  return (
    game.title.toLowerCase().includes(normalizedQuery) ||
    game.sanskritTitle.toLowerCase().includes(normalizedQuery) ||
    game.skillFocus.toLowerCase().includes(normalizedQuery) ||
    game.tagline.toLowerCase().includes(normalizedQuery)
  );
}

export const ArcadeHubView: React.FC<ArcadeHubViewProps> = ({
  progress,
  currentQuestGameId,
  dailyStreak,
  isDailyDoneToday,
  todayDisplayDate,
  onLaunchGame,
  onOpenSpeak,
  onOpenDaily,
  onOpenRanks,
}) => {
  const { firebaseUser, profile, profileLoading } = useLearnerAuth();
  const { getItemOverride } = useDeveloperMode();
  const prefersReducedMotion = useReducedMotion();

  const [searchQuery, setSearchQuery] = useState('');
  const [featuredGame, setFeaturedGame] = useState<GameCatalogItem>(() => pickNextFeaturedGame());

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  const handleRotateFeatured = useCallback(() => {
    playPop();
    setFeaturedGame((prev) => pickNextFeaturedGame(prev.id));
  }, []);

  const stats = useMemo(() => {
    const validGameIds = new Set<GameId>(GAME_CATALOG.map((g) => g.id));
    const completedGamesCount = new Set(
      progress.gamesPlayedIds.filter((id) => validGameIds.has(id)),
    ).size;
    const totalGamesCount = GAME_CATALOG.length;

    const isSignedIn = Boolean(firebaseUser);
    const hasProfile = Boolean(firebaseUser && profile);
    const isLoadingProfile = isSignedIn && !profile && profileLoading;

    // Single source of truth matching LeaderboardChallengeView (profile.totalStars)
    const starsEarned = hasProfile ? profile!.totalStars : progress.stars;

    const totalExercisesCount = ABHYASA_TOPIC_IDS.length;
    const completedExercisesCount = hasProfile
      ? Object.values(profile!.exerciseSummaries ?? {}).filter(
          (summary) => summary?.status === 'completed',
        ).length
      : 0;

    const progressPercent = hasProfile
      ? Math.min(
          100,
          Math.round(
            ((completedGamesCount + completedExercisesCount) /
              Math.max(1, totalGamesCount + totalExercisesCount)) *
              100,
          ),
        )
      : Math.min(
          100,
          Math.round((completedGamesCount / Math.max(1, totalGamesCount)) * 100),
        );

    return {
      completedGamesCount,
      totalGamesCount,
      starsEarned,
      progressPercent,
      isLoadingProfile,
    };
  }, [firebaseUser, profile, profileLoading, progress.gamesPlayedIds, progress.stars]);

  const visibleMatches = useMemo(
    () => GAME_CATALOG.filter((game) => matchesGameQuery(game, normalizedQuery)),
    [normalizedQuery],
  );

  const featuredTheme = GAME_TILE_THEMES[featuredGame.id];
  const featuredOverride = getItemOverride(`game:${featuredGame.id}`);
  const featuredBestScore = progress.bestScores[featuredGame.id];
  const featuredCompleted =
    progress.gamesPlayedIds.includes(featuredGame.id) || featuredBestScore !== undefined;

  const renderGameCard = (game: GameCatalogItem, cardIndex: number) => {
    const theme = GAME_TILE_THEMES[game.id];
    const bestScore = progress.bestScores[game.id];
    const isCompleted =
      progress.gamesPlayedIds.includes(game.id) || bestScore !== undefined;
    const earnedStars = getEarnedStarsForGame(progress, game.id);
    const isCurrentQuest = currentQuestGameId === game.id;
    const gameOv = getItemOverride(`game:${game.id}`);
    const isAboveFold = cardIndex < 2;

    return (
      <motion.article
        key={game.id}
        role="button"
        tabIndex={0}
        onClick={() => {
          playPop();
          onLaunchGame(game.id);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            playPop();
            onLaunchGame(game.id);
          }
        }}
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={prefersReducedMotion ? undefined : { y: -3 }}
        whileTap={prefersReducedMotion ? undefined : { y: 2, scale: 0.985 }}
        transition={{
          ...ARCADE_TILE_SPRING,
          opacity: { duration: 0.25, delay: Math.min(cardIndex, 5) * 0.03 },
        }}
        className={`group relative text-left h-full rounded-[20px] sm:rounded-[22px] border-2 p-2.5 sm:p-3 flex flex-col cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 will-change-transform ${theme.surface} ${theme.border} ${theme.shadow3D} ${
          isCurrentQuest && !isCompleted ? theme.activeGlow : ''
        }`}
      >
        {/* Prominent Artwork Frame */}
        <div
          className={`relative aspect-[16/10] w-full rounded-[12px] sm:rounded-[14px] overflow-hidden border shadow-inner shrink-0 ${theme.artworkFrame}`}
        >
          {gameOv?.activeVisualMode === 'video' && gameOv.video?.url ? (
            <video
              src={gameOv.video.url}
              autoPlay={!prefersReducedMotion}
              loop
              muted
              playsInline
              preload="none"
              className="w-full h-full object-cover"
            />
          ) : (
            <motion.div
              className="w-full h-full"
              animate={
                prefersReducedMotion
                  ? undefined
                  : { scale: [1, 1.028, 1] }
              }
              transition={
                prefersReducedMotion
                  ? undefined
                  : {
                      duration: 7 + (cardIndex % 3) * 1.4,
                      repeat: Infinity,
                      repeatType: 'mirror',
                      ease: 'easeInOut',
                      delay: cardIndex * 0.6,
                    }
              }
            >
              <SafeImage
                src={
                  gameOv?.activeVisualMode === 'image' && gameOv.image?.url
                    ? gameOv.image.url
                    : game.image
                }
                alt={`${game.title} (${game.sanskritTitle}) game artwork`}
                fallbackTitle={game.title}
                fallbackAccent={game.accentColor}
                priority={isAboveFold}
                className="w-full h-full object-cover group-hover:scale-[1.045] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
              />
            </motion.div>
          )}

          {/* Subtle bottom contrast scrim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-slate-950/35 to-transparent"
          />

          {/* Compact game emblem medallion with gentle reduced-motion-safe character motion */}
          <div
            aria-hidden="true"
            className={`absolute bottom-1.5 left-1.5 sm:bottom-2 sm:left-2 w-8 h-8 sm:w-9 sm:h-9 rounded-xl border border-white/90 shadow-xs flex items-center justify-center overflow-hidden ${theme.medallionBg} ${GAME_EMBLEM_ANIM[game.id]}`}
          >
            {game.id === 'manduka-hop' ? (
              <MandukaFrog
                pose={isCompleted ? 'happy' : 'idle'}
                className="w-7 h-6 sm:w-8 sm:h-7"
              />
            ) : (
              <span className="text-[15px] sm:text-base leading-none">{theme.mascotEmoji}</span>
            )}
          </div>

          {/* Developer media trigger (preserved intact) */}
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

          {/* Earned stars shown ONLY when learner has genuinely completed the game */}
          {isCompleted && (
            <div className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 px-1.5 py-0.5 rounded-lg bg-white/85 dark:bg-[#141B29]/85 backdrop-blur-sm border border-white/70 dark:border-amber-500/30 shadow-xs flex items-center">
              <EarnedStarsRow earned={earnedStars} size="sm" />
            </div>
          )}
        </div>

        {/* Clean, Uniform Card Body */}
        <div className="pt-2.5 px-0.5 flex-1 flex flex-col justify-between gap-2.5">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold text-slate-600 dark:text-slate-400">
              <span className="truncate">{game.skillFocus}</span>
              {isCurrentQuest && !isCompleted && (
                <span className={`hidden sm:inline-flex items-center gap-0.5 shrink-0 font-extrabold ${theme.accentText}`}>
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  Next
                </span>
              )}
            </div>

            <h3 className="text-sm sm:text-base font-extrabold leading-snug truncate">
              <span lang="sa" className="sf-sanskrit-title-sm">
                {game.sanskritTitle}
              </span>
            </h3>
            <p className="font-display text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
              {game.title}
            </p>
          </div>

          <div className="mt-auto space-y-2">
            {/* Optional genuine progress indicator only when played */}
            {isCompleted && (
              <div className="hidden sm:block">
                <TileProgressBar
                  current={earnedStars}
                  target={3}
                  trackClass={theme.progressTrack}
                  fillClass={theme.progressFill}
                  statusText="Played"
                  rightText={bestScore !== undefined ? `Best ${bestScore}` : `${earnedStars}/3`}
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              {isCompleted ? (
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {earnedStars}/3
                </span>
              ) : (
                <span className="hidden sm:inline text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {game.duration}
                </span>
              )}

              <span
                className={`w-full sm:w-auto min-h-[42px] sm:min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold tracking-wide whitespace-nowrap transition-transform active:translate-y-[1px] ${theme.ctaButton}`}
              >
                <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                {isCompleted ? 'Replay' : 'Play'}
              </span>
            </div>
          </div>
        </div>
      </motion.article>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact मम प्रगतिः Progress Strip (Single source of truth with Ranks) */}
      <section
        aria-label="मम प्रगतिः"
        className="rounded-[20px] sm:rounded-[24px] border-2 border-blue-200/80 dark:border-blue-500/30 bg-gradient-to-br from-[#FFFFFF] via-[#F4FAFF] to-[#FFF9EE] dark:from-[#152036] dark:via-[#141F32] dark:to-[#192334] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_0_rgba(29,78,216,0.14)] px-3 py-2.5 sm:px-4 sm:py-3 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-violet-100 dark:bg-violet-950/80 border border-violet-200 dark:border-violet-700/70 flex items-center justify-center text-[#6D28D9] dark:text-violet-300 shrink-0"
            >
              <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
            <h1 className="text-sm sm:text-base font-extrabold leading-tight truncate">
              <span lang="sa" className="sf-sanskrit-title-sm">
                मम प्रगतिः
              </span>
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              playPop();
              onOpenRanks();
            }}
            className="arcade-press inline-flex items-center gap-1 px-2 py-1 -mr-1 rounded-lg text-[11px] sm:text-xs font-extrabold text-[#1D4ED8] dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-900/40 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <span lang="sa" className="font-devanagari">
              पूर्णविवराणि
            </span>
            <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {/* 1. Games Completed (Fresh Green — matches Home) */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 rounded-xl bg-gradient-to-b from-emerald-50 to-white dark:from-emerald-950/45 dark:to-[#172133] border border-emerald-200/90 dark:border-emerald-500/30 px-2 py-1.5 sm:px-2.5 sm:py-2">
            <span
              aria-hidden="true"
              className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#15803D] text-white flex items-center justify-center shrink-0"
            >
              <Gamepad2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
            <div className="min-w-0">
              <div
                lang="sa"
                className="font-devanagari text-[10px] sm:text-[11px] font-bold text-[#166534] dark:text-emerald-300 leading-tight truncate"
              >
                क्रीडाः
              </div>
              <motion.div
                key={`games-${stats.completedGamesCount}`}
                initial={prefersReducedMotion ? false : { opacity: 0.45, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white tabular-nums leading-tight"
              >
                {stats.completedGamesCount}/{stats.totalGamesCount}
              </motion.div>
            </div>
          </div>

          {/* 2. Stars Earned (Sunshine Yellow — matches Home) */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 rounded-xl bg-gradient-to-b from-amber-50 to-white dark:from-amber-950/45 dark:to-[#172133] border border-amber-200/90 dark:border-amber-500/30 px-2 py-1.5 sm:px-2.5 sm:py-2">
            <span
              aria-hidden="true"
              className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-gradient-to-b from-[#FBBF24] to-[#D97706] text-white flex items-center justify-center shrink-0"
            >
              <Star className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white text-white" />
            </span>
            <div className="min-w-0">
              <div
                lang="sa"
                className="font-devanagari text-[10px] sm:text-[11px] font-bold text-[#92400E] dark:text-amber-300 leading-tight truncate"
              >
                नक्षत्राणि
              </div>
              <motion.div
                key={`stars-${stats.isLoadingProfile ? 'loading' : stats.starsEarned}`}
                initial={prefersReducedMotion ? false : { opacity: 0.45, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white tabular-nums leading-tight"
              >
                {stats.isLoadingProfile ? '—' : stats.starsEarned}
              </motion.div>
            </div>
          </div>

          {/* 3. Overall Learning Progress (Royal Blue / Turquoise) */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 rounded-xl bg-gradient-to-b from-blue-50 to-white dark:from-[#1E3A8A]/40 dark:to-[#172133] border border-blue-200/90 dark:border-blue-500/30 px-2 py-1.5 sm:px-2.5 sm:py-2">
            <span
              aria-hidden="true"
              className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8] text-white flex items-center justify-center shrink-0"
            >
              <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
            <div className="min-w-0">
              <div
                lang="sa"
                className="font-devanagari text-[10px] sm:text-[11px] font-bold text-[#1E40AF] dark:text-[#93C5FD] leading-tight truncate"
              >
                प्रगतिः
              </div>
              <motion.div
                key={`pct-${stats.isLoadingProfile ? 'loading' : stats.progressPercent}`}
                initial={prefersReducedMotion ? false : { opacity: 0.45, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white tabular-nums leading-tight"
              >
                {stats.isLoadingProfile ? '—' : `${stats.progressPercent}%`}
              </motion.div>
            </div>
          </div>
        </div>

        {/* Compact progress indicator bar */}
        <div
          role="progressbar"
          aria-valuenow={stats.isLoadingProfile ? 0 : stats.progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="मम प्रगतिः"
          className={`h-1.5 w-full rounded-full overflow-hidden ${PALETTE_STYLES.sky.progressTrack}`}
        >
          <motion.div
            className={`h-full rounded-full ${PALETTE_STYLES.sky.progressFill}`}
            initial={false}
            animate={{ width: `${stats.isLoadingProfile ? 0 : stats.progressPercent}%` }}
            transition={PROGRESS_BAR_TRANSITION}
          />
        </div>
      </section>

      {/* Compact Game Library Search (Sanskrit or English) */}
      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute left-3.5 w-4 h-4 text-slate-400 dark:text-slate-500"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="क्रीडाः अन्वेष्टुम् · Search games in Sanskrit or English..."
          aria-label="Search games in Sanskrit or English"
          className="glass-control w-full min-h-[44px] pl-10 pr-20 rounded-2xl text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70 transition-shadow"
        />
        <div className="absolute right-2 flex items-center gap-1">
          {isSearching && (
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums pr-0.5">
              {visibleMatches.length}/{GAME_CATALOG.length}
            </span>
          )}
          {isSearching && (
            <button
              type="button"
              onClick={() => {
                playPop();
                setSearchQuery('');
              }}
              aria-label="Clear search"
              className="w-8 h-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700/60 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Compact Rotating Featured Game Banner (hidden while searching) */}
      {!isSearching && (
        <section
          aria-label="Featured Game"
          className={`relative rounded-[20px] sm:rounded-[24px] border-2 p-2.5 sm:p-3.5 overflow-hidden ${featuredTheme.surface} ${featuredTheme.border} ${featuredTheme.shadow3D}`}
        >
          <div className="flex items-center gap-3 sm:gap-4">
            {/* Compact artwork thumbnail with subtle idle motion */}
            <button
              type="button"
              onClick={() => {
                playPop();
                onLaunchGame(featuredGame.id);
              }}
              aria-label={`Play ${featuredGame.title}`}
              className={`relative w-28 sm:w-40 md:w-44 aspect-[16/10] rounded-[12px] sm:rounded-[16px] overflow-hidden border shadow-inner shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${featuredTheme.artworkFrame}`}
            >
              <motion.div
                className="w-full h-full"
                animate={
                  prefersReducedMotion
                    ? undefined
                    : { scale: [1, 1.035, 1] }
                }
                transition={
                  prefersReducedMotion
                    ? undefined
                    : { duration: 6.5, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }
                }
              >
                <SafeImage
                  src={
                    featuredOverride?.activeVisualMode === 'image' && featuredOverride.image?.url
                      ? featuredOverride.image.url
                      : featuredGame.image
                  }
                  alt={`${featuredGame.title} featured artwork`}
                  fallbackTitle={featuredGame.title}
                  fallbackAccent={featuredGame.accentColor}
                  priority
                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                />
              </motion.div>
            </button>

            {/* Details */}
            <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <Sparkles className={`w-3 h-3 shrink-0 ${featuredTheme.accentText}`} aria-hidden="true" />
                  <span lang="sa" className="font-devanagari">विशेषक्रीडा</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{featuredGame.skillFocus}</span>
                </div>
                <h2 className="text-base sm:text-lg font-extrabold leading-tight truncate">
                  <span lang="sa" className="sf-sanskrit-title-sm">
                    {featuredGame.sanskritTitle}
                  </span>
                </h2>
                <p className="text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300 line-clamp-1 sm:line-clamp-2">
                  <strong className="font-display font-bold text-slate-800 dark:text-slate-100">
                    {featuredGame.title}
                  </strong>
                  {' — '}
                  {featuredGame.tagline}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    playPop();
                    onLaunchGame(featuredGame.id);
                  }}
                  className={`arcade-press min-h-[38px] sm:min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold whitespace-nowrap cursor-pointer ${featuredTheme.ctaButton}`}
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                  {featuredCompleted ? 'Replay' : 'Play'}
                </button>
                <button
                  type="button"
                  onClick={handleRotateFeatured}
                  aria-label="Show another featured game"
                  title="Another game"
                  className="glass-control arcade-press min-w-[38px] min-h-[38px] sm:min-w-[42px] sm:min-h-[42px] rounded-xl inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Primary Colourful Game Library Grid — exact GAME_CATALOG order, 2-col mobile / 3-col tablet+desktop */}
      {isSearching && visibleMatches.length === 0 ? (
        <section
          aria-label="No matching games"
          className="glass-tile rounded-[22px] border border-slate-200/80 dark:border-slate-700/60 px-5 py-8 flex flex-col items-center text-center gap-3"
        >
          <MandukaFrog pose="idle" className="w-14 h-12" />
          <div className="space-y-1">
            <p lang="sa" className="font-devanagari text-base font-extrabold text-slate-800 dark:text-white">
              न प्राप्ता क्रीडा
            </p>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              No games match &ldquo;{searchQuery.trim()}&rdquo;. Try another Sanskrit or English name.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              playPop();
              setSearchQuery('');
            }}
            className="arcade-press min-h-[40px] px-4 py-2 rounded-xl bg-[#1D4ED8] text-white text-xs font-extrabold cursor-pointer shadow-[0_2px_0_#1E3A8A]"
          >
            Clear search
          </button>
        </section>
      ) : (
        <section aria-label={isSearching ? 'Search results' : 'Game library'} className="space-y-2.5">
          {isSearching && (
            <div className="flex items-center justify-between px-0.5">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Matching games ({visibleMatches.length})
              </span>
            </div>
          )}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4 items-stretch">
            {visibleMatches.map((game, idx) => renderGameCard(game, idx))}
          </div>
        </section>
      )}

      {/* Voice & Daily Practice Shelf (preserved intact) */}
      <section aria-labelledby="shelf-voice-daily" className="space-y-2.5 pt-1">
        <div className="flex items-center justify-between gap-2 px-0.5 border-b border-slate-200/70 dark:border-white/10 pb-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <Mic className="w-4 h-4 shrink-0 text-[#E11D48] dark:text-rose-400" aria-hidden="true" />
            <h2
              id="shelf-voice-daily"
              className="flex items-baseline gap-1.5 text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 min-w-0 truncate"
            >
              <span lang="sa" className="font-devanagari">अभ्यास-कक्षः</span>
              <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">·</span>
              <span className="font-display text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-400 truncate">
                Voice &amp; Daily Challenge
              </span>
            </h2>
          </div>
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            2
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          {/* Pronunciation Studio Tile */}
          {PRONUNCIATION_STUDIO_ENABLED ? (
            <motion.button
              type="button"
              onClick={() => {
                playPop();
                onOpenSpeak();
              }}
              whileHover={prefersReducedMotion ? undefined : { y: -2 }}
              whileTap={prefersReducedMotion ? undefined : { y: 2, scale: 0.985 }}
              transition={ARCADE_TILE_SPRING}
              className={`group text-left rounded-[18px] sm:rounded-[22px] border-2 p-3 sm:p-4 flex items-center justify-between gap-3 cursor-pointer ${PALETTE_STYLES.rose.surface} ${PALETTE_STYLES.rose.border} ${PALETTE_STYLES.rose.shadow3D}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-950/80 border-2 border-rose-200 dark:border-rose-700/70 flex items-center justify-center text-[#E11D48] dark:text-rose-300 shrink-0">
                  <Mic className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-[#BE123C] dark:text-rose-300 truncate">
                    Pronunciation Studio · {progress.practicedPronunciationIds.length} spoken
                  </div>
                  <h3 className="text-sm sm:text-base font-extrabold leading-relaxed">
                    <span lang="sa" className="sf-sanskrit-title-sm">वाक्-अभ्यासः</span>
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 truncate">
                    Speak Sanskrit words &amp; check accuracy
                  </p>
                </div>
              </div>
              <span className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#E11D48] text-white text-xs font-extrabold whitespace-nowrap shrink-0 inline-flex items-center shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#9F1239]">
                Speak
              </span>
            </motion.button>
          ) : (
            <PronunciationStudioComingSoon
              variant="tile"
              practicedCount={progress.practicedPronunciationIds.length}
            />
          )}

          {/* Daily Sanskrit Challenge Tile */}
          <motion.button
            type="button"
            onClick={() => {
              playPop();
              onOpenDaily();
            }}
            whileHover={prefersReducedMotion ? undefined : { y: -2 }}
            whileTap={prefersReducedMotion ? undefined : { y: 2, scale: 0.985 }}
            transition={ARCADE_TILE_SPRING}
            className={`group text-left rounded-[18px] sm:rounded-[22px] border-2 p-3 sm:p-4 flex items-center justify-between gap-3 cursor-pointer ${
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
                <h3 className="text-sm sm:text-base font-extrabold leading-relaxed">
                  <span lang="sa" className="sf-sanskrit-title-sm">दैनिकम् आह्वानम्</span>
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 truncate">
                  {isDailyDoneToday
                    ? 'Completed today · View your score'
                    : `Daily Quiz · 5 quick questions from ${SANSKRIT_WORDS.length} words`}
                </p>
              </div>
            </div>
            <span
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-white text-xs font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                isDailyDoneToday
                  ? 'bg-[#15803D] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#14532D]'
                  : 'bg-[#EA580C] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_0_#9A3412]'
              }`}
            >
              <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              {isDailyDoneToday ? 'View' : 'Play'}
            </span>
          </motion.button>
        </div>
      </section>
    </div>
  );
};
