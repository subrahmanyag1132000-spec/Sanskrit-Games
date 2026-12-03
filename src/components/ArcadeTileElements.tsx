import React from 'react';
import { motion } from 'motion/react';
import { Star } from 'lucide-react';
import type { GameId, WordCategory } from '../data/sanskritData';
import type { StickerAccent } from '../utils/progress';

/**
 * Shared spring physics for tactile 3D arcade tiles across ShabdaFun.
 * Smooth hover lift + playful press-down and spring bounce.
 */
export const ARCADE_TILE_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 24,
  mass: 0.72,
};

export const MINI_TILE_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 22,
  mass: 0.65,
};

export interface GameTileTheme {
  /** Soft pastel background gradient for the 3D tile body */
  surface: string;
  /** Border + hover border */
  border: string;
  /** Tactile 3D bottom ledge + soft ambient elevation shadow */
  shadow3D: string;
  /** Subtle ambient glow when highlighted as current learning quest */
  activeGlow: string;
  /** Artwork frame ring + subtle tint */
  artworkFrame: string;
  /** Primary accent text */
  accentText: string;
  /** Subtitle / Sanskrit title tint */
  sanskritText: string;
  /** Chunky 3D Play CTA button */
  ctaButton: string;
  /** Progress bar track & fill */
  progressTrack: string;
  progressFill: string;
  /** Floating character / icon medallion */
  medallionBg: string;
  mascotEmoji: string;
  mascotLabel: string;
}

