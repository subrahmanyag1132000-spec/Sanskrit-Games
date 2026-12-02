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
    <section className="space-y-8">
      {/* Adventure Map Hero Header */}
      <div className="relative overflow-hidden rounded-[28px] border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-sky-50 p-6 sm:p-8 shadow-[0_7px_0_#059669,0_16px_30px_-10px_rgba(5,150,105,0.2)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-emerald-800">
              <Compass className="w-4 h-4 text-emerald-600" />
              <span>संस्कृत साहस-मानचित्रम्</span>
              <span aria-hidden="true">·</span>
              <span>
                {completedCount} of {ADVENTURE_REALMS.length} Realms Conquered
              </span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight">
              Manduka’s Sanskrit Adventure Map
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Journey across six magical Sanskrit learning environments—from the sunny Lotus Pond to Pāṇini Peak! Unlock new realms automatically with Stars or open them early with Gold Coins.
            </p>
          </div>

          {/* Explorer Treasure & Level Strip */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0">
            <div className="rounded-2xl bg-white border-2 border-amber-200 px-4 py-3 text-center min-w-[100px] shadow-sm">
              <div className="text-[11px] font-bold text-amber-800">Stars</div>
              <div className="font-display text-2xl font-extrabold text-amber-600 tabular-nums inline-flex items-center gap-1">
                {progress.stars}
                <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
              </div>
            </div>

            <div className="rounded-2xl bg-white border-2 border-orange-200 px-4 py-3 text-center min-w-[105px] shadow-sm">
              <div className="text-[11px] font-bold text-orange-800">Gold Coins</div>
              <div className="font-display text-2xl font-extrabold text-orange-600 tabular-nums inline-flex items-center gap-1">
                {progress.coins}
                <Coins className="w-4 h-4 text-amber-500" />
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenDashboard}
              className="rounded-2xl bg-white border-2 border-sky-200 hover:border-sky-300 px-4 py-3 text-left min-w-[140px] shadow-sm cursor-pointer transition-colors"
            >
              <div className="text-[11px] font-bold text-sky-800">
                Level {levelInfo.current.level} · {levelInfo.current.englishTitle}
              </div>
              <div className="font-devanagari text-lg font-extrabold text-slate-900 leading-tight mt-0.5">
                {levelInfo.current.sanskritTitle}
              </div>
            </button>
          </div>
        </div>

        <div className="mt-6">
          <TileProgressBar
            current={completedCount}
            target={ADVENTURE_REALMS.length}
            trackClass="bg-emerald-100"
            fillClass="bg-gradient-to-r from-emerald-400 via-teal-500 to-sky-500"
            statusText="World Map Expedition Progress"
            rightText={`${Math.round((completedCount / ADVENTURE_REALMS.length) * 100)}% Complete`}
          />
        </div>
      </div>

      {/* Illustrated Winding Trail Map Grid */}
      <div className="relative">
        {/* Subtle Decorative Stepping-Stone Trail Spine on Desktop */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 120"
          className="hidden lg:block w-full h-14 -mb-6 pointer-events-none select-none opacity-65"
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

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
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
                whileHover={unlocked ? { y: -6, scale: 1.015 } : { y: -2 }}
                transition={ARCADE_TILE_SPRING}
                className={`relative h-full rounded-[28px] border-2 p-4 flex flex-col justify-between gap-4 transition-shadow ${
                  unlocked
                    ? `${style.surface} ${style.border} ${style.shadow3D} ${
                        isActiveFrontier ? style.activeGlow : ''
                      }`
                    : 'bg-gradient-to-b from-slate-100 via-slate-50 to-white border-slate-300 shadow-[0_6px_0_#94A3B8]'
                }`}
              >
                {/* Illustrated Environment Biome Header */}
                <div
                  className={`relative rounded-[20px] border-2 p-4 h-36 flex flex-col justify-between overflow-hidden ${
                    unlocked
                      ? `bg-gradient-to-br ${scene.bg} border-white/80 shadow-inner`
                      : 'bg-gradient-to-br from-slate-200 to-slate-100 border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-700 tabular-nums">
                      Realm {realm.order} of {ADVENTURE_REALMS.length}
                    </span>

                    {completed ? (
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-800 bg-white/90 px-2.5 py-1 rounded-xl border border-emerald-200 shadow-sm">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Conquered
                      </span>
                    ) : isActiveFrontier ? (
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-800 bg-white/95 px-2.5 py-1 rounded-xl border border-amber-300 shadow-sm">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        Current Quest
                      </span>
                    ) : !unlocked ? (
                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-600 bg-white/90 px-2.5 py-1 rounded-xl border border-slate-300">
                        <Lock className="w-3.5 h-3.5 text-slate-500" />
                        Locked
                      </span>
                    ) : null}
                  </div>

                  {/* Scene Visual Centerpiece */}
                  <div className="flex items-end justify-between gap-2">
                    <div
                      className={`text-3xl tracking-widest select-none ${
                        unlocked ? '' : 'grayscale opacity-40'
                      }`}
                      aria-hidden="true"
                    >
                      {scene.landmark}
                    </div>

                    {isActiveFrontier ? (
                      <div className="w-16 h-14 -mb-1 shrink-0">
                        <MandukaFrog pose="happy" className="w-16 h-14" />
                      </div>
                    ) : !unlocked ? (
                      <div className="w-11 h-11 rounded-2xl bg-slate-700 text-white border-2 border-white shadow-md flex items-center justify-center">
                        <Lock className="w-5 h-5" />
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-2xl bg-white/90 border-2 border-white shadow-sm flex items-center justify-center text-2xl">
                        {realm.emoji}
                      </div>
                    )}
                  </div>
                </div>

                {/* Realm Info */}
                <div className="px-1 space-y-2 flex-1">
                  <div className="text-[11px] font-bold text-slate-500">{realm.environmentTag}</div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="font-display text-xl font-extrabold text-slate-900">
                      {realm.title}
                    </h2>
                    <span
                      className={`font-devanagari text-sm font-bold shrink-0 ${
                        unlocked ? style.accentText : 'text-slate-400'
                      }`}
                    >
                      {realm.sanskritName}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">{realm.description}</p>
                </div>

                {/* Action Footer: Enter Realm OR Unlock Early with Coins */}
                <div className="pt-3 border-t border-slate-200/70 space-y-2.5 px-1">
                  {unlocked ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-500">
                        Bonus: +{realm.rewardCoins} Coins
                      </span>
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.96 }}
                        transition={MINI_TILE_SPRING}
                        onClick={() => onEnterRealm(realm)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-gradient-to-b from-sky-500 to-sky-600 hover:from-sky-600 hover:to-sky-700 text-white text-xs font-extrabold rounded-xl shadow-[0_3px_0_#0369A1] cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        {completed ? 'Replay Realm' : 'Enter Realm'}
                      </motion.button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-600 tabular-nums">
                        <span>Auto-unlocks at {realm.unlockStars} ⭐</span>
                        <span>
                          {Math.min(progress.stars, realm.unlockStars)}/{realm.unlockStars} ⭐
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={!canAffordCoins}
                        onClick={() => onUnlockRealmWithCoins(realm)}
                        className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-extrabold rounded-xl transition-all ${
                          canAffordCoins
                            ? 'bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-amber-950 shadow-[0_3px_0_#B45309] cursor-pointer'
                            : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        {canAffordCoins
                          ? `Unlock Now for ${realm.unlockCoinsCost} Coins`
                          : `Need ${realm.unlockCoinsCost} Coins (You have ${progress.coins})`}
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
