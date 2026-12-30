import React from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Coins,
  Compass,
  Lock,
  Play,
  Sparkles,
  Star,
  Unlock,
} from 'lucide-react';
import {
  ADVENTURE_REALMS,
  getCurrentLearningLevelInfo,
  isRealmUnlocked,
  type AdventureRealm,
  type PlayerProgress,
} from '../utils/progress';
import { MandukaFrog } from './MandukaFrog';
import {
  ARCADE_TILE_SPRING,
  MINI_TILE_SPRING,
  PALETTE_STYLES,
  TileProgressBar,
} from './ArcadeTileElements';
import { PRONUNCIATION_STUDIO_ENABLED } from '../utils/featureFlags';

interface AdventureMapViewProps {
  progress: PlayerProgress;
  onEnterRealm: (realm: AdventureRealm) => void;
  onUnlockRealmWithCoins: (realm: AdventureRealm) => void;
  onOpenDashboard: () => void;
}

const REALM_SCENES: Record<string, { bg: string; skyTint: string; landmark: string }> = {
  'lotus-pond': {
    bg: 'from-emerald-100 via-teal-50 to-sky-100',
    skyTint: 'text-emerald-800',
    landmark: '🪷 🐸 🌊',
  },
  'mango-orchard': {
    bg: 'from-amber-100 via-orange-50 to-yellow-100',
    skyTint: 'text-orange-800',
    landmark: '🥭 🌳 🦜',
  },
  'syllable-village': {
    bg: 'from-yellow-100 via-amber-50 to-orange-100',
    skyTint: 'text-amber-900',
    landmark: '🏘️ 🧱 ☀️',
  },
  'plural-pavilion': {
    bg: 'from-sky-100 via-cyan-50 to-indigo-100',
    skyTint: 'text-sky-900',
    landmark: '🏛️ 🐘 🐘',
  },
  'voice-grove': {
    bg: 'from-rose-100 via-pink-50 to-amber-100',
    skyTint: 'text-rose-900',
    landmark: '🎙️ 🌸 🎶',
  },
  'panini-peak': {
    bg: 'from-violet-100 via-indigo-50 to-sky-100',
    skyTint: 'text-violet-900',
    landmark: '🏔️ ⚡ 🌟',
  },
};