export const GAME_TILE_THEMES: Record<GameId, GameTileTheme> = {
  'manduka-hop': {
    surface: 'bg-gradient-to-b from-emerald-50/90 via-white to-teal-50/60 dark:from-[#162722] dark:via-[#1C1C1E] dark:to-[#182220]',
    border: 'border-emerald-300/90 dark:border-emerald-500/35 hover:border-emerald-400',
    shadow3D:
      'shadow-[0_7px_0_#059669,0_14px_26px_-8px_rgba(5,150,105,0.28)] hover:shadow-[0_10px_0_#047857,0_20px_34px_-10px_rgba(5,150,105,0.36)] active:shadow-[0_2px_0_#047857,0_6px_12px_-4px_rgba(5,150,105,0.28)]',
    activeGlow: 'ring-4 ring-emerald-300/65 dark:ring-emerald-500/40',
    artworkFrame: 'border-emerald-200/80 dark:border-emerald-500/25 bg-emerald-100/50 dark:bg-emerald-950/40',
    accentText: 'text-emerald-800 dark:text-emerald-300',
    sanskritText: 'text-emerald-700 dark:text-emerald-300',
    ctaButton:
      'bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-[0_3px_0_#047857]',
    progressTrack: 'bg-emerald-100/90 dark:bg-emerald-950/70',
    progressFill: 'bg-gradient-to-r from-emerald-400 to-teal-500',
    medallionBg: 'bg-gradient-to-br from-emerald-100 to-teal-50 dark:from-emerald-950 dark:to-teal-950 border-emerald-300 dark:border-emerald-600',
    mascotEmoji: '🐸',
    mascotLabel: 'Manduka the Pond Frog',
  },
  'chitra-match': {
    surface: 'bg-gradient-to-b from-orange-50/95 via-white to-amber-50/60 dark:from-[#291D15] dark:via-[#1C1C1E] dark:to-[#241C16]',
    border: 'border-orange-300/90 dark:border-orange-500/35 hover:border-orange-400',
    shadow3D:
      'shadow-[0_7px_0_#EA580C,0_14px_26px_-8px_rgba(234,88,12,0.26)] hover:shadow-[0_10px_0_#C2410C,0_20px_34px_-10px_rgba(234,88,12,0.34)] active:shadow-[0_2px_0_#C2410C,0_6px_12px_-4px_rgba(234,88,12,0.26)]',
    activeGlow: 'ring-4 ring-orange-300/70 dark:ring-orange-500/40',
    artworkFrame: 'border-orange-200/80 dark:border-orange-500/25 bg-orange-100/50 dark:bg-orange-950/40',
    accentText: 'text-orange-900 dark:text-orange-300',
    sanskritText: 'text-orange-700 dark:text-orange-300',
    ctaButton:
      'bg-gradient-to-b from-orange-500 to-orange-600 text-white shadow-[0_3px_0_#C2410C]',
    progressTrack: 'bg-orange-100/90 dark:bg-orange-950/70',
    progressFill: 'bg-gradient-to-r from-orange-400 to-amber-500',
    medallionBg: 'bg-gradient-to-br from-orange-100 to-amber-50 dark:from-orange-950 dark:to-amber-950 border-orange-300 dark:border-orange-600',
    mascotEmoji: '🧩',
    mascotLabel: 'Chitra Drag & Match Puzzle',
  },
  'shabda-blocks': {
    surface: 'bg-gradient-to-b from-amber-50/95 via-white to-orange-50/60 dark:from-[#282115] dark:via-[#1C1C1E] dark:to-[#241E15]',
    border: 'border-amber-300/90 dark:border-amber-500/35 hover:border-amber-400',
    shadow3D:
      'shadow-[0_7px_0_#D97706,0_14px_26px_-8px_rgba(217,119,6,0.26)] hover:shadow-[0_10px_0_#B45309,0_20px_34px_-10px_rgba(217,119,6,0.34)] active:shadow-[0_2px_0_#B45309,0_6px_12px_-4px_rgba(217,119,6,0.26)]',
    activeGlow: 'ring-4 ring-amber-300/70 dark:ring-amber-500/40',
    artworkFrame: 'border-amber-200/80 dark:border-amber-500/25 bg-amber-100/50 dark:bg-amber-950/40',
    accentText: 'text-amber-900 dark:text-amber-300',
    sanskritText: 'text-amber-700 dark:text-amber-300',
    ctaButton:
      'bg-gradient-to-b from-amber-500 to-amber-600 text-white shadow-[0_3px_0_#B45309]',
    progressTrack: 'bg-amber-100/90 dark:bg-amber-950/70',
    progressFill: 'bg-gradient-to-r from-amber-400 to-orange-500',
    medallionBg: 'bg-gradient-to-br from-amber-100 to-orange-50 dark:from-amber-950 dark:to-orange-950 border-amber-300 dark:border-amber-600',
    mascotEmoji: '🧱',
    mascotLabel: 'Syllable Blocks',
  },
  'smriti-cards': {
    surface: 'bg-gradient-to-b from-sky-50/95 via-white to-cyan-50/60 dark:from-[#142330] dark:via-[#1C1C1E] dark:to-[#162129]',
    border: 'border-sky-300/90 dark:border-sky-500/35 hover:border-sky-400',
    shadow3D:
      'shadow-[0_7px_0_#0284C7,0_14px_26px_-8px_rgba(2,132,199,0.26)] hover:shadow-[0_10px_0_#0369A1,0_20px_34px_-10px_rgba(2,132,199,0.34)] active:shadow-[0_2px_0_#0369A1,0_6px_12px_-4px_rgba(2,132,199,0.26)]',
    activeGlow: 'ring-4 ring-sky-300/70 dark:ring-sky-500/40',
    artworkFrame: 'border-sky-200/80 dark:border-sky-500/25 bg-sky-100/50 dark:bg-sky-950/40',
    accentText: 'text-sky-900 dark:text-sky-300',
    sanskritText: 'text-sky-700 dark:text-sky-300',
    ctaButton:
      'bg-gradient-to-b from-sky-500 to-sky-600 text-white shadow-[0_3px_0_#0369A1]',
    progressTrack: 'bg-sky-100/90 dark:bg-sky-950/70',
    progressFill: 'bg-gradient-to-r from-sky-400 to-cyan-500',
    medallionBg: 'bg-gradient-to-br from-sky-100 to-cyan-50 dark:from-sky-950 dark:to-cyan-950 border-sky-300 dark:border-sky-600',
    mascotEmoji: '🃏',
    mascotLabel: 'Memory Match Cards',
  },
  'sandhi-lab': {
    surface: 'bg-gradient-to-b from-violet-50/95 via-white to-indigo-50/60 dark:from-[#211A30] dark:via-[#1C1C1E] dark:to-[#1E1A2A]',
    border: 'border-violet-300/90 dark:border-violet-500/35 hover:border-violet-400',
    shadow3D:
      'shadow-[0_7px_0_#7C3AED,0_14px_26px_-8px_rgba(124,58,237,0.25)] hover:shadow-[0_10px_0_#6D28D9,0_20px_34px_-10px_rgba(124,58,237,0.34)] active:shadow-[0_2px_0_#6D28D9,0_6px_12px_-4px_rgba(124,58,237,0.25)]',
    activeGlow: 'ring-4 ring-violet-300/70 dark:ring-violet-500/40',
    artworkFrame: 'border-violet-200/80 dark:border-violet-500/25 bg-violet-100/50 dark:bg-violet-950/40',
    accentText: 'text-violet-900 dark:text-violet-300',
    sanskritText: 'text-violet-700 dark:text-violet-300',
    ctaButton:
      'bg-gradient-to-b from-violet-500 to-violet-600 text-white shadow-[0_3px_0_#5B21B6]',
    progressTrack: 'bg-violet-100/90 dark:bg-violet-950/70',
    progressFill: 'bg-gradient-to-r from-violet-400 to-indigo-500',
    medallionBg: 'bg-gradient-to-br from-violet-100 to-indigo-50 dark:from-violet-950 dark:to-indigo-950 border-violet-300 dark:border-violet-600',
    mascotEmoji: '⚡',
    mascotLabel: 'Sandhi Spark Lab',
  },
  'word-seek': {
    surface: 'bg-gradient-to-b from-rose-50/95 via-white to-pink-50/60 dark:from-[#2C1821] dark:via-[#1C1C1E] dark:to-[#25181F]',
    border: 'border-rose-300/90 dark:border-rose-500/35 hover:border-rose-400',
    shadow3D:
      'shadow-[0_7px_0_#E11D48,0_14px_26px_-8px_rgba(225,29,72,0.25)] hover:shadow-[0_10px_0_#BE123C,0_20px_34px_-10px_rgba(225,29,72,0.34)] active:shadow-[0_2px_0_#BE123C,0_6px_12px_-4px_rgba(225,29,72,0.25)]',
    activeGlow: 'ring-4 ring-rose-300/70 dark:ring-rose-500/40',
    artworkFrame: 'border-rose-200/80 dark:border-rose-500/25 bg-rose-100/50 dark:bg-rose-950/40',
    accentText: 'text-rose-900 dark:text-rose-300',
    sanskritText: 'text-rose-700 dark:text-rose-300',
    ctaButton:
      'bg-gradient-to-b from-rose-500 to-rose-600 text-white shadow-[0_3px_0_#BE123C]',
    progressTrack: 'bg-rose-100/90 dark:bg-rose-950/70',
    progressFill: 'bg-gradient-to-r from-rose-400 to-pink-500',
    medallionBg: 'bg-gradient-to-br from-rose-100 to-pink-50 dark:from-rose-950 dark:to-pink-950 border-rose-300 dark:border-rose-600',
    mascotEmoji: '🦉',
    mascotLabel: 'Owl Word Detective',
  },
};

