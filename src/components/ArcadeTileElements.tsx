import React from 'react';
import { motion } from 'motion/react';
import { Star } from 'lucide-react';
import type { GameId, WordCategory } from '../data/sanskritData';
import type { StickerAccent } from '../utils/progress';
import {
  BUTTON_MOTION_TRANSITION,
  CARD_MOTION_TRANSITION,
  MOTION_EASE_SMOOTH,
  PROGRESS_BAR_TRANSITION,
} from '../utils/motionTokens';

/**
 * Shared smooth motion transitions for 3D glass arcade tiles & buttons across ShabdaFun.
 * - Card hover / selection: 380 ms with smooth cubic-bezier(0.22, 1, 0.36, 1)
 * - Button / mini tile interaction: 260 ms responsive ease without abrupt bounce
 */
export const ARCADE_TILE_SPRING = CARD_MOTION_TRANSITION;

export const MINI_TILE_SPRING = BUTTON_MOTION_TRANSITION;

export interface GameTileTheme {
  /** Balanced ~50% translucent glass card surface with gentle tinted top edge */
  surface: string;
  /** Border + hover border */
  border: string;
  /** Tactile 3D bottom ledge + soft elevation shadow + top inner specular highlight */
  shadow3D: string;
  /** Subtle ambient ring when highlighted as next quest */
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
    surface:
      'glass-tile bg-gradient-to-b from-emerald-50/92 via-[#F5FFF9] to-white/95 dark:from-[#162B24]/80 dark:via-[#172133]/75 dark:to-[#152225]/75',
    border: 'border-emerald-300/85 dark:border-emerald-400/35 hover:border-emerald-400',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_4px_0_rgba(21,128,61,0.72),0_14px_28px_-14px_rgba(21,128,61,0.22)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_6px_0_rgba(22,101,52,0.84),0_18px_32px_-14px_rgba(21,128,61,0.28)] active:shadow-[0_2px_0_#166534]',
    activeGlow: 'ring-4 ring-emerald-300/60 dark:ring-emerald-500/35',
    artworkFrame:
      'border-white/85 dark:border-emerald-400/25 bg-emerald-100/45 dark:bg-emerald-950/35',
    accentText: 'text-emerald-800 dark:text-emerald-300',
    sanskritText: 'text-emerald-700 dark:text-emerald-300',
    ctaButton:
      'bg-gradient-to-b from-emerald-500 to-[#15803D] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_3px_0_#14532D]',
    progressTrack: 'bg-emerald-100/80 dark:bg-emerald-950/60',
    progressFill: 'bg-gradient-to-r from-emerald-500 to-teal-500',
    medallionBg:
      'bg-gradient-to-br from-emerald-100/90 to-teal-50/85 dark:from-emerald-950/85 dark:to-teal-950/85 border-white/90 dark:border-emerald-500/40',
    mascotEmoji: '🐸',
    mascotLabel: 'Manduka the Pond Frog',
  },
  'chitra-match': {
    surface:
      'glass-tile bg-gradient-to-b from-orange-50/92 via-[#FFF9F2] to-white/95 dark:from-[#2C1F16]/80 dark:via-[#172133]/75 dark:to-[#221B19]/75',
    border: 'border-orange-300/85 dark:border-orange-400/35 hover:border-orange-400',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_4px_0_rgba(234,88,12,0.72),0_14px_28px_-14px_rgba(234,88,12,0.22)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_6px_0_rgba(194,65,12,0.84),0_18px_32px_-14px_rgba(234,88,12,0.28)] active:shadow-[0_2px_0_#C2410C]',
    activeGlow: 'ring-4 ring-orange-300/60 dark:ring-orange-500/35',
    artworkFrame:
      'border-white/85 dark:border-orange-400/25 bg-orange-100/45 dark:bg-orange-950/35',
    accentText: 'text-orange-900 dark:text-orange-300',
    sanskritText: 'text-orange-700 dark:text-orange-300',
    ctaButton:
      'bg-gradient-to-b from-orange-500 to-[#EA580C] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_3px_0_#9A3412]',
    progressTrack: 'bg-orange-100/80 dark:bg-orange-950/60',
    progressFill: 'bg-gradient-to-r from-orange-500 to-amber-500',
    medallionBg:
      'bg-gradient-to-br from-orange-100/90 to-amber-50/85 dark:from-orange-950/85 dark:to-amber-950/85 border-white/90 dark:border-orange-500/40',
    mascotEmoji: '🧩',
    mascotLabel: 'Chitra Drag & Match Puzzle',
  },
  'shabda-blocks': {
    surface:
      'glass-tile bg-gradient-to-b from-amber-50/95 via-[#FFFDF2] to-white/95 dark:from-[#292114]/80 dark:via-[#172133]/75 dark:to-[#221D16]/75',
    border: 'border-amber-300/90 dark:border-amber-400/35 hover:border-amber-400',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_4px_0_rgba(217,119,6,0.72),0_14px_28px_-14px_rgba(217,119,6,0.22)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_6px_0_rgba(180,83,9,0.84),0_18px_32px_-14px_rgba(217,119,6,0.28)] active:shadow-[0_2px_0_#B45309]',
    activeGlow: 'ring-4 ring-amber-300/60 dark:ring-amber-500/35',
    artworkFrame:
      'border-white/85 dark:border-amber-400/25 bg-amber-100/45 dark:bg-amber-950/35',
    accentText: 'text-amber-900 dark:text-amber-300',
    sanskritText: 'text-amber-700 dark:text-amber-300',
    ctaButton:
      'bg-gradient-to-b from-amber-400 to-[#D97706] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_3px_0_#92400E]',
    progressTrack: 'bg-amber-100/80 dark:bg-amber-950/60',
    progressFill: 'bg-gradient-to-r from-amber-400 to-orange-500',
    medallionBg:
      'bg-gradient-to-br from-amber-100/90 to-yellow-50/85 dark:from-amber-950/85 dark:to-orange-950/85 border-white/90 dark:border-amber-500/40',
    mascotEmoji: '🧱',
    mascotLabel: 'Syllable Blocks',
  },
  'smriti-cards': {
    surface:
      'glass-tile bg-gradient-to-b from-blue-50/92 via-[#F3F8FF] to-white/95 dark:from-[#15243C]/80 dark:via-[#172133]/75 dark:to-[#161F31]/75',
    border: 'border-blue-300/85 dark:border-blue-400/35 hover:border-blue-400',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_4px_0_rgba(29,78,216,0.72),0_14px_28px_-14px_rgba(29,78,216,0.22)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_6px_0_rgba(30,64,175,0.84),0_18px_32px_-14px_rgba(29,78,216,0.28)] active:shadow-[0_2px_0_#1E40AF]',
    activeGlow: 'ring-4 ring-blue-300/60 dark:ring-blue-500/35',
    artworkFrame:
      'border-white/85 dark:border-blue-400/25 bg-blue-100/45 dark:bg-blue-950/35',
    accentText: 'text-blue-900 dark:text-blue-300',
    sanskritText: 'text-[#1D4ED8] dark:text-blue-300',
    ctaButton:
      'bg-gradient-to-b from-[#3B82F6] to-[#1D4ED8] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_3px_0_#1E3A8A]',
    progressTrack: 'bg-blue-100/80 dark:bg-blue-950/60',
    progressFill: 'bg-gradient-to-r from-[#2563EB] to-teal-500',
    medallionBg:
      'bg-gradient-to-br from-blue-100/90 to-sky-50/85 dark:from-blue-950/85 dark:to-sky-950/85 border-white/90 dark:border-blue-500/40',
    mascotEmoji: '🃏',
    mascotLabel: 'Memory Match Cards',
  },
  'sandhi-lab': {
    surface:
      'glass-tile bg-gradient-to-b from-violet-50/92 via-[#F9F6FF] to-white/95 dark:from-[#231B38]/80 dark:via-[#172133]/75 dark:to-[#1E1A2E]/75',
    border: 'border-violet-300/85 dark:border-violet-400/35 hover:border-violet-400',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_4px_0_rgba(109,40,217,0.72),0_14px_28px_-14px_rgba(109,40,217,0.22)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_6px_0_rgba(91,33,182,0.84),0_18px_32px_-14px_rgba(109,40,217,0.28)] active:shadow-[0_2px_0_#5B21B6]',
    activeGlow: 'ring-4 ring-violet-300/60 dark:ring-violet-500/35',
    artworkFrame:
      'border-white/85 dark:border-violet-400/25 bg-violet-100/45 dark:bg-violet-950/35',
    accentText: 'text-violet-900 dark:text-violet-300',
    sanskritText: 'text-[#6D28D9] dark:text-violet-300',
    ctaButton:
      'bg-gradient-to-b from-[#8B5CF6] to-[#6D28D9] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_3px_0_#4C1D95]',
    progressTrack: 'bg-violet-100/80 dark:bg-violet-950/60',
    progressFill: 'bg-gradient-to-r from-violet-500 to-indigo-500',
    medallionBg:
      'bg-gradient-to-br from-violet-100/90 to-indigo-50/85 dark:from-violet-950/85 dark:to-indigo-950/85 border-white/90 dark:border-violet-500/40',
    mascotEmoji: '⚡',
    mascotLabel: 'Sandhi Spark Lab',
  },
  'word-seek': {
    surface:
      'glass-tile bg-gradient-to-b from-teal-50/90 via-[#F4FFFE] to-white/95 dark:from-[#122D30]/80 dark:via-[#172133]/75 dark:to-[#142327]/75',
    border: 'border-teal-300/85 dark:border-teal-400/35 hover:border-teal-400',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.92),0_4px_0_rgba(15,118,110,0.72),0_14px_28px_-14px_rgba(15,118,110,0.22)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_6px_0_rgba(17,94,89,0.84),0_18px_32px_-14px_rgba(15,118,110,0.28)] active:shadow-[0_2px_0_#115E59]',
    activeGlow: 'ring-4 ring-teal-300/60 dark:ring-teal-500/35',
    artworkFrame:
      'border-white/85 dark:border-teal-400/25 bg-teal-100/45 dark:bg-teal-950/35',
    accentText: 'text-teal-900 dark:text-teal-300',
    sanskritText: 'text-[#0F766E] dark:text-teal-300',
    ctaButton:
      'bg-gradient-to-b from-teal-500 to-[#0F766E] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_3px_0_#134E4A]',
    progressTrack: 'bg-teal-100/80 dark:bg-teal-950/60',
    progressFill: 'bg-gradient-to-r from-teal-400 to-cyan-500',
    medallionBg:
      'bg-gradient-to-br from-teal-100/90 to-cyan-50/85 dark:from-teal-950/85 dark:to-cyan-950/85 border-white/90 dark:border-teal-500/40',
    mascotEmoji: '🦉',
    mascotLabel: 'Owl Word Detective',
  },
};

