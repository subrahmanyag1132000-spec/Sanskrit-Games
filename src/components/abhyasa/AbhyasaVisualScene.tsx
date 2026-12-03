import React from 'react';
import type { AbhyasaBackdropId, AbhyasaMediaRef } from '../../../shared/abhyasaTypes';

interface AbhyasaVisualSceneProps {
  media: AbhyasaMediaRef;
  compact?: boolean;
  className?: string;
}

interface CharacterStyle {
  shirt: string;
  accent: string;
  hair: string;
  skin: string;
  prop:
    | 'none'
    | 'doctor'
    | 'police'
    | 'teacher'
    | 'farmer'
    | 'singer'
    | 'writer'
    | 'helper'
    | 'king'
    | 'soldier'
    | 'driver'
    | 'painter'
    | 'chef'
    | 'carpenter'
    | 'sculptor'
    | 'barber'
    | 'potter'
    | 'tailor'
    | 'scientist'
    | 'player'
    | 'boatman'
    | 'gardener'
    | 'merchant'
    | 'fisherman'
    | 'flute'
    | 'dancer'
    | 'mother'
    | 'student'
    | 'grandmother'
    | 'veena'
    | 'actress';
  isFemale: boolean;
  isChild?: boolean;
  isElder?: boolean;
}

const CHARACTER_STYLES: Record<string, CharacterStyle> = {
  // 25 Male Roles
  'male-balakah': { shirt: '#3B82F6', accent: '#F59E0B', hair: '#1E293B', skin: '#E6A87C', prop: 'none', isFemale: false, isChild: true },
  'male-vaidyah': { shirt: '#F8FAFC', accent: '#0284C7', hair: '#1E293B', skin: '#DDA074', prop: 'doctor', isFemale: false },
  'male-arakshakah': { shirt: '#C29B61', accent: '#1E3A8A', hair: '#1E293B', skin: '#D49264', prop: 'police', isFemale: false },
  'male-shikshakah': { shirt: '#FDE68A', accent: '#B45309', hair: '#334155', skin: '#DDA074', prop: 'teacher', isFemale: false },
  'male-krishakah': { shirt: '#22C55E', accent: '#F59E0B', hair: '#1E293B', skin: '#C88456', prop: 'farmer', isFemale: false },
  'male-gayakah': { shirt: '#8B5CF6', accent: '#F43F5E', hair: '#1E293B', skin: '#E6A87C', prop: 'singer', isFemale: false },
  'male-lekhakah': { shirt: '#0EA5E9', accent: '#FEF3C7', hair: '#334155', skin: '#DDA074', prop: 'writer', isFemale: false },
  'male-sevakah': { shirt: '#14B8A6', accent: '#FFFFFF', hair: '#1E293B', skin: '#D49264', prop: 'helper', isFemale: false },
  'male-raja': { shirt: '#DC2626', accent: '#FACC15', hair: '#1E293B', skin: '#DDA074', prop: 'king', isFemale: false },
  'male-sainikah': { shirt: '#3F6212', accent: '#D97706', hair: '#1E293B', skin: '#C88456', prop: 'soldier', isFemale: false },
  'male-chalakah': { shirt: '#2563EB', accent: '#93C5FD', hair: '#1E293B', skin: '#D49264', prop: 'driver', isFemale: false },
  'male-chitrakarah': { shirt: '#EC4899', accent: '#FACC15', hair: '#334155', skin: '#E6A87C', prop: 'painter', isFemale: false },
  'male-pachakah': { shirt: '#FFFFFF', accent: '#EF4444', hair: '#1E293B', skin: '#DDA074', prop: 'chef', isFemale: false },
  'male-takshakah': { shirt: '#B45309', accent: '#FDE68A', hair: '#1E293B', skin: '#C88456', prop: 'carpenter', isFemale: false },
  'male-shilpi': { shirt: '#78716C', accent: '#F59E0B', hair: '#292524', skin: '#D49264', prop: 'sculptor', isFemale: false },
  'male-napitah': { shirt: '#38BDF8', accent: '#F43F5E', hair: '#1E293B', skin: '#DDA074', prop: 'barber', isFemale: false },
  'male-kumbhakarah': { shirt: '#EA580C', accent: '#FED7AA', hair: '#1E293B', skin: '#C88456', prop: 'potter', isFemale: false },
  'male-sauchikah': { shirt: '#6366F1', accent: '#FDE047', hair: '#1E293B', skin: '#DDA074', prop: 'tailor', isFemale: false },
  'male-vaijnanikah': { shirt: '#F1F5F9', accent: '#10B981', hair: '#475569', skin: '#E6A87C', prop: 'scientist', isFemale: false },
  'male-kridakah': { shirt: '#F97316', accent: '#1D4ED8', hair: '#1E293B', skin: '#D49264', prop: 'player', isFemale: false },
  'male-navikah': { shirt: '#0284C7', accent: '#FDE047', hair: '#1E293B', skin: '#C88456', prop: 'boatman', isFemale: false },
  'male-mali': { shirt: '#16A34A', accent: '#F472B6', hair: '#1E293B', skin: '#D49264', prop: 'gardener', isFemale: false },
  'male-vyapari': { shirt: '#D97706', accent: '#FEF08A', hair: '#334155', skin: '#DDA074', prop: 'merchant', isFemale: false },
  'male-dhivarah': { shirt: '#0891B2', accent: '#BAE6FD', hair: '#1E293B', skin: '#C88456', prop: 'fisherman', isFemale: false },
  'male-vadakah': { shirt: '#F59E0B', accent: '#7C3AED', hair: '#1E293B', skin: '#E6A87C', prop: 'flute', isFemale: false },

  // 25 Female Roles
  'female-balika': { shirt: '#EC4899', accent: '#FDE047', hair: '#1E293B', skin: '#E8AC82', prop: 'none', isFemale: true, isChild: true },
  'female-shikshika': { shirt: '#0D9488', accent: '#FDE68A', hair: '#1E293B', skin: '#DDA074', prop: 'teacher', isFemale: true },
  'female-vaidya': { shirt: '#F8FAFC', accent: '#E11D48', hair: '#1E293B', skin: '#E8AC82', prop: 'doctor', isFemale: true },
  'female-sevika': { shirt: '#14B8A6', accent: '#CCFBF1', hair: '#1E293B', skin: '#D49264', prop: 'helper', isFemale: true },
  'female-lekhika': { shirt: '#4F46E5', accent: '#FDE68A', hair: '#1E293B', skin: '#E8AC82', prop: 'writer', isFemale: true },
  'female-gayika': { shirt: '#A855F7', accent: '#FDE047', hair: '#1E293B', skin: '#DDA074', prop: 'singer', isFemale: true },
  'female-nartaki': { shirt: '#E11D48', accent: '#FACC15', hair: '#1E293B', skin: '#E8AC82', prop: 'dancer', isFemale: true },
  'female-mata': { shirt: '#F97316', accent: '#FEF08A', hair: '#1E293B', skin: '#DDA074', prop: 'mother', isFemale: true },
  'female-chitrakartri': { shirt: '#06B6D4', accent: '#F43F5E', hair: '#1E293B', skin: '#E8AC82', prop: 'painter', isFemale: true },
  'female-pachika': { shirt: '#FFFFFF', accent: '#F97316', hair: '#1E293B', skin: '#DDA074', prop: 'chef', isFemale: true },
  'female-krishika': { shirt: '#16A34A', accent: '#FACC15', hair: '#1E293B', skin: '#C88456', prop: 'farmer', isFemale: true },
  'female-chalika': { shirt: '#2563EB', accent: '#FDE047', hair: '#1E293B', skin: '#DDA074', prop: 'driver', isFemale: true },
  'female-kridika': { shirt: '#EF4444', accent: '#FFFFFF', hair: '#1E293B', skin: '#E8AC82', prop: 'player', isFemale: true },
  'female-vaijnanika': { shirt: '#F1F5F9', accent: '#8B5CF6', hair: '#1E293B', skin: '#E8AC82', prop: 'scientist', isFemale: true },
  'female-arakshika': { shirt: '#C29B61', accent: '#1E3A8A', hair: '#1E293B', skin: '#D49264', prop: 'police', isFemale: true },
  'female-rajni': { shirt: '#9333EA', accent: '#FACC15', hair: '#1E293B', skin: '#E8AC82', prop: 'king', isFemale: true },
  'female-adhyapika': { shirt: '#0369A1', accent: '#FCD34D', hair: '#334155', skin: '#DDA074', prop: 'teacher', isFemale: true },
  'female-chhatra': { shirt: '#3B82F6', accent: '#F8FAFC', hair: '#1E293B', skin: '#E8AC82', prop: 'student', isFemale: true, isChild: true },
  'female-sakhi': { shirt: '#10B981', accent: '#FDE047', hair: '#1E293B', skin: '#E8AC82', prop: 'none', isFemale: true, isChild: true },
  'female-bhagini': { shirt: '#F43F5E', accent: '#FBCFE8', hair: '#1E293B', skin: '#E8AC82', prop: 'mother', isFemale: true, isChild: true },
  'female-pitamahi': { shirt: '#F59E0B', accent: '#FEF3C7', hair: '#CBD5E1', skin: '#DDA074', prop: 'grandmother', isFemale: true, isElder: true },
  'female-kavayitri': { shirt: '#7C3AED', accent: '#FDE68A', hair: '#1E293B', skin: '#E8AC82', prop: 'writer', isFemale: true },
  'female-vadika': { shirt: '#DB2777', accent: '#FACC15', hair: '#1E293B', skin: '#DDA074', prop: 'veena', isFemale: true },
  'female-malini': { shirt: '#22C55E', accent: '#F472B6', hair: '#1E293B', skin: '#D49264', prop: 'gardener', isFemale: true },
  'female-nayika': { shirt: '#EC4899', accent: '#FDE047', hair: '#1E293B', skin: '#E8AC82', prop: 'actress', isFemale: true },
};