export const WORDBOOK_TILE_THEME: GameTileTheme = {
  surface: 'bg-gradient-to-b from-cyan-50/95 via-white to-teal-50/65 dark:from-[#132629] dark:via-[#1C1C1E] dark:to-[#162426]',
  border: 'border-teal-300/90 dark:border-teal-500/35 hover:border-teal-400',
  shadow3D:
    'shadow-[0_7px_0_#0D9488,0_14px_26px_-8px_rgba(13,148,136,0.26)] hover:shadow-[0_10px_0_#0F766E,0_20px_34px_-10px_rgba(13,148,136,0.34)] active:shadow-[0_2px_0_#0F766E,0_6px_12px_-4px_rgba(13,148,136,0.26)]',
  activeGlow: 'ring-4 ring-teal-300/70 dark:ring-teal-500/40',
  artworkFrame: 'border-teal-200/80 dark:border-teal-500/25 bg-teal-50/60 dark:bg-teal-950/40',
  accentText: 'text-teal-900 dark:text-teal-300',
  sanskritText: 'text-teal-700 dark:text-teal-300',
  ctaButton:
    'bg-gradient-to-b from-teal-500 to-teal-600 text-white shadow-[0_3px_0_#0F766E]',
  progressTrack: 'bg-teal-100/90 dark:bg-teal-950/70',
  progressFill: 'bg-gradient-to-r from-teal-400 to-emerald-500',
  medallionBg: 'bg-gradient-to-br from-teal-100 to-sky-50 dark:from-teal-950 dark:to-sky-950 border-teal-300 dark:border-teal-600',
  mascotEmoji: '📖',
  mascotLabel: 'Illustrated Picture Wordbook',
};

