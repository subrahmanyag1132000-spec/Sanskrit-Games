import type { SanskritWord } from '../src/data/sanskritData.ts';
import { toDevanagariNumeral } from '../src/data/sanskritNumbersData.ts';

export interface NumberVisualSpec {
  svg: string;
  motionSummary: string;
}

type ObjectKind =
  | 'mango'
  | 'ball'
  | 'butterfly'
  | 'flower'
  | 'apple'
  | 'gem'
  | 'lantern'
  | 'balloon'
  | 'star';

interface Palette {
  bg: string;
  bgAccent: string;
  barFill: string;
  barStroke: string;
  barLight: string;
  badgeBg: string;
  badgeText: string;
  captionText: string;
}

const DECADE_THEMES: Record<number, { kind: ObjectKind; plural: string; singular: string; palette: Palette }> = {
  1: {
    kind: 'star',
    singular: 'star',
    plural: 'stars',
    palette: {
      bg: '#FFFBEB',
      bgAccent: '#FEF3C7',
      barFill: '#F59E0B',
      barStroke: '#B45309',
      barLight: '#FDE68A',
      badgeBg: '#FEF3C7',
      badgeText: '#92400E',
      captionText: '#B45309',
    },
  },
  2: {
    kind: 'mango',
    singular: 'mango',
    plural: 'mangoes',
    palette: {
      bg: '#FFF7ED',
      bgAccent: '#FFEDD5',
      barFill: '#F97316',
      barStroke: '#C2410C',
      barLight: '#FED7AA',
      badgeBg: '#FFEDD5',
      badgeText: '#9A3412',
      captionText: '#C2410C',
    },
  },
  3: {
    kind: 'ball',
    singular: 'colourful ball',
    plural: 'colourful balls',
    palette: {
      bg: '#EFF6FF',
      bgAccent: '#DBEAFE',
      barFill: '#3B82F6',
      barStroke: '#1D4ED8',
      barLight: '#BFDBFE',
      badgeBg: '#DBEAFE',
      badgeText: '#1E40AF',
      captionText: '#1D4ED8',
    },
  },
  4: {
    kind: 'butterfly',
    singular: 'butterfly',
    plural: 'butterflies',
    palette: {
      bg: '#F5F3FF',
      bgAccent: '#EDE9FE',
      barFill: '#8B5CF6',
      barStroke: '#6D28D9',
      barLight: '#DDD6FE',
      badgeBg: '#EDE9FE',
      badgeText: '#5B21B6',
      captionText: '#6D28D9',
    },
  },
  5: {
    kind: 'flower',
    singular: 'flower',
    plural: 'flowers',
    palette: {
      bg: '#FDF2F8',
      bgAccent: '#FCE7F3',
      barFill: '#EC4899',
      barStroke: '#BE185D',
      barLight: '#FBCFE8',
      badgeBg: '#FCE7F3',
      badgeText: '#9D174D',
      captionText: '#BE185D',
    },
  },
  6: {
    kind: 'apple',
    singular: 'apple',
    plural: 'apples',
    palette: {
      bg: '#FEF2F2',
      bgAccent: '#FEE2E2',
      barFill: '#EF4444',
      barStroke: '#B91C1C',
      barLight: '#FECACA',
      badgeBg: '#FEE2E2',
      badgeText: '#991B1B',
      captionText: '#B91C1C',
    },
  },
  7: {
    kind: 'gem',
    singular: 'gem',
    plural: 'gems',
    palette: {
      bg: '#F0FDFA',
      bgAccent: '#CCFBF1',
      barFill: '#14B8A6',
      barStroke: '#0F766E',
      barLight: '#99F6E4',
      badgeBg: '#CCFBF1',
      badgeText: '#115E59',
      captionText: '#0F766E',
    },
  },
  8: {
    kind: 'lantern',
    singular: 'lantern',
    plural: 'lanterns',
    palette: {
      bg: '#FFFBEB',
      bgAccent: '#FEF3C7',
      barFill: '#D97706',
      barStroke: '#92400E',
      barLight: '#FDE68A',
      badgeBg: '#FEF3C7',
      badgeText: '#78350F',
      captionText: '#92400E',
    },
  },
  9: {
    kind: 'star',
    singular: 'star',
    plural: 'stars',
    palette: {
      bg: '#F0F9FF',
      bgAccent: '#E0F2FE',
      barFill: '#0284C7',
      barStroke: '#0369A1',
      barLight: '#BAE6FD',
      badgeBg: '#E0F2FE',
      badgeText: '#075985',
      captionText: '#0369A1',
    },
  },
};

