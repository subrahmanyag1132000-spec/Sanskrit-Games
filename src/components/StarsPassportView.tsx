import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Coins,
  Compass,
  Flame,
  Gamepad2,
  Lock,
  Mic,
  Play,
  RotateCcw,
  Star,
  Trophy,
  User,
} from 'lucide-react';
import {
  GAME_CATALOG,
  SANSKRIT_WORDS,
  type GameId,
  type WordCategory,
} from '../data/sanskritData';
import { computeDailyStreak } from '../utils/dailyChallenge';
import {
  getCompletedLearningLevels,
  getCurrentLearningLevelInfo,
  getEarnedStarsForGame,
  isLevelCompleted,
  LEARNING_LEVELS,
  STICKER_BADGES,
  type LearningLevel,
  type PlayerProgress,
} from '../utils/progress';
import { playPop } from '../utils/sound';
import { CertificateModal } from './CertificateModal';
import {
  ARCADE_TILE_SPRING,
  EarnedStarsRow,
  GAME_TILE_THEMES,
  MINI_TILE_SPRING,
  PALETTE_STYLES,
  TileProgressBar,
} from './ArcadeTileElements';

interface StarsPassportViewProps {
  progress: PlayerProgress;
  onLaunchGame: (id: GameId) => void;
  onUpdateStudentName: (name: string) => void;
  onOpenSpeak?: () => void;
  onOpenMap: () => void;
  onResetProgress?: () => void;
}

const DASHBOARD_TOPICS: WordCategory[] = [
  'Animals & Birds',
  'Food & Fruits',
  'Plants & Nature',
  'Colors & Adjectives',
  'Numbers & Fractions',
  'Plural Words',
  'Body Parts',
  'House & Utensils',
];