export interface PaletteTileStyle {
  surface: string;
  border: string;
  shadow3D: string;
  medallion: string;
  accentText: string;
  speakBtn: string;
  activeGlow: string;
  progressFill: string;
  progressTrack: string;
}

export const PALETTE_STYLES: Record<StickerAccent, PaletteTileStyle> = {
  amber: {
    surface: 'bg-gradient-to-b from-amber-50/90 via-white to-orange-50/50 dark:from-[#282115] dark:via-[#1C1C1E] dark:to-[#241E15]',
    border: 'border-amber-300/90 dark:border-amber-500/35 hover:border-amber-400',
    shadow3D:
      'shadow-[0_5px_0_#D97706,0_10px_20px_-6px_rgba(217,119,6,0.22)] hover:shadow-[0_8px_0_#B45309,0_16px_26px_-8px_rgba(217,119,6,0.28)] active:shadow-[0_2px_0_#B45309]',
    medallion: 'bg-gradient-to-br from-amber-100 to-orange-50 dark:from-amber-950 dark:to-orange-950 border-amber-200 dark:border-amber-600/50',
    accentText: 'text-amber-800 dark:text-amber-300',
    speakBtn: 'bg-amber-100 dark:bg-amber-950/80 hover:bg-amber-200 dark:hover:bg-amber-900 text-amber-800 dark:text-amber-200 shadow-[0_3px_0_#F59E0B]',
    activeGlow: 'ring-4 ring-amber-300/75 dark:ring-amber-500/40',
    progressFill: 'bg-gradient-to-r from-amber-400 to-orange-500',
    progressTrack: 'bg-amber-100 dark:bg-amber-950/70',
  },
  orange: {
    surface: 'bg-gradient-to-b from-orange-50/90 via-white to-amber-50/50 dark:from-[#291D15] dark:via-[#1C1C1E] dark:to-[#241C16]',
    border: 'border-orange-300/90 dark:border-orange-500/35 hover:border-orange-400',
    shadow3D:
      'shadow-[0_5px_0_#EA580C,0_10px_20px_-6px_rgba(234,88,12,0.22)] hover:shadow-[0_8px_0_#C2410C,0_16px_26px_-8px_rgba(234,88,12,0.28)] active:shadow-[0_2px_0_#C2410C]',
    medallion: 'bg-gradient-to-br from-orange-100 to-amber-50 dark:from-orange-950 dark:to-amber-950 border-orange-200 dark:border-orange-600/50',
    accentText: 'text-orange-800 dark:text-orange-300',
    speakBtn: 'bg-orange-100 dark:bg-orange-950/80 hover:bg-orange-200 dark:hover:bg-orange-900 text-orange-800 dark:text-orange-200 shadow-[0_3px_0_#F97316]',
    activeGlow: 'ring-4 ring-orange-300/75 dark:ring-orange-500/40',
    progressFill: 'bg-gradient-to-r from-orange-400 to-amber-500',
    progressTrack: 'bg-orange-100 dark:bg-orange-950/70',
  },
  emerald: {
    surface: 'bg-gradient-to-b from-emerald-50/90 via-white to-teal-50/50 dark:from-[#162722] dark:via-[#1C1C1E] dark:to-[#182220]',
    border: 'border-emerald-300/90 dark:border-emerald-500/35 hover:border-emerald-400',
    shadow3D:
      'shadow-[0_5px_0_#059669,0_10px_20px_-6px_rgba(5,150,105,0.22)] hover:shadow-[0_8px_0_#047857,0_16px_26px_-8px_rgba(5,150,105,0.28)] active:shadow-[0_2px_0_#047857]',
    medallion: 'bg-gradient-to-br from-emerald-100 to-teal-50 dark:from-emerald-950 dark:to-teal-950 border-emerald-200 dark:border-emerald-600/50',
    accentText: 'text-emerald-800 dark:text-emerald-300',
    speakBtn: 'bg-emerald-100 dark:bg-emerald-950/80 hover:bg-emerald-200 dark:hover:bg-emerald-900 text-emerald-800 dark:text-emerald-200 shadow-[0_3px_0_#10B981]',
    activeGlow: 'ring-4 ring-emerald-300/75 dark:ring-emerald-500/40',
    progressFill: 'bg-gradient-to-r from-emerald-400 to-teal-500',
    progressTrack: 'bg-emerald-100 dark:bg-emerald-950/70',
  },
  sky: {
    surface: 'bg-gradient-to-b from-sky-50/90 via-white to-cyan-50/50 dark:from-[#142330] dark:via-[#1C1C1E] dark:to-[#162129]',
    border: 'border-sky-300/90 dark:border-sky-500/35 hover:border-sky-400',
    shadow3D:
      'shadow-[0_5px_0_#0284C7,0_10px_20px_-6px_rgba(2,132,199,0.22)] hover:shadow-[0_8px_0_#0369A1,0_16px_26px_-8px_rgba(2,132,199,0.28)] active:shadow-[0_2px_0_#0369A1]',
    medallion: 'bg-gradient-to-br from-sky-100 to-cyan-50 dark:from-sky-950 dark:to-cyan-950 border-sky-200 dark:border-sky-600/50',
    accentText: 'text-sky-800 dark:text-sky-300',
    speakBtn: 'bg-sky-100 dark:bg-sky-950/80 hover:bg-sky-200 dark:hover:bg-sky-900 text-sky-800 dark:text-sky-200 shadow-[0_3px_0_#0EA5E9]',
    activeGlow: 'ring-4 ring-sky-300/75 dark:ring-sky-500/40',
    progressFill: 'bg-gradient-to-r from-sky-400 to-cyan-500',
    progressTrack: 'bg-sky-100 dark:bg-sky-950/70',
  },
  violet: {
    surface: 'bg-gradient-to-b from-violet-50/90 via-white to-indigo-50/50 dark:from-[#211A30] dark:via-[#1C1C1E] dark:to-[#1E1A2A]',
    border: 'border-violet-300/90 dark:border-violet-500/35 hover:border-violet-400',
    shadow3D:
      'shadow-[0_5px_0_#7C3AED,0_10px_20px_-6px_rgba(124,58,237,0.22)] hover:shadow-[0_8px_0_#6D28D9,0_16px_26px_-8px_rgba(124,58,237,0.28)] active:shadow-[0_2px_0_#6D28D9]',
    medallion: 'bg-gradient-to-br from-violet-100 to-indigo-50 dark:from-violet-950 dark:to-indigo-950 border-violet-200 dark:border-violet-600/50',
    accentText: 'text-violet-800 dark:text-violet-300',
    speakBtn: 'bg-violet-100 dark:bg-violet-950/80 hover:bg-violet-200 dark:hover:bg-violet-900 text-violet-800 dark:text-violet-200 shadow-[0_3px_0_#8B5CF6]',
    activeGlow: 'ring-4 ring-violet-300/75 dark:ring-violet-500/40',
    progressFill: 'bg-gradient-to-r from-violet-400 to-indigo-500',
    progressTrack: 'bg-violet-100 dark:bg-violet-950/70',
  },
  rose: {
    surface: 'bg-gradient-to-b from-rose-50/90 via-white to-pink-50/50 dark:from-[#2C1821] dark:via-[#1C1C1E] dark:to-[#25181F]',
    border: 'border-rose-300/90 dark:border-rose-500/35 hover:border-rose-400',
    shadow3D:
      'shadow-[0_5px_0_#E11D48,0_10px_20px_-6px_rgba(225,29,72,0.22)] hover:shadow-[0_8px_0_#BE123C,0_16px_26px_-8px_rgba(225,29,72,0.28)] active:shadow-[0_2px_0_#BE123C]',
    medallion: 'bg-gradient-to-br from-rose-100 to-pink-50 dark:from-rose-950 dark:to-pink-950 border-rose-200 dark:border-rose-600/50',
    accentText: 'text-rose-800 dark:text-rose-300',
    speakBtn: 'bg-rose-100 dark:bg-rose-950/80 hover:bg-rose-200 dark:hover:bg-rose-900 text-rose-800 dark:text-rose-200 shadow-[0_3px_0_#F43F5E]',
    activeGlow: 'ring-4 ring-rose-300/75 dark:ring-rose-500/40',
    progressFill: 'bg-gradient-to-r from-rose-400 to-pink-500',
    progressTrack: 'bg-rose-100 dark:bg-rose-950/70',
  },
};