const MULTI_COLORS = ['#EF4444', '#2563EB', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#F97316', '#14B8A6'] as const;
const MULTI_LIGHT = ['#FCA5A5', '#93C5FD', '#6EE7B7', '#FDE68A', '#C4B5FD', '#F9A8D4', '#67E8F9', '#FDBA74', '#5EEAD4'] as const;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapNumberSvg(
  bg: string,
  css: string,
  body: string,
  title: string,
  meta: { value: number; tens?: number; ones?: number; hundreds?: number; items?: number },
): string {
  const minCss = css.replace(/\s+/g, ' ').trim();
  const minBody = body.replace(/\n\s+/g, '').trim();
  const attrs = [
    `data-number-value="${meta.value}"`,
    meta.items !== undefined ? `data-item-count="${meta.items}"` : '',
    meta.tens !== undefined ? `data-tens="${meta.tens}"` : '',
    meta.ones !== undefined ? `data-ones="${meta.ones}"` : '',
    meta.hundreds !== undefined ? `data-hundreds="${meta.hundreds}"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" role="img" aria-label="${escapeXml(title)}" ${attrs}><style>@media(prefers-reduced-motion:reduce){*{animation:none!important}}${minCss}</style><rect x="4" y="4" width="232" height="232" rx="36" fill="${bg}"/>${minBody}</svg>`;
}

/**
 * Renders a crisp, child-friendly vector illustration centered at (0, 0) in a ~[-20, 20] coordinate box.
 * Scaled cleanly with transform="translate(cx, cy) scale(s)".
 */
function renderObjectGlyph(kind: ObjectKind, idx: number): string {
  const c = MULTI_COLORS[idx % MULTI_COLORS.length];
  const cl = MULTI_LIGHT[idx % MULTI_LIGHT.length];

  switch (kind) {
    case 'mango':
      return `<path d="M-2 -14 C10 -15 16 -4 13 8 C10 17 -2 19 -10 13 C-16 8 -14 -9 -2 -14 Z" fill="#F59E0B" stroke="#B45309" stroke-width="1.8"/><path d="M-8 6 C-9 -3 -5 -10 2 -11 C5 -11 7 -9 8 -6 C2 -6 -3 -1 -4 7 Z" fill="#FDE68A" opacity=".7"/><path d="M-2 -14 Q0 -19 4 -19" stroke="#78350F" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M2 -16 Q11 -21 15 -14 Q8 -10 2 -16 Z" fill="#16A34A"/>`;
    case 'ball':
      return `<circle cx="0" cy="0" r="15" fill="${c}" stroke="#1E293B" stroke-opacity=".16" stroke-width="1.5"/><path d="M-11 -9 Q0 -3 11 -9" stroke="#FFF" stroke-width="3" stroke-linecap="round" fill="none" opacity=".75"/><path d="M-12 7 Q0 1 12 7" stroke="${cl}" stroke-width="3" stroke-linecap="round" fill="none" opacity=".8"/><circle cx="-5" cy="-6" r="3" fill="#FFF" opacity=".55"/>`;
    case 'butterfly':
      return `<ellipse cx="-8" cy="-4" rx="9" ry="7" transform="rotate(-18 -8 -4)" fill="${c}"/><ellipse cx="8" cy="-4" rx="9" ry="7" transform="rotate(18 8 -4)" fill="${c}"/><ellipse cx="-6" cy="7" rx="6.5" ry="5.5" transform="rotate(14 -6 7)" fill="${cl}"/><ellipse cx="6" cy="7" rx="6.5" ry="5.5" transform="rotate(-14 6 7)" fill="${cl}"/><circle cx="-9" cy="-5" r="2.2" fill="#FFF" opacity=".8"/><circle cx="9" cy="-5" r="2.2" fill="#FFF" opacity=".8"/><rect x="-2.2" y="-9" width="4.4" height="19" rx="2.2" fill="#334155"/><path d="M-1 -9 Q-5 -16 -8 -15 M1 -9 Q5 -16 8 -15" stroke="#334155" stroke-width="1.4" stroke-linecap="round" fill="none"/>`;
    case 'flower': {
      const petals = [0, 72, 144, 216, 288]
        .map(
          (deg) =>
            `<ellipse cx="0" cy="-9.5" rx="5.2" ry="7.8" transform="rotate(${deg})" fill="${c}" stroke="#FFF" stroke-width=".8"/>`,
        )
        .join('');
      return `${petals}<circle cx="0" cy="0" r="5.5" fill="#FACC15" stroke="#CA8A04" stroke-width="1.2"/>`;
    }
    case 'apple':
      return `<path d="M0 -11 C7 -15 15 -9 14 2 C13 12 7 16 1 14 C-1 13 -1 13 -1 14 C-7 16 -13 12 -14 2 C-15 -9 -7 -15 0 -11 Z" fill="#EF4444" stroke="#B91C1C" stroke-width="1.6"/><ellipse cx="-6" cy="-3" rx="2.6" ry="5.5" transform="rotate(-14 -6 -3)" fill="#FFF" opacity=".45"/><path d="M0 -11 Q1 -17 4 -18" stroke="#78350F" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M2 -14 Q10 -19 13 -12 Q7 -9 2 -14 Z" fill="#16A34A"/>`;
    case 'gem':
      return `<polygon points="0,-16 13,-4 8,14 -8,14 -13,-4" fill="${c}" stroke="#1E293B" stroke-opacity=".18" stroke-width="1.4"/><polygon points="0,-16 7,-4 0,14 -7,-4" fill="${cl}" opacity=".55"/><polygon points="-13,-4 13,-4 0,-16" fill="#FFF" opacity=".28"/>`;
    case 'lantern':
      return `<rect x="-5" y="-15" width="10" height="3.2" rx="1.5" fill="#92400E"/><ellipse cx="0" cy="-1" rx="12" ry="12.5" fill="#F97316" stroke="#C2410C" stroke-width="1.5"/><ellipse cx="0" cy="-1" rx="6.5" ry="12" fill="#FDE047" opacity=".55"/><rect x="-5" y="10.5" width="10" height="3.2" rx="1.5" fill="#92400E"/><line x1="0" y1="13.7" x2="0" y2="18.5" stroke="#DC2626" stroke-width="2" stroke-linecap="round"/>`;
    case 'balloon':
      return `<path d="M0 13 Q-3 18 2 22" stroke="#64748B" stroke-width="1.4" fill="none" stroke-linecap="round"/><ellipse cx="0" cy="-2" rx="12" ry="14" fill="${c}" stroke="#1E293B" stroke-opacity=".14" stroke-width="1.2"/><polygon points="-2.5,11.5 2.5,11.5 0,14.5" fill="${c}"/><ellipse cx="-4.5" cy="-7" rx="2.8" ry="5" transform="rotate(-16 -4.5 -7)" fill="#FFF" opacity=".5"/>`;
    case 'star':
      return `<polygon points="0,-16 4.4,-5.4 15.6,-4.6 7,2.8 9.8,14 0,8 -9.8,14 -7,2.8 -15.6,-4.6 -4.4,-5.4" fill="#F59E0B" stroke="#B45309" stroke-width="1.5" stroke-linejoin="round"/><polygon points="0,-11 2.7,-4 9.5,-3.3 4.3,1.3 6,8.2 0,4.7 -6,8.2 -4.3,1.3 -9.5,-3.3 -2.7,-4" fill="#FEF08A" opacity=".75"/>`;
  }
}

function renderNumeralHeader(devNumeral: string, palette: Palette, rightFormula?: string): string {
  const pillW = devNumeral.length >= 4 ? 76 : devNumeral.length === 3 ? 62 : 48;
  return `
    <rect x="18" y="16" width="${pillW}" height="30" rx="15" fill="${palette.badgeBg}" stroke="${palette.barStroke}" stroke-opacity=".2" stroke-width="1.2"/>
    <text x="${18 + pillW / 2}" y="37" text-anchor="middle" font-family="Noto Sans Devanagari,system-ui,sans-serif" font-size="18" font-weight="800" fill="${palette.badgeText}">${escapeXml(devNumeral)}</text>
    ${
      rightFormula
        ? `<text x="220" y="36" text-anchor="end" font-family="Noto Sans Devanagari,system-ui,sans-serif" font-size="14" font-weight="700" fill="${palette.captionText}" opacity=".9">${escapeXml(rightFormula)}</text>`
        : ''
    }
  `;
}

/**
 * Generates exact countable animated visuals for 1 through 10.
 * - 1: 1 golden mango
 * - 2: 2 golden mangoes
 * - 3: 3 colourful balls
 * - 4: 4 fluttering butterflies
 * - 5: 5 blooming flowers
 * - 6: 6 red apples
 * - 7: 7 rainbow gems
 * - 8: 8 glowing lanterns
 * - 9: 9 floating balloons
 * - 10: 10 golden stars in a crisp 2×5 ten-frame
 */
function buildSmallNumber1To10(word: SanskritWord, n: number): NumberVisualSpec {
  const devNum = toDevanagariNumeral(n);
  const specMap: Record<
    number,
    { kind: ObjectKind; label: string; bg: string; palette: Palette; coords: Array<[number, number]>; scale: number; anim: 'sway' | 'bounce' | 'flutter' | 'twinkle' }
  > = {
    1: {
      kind: 'mango',
      label: '1 ripe golden mango gently swaying',
      bg: '#FFFBEB',
      palette: DECADE_THEMES[2].palette,
      coords: [[120, 128]],
      scale: 2.85,
      anim: 'sway',
    },
    2: {
      kind: 'mango',
      label: '2 ripe golden mangoes gently swaying side by side',
      bg: '#FFF7ED',
      palette: DECADE_THEMES[2].palette,
      coords: [[78, 128], [162, 128]],
      scale: 2.15,
      anim: 'sway',
    },
    3: {
      kind: 'ball',
      label: '3 colourful balls bouncing gently one by one',
      bg: '#EFF6FF',
      palette: DECADE_THEMES[3].palette,
      coords: [[64, 146], [120, 102], [176, 146]],
      scale: 1.75,
      anim: 'bounce',
    },
    4: {
      kind: 'butterfly',
      label: '4 colourful butterflies fluttering softly in a 2×2 group',
      bg: '#F5F3FF',
      palette: DECADE_THEMES[4].palette,
      coords: [[76, 100], [164, 100], [76, 168], [164, 168]],
      scale: 1.65,
      anim: 'flutter',
    },
    5: {
      kind: 'flower',
      label: '5 blooming flowers swaying gently in a garden cluster',
      bg: '#FDF2F8',
      palette: DECADE_THEMES[5].palette,
      coords: [[80, 96], [160, 96], [56, 162], [120, 162], [184, 162]],
      scale: 1.48,
      anim: 'sway',
    },
    6: {
      kind: 'apple',
      label: '6 crisp red apples bobbing sequentially in 2 rows of 3',
      bg: '#FEF2F2',
      palette: DECADE_THEMES[6].palette,
      coords: [[64, 102], [120, 102], [176, 102], [64, 166], [120, 166], [176, 166]],
      scale: 1.42,
      anim: 'bounce',
    },
    7: {
      kind: 'gem',
      label: '7 rainbow gems sparkling sequentially (4 + 3)',
      bg: '#F0FDFA',
      palette: DECADE_THEMES[7].palette,
      coords: [[54, 102], [98, 102], [142, 102], [186, 102], [76, 166], [120, 166], [164, 166]],
      scale: 1.32,
      anim: 'twinkle',
    },
    8: {
      kind: 'lantern',
      label: '8 glowing festive lanterns swaying gently in 2 rows of 4',
      bg: '#FFFBEB',
      palette: DECADE_THEMES[8].palette,
      coords: [[52, 102], [97, 102], [143, 102], [188, 102], [52, 168], [97, 168], [143, 168], [188, 168]],
      scale: 1.24,
      anim: 'sway',
    },
    9: {
      kind: 'balloon',
      label: '9 colourful balloons floating softly in a 3×3 grid',
      bg: '#F0F9FF',
      palette: DECADE_THEMES[9].palette,
      coords: [
        [66, 86], [120, 86], [174, 86],
        [66, 138], [120, 138], [174, 138],
        [66, 190], [120, 190], [174, 190],
      ],
      scale: 1.05,
      anim: 'bounce',
    },
    10: {
      kind: 'star',
      label: '10 golden stars twinkling sequentially inside a clear 2×5 ten-frame',
      bg: '#FFFBEB',
      palette: DECADE_THEMES[1].palette,
      coords: [
        [48, 108], [84, 108], [120, 108], [156, 108], [192, 108],
        [48, 158], [84, 158], [120, 158], [156, 158], [192, 158],
      ],
      scale: 1.02,
      anim: 'twinkle',
    },
  };

  const cfg = specMap[n];
  const css =
    cfg.anim === 'bounce'
      ? `.it{animation:bn 2.2s ease-in-out infinite}@keyframes bn{0%,100%{transform:translateY(0)}45%{transform:translateY(-7px)}}`
      : cfg.anim === 'flutter'
        ? `.it{transform-box:fill-box;transform-origin:center;animation:fl 2.4s ease-in-out infinite}@keyframes fl{0%,100%{transform:translateY(0) scaleX(1)}35%{transform:translateY(-5px) scaleX(.84)}70%{transform:translateY(-2px) scaleX(1.04)}}`
        : cfg.anim === 'twinkle'
          ? `.it{transform-box:fill-box;transform-origin:center;animation:tw 2.5s ease-in-out infinite}@keyframes tw{0%,100%{transform:scale(.9);opacity:.82}45%{transform:scale(1.13);opacity:1}}`
          : `.it{transform-box:fill-box;transform-origin:center;animation:sw 2.6s ease-in-out infinite}@keyframes sw{0%,100%{transform:rotate(-5deg) translateY(0)}50%{transform:rotate(5deg) translateY(-4px)}}`;

  const tenFrameBox =
    n === 10
      ? `<rect x="22" y="76" width="196" height="114" rx="22" fill="#FEF3C7" stroke="#F59E0B" stroke-width="2" stroke-dasharray="6 4"/>`
      : `<circle cx="120" cy="134" r="76" fill="${cfg.palette.bgAccent}" opacity=".55"/>`;

  const itemsSvg = cfg.coords
    .map(([x, y], i) => {
      const delay = (i * 0.16).toFixed(2);
      return `<g transform="translate(${x} ${y})"><g class="it" style="animation-delay:${delay}s"><g transform="scale(${cfg.scale})">${renderObjectGlyph(cfg.kind, i)}</g></g></g>`;
    })
    .join('');

  const body = `
    ${tenFrameBox}
    ${renderNumeralHeader(devNum, cfg.palette)}
    ${itemsSvg}
  `;

  return {
    motionSummary: cfg.label,
    svg: wrapNumberSvg(cfg.bg, css, body, `${word.devanagari} (${devNum}) — ${cfg.label}`, {
      value: n,
      items: n,
    }),
  };
}

/**
 * Generates exact countable animated visuals for 11 through 20:
 * - 11..19: One full 2×5 Ten-Frame (10 golden stars) + exact 1..9 illustrated objects below (10 + ones = n)
 * - 20: Two full 2×5 Ten-Frames (10 + 10 = 20 individual countable stars)
 */
function buildTeenNumber11To20(word: SanskritWord, n: number): NumberVisualSpec {
  const devNum = toDevanagariNumeral(n);
  const palette = n === 20 ? DECADE_THEMES[2].palette : DECADE_THEMES[1].palette;
  const css = `.it{transform-box:fill-box;transform-origin:center;animation:pop 2.6s ease-in-out infinite}@keyframes pop{0%,100%{transform:scale(.92);opacity:.85}45%{transform:scale(1.12);opacity:1}}`;

  if (n === 20) {
    const stars: string[] = [];
    const trayYs = [62, 140];
    let idx = 0;
    for (const ty of trayYs) {
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 5; c++) {
          const cx = 44 + c * 36;
          const cy = ty + 20 + r * 30;
          stars.push(
            `<g transform="translate(${cx} ${cy})"><g class="it" style="animation-delay:${(idx * 0.08).toFixed(2)}s"><g transform="scale(.78)">${renderObjectGlyph('star', idx)}</g></g></g>`,
          );
          idx++;
        }
      }
    }

    const body = `
      ${renderNumeralHeader(devNum, palette, '१० + १०')}
      <rect x="20" y="60" width="200" height="70" rx="16" fill="#FFEDD5" stroke="#F97316" stroke-width="1.6"/>
      <text x="209" y="100" text-anchor="end" font-family="Noto Sans Devanagari,system-ui,sans-serif" font-size="11" font-weight="800" fill="#C2410C">१०</text>
      <rect x="20" y="138" width="200" height="70" rx="16" fill="#FFEDD5" stroke="#F97316" stroke-width="1.6"/>
      <text x="209" y="178" text-anchor="end" font-family="Noto Sans Devanagari,system-ui,sans-serif" font-size="11" font-weight="800" fill="#C2410C">१०</text>
      ${stars.join('')}
      <text x="120" y="226" text-anchor="middle" font-family="Noto Sans Devanagari,system-ui,sans-serif" font-size="12" font-weight="700" fill="${palette.captionText}">१० + १० = २०</text>
    `;
    return {
      motionSummary: '20 golden stars arranged clearly in two 2×5 ten-frames (10 + 10)',
      svg: wrapNumberSvg(palette.bg, css, body, `${word.devanagari} (${devNum}) — 20 stars in two groups of 10`, {
        value: 20,
        tens: 2,
        ones: 0,
        items: 20,
      }),
    };
  }

  // 11..19: 10 stars in top 2×5 ten-frame + exact 1..9 themed objects below
  const ones = n - 10;
  const onesKinds: Record<number, { kind: ObjectKind; label: string }> = {
    1: { kind: 'star', label: 'star' },
    2: { kind: 'mango', label: 'mangoes' },
    3: { kind: 'ball', label: 'balls' },
    4: { kind: 'butterfly', label: 'butterflies' },
    5: { kind: 'flower', label: 'flowers' },
    6: { kind: 'apple', label: 'apples' },
    7: { kind: 'gem', label: 'gems' },
    8: { kind: 'lantern', label: 'lanterns' },
    9: { kind: 'balloon', label: 'balloons' },
  };
  const onesInfo = onesKinds[ones];

  const tenStars: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = Math.floor(i / 5);
    const c = i % 5;
    const cx = 44 + c * 35;
    const cy = 78 + r * 30;
    tenStars.push(
      `<g transform="translate(${cx} ${cy})"><g class="it" style="animation-delay:${(i * 0.09).toFixed(2)}s"><g transform="scale(.74)">${renderObjectGlyph('star', i)}</g></g></g>`,
    );
  }

  const onesItems: string[] = [];
  const cols = ones <= 5 ? ones : Math.ceil(ones / 2);
  const rows = ones <= 5 ? 1 : 2;
  const xStep = cols <= 3 ? 44 : cols === 4 ? 42 : 38;
  const yStart = rows === 1 ? 174 : 158;
  const scale = rows === 1 ? 0.96 : 0.78;

  for (let i = 0; i < ones; i++) {
    const r = Math.floor(i / cols);
    const rowItems = r === rows - 1 ? ones - r * cols : cols;
    const c = i % cols;
    const cx = 120 + (c - (rowItems - 1) / 2) * xStep;
    const cy = yStart + r * 34;
    onesItems.push(
      `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})"><g class="it" style="animation-delay:${((10 + i) * 0.09).toFixed(2)}s"><g transform="scale(${scale})">${renderObjectGlyph(onesInfo.kind, i)}</g></g></g>`,
    );
  }

  const onesDev = toDevanagariNumeral(ones);
  const body = `
    ${renderNumeralHeader(devNum, palette, `१० + ${onesDev}`)}
    <rect x="20" y="58" width="200" height="70" rx="16" fill="#FEF3C7" stroke="#F59E0B" stroke-width="1.6"/>
    <text x="210" y="98" text-anchor="end" font-family="Noto Sans Devanagari,system-ui,sans-serif" font-size="11" font-weight="800" fill="#B45309">१०</text>
    ${tenStars.join('')}
    <rect x="20" y="136" width="200" height="74" rx="16" fill="#FFF" fill-opacity=".75" stroke="#F59E0B" stroke-opacity=".45" stroke-width="1.4" stroke-dasharray="5 4"/>
    ${onesItems.join('')}
    <text x="120" y="226" text-anchor="middle" font-family="Noto Sans Devanagari,system-ui,sans-serif" font-size="12" font-weight="700" fill="${palette.captionText}">१० + ${onesDev} = ${devNum}</text>
  `;

  return {
    motionSummary: `10 golden stars in a ten-frame plus ${ones} ${onesInfo.label} (${n} countable objects total)`,
    svg: wrapNumberSvg(palette.bg, css, body, `${word.devanagari} (${devNum}) — 10 + ${ones} = ${n} countable objects`, {
      value: n,
      tens: 1,
      ones,
      items: n,
    }),
  };
}