export const WORDBOOK_TILE_THEME: GameTileTheme = {
  surface:
    'glass-tile bg-gradient-to-b from-teal-50/55 via-white/50 to-white/46 dark:from-[#12282B]/54 dark:via-[#172133]/50 dark:to-[#152427]/48',
  border: 'border-teal-300/75 dark:border-teal-400/28 hover:border-teal-400/90',
  shadow3D:
    'shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_4px_0_rgba(15,118,110,0.78),0_14px_28px_-14px_rgba(15,118,110,0.22)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.94),0_6px_0_rgba(17,94,89,0.86),0_18px_32px_-14px_rgba(15,118,110,0.28)] active:shadow-[0_2px_0_#115E59]',
  activeGlow: 'ring-4 ring-teal-300/60 dark:ring-teal-500/35',
  artworkFrame: 'border-white/75 dark:border-teal-400/22 bg-teal-50/45 dark:bg-teal-950/35',
  accentText: 'text-teal-900 dark:text-teal-300',
  sanskritText: 'text-[#0F766E] dark:text-teal-300',
  ctaButton:
    'bg-gradient-to-b from-teal-600 to-[#0F766E] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_3px_0_#134E4A]',
  progressTrack: 'bg-teal-100/70 dark:bg-teal-950/60',
  progressFill: 'bg-gradient-to-r from-teal-500 to-emerald-500',
  medallionBg:
    'bg-gradient-to-br from-teal-100/80 to-cyan-50/75 dark:from-teal-950/80 dark:to-cyan-950/80 border-white/80 dark:border-teal-500/40',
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
    surface:
      'glass-tile bg-gradient-to-b from-amber-50/55 via-white/50 to-white/46 dark:from-[#292114]/54 dark:via-[#172133]/50 dark:to-[#221D16]/48',
    border: 'border-amber-300/75 dark:border-amber-400/28 hover:border-amber-400/90',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_4px_0_rgba(217,119,6,0.78),0_12px_26px_-12px_rgba(217,119,6,0.2)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.94),0_6px_0_rgba(180,83,9,0.86),0_16px_30px_-12px_rgba(217,119,6,0.26)] active:shadow-[0_2px_0_#B45309]',
    medallion:
      'bg-gradient-to-br from-amber-100/80 to-orange-50/75 dark:from-amber-950/80 dark:to-orange-950/80 border-white/80 dark:border-amber-500/40',
    accentText: 'text-amber-800 dark:text-amber-300',
    speakBtn:
      'bg-amber-100/85 dark:bg-amber-950/75 hover:bg-amber-200 dark:hover:bg-amber-900 text-amber-800 dark:text-amber-200 shadow-[0_2px_0_#D97706]',
    activeGlow: 'ring-4 ring-amber-300/60 dark:ring-amber-500/35',
    progressFill: 'bg-gradient-to-r from-amber-400 to-orange-500',
    progressTrack: 'bg-amber-100/70 dark:bg-amber-950/60',
  },
  orange: {
    surface:
      'glass-tile bg-gradient-to-b from-orange-50/55 via-white/50 to-white/46 dark:from-[#2C1F16]/54 dark:via-[#172133]/50 dark:to-[#221B19]/48',
    border: 'border-orange-300/75 dark:border-orange-400/28 hover:border-orange-400/90',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_4px_0_rgba(234,88,12,0.78),0_12px_26px_-12px_rgba(234,88,12,0.2)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.94),0_6px_0_rgba(194,65,12,0.86),0_16px_30px_-12px_rgba(234,88,12,0.26)] active:shadow-[0_2px_0_#C2410C]',
    medallion:
      'bg-gradient-to-br from-orange-100/80 to-amber-50/75 dark:from-orange-950/80 dark:to-amber-950/80 border-white/80 dark:border-orange-500/40',
    accentText: 'text-orange-800 dark:text-orange-300',
    speakBtn:
      'bg-orange-100/85 dark:bg-orange-950/75 hover:bg-orange-200 dark:hover:bg-orange-900 text-orange-800 dark:text-orange-200 shadow-[0_2px_0_#EA580C]',
    activeGlow: 'ring-4 ring-orange-300/60 dark:ring-orange-500/35',
    progressFill: 'bg-gradient-to-r from-orange-500 to-amber-500',
    progressTrack: 'bg-orange-100/70 dark:bg-orange-950/60',
  },
  emerald: {
    surface:
      'glass-tile bg-gradient-to-b from-emerald-50/55 via-white/50 to-white/46 dark:from-[#162B24]/54 dark:via-[#172133]/50 dark:to-[#152225]/48',
    border: 'border-emerald-300/75 dark:border-emerald-400/28 hover:border-emerald-400/90',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_4px_0_rgba(21,128,61,0.78),0_12px_26px_-12px_rgba(21,128,61,0.2)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.94),0_6px_0_rgba(22,101,52,0.86),0_16px_30px_-12px_rgba(21,128,61,0.26)] active:shadow-[0_2px_0_#166534]',
    medallion:
      'bg-gradient-to-br from-emerald-100/80 to-teal-50/75 dark:from-emerald-950/80 dark:to-teal-950/80 border-white/80 dark:border-emerald-500/40',
    accentText: 'text-emerald-800 dark:text-emerald-300',
    speakBtn:
      'bg-emerald-100/85 dark:bg-emerald-950/75 hover:bg-emerald-200 dark:hover:bg-emerald-900 text-emerald-800 dark:text-emerald-200 shadow-[0_2px_0_#15803D]',
    activeGlow: 'ring-4 ring-emerald-300/60 dark:ring-emerald-500/35',
    progressFill: 'bg-gradient-to-r from-emerald-500 to-teal-500',
    progressTrack: 'bg-emerald-100/70 dark:bg-emerald-950/60',
  },
  sky: {
    surface:
      'glass-tile bg-gradient-to-b from-blue-50/55 via-white/50 to-white/46 dark:from-[#15243C]/54 dark:via-[#172133]/50 dark:to-[#161F31]/48',
    border: 'border-blue-300/75 dark:border-blue-400/28 hover:border-blue-400/90',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_4px_0_rgba(29,78,216,0.78),0_12px_26px_-12px_rgba(29,78,216,0.2)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.94),0_6px_0_rgba(30,64,175,0.86),0_16px_30px_-12px_rgba(29,78,216,0.26)] active:shadow-[0_2px_0_#1E40AF]',
    medallion:
      'bg-gradient-to-br from-blue-100/80 to-sky-50/75 dark:from-blue-950/80 dark:to-sky-950/80 border-white/80 dark:border-blue-500/40',
    accentText: 'text-[#1D4ED8] dark:text-blue-300',
    speakBtn:
      'bg-blue-100/85 dark:bg-blue-950/75 hover:bg-blue-200 dark:hover:bg-blue-900 text-[#1D4ED8] dark:text-blue-200 shadow-[0_2px_0_#1D4ED8]',
    activeGlow: 'ring-4 ring-blue-300/60 dark:ring-blue-500/35',
    progressFill: 'bg-gradient-to-r from-[#2563EB] to-teal-500',
    progressTrack: 'bg-blue-100/70 dark:bg-blue-950/60',
  },
  violet: {
    surface:
      'glass-tile bg-gradient-to-b from-violet-50/55 via-white/50 to-white/46 dark:from-[#231B38]/54 dark:via-[#172133]/50 dark:to-[#1E1A2E]/48',
    border: 'border-violet-300/75 dark:border-violet-400/28 hover:border-violet-400/90',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_4px_0_rgba(109,40,217,0.78),0_12px_26px_-12px_rgba(109,40,217,0.2)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.94),0_6px_0_rgba(91,33,182,0.86),0_16px_30px_-12px_rgba(109,40,217,0.26)] active:shadow-[0_2px_0_#5B21B6]',
    medallion:
      'bg-gradient-to-br from-violet-100/80 to-indigo-50/75 dark:from-violet-950/80 dark:to-indigo-950/80 border-white/80 dark:border-violet-500/40',
    accentText: 'text-[#6D28D9] dark:text-violet-300',
    speakBtn:
      'bg-violet-100/85 dark:bg-violet-950/75 hover:bg-violet-200 dark:hover:bg-violet-900 text-[#6D28D9] dark:text-violet-200 shadow-[0_2px_0_#6D28D9]',
    activeGlow: 'ring-4 ring-violet-300/60 dark:ring-violet-500/35',
    progressFill: 'bg-gradient-to-r from-violet-500 to-indigo-500',
    progressTrack: 'bg-violet-100/70 dark:bg-violet-950/60',
  },
  rose: {
    surface:
      'glass-tile bg-gradient-to-b from-rose-50/55 via-white/50 to-white/46 dark:from-[#2C1A24]/54 dark:via-[#172133]/50 dark:to-[#241820]/48',
    border: 'border-rose-300/75 dark:border-rose-400/28 hover:border-rose-400/90',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_4px_0_rgba(225,29,72,0.78),0_12px_26px_-12px_rgba(225,29,72,0.18)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.94),0_6px_0_rgba(190,18,60,0.86),0_16px_30px_-12px_rgba(225,29,72,0.24)] active:shadow-[0_2px_0_#BE123C]',
    medallion:
      'bg-gradient-to-br from-rose-100/80 to-pink-50/75 dark:from-rose-950/80 dark:to-pink-950/80 border-white/80 dark:border-rose-500/40',
    accentText: 'text-[#E11D48] dark:text-rose-300',
    speakBtn:
      'bg-rose-100/85 dark:bg-rose-950/75 hover:bg-rose-200 dark:hover:bg-rose-900 text-[#E11D48] dark:text-rose-200 shadow-[0_2px_0_#E11D48]',
    activeGlow: 'ring-4 ring-rose-300/60 dark:ring-rose-500/35',
    progressFill: 'bg-gradient-to-r from-rose-400 to-pink-500',
    progressTrack: 'bg-rose-100/70 dark:bg-rose-950/60',
  },
  teal: {
    surface:
      'glass-tile bg-gradient-to-b from-teal-50/55 via-white/50 to-white/46 dark:from-[#12282B]/54 dark:via-[#172133]/50 dark:to-[#152427]/48',
    border: 'border-teal-300/75 dark:border-teal-400/28 hover:border-teal-400/90',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.88),0_4px_0_rgba(15,118,110,0.78),0_12px_26px_-12px_rgba(15,118,110,0.2)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.94),0_6px_0_rgba(17,94,89,0.86),0_16px_30px_-12px_rgba(15,118,110,0.26)] active:shadow-[0_2px_0_#115E59]',
    medallion:
      'bg-gradient-to-br from-teal-100/80 to-cyan-50/75 dark:from-teal-950/80 dark:to-cyan-950/80 border-white/80 dark:border-teal-500/40',
    accentText: 'text-[#0F766E] dark:text-teal-300',
    speakBtn:
      'bg-teal-100/85 dark:bg-teal-950/75 hover:bg-teal-200 dark:hover:bg-teal-900 text-[#0F766E] dark:text-teal-200 shadow-[0_2px_0_#0F766E]',
    activeGlow: 'ring-4 ring-teal-300/60 dark:ring-teal-500/35',
    progressFill: 'bg-gradient-to-r from-teal-500 to-emerald-500',
    progressTrack: 'bg-teal-100/70 dark:bg-teal-950/60',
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
  'Kriyapadani': 'sky',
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
            animate={filled ? { scale: [1, 1.1, 1] } : { scale: 1 }}
            transition={{ duration: 0.42, delay: idx * 0.06, ease: MOTION_EASE_SMOOTH }}
            className="inline-flex"
          >
            <Star
              className={`${iconClass} ${
                filled
                  ? 'fill-amber-400 text-amber-500 drop-shadow-[0_1px_1px_rgba(180,83,9,0.35)]'
                  : 'fill-slate-200/80 dark:fill-zinc-700 text-slate-300 dark:text-zinc-600'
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
          transition={PROGRESS_BAR_TRANSITION}
          className={`h-full rounded-full ${fillClass}`}
        />
      </div>
    </div>
  );
};
