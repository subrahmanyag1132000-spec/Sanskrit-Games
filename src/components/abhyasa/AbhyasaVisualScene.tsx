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

function renderCharacterSprite(
  style: CharacterStyle,
  scale = 1,
  x = 0,
  y = 0,
  facing: 'left' | 'right' | 'center' = 'center',
) {
  const headR = style.isChild ? 18 : 20;
  const eyeShift = facing === 'right' ? 3.2 : facing === 'left' ? -3.2 : 0;
  const cheekShift = facing === 'right' ? 2.4 : facing === 'left' ? -2.4 : 0;
  const mouthShift = facing === 'right' ? 2.6 : facing === 'left' ? -2.6 : 0;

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

      {/* Friendly face with directional gaze for conversation context */}
      <circle cx={-7 + eyeShift} cy="-13" r="2.6" fill="#0F172A" />
      <circle cx={7 + eyeShift} cy="-13" r="2.6" fill="#0F172A" />
      <circle cx={-6.2 + eyeShift} cy="-13.9" r="0.9" fill="#FFFFFF" />
      <circle cx={7.8 + eyeShift} cy="-13.9" r="0.9" fill="#FFFFFF" />
      {/* Rosy cheeks */}
      <circle cx={-12 + cheekShift} cy="-8" r="3" fill="#FB7185" opacity="0.32" />
      <circle cx={12 + cheekShift} cy="-8" r="3" fill="#FB7185" opacity="0.32" />
      {/* Bindi for adult female */}
      {style.isFemale && !style.isChild && <circle cx={mouthShift * 0.5} cy="-19" r="2.2" fill="#E11D48" />}
      {/* Happy smile */}
      <path
        d={`M${-6 + mouthShift} -6 Q${mouthShift} -1 ${6 + mouthShift} -6`}
        fill="none"
        stroke="#7C2D12"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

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
          case 'obj-dipah':
            return (
              <g>
                {/* Traditional glowing clay oil lamp (दीपः) */}
                <path d="M-30 14 Q0 38 30 14 Q0 22 -30 14 Z" fill="#C2410C" stroke="#7C2D12" strokeWidth="2" />
                <ellipse cx="0" cy="14" rx="28" ry="7" fill="#EA580C" />
                <path d="M0 -24 C12 -6 14 6 0 12 C-14 6 -12 -6 0 -24 Z" fill="#FACC15" stroke="#F59E0B" strokeWidth="2" />
                <path d="M0 -12 C5 -2 6 5 0 9 C-6 5 -5 -2 0 -12 Z" fill="#FEF9C3" />
              </g>
            );
          case 'obj-chamasah':
            return (
              <g transform="rotate(-25 0 8)">
                {/* Shiny steel spoon (चमसः) */}
                <ellipse cx="0" cy="-16" rx="13" ry="18" fill="#CBD5E1" stroke="#64748B" strokeWidth="2.4" />
                <ellipse cx="-3" cy="-19" rx="5" ry="9" fill="#F8FAFC" opacity="0.7" />
                <rect x="-3.5" y="2" width="7" height="36" rx="3.5" fill="#94A3B8" stroke="#475569" strokeWidth="1.8" />
              </g>
            );
          case 'obj-syutah':
            return (
              <g>
                {/* Colorful school backpack (स्यूतः) */}
                <path d="M-12 -22 Q0 -36 12 -22" fill="none" stroke="#1D4ED8" strokeWidth="5" strokeLinecap="round" />
                <rect x="-26" y="-20" width="52" height="56" rx="14" fill="#2563EB" stroke="#1E3A8A" strokeWidth="2.4" />
                <rect x="-18" y="6" width="36" height="22" rx="6" fill="#60A5FA" stroke="#1D4ED8" strokeWidth="2" />
                <line x1="-18" y1="14" x2="18" y2="14" stroke="#FACC15" strokeWidth="3" />
              </g>
            );
          case 'obj-ghatah':
            return (
              <g>
                {/* Round terracotta water pot (घटः) */}
                <circle cx="0" cy="12" r="24" fill="#D97706" stroke="#92400E" strokeWidth="2.4" />
                <rect x="-11" y="-20" width="22" height="12" rx="3" fill="#B45309" />
                <ellipse cx="0" cy="-20" rx="14" ry="4.5" fill="#F59E0B" stroke="#92400E" strokeWidth="2" />
                <path d="M-21 12 Q0 20 21 12" fill="none" stroke="#FEF08A" strokeWidth="2.5" strokeDasharray="5 4" />
              </g>
            );
          case 'obj-darpana':
            return (
              <g>
                {/* Ornate hand mirror (दर्पणः) */}
                <ellipse cx="0" cy="-6" rx="22" ry="26" fill="#BAE6FD" stroke="#B45309" strokeWidth="5.5" />
                <line x1="-10" y1="-16" x2="6" y2="0" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" opacity="0.8" />
                <line x1="-4" y1="-22" x2="12" y2="-6" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.65" />
                <rect x="-5" y="20" width="10" height="20" rx="4" fill="#B45309" />
              </g>
            );
          case 'obj-vrkshah':
            return (
              <g>
                {/* Lush green tree (वृक्षः) */}
                <rect x="-7" y="8" width="14" height="32" rx="3" fill="#92400E" />
                <circle cx="0" cy="-12" r="24" fill="#16A34A" />
                <circle cx="-18" cy="0" r="16" fill="#22C55E" />
                <circle cx="18" cy="0" r="16" fill="#15803D" />
                <circle cx="-6" cy="-14" r="4" fill="#F97316" />
                <circle cx="10" cy="-4" r="4" fill="#F97316" />
              </g>
            );
          case 'obj-ghati':
            return (
              <g>
                {/* Round wall clock (घटी) */}
                <circle cx="0" cy="6" r="28" fill="#FFFFFF" stroke="#0284C7" strokeWidth="5.5" />
                <circle cx="0" cy="6" r="3.5" fill="#0F172A" />
                <line x1="0" y1="6" x2="0" y2="-11" stroke="#0F172A" strokeWidth="3.5" strokeLinecap="round" />
                <line x1="0" y1="6" x2="13" y2="11" stroke="#EF4444" strokeWidth="2.8" strokeLinecap="round" />
                <circle cx="0" cy="-17" r="2" fill="#64748B" />
                <circle cx="22" cy="6" r="2" fill="#64748B" />
                <circle cx="0" cy="28" r="2" fill="#64748B" />
                <circle cx="-22" cy="6" r="2" fill="#64748B" />
              </g>
            );
          case 'obj-lekhani':
            return (
              <g transform="rotate(32 0 6)">
                {/* Fountain pen (लेखनी) */}
                <rect x="-6" y="-28" width="12" height="46" rx="4" fill="#4F46E5" stroke="#312E81" strokeWidth="2" />
                <rect x="-6" y="-8" width="12" height="6" fill="#FACC15" />
                <polygon points="-6,18 6,18 0,34" fill="#FDE68A" stroke="#B45309" strokeWidth="1.5" />
                <polygon points="-2,29 2,29 0,35" fill="#1E293B" />
              </g>
            );
          case 'obj-utpithika':
            return (
              <g>
                {/* Wooden study table (उत्पीठिका) */}
                <rect x="-36" y="-8" width="72" height="12" rx="4" fill="#D97706" stroke="#92400E" strokeWidth="2.2" />
                <rect x="-30" y="4" width="8" height="34" rx="2" fill="#92400E" />
                <rect x="22" y="4" width="8" height="34" rx="2" fill="#92400E" />
                <rect x="-24" y="10" width="48" height="5" fill="#B45309" />
              </g>
            );
          case 'obj-kunchika':
            return (
              <g transform="rotate(-20 0 8)">
                {/* Golden key (कुञ्चिका) */}
                <circle cx="-18" cy="8" r="13" fill="none" stroke="#EAB308" strokeWidth="6" />
                <rect x="-6" y="4.5" width="38" height="7" rx="3" fill="#EAB308" />
                <rect x="16" y="11" width="5" height="10" rx="1.5" fill="#CA8A04" />
                <rect x="25" y="11" width="5" height="8" rx="1.5" fill="#CA8A04" />
              </g>
            );
          case 'obj-petika':
            return (
              <g>
                {/* Treasure / wooden box (पेटिका) */}
                <rect x="-32" y="-4" width="64" height="38" rx="6" fill="#B45309" stroke="#78350F" strokeWidth="2.4" />
                <path d="M-34 -4 Q0 -24 34 -4 Z" fill="#D97706" stroke="#78350F" strokeWidth="2.4" />
                <rect x="-8" y="-2" width="16" height="14" rx="3" fill="#FACC15" stroke="#92400E" strokeWidth="1.8" />
                <circle cx="0" cy="5" r="2.5" fill="#78350F" />
              </g>
            );
          case 'obj-naukah':
            return (
              <g>
                {/* Wooden sailboat (नौका) */}
                <line x1="0" y1="8" x2="0" y2="-28" stroke="#78350F" strokeWidth="3.5" />
                <polygon points="2,-26 26,2 2,2" fill="#FFFFFF" stroke="#0284C7" strokeWidth="2" />
                <path d="M-36 8 L36 8 L24 28 L-24 28 Z" fill="#B45309" stroke="#78350F" strokeWidth="2.2" />
                <path d="M-38 33 Q-20 27 0 33 Q20 39 38 33" fill="none" stroke="#0EA5E9" strokeWidth="3.5" strokeLinecap="round" />
              </g>
            );
          case 'obj-mala':
            return (
              <g>
                {/* Flower garland (माला) */}
                {[0, 40, 80, 120, 160, 200, 240, 280, 320].map((deg, idx) => (
                  <circle
                    key={deg}
                    cx={Math.cos((deg * Math.PI) / 180) * 24}
                    cy={6 + Math.sin((deg * Math.PI) / 180) * 24}
                    r="8"
                    fill={idx % 2 === 0 ? '#F97316' : '#FACC15'}
                    stroke="#C2410C"
                    strokeWidth="1.4"
                  />
                ))}
              </g>
            );
          case 'obj-suryah':
            return (
              <g>
                {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                  <line
                    key={deg}
                    x1="0"
                    y1="-22"
                    x2="0"
                    y2="-36"
                    stroke="#F59E0B"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    transform={`rotate(${deg} 0 4)`}
                  />
                ))}
                <circle cx="0" cy="4" r="20" fill="#FACC15" stroke="#F59E0B" strokeWidth="3" />
              </g>
            );
          case 'obj-vayuh':
            return (
              <g>
                <path d="M-34 -8 Q-6 -20 18 -8 Q30 -2 24 -16 Q18 -26 6 -20" fill="none" stroke="#0EA5E9" strokeWidth="5" strokeLinecap="round" />
                <path d="M-38 10 L26 10 Q38 10 34 22 Q28 32 16 24" fill="none" stroke="#38BDF8" strokeWidth="5" strokeLinecap="round" />
                <path d="M-24 24 L4 24" fill="none" stroke="#7DD3FC" strokeWidth="4.5" strokeLinecap="round" />
              </g>
            );
          case 'obj-akasha':
            return (
              <g>
                <rect x="-38" y="-26" width="76" height="58" rx="14" fill="#38BDF8" stroke="#0284C7" strokeWidth="2.5" />
                <circle cx="-18" cy="-8" r="9" fill="#FDE047" />
                <ellipse cx="10" cy="4" rx="18" ry="9" fill="#FFFFFF" />
                <ellipse cx="22" cy="0" rx="12" ry="7" fill="#FFFFFF" />
                <ellipse cx="-8" cy="16" rx="15" ry="7" fill="#FFFFFF" opacity="0.9" />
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

function renderSubject(
  subjectId: string | undefined,
  scale: number,
  x: number,
  y: number,
  facing: 'left' | 'right' | 'center' = 'center',
) {
  if (!subjectId) return null;
  if (subjectId.startsWith('obj-')) {
    return renderNeuterObjectSprite(subjectId, scale, x, y);
  }
  const style = CHARACTER_STYLES[subjectId] ?? CHARACTER_STYLES['male-balakah'];
  return renderCharacterSprite(style, scale, x, y, facing);
}

/**
 * Clean universal speech bubble (zero written text!) identifying WHO is speaking/asking/answering.
 */
function renderSpeechBubble(
  x: number,
  y: number,
  kind: 'ask' | 'yes' | 'no' | 'reply' | 'command',
  strokeColor = '#0284C7',
  tailDir: 'down-left' | 'down-right' = 'down-left',
  scale = 1,
  delayClass = '',
) {
  const fill =
    kind === 'yes'
      ? '#ECFDF5'
      : kind === 'no'
        ? '#FFF1F2'
        : kind === 'reply'
          ? '#FEF9C3'
          : '#FFFFFF';
  const accent =
    kind === 'yes'
      ? '#10B981'
      : kind === 'no'
        ? '#EF4444'
        : kind === 'reply'
          ? '#D97706'
          : strokeColor;

  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <g className={`sf-ab-bubble-pop ${delayClass}`}>
        <rect x="-24" y="-20" width="48" height="36" rx="16" fill={fill} stroke={accent} strokeWidth="3.2" />
        {tailDir === 'down-left' ? (
          <polygon points="-12,14 -18,26 -3,14" fill={fill} stroke={accent} strokeWidth="3" strokeLinejoin="round" />
        ) : (
          <polygon points="12,14 18,26 3,14" fill={fill} stroke={accent} strokeWidth="3" strokeLinejoin="round" />
        )}
        {/* Cover inner tail stroke seamlessly */}
        {tailDir === 'down-left' ? (
          <line x1="-11" y1="14" x2="-4" y2="14" stroke={fill} strokeWidth="4.2" />
        ) : (
          <line x1="4" y1="14" x2="11" y2="14" stroke={fill} strokeWidth="4.2" />
        )}

        {kind === 'ask' && (
          <g>
            <path
              d="M-6 -7 C-6 -14 7 -14 7 -6 C7 -1 0 1 0 5"
              fill="none"
              stroke={accent}
              strokeWidth="4"
              strokeLinecap="round"
            />
            <circle cx="0" cy="10.5" r="2.5" fill={accent} />
          </g>
        )}
        {kind === 'yes' && (
          <path d="M-10 -1 L-3 6 L11 -8" fill="none" stroke={accent} strokeWidth="4.8" strokeLinecap="round" strokeLinejoin="round" />
        )}
        {kind === 'no' && (
          <path d="M-8 -8 L8 8 M8 -8 L-8 8" stroke={accent} strokeWidth="4.8" strokeLinecap="round" />
        )}
        {kind === 'reply' && (
          <g fill={accent}>
            <circle cx="-9" cy="-2" r="3.4" />
            <circle cx="0" cy="-2" r="3.4" />
            <circle cx="9" cy="-2" r="3.4" />
          </g>
        )}
        {kind === 'command' && (
          <g>
            <path d="M-10 -2 L8 -2 M2 -8 L9 -2 L2 4" fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
      </g>
    </g>
  );
}

/**
 * Foreground pointing child/questioner used in DISTANT & NEARBY scenes (सः/सा/तत्/एषः/एषा/एतत्)
 * visibly looking and pointing toward the discussed subject with an animated '?' speech bubble.
 */
function renderForegroundPointer(
  isNearby: boolean,
  bubbleKind: 'ask' | 'yes' | 'no' | 'reply' | 'none' = 'ask',
  hideSightline = false,
) {
  if (isNearby) {
    // Close-up speaker standing right next to subject on the left, looking right & gesturing
    return (
      <g transform="translate(104, 148) scale(1.2)">
        <ellipse cx="0" cy="52" rx="32" ry="8" fill="#0F172A" opacity="0.16" />
        {/* Torso */}
        <path d="M-24 50 L-18 10 Q0 4 18 10 L24 50 Z" fill="#0EA5E9" />
        {/* Animated open presenting arm reaching right beside nearby subject */}
        <g className="sf-ab-point-nudge">
          <path d="M16 18 L54 12" stroke="#E6A87C" strokeWidth="10" strokeLinecap="round" />
          <circle cx="57" cy="11" r="6" fill="#E6A87C" />
        </g>
        {/* Head clearly turned RIGHT toward the nearby subject */}
        <circle cx="0" cy="-14" r="20" fill="#E6A87C" />
        <path d="M-20 -16 Q-18 -38 0 -36 Q18 -38 20 -16 Q8 -24 -8 -24 Z" fill="#1E293B" />
        <circle cx="-1" cy="-13" r="2.4" fill="#0F172A" />
        <circle cx="10" cy="-13" r="2.4" fill="#0F172A" />
        <path d="M0 -6 Q6 -1 11 -6" fill="none" stroke="#7C2D12" strokeWidth="2.2" strokeLinecap="round" />
        {bubbleKind !== 'none' && renderSpeechBubble(20, -54, bubbleKind, '#0284C7', 'down-left', 0.72)}
      </g>
    );
  }

  // Distant questioner in foreground bottom-left looking up-right & pointing far toward subject
  return (
    <g transform="translate(76, 178) scale(1.12)">
      <ellipse cx="0" cy="48" rx="34" ry="8" fill="#0F172A" opacity="0.2" />
      {/* Outstretched pointing arms aimed clearly at the distant subject */}
      <g className="sf-ab-point-nudge">
        <path d="M12 10 L66 -22" stroke="#E6A87C" strokeWidth="9" strokeLinecap="round" />
        <path d="M18 22 L62 -10" stroke="#DDA074" strokeWidth="8" strokeLinecap="round" />
      </g>
      {/* Animated dotted sightline arrow reinforcing distance (zero text!) */}
      {!hideSightline && (
        <>
          <path
            d="M78 -28 L165 -68"
            stroke="#FFFFFF"
            strokeOpacity="0.92"
            strokeWidth="3.2"
            strokeDasharray="6 7"
            strokeLinecap="round"
            className="sf-ab-dash-flow"
          />
          <polygon points="172,-71 159,-72 165,-60" fill="#FFFFFF" opacity="0.96" className="sf-ab-badge-pop" />
        </>
      )}
      {/* Back/side torso of pointing child */}
      <path d="M-24 48 L-18 6 Q0 0 18 8 L24 48 Z" fill="#F97316" />
      <circle cx="0" cy="-16" r="19" fill="#E6A87C" />
      <path d="M-20 -18 Q-18 -38 0 -36 Q18 -38 20 -21 Q6 -27 -10 -24 Q-16 -22 -20 -18 Z" fill="#1E293B" />
      {/* Gaze clearly directed toward upper-right target */}
      <circle cx="5" cy="-15" r="2.2" fill="#0F172A" />
      <circle cx="13" cy="-15" r="2.2" fill="#0F172A" />
      <path d="M4 -8 Q9 -4 13 -8" fill="none" stroke="#7C2D12" strokeWidth="1.9" strokeLinecap="round" />
      {bubbleKind !== 'none' && renderSpeechBubble(18, -56, bubbleKind, '#EA580C', 'down-left', 0.74)}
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

  if (pose === 'self-role') {
    // Full TWO-PERSON conversation for भवान् कः? -> अहम् (I) reply!
    // Left: matching-gender questioner asking '?' -> Right: highlighted listener answering "I am..."
    const roleStyle =
      (media.subjectId && CHARACTER_STYLES[media.subjectId]) || speakerStyle;
    const isFemaleTarget = roleStyle.isFemale;
    const questionerStyle: CharacterStyle = {
      shirt: isFemaleTarget ? '#EC4899' : '#2563EB',
      accent: '#FDE047',
      hair: '#1E293B',
      skin: '#E6A87C',
      prop: 'none',
      isFemale: isFemaleTarget,
      isChild: true,
    };
    const accentColor = isFemaleTarget ? '#DB2777' : '#0284C7';
    return (
      <g>
        {renderBackdrop(setting, true)}
        {/* Warm golden "I / अहम्" reply spotlight on the RIGHT listener who answers */}
        <circle cx="282" cy="132" r="76" fill="#FEF08A" opacity="0.6" className="sf-ab-near-pulse" />
        <circle cx="282" cy="132" r="58" fill="#FFFFFF" opacity="0.58" />
        {/* Subtle golden inward arrows identifying the answering "अहम् (I)" speaker */}
        <g className="sf-ab-arrow-right">
          <path d="M196 132 L212 132 M205 124 L213 132 L205 140" fill="none" stroke="#D97706" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <g className="sf-ab-arrow-left">
          <path d="M368 132 L352 132 M359 124 L351 132 L359 140" fill="none" stroke="#D97706" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        {/* Left: Questioner facing RIGHT, gesturing politely with animated '?' speech bubble */}
        <g className="sf-ab-speaker-bob">
          {renderCharacterSprite(questionerStyle, 1.12, 102, 152, 'right')}
          <g className="sf-ab-point-nudge">
            <path d="M126 156 L170 142" stroke={questionerStyle.skin} strokeWidth="9" strokeLinecap="round" />
            <circle cx="174" cy="141" r="6" fill={questionerStyle.skin} />
          </g>
        </g>
        {renderSpeechBubble(130, 56, 'ask', accentColor, 'down-left', 0.92)}
        {/* Communication flow arc from questioner toward listener */}
        <path
          d="M158 88 Q202 68 236 88"
          fill="none"
          stroke={accentColor}
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeDasharray="6 6"
          className="sf-ab-dash-flow"
        />
        <polygon points="242,91 230,92 237,81" fill={accentColor} />
        {/* Right: Addressed role character facing LEFT, replying about self ("अहम्") */}
        {renderCharacterSprite(roleStyle, 1.26, 282, 146, 'left')}
        <path d="M250 158 Q266 168 280 158" fill="none" stroke={roleStyle.skin} strokeWidth="8.5" strokeLinecap="round" />
        <circle cx="282" cy="157" r="5.5" fill={roleStyle.skin} />
        {renderSpeechBubble(318, 56, 'reply', '#D97706', 'down-right', 0.86, 'sf-ab-delay-2')}
      </g>
    );
  }

  if (pose === 'address-male' || pose === 'address-female') {
    // Two clearly matching-gender characters facing each other:
    // भवान् कः? = two males facing each other; भवती का? = two females facing each other!
    const isFemaleTarget = pose === 'address-female';
    const fallbackId = isFemaleTarget ? 'female-shikshika' : 'male-shikshakah';
    const targetStyle =
      (media.subjectId && CHARACTER_STYLES[media.subjectId]) || CHARACTER_STYLES[fallbackId];
    const askerStyle: CharacterStyle = {
      shirt: isFemaleTarget ? '#EC4899' : '#1D4ED8',
      accent: '#FDE047',
      hair: '#1E293B',
      skin: '#E6A87C',
      prop: 'none',
      isFemale: isFemaleTarget,
      isChild: true,
    };
    const accentColor = isFemaleTarget ? '#DB2777' : '#0284C7';
    return (
      <g>
        {renderBackdrop(setting, true)}
        {/* Respectful highlight halo behind the addressed person (भवान् / भवती) */}
        <circle
          cx="284"
          cy="130"
          r="70"
          fill={isFemaleTarget ? '#FBCFE8' : '#BAE6FD'}
          opacity="0.65"
          className="sf-ab-near-pulse"
        />
        <circle cx="284" cy="130" r="54" fill="#FFFFFF" opacity="0.5" />
        {/* Left speaker facing RIGHT, gesturing open-palm toward addressee */}
        <g className="sf-ab-speaker-bob">
          {renderCharacterSprite(askerStyle, 1.16, 102, 152, 'right')}
          <g className="sf-ab-point-nudge">
            <path d="M128 158 L178 142" stroke={askerStyle.skin} strokeWidth="9" strokeLinecap="round" />
            <circle cx="182" cy="141" r="6" fill={askerStyle.skin} />
          </g>
        </g>
        {/* Crisp universal '?' speech bubble unmistakably marking WHO is asking */}
        {renderSpeechBubble(132, 54, 'ask', accentColor, 'down-left', 0.96)}
        {/* Animated respectful addressing arc toward listener */}
        <path
          d="M158 92 Q204 68 238 94"
          fill="none"
          stroke={accentColor}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeDasharray="7 6"
          className="sf-ab-dash-flow"
        />
        <polygon points="246,98 233,99 240,87" fill={accentColor} />
        {/* Right addressed person facing LEFT in full role costume */}
        {renderCharacterSprite(targetStyle, 1.3, 284, 146, 'left')}
      </g>
    );
  }

  if (pose === 'self-intro' && !addresseeRole) {
    return (
      <g>
        {renderBackdrop(setting, true)}
        <circle cx="200" cy="126" r="76" fill="#FEF08A" opacity="0.48" className="sf-ab-near-pulse" />
        <circle cx="200" cy="126" r="62" fill="#FFFFFF" opacity="0.5" />
        <path d="M232 142 L262 108" stroke="#E6A87C" strokeWidth="10" strokeLinecap="round" />
        <circle cx="265" cy="104" r="7" fill="#E6A87C" />
        {renderSpeechBubble(268, 58, 'reply', '#D97706', 'down-left', 0.9)}
        {renderCharacterSprite(speakerStyle, 1.46, 200, 146, 'center')}
      </g>
    );
  }

  const addresseeStyle: CharacterStyle = {
    shirt: palB.shirt,
    accent: palB.accent,
    hair: '#1E293B',
    skin: '#DDA074',
    prop: 'none',
    isFemale: (addresseeRole ?? (speakerRole === 'boy' ? 'girl' : 'boy')) === 'girl',
    isChild: true,
  };

  const isAsking = pose === 'ask-male' || pose === 'ask-female';
  const accentColor = addresseeStyle.isFemale ? '#DB2777' : '#0284C7';

  return (
    <g>
      {renderBackdrop(setting, true)}
      {/* Focus halo: highlights addressee when asking (भवतः/भवत्याः), or highlights replying speaker (मम नाम) */}
      <circle
        cx={isAsking ? 286 : 114}
        cy="128"
        r="68"
        fill={isAsking ? (addresseeStyle.isFemale ? '#FBCFE8' : '#BAE6FD') : '#FEF08A'}
        opacity="0.58"
        className="sf-ab-near-pulse"
      />

      {/* Left character (Speaker) facing RIGHT */}
      <g className={isAsking ? 'sf-ab-speaker-bob' : ''}>
        {renderCharacterSprite(speakerStyle, 1.24, 114, 148, 'right')}
      </g>

      {/* Right character (Listener / Addressee) facing LEFT */}
      <g className={!isAsking ? 'sf-ab-speaker-bob' : ''}>
        {renderCharacterSprite(addresseeStyle, 1.24, 286, 148, 'left')}
      </g>

      {/* Visual gesture, speech bubble & conversation arc between them (zero text!) */}
      {isAsking ? (
        <g>
          <g className="sf-ab-point-nudge">
            <path d="M142 156 L186 144" stroke={speakerStyle.skin} strokeWidth="8" strokeLinecap="round" />
            <circle cx="189" cy="143" r="5.5" fill={speakerStyle.skin} />
          </g>
          {renderSpeechBubble(136, 52, 'ask', accentColor, 'down-left', 0.94)}
          <path
            d="M164 92 Q204 70 242 96"
            fill="none"
            stroke={accentColor}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray="6 6"
            className="sf-ab-dash-flow"
          />
          <polygon points="248,100 236,101 243,89" fill={accentColor} />
        </g>
      ) : (
        <g>
          {/* Replying speaker waving & answering with friendly speech bubble while friend listens */}
          <path d="M140 156 Q162 162 178 148" stroke={speakerStyle.skin} strokeWidth="8" strokeLinecap="round" fill="none" />
          <circle cx="181" cy="146" r="5.5" fill={speakerStyle.skin} />
          {renderSpeechBubble(142, 52, 'reply', '#D97706', 'down-left', 0.92)}
          <path
            d="M166 94 Q202 74 238 94"
            fill="none"
            stroke="#10B981"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeDasharray="6 6"
            className="sf-ab-dash-flow"
          />
          <polygon points="244,97 232,98 238,87" fill="#10B981" />
        </g>
      )}
    </g>
  );
}

/**
 * Visual confirmation / negation / question scene composer for Topic 2.7 (आम्, न, वा).
 * Uses clear universal symbols (emerald checkmark for आम्, red cross + actual subject for न,
 * golden question bubble for वा) with ZERO embedded words!
 */
function renderConfirmScene(
  media: AbhyasaMediaRef,
  mode: 'confirm-yes' | 'confirm-no' | 'confirm-ask',
) {
  const setting = media.settingId ?? 'courtyard';

  if (mode === 'confirm-yes') {
    return (
      <g>
        {renderBackdrop(setting, true)}
        {/* Bright emerald confirmation glow */}
        <circle cx="272" cy="132" r="76" fill="#BBF7D0" opacity="0.68" className="sf-ab-near-pulse" />
        <circle cx="272" cy="132" r="58" fill="#FFFFFF" opacity="0.65" />
        {/* Speaker confirming YES (आम्) while pointing right at the subject */}
        {renderForegroundPointer(true, 'yes')}
        {renderSubject(media.subjectId, 1.32, 272, 138, 'left')}
        {/* Bold unmistakable emerald checkmark medal (आम्) */}
        <g transform="translate(342, 54)">
          <g className="sf-ab-badge-pop">
            <circle cx="0" cy="0" r="28" fill="#10B981" stroke="#FFFFFF" strokeWidth="4.5" />
            <path
              d="M-12 1 L-3 10 L13 -9"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </g>
      </g>
    );
  }

  if (mode === 'confirm-no') {
    const claimedId = media.claimedSubjectId;
    return (
      <g>
        {renderBackdrop(setting, true)}
        {claimedId ? (
          <>
            {/* Left: Mistaken thought-bubble subject with clear red cross (न!) */}
            <g>
              <rect
                x="24"
                y="34"
                width="148"
                height="168"
                rx="24"
                fill="#FFF1F2"
                stroke="#FB7185"
                strokeWidth="3.5"
                strokeDasharray="7 5"
              />
              {renderSubject(claimedId, 0.98, 98, 128)}
              {/* Red X badge */}
              <g transform="translate(148, 56)">
                <g className="sf-ab-badge-pop">
                  <circle cx="0" cy="0" r="22" fill="#EF4444" stroke="#FFFFFF" strokeWidth="3.5" />
                  <path
                    d="M-9 -9 L9 9 M9 -9 L-9 9"
                    stroke="#FFFFFF"
                    strokeWidth="5"
                    strokeLinecap="round"
                  />
                </g>
              </g>
            </g>
            {/* Center animated arrow showing correction to actual subject */}
            <g className="sf-ab-arrow-right">
              <path
                d="M180 120 L214 120 M205 110 L216 120 L205 130"
                fill="none"
                stroke="#0F172A"
                strokeOpacity="0.55"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
            {/* Right: Actual real subject highlighted clearly */}
            <g>
              <circle cx="302" cy="126" r="72" fill="#DCFCE7" opacity="0.72" className="sf-ab-near-pulse" />
              <circle cx="302" cy="126" r="56" fill="#FFFFFF" opacity="0.7" />
              {renderSubject(media.subjectId, 1.24, 302, 134)}
            </g>
          </>
        ) : (
          <>
            <circle cx="272" cy="132" r="74" fill="#FFE4E6" opacity="0.65" />
            <circle cx="272" cy="132" r="58" fill="#FFFFFF" opacity="0.68" />
            {renderForegroundPointer(true, 'no')}
            {renderSubject(media.subjectId, 1.32, 272, 138, 'left')}
            {/* Unmistakable red X medal (न) */}
            <g transform="translate(342, 54)">
              <g className="sf-ab-badge-pop">
                <circle cx="0" cy="0" r="28" fill="#EF4444" stroke="#FFFFFF" strokeWidth="4.5" />
                <path
                  d="M-11 -11 L11 11 M11 -11 L-11 11"
                  stroke="#FFFFFF"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
              </g>
            </g>
          </>
        )}
      </g>
    );
  }

  // confirm-ask (वा?): Curious speaker gesturing toward subject with animated '?' speech bubble
  return (
    <g>
      {renderBackdrop(setting, true)}
      <circle cx="268" cy="132" r="72" fill="#FEF3C7" opacity="0.65" className="sf-ab-near-pulse" />
      <circle cx="268" cy="132" r="56" fill="#FFFFFF" opacity="0.65" />
      {renderForegroundPointer(true, 'ask')}
      {renderSubject(media.subjectId, 1.32, 272, 138, 'left')}
      {/* Glowing amber-blue question bubble emblem (वा?) */}
      <g transform="translate(342, 54)">
        <g className="sf-ab-far-bob">
          <circle cx="0" cy="0" r="28" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="4.5" />
          <path
            d="M-7 -7 C-7 -15 8 -15 8 -6 C8 -1 0 1 0 6"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <circle cx="0" cy="14" r="3" fill="#FFFFFF" />
        </g>
      </g>
    </g>
  );
}

/**
 * Presence / Absence scene composer for Topic 3.2 (अस्ति, नास्ति).
 * Renders a clear container/surface with either the vibrant present subject + green glow (अस्ति)
 * OR an unmistakably empty container with a faint dashed empty ring & red-empty badge (नास्ति).
 */
function renderPresenceScene(media: AbhyasaMediaRef, isPresent: boolean) {
  const setting = media.settingId ?? 'classroom';
  const container = media.containerId ?? 'table';

  const renderContainer = () => {
    switch (container) {
      case 'bowl':
        return (
          <g>
            <path d="M110 142 Q125 206 200 206 Q275 206 290 142 Z" fill="#F59E0B" stroke="#B45309" strokeWidth="3.5" />
            <ellipse cx="200" cy="142" rx="90" ry="18" fill="#FEF3C7" stroke="#B45309" strokeWidth="3" />
          </g>
        );
      case 'basket':
        return (
          <g>
            <path d="M108 148 L128 210 L272 210 L292 148 Z" fill="#D97706" stroke="#78350F" strokeWidth="3.5" />
            <line x1="120" y1="168" x2="280" y2="168" stroke="#92400E" strokeWidth="3" />
            <line x1="126" y1="188" x2="274" y2="188" stroke="#92400E" strokeWidth="3" />
            <ellipse cx="200" cy="148" rx="92" ry="16" fill="#FDE68A" stroke="#78350F" strokeWidth="3" />
          </g>
        );
      case 'pond':
        return (
          <g>
            <ellipse cx="200" cy="176" rx="134" ry="44" fill="#38BDF8" stroke="#0284C7" strokeWidth="4" />
            <ellipse cx="200" cy="176" rx="108" ry="30" fill="#7DD3FC" opacity="0.6" />
          </g>
        );
      case 'bag':
        return (
          <g>
            <rect x="122" y="128" width="156" height="86" rx="22" fill="#2563EB" stroke="#1E3A8A" strokeWidth="3.5" />
            <ellipse cx="200" cy="132" rx="74" ry="15" fill="#93C5FD" stroke="#1E3A8A" strokeWidth="3" />
          </g>
        );
      case 'room':
        return (
          <g>
            <rect x="64" y="54" width="272" height="156" rx="18" fill="#FFFBEB" stroke="#B45309" strokeWidth="4" />
            <line x1="64" y1="176" x2="336" y2="176" stroke="#D97706" strokeWidth="3" />
          </g>
        );
      case 'tree':
        return (
          <g>
            <rect x="184" y="132" width="32" height="84" rx="6" fill="#92400E" />
            <circle cx="200" cy="108" r="76" fill="#22C55E" stroke="#15803D" strokeWidth="3" />
          </g>
        );
      case 'hand':
        return (
          <g>
            <path d="M90 176 Q145 152 246 164 Q296 170 294 192 Q290 212 200 212 L90 206 Z" fill="#E6A87C" stroke="#B47349" strokeWidth="3" />
          </g>
        );
      case 'table':
      default:
        return (
          <g>
            <rect x="68" y="156" width="264" height="20" rx="6" fill="#D97706" stroke="#92400E" strokeWidth="3" />
            <rect x="92" y="176" width="18" height="54" rx="4" fill="#92400E" />
            <rect x="290" y="176" width="18" height="54" rx="4" fill="#92400E" />
          </g>
        );
    }
  };

  return (
    <g>
      {renderBackdrop(setting, true)}
      {renderContainer()}
      {isPresent ? (
        <g>
          <circle cx="200" cy="112" r="56" fill="#DCFCE7" opacity="0.72" className="sf-ab-near-pulse" />
          {renderSubject(media.subjectId, 1.18, 200, 114)}
          <g transform="translate(332, 54)">
            <g className="sf-ab-badge-pop">
              <circle cx="0" cy="0" r="28" fill="#10B981" stroke="#FFFFFF" strokeWidth="4.5" />
              <path d="M-12 1 L-3 10 L13 -9" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          </g>
        </g>
      ) : (
        <g>
          {/* Dashed empty silhouette showing unmistakably nothing is there (नास्ति) */}
          <circle cx="200" cy="112" r="48" fill="#FFF1F2" fillOpacity="0.72" stroke="#FB7185" strokeWidth="3.5" strokeDasharray="8 6" className="sf-ab-empty-shimmer" />
          <g opacity="0.08">{renderSubject(media.subjectId, 0.96, 200, 114)}</g>
          <g transform="translate(332, 54)">
            <g className="sf-ab-badge-pop">
              <circle cx="0" cy="0" r="28" fill="#EF4444" stroke="#FFFFFF" strokeWidth="4.5" />
              <path d="M-11 -11 L11 11 M11 -11 L-11 11" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
            </g>
          </g>
        </g>
      )}
    </g>
  );
}

/**
 * Location scene composer for Topic 3.3 (अत्र, तत्र, कुत्र, अन्यत्र, सर्वत्र).
 */
function renderLocationScene(
  media: AbhyasaMediaRef,
  mode:
    | 'location-here'
    | 'location-there'
    | 'location-where'
    | 'location-elsewhere'
    | 'location-everywhere',
) {
  const setting = media.settingId ?? 'park';

  if (mode === 'location-here') {
    return (
      <g>
        {renderBackdrop(setting, true)}
        {/* Pulsing green pinpoint rings directly under nearby subject (अत्र) */}
        <ellipse cx="268" cy="192" rx="68" ry="18" fill="#22C55E" opacity="0.28" className="sf-ab-pin-ring" />
        <ellipse cx="268" cy="192" rx="44" ry="11" fill="#16A34A" opacity="0.48" />
        {renderForegroundPointer(true, 'reply')}
        {renderSubject(media.subjectId, 1.28, 268, 134, 'left')}
        {/* Downward location pin gently bouncing directly above subject */}
        <g transform="translate(268, 42)">
          <g className="sf-ab-arrow-down">
            <path d="M0 24 C-14 8 -18 -4 -18 -10 A18 18 0 1 1 18 -10 C18 -4 14 8 0 24 Z" fill="#10B981" stroke="#FFFFFF" strokeWidth="3" />
            <circle cx="0" cy="-10" r="6" fill="#FFFFFF" />
          </g>
        </g>
      </g>
    );
  }

  if (mode === 'location-there') {
    return (
      <g>
        {renderBackdrop(setting, false)}
        <circle cx="298" cy="108" r="46" fill="#FFFFFF" opacity="0.58" className="sf-ab-near-pulse" />
        {renderSubject(media.subjectId, 0.72, 298, 108)}
        <g transform="translate(298, 44) scale(0.75)">
          <g className="sf-ab-far-bob">
            <path d="M0 24 C-14 8 -18 -4 -18 -10 A18 18 0 1 1 18 -10 C18 -4 14 8 0 24 Z" fill="#0284C7" stroke="#FFFFFF" strokeWidth="3" />
            <circle cx="0" cy="-10" r="6" fill="#FFFFFF" />
          </g>
        </g>
        {renderForegroundPointer(false, 'reply')}
      </g>
    );
  }

  if (mode === 'location-where') {
    return (
      <g>
        {renderBackdrop(setting, true)}
        {/* Searching scene with ghosted target & scanning golden '?' magnifying glass (कुत्र?) */}
        <g opacity="0.22">{renderSubject(media.subjectId, 1.05, 118, 132)}</g>
        <circle cx="118" cy="132" r="52" fill="none" stroke="#F59E0B" strokeWidth="4" strokeDasharray="8 6" className="sf-ab-dash-flow" />
        {/* Large magnifying glass + question mark */}
        <g transform="translate(274, 114)">
          <g className="sf-ab-mag-scan">
            <circle cx="0" cy="0" r="46" fill="#FEF3C7" stroke="#D97706" strokeWidth="6" />
            <line x1="34" y1="34" x2="64" y2="64" stroke="#92400E" strokeWidth="10" strokeLinecap="round" />
            <path d="M-11 -12 C-11 -24 13 -24 13 -10 C13 -1 0 2 0 11" fill="none" stroke="#B45309" strokeWidth="7" strokeLinecap="round" />
            <circle cx="0" cy="23" r="4.5" fill="#B45309" />
          </g>
        </g>
      </g>
    );
  }

  if (mode === 'location-elsewhere') {
    return (
      <g>
        {renderBackdrop(setting, true)}
        {/* Left box: NOT here (empty dashed spot) */}
        <rect x="28" y="48" width="136" height="148" rx="20" fill="#FFF1F2" stroke="#FB7185" strokeWidth="3.5" strokeDasharray="7 5" className="sf-ab-empty-shimmer" />
        <g opacity="0.09">{renderSubject(media.subjectId, 0.85, 96, 124)}</g>
        <g transform="translate(142, 68)">
          <circle cx="0" cy="0" r="18" fill="#EF4444" stroke="#FFFFFF" strokeWidth="3" />
          <path d="M-7 -7 L7 7 M7 -7 L-7 7" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        </g>
        {/* Curved animated transfer arrow to ANOTHER place (अन्यत्र) */}
        <g className="sf-ab-arrow-right">
          <path d="M170 118 Q200 84 228 118" fill="none" stroke="#7C3AED" strokeWidth="5" strokeLinecap="round" />
          <polygon points="234,122 221,123 228,110" fill="#7C3AED" />
        </g>
        {/* Right separate box: Subject is ELSEWHERE */}
        <rect x="236" y="48" width="136" height="148" rx="20" fill="#EDE9FE" stroke="#7C3AED" strokeWidth="4" />
        {renderSubject(media.subjectId, 1.05, 304, 124)}
      </g>
    );
  }

  // location-everywhere (सर्वत्र): Staggered gentle glow spread across all corners & center
  return (
    <g>
      {renderBackdrop(setting, false)}
      <circle cx="200" cy="120" r="98" fill="#FEF08A" opacity="0.22" className="sf-ab-near-pulse" />
      <g className="sf-ab-every-pop">{renderSubject(media.subjectId, 0.72, 86, 82)}</g>
      <g className="sf-ab-every-pop sf-ab-delay-1">{renderSubject(media.subjectId, 0.72, 314, 82)}</g>
      <g className="sf-ab-every-pop sf-ab-delay-2">{renderSubject(media.subjectId, 0.78, 92, 174)}</g>
      <g className="sf-ab-every-pop sf-ab-delay-3">{renderSubject(media.subjectId, 0.78, 308, 174)}</g>
      <g className="sf-ab-every-pop sf-ab-delay-4">{renderSubject(media.subjectId, 0.92, 200, 126)}</g>
    </g>
  );
}

/**
 * Possession / Genitive relationship scene composer for Topics 3.4, 3.5, 3.6, 3.7.
 */
function renderPossessionScene(media: AbhyasaMediaRef, isAsk: boolean) {
  const setting = media.settingId ?? 'courtyard';
  const proximity = media.proximity ?? 'pair';

  if (isAsk) {
    const isFemaleAsk = media.speakerRole === 'girl';
    const accentColor = isFemaleAsk ? '#DB2777' : '#0284C7';
    return (
      <g>
        {renderBackdrop(setting, true)}
        {/* Mystery owner silhouette with ? in center-left */}
        <circle cx="144" cy="118" r="52" fill={isFemaleAsk ? '#FCE7F3' : '#E0F2FE'} stroke={accentColor} strokeWidth="4" strokeDasharray="8 6" className="sf-ab-empty-shimmer" />
        <path d="M134 106 C134 91 157 91 157 106 C157 117 144 121 144 130" fill="none" stroke={isFemaleAsk ? '#BE185D' : '#0369A1'} strokeWidth="6.5" strokeLinecap="round" />
        <circle cx="144" cy="143" r="4.6" fill={isFemaleAsk ? '#BE185D' : '#0369A1'} />
        {/* Golden linking dashed line */}
        <line x1="198" y1="118" x2="242" y2="118" stroke="#F59E0B" strokeWidth="5" strokeDasharray="7 6" strokeLinecap="round" className="sf-ab-dash-flow" />
        {/* Owned object on right */}
        <circle cx="304" cy="118" r="58" fill="#FFFFFF" opacity="0.86" />
        {renderSubject(media.subjectId, 1.2, 304, 118)}
        {/* Foreground questioner asking "Whose is this?" (कस्य / कस्याः?) */}
        <g transform="translate(-8, 18) scale(0.76)">
          {renderForegroundPointer(false, 'ask')}
        </g>
      </g>
    );
  }

  const isFar = proximity === 'far';
  return (
    <g>
      {renderBackdrop(setting, !isFar)}
      {/* Owner on left/upper-left */}
      <circle
        cx={isFar ? 132 : 114}
        cy={isFar ? 110 : 132}
        r={isFar ? 50 : 62}
        fill="#FEF3C7"
        opacity="0.72"
      />
      {renderSubject(media.ownerId, isFar ? 0.92 : 1.24, isFar ? 132 : 114, isFar ? 114 : 138)}

      {/* Clear golden ownership connector arrow (owner -> owned object/part) */}
      <path
        d={isFar ? 'M186 116 L232 116' : 'M178 130 L226 130'}
        stroke="#F59E0B"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <polygon
        points={isFar ? '238,116 225,108 225,124' : '234,130 220,121 220,139'}
        fill="#F59E0B"
      />

      {/* Possessed object on right */}
      <circle cx="296" cy={isFar ? 116 : 132} r={isFar ? 52 : 62} fill="#FFFFFF" opacity="0.8" />
      {renderSubject(media.subjectId, isFar ? 1.02 : 1.26, 296, isFar ? 118 : 134)}

      {/* Subtle pointing child in bottom-left when far (तस्य / तस्याः) */}
      {isFar && (
        <g transform="translate(-14, 24) scale(0.76)">
          {renderForegroundPointer(false)}
        </g>
      )}
    </g>
  );
}

/**
 * Verb action overlay glyphs for Section 4 क्रियापदानि (all 10 verbs: go, come, read, write, eat, drink, stand, sit, play, run).
 */
function renderGoDestination(setting: AbhyasaBackdropId) {
  switch (setting) {
    case 'schoolyard':
      return (
        <g transform="translate(106, -4) scale(0.44)">
          <rect x="-28" y="-4" width="56" height="38" rx="3" fill="#E0F2FE" stroke="#0284C7" strokeWidth="3" />
          <polygon points="-36,-2 0,-28 36,-2" fill="#2563EB" />
          <rect x="-8" y="14" width="16" height="20" fill="#1E40AF" />
          <line x1="0" y1="-28" x2="0" y2="-46" stroke="#475569" strokeWidth="3" />
          <polygon points="0,-46 18,-40 0,-34" fill="#F59E0B" />
        </g>
      );
    case 'garden':
      return (
        <g transform="translate(106, -2) scale(0.44)">
          <rect x="-6" y="8" width="12" height="28" rx="3" fill="#92400E" />
          <circle cx="0" cy="-6" r="24" fill="#22C55E" stroke="#15803D" strokeWidth="3" />
          <circle cx="-12" cy="-8" r="6" fill="#F472B6" />
          <circle cx="10" cy="-2" r="5" fill="#FACC15" />
          <circle cx="-2" cy="8" r="5" fill="#FB7185" />
        </g>
      );
    case 'village':
      return (
        <g transform="translate(106, -2) scale(0.44)">
          <rect x="-24" y="2" width="48" height="32" rx="3" fill="#FDE68A" stroke="#B45309" strokeWidth="3" />
          <polygon points="-28,4 0,-32 28,4" fill="#F97316" stroke="#C2410C" strokeWidth="2.5" />
          <line x1="0" y1="-32" x2="0" y2="-48" stroke="#92400E" strokeWidth="3" />
          <polygon points="0,-48 18,-42 0,-36" fill="#EF4444" />
          <path d="M-8 34 L-8 16 Q0 8 8 16 L8 34 Z" fill="#92400E" />
        </g>
      );
    case 'riverside':
      return (
        <g transform="translate(106, 8) scale(0.46)">
          <ellipse cx="0" cy="14" rx="36" ry="18" fill="#38BDF8" stroke="#0284C7" strokeWidth="3" />
          <path d="M-24 10 Q-12 2 0 10 Q12 18 24 10" fill="none" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M-18 22 Q-6 16 6 22 Q18 28 24 22" fill="none" stroke="#E0F2FE" strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case 'market':
      return (
        <g transform="translate(106, -2) scale(0.44)">
          <rect x="-26" y="4" width="52" height="30" rx="3" fill="#FEF3C7" stroke="#D97706" strokeWidth="3" />
          <path d="M-32 6 L-26 -14 L26 -14 L32 6 Z" fill="#EF4444" stroke="#B91C1C" strokeWidth="2.5" />
          <rect x="-12" y="-14" width="12" height="20" fill="#FFFFFF" opacity="0.8" />
          <rect x="12" y="-14" width="12" height="20" fill="#FFFFFF" opacity="0.8" />
        </g>
      );
    case 'park':
      return (
        <g transform="translate(106, 0) scale(0.44)">
          <ellipse cx="0" cy="24" rx="34" ry="10" fill="#4ADE80" />
          <circle cx="0" cy="2" r="16" fill="#FACC15" stroke="#CA8A04" strokeWidth="3" />
          <path d="M-14 -4 Q0 8 14 -4" fill="none" stroke="#EF4444" strokeWidth="4" />
        </g>
      );
    case 'classroom':
      return (
        <g transform="translate(106, -2) scale(0.44)">
          <rect x="-28" y="-10" width="56" height="42" rx="4" fill="#1E293B" stroke="#92400E" strokeWidth="4" />
          <rect x="-20" y="-2" width="12" height="26" rx="2" fill="#38BDF8" />
          <rect x="-4" y="-2" width="12" height="26" rx="2" fill="#F59E0B" />
          <rect x="12" y="-2" width="10" height="26" rx="2" fill="#22C55E" />
        </g>
      );
    case 'courtyard':
    default:
      return (
        <g transform="translate(106, -4) scale(0.44)">
          <rect x="-24" y="-2" width="48" height="36" fill="#FEF3C7" stroke="#D97706" strokeWidth="3" />
          <polygon points="-32,0 0,-26 32,0" fill="#EA580C" />
          <rect x="-8" y="14" width="16" height="20" fill="#92400E" />
        </g>
      );
  }
}

function getVerbActorAnimClass(verb: NonNullable<AbhyasaMediaRef['actionVerb']>): string {
  switch (verb) {
    case 'go': return 'sf-ab-act-walk-right';
    case 'come': return 'sf-ab-act-walk-left';
    case 'run': return 'sf-ab-act-run';
    case 'stand': return 'sf-ab-act-stand';
    case 'sit': return 'sf-ab-act-sit';
    case 'play': return 'sf-ab-act-play';
    case 'read':
    case 'write': return 'sf-ab-act-nod';
    case 'eat':
    case 'drink': return 'sf-ab-act-eat';
    default: return '';
  }
}

function renderVerbActionOverlay(
  verb: NonNullable<AbhyasaMediaRef['actionVerb']>,
  x: number,
  y: number,
  setting: AbhyasaBackdropId = 'courtyard',
) {
  switch (verb) {
    case 'go':
      return (
        <g transform={`translate(${x}, ${y})`}>
          {/* Forward stepping trail + animated rightward departure arrows toward setting-matched destination */}
          <g className="sf-ab-arrow-right">
            <path d="M36 16 L82 16 M70 6 L84 16 L70 26" fill="none" stroke="#0284C7" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M44 30 L74 30" fill="none" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" strokeDasharray="5 5" />
          </g>
          {renderGoDestination(setting)}
        </g>
      );
    case 'come':
      return (
        <g transform={`translate(${x}, ${y})`}>
          {/* Welcoming inward arrows moving toward home/foreground */}
          <g className="sf-ab-arrow-left">
            <path d="M90 16 L42 16 M54 6 L40 16 L54 26" fill="none" stroke="#10B981" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M84 30 L54 30" fill="none" stroke="#34D399" strokeWidth="4" strokeLinecap="round" strokeDasharray="5 5" />
          </g>
          <circle cx="96" cy="16" r="8" fill="#10B981" opacity="0.45" className="sf-ab-pin-ring" />
        </g>
      );
    case 'read':
      return (
        <g transform={`translate(${x}, ${y})`}>
          {/* Gently breathing open book held in front */}
          <g className="sf-ab-read-book">
            <path d="M-28 18 Q-14 8 0 18 Q14 8 28 18 L28 44 Q14 34 0 44 Q-14 34 -28 44 Z" fill="#FFFFFF" stroke="#2563EB" strokeWidth="3.5" />
            <line x1="0" y1="18" x2="0" y2="44" stroke="#2563EB" strokeWidth="2.5" />
            <line x1="-20" y1="28" x2="-6" y2="28" stroke="#94A3B8" strokeWidth="2.5" />
            <line x1="6" y1="28" x2="20" y2="28" stroke="#94A3B8" strokeWidth="2.5" />
          </g>
        </g>
      );
    case 'write':
      return (
        <g transform={`translate(${x}, ${y})`}>
          {/* Notebook + actively moving blue pen writing wavy lines */}
          <rect x="28" y="2" width="48" height="54" rx="6" fill="#FEF9C3" stroke="#CA8A04" strokeWidth="3" />
          <path d="M36 18 Q44 13 52 18 Q60 23 68 18" fill="none" stroke="#1D4ED8" strokeWidth="3" strokeLinecap="round" />
          <path d="M36 30 Q46 25 56 30" fill="none" stroke="#1D4ED8" strokeWidth="3" strokeLinecap="round" />
          <g className="sf-ab-write-pen">
            <line x1="56" y1="30" x2="86" y2="-4" stroke="#4F46E5" strokeWidth="7" strokeLinecap="round" />
            <polygon points="54,32 61,27 57,23" fill="#1E293B" />
          </g>
        </g>
      );
    case 'eat':
      return (
        <g transform={`translate(${x}, ${y})`}>
          {/* Plate of fresh fruit gently bobbing */}
          <g className="sf-ab-far-bob">
            <ellipse cx="56" cy="36" rx="34" ry="14" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="3" />
            <circle cx="44" cy="30" r="10" fill="#F59E0B" />
            <circle cx="62" cy="28" r="9" fill="#EF4444" />
            <circle cx="56" cy="38" r="8" fill="#22C55E" />
          </g>
        </g>
      );
    case 'drink':
      return (
        <g transform={`translate(${x}, ${y})`}>
          {/* Tilting glass of fresh blue water + falling droplet */}
          <g className="sf-ab-drink-tilt">
            <path d="M40 8 L70 8 L65 48 L45 48 Z" fill="#BAE6FD" stroke="#0284C7" strokeWidth="3.2" />
            <path d="M43 22 L67 22 L64 46 L46 46 Z" fill="#38BDF8" />
          </g>
          <path d="M55 -8 C61 0 62 4 55 6 C48 4 49 0 55 -8 Z" fill="#0EA5E9" className="sf-ab-arrow-down" />
        </g>
      );
    case 'stand':
      return (
        <g transform={`translate(${x}, ${y})`}>
          {/* Animated upward rising arrow beside empty chair showing standing up */}
          <rect x="44" y="16" width="32" height="24" rx="4" fill="#D97706" stroke="#92400E" strokeWidth="2.5" />
          <rect x="40" y="36" width="40" height="8" rx="3" fill="#B45309" />
          <g className="sf-ab-arrow-up">
            <path d="M-56 44 L-56 -16 M-68 -4 L-56 -18 L-44 -4" fill="none" stroke="#10B981" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
      );
    case 'sit':
      return (
        <g transform={`translate(${x}, ${y})`}>
          {/* Cozy chair seat + animated downward settling arrow */}
          <rect x="-34" y="28" width="68" height="12" rx="4" fill="#B45309" />
          <rect x="-28" y="40" width="9" height="22" rx="2" fill="#78350F" />
          <rect x="19" y="40" width="9" height="22" rx="2" fill="#78350F" />
          <g className="sf-ab-arrow-down">
            <path d="M58 -18 L58 34 M46 22 L58 36 L70 22" fill="none" stroke="#F59E0B" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
      );
    case 'play':
      return (
        <g transform={`translate(${x}, ${y})`}>
          {/* Bouncing colorful ball + joyful bounce arc */}
          <path d="M26 36 Q48 -14 74 20" fill="none" stroke="#EC4899" strokeWidth="3.5" strokeDasharray="6 5" strokeLinecap="round" className="sf-ab-dash-flow" />
          <g className="sf-ab-ball-bounce">
            <circle cx="74" cy="22" r="18" fill="#FACC15" stroke="#CA8A04" strokeWidth="2.5" />
            <path d="M60 14 Q74 26 88 14" fill="none" stroke="#EF4444" strokeWidth="4" />
            <path d="M60 30 Q74 18 88 30" fill="none" stroke="#3B82F6" strokeWidth="4" />
          </g>
        </g>
      );
    case 'run':
    default:
      return (
        <g transform={`translate(${x}, ${y})`}>
          {/* Animated speed motion lines behind + forward sprint chevron */}
          <g className="sf-ab-run-stride">
            <line x1="-84" y1="-10" x2="-46" y2="-10" stroke="#F97316" strokeWidth="5" strokeLinecap="round" />
            <line x1="-92" y1="8" x2="-48" y2="8" stroke="#FB923C" strokeWidth="5" strokeLinecap="round" />
            <line x1="-80" y1="26" x2="-46" y2="26" stroke="#FDBA74" strokeWidth="4.5" strokeLinecap="round" />
          </g>
          <g className="sf-ab-arrow-right">
            <path d="M46 4 L64 16 L46 28 M62 4 L80 16 L62 28" fill="none" stroke="#EA580C" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>
      );
  }
}

/**
 * Verb Action Scene composer for Section 4 (4.1A Present, 4.1B Imperative, 4.1C First-Person, 4.2 गच्छामि/गच्छतु).
 */
function renderVerbActionScene(
  media: AbhyasaMediaRef,
  mode: 'action-present' | 'action-imperative' | 'action-self',
) {
  const setting = media.settingId ?? 'schoolyard';
  const verb = media.actionVerb ?? 'go';
  const subjectId = media.subjectId ?? 'male-balakah';
  const actorAnim = getVerbActorAnimClass(verb);
  const vIdx = media.characterVariant ?? 0;
  const selfHalos = ['#FEF08A', '#FDE68A', '#DCFCE7', '#FFE4E6', '#E0F2FE'];
  const impHalos = ['#DBEAFE', '#E0E7FF', '#CCFBF1', '#FCE7F3', '#FEF3C7'];

  if (mode === 'action-self') {
    // Full two-person conversation: matching-gender questioner asks, right actor answers in golden self halo (अहम् ... -मि)
    const actorStyle = CHARACTER_STYLES[subjectId] ?? CHARACTER_STYLES['male-balakah'];
    const questionerStyle: CharacterStyle = {
      shirt: actorStyle.isFemale ? '#EC4899' : '#0EA5E9',
      accent: DIALOGUE_PALETTES[vIdx % DIALOGUE_PALETTES.length].accent,
      hair: '#1E293B',
      skin: '#E6A87C',
      prop: 'none',
      isFemale: actorStyle.isFemale,
      isChild: true,
    };
    const askColor = actorStyle.isFemale ? '#DB2777' : '#0284C7';
    return (
      <g>
        {renderBackdrop(setting, true)}
        {/* Left: Questioner facing right asking "What are you doing?" */}
        <g className="sf-ab-speaker-bob">
          {renderCharacterSprite(questionerStyle, 0.96, 62, 156, 'right')}
        </g>
        {renderSpeechBubble(82, 70, 'ask', askColor, 'down-left', 0.8)}
        <path d="M108 104 Q142 84 176 100" fill="none" stroke={askColor} strokeWidth="3.5" strokeDasharray="6 6" className="sf-ab-dash-flow" />
        <polygon points="183,103 171,105 177,94" fill={askColor} />
        {/* Right: Highlighted self-actor in reply halo actually performing the animated action */}
        <circle cx="246" cy="128" r="76" fill={selfHalos[vIdx % selfHalos.length]} opacity="0.64" className="sf-ab-near-pulse" />
        <circle cx="246" cy="128" r="58" fill="#FFFFFF" opacity="0.64" />
        <g className={actorAnim}>
          {renderSubject(subjectId, 1.18, 232, 142, verb === 'go' || verb === 'run' ? 'right' : 'left')}
        </g>
        <g transform="translate(46, 0) scale(0.88)">
          {renderVerbActionOverlay(verb, 230, 144, setting)}
        </g>
        {renderSpeechBubble(284, 48, 'reply', '#D97706', 'down-right', 0.78, 'sf-ab-delay-2')}
      </g>
    );
  }

  if (mode === 'action-imperative') {
    // Teacher/guide on left politely directing actor on right with blue-gold wave + speech bubble (आदेशात्मक -तु)
    const guideStyle = CHARACTER_STYLES['female-shikshika'];
    return (
      <g>
        {renderBackdrop(setting, true)}
        <circle cx="262" cy="130" r="68" fill={impHalos[vIdx % impHalos.length]} opacity="0.7" className="sf-ab-near-pulse" />
        {/* Guide facing RIGHT gesturing respectfully */}
        <g className="sf-ab-speaker-bob">
          {renderCharacterSprite(guideStyle, 1.04, 86, 150, 'right')}
          <g className="sf-ab-point-nudge">
            <path d="M112 152 L152 138" stroke="#DDA074" strokeWidth="8" strokeLinecap="round" />
          </g>
        </g>
        {renderSpeechBubble(118, 56, 'command', '#2563EB', 'down-left', 0.84)}
        {/* Polite request/command wave */}
        <path d="M138 98 Q174 74 208 96" fill="none" stroke="#2563EB" strokeWidth="4.5" strokeLinecap="round" strokeDasharray="6 5" className="sf-ab-dash-flow" />
        <polygon points="215,100 202,101 209,89" fill="#2563EB" />
        <g className={actorAnim}>
          {renderSubject(subjectId, 1.18, 252, 144, verb === 'go' || verb === 'run' ? 'right' : 'left')}
        </g>
        <g transform="scale(0.84) translate(54, 24)">
          {renderVerbActionOverlay(verb, 260, 128, setting)}
        </g>
      </g>
    );
  }

  // action-present (वर्तमानकालः -ति): clear animated storybook observation scene
  return (
    <g>
      {renderBackdrop(setting, true)}
      <circle cx="188" cy="128" r="76" fill={impHalos[vIdx % impHalos.length]} opacity="0.58" />
      <circle cx="188" cy="128" r="58" fill="#FFFFFF" opacity="0.72" />
      <g className={actorAnim}>
        {renderSubject(subjectId, 1.32, 184, 140, verb === 'go' || verb === 'run' ? 'right' : verb === 'come' ? 'left' : 'center')}
      </g>
      {renderVerbActionOverlay(verb, 198, 128, setting)}
    </g>
  );
}

/**
 * Grammatical Gender pedestal scene for Topic 4.3 (वस्तूनां लिङ्गभेदः).
 * Color-coded purely visually (blue crest = पुल्लिङ्गम्, rose crest = स्त्रीलिङ्गम्, amber crest = नपुंसकलिङ्गम्).
 */
function renderGenderBadgeScene(media: AbhyasaMediaRef) {
  const tag = media.genderTag ?? 'neuter';
  const palette =
    tag === 'masculine'
      ? { bg: '#DBEAFE', ring: '#2563EB', badge: '#1D4ED8' }
      : tag === 'feminine'
        ? { bg: '#FCE7F3', ring: '#DB2777', badge: '#BE185D' }
        : { bg: '#FEF3C7', ring: '#D97706', badge: '#B45309' };

  return (
    <g>
      <rect width="400" height="240" fill={palette.bg} />
      <circle cx="200" cy="122" r="88" fill="#FFFFFF" opacity="0.82" stroke={palette.ring} strokeWidth="5" />
      {renderSubject(media.subjectId, 1.56, 200, 126)}
      {/* Clean geometric gender indicator medallion (zero words!) */}
      <g transform="translate(332, 54)">
        <circle cx="0" cy="0" r="26" fill={palette.badge} stroke="#FFFFFF" strokeWidth="4" />
        {tag === 'masculine' && (
          <g stroke="#FFFFFF" strokeWidth="3.5" fill="none" strokeLinecap="round">
            <circle cx="-3" cy="4" r="8" />
            <line x1="3" y1="-2" x2="11" y2="-10" />
            <polyline points="5,-10 11,-10 11,-4" />
          </g>
        )}
        {tag === 'feminine' && (
          <g stroke="#FFFFFF" strokeWidth="3.5" fill="none" strokeLinecap="round">
            <circle cx="0" cy="-4" r="8" />
            <line x1="0" y1="4" x2="0" y2="14" />
            <line x1="-5" y1="10" x2="5" y2="10" />
          </g>
        )}
        {tag === 'neuter' && (
          <g stroke="#FFFFFF" strokeWidth="3.5" fill="none" strokeLinecap="round">
            <rect x="-8" y="-8" width="16" height="16" rx="4" />
            <circle cx="0" cy="0" r="3" fill="#FFFFFF" />
          </g>
        )}
      </g>
    </g>
  );
}

/**
 * Plural (बहुवचनम् = 3 items, NEVER 2!) scene composer for 4.3+, 4.4, 4.5, 4.6, 4.7.
 */
function renderPluralScene(
  media: AbhyasaMediaRef,
  mode: 'plural-distant' | 'plural-nearby' | 'plural-compare',
) {
  const setting = media.settingId ?? 'garden';

  if (mode === 'plural-compare') {
    // Left box: 1 item (एकवचनम्) -> Arrow -> Right box: 3 items (बहुवचनम्, ZERO dual!)
    return (
      <g>
        {renderBackdrop(setting, true)}
        {/* Single item box */}
        <rect x="22" y="40" width="132" height="160" rx="22" fill="#FFFFFF" fillOpacity="0.88" stroke="#0284C7" strokeWidth="3.5" />
        {renderSubject(media.subjectId, 1.14, 88, 122)}
        {/* Animated transformation arrow */}
        <g className="sf-ab-arrow-right">
          <path d="M162 120 L196 120 M186 110 L198 120 L186 130" fill="none" stroke="#10B981" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        {/* Three-item plural cluster box (3 items = unmistakable बहुवचनम्!) */}
        <rect x="206" y="40" width="172" height="160" rx="22" fill="#ECFDF5" fillOpacity="0.92" stroke="#10B981" strokeWidth="4" />
        <g className="sf-ab-every-pop">{renderSubject(media.subjectId, 0.72, 250, 92)}</g>
        <g className="sf-ab-every-pop sf-ab-delay-1">{renderSubject(media.subjectId, 0.72, 334, 92)}</g>
        <g className="sf-ab-every-pop sf-ab-delay-2">{renderSubject(media.subjectId, 0.76, 292, 152)}</g>
      </g>
    );
  }

  if (mode === 'plural-nearby') {
    // Close-up presenter beside 3 nearby figures/objects (एते / एताः / एतानि)
    return (
      <g>
        {renderBackdrop(setting, true)}
        <ellipse cx="276" cy="136" rx="102" ry="74" fill="#FFFFFF" opacity="0.62" />
        {renderForegroundPointer(true)}
        {renderSubject(media.subjectId, 0.88, 224, 126)}
        {renderSubject(media.subjectId, 0.88, 326, 126)}
        {renderSubject(media.subjectId, 0.96, 276, 152)}
      </g>
    );
  }

  // plural-distant: Foreground pointer pointing to 3 distant figures/objects (ते / ताः / तानि)
  return (
    <g>
      {renderBackdrop(setting, false)}
      <ellipse cx="290" cy="108" rx="82" ry="48" fill="#FFFFFF" opacity="0.52" />
      {renderSubject(media.subjectId, 0.56, 248, 102)}
      {renderSubject(media.subjectId, 0.56, 332, 102)}
      {renderSubject(media.subjectId, 0.62, 290, 118)}
      {renderForegroundPointer(false)}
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

      {(mode === 'confirm-yes' || mode === 'confirm-no' || mode === 'confirm-ask') &&
        renderConfirmScene(media, mode)}

      {(mode === 'presence-yes' || mode === 'presence-no') &&
        renderPresenceScene(media, mode === 'presence-yes')}

      {(mode === 'location-here' ||
        mode === 'location-there' ||
        mode === 'location-where' ||
        mode === 'location-elsewhere' ||
        mode === 'location-everywhere') &&
        renderLocationScene(media, mode)}

      {(mode === 'possession' || mode === 'possession-ask') &&
        renderPossessionScene(media, mode === 'possession-ask')}

      {(mode === 'action-present' || mode === 'action-imperative' || mode === 'action-self') &&
        renderVerbActionScene(media, mode)}

      {mode === 'gender-badge' && renderGenderBadgeScene(media)}

      {(mode === 'plural-distant' || mode === 'plural-nearby' || mode === 'plural-compare') &&
        renderPluralScene(media, mode)}

      {mode === 'distant' && (
        <g>
          {renderBackdrop(media.settingId ?? 'garden', false)}
          {/* Soft sunlit highlight behind the distant subject so it's unmistakable even on phones */}
          <circle cx="294" cy="108" r="46" fill="#FFFFFF" opacity="0.52" className="sf-ab-near-pulse" />
          {/* Enhanced Lesson 1.2 distant-focus ring, ground ripple & curved sightline arc */}
          {media.animatedClip && (
            <g>
              <ellipse
                cx="294"
                cy="154"
                rx="38"
                ry="9"
                fill="none"
                stroke="#0284C7"
                strokeWidth="2.5"
                opacity="0.55"
                className="sf-ab-story-ring"
              />
              <circle
                cx="294"
                cy="108"
                r="52"
                fill="none"
                stroke="#0284C7"
                strokeWidth="3.2"
                opacity="0.7"
                className="sf-ab-story-ring"
              />
              <circle
                cx="294"
                cy="108"
                r="45"
                fill="#BAE6FD"
                opacity="0.22"
                className="sf-ab-story-glow"
              />
              <path
                d="M 152 146 Q 204 66 254 84"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="6.5"
                strokeLinecap="round"
                opacity="0.72"
              />
              <path
                d="M 152 146 Q 204 66 254 84"
                fill="none"
                stroke="#0284C7"
                strokeWidth="3.6"
                strokeLinecap="round"
                strokeDasharray="8 7"
                className="sf-ab-dash-flow"
              />
              <polygon
                points="262,88 247,89 253,76"
                fill="#0284C7"
                stroke="#FFFFFF"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </g>
          )}
          {/* Distant subject scaled smaller in the upper-right background */}
          <g className="sf-ab-far-bob">{renderSubject(media.subjectId, 0.72, 294, 108)}</g>
          {/* Foreground child in lower-left pointing clearly toward the distant subject */}
          {renderForegroundPointer(false, 'ask', Boolean(media.animatedClip))}
        </g>
      )}

      {mode === 'nearby' && (
        <g>
          {renderBackdrop(media.settingId ?? 'courtyard', true)}
          {/* Warm close pulsing halo around nearby subject */}
          <circle cx="272" cy="134" r="72" fill="#FFFFFF" opacity="0.62" className="sf-ab-near-pulse" />
          {/* Foreground child standing right next to subject presenting it */}
          {renderForegroundPointer(true)}
          {/* Large, close, immediate subject */}
          {renderSubject(media.subjectId, 1.44, 272, 138)}
        </g>
      )}

      {mode === 'portrait' && (() => {
        // Distinct neutral pastel pedestals per object (zero gender leak for Topic 4.3 किं लिङ्गम्?)
        const key = media.subjectId || 'def';
        let h = 0;
        for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
        const neutralPedestals: [string, string][] = [
          ['#F8FAFC', '#E2E8F0'],
          ['#FFFBEB', '#FEF3C7'],
          ['#ECFDF5', '#D1FAE5'],
          ['#F5F3FF', '#EDE9FE'],
          ['#FFF1F2', '#FFE4E6'],
          ['#ECFEFF', '#CFFAFE'],
          ['#F7FEE7', '#ECFCCB'],
        ];
        const [pInner, pOuter] = neutralPedestals[h % neutralPedestals.length];
        return (
          <g>
            <defs>
              <radialGradient id={`port-bg-${key}`} cx="50%" cy="38%" r="68%">
                <stop offset="0%" stopColor={pInner} />
                <stop offset="100%" stopColor={pOuter} />
              </radialGradient>
            </defs>
            <rect width="400" height="240" fill={`url(#port-bg-${key})`} />
            <circle cx="200" cy="122" r="88" fill="#FFFFFF" opacity="0.78" />
            {media.animatedClip && (
              <circle
                cx="200"
                cy="122"
                r="88"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="5"
                opacity="0.75"
                className="sf-ab-story-glow"
              />
            )}
            <g className={media.animatedClip ? 'sf-ab-speaker-bob' : undefined}>
              {renderSubject(media.subjectId, compact ? 1.82 : 1.72, 200, 132)}
            </g>
          </g>
        );
      })()}
    </svg>
  );
};