/**
 * Generates exact structured place-value animated visuals for 21 through 99:
 * - Exact `tens` animated Ten-Bars (each displaying 10 crisp bead segments + "१०" label)
 * - Exact `ones` individually countable themed vector objects (0..9)
 */
function buildPlaceValue21To99(word: SanskritWord, n: number): NumberVisualSpec {
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  const devNum = toDevanagariNumeral(n);
  const devTens = toDevanagariNumeral(tens);
  const devOnes = toDevanagariNumeral(ones);
  const theme = DECADE_THEMES[tens] ?? DECADE_THEMES[2];
  const { palette, kind, singular, plural } = theme;

  const css = `
    .tb{transform-box:fill-box;transform-origin:center;animation:tp 2.8s ease-in-out infinite}
    .ob{transform-box:fill-box;transform-origin:center;animation:bp 2.2s ease-in-out infinite}
    @keyframes tp{0%,100%{transform:translateY(0) scale(1)}45%{transform:translateY(-3px) scale(1.035)}}
    @keyframes bp{0%,100%{transform:scale(.92)}45%{transform:scale(1.12)}}
  `;

  // Render exact `tens` Ten-Bars (2..9 bars). Each bar visually encodes 10 units via 2×5 mini beads + "१०" badge.
  const barCols = tens <= 5 ? tens : Math.ceil(tens / 2);
  const barRows = tens <= 5 ? 1 : 2;
  const hasOnes = ones > 0;

  const barW = barCols <= 3 ? 46 : barCols === 4 ? 42 : 36;
  const barH = barRows === 1 ? (hasOnes ? 72 : 98) : hasOnes ? 44 : 56;
  const gapX = barCols <= 3 ? 14 : barCols === 4 ? 10 : 7;
  const gapY = 8;

  const totalBarAreaH = barRows * barH + (barRows - 1) * gapY;
  const barStartY = hasOnes ? (barRows === 1 ? 66 : 58) : Math.round(134 - totalBarAreaH / 2);

  const tenBarsSvg: string[] = [];
  for (let i = 0; i < tens; i++) {
    const r = Math.floor(i / barCols);
    const colsInRow = r === barRows - 1 ? tens - r * barCols : barCols;
    const c = i % barCols;
    const rowW = colsInRow * barW + (colsInRow - 1) * gapX;
    const x = Math.round(120 - rowW / 2 + c * (barW + gapX));
    const y = barStartY + r * (barH + gapY);

    // Draw 10 micro-dots (2 columns × 5 rows or 5 columns × 2 rows) inside the Ten-Bar to show "10" concretely
    const microDots: string[] = [];
    if (barH >= 64) {
      // 2 cols × 5 rows above label
      const dotR = 2.4;
      for (let d = 0; d < 10; d++) {
        const dc = d % 2;
        const dr = Math.floor(d / 2);
        const dx = x + barW / 2 + (dc === 0 ? -6 : 6);
        const dy = y + 10 + dr * 8.5;
        microDots.push(`<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="${dotR}" fill="#FFF" opacity=".92"/>`);
      }
    } else {
      // Compact 5 cols × 2 rows above label
      const dotR = 1.9;
      for (let d = 0; d < 10; d++) {
        const dc = d % 5;
        const dr = Math.floor(d / 5);
        const dx = x + 6 + dc * ((barW - 12) / 4);
        const dy = y + 9 + dr * 7.5;
        microDots.push(`<circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="${dotR}" fill="#FFF" opacity=".92"/>`);
      }
    }

    const labelY = y + barH - 6;
    tenBarsSvg.push(
      `<g class="tb" style="animation-delay:${(i * 0.14).toFixed(2)}s">
        <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="10" fill="${palette.barFill}" stroke="${palette.barStroke}" stroke-width="1.5"/>
        ${microDots.join('')}
        <text x="${x + barW / 2}" y="${labelY}" text-anchor="middle" font-family="Noto Sans Devanagari,system-ui,sans-serif" font-size="${barH >= 64 ? 13 : 11}" font-weight="800" fill="#FFF">१०</text>
      </g>`,
    );
  }

  // Render exact `ones` individually countable objects (1..9) in the lower tray when ones > 0
  let onesAreaSvg = '';
  if (hasOnes) {
    const trayTop = barRows === 1 ? 148 : 162;
    const trayH = barRows === 1 ? 58 : 48;
    const items: string[] = [];

    if (ones <= 5) {
      const step = ones <= 3 ? 40 : ones === 4 ? 38 : 35;
      const scale = barRows === 1 ? 0.86 : 0.76;
      const cy = trayTop + trayH / 2;
      for (let i = 0; i < ones; i++) {
        const cx = 120 + (i - (ones - 1) / 2) * step;
        items.push(
          `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})"><g class="ob" style="animation-delay:${((tens + i) * 0.12).toFixed(2)}s"><g transform="scale(${scale})">${renderObjectGlyph(kind, i)}</g></g></g>`,
        );
      }
    } else {
      // 6..9 ones in 1 clean single row (compact) or 2 balanced rows
      const cols = Math.ceil(ones / 2);
      const scale = barRows === 1 ? 0.64 : 0.56;
      const stepX = 36;
      const stepY = barRows === 1 ? 26 : 21;
      const startY = trayTop + (trayH - stepY) / 2;
      for (let i = 0; i < ones; i++) {
        const r = Math.floor(i / cols);
        const rowLen = r === 1 ? ones - cols : cols;
        const c = i % cols;
        const cx = 120 + (c - (rowLen - 1) / 2) * stepX;
        const cy = startY + r * stepY;
        items.push(
          `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})"><g class="ob" style="animation-delay:${((tens + i) * 0.11).toFixed(2)}s"><g transform="scale(${scale})">${renderObjectGlyph(kind, i)}</g></g></g>`,
        );
      }
    }

    onesAreaSvg = `
      <rect x="20" y="${trayTop}" width="200" height="${trayH}" rx="14" fill="#FFF" fill-opacity=".82" stroke="${palette.barStroke}" stroke-opacity=".28" stroke-width="1.4" stroke-dasharray="5 4"/>
      ${items.join('')}
    `;
  }

  const formula = hasOnes ? `${devTens} × १० + ${devOnes}` : `${devTens} × १०`;
  const caption = hasOnes ? `${devTens} × १० + ${devOnes} = ${devNum}` : `${devTens} × १० = ${devNum}`;
  const onesText = hasOnes ? ` + ${ones} ${ones === 1 ? singular : plural}` : '';
  const summary = `${tens} animated groups of 10${onesText} clearly showing ${n}`;

  const body = `
    ${renderNumeralHeader(devNum, palette, formula)}
    ${tenBarsSvg.join('')}
    ${onesAreaSvg}
    <text x="120" y="226" text-anchor="middle" font-family="Noto Sans Devanagari,system-ui,sans-serif" font-size="12" font-weight="700" fill="${palette.captionText}">${caption}</text>
  `;

  return {
    motionSummary: summary,
    svg: wrapNumberSvg(palette.bg, css, body, `${word.devanagari} (${devNum}) — ${summary}`, {
      value: n,
      tens,
      ones,
    }),
  };
}