const DIALOGUE_PALETTES = [
  { shirt: '#3B82F6', accent: '#FACC15' },
  { shirt: '#EC4899', accent: '#FDE68A' },
  { shirt: '#10B981', accent: '#FEF08A' },
  { shirt: '#F97316', accent: '#FFFFFF' },
  { shirt: '#8B5CF6', accent: '#FDE047' },
  { shirt: '#06B6D4', accent: '#FED7AA' },
  { shirt: '#E11D48', accent: '#FDE68A' },
  { shirt: '#14B8A6', accent: '#FDE047' },
];

const LETTER_TILE_THEMES = [
  { bg1: '#FEF3C7', bg2: '#FDE68A', border: '#D97706', text: '#92400E' },
  { bg1: '#E0F2FE', bg2: '#BAE6FD', border: '#0284C7', text: '#075985' },
  { bg1: '#FCE7F3', bg2: '#FBCFE8', border: '#DB2777', text: '#9D174D' },
  { bg1: '#DCFCE7', bg2: '#BBF7D0', border: '#16A34A', text: '#166534' },
  { bg1: '#EDE9FE', bg2: '#DDD6FE', border: '#7C3AED', text: '#5B21B6' },
];

function renderBackdrop(setting: AbhyasaBackdropId, isNearby: boolean) {
  const skyBySetting: Record<AbhyasaBackdropId, [string, string, string]> = {
    garden: ['#7DD3FC', '#E0F2FE', '#4ADE80'],
    courtyard: ['#93C5FD', '#FEF3C7', '#FCD34D'],
    schoolyard: ['#7DD3FC', '#F0F9FF', '#86EFAC'],
    village: ['#FDBA74', '#FEF9C3', '#84CC16'],
    riverside: ['#60A5FA', '#BAE6FD', '#34D399'],
    market: ['#FCA5A5', '#FEF3C7', '#FBBF24'],
    park: ['#38BDF8', '#ECFDF5', '#22C55E'],
    classroom: ['#FEF3C7', '#FFFBEB', '#D97706'],
  };
  const [skyTop, skyBottom, ground] = skyBySetting[setting] ?? skyBySetting.garden;

  if (isNearby) {
    // Cozy close-up framing (no distant horizon!) with warm bokeh circles
    return (
      <g>
        <defs>
          <linearGradient id={`near-bg-${setting}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={skyBottom} />
            <stop offset="100%" stopColor={skyTop} stopOpacity="0.45" />
          </linearGradient>
        </defs>
        <rect width="400" height="240" fill={`url(#near-bg-${setting})`} />
        <circle cx="70" cy="48" r="44" fill="#FFFFFF" opacity="0.45" />
        <circle cx="330" cy="42" r="54" fill="#FEF08A" opacity="0.35" />
        <circle cx="245" cy="95" r="28" fill="#FFFFFF" opacity="0.3" />
        {/* Warm close wooden veranda / foreground floor */}
        <path d="M0 175 Q200 162 400 175 L400 240 L0 240 Z" fill={ground} opacity="0.35" />
        <rect x="0" y="196" width="400" height="44" fill="#FDE68A" opacity="0.65" />
        <line x1="0" y1="196" x2="400" y2="196" stroke="#D97706" strokeOpacity="0.25" strokeWidth="2" />
      </g>
    );
  }

  // Distant perspective scene with clear sky, horizon, and receding path
  return (
    <g>
      <defs>
        <linearGradient id={`dist-sky-${setting}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skyTop} />
          <stop offset="100%" stopColor={skyBottom} />
        </linearGradient>
      </defs>
      <rect width="400" height="140" fill={`url(#dist-sky-${setting})`} />
      {/* Sun & soft clouds */}
      <circle cx="62" cy="36" r="18" fill="#FDE047" />
      <g fill="#FFFFFF" opacity="0.88">
        <ellipse cx="155" cy="34" rx="22" ry="10" />
        <ellipse cx="172" cy="30" rx="16" ry="9" />
        <ellipse cx="320" cy="30" rx="26" ry="11" />
        <ellipse cx="342" cy="27" rx="18" ry="9" />
      </g>
      {/* Rolling distant hills */}
      <path d="M0 128 Q90 88 200 116 Q300 92 400 122 L400 240 L0 240 Z" fill={ground} opacity="0.55" />
      <path d="M0 138 Q140 124 400 134 L400 240 L0 240 Z" fill={ground} opacity="0.85" />

      {/* Setting-specific landmark silhouettes on horizon */}
      {setting === 'riverside' && (
        <path d="M180 132 Q250 155 400 150 L400 185 Q240 182 140 240 L90 240 Q150 165 180 132 Z" fill="#38BDF8" opacity="0.7" />
      )}
      {(setting === 'schoolyard' || setting === 'courtyard') && (
        <g opacity="0.75">
          <rect x="26" y="84" width="66" height="44" rx="4" fill="#FEF3C7" stroke="#D97706" strokeWidth="2" />
          <polygon points="20,86 59,62 98,86" fill="#EA580C" />
          <rect x="48" y="102" width="16" height="26" rx="2" fill="#92400E" />
        </g>
      )}
      {(setting === 'garden' || setting === 'park' || setting === 'village') && (
        <g>
          <rect x="44" y="96" width="10" height="34" rx="3" fill="#92400E" />
          <circle cx="49" cy="84" r="22" fill="#15803D" />
          <circle cx="36" cy="92" r="14" fill="#22C55E" />
          <rect x="355" y="102" width="8" height="28" rx="3" fill="#92400E" />
          <circle cx="359" cy="92" r="18" fill="#16A34A" />
        </g>
      )}

      {/* Strong perspective winding path from foreground-left to distant upper-right */}
      <path
        d="M55 240 Q175 185 278 134 L302 134 Q245 190 170 240 Z"
        fill="#FDE68A"
        stroke="#D97706"
        strokeOpacity="0.28"
        strokeWidth="1.5"
      />
    </g>
  );
}

function renderCharacterProp(prop: CharacterStyle['prop'], accent: string) {
  switch (prop) {
    case 'doctor':
      return (
        <g>
          {/* Stethoscope around neck + medical cross badge */}
          <path d="M-15 6 Q-14 26 0 28 Q14 26 15 6" fill="none" stroke="#334155" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="0" cy="31" r="5" fill="#94A3B8" stroke="#1E293B" strokeWidth="1.6" />
          <rect x="11" y="18" width="12" height="12" rx="3" fill="#FFFFFF" stroke="#EF4444" strokeWidth="1.4" />
          <path d="M17 20 V28 M13 24 H21" stroke="#EF4444" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      );
    case 'police':
      return (
        <g>
          {/* Police peaked cap + gold star badge */}
          <path d="M-21 -34 Q0 -48 21 -34 L18 -25 L-18 -25 Z" fill="#1E3A8A" />
          <rect x="-22" y="-26" width="44" height="5" rx="2" fill="#0F172A" />
          <circle cx="0" cy="-35" r="4" fill="#FACC15" />
          <polygon points="14,15 16,20 21,20 17,23 18,28 14,25 10,28 11,23 7,20 12,20" fill="#FACC15" />
        </g>
      );
    case 'teacher':
      return (
        <g>
          {/* Glasses + pointer & open book */}
          <circle cx="-8" cy="-12" r="5.5" fill="none" stroke="#1E293B" strokeWidth="2" />
          <circle cx="8" cy="-12" r="5.5" fill="none" stroke="#1E293B" strokeWidth="2" />
          <line x1="-2.5" y1="-12" x2="2.5" y2="-12" stroke="#1E293B" strokeWidth="2" />
          <rect x="22" y="12" width="18" height="22" rx="3" fill="#0284C7" stroke="#0369A1" strokeWidth="1.5" />
          <line x1="31" y1="13" x2="31" y2="33" stroke="#FFFFFF" strokeWidth="1.5" />
          <line x1="-24" y1="24" x2="-38" y2="-4" stroke="#92400E" strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case 'farmer':
      return (
        <g>
          {/* Turban / sun hat + golden wheat sheaf */}
          <ellipse cx="0" cy="-32" rx="26" ry="7" fill="#F59E0B" />
          <path d="M-16 -32 Q0 -48 16 -32 Z" fill="#D97706" />
          <g transform="translate(28, 12)">
            <line x1="0" y1="26" x2="0" y2="-12" stroke="#65A30D" strokeWidth="3" />
            <ellipse cx="-4" cy="-6" rx="3.5" ry="7" fill="#FACC15" transform="rotate(-20 -4 -6)" />
            <ellipse cx="4" cy="-2" rx="3.5" ry="7" fill="#F59E0B" transform="rotate(20 4 -2)" />
            <ellipse cx="0" cy="-14" rx="3.5" ry="7" fill="#FACC15" />
          </g>
        </g>
      );
    case 'singer':
      return (
        <g>
          {/* Microphone + musical notes */}
          <line x1="25" y1="36" x2="25" y2="8" stroke="#334155" strokeWidth="3" strokeLinecap="round" />
          <circle cx="25" cy="4" r="7" fill="#64748B" stroke="#1E293B" strokeWidth="1.5" />
          <path d="M-32 -18 V-32 L-22 -35 V-21" fill="none" stroke="#EC4899" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="-35" cy="-17" r="3.5" fill="#EC4899" />
          <circle cx="-25" cy="-20" r="3.5" fill="#8B5CF6" />
        </g>
      );
    case 'writer':
      return (
        <g>
          {/* Feather quill + scroll/notebook */}
          <rect x="-38" y="8" width="20" height="24" rx="3" fill="#FEF9C3" stroke="#CA8A04" strokeWidth="1.5" />
          <line x1="-34" y1="15" x2="-22" y2="15" stroke="#94A3B8" strokeWidth="1.5" />
          <line x1="-34" y1="21" x2="-22" y2="21" stroke="#94A3B8" strokeWidth="1.5" />
          <path d="M24 22 L38 -10 Q42 -14 34 -4 L24 22 Z" fill="#0284C7" stroke="#0369A1" strokeWidth="1.5" />
        </g>
      );
    case 'helper':
      return (
        <g>
          {/* Serving tray with warm cup */}
          <rect x="16" y="20" width="28" height="4" rx="2" fill="#94A3B8" />
          <rect x="24" y="8" width="12" height="12" rx="2" fill="#F59E0B" />
          <path d="M36 11 Q41 11 41 14 Q41 17 36 17" fill="none" stroke="#F59E0B" strokeWidth="2" />
        </g>
      );
    case 'king':
      return (
        <g>
          {/* Golden jewelled crown */}
          <path d="M-20 -31 L-16 -49 L-6 -37 L0 -53 L6 -37 L16 -49 L20 -31 Z" fill="#FACC15" stroke="#B45309" strokeWidth="1.8" />
          <circle cx="0" cy="-38" r="3.5" fill="#EF4444" />
          <circle cx="-11" cy="-36" r="2.5" fill="#0284C7" />
          <circle cx="11" cy="-36" r="2.5" fill="#10B981" />
        </g>
      );
    case 'soldier':
      return (
        <g>
          {/* Helmet + shield */}
          <path d="M-22 -24 Q0 -48 22 -24 Z" fill="#365314" stroke="#1A2E05" strokeWidth="1.6" />
          <path d="M20 8 L38 12 L36 30 Q29 38 20 30 Z" fill="#D97706" stroke="#78350F" strokeWidth="2" />
          <circle cx="29" cy="21" r="4" fill="#FEF08A" />
        </g>
      );
    case 'driver':
      return (
        <g>
          {/* Steering wheel + cap */}
          <path d="M-19 -31 Q0 -43 19 -31 Z" fill="#1D4ED8" />
          <rect x="-22" y="-31" width="38" height="4" rx="2" fill="#1E3A8A" />
          <circle cx="28" cy="20" r="13" fill="none" stroke="#1E293B" strokeWidth="4" />
          <circle cx="28" cy="20" r="3.5" fill="#334155" />
          <line x1="16" y1="20" x2="40" y2="20" stroke="#1E293B" strokeWidth="2.5" />
          <line x1="28" y1="20" x2="28" y2="33" stroke="#1E293B" strokeWidth="2.5" />
        </g>
      );
    case 'painter':
      return (
        <g>
          {/* Artist beret + colorful palette + brush */}
          <ellipse cx="-2" cy="-34" rx="22" ry="8" fill="#DB2777" transform="rotate(-10 -2 -34)" />
          <ellipse cx="29" cy="20" rx="14" ry="11" fill="#FDE68A" stroke="#B45309" strokeWidth="1.5" />
          <circle cx="24" cy="16" r="3" fill="#EF4444" />
          <circle cx="33" cy="15" r="3" fill="#3B82F6" />
          <circle cx="35" cy="23" r="3" fill="#22C55E" />
          <circle cx="25" cy="25" r="2.8" fill="#A855F7" />
        </g>
      );
    case 'chef':
      return (
        <g>
          {/* Tall white chef toque + ladle */}
          <circle cx="-10" cy="-42" r="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.4" />
          <circle cx="0" cy="-46" r="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.4" />
          <circle cx="10" cy="-42" r="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.4" />
          <rect x="-17" y="-38" width="34" height="10" rx="2" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.4" />
          <line x1="28" y1="36" x2="28" y2="6" stroke="#94A3B8" strokeWidth="3.5" strokeLinecap="round" />
          <ellipse cx="28" cy="5" rx="7" ry="4" fill="#64748B" />
        </g>
      );
    case 'carpenter':
      return (
        <g>
          {/* Hammer + wooden plank */}
          <line x1="26" y1="34" x2="26" y2="8" stroke="#92400E" strokeWidth="4" strokeLinecap="round" />
          <rect x="17" y="2" width="18" height="8" rx="2" fill="#64748B" />
          <rect x="-38" y="20" width="22" height="10" rx="2" fill="#D97706" />
        </g>
      );
    case 'sculptor':
      return (
        <g>
          {/* Chisel + carved lotus stone */}
          <rect x="20" y="10" width="20" height="24" rx="4" fill="#CBD5E1" stroke="#64748B" strokeWidth="1.5" />
          <circle cx="30" cy="22" r="6" fill="#94A3B8" />
          <line x1="-22" y1="24" x2="-36" y2="8" stroke="#475569" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      );
    case 'barber':
      return (
        <g>
          {/* Scissors + comb */}
          <circle cx="23" cy="26" r="4.5" fill="none" stroke="#EF4444" strokeWidth="2.5" />
          <circle cx="33" cy="26" r="4.5" fill="none" stroke="#EF4444" strokeWidth="2.5" />
          <line x1="25" y1="22" x2="34" y2="6" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="31" y1="22" x2="22" y2="6" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      );
    case 'potter':
      return (
        <g>
          {/* Terracotta clay pot */}
          <ellipse cx="29" cy="22" rx="13" ry="12" fill="#C2410C" stroke="#7C2D12" strokeWidth="1.5" />
          <rect x="22" y="7" width="14" height="5" rx="2" fill="#EA580C" />
          <path d="M18 22 Q29 27 40 22" fill="none" stroke="#FED7AA" strokeWidth="2" />
        </g>
      );
    case 'tailor':
      return (
        <g>
          {/* Measuring tape around neck + spool */}
          <path d="M-12 6 L-14 34 M12 6 L14 34" stroke="#FACC15" strokeWidth="4.5" strokeLinecap="round" />
          <rect x="22" y="14" width="14" height="18" rx="3" fill="#EC4899" stroke="#9D174D" strokeWidth="1.5" />
        </g>
      );
    case 'scientist':
      return (
        <g>
          {/* Lab goggles + bubbling green flask */}
          <rect x="-16" y="-17" width="32" height="10" rx="4" fill="#BAE6FD" fillOpacity="0.65" stroke="#0284C7" strokeWidth="2" />
          <path d="M24 8 L32 8 L38 30 L18 30 Z" fill="#10B981" stroke="#047857" strokeWidth="1.8" />
          <circle cx="28" cy="2" r="2.5" fill="#34D399" />
          <circle cx="32" cy="-3" r="2" fill="#6EE7B7" />
        </g>
      );
    case 'player':
      return (
        <g>
          {/* Headband + soccer/cricket ball */}
          <rect x="-20" y="-26" width="40" height="5" rx="2" fill={accent} />
          <circle cx="29" cy="22" r="12" fill="#FFFFFF" stroke="#1E293B" strokeWidth="2" />
          <polygon points="29,15 34,19 32,25 26,25 24,19" fill="#1E293B" />
        </g>
      );
    case 'boatman':
      return (
        <g>
          {/* Wooden oar + water ripple */}
          <line x1="26" y1="-10" x2="26" y2="34" stroke="#92400E" strokeWidth="3.5" strokeLinecap="round" />
          <ellipse cx="26" cy="30" rx="6" ry="10" fill="#B45309" />
          <path d="M-36 36 Q-26 30 -16 36 Q-6 42 4 36" fill="none" stroke="#0284C7" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      );
    case 'gardener':
      return (
        <g>
          {/* Watering can + pink flower */}
          <rect x="18" y="14" width="18" height="16" rx="4" fill="#10B981" stroke="#047857" strokeWidth="1.5" />
          <line x1="36" y1="20" x2="45" y2="12" stroke="#059669" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="-28" cy="14" r="6" fill="#F472B6" />
          <circle cx="-28" cy="14" r="2.5" fill="#FACC15" />
          <line x1="-28" y1="20" x2="-28" y2="34" stroke="#16A34A" strokeWidth="2.5" />
        </g>
      );
    case 'merchant':
      return (
        <g>
          {/* Balance scale */}
          <line x1="28" y1="2" x2="28" y2="34" stroke="#B45309" strokeWidth="3" />
          <line x1="16" y1="8" x2="40" y2="8" stroke="#B45309" strokeWidth="2.5" />
          <path d="M12 20 Q16 26 20 20 Z" fill="#FACC15" />
          <path d="M36 20 Q40 26 44 20 Z" fill="#FACC15" />
        </g>
      );
    case 'fisherman':
      return (
        <g>
          {/* Fishing rod + little blue fish */}
          <path d="M22 34 Q34 10 42 -8" fill="none" stroke="#92400E" strokeWidth="3" strokeLinecap="round" />
          <line x1="42" y1="-8" x2="42" y2="18" stroke="#64748B" strokeWidth="1.2" />
          <ellipse cx="42" cy="22" rx="7" ry="4" fill="#0EA5E9" />
        </g>
      );
    case 'flute':
      return (
        <g>
          {/* Bamboo flute */}
          <line x1="-8" y1="4" x2="40" y2="-4" stroke="#D97706" strokeWidth="5.5" strokeLinecap="round" />
          <circle cx="14" cy="0" r="1.4" fill="#78350F" />
          <circle cx="22" cy="-1.3" r="1.4" fill="#78350F" />
          <circle cx="30" cy="-2.6" r="1.4" fill="#78350F" />
        </g>
      );
    case 'dancer':
      return (
        <g>
          {/* Bharatanatyam floral headpiece + mudra arms */}
          <path d="M-20 -26 Q0 -44 20 -26" fill="none" stroke="#FACC15" strokeWidth="4" />
          <circle cx="0" cy="-37" r="5" fill="#FACC15" />
          <circle cx="-18" cy="-22" r="4" fill="#FFFFFF" />
          <circle cx="18" cy="-22" r="4" fill="#FFFFFF" />
        </g>
      );
    case 'mother':
      return (
        <g>
          {/* Warm heart emblem + lotus */}
          <path
            d="M28 16 C28 11 21 11 21 16 C21 22 28 27 28 27 C28 27 35 22 35 16 C35 11 28 11 28 16 Z"
            fill="#F43F5E"
          />
        </g>
      );
    case 'student':
      return (
        <g>
          {/* School backpack strap + notebook */}
          <rect x="20" y="12" width="18" height="22" rx="3" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.6" />
          <line x1="25" y1="18" x2="33" y2="18" stroke="#92400E" strokeWidth="1.8" />
          <line x1="25" y1="24" x2="33" y2="24" stroke="#92400E" strokeWidth="1.8" />
        </g>
      );
    case 'grandmother':
      return (
        <g>
          {/* Round glasses + hair bun */}
          <circle cx="0" cy="-35" r="8" fill="#CBD5E1" />
          <circle cx="-8" cy="-12" r="5.5" fill="none" stroke="#475569" strokeWidth="2" />
          <circle cx="8" cy="-12" r="5.5" fill="none" stroke="#475569" strokeWidth="2" />
          <line x1="-2.5" y1="-12" x2="2.5" y2="-12" stroke="#475569" strokeWidth="2" />
        </g>
      );
    case 'veena':
      return (
        <g>
          {/* Classical Indian Veena */}
          <circle cx="28" cy="26" r="11" fill="#B45309" stroke="#78350F" strokeWidth="1.6" />
          <line x1="28" y1="18" x2="38" y2="-14" stroke="#D97706" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="38" cy="-14" r="4" fill="#FACC15" />
        </g>
      );
    case 'actress':
      return (
        <g>
          {/* Star spotlight crown + drama ribbon */}
          <polygon points="30,6 32.5,12 39,12 34,16 36,22 30,18.5 24,22 26,16 21,12 27.5,12" fill="#FACC15" />
        </g>
      );
    default:
      return null;
  }
}

function renderCharacterSprite(style: CharacterStyle, scale = 1, x = 0, y = 0) {
  const headR = style.isChild ? 18 : 20;
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Soft shadow */}
      <ellipse cx="0" cy="46" rx="28" ry="7" fill="#0F172A" opacity="0.14" />

      {/* Hair back for females */}
      {style.isFemale && (
        <g>
          <path d="M-23 -12 Q-26 16 -14 26 L14 26 Q26 16 23 -12 Z" fill={style.hair} />
          {style.isChild && (
            <>
              <circle cx="-22" cy="-20" r="6" fill={style.accent} />
              <circle cx="22" cy="-20" r="6" fill={style.accent} />
            </>
          )}
        </g>
      )}

      {/* Body / Torso (Kurta or Saree/Dress) */}
      <path d="M-24 44 L-19 10 Q0 4 19 10 L24 44 Z" fill={style.shirt} stroke="#0F172A" strokeOpacity="0.12" strokeWidth="1.5" />
      {/* Traditional accent sash / collar */}
      {style.isFemale ? (
        <path d="M-18 12 L16 42 L22 42 L-10 10 Z" fill={style.accent} opacity="0.88" />
      ) : (
        <path d="M-7 8 L0 18 L7 8 Z" fill={style.accent} />
      )}

      {/* Neck & Head */}
      <rect x="-6" y="-2" width="12" height="10" rx="4" fill={style.skin} />
      <circle cx="0" cy="-14" r={headR} fill={style.skin} stroke="#9A5B36" strokeOpacity="0.2" strokeWidth="1.2" />

      {/* Top Hair */}
      <path
        d={`M-${headR} -16 Q-${headR - 2} -${headR + 18} 0 -${headR + 16} Q${headR - 2} -${headR + 18} ${headR} -16 Q8 -24 -8 -24 Z`}
        fill={style.hair}
      />

      {/* Friendly face */}
      <circle cx="-7" cy="-13" r="2.6" fill="#0F172A" />
      <circle cx="7" cy="-13" r="2.6" fill="#0F172A" />
      <circle cx="-6.2" cy="-13.9" r="0.9" fill="#FFFFFF" />
      <circle cx="7.8" cy="-13.9" r="0.9" fill="#FFFFFF" />
      {/* Rosy cheeks */}
      <circle cx="-12" cy="-8" r="3" fill="#FB7185" opacity="0.32" />
      <circle cx="12" cy="-8" r="3" fill="#FB7185" opacity="0.32" />
      {/* Bindi for adult female */}
      {style.isFemale && !style.isChild && <circle cx="0" cy="-19" r="2.2" fill="#E11D48" />}
      {/* Happy smile */}
      <path d="M-6 -6 Q0 -1 6 -6" fill="none" stroke="#7C2D12" strokeWidth="2.2" strokeLinecap="round" />

      {/* Role-defining visual prop */}
      {renderCharacterProp(style.prop, style.accent)}
    </g>
  );
}

function renderNeuterObjectSprite(subjectId: string, scale = 1, x = 0, y = 0) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="44" rx="30" ry="7" fill="#0F172A" opacity="0.14" />
      {(() => {
        switch (subjectId) {
          case 'obj-pustakam':
            return (
              <g>
                <path d="M-36 -8 Q-18 -18 0 -6 Q18 -18 36 -8 L36 30 Q18 20 0 32 Q-18 20 -36 30 Z" fill="#FFFFFF" stroke="#0284C7" strokeWidth="3.5" />
                <line x1="0" y1="-6" x2="0" y2="32" stroke="#0284C7" strokeWidth="2.5" />
                <line x1="-28" y1="4" x2="-8" y2="4" stroke="#94A3B8" strokeWidth="2" />
                <line x1="-28" y1="12" x2="-8" y2="12" stroke="#94A3B8" strokeWidth="2" />
                <line x1="8" y1="4" x2="28" y2="4" stroke="#94A3B8" strokeWidth="2" />
                <line x1="8" y1="12" x2="28" y2="12" stroke="#94A3B8" strokeWidth="2" />
              </g>
            );
          case 'obj-phalam':
            return (
              <g>
                {/* Juicy golden mango & red apple */}
                <path d="M-8 -20 C18 -26 30 0 18 24 C6 38 -20 34 -24 14 C-28 -4 -20 -18 -8 -20 Z" fill="#F59E0B" stroke="#D97706" strokeWidth="2.2" />
                <ellipse cx="-6" cy="-4" rx="7" ry="12" fill="#FEF08A" opacity="0.45" transform="rotate(-15 -6 -4)" />
                <path d="M0 -22 Q4 -34 12 -32" fill="none" stroke="#78350F" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M4 -26 Q22 -36 26 -20 Q12 -18 4 -26 Z" fill="#22C55E" />
              </g>
            );
          case 'obj-pushpam':
            return (
              <g>
                {[0, 60, 120, 180, 240, 300].map((deg) => (
                  <ellipse
                    key={deg}
                    cx="0"
                    cy="-18"
                    rx="11"
                    ry="18"
                    fill="#F43F5E"
                    stroke="#BE123C"
                    strokeWidth="1.5"
                    transform={`rotate(${deg} 0 4)`}
                  />
                ))}
                <circle cx="0" cy="4" r="12" fill="#FACC15" stroke="#CA8A04" strokeWidth="2" />
              </g>
            );
          case 'obj-griham':
            return (
              <g>
                <rect x="-32" y="-2" width="64" height="42" rx="4" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" />
                <polygon points="-40,0 0,-34 40,0" fill="#EA580C" stroke="#9A3412" strokeWidth="2" />
                <rect x="-10" y="14" width="20" height="26" rx="3" fill="#92400E" />
                <rect x="-25" y="8" width="11" height="11" rx="2" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.5" />
                <rect x="14" y="8" width="11" height="11" rx="2" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.5" />
              </g>
            );
          case 'obj-vahanam':
            return (
              <g>
                <path d="M-36 10 L-26 -12 L20 -12 L34 10 Z" fill="#38BDF8" stroke="#0369A1" strokeWidth="2" />
                <rect x="-42" y="8" width="84" height="22" rx="8" fill="#EF4444" stroke="#B91C1C" strokeWidth="2" />
                <circle cx="-24" cy="30" r="10" fill="#1E293B" />
                <circle cx="-24" cy="30" r="4" fill="#CBD5E1" />
                <circle cx="24" cy="30" r="10" fill="#1E293B" />
                <circle cx="24" cy="30" r="4" fill="#CBD5E1" />
              </g>
            );
          case 'obj-kandukam':
            return (
              <g>
                <circle cx="0" cy="8" r="28" fill="#FACC15" stroke="#CA8A04" strokeWidth="2.5" />
                <path d="M-24 -6 Q0 14 24 -6" fill="none" stroke="#EF4444" strokeWidth="6" />
                <path d="M-24 22 Q0 2 24 22" fill="none" stroke="#3B82F6" strokeWidth="6" />
                <circle cx="-9" cy="-4" r="5" fill="#FFFFFF" opacity="0.5" />
              </g>
            );
          case 'obj-kamalam':
            return (
              <g>
                <ellipse cx="0" cy="32" rx="36" ry="9" fill="#22C55E" />
                <path d="M0 -24 Q14 0 0 26 Q-14 0 0 -24 Z" fill="#F472B6" stroke="#DB2777" strokeWidth="1.5" />
                <path d="M-18 -14 Q-4 4 -6 26 Q-28 10 -18 -14 Z" fill="#F9A8D4" stroke="#DB2777" strokeWidth="1.5" />
                <path d="M18 -14 Q4 4 6 26 Q28 10 18 -14 Z" fill="#F9A8D4" stroke="#DB2777" strokeWidth="1.5" />
                <path d="M-30 2 Q-14 14 -12 28 Q-34 22 -30 2 Z" fill="#EC4899" />
                <path d="M30 2 Q14 14 12 28 Q34 22 30 2 Z" fill="#EC4899" />
              </g>
            );
          case 'obj-patram':
            return (
              <g>
                <path d="M-28 24 C-32 -16 4 -34 32 -22 C30 14 4 36 -28 24 Z" fill="#22C55E" stroke="#15803D" strokeWidth="2.5" />
                <path d="M-32 28 L24 -16" stroke="#DCFCE7" strokeWidth="2.5" strokeLinecap="round" />
                <line x1="-8" y1="10" x2="-14" y2="-4" stroke="#DCFCE7" strokeWidth="2" />
                <line x1="6" y1="-2" x2="18" y2="4" stroke="#DCFCE7" strokeWidth="2" />
              </g>
            );
          case 'obj-mandiram':
            return (
              <g>
                <rect x="-32" y="32" width="64" height="8" rx="2" fill="#D97706" />
                <rect x="-24" y="4" width="48" height="28" fill="#FDE68A" stroke="#B45309" strokeWidth="2" />
                <path d="M-28 4 L0 -32 L28 4 Z" fill="#F97316" stroke="#C2410C" strokeWidth="2" />
                <line x1="0" y1="-32" x2="0" y2="-44" stroke="#B45309" strokeWidth="2.5" />
                <polygon points="0,-44 16,-39 0,-34" fill="#EF4444" />
                <path d="M-9 32 L-9 16 Q0 8 9 16 L9 32 Z" fill="#92400E" />
              </g>
            );
          case 'obj-udyanam':
            return (
              <g>
                <rect x="-36" y="18" width="72" height="22" rx="10" fill="#4ADE80" />
                <rect x="-24" y="-6" width="8" height="28" fill="#92400E" />
                <circle cx="-20" cy="-14" r="16" fill="#16A34A" />
                <rect x="16" y="0" width="7" height="22" fill="#92400E" />
                <circle cx="19" cy="-8" r="13" fill="#22C55E" />
                <circle cx="-4" cy="24" r="4" fill="#F43F5E" />
                <circle cx="8" cy="26" r="4" fill="#FACC15" />
                <circle cx="24" cy="24" r="4" fill="#EC4899" />
              </g>
            );
          case 'obj-vimanam':
            return (
              <g transform="rotate(-12 0 6)">
                <ellipse cx="0" cy="6" rx="36" ry="10" fill="#F8FAFC" stroke="#0284C7" strokeWidth="2.2" />
                <polygon points="-4,0 -18,-26 4,-2" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.5" />
                <polygon points="-2,12 -16,32 8,14" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.5" />
                <polygon points="-34,2 -42,-12 -24,0" fill="#0284C7" />
                <circle cx="14" cy="5" r="2.5" fill="#0284C7" />
                <circle cx="4" cy="5" r="2.5" fill="#0284C7" />
                <circle cx="-6" cy="5" r="2.5" fill="#0284C7" />
              </g>
            );
          case 'obj-chhatram':
            return (
              <g>
                <path d="M-36 6 Q0 -34 36 6 Z" fill="#EC4899" stroke="#BE185D" strokeWidth="2" />
                <path d="M-14 6 Q0 -30 14 6 Z" fill="#FACC15" />
                <line x1="0" y1="6" x2="0" y2="34" stroke="#475569" strokeWidth="3.5" />
                <path d="M0 34 Q0 42 10 40" fill="none" stroke="#475569" strokeWidth="3.5" strokeLinecap="round" />
              </g>
            );
          case 'obj-chakram':
            return (
              <g>
                <circle cx="0" cy="8" r="28" fill="none" stroke="#B45309" strokeWidth="7" />
                <circle cx="0" cy="8" r="7" fill="#F59E0B" />
                {[0, 45, 90, 135].map((deg) => (
                  <line
                    key={deg}
                    x1="0"
                    y1="-18"
                    x2="0"
                    y2="34"
                    stroke="#D97706"
                    strokeWidth="3"
                    transform={`rotate(${deg} 0 8)`}
                  />
                ))}
              </g>
            );
          case 'obj-bhojanam':
            return (
              <g>
                <ellipse cx="0" cy="14" rx="36" ry="22" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="2.5" />
                <circle cx="-14" cy="10" r="8" fill="#FACC15" />
                <circle cx="12" cy="8" r="7" fill="#EA580C" />
                <circle cx="0" cy="22" r="8" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
                <circle cx="16" cy="22" r="5" fill="#22C55E" />
              </g>
            );
          case 'obj-jalam':
            return (
              <g>
                <path d="M0 -26 C18 -2 26 10 26 20 C26 32 14 38 0 38 C-14 38 -26 32 -26 20 C-26 10 -18 -2 0 -26 Z" fill="#38BDF8" stroke="#0284C7" strokeWidth="2.5" />
                <path d="M-10 14 Q-12 24 -4 28" fill="none" stroke="#E0F2FE" strokeWidth="3.5" strokeLinecap="round" />
              </g>
            );
          case 'obj-vastram':
            return (
              <g>
                <rect x="-32" y="-12" width="64" height="44" rx="6" fill="#A855F7" stroke="#6B21A8" strokeWidth="2.2" />
                <line x1="-32" y1="20" x2="32" y2="20" stroke="#FACC15" strokeWidth="5" />
                <line x1="-32" y1="27" x2="32" y2="27" stroke="#FDE047" strokeWidth="2" />
              </g>
            );
          case 'obj-vyajanam':
            return (
              <g>
                {[0, 120, 240].map((deg) => (
                  <ellipse
                    key={deg}
                    cx="0"
                    cy="-16"
                    rx="9"
                    ry="18"
                    fill="#0EA5E9"
                    stroke="#0369A1"
                    strokeWidth="1.5"
                    transform={`rotate(${deg} 0 4)`}
                  />
                ))}
                <circle cx="0" cy="4" r="8" fill="#FACC15" stroke="#B45309" strokeWidth="2" />
                <rect x="-4" y="26" width="8" height="14" fill="#64748B" />
                <rect x="-18" y="36" width="36" height="6" rx="3" fill="#334155" />
              </g>
            );
          case 'obj-asanam':
            return (
              <g>
                <rect x="-22" y="-26" width="44" height="32" rx="5" fill="#D97706" stroke="#92400E" strokeWidth="2" />
                <rect x="-26" y="6" width="52" height="10" rx="3" fill="#B45309" />
                <rect x="-22" y="16" width="7" height="24" rx="2" fill="#78350F" />
                <rect x="15" y="16" width="7" height="24" rx="2" fill="#78350F" />
              </g>
            );
          case 'obj-upanetram':
            return (
              <g>
                <circle cx="-18" cy="10" r="15" fill="#E0F2FE" stroke="#1E293B" strokeWidth="4" />
                <circle cx="18" cy="10" r="15" fill="#E0F2FE" stroke="#1E293B" strokeWidth="4" />
                <path d="M-3 10 Q0 4 3 10" fill="none" stroke="#1E293B" strokeWidth="4" />
                <line x1="-33" y1="8" x2="-40" y2="-4" stroke="#1E293B" strokeWidth="3.5" strokeLinecap="round" />
                <line x1="33" y1="8" x2="40" y2="-4" stroke="#1E293B" strokeWidth="3.5" strokeLinecap="round" />
              </g>
            );
          case 'obj-chitram':
            return (
              <g>
                <rect x="-34" y="-22" width="68" height="54" rx="5" fill="#FEF3C7" stroke="#B45309" strokeWidth="5" />
                <circle cx="14" cy="-8" r="7" fill="#FACC15" />
                <polygon points="-28,26 -6,-2 14,26" fill="#22C55E" />
                <polygon points="-2,26 16,4 28,26" fill="#16A34A" />
              </g>
            );
          case 'obj-sanganakam':
            return (
              <g>
                <rect x="-32" y="-22" width="64" height="42" rx="5" fill="#1E293B" stroke="#475569" strokeWidth="2" />
                <rect x="-26" y="-16" width="52" height="30" rx="2" fill="#38BDF8" />
                <polygon points="-40,22 40,22 34,34 -34,34" fill="#94A3B8" stroke="#64748B" strokeWidth="1.5" />
              </g>
            );
          case 'obj-dvaram':
            return (
              <g>
                <rect x="-24" y="-26" width="48" height="66" rx="4" fill="#B45309" stroke="#78350F" strokeWidth="3" />
                <rect x="-16" y="-18" width="32" height="22" rx="2" fill="#D97706" />
                <rect x="-16" y="10" width="32" height="22" rx="2" fill="#D97706" />
                <circle cx="14" cy="8" r="3.5" fill="#FACC15" />
              </g>
            );
          case 'obj-patram-vessel':
            return (
              <g>
                <path d="M-34 0 Q-30 34 0 34 Q30 34 34 0 Z" fill="#F59E0B" stroke="#B45309" strokeWidth="2.5" />
                <ellipse cx="0" cy="0" rx="34" ry="8" fill="#FDE68A" stroke="#B45309" strokeWidth="2" />
              </g>
            );
          case 'obj-kridanakam':
            return (
              <g>
                {/* Colorful toy locomotive / stacking blocks */}
                <rect x="-32" y="4" width="64" height="24" rx="5" fill="#EF4444" stroke="#B91C1C" strokeWidth="2" />
                <rect x="-24" y="-16" width="24" height="20" rx="3" fill="#3B82F6" />
                <rect x="8" y="-10" width="12" height="14" rx="2" fill="#FACC15" />
                <circle cx="-18" cy="30" r="8" fill="#1E293B" />
                <circle cx="18" cy="30" r="8" fill="#1E293B" />
              </g>
            );
          case 'obj-kankanam':
          default:
            return (
              <g>
                <circle cx="0" cy="8" r="24" fill="none" stroke="#F59E0B" strokeWidth="10" />
                <circle cx="0" cy="8" r="24" fill="none" stroke="#FEF08A" strokeWidth="2.5" strokeDasharray="6 6" />
                <circle cx="0" cy="-16" r="5" fill="#E11D48" />
              </g>
            );
        }
      })()}
    </g>
  );
}

function renderSubject(subjectId: string | undefined, scale: number, x: number, y: number) {
  if (!subjectId) return null;
  if (subjectId.startsWith('obj-')) {
    return renderNeuterObjectSprite(subjectId, scale, x, y);
  }
  const style = CHARACTER_STYLES[subjectId] ?? CHARACTER_STYLES['male-balakah'];
  return renderCharacterSprite(style, scale, x, y);
}

/**
 * Foreground pointing child silhouette/character used in DISTANT scenes (सः / सा / तत्)
 * pointing distinctly with outstretched arm(s) toward the distant subject.
 */
function renderForegroundPointer(isNearby: boolean) {
  if (isNearby) {
    // Close-up presenter standing right next to subject on the left with open welcoming hand
    return (
      <g transform="translate(106, 148) scale(1.25)">
        <ellipse cx="0" cy="52" rx="32" ry="8" fill="#0F172A" opacity="0.16" />
        {/* Torso */}
        <path d="M-24 50 L-18 10 Q0 4 18 10 L24 50 Z" fill="#0EA5E9" />
        {/* Open presenting arm reaching right beside nearby subject */}
        <path d="M16 18 L52 12" stroke="#E6A87C" strokeWidth="10" strokeLinecap="round" />
        <circle cx="55" cy="11" r="6" fill="#E6A87C" />
        {/* Head */}
        <circle cx="0" cy="-14" r="20" fill="#E6A87C" />
        <path d="M-20 -16 Q-18 -38 0 -36 Q18 -38 20 -16 Q8 -24 -8 -24 Z" fill="#1E293B" />
        <circle cx="-6" cy="-13" r="2.4" fill="#0F172A" />
        <circle cx="7" cy="-13" r="2.4" fill="#0F172A" />
        <path d="M-5 -6 Q1 -1 7 -6" fill="none" stroke="#7C2D12" strokeWidth="2.2" strokeLinecap="round" />
      </g>
    );
  }

  // Distant pointer in foreground bottom-left leaning and pointing far toward upper-right
  return (
    <g transform="translate(76, 178) scale(1.12)">
      <ellipse cx="0" cy="48" rx="34" ry="8" fill="#0F172A" opacity="0.2" />
      {/* Outstretched pointing arms aimed clearly at the distant subject */}
      <path d="M12 10 L66 -22" stroke="#E6A87C" strokeWidth="9" strokeLinecap="round" />
      <path d="M18 22 L62 -10" stroke="#DDA074" strokeWidth="8" strokeLinecap="round" />
      {/* Subtle dotted sightline arrow reinforcing distance (zero text!) */}
      <path
        d="M78 -28 L165 -68"
        stroke="#FFFFFF"
        strokeOpacity="0.82"
        strokeWidth="3"
        strokeDasharray="6 7"
        strokeLinecap="round"
      />
      <polygon points="172,-71 159,-72 165,-60" fill="#FFFFFF" opacity="0.9" />
      {/* Back/side torso of pointing child */}
      <path d="M-24 48 L-18 6 Q0 0 18 8 L24 48 Z" fill="#F97316" />
      <circle cx="0" cy="-16" r="19" fill="#E6A87C" />
      <path d="M-20 -18 Q-18 -38 0 -36 Q18 -38 20 -14 Q4 -12 -14 -12 Z" fill="#1E293B" />
      <circle cx="9" cy="-16" r="2.3" fill="#0F172A" />
    </g>
  );
}

/**
 * Dialogue scene composer for Topic 1 (मम नाम / भवतः / भवत्याः).
 * Clearly shows speaker, addressee gender, and golden focus indicator with ZERO embedded text!
 */
function renderDialogueScene(media: AbhyasaMediaRef) {
  const setting = media.settingId ?? 'courtyard';
  const variant = media.characterVariant ?? 0;
  const palA = DIALOGUE_PALETTES[variant % DIALOGUE_PALETTES.length];
  const palB = DIALOGUE_PALETTES[(variant + 3) % DIALOGUE_PALETTES.length];

  const speakerRole = media.speakerRole ?? 'boy';
  const addresseeRole = media.addresseeRole;
  const pose = media.dialoguePose ?? 'self-intro';

  const speakerStyle: CharacterStyle = {
    shirt: palA.shirt,
    accent: palA.accent,
    hair: '#1E293B',
    skin: '#E6A87C',
    prop: 'none',
    isFemale: speakerRole === 'girl',
    isChild: true,
  };

  if (pose === 'self-intro' || !addresseeRole) {
    return (
      <g>
        {renderBackdrop(setting, true)}
        {/* Golden spotlight halo around the self-introducing child */}
        <circle cx="200" cy="126" r="76" fill="#FEF08A" opacity="0.45" />
        <circle cx="200" cy="126" r="62" fill="#FFFFFF" opacity="0.5" />
        {/* Waving hand */}
        <path d="M232 142 L262 108" stroke="#E6A87C" strokeWidth="10" strokeLinecap="round" />
        <circle cx="265" cy="104" r="7" fill="#E6A87C" />
        {/* Speech sound-wave arcs (no text) */}
        <path d="M242 74 Q256 84 242 96" fill="none" stroke="#0284C7" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M254 66 Q274 84 254 104" fill="none" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
        {renderCharacterSprite(speakerStyle, 1.48, 200, 146)}
      </g>
    );
  }

  const addresseeStyle: CharacterStyle = {
    shirt: palB.shirt,
    accent: palB.accent,
    hair: '#1E293B',
    skin: '#DDA074',
    prop: 'none',
    isFemale: addresseeRole === 'girl',
    isChild: true,
  };

  const isAsking = pose === 'ask-male' || pose === 'ask-female';

  return (
    <g>
      {renderBackdrop(setting, true)}
      {/* Focus halo: highlights the addressee when asking (भवतः/भवत्याः), or highlights the replying speaker */}
      <circle
        cx={isAsking ? 286 : 116}
        cy="128"
        r="66"
        fill={isAsking ? (addresseeRole === 'girl' ? '#FBCFE8' : '#BAE6FD') : '#FEF08A'}
        opacity="0.55"
      />

      {/* Left character (Speaker) */}
      {renderCharacterSprite(speakerStyle, 1.24, 114, 148)}

      {/* Right character (Addressee) */}
      {renderCharacterSprite(addresseeStyle, 1.24, 286, 148)}

      {/* Visual gesture & conversation arc between them (zero text!) */}
      {isAsking ? (
        <g>
          {/* Left child gesturing politely toward Right child */}
          <path d="M142 156 L186 144" stroke="#E6A87C" strokeWidth="8" strokeLinecap="round" />
          {/* Curved conversation arrow with question-spark dot */}
          <path
            d="M156 98 Q200 72 242 98"
            fill="none"
            stroke={addresseeRole === 'girl' ? '#DB2777' : '#0284C7'}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray="6 6"
          />
          <polygon
            points="248,101 236,102 243,91"
            fill={addresseeRole === 'girl' ? '#DB2777' : '#0284C7'}
          />
        </g>
      ) : (
        <g>
          {/* Replying speech waves from left speaker back to friend */}
          <path d="M154 92 Q170 104 154 116" fill="none" stroke="#10B981" strokeWidth="3.8" strokeLinecap="round" />
          <path d="M166 84 Q188 104 166 124" fill="none" stroke="#34D399" strokeWidth="3.2" strokeLinecap="round" />
        </g>
      )}
    </g>
  );
}

/**
 * High-craft, colourful 3D-shaded layered SVG visual renderer for Abhyāsa questions and answer cards.
 * Guarantees crisp distant vs. nearby spatial distinction, distinct subject portraits, and zero text in images.
 */
export const AbhyasaVisualScene: React.FC<AbhyasaVisualSceneProps> = ({
  media,
  compact = false,
  className = '',
}) => {
  const mode = media.spatialMode ?? 'portrait';

  if (mode === 'letter-card') {
    const theme = LETTER_TILE_THEMES[(media.characterVariant ?? 0) % LETTER_TILE_THEMES.length];
    return (
      <div
        role="img"
        aria-label={media.alt}
        className={`relative w-full h-full flex items-center justify-center overflow-hidden select-none ${className}`}
        style={{
          background: `radial-gradient(circle at 30% 25%, ${theme.bg1}, ${theme.bg2})`,
        }}
      >
        <div
          className={`flex items-center justify-center rounded-3xl border-[3px] shadow-md bg-white/85 backdrop-blur-xs ${
            compact ? 'w-20 h-20 sm:w-24 sm:h-24' : 'w-32 h-32 sm:w-40 sm:h-40'
          } ${media.animatedClip ? 'animate-pulse' : ''}`}
          style={{ borderColor: theme.border }}
        >
          <span
            className={`font-devanagari font-extrabold leading-none ${
              compact ? 'text-4xl sm:text-5xl' : 'text-6xl sm:text-7xl'
            }`}
            style={{ color: theme.text }}
          >
            {media.letterGlyph || 'अ'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <svg
      viewBox="0 0 400 240"
      role="img"
      aria-label={media.alt}
      className={`w-full h-full block select-none ${className}`}
      preserveAspectRatio="xMidYMid slice"
    >
      {mode === 'dialogue' && renderDialogueScene(media)}

      {mode === 'distant' && (
        <g>
          {renderBackdrop(media.settingId ?? 'garden', false)}
          {/* Soft sunlit highlight behind the distant subject so it's unmistakable even on phones */}
          <circle cx="294" cy="108" r="46" fill="#FFFFFF" opacity="0.48" />
          {/* Distant subject scaled smaller in the upper-right background */}
          {renderSubject(media.subjectId, 0.72, 294, 108)}
          {/* Foreground child in lower-left pointing clearly toward the distant subject */}
          {renderForegroundPointer(false)}
        </g>
      )}

      {mode === 'nearby' && (
        <g>
          {renderBackdrop(media.settingId ?? 'courtyard', true)}
          {/* Warm close halo around nearby subject */}
          <circle cx="272" cy="134" r="72" fill="#FFFFFF" opacity="0.58" />
          {/* Foreground child standing right next to subject presenting it */}
          {renderForegroundPointer(true)}
          {/* Large, close, immediate subject */}
          {renderSubject(media.subjectId, 1.44, 272, 138)}
        </g>
      )}

      {mode === 'portrait' && (
        <g>
          <defs>
            <radialGradient id={`port-bg-${media.subjectId || 'def'}`} cx="50%" cy="38%" r="68%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#E0F2FE" />
            </radialGradient>
          </defs>
          <rect width="400" height="240" fill={`url(#port-bg-${media.subjectId || 'def'})`} />
          <circle cx="200" cy="122" r="88" fill="#FFFFFF" opacity="0.72" />
          {renderSubject(media.subjectId, compact ? 1.82 : 1.72, 200, 132)}
        </g>
      )}
    </svg>
  );
};
