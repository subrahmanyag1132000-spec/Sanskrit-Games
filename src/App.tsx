import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, MotionConfig } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  BookOpenCheck,
  Calendar,
  CheckCircle2,
  Coins,
  Compass,
  Mic,
  Play,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  GAME_CATALOG,
  SANSKRIT_WORDS,
  type DifficultyLevel,
  type GameId,
  type SanskritWord,
} from './data/sanskritData';
import type { AbhyasaExercise, AbhyasaTopicId } from '../shared/abhyasaTypes';
import { Header, type ActiveView } from './components/Header';
import { SafeImage } from './components/SafeImage';
import { AbhyasaHubView } from './components/abhyasa/AbhyasaHubView';
import { LearnerAuthModal } from './components/auth/LearnerAuthModal';
import { MamaAdhyayanamDashboard } from './components/dashboard/MamaAdhyayanamDashboard';
import { LeaderboardChallengeView } from './components/leaderboard/LeaderboardChallengeView';
import { MandukaHopGame } from './components/games/MandukaHopGame';
import {
  ChitraDragMatchGame,
  type ChitraMatchMode,
} from './components/games/ChitraDragMatchGame';
import { ShabdaBlocksGame } from './components/games/ShabdaBlocksGame';
import { SmritiCardsGame } from './components/games/SmritiCardsGame';
import { SandhiLabGame } from './components/games/SandhiLabGame';
import { WordSeekGame } from './components/games/WordSeekGame';
import { WordbookView } from './components/WordbookView';
import { StarsPassportView } from './components/StarsPassportView';
import { AdventureMapView } from './components/AdventureMapView';
import { PronunciationStudioView } from './components/PronunciationStudioView';
import { DailyChallengeView } from './components/DailyChallengeView';
import { DailyLeaderboard } from './components/DailyLeaderboard';
import { AdminAudioDashboard } from './components/AdminAudioDashboard';
import { StarConfettiOverlay, type CelebrationEvent } from './components/StarConfettiOverlay';
import { DailyWordToast } from './components/DailyWordToast';
import { MilestoneStreakFlame } from './components/MilestoneStreakFlame';
import { WordVisual } from './components/WordVisual';
import { AudioSpeakerButton } from './components/AudioSpeakerButton';
import { MandukaFrog } from './components/MandukaFrog';
import {
  ARCADE_TILE_SPRING,
  COUSIN_PALETTE_CYCLE,
  EarnedStarsRow,
  GAME_TILE_THEMES,
  MINI_TILE_SPRING,
  PALETTE_STYLES,
  TileProgressBar,
  WORDBOOK_TILE_THEME,
} from './components/ArcadeTileElements';
import {
  computeDailyStreak,
  generateDailyChallenge,
  getDisplayDate,
  getLocalDateKey,
} from './utils/dailyChallenge';
import { getTopDailyScores } from './utils/dailyLeaderboard';
import {
  ADVENTURE_REALMS,
  appendActivity,
  computePlayerXp,
  DEFAULT_PROGRESS,
  getCurrentLearningLevelInfo,
  getEarnedStarsForGame,
  loadProgress,
  saveProgress,
  type AdventureRealm,
  type PlayerProgress,
} from './utils/progress';
import {
  getStudioVoiceStyle,
  playPop,
  playVictory,
  preloadCompanionVoices,
  setSoundMuted,
  setStudioVoiceStyle,
  speakSanskrit,
  subscribeStudioVoiceNotice,
  subscribeStudioVoiceStyle,
  type StudioVoiceNotice,
  type StudioVoiceStyle,
} from './utils/sound';

const HERO_IMAGE = '/src/assets/images/hero_sanskrit_playground_1795848750213.jpg';
const ABHYASA_FEATURE_IMAGE = '/src/assets/images/abhyasa_distant_scene_1796215792081.jpg';

