import React from 'react';
import { motion } from 'motion/react';
import { Star } from 'lucide-react';
import type { GameId, WordCategory } from '../data/sanskritData';
import type { StickerAccent } from '../utils/progress';

/**
 * Shared spring physics for tactile 3D arcade tiles across ShabdaFun.
 * Fast, responsive lift on hover + snappy press-down under 200ms.
 */
export const ARCADE_TILE_SPRING = {
  type: 'spring' as const,
  stiffness: 480,
  damping: 26,
  mass: 0.65,
};

export const MINI_TILE_SPRING = {
  type: 'spring' as const,
  stiffness: 520,
  damping: 24,
  mass: 0.6,
};

export interface GameTileTheme {
  /** Balanced warm-neutral card surface with gentle tinted top edge */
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
      'bg-gradient-to-b from-emerald-50/75 via-white to-[#F7FBF9] dark:from-[#162722] dark:via-[#182030] dark:to-[#162223]',
    border: 'border-emerald-300/90 dark:border-emerald-500/35 hover:border-emerald-500/80',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_0_#15803D,0_14px_24px_-10px_rgba(21,128,61,0.22)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_0_#166534,0_18px_28px_-10px_rgba(21,128,61,0.3)] active:shadow-[0_2px_0_#166534]',
    activeGlow: 'ring-4 ring-emerald-300/65 dark:ring-emerald-500/40',
    artworkFrame:
      'border-emerald-200/80 dark:border-emerald-500/25 bg-emerald-100/45 dark:bg-emerald-950/40',
    accentText: 'text-emerald-800 dark:text-emerald-300',
    sanskritText: 'text-emerald-700 dark:text-emerald-300',
    ctaButton:
      'bg-gradient-to-b from-emerald-500 to-[#15803D] text-white shadow-[0_3px_0_#14532D]',
    progressTrack: 'bg-emerald-100/90 dark:bg-emerald-950/70',
    progressFill: 'bg-gradient-to-r from-emerald-500 to-teal-500',
    medallionBg:
      'bg-gradient-to-br from-emerald-100 to-teal-50 dark:from-emerald-950 dark:to-teal-950 border-emerald-300 dark:border-emerald-600',
    mascotEmoji: '🐸',
    mascotLabel: 'Manduka the Pond Frog',
  },
  'chitra-match': {
    surface:
      'bg-gradient-to-b from-orange-50/80 via-white to-[#FFFBF6] dark:from-[#291E16] dark:via-[#182030] dark:to-[#221B18]',
    border: 'border-orange-300/90 dark:border-orange-500/35 hover:border-orange-500/80',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_0_#EA580C,0_14px_24px_-10px_rgba(234,88,12,0.22)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_0_#C2410C,0_18px_28px_-10px_rgba(234,88,12,0.3)] active:shadow-[0_2px_0_#C2410C]',
    activeGlow: 'ring-4 ring-orange-300/70 dark:ring-orange-500/40',
    artworkFrame:
      'border-orange-200/80 dark:border-orange-500/25 bg-orange-100/45 dark:bg-orange-950/40',
    accentText: 'text-orange-900 dark:text-orange-300',
    sanskritText: 'text-orange-700 dark:text-orange-300',
    ctaButton:
      'bg-gradient-to-b from-orange-500 to-[#EA580C] text-white shadow-[0_3px_0_#9A3412]',
    progressTrack: 'bg-orange-100/90 dark:bg-orange-950/70',
    progressFill: 'bg-gradient-to-r from-orange-500 to-amber-500',
    medallionBg:
      'bg-gradient-to-br from-orange-100 to-amber-50 dark:from-orange-950 dark:to-amber-950 border-orange-300 dark:border-orange-600',
    mascotEmoji: '🧩',
    mascotLabel: 'Chitra Drag & Match Puzzle',
  },
  'shabda-blocks': {
    surface:
      'bg-gradient-to-b from-amber-50/80 via-white to-[#FFFDF6] dark:from-[#272014] dark:via-[#182030] dark:to-[#221D16]',
    border: 'border-amber-300/90 dark:border-amber-500/35 hover:border-amber-500/80',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_0_#D97706,0_14px_24px_-10px_rgba(217,119,6,0.22)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_0_#B45309,0_18px_28px_-10px_rgba(217,119,6,0.3)] active:shadow-[0_2px_0_#B45309]',
    activeGlow: 'ring-4 ring-amber-300/70 dark:ring-amber-500/40',
    artworkFrame:
      'border-amber-200/80 dark:border-amber-500/25 bg-amber-100/45 dark:bg-amber-950/40',
    accentText: 'text-amber-900 dark:text-amber-300',
    sanskritText: 'text-amber-700 dark:text-amber-300',
    ctaButton:
      'bg-gradient-to-b from-amber-500 to-[#D97706] text-white shadow-[0_3px_0_#92400E]',
    progressTrack: 'bg-amber-100/90 dark:bg-amber-950/70',
    progressFill: 'bg-gradient-to-r from-amber-400 to-orange-500',
    medallionBg:
      'bg-gradient-to-br from-amber-100 to-orange-50 dark:from-amber-950 dark:to-orange-950 border-amber-300 dark:border-amber-600',
    mascotEmoji: '🧱',
    mascotLabel: 'Syllable Blocks',
  },
  'smriti-cards': {
    surface:
      'bg-gradient-to-b from-blue-50/75 via-white to-[#F6F9FF] dark:from-[#152238] dark:via-[#182030] dark:to-[#161F31]',
    border: 'border-blue-300/90 dark:border-blue-500/35 hover:border-blue-500/80',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_0_#1D4ED8,0_14px_24px_-10px_rgba(29,78,216,0.22)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_0_#1E40AF,0_18px_28px_-10px_rgba(29,78,216,0.3)] active:shadow-[0_2px_0_#1E40AF]',
    activeGlow: 'ring-4 ring-blue-300/70 dark:ring-blue-500/40',
    artworkFrame:
      'border-blue-200/80 dark:border-blue-500/25 bg-blue-100/45 dark:bg-blue-950/40',
    accentText: 'text-blue-900 dark:text-blue-300',
    sanskritText: 'text-[#1D4ED8] dark:text-blue-300',
    ctaButton:
      'bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] text-white shadow-[0_3px_0_#1E3A8A]',
    progressTrack: 'bg-blue-100/90 dark:bg-blue-950/70',
    progressFill: 'bg-gradient-to-r from-[#2563EB] to-teal-500',
    medallionBg:
      'bg-gradient-to-br from-blue-100 to-sky-50 dark:from-blue-950 dark:to-sky-950 border-blue-300 dark:border-blue-600',
    mascotEmoji: '🃏',
    mascotLabel: 'Memory Match Cards',
  },
  'sandhi-lab': {
    surface:
      'bg-gradient-to-b from-violet-50/80 via-white to-[#FAF8FF] dark:from-[#221A36] dark:via-[#182030] dark:to-[#1E1A2E]',
    border: 'border-violet-300/90 dark:border-violet-500/35 hover:border-violet-500/80',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_0_#6D28D9,0_14px_24px_-10px_rgba(109,40,217,0.22)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_0_#5B21B6,0_18px_28px_-10px_rgba(109,40,217,0.3)] active:shadow-[0_2px_0_#5B21B6]',
    activeGlow: 'ring-4 ring-violet-300/70 dark:ring-violet-500/40',
    artworkFrame:
      'border-violet-200/80 dark:border-violet-500/25 bg-violet-100/45 dark:bg-violet-950/40',
    accentText: 'text-violet-900 dark:text-violet-300',
    sanskritText: 'text-[#6D28D9] dark:text-violet-300',
    ctaButton:
      'bg-gradient-to-b from-violet-600 to-[#6D28D9] text-white shadow-[0_3px_0_#4C1D95]',
    progressTrack: 'bg-violet-100/90 dark:bg-violet-950/70',
    progressFill: 'bg-gradient-to-r from-violet-500 to-indigo-500',
    medallionBg:
      'bg-gradient-to-br from-violet-100 to-indigo-50 dark:from-violet-950 dark:to-indigo-950 border-violet-300 dark:border-violet-600',
    mascotEmoji: '⚡',
    mascotLabel: 'Sandhi Spark Lab',
  },
  'word-seek': {
    surface:
      'bg-gradient-to-b from-rose-50/75 via-white to-[#FFF8FA] dark:from-[#2B1923] dark:via-[#182030] dark:to-[#241820]',
    border: 'border-rose-300/90 dark:border-rose-500/35 hover:border-rose-500/80',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_0_#E11D48,0_14px_24px_-10px_rgba(225,29,72,0.2)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_0_#BE123C,0_18px_28px_-10px_rgba(225,29,72,0.28)] active:shadow-[0_2px_0_#BE123C]',
    activeGlow: 'ring-4 ring-rose-300/70 dark:ring-rose-500/40',
    artworkFrame:
      'border-rose-200/80 dark:border-rose-500/25 bg-rose-100/45 dark:bg-rose-950/40',
    accentText: 'text-rose-900 dark:text-rose-300',
    sanskritText: 'text-[#E11D48] dark:text-rose-300',
    ctaButton:
      'bg-gradient-to-b from-rose-500 to-[#E11D48] text-white shadow-[0_3px_0_#9F1239]',
    progressTrack: 'bg-rose-100/90 dark:bg-rose-950/70',
    progressFill: 'bg-gradient-to-r from-rose-400 to-pink-500',
    medallionBg:
      'bg-gradient-to-br from-rose-100 to-pink-50 dark:from-rose-950 dark:to-pink-950 border-rose-300 dark:border-rose-600',
    mascotEmoji: '🦉',
    mascotLabel: 'Owl Word Detective',
  },
};