const CATEGORY_ACCENT_MAP: Record<WordCategory, StickerAccent> = {
  'Animals & Birds': 'emerald',
  'Plants & Nature': 'emerald',
  'Body Parts': 'rose',
  'Food & Fruits': 'orange',
  'House & Utensils': 'amber',
  'Clothes & Ornaments': 'rose',
  'People & Professions': 'violet',
  'Education & Science': 'sky',
  'Culture, Music & Play': 'violet',
  'Transport & Space': 'sky',
  'Tools & Crafts': 'amber',
  'Numbers & Fractions': 'sky',
  'Colors & Adjectives': 'orange',
  'Plural Words': 'amber',
  'Actions & Magic': 'emerald',
};

export function getCategoryPalette(category: WordCategory): PaletteTileStyle {
  return PALETTE_STYLES[CATEGORY_ACCENT_MAP[category] ?? 'sky'];
}

export const COUSIN_PALETTE_CYCLE: StickerAccent[] = [
  'sky',
  'amber',
  'emerald',
  'violet',
  'rose',
  'orange',
];

interface EarnedStarsRowProps {
  earned: number;
  total?: number;
  size?: 'sm' | 'md';
  label?: string;
}

export const EarnedStarsRow: React.FC<EarnedStarsRowProps> = ({
  earned,
  total = 3,
  size = 'sm',
  label,
}) => {
  const iconClass = size === 'md' ? 'w-5 h-5' : 'w-4 h-4';
  const clamped = Math.max(0, Math.min(total, earned));

  return (
    <div
      className="inline-flex items-center gap-0.5"
      aria-label={label ?? `${clamped} of ${total} stars earned`}
    >
      {Array.from({ length: total }).map((_, idx) => {
        const filled = idx < clamped;
        return (
          <motion.span
            key={idx}
            initial={false}
            animate={filled ? { scale: [1, 1.12, 1] } : { scale: 1 }}
            transition={{ duration: 0.35, delay: idx * 0.06 }}
            className="inline-flex"
          >
            <Star
              className={`${iconClass} ${
                filled
                  ? 'fill-amber-400 text-amber-500 drop-shadow-[0_1px_1px_rgba(180,83,9,0.35)]'
                  : 'fill-slate-200/80 text-slate-300'
              }`}
            />
          </motion.span>
        );
      })}
    </div>
  );
};