const FEATURED_COUSIN_IDS = ['tara', 'mata', 'nama', 'sharkara', 'bhrata', 'trini'];

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [adminInitialTab, setAdminInitialTab] = useState<'audio' | 'abhyasa' | 'learners'>('audio');
  const [abhyasaInitialExerciseId, setAbhyasaInitialExerciseId] =
    useState<AbhyasaTopicId | null>(null);
  const [dashboardSubTab, setDashboardSubTab] = useState<'study' | 'passport'>('study');
  const [activeGameId, setActiveGameId] = useState<GameId | null>(null);
  const [chitraMode, setChitraMode] = useState<ChitraMatchMode>('picture-match');
  const [activeRealmId, setActiveRealmId] = useState<string | null>(null);
  const [speakWordId, setSpeakWordId] = useState<string | null>(null);
  const [levelFilter, setLevelFilter] = useState<DifficultyLevel | 'all'>('all');
  const [muted, setMuted] = useState(false);
  const [studioVoice, setStudioVoice] = useState<StudioVoiceStyle>(() => getStudioVoiceStyle());
  const [leaderboardVersion, setLeaderboardVersion] = useState(0);
  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [activeCousinId, setActiveCousinId] = useState<string | null>(null);
  const [dailyToastWord] = useState<SanskritWord | null>(() => {
    if (SANSKRIT_WORDS.length === 0) return null;
    return SANSKRIT_WORDS[Math.floor(Math.random() * SANSKRIT_WORDS.length)];
  });
  const [showDailyToast, setShowDailyToast] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<StudioVoiceNotice | null>(null);
  const cousinTimerRef = useRef<number | null>(null);
  const voiceNoticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    void preloadCompanionVoices();
    const unsubVoice = subscribeStudioVoiceStyle(setStudioVoice);
    const unsubNotice = subscribeStudioVoiceNotice((notice) => {
      setVoiceNotice(notice);
      if (voiceNoticeTimerRef.current !== null) {
        window.clearTimeout(voiceNoticeTimerRef.current);
      }
      voiceNoticeTimerRef.current = window.setTimeout(() => {
        setVoiceNotice(null);
      }, 7500);
    });
    const toastTimer = window.setTimeout(() => {
      setShowDailyToast(true);
    }, 550);
    return () => {
      unsubVoice();
      unsubNotice();
      window.clearTimeout(toastTimer);
      if (cousinTimerRef.current !== null) {
        window.clearTimeout(cousinTimerRef.current);
      }
      if (voiceNoticeTimerRef.current !== null) {
        window.clearTimeout(voiceNoticeTimerRef.current);
      }
    };
  }, []);

  const spotlightWords = useMemo(
    () =>
      SANSKRIT_WORDS.filter((w) =>
        [
          'gaja',
          'surya',
          'kamala',
          'mayura',
          'chandra',
          'manduka',
          'amra',
          'shashaka',
          'namaste',
          'dipa',
          'nadi',
          'hamsa',
        ].includes(w.id),
      ),
    [],
  );
  const currentSpotlight = spotlightWords[spotlightIndex % spotlightWords.length] ?? SANSKRIT_WORDS[0];

  const cousinWords = useMemo(
    () => SANSKRIT_WORDS.filter((w) => FEATURED_COUSIN_IDS.includes(w.id)),
    [],
  );

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const handleStudioVoiceChange = (voice: StudioVoiceStyle) => {
    playPop();
    setStudioVoice(voice);
    setStudioVoiceStyle(voice);
    if (!muted) {
      speakSanskrit('नमस्ते', 'namastay');
    }
  };

  const launchGame = useCallback(
    (id: GameId, opts?: { chitraInitialMode?: ChitraMatchMode; realmId?: string | null }) => {
      playPop();
      if (id === 'chitra-match') {
        setChitraMode(opts?.chitraInitialMode ?? 'picture-match');
      }
      setActiveRealmId(opts?.realmId ?? null);
      setActiveGameId(id);
      setActiveView('game');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [],
  );

  const handleEnterRealm = useCallback(
    (realm: AdventureRealm) => {
      playPop();
      setActiveRealmId(realm.id);
      if (realm.target.type === 'game') {
        launchGame(realm.target.gameId, {
          chitraInitialMode: realm.target.chitraMode,
          realmId: realm.id,
        });
      } else if (realm.target.type === 'speak') {
        setActiveGameId(null);
        setActiveView('speak');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setActiveGameId(null);
        setActiveView('wordbook');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [launchGame],
  );

  const handleUnlockRealmWithCoins = useCallback((realm: AdventureRealm) => {
    setProgress((prev) => {
      if (prev.unlockedRealmIds.includes(realm.id) || prev.coins < realm.unlockCoinsCost) {
        return prev;
      }
      playVictory();
      return {
        ...prev,
        coins: prev.coins - realm.unlockCoinsCost,
        unlockedRealmIds: [...prev.unlockedRealmIds, realm.id],
        activityHistory: appendActivity(prev.activityHistory, {
          title: `Unlocked ${realm.title} (${realm.sanskritName})`,
          kind: 'realm',
          starsEarned: 0,
          coinsEarned: 0,
        }),
      };
    });
  }, []);

  const handleGameComplete = useCallback(
    (gameId: GameId, score: number, starsEarned: number) => {
      const gameMeta = GAME_CATALOG.find((g) => g.id === gameId);
      const coinsEarned = starsEarned * 20 + Math.round(score / 40);

      setCelebration({
        id: Date.now(),
        starsEarned,
        title: gameMeta?.title ?? 'Game Complete',
        subtitle: `Score: ${score} · +${coinsEarned} Coins`,
      });

      setProgress((prev) => {
        const prevBest = prev.bestScores[gameId] ?? 0;
        const prevBestStars = prev.bestStars?.[gameId] ?? 0;
        const playedIds = prev.gamesPlayedIds.includes(gameId)
          ? prev.gamesPlayedIds
          : [...prev.gamesPlayedIds, gameId];

        let realmBonusCoins = 0;
        let nextCompletedRealms = prev.completedRealmIds;
        if (activeRealmId && !prev.completedRealmIds.includes(activeRealmId)) {
          const realm = ADVENTURE_REALMS.find((r) => r.id === activeRealmId);
          if (realm) {
            realmBonusCoins = realm.rewardCoins;
            nextCompletedRealms = [...prev.completedRealmIds, activeRealmId];
          }
        }

        const totalCoinsEarned = coinsEarned + realmBonusCoins;
        const nextStars = prev.stars + starsEarned;
        const nextGamesCompleted = prev.gamesCompleted + 1;

        const nextState: PlayerProgress = {
          ...prev,
          stars: nextStars,
          coins: prev.coins + totalCoinsEarned,
          gamesCompleted: nextGamesCompleted,
          bestScores: {
            ...prev.bestScores,
            [gameId]: Math.max(prevBest, score),
          },
          bestStars: {
            ...prev.bestStars,
            [gameId]: Math.max(prevBestStars, starsEarned),
          },
          gamesPlayedIds: playedIds,
          completedRealmIds: nextCompletedRealms,
          activityHistory: appendActivity(prev.activityHistory, {
            title: gameMeta?.title ?? 'Sanskrit Game',
            kind: 'game',
            score,
            starsEarned,
            coinsEarned: totalCoinsEarned,
          }),
        };
        nextState.xp = computePlayerXp(nextState);
        return nextState;
      });
    },
    [activeRealmId],
  );

  const handleToggleLearned = useCallback((wordId: string) => {
    setProgress((prev) => {
      const exists = prev.learnedWordIds.includes(wordId);
      const nextLearned = exists
        ? prev.learnedWordIds.filter((id) => id !== wordId)
        : [...prev.learnedWordIds, wordId];
      const nextState: PlayerProgress = {
        ...prev,
        learnedWordIds: nextLearned,
        stars: exists ? prev.stars : prev.stars + 1,
        coins: exists ? prev.coins : prev.coins + 10,
      };
      nextState.xp = computePlayerXp(nextState);
      return nextState;
    });
  }, []);

  const handlePronunciationAttempt = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      pronunciationAttempts: prev.pronunciationAttempts + 1,
    }));
  }, []);

  const handlePronunciationSuccess = useCallback(
    (word: SanskritWord, score: number, isFirstTime: boolean) => {
      const starsEarned = isFirstTime ? 1 : 0;
      const coinsEarned = isFirstTime ? 25 : 10;

      if (isFirstTime) {
        setCelebration({
          id: Date.now(),
          starsEarned: 1,
          title: `Spoke ${word.devanagari} Clearly!`,
          subtitle: `${score}% Match · +${coinsEarned} Coins`,
        });
      }

      setProgress((prev) => {
        const practicedIds = prev.practicedPronunciationIds.includes(word.id)
          ? prev.practicedPronunciationIds
          : [...prev.practicedPronunciationIds, word.id];
        const nextCompletedRealms =
          practicedIds.length >= 3 && !prev.completedRealmIds.includes('voice-grove')
            ? [...prev.completedRealmIds, 'voice-grove']
            : prev.completedRealmIds;

        const nextState: PlayerProgress = {
          ...prev,
          stars: prev.stars + starsEarned,
          coins: prev.coins + coinsEarned,
          practicedPronunciationIds: practicedIds,
          completedRealmIds: nextCompletedRealms,
          activityHistory: appendActivity(prev.activityHistory, {
            title: `Pronounced ${word.devanagari} (${word.english})`,
            kind: 'pronunciation',
            score,
            starsEarned,
            coinsEarned,
          }),
        };
        nextState.xp = computePlayerXp(nextState);
        return nextState;
      });
    },
    [],
  );

  const handleUpdateStudentName = useCallback((studentName: string) => {
    setProgress((prev) => ({ ...prev, studentName }));
  }, []);

  const todayDateKey = useMemo(() => getLocalDateKey(), []);
  const todayDisplayDate = useMemo(() => getDisplayDate(), []);
  const todayChallengeMeta = useMemo(() => generateDailyChallenge(), []);
  const todayTopFive = useMemo(
    () => getTopDailyScores(todayDateKey, 5),
    [todayDateKey, leaderboardVersion],
  );
  const isDailyDoneToday = progress.completedDailyDates.includes(todayDateKey);
  const todayDailyRecord = progress.dailyResults[todayDateKey] ?? null;
  const dailyStreak = useMemo(
    () => computeDailyStreak(progress.completedDailyDates),
    [progress.completedDailyDates],
  );
  const levelInfo = useMemo(() => getCurrentLearningLevelInfo(progress), [progress]);
  const realmsCompletedCount = useMemo(
    () => ADVENTURE_REALMS.filter((r) => r.isCompleted(progress)).length,
    [progress],
  );

  const handleCompleteDaily = useCallback(
    (dateKey: string, score: number, total: number, bonusStarsEarned: number) => {
      const coinsEarned = bonusStarsEarned * 15 + score * 10;
      setCelebration({
        id: Date.now(),
        starsEarned: bonusStarsEarned,
        title: 'Daily Sanskrit Challenge',
        subtitle: `${score}/${total} Correct · +${coinsEarned} Coins`,
      });

      setProgress((prev) => {
        if (prev.completedDailyDates.includes(dateKey)) {
          return prev;
        }
        const nextState: PlayerProgress = {
          ...prev,
          stars: prev.stars + bonusStarsEarned,
          coins: prev.coins + coinsEarned,
          completedDailyDates: [...prev.completedDailyDates, dateKey],
          dailyResults: {
            ...prev.dailyResults,
            [dateKey]: { score, total, bonusStarsEarned },
          },
          activityHistory: appendActivity(prev.activityHistory, {
            title: `Daily Sanskrit Quiz (${score}/${total})`,
            kind: 'daily',
            score,
            starsEarned: bonusStarsEarned,
            coinsEarned,
          }),
        };
        nextState.xp = computePlayerXp(nextState);
        return nextState;
      });
    },
    [],
  );

  const handleResetProgress = useCallback(() => {
    setProgress(DEFAULT_PROGRESS);
  }, []);

  const handleAbhyasaReward = useCallback(
    (exercise: AbhyasaExercise, score: number, total: number) => {
      const pct = total > 0 ? Math.round((score / total) * 100) : 0;
      const starsEarned = pct >= 85 ? 3 : pct >= 60 ? 2 : 1;
      const coinsEarned = starsEarned * 25 + score * 4;

      setCelebration({
        id: Date.now(),
        starsEarned,
        title: `अभ्यासः ${exercise.number}: ${exercise.titleDevanagari}`,
        subtitle: `${score}/${total} Correct · +${coinsEarned} Coins`,
      });

      setProgress((prev) => {
        const nextState: PlayerProgress = {
          ...prev,
          stars: prev.stars + starsEarned,
          coins: prev.coins + coinsEarned,
          gamesCompleted: prev.gamesCompleted + 1,
          activityHistory: appendActivity(prev.activityHistory, {
            title: `अभ्यासः ${exercise.number}: ${exercise.titleDevanagari} (${score}/${total})`,
            kind: 'game',
            score,
            starsEarned,
            coinsEarned,
          }),
        };
        nextState.xp = computePlayerXp(nextState);
        return nextState;
      });
    },
    [],
  );

  const filteredGames = useMemo(() => {
    if (levelFilter === 'all') return GAME_CATALOG;
    return GAME_CATALOG.filter((g) => g.levels.includes(levelFilter));
  }, [levelFilter]);

  const currentQuestGameId = useMemo<GameId | null>(() => {
    const nextUnplayed = filteredGames.find((g) => !progress.gamesPlayedIds.includes(g.id));
    return nextUnplayed?.id ?? null;
  }, [filteredGames, progress.gamesPlayedIds]);

  const wordbookEarnedStars = useMemo(() => {
    const count = progress.learnedWordIds.length;
    if (count >= 100) return 3;
    if (count >= 25) return 2;
    if (count >= 5) return 1;
    return 0;
  }, [progress.learnedWordIds.length]);

  const handleTapCousinWord = useCallback((wordId: string, devanagari: string, phonetic: string) => {
    speakSanskrit(devanagari, phonetic);
    setActiveCousinId(wordId);
    if (cousinTimerRef.current !== null) {
      window.clearTimeout(cousinTimerRef.current);
    }
    cousinTimerRef.current = window.setTimeout(() => {
      setActiveCousinId(null);
    }, 1250);
  }, []);

  const activeGameMeta = useMemo(
    () => GAME_CATALOG.find((g) => g.id === activeGameId) ?? null,
    [activeGameId],
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[#F2F2F7] dark:bg-[#0B0F17] text-slate-900 dark:text-[#F5F5F7] mb-tabbar-safe transition-colors">
        <LearnerAuthModal />
        <StarConfettiOverlay event={celebration} onDone={() => setCelebration(null)} />
        <DailyWordToast
          word={dailyToastWord}
          visible={showDailyToast}
          onDismiss={() => setShowDailyToast(false)}
          onOpenWordbook={() => {
            setActiveView('wordbook');
            setActiveGameId(null);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
        {voiceNotice && activeView !== 'admin-audio' && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-[74px] md:bottom-4 left-4 z-40 max-w-sm bg-white/95 dark:bg-[#1C1C1E]/95 backdrop-blur-md border border-slate-200 dark:border-white/12 shadow-md rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-left"
          >
            <VolumeX className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            <p className="text-xs font-medium text-slate-600 dark:text-zinc-300 flex-1 leading-snug">
              {voiceNotice.code === 'AUDIO_PENDING'
                ? 'Audio for this word is being prepared — keep playing!'
                : 'Audio is resting right now — you can keep playing!'}
            </p>
            <button
              type="button"
              onClick={() => setVoiceNotice(null)}
              aria-label="Dismiss audio notice"
              className="text-xs font-bold text-slate-400 hover:text-slate-700 dark:hover:text-white px-1 py-0.5 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        <Header
          activeView={activeView}
          onNavigate={(view) => {
            playPop();
            setActiveView(view);
            if (view !== 'game') {
              setActiveGameId(null);
              setActiveRealmId(null);
            }
            if (view !== 'speak') {
              setSpeakWordId(null);
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-9">
          {activeView === 'home' && (
            <div className="space-y-10 sm:space-y-12">
              {/* Hero Spotlight Split — items-stretch for crisp desktop symmetry */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch">
                <div className="lg:col-span-5 flex flex-col justify-between bg-white dark:bg-[#1C1C1E] border border-slate-200/90 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-xs">
                  <div className="space-y-4">
                    <p className="text-sm font-semibold text-[#007AFF] dark:text-[#0A84FF]">
                      Sanskrit Learning Arcade <span aria-hidden="true">·</span> Ages 5–14{' '}
                      <span aria-hidden="true">·</span> एकवचनम् &amp; बहुवचनम्
                    </p>
                    <h1 className="font-display text-3xl sm:text-[2.6rem] font-extrabold text-slate-900 dark:text-white leading-[1.1] tracking-tight text-balance">
                      Play, speak, and practice visual Sanskrit with Manduka.
                    </h1>
                    <p className="text-sm sm:text-base text-slate-600 dark:text-zinc-400 leading-relaxed">
                      Explore visual अभ्यासः picture &amp; video practice, {SANSKRIT_WORDS.length} verified Sanskrit words, drag-and-drop puzzles, microphone speaking studio, and adventure realms!
                    </p>
                  </div>

                  <div className="pt-6 space-y-4">
                    <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          playPop();
                          setActiveView('abhyasa');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="inline-flex items-center gap-2 min-h-[46px] px-5 py-3 bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.98] text-white text-sm font-bold rounded-2xl transition-all cursor-pointer whitespace-nowrap shadow-[0_3px_0_#0051A8]"
                      >
                        <BookOpenCheck className="w-4 h-4" />
                        अभ्यासः Practice
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playPop();
                          setActiveView('map');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="inline-flex items-center gap-2 min-h-[46px] px-4 py-3 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-sm font-bold rounded-2xl transition-all cursor-pointer whitespace-nowrap shadow-[0_3px_0_#047857]"
                      >
                        <Compass className="w-4 h-4" />
                        Adventure Map
                      </button>
                      <button
                        type="button"
                        onClick={() => launchGame('chitra-match')}
                        className="inline-flex items-center gap-1.5 min-h-[46px] px-4 py-3 bg-slate-100 dark:bg-[#2C2C2E] hover:bg-slate-200 dark:hover:bg-[#3A3A3C] text-slate-800 dark:text-zinc-100 text-sm font-bold rounded-2xl transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        Play Arcade
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-slate-500 dark:text-zinc-400 pt-3 border-t border-slate-100 dark:border-white/10 tabular-nums">
                      <button
                        type="button"
                        onClick={() => setActiveView('stars')}
                        className="text-[#007AFF] dark:text-[#0A84FF] hover:underline cursor-pointer"
                      >
                        Lvl {levelInfo.current.level} · {levelInfo.current.sanskritTitle}
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setActiveView('stars')}
                        className="text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        {progress.stars} ⭐
                      </button>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setActiveView('map')}
                        className="text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                      >
                        {progress.coins} Coins
                      </button>
                      <span aria-hidden="true">·</span>
                      <span>{SANSKRIT_WORDS.length} Words</span>
                    </div>
                  </div>
                </div>

                {/* Hero Illustrated Storybook Canvas with Measured Scrim & Interactive Word Card */}
                <div className="lg:col-span-7 relative rounded-3xl overflow-hidden border border-slate-200/90 dark:border-white/10 min-h-[320px] sm:min-h-[380px] shadow-xs">
                  <SafeImage
                    src={HERO_IMAGE}
                    alt="ShabdaFun playful Sanskrit world with frog, elephant, peacock, and lotus pond"
                    fallbackTitle="ShabdaFun Sanskrit Playground"
                    fallbackAccent="#0284C7"
                    className="w-full h-full object-cover lg:h-full"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />

                  <div className="absolute bottom-0 inset-x-0 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-white">
                    <div>
                      <p className="text-xs font-semibold text-amber-300">
                        Word of the Moment <span aria-hidden="true">·</span> Tap to hear
                      </p>
                      <div className="flex items-baseline gap-3 mt-1 flex-wrap">
                        <span className="font-devanagari text-3xl sm:text-4xl font-bold">
                          {currentSpotlight.devanagari}
                        </span>
                        <span className="text-base font-semibold text-sky-200">
                          {currentSpotlight.phonetic}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-base font-bold text-white">
                          <span>= {currentSpotlight.english}</span>
                          <WordVisual word={currentSpotlight} size="xs" />
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <AudioSpeakerButton
                        text={currentSpotlight.devanagari}
                        phoneticHint={currentSpotlight.phonetic}
                        size="md"
                        variant="white"
                        label="Listen"
                        ariaLabel={`Listen to ${currentSpotlight.devanagari}`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          playPop();
                          setSpotlightIndex((i) => i + 1);
                        }}
                        className="min-h-[40px] px-3.5 py-2 bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Next Word
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Featured Visual Sanskrit Abhyāsa System Banner (7 Exercises × 25 Visual Questions) */}
              <section aria-label="Visual Sanskrit Abhyāsa Practice">
                <motion.div
                  whileHover={{ y: -3 }}
                  transition={ARCADE_TILE_SPRING}
                  className="grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-[28px] border-2 border-sky-300/90 dark:border-sky-500/35 bg-gradient-to-br from-sky-50 via-white to-indigo-50/70 dark:from-[#132232] dark:via-[#1C1C1E] dark:to-[#1C1A2B] shadow-[0_7px_0_#007AFF,0_16px_30px_-10px_rgba(0,122,255,0.22)]"
                >
                  <div className="lg:col-span-5 relative min-h-[210px] sm:min-h-[240px] overflow-hidden">
                    <SafeImage
                      src={ABHYASA_FEATURE_IMAGE}
                      alt="Visual Sanskrit Abhyāsa interactive storybook scene"
                      fallbackTitle="अभ्यासः — Visual Sanskrit Practice"
                      fallbackAccent="#007AFF"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-white">
                      <span className="font-devanagari text-lg font-extrabold drop-shadow-sm">
                        अभ्यासः · 4 Sections · 24 Topics
                      </span>
                      <span className="text-xs font-bold bg-white/20 backdrop-blur-md px-2.5 py-1 rounded-lg">
                        Pictures &amp; Video
                      </span>
                    </div>
                  </div>

                  <div className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#007AFF] dark:text-[#0A84FF]">
                        Complete Visual Sanskrit Practice · Ages 5–14
                      </p>
                      <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-tight">
                        Understand Sanskrit Through Pictures, Videos &amp; Full Sentences
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                        Every question and all 4 answer cards feature distinct visual scenes with complete Sanskrit sentences across Sections 1–4: परिचयः, सर्वनामानि, वस्तूनि &amp; षष्ठी, क्रियापदानि (लट्/लोट्/उत्तमपुरुषः), लिङ्गभेदः, and बहुवचनम्.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-sky-200/60 dark:border-white/10">
                      <span className="text-xs font-bold text-slate-600 dark:text-zinc-300 tabular-nums">
                        581 published questions across 4 sections · Manduka voice feedback
                      </span>
                      <motion.button
                        type="button"
                        whileHover={{ y: -2, scale: 1.02 }}
                        whileTap={{ y: 2, scale: 0.97 }}
                        transition={MINI_TILE_SPRING}
                        onClick={() => {
                          playPop();
                          setActiveView('abhyasa');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="inline-flex items-center gap-2 min-h-[46px] px-5 py-3 bg-[#007AFF] hover:bg-[#0066D6] text-white text-sm font-extrabold rounded-2xl shadow-[0_4px_0_#0051A8] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <BookOpenCheck className="w-4 h-4" />
                        Open Visual अभ्यासः
                      </motion.button>
                    </div>
                  </div>
                </motion.div>
              </section>

              {/* Daily Sanskrit Challenge + Top 5 Daily Leaderboard */}
              <section
                aria-label="Daily Sanskrit Challenge and Leaderboard"
                className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
              >
                <motion.div
                  whileHover={{ y: -4, scale: 1.008 }}
                  transition={ARCADE_TILE_SPRING}
                  className={`lg:col-span-7 relative overflow-hidden rounded-[28px] border-2 p-6 sm:p-7 flex flex-col justify-between gap-5 transition-shadow ${
                    isDailyDoneToday
                      ? 'bg-gradient-to-br from-emerald-50 via-white to-teal-50/80 dark:from-[#152822] dark:via-[#1C1C1E] dark:to-[#172421] border-emerald-300 dark:border-emerald-500/35 shadow-[0_7px_0_#059669,0_16px_30px_-10px_rgba(5,150,105,0.26)]'
                      : 'bg-gradient-to-br from-amber-50 via-white to-orange-50/85 dark:from-[#292014] dark:via-[#1C1C1E] dark:to-[#241B13] border-amber-300 dark:border-amber-500/35 shadow-[0_7px_0_#EA580C,0_16px_30px_-10px_rgba(234,88,12,0.28)] ring-4 ring-amber-200/60 dark:ring-amber-500/20'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-4 top-1.5 h-3 rounded-full bg-white/70 blur-[2px]"
                  />

                  <div className="relative flex items-start justify-between gap-4">
                    <div className="space-y-2.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-amber-800 tabular-nums">
                        <Calendar className="w-3.5 h-3.5 shrink-0 text-orange-600" />
                        <span>{todayDisplayDate}</span>
                        <span aria-hidden="true">·</span>
                        <span>5 Daily Questions</span>
                        <span aria-hidden="true">·</span>
                        <MilestoneStreakFlame streak={dailyStreak} />
                      </div>
                      <div className="flex items-baseline gap-2.5 flex-wrap">
                        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                          Daily Sanskrit Challenge
                        </h2>
                        <span className="font-devanagari text-base font-bold text-orange-700 dark:text-orange-300">
                          दैनिक आव्हानम्
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                        {isDailyDoneToday && todayDailyRecord
                          ? `Completed today (${todayDailyRecord.score}/${todayDailyRecord.total}) · +${todayDailyRecord.bonusStarsEarned} bonus stars added to your dashboard! Come back tomorrow for 5 fresh words.`
                          : `Play today’s quick 5-question quiz drawn fresh from all ${SANSKRIT_WORDS.length} verified Sanskrit words, earn bonus stars & gold coins, and post your score to today’s Top 5 Leaderboard!`}
                      </p>
                    </div>

                    <div
                      className={`hidden sm:flex shrink-0 w-24 h-24 rounded-3xl border-2 items-center justify-center shadow-inner ${
                        isDailyDoneToday
                          ? 'bg-gradient-to-br from-emerald-100 to-teal-50 border-emerald-200'
                          : 'bg-gradient-to-br from-amber-100 to-orange-100 border-amber-200'
                      }`}
                    >
                      <MandukaFrog pose={isDailyDoneToday ? 'happy' : 'idle'} className="w-16 h-14" />
                    </div>
                  </div>

                  <TileProgressBar
                    current={isDailyDoneToday ? 5 : 0}
                    target={5}
                    trackClass={isDailyDoneToday ? 'bg-emerald-100' : 'bg-amber-100/90'}
                    fillClass={
                      isDailyDoneToday
                        ? 'bg-gradient-to-r from-emerald-400 to-teal-500'
                        : 'bg-gradient-to-r from-amber-400 to-orange-500'
                    }
                    statusText={
                      isDailyDoneToday && todayDailyRecord
                        ? `Today’s quest complete · ${todayDailyRecord.score}/${todayDailyRecord.total} correct`
                        : 'Today’s active quest · Ready to play'
                    }
                    rightText={
                      isDailyDoneToday && todayDailyRecord
                        ? `+${todayDailyRecord.bonusStarsEarned} ⭐ earned`
                        : 'Up to +10 ⭐ & Coins'
                    }
                  />

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-amber-200/60">
                    <div className="flex items-center gap-3">
                      {isDailyDoneToday && todayDailyRecord ? (
                        <EarnedStarsRow
                          earned={todayDailyRecord.score >= 5 ? 3 : todayDailyRecord.score >= 3 ? 2 : 1}
                          size="md"
                        />
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-700">
                          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                          Today’s Featured Quest
                        </span>
                      )}
                      <span className="text-xs font-semibold text-slate-500 tabular-nums">
                        Edition #{todayChallengeMeta.challengeNumber}
                      </span>
                    </div>

                    <motion.button
                      type="button"
                      whileHover={{ y: -2, scale: 1.02 }}
                      whileTap={{ y: 2, scale: 0.97 }}
                      transition={MINI_TILE_SPRING}
                      onClick={() => {
                        playPop();
                        setActiveView('daily');
                        setActiveGameId(null);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className={`inline-flex items-center gap-2 px-5 py-3 text-sm font-bold rounded-2xl transition-colors cursor-pointer whitespace-nowrap ${
                        isDailyDoneToday
                          ? 'bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white shadow-[0_4px_0_#047857]'
                          : 'bg-gradient-to-b from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white shadow-[0_4px_0_#C2410C]'
                      }`}
                    >
                      {isDailyDoneToday ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          View Today’s Quiz
                        </>
                      ) : (
                        <>
                          <Star className="w-4 h-4 fill-current" />
                          Play Daily Quiz (+Bonus Stars)
                        </>
                      )}
                    </motion.button>
                  </div>
                </motion.div>

                <div className="lg:col-span-5 flex flex-col [&>section]:flex-1">
                  <DailyLeaderboard
                    entries={todayTopFive}
                    displayDate={todayDisplayDate}
                    challengeNumber={todayChallengeMeta.challengeNumber}
                    compact
                    onStartChallenge={() => {
                      playPop();
                      setActiveView('daily');
                      setActiveGameId(null);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  />
                </div>
              </section>

              {/* 6-Game Sanskrit Word Arcade Grid (Balanced 2×3 Desktop Grid) */}
              <section id="arcade" className="space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                      Sanskrit Word Arcade
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1">
                      6 interactive games covering spoken vocabulary, picture drag-and-drop, एकवचनम्/बहुवचनम्, syllables, and Pāṇini Sandhi.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div
                      role="group"
                      aria-label="Filter games by age level"
                      className="inline-flex items-center p-1 bg-slate-200/70 dark:bg-[#2C2C2E] rounded-xl gap-1"
                    >
                      {(
                        [
                          { id: 'all', label: 'All (8–14)' },
                          { id: 'starter', label: 'Starter (8–10)' },
                          { id: 'explorer', label: 'Explorer (10–12)' },
                          { id: 'scholar', label: 'Scholar (12–14)' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            playPop();
                            setLevelFilter(tab.id);
                          }}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                            levelFilter === tab.id
                              ? 'bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <select
                      aria-label="Studio female voice style"
                      value={studioVoice}
                      onChange={(e) => handleStudioVoiceChange(e.target.value as StudioVoiceStyle)}
                      className="px-3 py-2 bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/12 hover:border-slate-300 text-xs font-semibold text-slate-700 dark:text-zinc-200 rounded-xl transition-colors cursor-pointer"
                    >
                      <option value="Kore">Studio Voice: Warm (Kore)</option>
                      <option value="Zephyr">Studio Voice: Bright (Zephyr)</option>
                    </select>

                    <button
                      type="button"
                      onClick={toggleMute}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-white dark:bg-[#1C1C1E] border border-slate-200 dark:border-white/12 hover:border-slate-300 text-xs font-semibold text-slate-700 dark:text-zinc-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                      aria-pressed={muted}
                    >
                      {muted ? (
                        <VolumeX className="w-4 h-4 text-slate-400" />
                      ) : (
                        <Volume2 className="w-4 h-4 text-[#007AFF] dark:text-[#0A84FF]" />
                      )}
                      {muted ? 'Sound Off' : 'Sound On'}
                    </button>
                  </div>
                </div>

                {/* 6 Premium 3D Arcade Game Tiles */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
                  {filteredGames.map((game) => {
                    const theme = GAME_TILE_THEMES[game.id];
                    const bestScore = progress.bestScores[game.id];
                    const isCompleted =
                      progress.gamesPlayedIds.includes(game.id) || bestScore !== undefined;
                    const earnedStars = getEarnedStarsForGame(progress, game.id);
                    const isCurrentQuest = currentQuestGameId === game.id;

                    return (
                      <motion.button
                        key={game.id}
                        type="button"
                        onClick={() => launchGame(game.id)}
                        whileHover={{ y: -7, scale: 1.018 }}
                        whileTap={{ y: 4, scale: 0.985 }}
                        transition={ARCADE_TILE_SPRING}
                        className={`group relative text-left h-full rounded-[28px] border-2 p-3.5 flex flex-col cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600 will-change-transform transition-shadow ${theme.surface} ${theme.border} ${theme.shadow3D} ${
                          isCurrentQuest ? theme.activeGlow : ''
                        }`}
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-5 top-1.5 h-2.5 rounded-full bg-white/75 blur-[1.5px]"
                        />

                        <div
                          className={`relative aspect-[4/3] w-full rounded-[20px] overflow-hidden border-2 shadow-inner ${theme.artworkFrame}`}
                        >
                          <SafeImage
                            src={game.image}
                            alt={`${game.title} game artwork`}
                            fallbackTitle={game.title}
                            fallbackAccent={game.accentColor}
                            className="w-full h-full object-cover group-hover:scale-[1.06] transition-transform duration-300"
                          />

                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-slate-950/35 to-transparent"
                          />

                          <div
                            aria-hidden="true"
                            className={`absolute bottom-2.5 left-2.5 w-12 h-12 rounded-2xl border-2 shadow-md flex items-center justify-center overflow-hidden group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-200 ${theme.medallionBg}`}
                          >
                            {game.id === 'manduka-hop' ? (
                              <MandukaFrog
                                pose={isCompleted ? 'happy' : 'idle'}
                                className="w-10 h-9"
                              />
                            ) : (
                              <span className="text-2xl leading-none">{theme.mascotEmoji}</span>
                            )}
                          </div>

                          {isCompleted && (
                            <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-xl bg-white/95 backdrop-blur-sm border border-amber-200 shadow-sm flex items-center gap-1">
                              <EarnedStarsRow earned={earnedStars} size="sm" />
                            </div>
                          )}
                        </div>

                        <div className="pt-4 px-1.5 pb-1 flex-1 flex flex-col justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-500">
                              <span className="truncate">
                                {game.ageRange} <span aria-hidden="true">·</span> {game.skillFocus}{' '}
                                <span aria-hidden="true">·</span> {game.duration}
                              </span>
                              {isCurrentQuest && (
                                <span
                                  className={`inline-flex items-center gap-1 shrink-0 font-extrabold ${theme.accentText}`}
                                >
                                  <Sparkles className="w-3 h-3" />
                                  Next Up
                                </span>
                              )}
                            </div>

                            <div className="flex items-baseline justify-between gap-2">
                              <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white group-hover:text-slate-950 dark:group-hover:text-white transition-colors leading-tight">
                                {game.title}
                              </h3>
                              <span
                                className={`font-devanagari text-sm font-bold shrink-0 ${theme.sanskritText}`}
                              >
                                {game.sanskritTitle}
                              </span>
                            </div>

                            <p className="text-sm text-slate-600 dark:text-zinc-400 leading-relaxed line-clamp-2">
                              {game.tagline}
                            </p>
                          </div>

                          <div className="space-y-3 pt-1">
                            <TileProgressBar
                              current={isCompleted ? 1 : 0}
                              target={1}
                              trackClass={theme.progressTrack}
                              fillClass={theme.progressFill}
                              statusText={isCompleted ? 'Completed' : 'Ready to play'}
                              rightText={
                                bestScore !== undefined ? `Best: ${bestScore}` : 'Up to 3 ⭐'
                              }
                            />

                            <div className="flex items-center justify-between gap-2 pt-1">
                              {isCompleted ? (
                                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                  {earnedStars}/3 Stars
                                </span>
                              ) : (
                                <EarnedStarsRow earned={0} size="sm" />
                              )}

                              <span
                                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold tracking-wide transition-transform group-hover:scale-[1.03] whitespace-nowrap ${theme.ctaButton}`}
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                {isCompleted ? 'Play Again' : 'Play Now'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </section>

              {/* 3-Column Learning Hubs Row: Adventure Map · Speaking Studio · Picture Wordbook */}
              <section aria-label="Sanskrit Learning Studios" className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                    Explore, Speak &amp; Collect Certificates
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-zinc-400 mt-0.5">
                    Travel through 6 learning realms, practice speaking with your microphone, or browse the full illustrated Sanskrit Wordbook.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Tile A: Adventure Map */}
                  <motion.button
                    type="button"
                    onClick={() => {
                      playPop();
                      setActiveView('map');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    whileHover={{ y: -6, scale: 1.015 }}
                    whileTap={{ y: 3, scale: 0.985 }}
                    transition={ARCADE_TILE_SPRING}
                    className={`group text-left h-full rounded-[28px] border-2 p-5 flex flex-col justify-between gap-4 cursor-pointer ${PALETTE_STYLES.emerald.surface} ${PALETTE_STYLES.emerald.border} ${PALETTE_STYLES.emerald.shadow3D}`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="w-12 h-12 rounded-2xl bg-emerald-100 border-2 border-emerald-200 flex items-center justify-center text-emerald-700">
                          <Compass className="w-6 h-6" />
                        </span>
                        <span className="font-devanagari text-sm font-bold text-emerald-700">
                          साहस-मानचित्रम्
                        </span>
                      </div>
                      <div>
                        <h3 className="font-display text-xl font-extrabold text-slate-900">
                          Adventure Map
                        </h3>
                        <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                          Unlock 6 themed Sanskrit environments from Lotus Pond to Pāṇini Peak with Stars or Gold Coins!
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <TileProgressBar
                        current={realmsCompletedCount}
                        target={ADVENTURE_REALMS.length}
                        trackClass="bg-emerald-100"
                        fillClass="bg-gradient-to-r from-emerald-400 to-teal-500"
                        statusText="Realms conquered"
                        rightText={`${realmsCompletedCount}/${ADVENTURE_REALMS.length}`}
                      />
                      <div className="flex justify-end">
                        <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-[0_3px_0_#047857]">
                          <Compass className="w-3.5 h-3.5" />
                          Open Map
                        </span>
                      </div>
                    </div>
                  </motion.button>

                  {/* Tile B: Pronunciation Studio */}
                  <motion.button
                    type="button"
                    onClick={() => {
                      playPop();
                      setActiveView('speak');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    whileHover={{ y: -6, scale: 1.015 }}
                    whileTap={{ y: 3, scale: 0.985 }}
                    transition={ARCADE_TILE_SPRING}
                    className={`group text-left h-full rounded-[28px] border-2 p-5 flex flex-col justify-between gap-4 cursor-pointer ${PALETTE_STYLES.rose.surface} ${PALETTE_STYLES.rose.border} ${PALETTE_STYLES.rose.shadow3D}`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="w-12 h-12 rounded-2xl bg-rose-100 border-2 border-rose-200 flex items-center justify-center text-rose-700">
                          <Mic className="w-6 h-6" />
                        </span>
                        <span className="font-devanagari text-sm font-bold text-rose-700">
                          वाक्-अभ्यासः
                        </span>
                      </div>
                      <div>
                        <h3 className="font-display text-xl font-extrabold text-slate-900">
                          Pronunciation Studio
                        </h3>
                        <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                          Speak Sanskrit words into your microphone and get instant accuracy scores & rewards from Manduka!
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <TileProgressBar
                        current={progress.practicedPronunciationIds.length}
                        target={10}
                        trackClass="bg-rose-100"
                        fillClass="bg-gradient-to-r from-rose-400 to-pink-500"
                        statusText="Words spoken clearly"
                        rightText={`${progress.practicedPronunciationIds.length} mastered`}
                      />
                      <div className="flex justify-end">
                        <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-b from-rose-500 to-rose-600 text-white shadow-[0_3px_0_#BE123C]">
                          <Mic className="w-3.5 h-3.5" />
                          Practice Speaking
                        </span>
                      </div>
                    </div>
                  </motion.button>

                  {/* Tile C: Picture Wordbook */}
                  <motion.button
                    type="button"
                    onClick={() => {
                      playPop();
                      setActiveView('wordbook');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    whileHover={{ y: -6, scale: 1.015 }}
                    whileTap={{ y: 3, scale: 0.985 }}
                    transition={ARCADE_TILE_SPRING}
                    className={`group text-left h-full rounded-[28px] border-2 p-5 flex flex-col justify-between gap-4 cursor-pointer ${WORDBOOK_TILE_THEME.surface} ${WORDBOOK_TILE_THEME.border} ${WORDBOOK_TILE_THEME.shadow3D}`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="w-12 h-12 rounded-2xl bg-teal-100 border-2 border-teal-200 flex items-center justify-center text-teal-700">
                          <BookOpen className="w-6 h-6" />
                        </span>
                        <span className="font-devanagari text-sm font-bold text-teal-700">
                          चित्रपदकोशः
                        </span>
                      </div>
                      <div>
                        <h3 className="font-display text-xl font-extrabold text-slate-900">
                          Picture Wordbook
                        </h3>
                        <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                          Browse {SANSKRIT_WORDS.length} verified एकवचनम् & बहुवचनम् words across 15 chapters with studio audio!
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <TileProgressBar
                        current={progress.learnedWordIds.length}
                        target={SANSKRIT_WORDS.length}
                        trackClass={WORDBOOK_TILE_THEME.progressTrack}
                        fillClass={WORDBOOK_TILE_THEME.progressFill}
                        statusText="Words learned"
                        rightText={`${progress.learnedWordIds.length}/${SANSKRIT_WORDS.length}`}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <EarnedStarsRow earned={wordbookEarnedStars} size="sm" />
                        <span
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap ${WORDBOOK_TILE_THEME.ctaButton}`}
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          Explore Words
                        </span>
                      </div>
                    </div>
                  </motion.button>
                </div>
              </section>

              {/* Interactive "Did You Know?" Sanskrit Word Cousins Strip */}
              <section className="bg-gradient-to-b from-white to-sky-50/40 dark:from-[#1C1C1E] dark:to-[#181B22] border-2 border-slate-200/90 dark:border-white/10 rounded-[28px] p-6 sm:p-8 shadow-[0_6px_0_rgba(148,163,184,0.22),0_14px_26px_-10px_rgba(15,23,42,0.06)] space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                      Surprising Sanskrit Word Cousins
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-zinc-400 mt-1">
                      Tap any colourful tile to hear how ancient Sanskrit words sound just like English words you already know!
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      setActiveView('wordbook');
                    }}
                    className="text-sm font-bold text-[#007AFF] dark:text-[#0A84FF] hover:underline cursor-pointer self-start sm:self-auto whitespace-nowrap"
                  >
                    See all {SANSKRIT_WORDS.length} words →
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {cousinWords.map((word, idx) => {
                    const paletteKey = COUSIN_PALETTE_CYCLE[idx % COUSIN_PALETTE_CYCLE.length];
                    const style = PALETTE_STYLES[paletteKey];
                    const isActive = activeCousinId === word.id;

                    return (
                      <motion.button
                        key={word.id}
                        type="button"
                        onClick={() => handleTapCousinWord(word.id, word.devanagari, word.phonetic)}
                        whileHover={{ y: -5, scale: 1.02 }}
                        whileTap={{ y: 3, scale: 0.98 }}
                        transition={MINI_TILE_SPRING}
                        className={`group relative text-left h-full p-5 rounded-[22px] border-2 transition-shadow flex flex-col justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 will-change-transform ${style.surface} ${style.border} ${style.shadow3D} ${
                          isActive ? style.activeGlow : ''
                        }`}
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-4 top-1 h-2 rounded-full bg-white/75 dark:bg-white/5 blur-[1px]"
                        />

                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-12 h-12 rounded-2xl border-2 flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 transition-transform duration-200 ${style.medallion}`}
                            >
                              <WordVisual word={word} size="sm" />
                            </span>
                            <span className="font-devanagari text-2xl sm:text-[1.7rem] font-extrabold text-slate-900 dark:text-white truncate">
                              {word.devanagari}
                            </span>
                          </div>
                          <span
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-110 ${style.speakBtn}`}
                          >
                            <Volume2 className={`w-4 h-4 ${isActive ? 'animate-pulse' : ''}`} />
                          </span>
                        </div>

                        <div className="space-y-1">
                          <div className={`text-sm font-extrabold ${style.accentText}`}>
                            {word.phonetic} → {word.english}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">{word.funFact}</p>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* Complete Visual Sanskrit Abhyāsa View (7 Exercises × 25 Visual Questions) */}
          {activeView === 'abhyasa' && (
            <AbhyasaHubView
              initialExerciseId={abhyasaInitialExerciseId}
              onClearInitialExercise={() => setAbhyasaInitialExerciseId(null)}
              onExerciseReward={handleAbhyasaReward}
              onOpenDashboard={() => {
                playPop();
                setDashboardSubTab('study');
                setActiveView('stars');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenAdmin={() => {
                playPop();
                setAdminInitialTab('abhyasa');
                setActiveView('admin-audio');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {/* Global Leaderboard & Challenge Arena View */}
          {activeView === 'leaderboard' && (
            <LeaderboardChallengeView
              onOpenAbhyasa={(exerciseId) => {
                setAbhyasaInitialExerciseId(exerciseId ?? null);
                setActiveView('abhyasa');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenDashboard={() => {
                setDashboardSubTab('study');
                setActiveView('stars');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {/* Adventure Map View */}
          {activeView === 'map' && (
            <AdventureMapView
              progress={progress}
              onEnterRealm={handleEnterRealm}
              onUnlockRealmWithCoins={handleUnlockRealmWithCoins}
              onOpenDashboard={() => {
                playPop();
                setActiveView('stars');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {/* Pronunciation Practice Studio View */}
          {activeView === 'speak' && (
            <PronunciationStudioView
              initialWordId={speakWordId}
              practicedWordIds={progress.practicedPronunciationIds}
              onPronunciationSuccess={handlePronunciationSuccess}
              onPronunciationAttempt={handlePronunciationAttempt}
              onBackHome={() => {
                setActiveView('home');
                setSpeakWordId(null);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {/* Active Game Stage View */}
          {activeView === 'game' && activeGameId && activeGameMeta && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      setActiveView(activeRealmId ? 'map' : 'home');
                      setActiveGameId(null);
                      setActiveRealmId(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    {activeRealmId ? 'Adventure Map' : 'All Games'}
                  </button>

                  <div>
                    <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900">
                      {activeGameMeta.title}{' '}
                      <span className="font-devanagari text-base sm:text-lg font-semibold text-slate-500 ml-1">
                        {activeGameMeta.sanskritTitle}
                      </span>
                    </h1>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setActiveView('stars')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl cursor-pointer tabular-nums whitespace-nowrap"
                  >
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    {progress.stars}
                    <span className="text-amber-400 mx-0.5">·</span>
                    <Coins className="w-3.5 h-3.5 text-orange-500" />
                    {progress.coins}
                  </button>
                  <select
                    aria-label="Studio female voice style"
                    value={studioVoice}
                    onChange={(e) => handleStudioVoiceChange(e.target.value as StudioVoiceStyle)}
                    className="px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 rounded-xl cursor-pointer"
                  >
                    <option value="Kore">Studio: Warm (Kore)</option>
                    <option value="Zephyr">Studio: Bright (Zephyr)</option>
                  </select>
                  <button
                    type="button"
                    onClick={toggleMute}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer whitespace-nowrap"
                    aria-pressed={muted}
                  >
                    {muted ? (
                      <VolumeX className="w-4 h-4 text-slate-400" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-sky-600" />
                    )}
                    {muted ? 'Muted' : 'Sound'}
                  </button>
                </div>
              </div>

              <div>
                {activeGameId === 'manduka-hop' && (
                  <MandukaHopGame
                    onComplete={(score, stars) => handleGameComplete('manduka-hop', score, stars)}
                  />
                )}
                {activeGameId === 'chitra-match' && (
                  <ChitraDragMatchGame
                    initialMode={chitraMode}
                    onComplete={(score, stars) => handleGameComplete('chitra-match', score, stars)}
                  />
                )}
                {activeGameId === 'shabda-blocks' && (
                  <ShabdaBlocksGame
                    onComplete={(score, stars) => handleGameComplete('shabda-blocks', score, stars)}
                  />
                )}
                {activeGameId === 'smriti-cards' && (
                  <SmritiCardsGame
                    onComplete={(score, stars) => handleGameComplete('smriti-cards', score, stars)}
                  />
                )}
                {activeGameId === 'sandhi-lab' && (
                  <SandhiLabGame
                    onComplete={(score, stars) => handleGameComplete('sandhi-lab', score, stars)}
                  />
                )}
                {activeGameId === 'word-seek' && (
                  <WordSeekGame
                    onComplete={(score, stars) => handleGameComplete('word-seek', score, stars)}
                  />
                )}
              </div>

              {/* Quick Switcher to Other Games */}
              <div className="pt-8 border-t border-slate-200">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display text-lg font-extrabold text-slate-900">
                    Try Another Game
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  {GAME_CATALOG.filter((g) => g.id !== activeGameId).map((g) => {
                    const theme = GAME_TILE_THEMES[g.id];
                    const earned = getEarnedStarsForGame(progress, g.id);
                    return (
                      <motion.button
                        key={g.id}
                        type="button"
                        onClick={() => launchGame(g.id)}
                        whileHover={{ y: -4, scale: 1.02 }}
                        whileTap={{ y: 2, scale: 0.98 }}
                        transition={MINI_TILE_SPRING}
                        className={`text-left p-3.5 rounded-[20px] border-2 flex items-center justify-between gap-2 cursor-pointer transition-shadow ${theme.surface} ${theme.border} ${theme.shadow3D}`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-xl border-2 flex items-center justify-center text-lg shrink-0 ${theme.medallionBg}`}
                          >
                            {theme.mascotEmoji}
                          </span>
                          <div className="min-w-0">
                            <div className="font-display text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                              {g.title}
                            </div>
                            <div className={`font-devanagari text-xs font-bold truncate ${theme.sanskritText}`}>
                              {g.sanskritTitle}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0">
                          <EarnedStarsRow earned={earned} size="sm" />
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Daily Sanskrit Challenge View */}
          {activeView === 'daily' && (
            <DailyChallengeView
              progress={progress}
              onCompleteDaily={handleCompleteDaily}
              onLeaderboardChange={() => setLeaderboardVersion((v) => v + 1)}
              onToggleLearned={handleToggleLearned}
              onBackHome={() => {
                setActiveView('home');
                setActiveGameId(null);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {/* Wordbook View */}
          {activeView === 'wordbook' && (
            <WordbookView
              learnedWordIds={progress.learnedWordIds}
              practicedWordIds={progress.practicedPronunciationIds}
              onToggleLearned={handleToggleLearned}
              onPracticeWord={(wordId) => {
                setSpeakWordId(wordId);
                setActiveView('speak');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {/* मम अध्ययनम् (Personal Learner Progress Dashboard) + Arcade Passport */}
          {activeView === 'stars' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="Learner dashboard mode"
                  className="inline-flex p-1 rounded-2xl bg-slate-200/80 dark:bg-[#2C2C2E] gap-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={dashboardSubTab === 'study'}
                    onClick={() => {
                      playPop();
                      setDashboardSubTab('study');
                    }}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                      dashboardSubTab === 'study'
                        ? 'bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span className="font-devanagari">मम अध्ययनम्</span> · Cloud Progress
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={dashboardSubTab === 'passport'}
                    onClick={() => {
                      playPop();
                      setDashboardSubTab('passport');
                    }}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                      dashboardSubTab === 'passport'
                        ? 'bg-white dark:bg-[#1C1C1E] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Arcade Passport &amp; Certificates
                  </button>
                </div>
              </div>

              {dashboardSubTab === 'study' ? (
                <MamaAdhyayanamDashboard
                  onOpenExercise={(exerciseId) => {
                    playPop();
                    setAbhyasaInitialExerciseId(exerciseId);
                    setActiveView('abhyasa');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onOpenLeaderboard={() => {
                    playPop();
                    setActiveView('leaderboard');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onOpenArcadePassport={() => {
                    playPop();
                    setDashboardSubTab('passport');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              ) : (
                <StarsPassportView
                  progress={progress}
                  onLaunchGame={(id) => launchGame(id)}
                  onUpdateStudentName={handleUpdateStudentName}
                  onOpenSpeak={() => {
                    playPop();
                    setActiveView('speak');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onOpenMap={() => {
                    playPop();
                    setActiveView('map');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onResetProgress={handleResetProgress}
                />
              )}
            </div>
          )}
          {/* Administrator Audio & Abhyāsa Management View */}
          {activeView === 'admin-audio' && (
            <AdminAudioDashboard
              initialTab={adminInitialTab}
              onBackHome={() => {
                setActiveView('home');
                setActiveGameId(null);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}
        </main>

        <footer className="border-t border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#1C1C1E] mt-12">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-zinc-400">
            <div className="font-semibold text-slate-700 dark:text-zinc-200">
              ShabdaFun{' '}
              <span className="font-normal text-slate-400 dark:text-zinc-500">
                · Interactive Sanskrit Learning Arcade &amp; Visual अभ्यासः (एकवचनम् &amp; बहुवचनम्)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => {
                  setActiveView('home');
                  setActiveGameId(null);
                }}
                className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Arcade
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveView('abhyasa');
                  setActiveGameId(null);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Abhyāsa
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveView('map');
                  setActiveGameId(null);
                }}
                className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Adventure Map
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveView('speak');
                  setActiveGameId(null);
                }}
                className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Speak Studio
              </button>
              <button
                type="button"
                onClick={() => setActiveView('wordbook')}
                className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Wordbook
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveView('leaderboard');
                  setActiveGameId(null);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Leaderboard &amp; Challenges
              </button>
              <button
                type="button"
                onClick={() => {
                  setDashboardSubTab('study');
                  setActiveView('stars');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                मम अध्ययनम्
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminInitialTab('learners');
                  setActiveView('admin-audio');
                  setActiveGameId(null);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="text-slate-400 dark:text-zinc-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                Admin Console
              </button>
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