/**
 * Generates milestone large-number animated visuals for preserved 100, 200, 300, and 1000:
 * - 100 (शतम्): 10×10 grid of literally 100 golden tiles animating in a warm wave
 * - 200 (द्विशतम्): 2 animated 100-boards side by side (100 + 100)
 * - 300 (त्रिशतम्): 3 animated 100-boards in balanced formation (3 × 100)
 * - 1000 (सहस्रम्): 10 animated 100-boards in a 2×5 golden gallery (10 × 100)
 */
function buildMilestoneHundredVisual(word: SanskritWord, n: 100 | 200 | 300 | 1000): NumberVisualSpec {
  const devNum = toDevanagariNumeral(n);

  if (n === 100) {
    const palette = DECADE_THEMES[1].palette;
    const css = `.sq{transform-box:fill-box;transform-origin:center;animation:wv 3s ease-in-out infinite}@keyframes wv{0%,100%{opacity:.65;transform:scale(.88)}45%{opacity:1;transform:scale(1.06)}}`;
    const cells: string[] = [];
    // Literally 10 × 10 = 100 individual tiles!
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 10; c++) {
        const x = 44 + c * 15.2;
        const y = 58 + r * 14.6;
        const fill = (r + c) % 2 === 0 ? '#F59E0B' : '#FBBF24';
        const delay = ((r + c) * 0.08).toFixed(2);
        cells.push(
          `<rect class="sq" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="12.4" height="11.8" rx="3" fill="${fill}" style="animation-delay:${delay}s"/>`,
        );
      }
    }
    const body = `
      ${renderNumeralHeader(devNum, palette, '१० × १०')}
      <rect x="36" y="52" width="168" height="158" rx="18" fill="#FEF3C7" stroke="#D97706" stroke-width="2"/>
      ${cells.join('')}
      <text x="120" y="226" text-anchor="middle" font-family="Noto Sans Devanagari,system-ui,sans-serif" font-size="12.5" font-weight="800" fill="#92400E">१० × १० = १०० · शतम्</text>
    `;
    return {
      motionSummary: '10×10 animated grid of 100 gleaming golden tiles rippling in a wave',
      svg: wrapNumberSvg('#FFFBEB', css, body, `${word.devanagari} (१००) — 100 tiles in a 10×10 grid`, {
        value: 100,
        hundreds: 1,
        items: 100,
      }),
    };
  }

  // Helper to draw a crisp miniature 100-board with visible grid lines + bold "१००" badge
  const renderHundredBoard = (
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    stroke: string,
    light: string,
    delaySec: number,
    fontSize: number,
  ): string => {
    const gridLines: string[] = [];
    for (let i = 1; i < 5; i++) {
      const gx = x + (w * i) / 5;
      const gy = y + (h * i) / 5;
      gridLines.push(
        `<line x1="${gx.toFixed(1)}" y1="${y + 4}" x2="${gx.toFixed(1)}" y2="${y + h - 4}" stroke="#FFF" stroke-opacity=".35" stroke-width="1"/>`,
        `<line x1="${x + 4}" y1="${gy.toFixed(1)}" x2="${x + w - 4}" y2="${gy.toFixed(1)}" stroke="#FFF" stroke-opacity=".35" stroke-width="1"/>`,
      );
    }
    return `<g class="hb" style="animation-delay:${delaySec.toFixed(2)}s">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>
      ${gridLines.join('')}
      <rect x="${x + w * 0.16}" y="${y + h * 0.28}" width="${w * 0.68}" height="${h * 0.44}" rx="8" fill="${light}" fill-opacity=".92"/>
      <text x="${x + w / 2}" y="${y + h * 0.58}" text-anchor="middle" font-family="Noto Sans Devanagari,system-ui,sans-serif" font-size="${fontSize}" font-weight="800" fill="${stroke}">१००</text>
    </g>`;
  };

  const css = `.hb{transform-box:fill-box;transform-origin:center;animation:hp 2.6s ease-in-out infinite}@keyframes hp{0%,100%{transform:translateY(0) scale(.97)}45%{transform:translateY(-4px) scale(1.03)}}`;

  if (n === 200) {
    const palette = DECADE_THEMES[9].palette;
    const body = `
      ${renderNumeralHeader(devNum, palette, '१०० + १००')}
      ${renderHundredBoard(22, 74, 88, 108, '#0284C7', '#075985', '#E0F2FE', 0, 22)}
      <text x="120" y="135" text-anchor="middle" font-family="system-ui,sans-serif" font-size="22" font-weight="800" fill="#0369A1">+</text>
      ${renderHundredBoard(130, 74, 88, 108, '#0EA5E9', '#075985', '#E0F2FE', 0.45, 22)}
      <text x="120" y="218" text-anchor="middle" font-family="Noto Sans Devanagari,system-ui,sans-serif" font-size="13" font-weight="800" fill="#075985">२ × १०० = २०० · द्विशतम्</text>
    `;
    return {
      motionSummary: 'Two animated 100-boards side by side clearly illustrating 200 (100 + 100)',
      svg: wrapNumberSvg('#F0F9FF', css, body, `${word.devanagari} (२००) — Two groups of 100`, {
        value: 200,
        hundreds: 2,
      }),
    };
  }

  if (n === 300) {
    const palette = DECADE_THEMES[4].palette;
    const body = `
      ${renderNumeralHeader(devNum, palette, '३ × १००')}
      ${renderHundredBoard(18, 80, 62, 92, '#8B5CF6', '#5B21B6', '#EDE9FE', 0, 17)}
      ${renderHundredBoard(89, 80, 62, 92, '#7C3AED', '#5B21B6', '#EDE9FE', 0.3, 17)}
      ${renderHundredBoard(160, 80, 62, 92, '#A855F7', '#5B21B6', '#EDE9FE', 0.6, 17)}
      <text x="120" y="216" text-anchor="middle" font-family="Noto Sans Devanagari,system-ui,sans-serif" font-size="13" font-weight="800" fill="#5B21B6">३ × १०० = ३०० · त्रिशतम्</text>
    `;
    return {
      motionSummary: 'Three animated 100-boards pulsing sequentially to clearly illustrate 300 (3 × 100)',
      svg: wrapNumberSvg('#F5F3FF', css, body, `${word.devanagari} (३००) — Three groups of 100`, {
        value: 300,
        hundreds: 3,
      }),
    };
  }

  // 1000 (सहस्रम्): 10 animated 100-boards in a crisp 2×5 golden-teal gallery
  const palette = DECADE_THEMES[7].palette;
  const boards: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = Math.floor(i / 5);
    const c = i % 5;
    const x = 18 + c * 42;
    const y = 66 + r * 66;
    const fill = i % 2 === 0 ? '#0F766E' : '#14B8A6';
    boards.push(renderHundredBoard(x, y, 36, 56, fill, '#115E59', '#CCFBF1', i * 0.14, 11));
  }
  const body = `
    ${renderNumeralHeader(devNum, palette, '१० × १००')}
    ${boards.join('')}
    <text x="120" y="218" text-anchor="middle" font-family="Noto Sans Devanagari,system-ui,sans-serif" font-size="13" font-weight="800" fill="#115E59">१० × १०० = १००० · सहस्रम्</text>
  `;
  return {
    motionSummary: 'Ten animated 100-boards lighting up in sequence to clearly illustrate 1,000 (10 × 100)',
    svg: wrapNumberSvg('#F0FDFA', css, body, `${word.devanagari} (१०००) — Ten groups of 100`, {
      value: 1000,
      hundreds: 10,
    }),
  };
}

/**
 * Main entry point used by scripts/generateVocabAnimations.ts for every word in the Numbers section.
 * Guarantees an exact, countable, educational animated SVG for every number in 1..100, 200, 300, 1000.
 */
export function buildNumberVisual(word: SanskritWord): NumberVisualSpec | null {
  if (word.category !== 'Numbers & Fractions') return null;
  const n = word.numericValue;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 1) return null;

  if (n >= 1 && n <= 10) {
    return buildSmallNumber1To10(word, n);
  }
  if (n >= 11 && n <= 20) {
    return buildTeenNumber11To20(word, n);
  }
  if (n >= 21 && n <= 99) {
    return buildPlaceValue21To99(word, n);
  }
  if (n === 100 || n === 200 || n === 300 || n === 1000) {
    return buildMilestoneHundredVisual(word, n);
  }
  return null;
}