interface TileProgressBarProps {
  current: number;
  target: number;
  trackClass: string;
  fillClass: string;
  statusText?: string;
  rightText?: string;
}

export const TileProgressBar: React.FC<TileProgressBarProps> = ({
  current,
  target,
  trackClass,
  fillClass,
  statusText,
  rightText,
}) => {
  const pct = target > 0 ? Math.min(100, Math.max(0, Math.round((current / target) * 100))) : 0;

  return (
    <div className="space-y-1.5">
      {(statusText || rightText) && (
        <div className="flex items-center justify-between gap-2 text-[11px] font-bold tabular-nums">
          <span className="text-slate-600 dark:text-zinc-400 truncate">{statusText}</span>
          {rightText && <span className="text-slate-700 dark:text-zinc-200 shrink-0">{rightText}</span>}
        </div>
      )}
      <div
        className={`h-2 w-full rounded-full overflow-hidden shadow-inner ${trackClass}`}
        role="progressbar"
        aria-valuenow={current}
        aria-valuemin={0}
        aria-valuemax={target}
      >
        <motion.div
          initial={false}
          animate={{ width: `${pct}%` }}
          transition={{ type: 'spring', stiffness: 260, damping: 28 }}
          className={`h-full rounded-full ${fillClass}`}
        />
      </div>
    </div>
  );
};