export const WORDBOOK_TILE_THEME: GameTileTheme = {
  surface:
    'bg-gradient-to-b from-teal-50/80 via-white to-[#F4FBF9] dark:from-[#122629] dark:via-[#182030] dark:to-[#152427]',
  border: 'border-teal-300/90 dark:border-teal-500/35 hover:border-teal-500/80',
  shadow3D:
    'shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_0_#0F766E,0_14px_24px_-10px_rgba(15,118,110,0.22)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_0_#115E59,0_18px_28px_-10px_rgba(15,118,110,0.3)] active:shadow-[0_2px_0_#115E59]',
  activeGlow: 'ring-4 ring-teal-300/70 dark:ring-teal-500/40',
  artworkFrame: 'border-teal-200/80 dark:border-teal-500/25 bg-teal-50/60 dark:bg-teal-950/40',
  accentText: 'text-teal-900 dark:text-teal-300',
  sanskritText: 'text-[#0F766E] dark:text-teal-300',
  ctaButton:
    'bg-gradient-to-b from-teal-600 to-[#0F766E] text-white shadow-[0_3px_0_#134E4A]',
  progressTrack: 'bg-teal-100/90 dark:bg-teal-950/70',
  progressFill: 'bg-gradient-to-r from-teal-500 to-emerald-500',
  medallionBg:
    'bg-gradient-to-br from-teal-100 to-cyan-50 dark:from-teal-950 dark:to-cyan-950 border-teal-300 dark:border-teal-600',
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
      'bg-gradient-to-b from-amber-50/75 via-white to-[#FFFDF7] dark:from-[#272014] dark:via-[#182030] dark:to-[#221D16]',
    border: 'border-amber-300/90 dark:border-amber-500/35 hover:border-amber-500/80',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_5px_0_#D97706,0_10px_20px_-8px_rgba(217,119,6,0.2)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_7px_0_#B45309,0_14px_24px_-8px_rgba(217,119,6,0.26)] active:shadow-[0_2px_0_#B45309]',
    medallion:
      'bg-gradient-to-br from-amber-100 to-orange-50 dark:from-amber-950 dark:to-orange-950 border-amber-200 dark:border-amber-600/50',
    accentText: 'text-amber-800 dark:text-amber-300',
    speakBtn:
      'bg-amber-100 dark:bg-amber-950/80 hover:bg-amber-200 dark:hover:bg-amber-900 text-amber-800 dark:text-amber-200 shadow-[0_2px_0_#D97706]',
    activeGlow: 'ring-4 ring-amber-300/75 dark:ring-amber-500/40',
    progressFill: 'bg-gradient-to-r from-amber-400 to-orange-500',
    progressTrack: 'bg-amber-100 dark:bg-amber-950/70',
  },
  orange: {
    surface:
      'bg-gradient-to-b from-orange-50/75 via-white to-[#FFFBF6] dark:from-[#291E16] dark:via-[#182030] dark:to-[#221B18]',
    border: 'border-orange-300/90 dark:border-orange-500/35 hover:border-orange-500/80',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_5px_0_#EA580C,0_10px_20px_-8px_rgba(234,88,12,0.2)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_7px_0_#C2410C,0_14px_24px_-8px_rgba(234,88,12,0.26)] active:shadow-[0_2px_0_#C2410C]',
    medallion:
      'bg-gradient-to-br from-orange-100 to-amber-50 dark:from-orange-950 dark:to-amber-950 border-orange-200 dark:border-orange-600/50',
    accentText: 'text-orange-800 dark:text-orange-300',
    speakBtn:
      'bg-orange-100 dark:bg-orange-950/80 hover:bg-orange-200 dark:hover:bg-orange-900 text-orange-800 dark:text-orange-200 shadow-[0_2px_0_#EA580C]',
    activeGlow: 'ring-4 ring-orange-300/75 dark:ring-orange-500/40',
    progressFill: 'bg-gradient-to-r from-orange-500 to-amber-500',
    progressTrack: 'bg-orange-100 dark:bg-orange-950/70',
  },
  emerald: {
    surface:
      'bg-gradient-to-b from-emerald-50/75 via-white to-[#F6FBF9] dark:from-[#162722] dark:via-[#182030] dark:to-[#162223]',
    border: 'border-emerald-300/90 dark:border-emerald-500/35 hover:border-emerald-500/80',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_5px_0_#15803D,0_10px_20px_-8px_rgba(21,128,61,0.2)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_7px_0_#166534,0_14px_24px_-8px_rgba(21,128,61,0.26)] active:shadow-[0_2px_0_#166534]',
    medallion:
      'bg-gradient-to-br from-emerald-100 to-teal-50 dark:from-emerald-950 dark:to-teal-950 border-emerald-200 dark:border-emerald-600/50',
    accentText: 'text-emerald-800 dark:text-emerald-300',
    speakBtn:
      'bg-emerald-100 dark:bg-emerald-950/80 hover:bg-emerald-200 dark:hover:bg-emerald-900 text-emerald-800 dark:text-emerald-200 shadow-[0_2px_0_#15803D]',
    activeGlow: 'ring-4 ring-emerald-300/75 dark:ring-emerald-500/40',
    progressFill: 'bg-gradient-to-r from-emerald-500 to-teal-500',
    progressTrack: 'bg-emerald-100 dark:bg-emerald-950/70',
  },
  sky: {
    surface:
      'bg-gradient-to-b from-blue-50/75 via-white to-[#F6F9FF] dark:from-[#152238] dark:via-[#182030] dark:to-[#161F31]',
    border: 'border-blue-300/90 dark:border-blue-500/35 hover:border-blue-500/80',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_5px_0_#1D4ED8,0_10px_20px_-8px_rgba(29,78,216,0.2)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_7px_0_#1E40AF,0_14px_24px_-8px_rgba(29,78,216,0.26)] active:shadow-[0_2px_0_#1E40AF]',
    medallion:
      'bg-gradient-to-br from-blue-100 to-sky-50 dark:from-blue-950 dark:to-sky-950 border-blue-200 dark:border-blue-600/50',
    accentText: 'text-[#1D4ED8] dark:text-blue-300',
    speakBtn:
      'bg-blue-100 dark:bg-blue-950/80 hover:bg-blue-200 dark:hover:bg-blue-900 text-[#1D4ED8] dark:text-blue-200 shadow-[0_2px_0_#1D4ED8]',
    activeGlow: 'ring-4 ring-blue-300/75 dark:ring-blue-500/40',
    progressFill: 'bg-gradient-to-r from-[#2563EB] to-teal-500',
    progressTrack: 'bg-blue-100 dark:bg-blue-950/70',
  },
  violet: {
    surface:
      'bg-gradient-to-b from-violet-50/75 via-white to-[#FAF8FF] dark:from-[#221A36] dark:via-[#182030] dark:to-[#1E1A2E]',
    border: 'border-violet-300/90 dark:border-violet-500/35 hover:border-violet-500/80',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_5px_0_#6D28D9,0_10px_20px_-8px_rgba(109,40,217,0.2)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_7px_0_#5B21B6,0_14px_24px_-8px_rgba(109,40,217,0.26)] active:shadow-[0_2px_0_#5B21B6]',
    medallion:
      'bg-gradient-to-br from-violet-100 to-indigo-50 dark:from-violet-950 dark:to-indigo-950 border-violet-200 dark:border-violet-600/50',
    accentText: 'text-[#6D28D9] dark:text-violet-300',
    speakBtn:
      'bg-violet-100 dark:bg-violet-950/80 hover:bg-violet-200 dark:hover:bg-violet-900 text-[#6D28D9] dark:text-violet-200 shadow-[0_2px_0_#6D28D9]',
    activeGlow: 'ring-4 ring-violet-300/75 dark:ring-violet-500/40',
    progressFill: 'bg-gradient-to-r from-violet-500 to-indigo-500',
    progressTrack: 'bg-violet-100 dark:bg-violet-950/70',
  },
  rose: {
    surface:
      'bg-gradient-to-b from-rose-50/75 via-white to-[#FFF8FA] dark:from-[#2B1923] dark:via-[#182030] dark:to-[#241820]',
    border: 'border-rose-300/90 dark:border-rose-500/35 hover:border-rose-500/80',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_5px_0_#E11D48,0_10px_20px_-8px_rgba(225,29,72,0.18)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_7px_0_#BE123C,0_14px_24px_-8px_rgba(225,29,72,0.24)] active:shadow-[0_2px_0_#BE123C]',
    medallion:
      'bg-gradient-to-br from-rose-100 to-pink-50 dark:from-rose-950 dark:to-pink-950 border-rose-200 dark:border-rose-600/50',
    accentText: 'text-[#E11D48] dark:text-rose-300',
    speakBtn:
      'bg-rose-100 dark:bg-rose-950/80 hover:bg-rose-200 dark:hover:bg-rose-900 text-[#E11D48] dark:text-rose-200 shadow-[0_2px_0_#E11D48]',
    activeGlow: 'ring-4 ring-rose-300/75 dark:ring-rose-500/40',
    progressFill: 'bg-gradient-to-r from-rose-400 to-pink-500',
    progressTrack: 'bg-rose-100 dark:bg-rose-950/70',
  },
  teal: {
    surface:
      'bg-gradient-to-b from-teal-50/80 via-white to-[#F4FBF9] dark:from-[#142829] dark:via-[#182030] dark:to-[#132225]',
    border: 'border-teal-300/90 dark:border-teal-500/35 hover:border-teal-500/80',
    shadow3D:
      'shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_5px_0_#0F766E,0_10px_20px_-8px_rgba(15,118,110,0.2)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_7px_0_#115E59,0_14px_24px_-8px_rgba(15,118,110,0.26)] active:shadow-[0_2px_0_#115E59]',
    medallion:
      'bg-gradient-to-br from-teal-100 to-cyan-50 dark:from-teal-950 dark:to-cyan-950 border-teal-200 dark:border-teal-600/50',
    accentText: 'text-[#0F766E] dark:text-teal-300',
    speakBtn:
      'bg-teal-100 dark:bg-teal-950/80 hover:bg-teal-200 dark:hover:bg-teal-900 text-[#0F766E] dark:text-teal-200 shadow-[0_2px_0_#0F766E]',
    activeGlow: 'ring-4 ring-teal-300/75 dark:ring-teal-500/40',
    progressFill: 'bg-gradient-to-r from-teal-500 to-emerald-500',
    progressTrack: 'bg-teal-100 dark:bg-teal-950/70',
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
            transition={{ duration: 0.3, delay: idx * 0.05 }}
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
          transition={{ type: 'spring', stiffness: 280, damping: 28 }}
          className={`h-full rounded-full ${fillClass}`}
        />
      </div>
    </div>
  );
};