export const StarsPassportView: React.FC<StarsPassportViewProps> = ({
  progress,
  onLaunchGame,
  onUpdateStudentName,
  onOpenSpeak,
  onOpenMap,
  onResetProgress,
}) => {
  const [selectedCertificate, setSelectedCertificate] = useState<LearningLevel | null>(null);
  const [nameDraft, setNameDraft] = useState(progress.studentName);

  const unlockedCount = STICKER_BADGES.filter((b) => b.check(progress)).length;
  const dailyStreak = computeDailyStreak(progress.completedDailyDates);
  const levelInfo = useMemo(() => getCurrentLearningLevelInfo(progress), [progress]);
  const completedLevels = useMemo(() => getCompletedLearningLevels(progress), [progress]);

  const topicMastery = useMemo(() => {
    const masteredSet = new Set([
      ...progress.learnedWordIds,
      ...progress.practicedPronunciationIds,
    ]);
    return DASHBOARD_TOPICS.map((cat) => {
      const words = SANSKRIT_WORDS.filter((w) => w.category === cat);
      const done = words.filter((w) => masteredSet.has(w.id)).length;
      return { category: cat, done, total: words.length };
    });
  }, [progress.learnedWordIds, progress.practicedPronunciationIds]);

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    playPop();
    onUpdateStudentName(nameDraft.trim());
  };

  return (
    <section className="space-y-6 sm:space-y-8">
      <CertificateModal
        level={selectedCertificate}
        studentName={progress.studentName}
        progress={progress}
        onClose={() => setSelectedCertificate(null)}
      />

      {/* Compact Dashboard Header + Student Name Card for Certificates */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3.5 sm:gap-5">
        <div>
          <p className="text-xs sm:text-sm font-bold text-amber-700 dark:text-amber-400">
            Student Progress Dashboard <span aria-hidden="true">·</span> {completedLevels.length}/{LEARNING_LEVELS.length} certificates{' '}
            <span aria-hidden="true">·</span> {unlockedCount}/{STICKER_BADGES.length} stickers
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-1 leading-relaxed">
            <span lang="sa" className="sf-sanskrit-title">छात्रप्रगतिपत्रम्</span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <form onSubmit={handleSaveName} className="flex items-center gap-2 flex-1 sm:flex-initial">
            <label htmlFor="student-name-input" className="sr-only">
              Student Name for Certificates
            </label>
            <div className="relative flex-1 sm:flex-initial">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="student-name-input"
                type="text"
                maxLength={36}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={() => onUpdateStudentName(nameDraft.trim())}
                placeholder="Your name for certificates..."
                className="w-full sm:w-52 min-h-[42px] pl-9 pr-3 py-2 bg-white dark:bg-[#182030] border-2 border-slate-200 dark:border-slate-700 focus:border-[#1D4ED8] dark:focus:border-[#60A5FA] rounded-xl text-xs sm:text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="arcade-press bevel-highlight min-h-[42px] px-3.5 py-2 bg-gradient-to-b from-[#1D4ED8] to-[#1E40AF] hover:from-[#1E40AF] hover:to-[#1E3A8A] text-white text-xs font-extrabold rounded-xl shadow-[0_3px_0_#1E3A8A] cursor-pointer shrink-0"
            >
              Save
            </button>
          </form>

          {onResetProgress && (progress.stars > 0 || progress.learnedWordIds.length > 0 || progress.coins > 0) && (
            <button
              type="button"
              onClick={onResetProgress}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-2 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Progressive Learning Level Banner */}
      <div className="bevel-highlight rounded-2xl sm:rounded-[28px] border-2 border-blue-200 dark:border-blue-500/35 bg-gradient-to-br from-blue-50/90 via-white to-emerald-50/70 dark:from-[#152036] dark:via-[#182030] dark:to-[#132520] p-4 sm:p-6 shadow-[0_5px_0_#1D4ED8,0_14px_24px_-12px_rgba(29,78,216,0.2)] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="bevel-highlight w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white dark:bg-[#212A3E] border-2 border-blue-200 dark:border-blue-500/35 shadow-sm flex items-center justify-center text-3xl sm:text-4xl shrink-0">
              {levelInfo.current.emoji}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] sm:text-xs font-bold text-[#1D4ED8] dark:text-[#60A5FA]">
                Current Level <span aria-hidden="true">·</span> {levelInfo.xp} XP
              </div>
              <h2 className="font-display text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight">
                Lv.{levelInfo.current.level}:{' '}
                <span className="font-devanagari text-[#1D4ED8] dark:text-[#60A5FA]">{levelInfo.current.sanskritTitle}</span>{' '}
                <span className="text-slate-500 dark:text-slate-400 text-sm sm:text-lg font-bold">
                  ({levelInfo.current.englishTitle})
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">{levelInfo.current.description}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenMap}
              className="arcade-press bevel-highlight flex-1 sm:flex-initial min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-gradient-to-b from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white text-xs font-extrabold rounded-xl shadow-[0_3px_0_#047857] cursor-pointer"
            >
              <Compass className="w-4 h-4" />
              Map
            </button>
            {onOpenSpeak && (
              <button
                type="button"
                onClick={onOpenSpeak}
                className="arcade-press bevel-highlight flex-1 sm:flex-initial min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-gradient-to-b from-rose-500 to-rose-600 hover:from-rose-600 hover:to-rose-700 text-white text-xs font-extrabold rounded-xl shadow-[0_3px_0_#BE123C] cursor-pointer"
              >
                <Mic className="w-4 h-4" />
                Speak
              </button>
            )}
          </div>
        </div>

        <TileProgressBar
          current={levelInfo.progressPct}
          target={100}
          trackClass="bg-blue-100 dark:bg-[#212A3E]"
          fillClass="bg-gradient-to-r from-[#1D4ED8] via-teal-500 to-emerald-500"
          statusText={
            levelInfo.next
              ? `Next: Lv.${levelInfo.next.level} · ${levelInfo.next.sanskritTitle}`
              : 'Top Learning Level Reached!'
          }
          rightText={`${levelInfo.progressPct}%`}
        />
      </div>

      {/* 5-Metric 3D Arcade Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4">
        <div className="bevel-highlight rounded-2xl border-2 border-amber-300 dark:border-amber-500/40 bg-gradient-to-b from-amber-50 via-white to-orange-50/50 dark:from-[#261E12] dark:via-[#182030] dark:to-[#182030] p-3 sm:p-4 shadow-[0_4px_0_#D97706] flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-bold text-amber-900 dark:text-amber-300">Stars</span>
            <Star className="w-4 h-4 fill-amber-400 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="font-display text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
            {progress.stars}
          </div>
        </div>

        <div className="bevel-highlight rounded-2xl border-2 border-orange-300 dark:border-orange-500/40 bg-gradient-to-b from-orange-50 via-white to-amber-50/50 dark:from-[#261A12] dark:via-[#182030] dark:to-[#182030] p-3 sm:p-4 shadow-[0_4px_0_#EA580C] flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-bold text-orange-900 dark:text-orange-300">Gold Coins</span>
            <Coins className="w-4 h-4 text-orange-600 dark:text-orange-400" />
          </div>
          <div className="font-display text-2xl sm:text-3xl font-extrabold text-orange-600 dark:text-orange-400 tabular-nums">
            {progress.coins}
          </div>
        </div>

        <div className="bevel-highlight rounded-2xl border-2 border-blue-300 dark:border-blue-500/40 bg-gradient-to-b from-blue-50 via-white to-indigo-50/50 dark:from-[#152036] dark:via-[#182030] dark:to-[#182030] p-3 sm:p-4 shadow-[0_4px_0_#1D4ED8] flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-bold text-blue-900 dark:text-blue-300">Daily Streak</span>
            <Flame className="w-4 h-4 text-orange-500" />
          </div>
          <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#1D4ED8] dark:text-[#60A5FA] tabular-nums">
            {dailyStreak}{' '}
            <span className="text-xs font-bold text-slate-400">
              {dailyStreak === 1 ? 'day' : 'days'}
            </span>
          </div>
        </div>

        <div className="bevel-highlight rounded-2xl border-2 border-emerald-300 dark:border-emerald-500/40 bg-gradient-to-b from-emerald-50 via-white to-teal-50/50 dark:from-[#122620] dark:via-[#182030] dark:to-[#182030] p-3 sm:p-4 shadow-[0_4px_0_#059669] flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-bold text-emerald-900 dark:text-emerald-300">Words Learned</span>
            <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="font-display text-2xl sm:text-3xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {progress.learnedWordIds.length}
            <span className="text-xs font-bold text-slate-400 ml-1">/{SANSKRIT_WORDS.length}</span>
          </div>
        </div>

        <div className="bevel-highlight col-span-2 sm:col-span-1 rounded-2xl border-2 border-rose-300 dark:border-rose-500/40 bg-gradient-to-b from-rose-50 via-white to-pink-50/50 dark:from-[#261620] dark:via-[#182030] dark:to-[#182030] p-3 sm:p-4 shadow-[0_4px_0_#E11D48] flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-bold text-rose-900 dark:text-rose-300">Spoken Clearly</span>
            <Mic className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="font-display text-2xl sm:text-3xl font-extrabold text-rose-700 dark:text-rose-400 tabular-nums">
            {progress.practicedPronunciationIds.length}
            <span className="text-xs font-bold text-slate-400 ml-1">words</span>
          </div>
        </div>
      </div>

      {/* Official Sanskrit Level Completion Certificates */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-2xl font-extrabold leading-relaxed">
              <span lang="sa" className="sf-sanskrit-title">
                प्रशस्तिपत्राणि
              </span>
            </h2>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Official Level Certificates
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              Complete each progressive learning level to unlock a printable, downloadable PNG Sanskrit Achievement Certificate!
            </p>
          </div>
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
            {completedLevels.length} / {LEARNING_LEVELS.length} unlocked
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-4">
          {LEARNING_LEVELS.map((lvl) => {
            const earned = isLevelCompleted(progress, lvl);
            const style = PALETTE_STYLES[lvl.accent];

            return (
              <motion.div
                key={lvl.level}
                whileHover={earned ? { y: -3, scale: 1.01 } : undefined}
                transition={MINI_TILE_SPRING}
                className={`bevel-highlight rounded-2xl sm:rounded-[24px] border-2 p-3 sm:p-4 flex flex-col justify-between gap-3 ${
                  earned
                    ? `${style.surface} ${style.border} ${style.shadow3D}`
                    : 'bg-slate-50 dark:bg-[#182030] border-slate-200 dark:border-slate-700/80 shadow-[0_4px_0_#CBD5E1] dark:shadow-[0_4px_0_#0F172A]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400">
                      Level {lvl.level} Certificate
                    </span>
                    {earned ? (
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        Earned
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-400">
                        <Lock className="w-3.5 h-3.5" />
                        Locked
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div
                      className={`w-14 h-14 rounded-2xl border-2 flex items-center justify-center text-3xl shrink-0 ${
                        earned ? style.medallion : 'bg-slate-200/70 dark:bg-[#212A3E] border-slate-300 dark:border-slate-700 grayscale opacity-50'
                      }`}
                    >
                      {lvl.emoji}
                    </div>
                    <div className="min-w-0">
                      <div className="font-devanagari text-xl font-extrabold text-slate-900 dark:text-white">
                        {lvl.sanskritTitle}
                      </div>
                      <div className="font-display text-sm font-bold text-slate-700 dark:text-slate-300">
                        {lvl.englishTitle}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{lvl.description}</p>
                </div>

                {earned ? (
                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      setSelectedCertificate(lvl);
                    }}
                    className="arcade-press bevel-highlight w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-b from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-xs font-extrabold rounded-xl shadow-[0_3px_0_#C2410C] cursor-pointer"
                  >
                    <Award className="w-4 h-4" />
                    View & Download Certificate
                  </button>
                ) : (
                  <TileProgressBar
                    current={progress.stars}
                    target={lvl.minStarsToComplete}
                    trackClass="bg-slate-200 dark:bg-[#212A3E]"
                    fillClass="bg-amber-400"
                    statusText={`Earn ${lvl.minStarsToComplete} ⭐ or ${lvl.minXpToComplete} XP`}
                    rightText={`${Math.min(progress.stars, lvl.minStarsToComplete)}/${lvl.minStarsToComplete} ⭐`}
                  />
                )}
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Topic Mastery + Recent Activity Two-Column Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Topic Mastery Progress */}
        <div className="bevel-highlight lg:col-span-7 bg-white dark:bg-[#182030] border-2 border-slate-200 dark:border-slate-700/80 rounded-[24px] p-6 shadow-[0_4px_0_rgba(148,163,184,0.28)] dark:shadow-[0_4px_0_rgba(0,0,0,0.45)] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold leading-relaxed">
              <span lang="sa" className="sf-sanskrit-title-sm">विषयप्रगतिः</span>
            </h2>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Learned + Spoken</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {topicMastery.map((item) => (
              <TileProgressBar
                key={item.category}
                current={item.done}
                target={item.total}
                trackClass="bg-slate-100 dark:bg-[#212A3E]"
                fillClass="bg-gradient-to-r from-[#1D4ED8] to-emerald-500"
                statusText={item.category}
                rightText={`${item.done}/${item.total}`}
              />
            ))}
          </div>
        </div>

        {/* Recent Learning Activity Log */}
        <div className="bevel-highlight lg:col-span-5 bg-white dark:bg-[#182030] border-2 border-slate-200 dark:border-slate-700/80 rounded-[24px] p-6 shadow-[0_4px_0_rgba(148,163,184,0.28)] dark:shadow-[0_4px_0_rgba(0,0,0,0.45)] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold leading-relaxed">
              <span lang="sa" className="sf-sanskrit-title-sm">साम्प्रतिकाः क्रियाः</span>
            </h2>
            <Gamepad2 className="w-4 h-4 text-slate-400" />
          </div>

          {progress.activityHistory.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 dark:bg-[#212A3E] border border-slate-200 dark:border-slate-700 p-5 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                Play any Sanskrit game or speak a word to start your learning log!
              </p>
              <button
                type="button"
                onClick={() => onLaunchGame('manduka-hop')}
                className="arcade-press inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl shadow-[0_3px_0_#047857] cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Start First Game
              </button>
            </div>
          ) : (
            <ul className="space-y-2.5 max-h-[290px] overflow-y-auto pr-1">
              {progress.activityHistory.slice(0, 8).map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-xl bg-slate-50 dark:bg-[#212A3E] border border-slate-200/80 dark:border-slate-700/80 px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {entry.title}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {new Date(entry.timestamp).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                      {entry.score !== undefined ? ` · Score ${entry.score}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-xs font-extrabold tabular-nums">
                    {entry.starsEarned > 0 && (
                      <span className="text-amber-600 dark:text-amber-400 mr-2">+{entry.starsEarned}⭐</span>
                    )}
                    {entry.coinsEarned > 0 && (
                      <span className="text-orange-600 dark:text-orange-400">+{entry.coinsEarned}🪙</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Collectible Sticker Book — Unlocked (Starred) vs Locked */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-2xl font-extrabold leading-relaxed">
            <span lang="sa" className="sf-sanskrit-title">उपलब्धयः पदकानि च</span>
          </h2>
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
            {unlockedCount} / {STICKER_BADGES.length} earned
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {STICKER_BADGES.map((badge) => {
            const unlocked = badge.check(progress);
            const prog = badge.getProgress(progress);
            const style = PALETTE_STYLES[badge.accent];

            return (
              <motion.div
                key={badge.id}
                whileHover={unlocked ? { y: -3, scale: 1.01 } : { y: -2 }}
                transition={MINI_TILE_SPRING}
                className={`bevel-highlight relative h-full rounded-2xl sm:rounded-[24px] border-2 p-3 sm:p-4 flex flex-col justify-between gap-3 transition-shadow ${
                  unlocked
                    ? `${style.surface} ${style.border} ${style.shadow3D}`
                    : 'bg-gradient-to-b from-slate-100/90 via-slate-50 to-white dark:from-[#1B2334] dark:via-[#182030] dark:to-[#182030] border-slate-300/90 dark:border-slate-700/80 shadow-[0_4px_0_#94A3B8] dark:shadow-[0_4px_0_#0F172A]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="relative">
                      <div
                        className={`w-16 h-16 rounded-2xl border-2 flex items-center justify-center shadow-sm ${
                          unlocked ? style.medallion : 'bg-slate-200/80 dark:bg-[#212A3E] border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        <span
                          className={`text-4xl leading-none ${unlocked ? '' : 'grayscale opacity-35'}`}
                          role="img"
                          aria-label={badge.title}
                        >
                          {badge.emoji}
                        </span>
                      </div>

                      {!unlocked && (
                        <div
                          aria-label="Locked sticker"
                          className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-xl bg-slate-700 text-white border-2 border-white dark:border-[#182030] shadow-sm flex items-center justify-center"
                        >
                          <Lock className="w-3.5 h-3.5" />
                        </div>
                      )}
                    </div>

                    {unlocked ? (
                      <div className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                        <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                        Unlocked
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 dark:text-slate-400">
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                        Locked
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="text-base sm:text-lg font-extrabold leading-relaxed">
                      <span
                        lang="sa"
                        className={
                          unlocked
                            ? 'sf-sanskrit-title-sm'
                            : 'font-devanagari text-slate-500 dark:text-slate-400'
                        }
                      >
                        {badge.sanskritName}
                      </span>
                    </h3>
                    <div className="font-display text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                      {badge.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                      {badge.description}
                    </p>
                  </div>
                </div>

                <TileProgressBar
                  current={prog.current}
                  target={prog.target}
                  trackClass={unlocked ? style.progressTrack : 'bg-slate-200 dark:bg-[#212A3E]'}
                  fillClass={unlocked ? style.progressFill : 'bg-slate-400 dark:bg-slate-600'}
                  statusText={unlocked ? 'Sticker earned!' : 'Progress'}
                  rightText={prog.label}
                />
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Best Scores by Game — Clickable 3D Arcade Trophy Tiles */}
      <div className="space-y-4">
        <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">Arcade High Scores</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
          {GAME_CATALOG.map((game) => {
            const theme = GAME_TILE_THEMES[game.id];
            const best = progress.bestScores[game.id];
            const isCompleted =
              progress.gamesPlayedIds.includes(game.id) || best !== undefined;
            const earnedStars = getEarnedStarsForGame(progress, game.id);

            return (
              <motion.button
                key={game.id}
                type="button"
                onClick={() => onLaunchGame(game.id)}
                whileHover={{ y: -3, scale: 1.01 }}
                whileTap={{ y: 2, scale: 0.985 }}
                transition={ARCADE_TILE_SPRING}
                className={`bevel-highlight group relative text-left h-full rounded-2xl sm:rounded-[24px] border-2 p-3 sm:p-4 flex flex-col justify-between gap-3 cursor-pointer transition-shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] ${theme.surface} ${theme.border} ${theme.shadow3D}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-2xl border-2 flex items-center justify-center text-2xl shrink-0 shadow-sm group-hover:scale-110 transition-transform ${theme.medallionBg}`}
                    >
                      {theme.mascotEmoji}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white truncate">
                        {game.title}
                      </h3>
                      <div className={`font-devanagari text-xs font-bold ${theme.sanskritText}`}>
                        {game.sanskritTitle}
                      </div>
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {game.skillFocus} <span aria-hidden="true">·</span> {game.ageRange}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
                    <div>
                      <div className="text-[11px] font-bold text-slate-400">Best Score</div>
                      <div className="font-display text-xl font-extrabold text-slate-900 dark:text-white tabular-nums flex items-center gap-1.5">
                        {best !== undefined ? (
                          <>
                            <Trophy className="w-4 h-4 text-amber-500" />
                            {best}
                          </>
                        ) : (
                          <span className="text-slate-400 text-sm font-bold">Not played yet</span>
                        )}
                      </div>
                    </div>

                    <div className="text-right">
                      <EarnedStarsRow earned={earnedStars} size="sm" />
                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-1">
                        {isCompleted ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Completed
                          </span>
                        ) : (
                          'Ready to play'
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <span
                      className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-xl transition-transform group-hover:scale-[1.03] whitespace-nowrap ${theme.ctaButton}`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      {isCompleted ? 'Play Again' : 'Play Game'}
                    </span>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