export const AdventureMapView: React.FC<AdventureMapViewProps> = ({
  progress,
  onEnterRealm,
  onUnlockRealmWithCoins,
  onOpenDashboard,
}) => {
  const completedCount = ADVENTURE_REALMS.filter((r) => r.isCompleted(progress)).length;
  const levelInfo = getCurrentLearningLevelInfo(progress);

  // Active frontier realm = first unlocked realm that isn't completed yet (or last realm if all complete)
  const activeRealmId =
    ADVENTURE_REALMS.find((r) => isRealmUnlocked(progress, r) && !r.isCompleted(progress))?.id ??
    ADVENTURE_REALMS[ADVENTURE_REALMS.length - 1].id;

  return (
    <section className="space-y-5 sm:space-y-7">
      {/* Compact Adventure Map Hero Header */}
      <div className="bevel-highlight relative overflow-hidden rounded-2xl sm:rounded-[28px] border-2 border-emerald-200 dark:border-emerald-500/35 bg-gradient-to-br from-emerald-50 via-white to-[#EFF6FF] dark:from-emerald-950/60 dark:via-[#182030] dark:to-[#162238] p-4 sm:p-6 shadow-[0_5px_0_#15803D,0_14px_24px_-10px_rgba(21,128,61,0.2)] dark:shadow-[0_5px_0_#064E3B]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-[#15803D] dark:text-emerald-300">
              <Compass className="w-4 h-4 text-[#15803D] dark:text-emerald-400" />
              <span>Manduka’s Adventure Map</span>
              <span aria-hidden="true">·</span>
              <span>
                {completedCount}/{ADVENTURE_REALMS.length} Realms Conquered
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold leading-relaxed mt-0.5">
              <span lang="sa" className="sf-sanskrit-title">साहसमानचित्रम्</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Journey across six magical Sanskrit learning realms! Unlock new realms automatically with Stars or open them early with Gold Coins.
            </p>
          </div>

          {/* Explorer Treasure & Level Strip */}
          <div className="grid grid-cols-3 sm:flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="rounded-xl sm:rounded-2xl bg-white dark:bg-[#182030] border-2 border-amber-200 dark:border-amber-500/35 px-2.5 sm:px-4 py-2 sm:py-2.5 text-center shadow-sm">
              <div className="text-[10px] sm:text-[11px] font-bold text-amber-800 dark:text-amber-300">Stars</div>
              <div className="font-display text-lg sm:text-2xl font-extrabold text-[#D97706] dark:text-amber-300 tabular-nums inline-flex items-center gap-1">
                {progress.stars}
                <Star className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-amber-400 text-amber-500" />
              </div>
            </div>

            <div className="rounded-xl sm:rounded-2xl bg-white dark:bg-[#182030] border-2 border-orange-200 dark:border-orange-500/35 px-2.5 sm:px-4 py-2 sm:py-2.5 text-center shadow-sm">
              <div className="text-[10px] sm:text-[11px] font-bold text-orange-800 dark:text-orange-300">Coins</div>
              <div className="font-display text-lg sm:text-2xl font-extrabold text-[#EA580C] dark:text-orange-300 tabular-nums inline-flex items-center gap-1">
                {progress.coins}
                <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500" />
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenDashboard}
              className="arcade-press rounded-xl sm:rounded-2xl bg-white dark:bg-[#182030] border-2 border-[#BFDBFE] dark:border-[#3B82F6]/35 hover:border-[#3B82F6] px-2.5 sm:px-4 py-2 sm:py-2.5 text-left shadow-sm cursor-pointer transition-colors min-w-0"
            >
              <div className="text-[10px] sm:text-[11px] font-bold text-[#1D4ED8] dark:text-[#60A5FA] truncate">
                Lv.{levelInfo.current.level}
              </div>
              <div className="font-devanagari text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5 truncate">
                {levelInfo.current.sanskritTitle}
              </div>
            </button>
          </div>
        </div>

        <div className="mt-4">
          <TileProgressBar
            current={completedCount}
            target={ADVENTURE_REALMS.length}
            trackClass="bg-emerald-100 dark:bg-emerald-950/60"
            fillClass="bg-gradient-to-r from-[#15803D] via-[#0F766E] to-[#1D4ED8]"
            statusText="World Map Expedition Progress"
            rightText={`${Math.round((completedCount / ADVENTURE_REALMS.length) * 100)}%`}
          />
        </div>
      </div>

      {/* Illustrated Winding Trail Map Grid — 2 Mobile / 3 Desktop */}
      <div className="relative">
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 120"
          className="hidden lg:block w-full h-12 -mb-5 pointer-events-none select-none opacity-65"
          preserveAspectRatio="none"
        >
          <path
            d="M 80 80 C 260 15, 420 110, 600 55 C 780 5, 960 105, 1120 45"
            fill="none"
            stroke="#0EA5E9"
            strokeWidth="6"
            strokeDasharray="12 12"
            strokeLinecap="round"
          />
        </svg>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-5">
          {ADVENTURE_REALMS.map((realm) => {
            const unlocked = isRealmUnlocked(progress, realm);
            const completed = realm.isCompleted(progress);
            const isActiveFrontier = realm.id === activeRealmId && unlocked;
            const style = PALETTE_STYLES[realm.accent];
            const scene = REALM_SCENES[realm.id] ?? REALM_SCENES['lotus-pond'];
            const canAffordCoins = progress.coins >= realm.unlockCoinsCost;

            return (
              <motion.article
                key={realm.id}
                whileHover={unlocked ? { y: -4, scale: 1.01 } : { y: -2 }}
                transition={ARCADE_TILE_SPRING}
                className={`relative h-full rounded-2xl sm:rounded-[26px] border-2 p-2.5 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3.5 transition-shadow ${
                  unlocked
                    ? `${style.surface} ${style.border} ${style.shadow3D} ${
                        isActiveFrontier ? style.activeGlow : ''
                      }`
                    : 'bg-gradient-to-b from-slate-100 via-slate-50 to-white dark:from-[#1B2232] dark:via-[#182030] dark:to-[#182030] border-slate-300 dark:border-slate-700 shadow-[0_5px_0_#94A3B8] dark:shadow-[0_5px_0_#090D16]'
                }`}
              >
                {/* Compact Illustrated Environment Biome Header */}
                <div
                  className={`relative rounded-xl sm:rounded-[18px] border-2 p-2.5 sm:p-3.5 h-24 sm:h-32 flex flex-col justify-between overflow-hidden ${
                    unlocked
                      ? `bg-gradient-to-br ${scene.bg} border-white/80 dark:border-white/20 shadow-inner`
                      : 'bg-gradient-to-br from-slate-200 to-slate-100 dark:from-slate-800 dark:to-slate-900 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] sm:text-xs font-extrabold text-slate-700 dark:text-slate-800 tabular-nums">
                      Realm {realm.order}
                    </span>

                    {completed ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] sm:text-xs font-extrabold text-[#15803D] bg-white/95 px-1.5 sm:px-2 py-0.5 rounded-lg border border-emerald-200 shadow-xs">
                        <CheckCircle2 className="w-3 h-3 text-[#15803D]" />
                        <span className="hidden sm:inline">Conquered</span>
                      </span>
                    ) : isActiveFrontier ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] sm:text-xs font-extrabold text-amber-800 bg-white/95 px-1.5 sm:px-2 py-0.5 rounded-lg border border-amber-300 shadow-xs">
                        <Sparkles className="w-3 h-3 text-amber-500" />
                        <span className="hidden sm:inline">Active</span>
                      </span>
                    ) : !unlocked ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] sm:text-xs font-extrabold text-slate-600 dark:text-slate-300 bg-white/90 dark:bg-slate-800/90 px-1.5 sm:px-2 py-0.5 rounded-lg border border-slate-300 dark:border-slate-600">
                        <Lock className="w-3 h-3 text-slate-500 dark:text-slate-300" />
                        <span className="hidden sm:inline">Locked</span>
                      </span>
                    ) : null}
                  </div>

                  {/* Scene Visual Centerpiece */}
                  <div className="flex items-end justify-between gap-1.5">
                    <div
                      className={`text-lg sm:text-2xl tracking-wider select-none ${
                        unlocked ? '' : 'grayscale opacity-40'
                      }`}
                      aria-hidden="true"
                    >
                      {scene.landmark}
                    </div>

                    {isActiveFrontier ? (
                      <div className="w-10 h-9 sm:w-14 sm:h-12 -mb-1 shrink-0">
                        <MandukaFrog pose="happy" className="w-10 h-9 sm:w-14 sm:h-12" />
                      </div>
                    ) : !unlocked ? (
                      <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-slate-700 text-white border-2 border-white shadow-sm flex items-center justify-center shrink-0">
                        <Lock className="w-4 h-4" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl bg-white/90 border-2 border-white shadow-xs flex items-center justify-center text-lg sm:text-2xl shrink-0">
                        {realm.emoji}
                      </div>
                    )}
                  </div>
                </div>

                {/* Realm Info */}
                <div className="px-0.5 space-y-1 flex-1">
                  <div className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                    {realm.environmentTag}
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <h2 className="text-sm sm:text-lg font-extrabold leading-relaxed">
                      <span
                        lang="sa"
                        className={
                          unlocked
                            ? 'sf-sanskrit-title-sm'
                            : 'font-devanagari text-slate-500 dark:text-slate-400'
                        }
                      >
                        {realm.sanskritName}
                      </span>
                    </h2>
                    <span className="font-display text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {realm.title}
                    </span>
                  </div>
                  <p className="hidden sm:line-clamp-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-snug">
                    {realm.description}
                  </p>
                </div>

                {/* Action Footer */}
                <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-1.5">
                  {unlocked ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                      <span className="text-[10px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                        +{realm.rewardCoins} Coins
                      </span>
                      {realm.target.type === 'speak' && !PRONUNCIATION_STUDIO_ENABLED ? (
                        <span
                          aria-disabled="true"
                          className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-500/35 text-xs font-extrabold rounded-xl whitespace-nowrap select-none"
                        >
                          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          Coming Soon
                        </span>
                      ) : (
                        <motion.button
                          type="button"
                          whileHover={{ scale: 1.03 }}
                          whileTap={{ scale: 0.96 }}
                          transition={MINI_TILE_SPRING}
                          onClick={() => onEnterRealm(realm)}
                          className="w-full sm:w-auto min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-gradient-to-b from-[#1D4ED8] to-[#1E40AF] hover:from-[#1E40AF] hover:to-[#1E3A8A] text-white text-xs font-extrabold rounded-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_3px_0_#172554] cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          {completed ? 'Replay' : 'Enter'}
                        </motion.button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] sm:text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                        <span className="truncate">{realm.unlockStars} ⭐ unlock</span>
                        <span>
                          {Math.min(progress.stars, realm.unlockStars)}/{realm.unlockStars}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={!canAffordCoins}
                        onClick={() => onUnlockRealmWithCoins(realm)}
                        className={`w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] sm:text-xs font-extrabold rounded-xl transition-all ${
                          canAffordCoins
                            ? 'bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-amber-950 shadow-[0_3px_0_#B45309] cursor-pointer'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <Unlock className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {canAffordCoins
                            ? `Unlock (${realm.unlockCoinsCost})`
                            : `${realm.unlockCoinsCost} Coins`}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
