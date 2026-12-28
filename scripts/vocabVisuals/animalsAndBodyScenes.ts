import type { SanskritWord } from '../../src/data/sanskritData';
import {
  CSS_FLOAT,
  CSS_GLIDE,
  CSS_PULSE,
  CSS_RIPPLE,
  CSS_ROCK,
  CSS_SPARKLE,
  CSS_SWAY,
  sparkle,
  type VisualSceneSpec,
  wrapSceneSvg,
} from './svgHelpers';

/**
 * Bespoke animated vector scenes for ALL Animals & Birds (80 remaining) and Body Parts (59).
 * Zero emoji-text SVGs — every creature, animal part, and anatomical feature is drawn
 * cleanly with recognizable vector shapes and subject-authentic motion.
 */
export function buildAnimalOrBodyScene(word: SanskritWord): VisualSceneSpec | null {
  const title = `${word.devanagari} — ${word.english}`;
  if (word.category === 'Animals & Birds') {
    return buildAnimalScene(word, title);
  }
  if (word.category === 'Body Parts') {
    return buildBodyPartScene(word, title);
  }
  return null;
}

const CSS_HOP =
  '.hp{transform-box:fill-box;transform-origin:50% 85%;animation:hop 1.9s ease-in-out infinite}@keyframes hop{0%,100%{transform:translateY(0) rotate(-1.5deg)}50%{transform:translateY(-8px) rotate(2deg)}}';
const CSS_FLAP =
  '.flp{transform-box:fill-box;transform-origin:center;animation:fly 2s ease-in-out infinite}.wg{transform-box:fill-box;transform-origin:40% 60%;animation:wng .7s ease-in-out infinite}@keyframes fly{0%,100%{transform:translate(-5px,3px)}50%{transform:translate(5px,-7px)}}@keyframes wng{0%,100%{transform:rotate(-16deg)}50%{transform:rotate(18deg)}}';
const CSS_SWIM =
  '.swm{transform-box:fill-box;transform-origin:center;animation:swm 2.4s ease-in-out infinite}@keyframes swm{0%,100%{transform:translate(-6px,2px)}50%{transform:translate(6px,-4px)}}';
const CSS_SLITHER =
  '.sl{transform-box:fill-box;transform-origin:center;animation:slt 2.2s ease-in-out infinite}@keyframes slt{0%,100%{transform:translateX(-6px) rotate(-3deg)}50%{transform:translateX(6px) rotate(3deg)}}';
const CSS_WAG =
  '.tl{transform-box:fill-box;transform-origin:0% 80%;animation:wag 1.1s ease-in-out infinite}@keyframes wag{0%,100%{transform:rotate(-14deg)}50%{transform:rotate(16deg)}}';
const CSS_BLINK =
  '.eb{transform-box:fill-box;transform-origin:center;animation:blk 3.2s ease-in-out infinite}@keyframes blk{0%,86%,100%{transform:scaleY(1)}93%{transform:scaleY(.12)}}';
const CSS_BEAT =
  '.bt{transform-box:fill-box;transform-origin:center;animation:hbt 1.3s ease-in-out infinite}@keyframes hbt{0%,100%{transform:scale(1)}25%{transform:scale(1.11)}42%{transform:scale(.98)}60%{transform:scale(1.07)}}';
const CSS_RING =
  '.hl{transform-box:fill-box;transform-origin:center;animation:hlp 1.8s ease-in-out infinite}@keyframes hlp{0%,100%{transform:scale(.92);opacity:.72}50%{transform:scale(1.14);opacity:1}}';

interface EntryDef {
  summary: string;
  bg: string;
  bgBottom?: string;
  css: string;
  body: string;
}

/** Shared quadruped animal base helper for clear, lively vector silhouettes */
function quadruped(opts: {
  bodyColor: string;
  stroke: string;
  belly?: string;
  spots?: string;
  earPath?: string;
  hornPath?: string;
  snout?: string;
  tailPath?: string;
  extra?: string;
  neckLen?: number;
  legColor?: string;
}): string {
  const leg = opts.legColor ?? opts.stroke;
  const ny = opts.neckLen ? 116 - opts.neckLen : 104;
  return `
    <ellipse cx="120" cy="196" rx="68" ry="11" fill="#0F172A" opacity=".09"/>
    <g class="hp">
      ${opts.tailPath ?? `<path class="tl" d="M64 134 Q42 124 38 144" stroke="${opts.stroke}" stroke-width="6" stroke-linecap="round" fill="none"/>`}
      <rect x="74" y="154" width="14" height="36" rx="7" fill="${leg}"/>
      <rect x="96" y="156" width="14" height="34" rx="7" fill="${opts.bodyColor}" stroke="${opts.stroke}" stroke-width="2"/>
      <rect x="136" y="156" width="14" height="34" rx="7" fill="${leg}"/>
      <rect x="154" y="154" width="14" height="36" rx="7" fill="${opts.bodyColor}" stroke="${opts.stroke}" stroke-width="2"/>
      <ellipse cx="116" cy="138" rx="52" ry="30" fill="${opts.bodyColor}" stroke="${opts.stroke}" stroke-width="3"/>
      ${opts.belly ? `<ellipse cx="116" cy="152" rx="34" ry="12" fill="${opts.belly}"/>` : ''}
      ${opts.spots ?? ''}
      ${opts.neckLen ? `<path d="M148 134 L164 ${ny + 12}" stroke="${opts.bodyColor}" stroke-width="24" stroke-linecap="round"/><path d="M148 134 L164 ${ny + 12}" stroke="${opts.stroke}" stroke-width="2" opacity=".2"/>` : ''}
      <g transform="translate(0,${ny - 104})">
        ${opts.hornPath ?? ''}
        ${opts.earPath ?? `<ellipse cx="152" cy="88" rx="9" ry="15" transform="rotate(-18 152 88)" fill="${opts.bodyColor}" stroke="${opts.stroke}" stroke-width="2.5"/>`}
        <circle cx="166" cy="106" r="24" fill="${opts.bodyColor}" stroke="${opts.stroke}" stroke-width="3"/>
        ${opts.snout ?? `<ellipse cx="184" cy="112" rx="13" ry="10" fill="${opts.belly ?? '#FDE68A'}" stroke="${opts.stroke}" stroke-width="2"/><circle cx="187" cy="109" r="2.2" fill="${opts.stroke}"/>`}
        <circle cx="171" cy="100" r="3.4" fill="#0F172A"/><circle cx="172" cy="99" r="1.2" fill="#FFF"/>
      </g>
      ${opts.extra ?? ''}
    </g>
  `;
}

function buildAnimalScene(word: SanskritWord, title: string): VisualSceneSpec {
  const id = word.id;
  const map: Record<string, EntryDef> = {
    'cpk-589': {
      summary: 'Playful ginger tabby cat with perked ears, whiskers and a gently curling tail',
      bg: '#FEF3C7',
      css: `${CSS_HOP}${CSS_WAG}`,
      body: `<ellipse cx="120" cy="196" rx="58" ry="10" fill="#FDE68A"/><g class="hp"><path class="tl" d="M74 160 Q44 136 52 104" stroke="#EA580C" stroke-width="10" stroke-linecap="round" fill="none"/><ellipse cx="116" cy="154" rx="44" ry="30" fill="#FB923C" stroke="#C2410C" stroke-width="3"/><rect x="86" y="166" width="14" height="24" rx="7" fill="#FB923C" stroke="#C2410C" stroke-width="2"/><rect x="132" y="166" width="14" height="24" rx="7" fill="#FB923C" stroke="#C2410C" stroke-width="2"/><polygon points="124,84 132,56 148,78" fill="#FB923C" stroke="#C2410C" stroke-width="3"/><polygon points="154,78 172,56 176,86" fill="#FB923C" stroke="#C2410C" stroke-width="3"/><circle cx="150" cy="102" r="28" fill="#FB923C" stroke="#C2410C" stroke-width="3"/><circle cx="140" cy="98" r="3.8" fill="#0F172A"/><circle cx="160" cy="98" r="3.8" fill="#0F172A"/><polygon points="146,106 154,106 150,111" fill="#F43F5E"/><path d="M126 106 L110 102 M126 112 L110 114 M174 106 L190 102 M174 112 L190 114" stroke="#78350F" stroke-width="2" stroke-linecap="round"/></g>`,
    },
    'cpk-590': {
      summary: 'Friendly brown puppy dog with floppy ears and a happily wagging tail',
      bg: '#FFF7ED',
      css: `${CSS_HOP}${CSS_WAG}`,
      body: quadruped({
        bodyColor: '#D97706',
        stroke: '#78350F',
        belly: '#FEF3C7',
        earPath: '<ellipse cx="148" cy="108" rx="10" ry="20" transform="rotate(14 148 108)" fill="#92400E" stroke="#78350F" stroke-width="2.5"/>',
        tailPath: '<path class="tl" d="M64 130 Q44 104 54 92" stroke="#92400E" stroke-width="9" stroke-linecap="round" fill="none"/>',
        extra: '<path d="M148 124 Q162 130 174 122" stroke="#EF4444" stroke-width="6" stroke-linecap="round" fill="none"/><circle cx="166" cy="128" r="4.5" fill="#FACC15"/>',
      }),
    },
    'cpk-591': {
      summary: 'Nimble white-and-tan goat with curved horns and small goatee stepping lightly',
      bg: '#ECFDF5',
      css: `${CSS_HOP}${CSS_WAG}`,
      body: quadruped({
        bodyColor: '#F8FAFC',
        stroke: '#64748B',
        belly: '#E2E8F0',
        hornPath: '<path d="M156 84 Q146 62 134 68 M168 82 Q162 58 150 62" stroke="#78350F" stroke-width="5" stroke-linecap="round" fill="none"/>',
        extra: '<path d="M180 124 L176 138" stroke="#94A3B8" stroke-width="4" stroke-linecap="round"/>',
      }),
    },
    'cpk-592': {
      summary: 'Fluffy woollen white sheep hopping gently across green pasture',
      bg: '#ECFDF5',
      css: CSS_HOP,
      body: `<rect x="4" y="180" width="232" height="56" fill="#86EFAC"/><g class="hp"><rect x="82" y="154" width="12" height="36" rx="6" fill="#334155"/><rect x="104" y="156" width="12" height="34" rx="6" fill="#334155"/><rect x="136" y="156" width="12" height="34" rx="6" fill="#334155"/><rect x="152" y="154" width="12" height="36" rx="6" fill="#334155"/><g fill="#FFF" stroke="#CBD5E1" stroke-width="2.5"><circle cx="88" cy="126" r="24"/><circle cx="116" cy="112" r="28"/><circle cx="144" cy="124" r="24"/><circle cx="102" cy="144" r="22"/><circle cx="132" cy="144" r="22"/></g><ellipse cx="174" cy="118" rx="18" ry="22" fill="#334155"/><ellipse cx="160" cy="110" rx="10" ry="6" transform="rotate(-24 160 110)" fill="#475569"/><circle cx="178" cy="112" r="3" fill="#FFF"/><circle cx="168" cy="98" r="10" fill="#FFF"/></g>`,
    },
    'cpk-593': {
      summary: 'Gentle sacred cow with warm spots, curved horns and golden neck bell',
      bg: '#FEF9C3',
      css: `${CSS_HOP}${CSS_WAG}`,
      body: quadruped({
        bodyColor: '#FFF',
        stroke: '#78350F',
        belly: '#FDE68A',
        spots: '<ellipse cx="100" cy="132" rx="18" ry="12" fill="#92400E" opacity=".8"/><ellipse cx="132" cy="142" rx="14" ry="10" fill="#92400E" opacity=".8"/>',
        hornPath: '<path d="M156 84 Q150 66 158 60 M174 84 Q180 66 172 60" stroke="#D97706" stroke-width="5" stroke-linecap="round" fill="none"/>',
        snout: '<ellipse cx="186" cy="112" rx="15" ry="12" fill="#FBCFE8" stroke="#BE185D" stroke-width="2"/><circle cx="182" cy="110" r="2" fill="#831843"/><circle cx="191" cy="110" r="2" fill="#831843"/>',
        extra: '<circle cx="162" cy="134" r="6" fill="#F59E0B" stroke="#B45309" stroke-width="2"/>',
      }),
    },
    'cpk-594': {
      summary: 'Strong white-and-ochre ox/bull with tall shoulder hump and sweeping horns',
      bg: '#FEF3C7',
      css: `${CSS_HOP}${CSS_WAG}`,
      body: quadruped({
        bodyColor: '#F1F5F9',
        stroke: '#475569',
        belly: '#E2E8F0',
        spots: '<ellipse cx="144" cy="112" rx="18" ry="14" fill="#E2E8F0" stroke="#475569" stroke-width="2.5"/>',
        hornPath: '<path d="M154 84 Q142 54 162 46 M174 84 Q194 56 184 44" stroke="#78350F" stroke-width="6" stroke-linecap="round" fill="none"/>',
        extra: '<path d="M148 128 Q162 142 174 130" stroke="#DC2626" stroke-width="5" fill="none"/>',
      }),
    },
    'cpk-595': {
      summary: 'Powerful dark water buffalo with wide curved horns stepping steadily',
      bg: '#E2E8F0',
      css: `${CSS_HOP}${CSS_WAG}`,
      body: quadruped({
        bodyColor: '#334155',
        stroke: '#0F172A',
        belly: '#475569',
        hornPath: '<path d="M154 88 C132 76 130 56 154 58 M174 88 C196 76 198 56 174 58" stroke="#94A3B8" stroke-width="7" stroke-linecap="round" fill="none"/>',
        snout: '<ellipse cx="186" cy="112" rx="14" ry="11" fill="#1E293B"/><circle cx="184" cy="110" r="2" fill="#64748B"/><circle cx="192" cy="110" r="2" fill="#64748B"/>',
      }),
    },
    'cpk-596': {
      summary: 'Calm dark she-buffalo with gently swept horns standing on meadow grass',
      bg: '#ECFDF5',
      css: `${CSS_HOP}${CSS_WAG}`,
      body: quadruped({
        bodyColor: '#475569',
        stroke: '#1E293B',
        belly: '#64748B',
        hornPath: '<path d="M156 86 Q138 72 146 60 M172 86 Q190 72 182 60" stroke="#CBD5E1" stroke-width="5.5" stroke-linecap="round" fill="none"/>',
        snout: '<ellipse cx="185" cy="112" rx="13" ry="10" fill="#334155"/>',
      }),
    },
    'cpk-597': {
      summary: 'Adorable young spotted calf trotting happily on soft meadow grass',
      bg: '#ECFDF5',
      css: `${CSS_HOP}${CSS_WAG}`,
      body: `<g transform="translate(14,16) scale(.86)">${quadruped({
        bodyColor: '#FEF3C7',
        stroke: '#92400E',
        belly: '#FFF',
        spots: '<circle cx="104" cy="134" r="12" fill="#D97706" opacity=".75"/><circle cx="130" cy="144" r="9" fill="#D97706" opacity=".75"/>',
        earPath: '<ellipse cx="148" cy="96" rx="13" ry="8" transform="rotate(-22 148 96)" fill="#FDE68A" stroke="#92400E" stroke-width="2.5"/>',
      })}</g>`,
    },
    'cpk-599': {
      summary: 'Sturdy grey donkey with distinctive long upright ears and tufted tail',
      bg: '#F1F5F9',
      css: `${CSS_HOP}${CSS_WAG}`,
      body: quadruped({
        bodyColor: '#94A3B8',
        stroke: '#475569',
        belly: '#E2E8F0',
        earPath: '<ellipse cx="152" cy="70" rx="7" ry="22" transform="rotate(-14 152 70)" fill="#94A3B8" stroke="#475569" stroke-width="2.5"/><ellipse cx="166" cy="70" rx="7" ry="22" transform="rotate(10 166 70)" fill="#94A3B8" stroke="#475569" stroke-width="2.5"/>',
        snout: '<ellipse cx="186" cy="112" rx="14" ry="10" fill="#F8FAFC" stroke="#475569" stroke-width="2"/>',
      }),
    },
    'cpk-600': {
      summary: 'Rosy pink pig with round snout and curly tail trotting merrily',
      bg: '#FFF1F2',
      css: `${CSS_HOP}${CSS_WAG}`,
      body: quadruped({
        bodyColor: '#F9A8D4',
        stroke: '#BE185D',
        belly: '#FCE7F3',
        legColor: '#F472B6',
        snout: '<ellipse cx="188" cy="110" rx="13" ry="11" fill="#F472B6" stroke="#BE185D" stroke-width="2.5"/><circle cx="185" cy="109" r="2.3" fill="#831843"/><circle cx="192" cy="109" r="2.3" fill="#831843"/>',
        tailPath: '<path class="tl" d="M64 134 C50 128 48 144 58 142 C64 140 58 124 44 130" stroke="#BE185D" stroke-width="4.5" stroke-linecap="round" fill="none"/>',
      }),
    },
    'cpk-602': {
      summary: 'Soft white rabbit with tall pink-lined ears hopping over green grass',
      bg: '#ECFDF5',
      css: CSS_HOP,
      body: `<rect x="4" y="184" width="232" height="52" fill="#86EFAC"/><g class="hp"><circle cx="72" cy="158" r="14" fill="#FFF" stroke="#CBD5E1" stroke-width="2"/><ellipse cx="116" cy="154" rx="44" ry="30" fill="#FFF" stroke="#94A3B8" stroke-width="3"/><ellipse cx="152" cy="118" rx="24" ry="22" fill="#FFF" stroke="#94A3B8" stroke-width="3"/><ellipse cx="140" cy="76" rx="9" ry="28" transform="rotate(-14 140 76)" fill="#FFF" stroke="#94A3B8" stroke-width="3"/><ellipse cx="140" cy="76" rx="4" ry="18" transform="rotate(-14 140 76)" fill="#FDA4AF"/><ellipse cx="158" cy="74" rx="9" ry="28" transform="rotate(8 158 74)" fill="#FFF" stroke="#94A3B8" stroke-width="3"/><ellipse cx="158" cy="74" rx="4" ry="18" transform="rotate(8 158 74)" fill="#FDA4AF"/><circle cx="160" cy="114" r="3.5" fill="#0F172A"/><circle cx="174" cy="120" r="4" fill="#FB7185"/><ellipse cx="136" cy="180" rx="18" ry="8" fill="#F8FAFC" stroke="#94A3B8" stroke-width="2.5"/></g>`,
    },
    'cpk-603': {
      summary: 'Quick grey mouse with round pink ears, tiny whiskers and curving tail',
      bg: '#F1F5F9',
      css: `${CSS_SLITHER}${CSS_WAG}`,
      body: `<ellipse cx="120" cy="186" rx="64" ry="10" fill="#CBD5E1"/><g class="sl"><path class="tl" d="M74 156 Q34 158 42 128 Q48 112 64 118" stroke="#F472B6" stroke-width="5" stroke-linecap="round" fill="none"/><ellipse cx="116" cy="150" rx="44" ry="26" fill="#94A3B8" stroke="#475569" stroke-width="3"/><path d="M144 130 L188 152 L144 166 Z" fill="#94A3B8" stroke="#475569" stroke-width="3" stroke-linejoin="round"/><circle cx="140" cy="122" r="18" fill="#94A3B8" stroke="#475569" stroke-width="3"/><circle cx="140" cy="122" r="10" fill="#FBCFE8"/><circle cx="164" cy="144" r="3.5" fill="#0F172A"/><circle cx="188" cy="152" r="4.5" fill="#FB7185"/></g>`,
    },
    'cpk-604': {
      summary: 'Striped Indian palm squirrel sitting upright with a big fluffy curved tail',
      bg: '#FEF3C7',
      css: CSS_HOP,
      body: `<ellipse cx="120" cy="196" rx="58" ry="10" fill="#FDE68A"/><g class="hp"><path d="M98 172 C46 164 42 84 82 66 C106 54 124 88 106 118 C92 140 94 156 106 166 Z" fill="#B45309" stroke="#78350F" stroke-width="3"/><ellipse cx="126" cy="152" rx="26" ry="34" fill="#D97706" stroke="#78350F" stroke-width="3"/><path d="M110 134 Q124 148 114 176 M120 130 Q134 148 124 178" stroke="#FEF3C7" stroke-width="3.5" fill="none"/><circle cx="142" cy="108" r="20" fill="#D97706" stroke="#78350F" stroke-width="3"/><ellipse cx="136" cy="88" rx="6" ry="10" fill="#B45309" stroke="#78350F" stroke-width="2"/><circle cx="150" cy="104" r="3.5" fill="#0F172A"/><circle cx="164" cy="146" r="10" fill="#92400E" stroke="#451A03" stroke-width="2"/></g>`,
    },
    'cpk-605': {
      summary: 'Alert slender mongoose with pointed snout and long tapered tail darting smoothly',
      bg: '#FEF3C7',
      css: CSS_SLITHER,
      body: `<ellipse cx="120" cy="186" rx="74" ry="10" fill="#FDE68A"/><g class="sl"><path d="M40 156 Q72 138 108 140 Q144 134 176 126 Q196 126 200 136 Q186 146 164 148 Q128 158 92 158 Q62 162 40 156 Z" fill="#A16207" stroke="#713F12" stroke-width="3"/><rect x="100" y="152" width="11" height="28" rx="5" fill="#713F12"/><rect x="148" y="146" width="11" height="32" rx="5" fill="#713F12"/><circle cx="176" cy="122" r="7" fill="#A16207" stroke="#713F12" stroke-width="2"/><circle cx="182" cy="132" r="3" fill="#0F172A"/></g>`,
    },
    'cpk-606': {
      summary: 'Graceful spotted deer with branching antlers leaping lightly over grass',
      bg: '#ECFDF5',
      css: CSS_HOP,
      body: quadruped({
        bodyColor: '#D97706',
        stroke: '#92400E',
        belly: '#FEF3C7',
        neckLen: 26,
        spots: '<circle cx="96" cy="132" r="4.5" fill="#FEF3C7"/><circle cx="114" cy="126" r="4.5" fill="#FEF3C7"/><circle cx="128" cy="138" r="4.5" fill="#FEF3C7"/><circle cx="106" cy="144" r="4" fill="#FEF3C7"/>',
        hornPath: '<path d="M158 84 L148 54 M153 68 L140 62 M170 84 L182 52 M176 68 L190 62" stroke="#78350F" stroke-width="4" stroke-linecap="round"/>',
      }),
    },
    'cpk-607': {
      summary: 'Spiky porcupine bristling its bold black-and-white banded defensive quills',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: `<ellipse cx="120" cy="190" rx="68" ry="10" fill="#FDE68A"/><g class="rk">${[-54, -36, -18, 0, 18, 36].map((a) => `<line x1="112" y1="142" x2="${112 + Math.cos(((a - 120) * Math.PI) / 180) * 76}" y2="${142 + Math.sin(((a - 120) * Math.PI) / 180) * 76}" stroke="#1E293B" stroke-width="7" stroke-linecap="round"/><line x1="112" y1="142" x2="${112 + Math.cos(((a - 120) * Math.PI) / 180) * 76}" y2="${142 + Math.sin(((a - 120) * Math.PI) / 180) * 76}" stroke="#F8FAFC" stroke-width="3" stroke-dasharray="9 9" stroke-linecap="round"/>`).join('')}<ellipse cx="128" cy="152" rx="46" ry="30" fill="#78350F" stroke="#451A03" stroke-width="3"/><circle cx="164" cy="146" r="18" fill="#92400E" stroke="#451A03" stroke-width="3"/><circle cx="170" cy="142" r="3.5" fill="#0F172A"/><circle cx="182" cy="148" r="4.5" fill="#1C1917"/></g>`,
    },
    'cpk-608': {
      summary: 'Clever russet fox/jackal with pointed ears and white-tipped bushy tail',
      bg: '#FFF7ED',
      css: `${CSS_HOP}${CSS_WAG}`,
      body: quadruped({
        bodyColor: '#EA580C',
        stroke: '#9A3412',
        belly: '#FFF7ED',
        earPath: '<polygon points="146,92 154,66 166,86" fill="#EA580C" stroke="#9A3412" stroke-width="2.5"/><polygon points="164,86 176,66 180,92" fill="#EA580C" stroke="#9A3412" stroke-width="2.5"/>',
        tailPath: '<path class="tl" d="M68 138 Q32 126 36 154 Q52 162 72 150 Z" fill="#EA580C" stroke="#9A3412" stroke-width="2.5"/><circle class="tl" cx="40" cy="144" r="9" fill="#FFF"/>',
      }),
    },
    'cpk-609': {
      summary: 'Silver-grey forest wolf with sharp upright ears striding powerfully',
      bg: '#E2E8F0',
      css: `${CSS_HOP}${CSS_WAG}`,
      body: quadruped({
        bodyColor: '#64748B',
        stroke: '#1E293B',
        belly: '#CBD5E1',
        earPath: '<polygon points="148,90 154,64 166,86" fill="#475569" stroke="#1E293B" stroke-width="2.5"/><polygon points="164,86 174,64 180,90" fill="#475569" stroke="#1E293B" stroke-width="2.5"/>',
        tailPath: '<path class="tl" d="M68 136 Q38 146 42 164" stroke="#475569" stroke-width="11" stroke-linecap="round" fill="none"/>',
      }),
    },
    'cpk-610': {
      summary: 'Massive shaggy dark-brown wild bison with mighty shoulders and curved horns',
      bg: '#FEF3C7',
      css: CSS_HOP,
      body: quadruped({
        bodyColor: '#451A03',
        stroke: '#1C1917',
        belly: '#78350F',
        spots: '<circle cx="144" cy="116" r="34" fill="#451A03" stroke="#1C1917" stroke-width="3"/>',
        hornPath: '<path d="M156 84 Q146 62 158 58 M174 84 Q188 64 176 58" stroke="#E2E8F0" stroke-width="6" stroke-linecap="round" fill="none"/>',
      }),
    },
    'cpk-613': {
      summary: 'Sleek golden leopard/cheetah covered in black rosettes bounding gracefully',
      bg: '#FEF9C3',
      css: `${CSS_HOP}${CSS_WAG}`,
      body: quadruped({
        bodyColor: '#F59E0B',
        stroke: '#92400E',
        belly: '#FEF3C7',
        spots: '<circle cx="94" cy="134" r="5" fill="#1C1917"/><circle cx="112" cy="126" r="5" fill="#1C1917"/><circle cx="130" cy="134" r="5" fill="#1C1917"/><circle cx="106" cy="146" r="4.5" fill="#1C1917"/><circle cx="124" cy="148" r="4.5" fill="#1C1917"/>',
        earPath: '<circle cx="152" cy="88" r="8" fill="#F59E0B" stroke="#92400E" stroke-width="2.5"/>',
        tailPath: '<path class="tl" d="M66 134 Q36 116 42 94" stroke="#D97706" stroke-width="8" stroke-linecap="round" fill="none"/>',
      }),
    },
    'cpk-616': {
      summary: 'Curved grey elephant trunk lifting gracefully with a cheerful water spray',
      bg: '#E0F2FE',
      css: `${CSS_SWAY}${CSS_SPARKLE}`,
      body: `<path d="M24 54 C64 46 98 66 106 108 L44 134 Z" fill="#94A3B8" stroke="#475569" stroke-width="3"/><circle cx="76" cy="84" r="5" fill="#0F172A"/><path d="M74 114 Q96 130 106 116" stroke="#FEF3C7" stroke-width="10" stroke-linecap="round" fill="none"/><g class="sw"><path d="M90 106 C114 144 128 178 164 166 C182 160 184 138 172 132" stroke="#64748B" stroke-width="26" stroke-linecap="round" fill="none"/><path d="M90 106 C114 144 128 178 164 166 C182 160 184 138 172 132" stroke="#94A3B8" stroke-width="20" stroke-linecap="round" fill="none"/><path d="M114 138 L128 130 M132 158 L144 148 M156 168 L164 156" stroke="#475569" stroke-width="2.5"/></g>${sparkle(184, 102, 8, '#38BDF8', 'sk')}${sparkle(200, 120, 6, '#0EA5E9', 'sk2')}`,
    },
    'cpk-617': {
      summary: 'Desert camel with distinctive hump striding calmly over golden sand dunes',
      bg: '#FEF3C7',
      css: CSS_HOP,
      body: `<path d="M4 188 Q74 168 144 184 Q194 194 236 180 L236 236 L4 236 Z" fill="#FDE68A"/>${quadruped({
        bodyColor: '#D97706',
        stroke: '#92400E',
        belly: '#FDE68A',
        neckLen: 34,
        spots: '<path d="M84 122 Q116 64 148 122 Z" fill="#D97706" stroke="#92400E" stroke-width="3"/>',
      })}`,
    },
    'cpk-618': {
      summary: 'Armored grey rhinoceros with strong curved nose horn charging gently',
      bg: '#E2E8F0',
      css: CSS_HOP,
      body: quadruped({
        bodyColor: '#64748B',
        stroke: '#334155',
        belly: '#94A3B8',
        spots: '<path d="M94 114 V162 M138 114 V162" stroke="#334155" stroke-width="3"/>',
        snout: '<ellipse cx="186" cy="112" rx="16" ry="12" fill="#64748B" stroke="#334155" stroke-width="2.5"/><polygon points="184,104 206,78 198,108" fill="#E2E8F0" stroke="#475569" stroke-width="2.5"/>',
      }),
    },
    'cpk-619': {
      summary: 'Round purple-grey hippopotamus bobbing comfortably in rippling river water',
      bg: '#E0F2FE',
      css: `${CSS_FLOAT}${CSS_RIPPLE}`,
      body: `<rect x="4" y="148" width="232" height="88" fill="#0EA5E9"/><g class="fl"><ellipse cx="102" cy="138" rx="56" ry="36" fill="#8B5CF6" stroke="#5B21B6" stroke-width="3"/><circle cx="152" cy="116" r="28" fill="#8B5CF6" stroke="#5B21B6" stroke-width="3"/><ellipse cx="174" cy="128" rx="22" ry="18" fill="#A78BFA" stroke="#5B21B6" stroke-width="3"/><circle cx="140" cy="92" r="8" fill="#8B5CF6" stroke="#5B21B6" stroke-width="2.5"/><circle cx="156" cy="108" r="3.5" fill="#0F172A"/><circle cx="172" cy="122" r="3" fill="#4C1D95"/><circle cx="184" cy="122" r="3" fill="#4C1D95"/></g><path class="rp" d="M26 176 Q76 168 126 176 T216 176" stroke="#BAE6FD" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    },
    'cpk-620': {
      summary: 'Crisp black-and-white striped zebra trotting briskly across savannah grass',
      bg: '#ECFDF5',
      css: `${CSS_HOP}${CSS_WAG}`,
      body: quadruped({
        bodyColor: '#FFF',
        stroke: '#1E293B',
        neckLen: 22,
        spots: '<path d="M84 114 L92 162 M102 110 L108 164 M120 110 L124 164 M138 114 L138 162" stroke="#0F172A" stroke-width="6" stroke-linecap="round"/>',
      }),
    },
    'cpk-621': {
      summary: 'Tall spotted golden giraffe stretching its long neck toward green canopy leaves',
      bg: '#FEF9C3',
      css: CSS_SWAY,
      body: `<ellipse cx="120" cy="204" rx="58" ry="10" fill="#FDE68A"/><g class="sw"><rect x="86" y="150" width="11" height="52" rx="5" fill="#D97706"/><rect x="128" y="150" width="11" height="52" rx="5" fill="#D97706"/><ellipse cx="110" cy="144" rx="34" ry="22" fill="#FBBF24" stroke="#B45309" stroke-width="3"/><path d="M126 134 L148 56" stroke="#FBBF24" stroke-width="18" stroke-linecap="round"/><path d="M126 134 L148 56" stroke="#B45309" stroke-width="2" opacity=".4"/><ellipse cx="154" cy="54" rx="18" ry="13" fill="#FBBF24" stroke="#B45309" stroke-width="2.5"/><line x1="146" y1="42" x2="144" y2="30" stroke="#92400E" stroke-width="3.5"/><circle cx="144" cy="29" r="3.5" fill="#78350F"/><line x1="156" y1="42" x2="158" y2="30" stroke="#92400E" stroke-width="3.5"/><circle cx="158" cy="29" r="3.5" fill="#78350F"/><circle cx="160" cy="52" r="3" fill="#0F172A"/><circle cx="102" cy="142" r="6" fill="#92400E"/><circle cx="120" cy="146" r="5" fill="#92400E"/><circle cx="136" cy="106" r="5" fill="#92400E"/><circle cx="142" cy="82" r="4.5" fill="#92400E"/></g>`,
    },
    'cpk-622': {
      summary: 'Bounding amber kangaroo with a tiny joey peeking from its pouch',
      bg: '#FEF3C7',
      css: CSS_HOP,
      body: `<ellipse cx="120" cy="198" rx="64" ry="10" fill="#FDE68A"/><g class="hp"><path d="M96 172 Q46 184 36 164" stroke="#B45309" stroke-width="14" stroke-linecap="round" fill="none"/><ellipse cx="122" cy="142" rx="30" ry="42" transform="rotate(-14 122 142)" fill="#D97706" stroke="#92400E" stroke-width="3"/><circle cx="144" cy="82" r="18" fill="#D97706" stroke="#92400E" stroke-width="3"/><ellipse cx="136" cy="60" rx="6" ry="16" transform="rotate(-12 136 60)" fill="#D97706" stroke="#92400E" stroke-width="2.5"/><ellipse cx="148" cy="60" rx="6" ry="16" transform="rotate(10 148 60)" fill="#D97706" stroke="#92400E" stroke-width="2.5"/><circle cx="152" cy="80" r="3" fill="#0F172A"/><path d="M116 146 Q134 156 144 142" stroke="#78350F" stroke-width="3" fill="#FEF3C7"/><circle cx="132" cy="140" r="8" fill="#F59E0B" stroke="#78350F" stroke-width="2"/><path d="M116 178 L158 190" stroke="#92400E" stroke-width="11" stroke-linecap="round"/></g>`,
    },
    'cpk-623': {
      summary: 'Expressive tufted animal tail swishing playfully side to side',
      bg: '#FEF3C7',
      css: CSS_WAG,
      body: `<path d="M36 96 C62 86 84 114 84 152 L36 168 Z" fill="#D97706" stroke="#92400E" stroke-width="3"/><g class="tl"><path d="M78 134 C126 134 150 92 178 96" stroke="#D97706" stroke-width="14" stroke-linecap="round" fill="none"/><ellipse cx="186" cy="96" rx="18" ry="13" fill="#78350F"/></g>`,
    },
    'cpk-624': {
      summary: 'Strong curved ivory-and-amber animal horn highlighted with crisp ridges',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: `<g class="rk"><path d="M68 178 C64 118 118 58 186 56 C158 98 134 148 118 184 C98 190 78 186 68 178 Z" fill="#FDE68A" stroke="#92400E" stroke-width="3.5"/><path d="M74 152 Q96 154 120 162 M84 128 Q106 130 130 138 M102 104 Q122 108 144 114" stroke="#B45309" stroke-width="3" fill="none"/></g>`,
    },
    'cpk-625': {
      summary: 'Glossy black crow flapping its dark wings across a bright sky',
      bg: '#E0F2FE',
      css: CSS_FLAP,
      body: `<g class="flp"><ellipse cx="116" cy="134" rx="42" ry="26" fill="#1E293B"/><path class="wg" d="M88 124 Q112 72 152 108 Q120 130 88 124 Z" fill="#334155" stroke="#0F172A" stroke-width="2.5"/><circle cx="156" cy="112" r="20" fill="#1E293B"/><polygon points="172,108 198,116 172,122" fill="#475569"/><circle cx="162" cy="108" r="3" fill="#FFF"/><polygon points="78,136 52,150 64,126" fill="#0F172A"/></g>`,
    },
    'cpk-628': {
      summary: 'Warm brown farm hen with bright red comb pecking happily',
      bg: '#FEF3C7',
      css: CSS_HOP,
      body: `<ellipse cx="120" cy="196" rx="56" ry="10" fill="#FDE68A"/><g class="hp"><path d="M106 168 L106 190 M132 168 L132 190" stroke="#EA580C" stroke-width="5" stroke-linecap="round"/><ellipse cx="116" cy="142" rx="44" ry="32" fill="#D97706" stroke="#92400E" stroke-width="3"/><path d="M74 134 L54 114 L78 122 L62 138 Z" fill="#B45309"/><circle cx="154" cy="110" r="20" fill="#D97706" stroke="#92400E" stroke-width="3"/><path d="M144 92 Q150 78 158 88 Q166 78 168 94 Z" fill="#DC2626"/><polygon points="172,108 190,114 172,120" fill="#F59E0B"/><circle cx="160" cy="106" r="3" fill="#0F172A"/><path d="M98 144 Q118 134 134 148 Q116 158 98 144 Z" fill="#B45309"/></g>`,
    },
    'cpk-629': {
      summary: 'Proud colorful rooster with tall red comb and arching emerald tail plumes',
      bg: '#FEF9C3',
      css: CSS_HOP,
      body: `<ellipse cx="120" cy="196" rx="60" ry="10" fill="#FDE68A"/><g class="hp"><path d="M84 136 C46 104 42 64 78 72 C62 88 64 116 86 130 Z" fill="#059669"/><path d="M84 142 C48 124 44 90 74 96" stroke="#0284C7" stroke-width="10" stroke-linecap="round" fill="none"/><path d="M108 168 L108 192 M134 168 L134 192" stroke="#EA580C" stroke-width="5" stroke-linecap="round"/><ellipse cx="120" cy="144" rx="40" ry="30" fill="#EA580C" stroke="#9A3412" stroke-width="3"/><circle cx="154" cy="106" r="20" fill="#F59E0B" stroke="#9A3412" stroke-width="3"/><path d="M140 88 Q146 68 156 82 Q164 68 170 88 Z" fill="#DC2626"/><circle cx="166" cy="124" r="6" fill="#DC2626"/><polygon points="172,104 192,110 172,116" fill="#FACC15"/><circle cx="160" cy="102" r="3.2" fill="#0F172A"/></g>`,
    },
    'cpk-630': {
      summary: 'Plump turkey fanning its wide bronze-banded tail feathers',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: `<g class="rk">${[-56, -34, -12, 12, 34, 56].map((a) => `<ellipse cx="120" cy="96" rx="14" ry="52" transform="rotate(${a} 120 144)" fill="#92400E" stroke="#F59E0B" stroke-width="3"/>`).join('')}<circle cx="120" cy="148" r="34" fill="#78350F" stroke="#451A03" stroke-width="3"/><circle cx="120" cy="110" r="18" fill="#0284C7" stroke="#0369A1" stroke-width="2.5"/><path d="M126 116 Q134 130 124 134" stroke="#DC2626" stroke-width="6" stroke-linecap="round" fill="none"/><polygon points="114,112 126,112 120,124" fill="#FACC15"/><circle cx="114" cy="106" r="2.8" fill="#FFF"/><circle cx="126" cy="106" r="2.8" fill="#FFF"/></g>`,
    },
    'cpk-631': {
      summary: 'Tall long-legged ostrich with fluffy dark plumes striding swiftly',
      bg: '#FEF9C3',
      css: CSS_HOP,
      body: `<ellipse cx="120" cy="204" rx="54" ry="9" fill="#FDE68A"/><g class="hp"><line x1="106" y1="152" x2="100" y2="200" stroke="#F472B6" stroke-width="6" stroke-linecap="round"/><line x1="126" y1="152" x2="136" y2="200" stroke="#F472B6" stroke-width="6" stroke-linecap="round"/><ellipse cx="112" cy="136" rx="38" ry="26" fill="#1E293B"/><path d="M138 124 L152 56" stroke="#FDA4AF" stroke-width="11" stroke-linecap="round"/><circle cx="154" cy="52" r="13" fill="#FDA4AF" stroke="#BE185D" stroke-width="2"/><polygon points="164,50 184,54 164,58" fill="#F59E0B"/><circle cx="158" cy="49" r="2.8" fill="#0F172A"/></g>`,
    },
    'cpk-632': {
      summary: 'Tiny cheerful brown house sparrow chirping and fluttering lightly',
      bg: '#E0F2FE',
      css: CSS_FLAP,
      body: `<g class="flp"><ellipse cx="116" cy="134" rx="34" ry="24" fill="#B45309" stroke="#78350F" stroke-width="2.5"/><ellipse cx="118" cy="142" rx="22" ry="14" fill="#FEF3C7"/><path class="wg" d="M94 128 Q114 98 138 124 Q116 142 94 128 Z" fill="#78350F"/><circle cx="146" cy="112" r="18" fill="#92400E"/><polygon points="162,110 178,114 162,118" fill="#F59E0B"/><circle cx="152" cy="108" r="3" fill="#0F172A"/><polygon points="84,138 62,148 72,126" fill="#78350F"/></g>`,
    },
    'cpk-633': {
      summary: 'Red-crested woodpecker perched vertically tapping a brown tree trunk',
      bg: '#ECFDF5',
      css: CSS_ROCK,
      body: `<rect x="156" y="24" width="44" height="196" rx="10" fill="#92400E" stroke="#78350F" stroke-width="3"/><g class="rk"><ellipse cx="108" cy="134" rx="26" ry="36" transform="rotate(14 108 134)" fill="#1E293B"/><ellipse cx="118" cy="138" rx="12" ry="24" transform="rotate(14 118 138)" fill="#FFF"/><circle cx="124" cy="88" r="18" fill="#1E293B"/><path d="M108 78 Q122 56 138 78 Z" fill="#DC2626"/><polygon points="138,84 162,88 138,94" fill="#64748B"/><circle cx="130" cy="84" r="3" fill="#FFF"/></g>`,
    },
    'cpk-635': {
      summary: 'Iridescent emerald-and-sapphire peacock tail feather swaying gracefully',
      bg: '#ECFEFF',
      css: `${CSS_SWAY}${CSS_SPARKLE}`,
      body: `<g class="sw"><line x1="120" y1="204" x2="120" y2="82" stroke="#15803D" stroke-width="5" stroke-linecap="round"/><ellipse cx="120" cy="88" rx="46" ry="54" fill="#10B981" stroke="#047857" stroke-width="3"/><ellipse cx="120" cy="84" rx="30" ry="36" fill="#F59E0B"/><ellipse cx="120" cy="86" rx="20" ry="25" fill="#0284C7"/><ellipse cx="120" cy="90" rx="10" ry="13" fill="#1E1B4B"/></g>${sparkle(68, 62, 7, '#FACC15', 'sk')}${sparkle(174, 68, 7, '#38BDF8', 'sk2')}`,
    },
    'cpk-636': {
      summary: 'Graceful white wading crane standing tall beside calm blue water',
      bg: '#E0F2FE',
      css: `${CSS_SWAY}${CSS_RIPPLE}`,
      body: `<rect x="4" y="180" width="232" height="56" fill="#38BDF8"/><path class="rp" d="M26 202 Q76 196 126 202 T214 202" stroke="#E0F2FE" stroke-width="3" fill="none"/><g class="sw"><line x1="112" y1="140" x2="112" y2="196" stroke="#EA580C" stroke-width="4.5"/><line x1="126" y1="140" x2="134" y2="176" stroke="#EA580C" stroke-width="4.5"/><ellipse cx="112" cy="126" rx="34" ry="22" fill="#FFF" stroke="#94A3B8" stroke-width="2.5"/><path d="M138 118 Q154 88 142 64" stroke="#FFF" stroke-width="11" stroke-linecap="round" fill="none"/><circle cx="144" cy="60" r="12" fill="#FFF" stroke="#94A3B8" stroke-width="2"/><polygon points="154,58 190,62 154,66" fill="#F59E0B"/><circle cx="148" cy="57" r="2.5" fill="#0F172A"/></g>`,
    },
    'cpk-637': {
      summary: 'Majestic golden-brown eagle soaring high with wide outstretched wings',
      bg: '#BAE6FD',
      css: CSS_FLAP,
      body: `<g class="flp"><path class="wg" d="M120 118 C82 76 38 78 24 106 C56 116 86 124 116 130 Z" fill="#78350F" stroke="#451A03" stroke-width="2.5"/><path class="wg" d="M120 118 C158 76 202 78 216 106 C184 116 154 124 124 130 Z" fill="#78350F" stroke="#451A03" stroke-width="2.5"/><ellipse cx="120" cy="130" rx="22" ry="30" fill="#92400E"/><circle cx="120" cy="96" r="16" fill="#FFF" stroke="#94A3B8" stroke-width="2"/><polygon points="114,98 126,98 120,112" fill="#F59E0B"/><circle cx="114" cy="92" r="2.8" fill="#0F172A"/><circle cx="126" cy="92" r="2.8" fill="#0F172A"/></g>`,
    },
    'cpk-638': {
      summary: 'Broad dark-winged vulture gliding smoothly across sunlit mountain air',
      bg: '#FEF3C7',
      css: CSS_FLAP,
      body: `<g class="flp"><path class="wg" d="M120 118 C76 80 36 86 24 114 C60 120 88 128 118 134 Z" fill="#334155"/><path class="wg" d="M120 118 C164 80 204 86 216 114 C180 120 152 128 122 134 Z" fill="#334155"/><ellipse cx="120" cy="134" rx="24" ry="28" fill="#1E293B"/><path d="M120 108 Q128 84 142 86" stroke="#FCA5A5" stroke-width="11" stroke-linecap="round" fill="none"/><circle cx="146" cy="86" r="10" fill="#FCA5A5"/><polygon points="154,84 170,92 152,92" fill="#475569"/></g>`,
    },
    'cpk-640': {
      summary: 'Cheerful swimming duck paddling smoothly across gentle pond ripples',
      bg: '#E0F2FE',
      css: `${CSS_SWIM}${CSS_RIPPLE}`,
      body: `<rect x="4" y="152" width="232" height="84" fill="#38BDF8"/><g class="swm"><ellipse cx="114" cy="144" rx="46" ry="26" fill="#FACC15" stroke="#CA8A04" stroke-width="3"/><circle cx="152" cy="108" r="22" fill="#16A34A" stroke="#14532D" stroke-width="2.5"/><ellipse cx="176" cy="112" rx="14" ry="7" fill="#F97316" stroke="#C2410C" stroke-width="2"/><circle cx="158" cy="104" r="3.5" fill="#0F172A"/><path d="M90 144 Q114 134 136 148 Q112 158 90 144 Z" fill="#EAB308"/></g><path class="rp" d="M24 176 Q74 168 124 176 T216 176" stroke="#E0F2FE" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    },
    'cpk-642': {
      summary: 'Soft curved bird feather drifting gently through the breeze',
      bg: '#F0F9FF',
      css: CSS_FLOAT,
      body: `<g class="fl"><path d="M58 188 C74 114 128 62 186 48 C176 112 130 162 58 188 Z" fill="#38BDF8" stroke="#0284C7" stroke-width="3"/><line x1="48" y1="198" x2="178" y2="56" stroke="#FFF" stroke-width="4.5" stroke-linecap="round"/><path d="M110 132 L134 140 M134 106 L156 112 M90 152 L110 158" stroke="#E0F2FE" stroke-width="2.5" stroke-linecap="round"/></g>`,
    },
    'cpk-643': {
      summary: 'Layered white-and-sky bird wing flapping smoothly in flight motion',
      bg: '#E0F2FE',
      css: CSS_ROCK,
      body: `<g class="rk"><path d="M44 148 C54 78 128 50 198 62 C180 96 156 122 128 144 C102 162 70 168 44 148 Z" fill="#FFF" stroke="#0284C7" stroke-width="3.5"/><path d="M76 144 Q124 116 184 84 M92 152 Q132 132 172 108" stroke="#7DD3FC" stroke-width="4" stroke-linecap="round" fill="none"/></g>`,
    },
    'cpk-644': {
      summary: 'Bright golden bird beak opening and closing rhythmically while chirping',
      bg: '#FEF9C3',
      css: CSS_PULSE,
      body: `<circle cx="88" cy="120" r="44" fill="#0EA5E9" stroke="#0369A1" stroke-width="3"/><circle cx="100" cy="108" r="6" fill="#0F172A"/><circle cx="102" cy="106" r="2" fill="#FFF"/><g class="pl"><polygon points="124,104 198,118 124,126" fill="#F59E0B" stroke="#B45309" stroke-width="3" stroke-linejoin="round"/><polygon points="124,126 184,136 124,142" fill="#D97706" stroke="#B45309" stroke-width="3" stroke-linejoin="round"/></g>`,
    },
    'cpk-645': {
      summary: 'Smooth speckled cream bird egg rocking gently in soft light',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: `<ellipse cx="120" cy="196" rx="50" ry="10" fill="#FDE68A"/><g class="rk"><path d="M120 48 C156 48 174 102 174 136 C174 172 150 192 120 192 C90 192 66 172 66 136 C66 102 84 48 120 48 Z" fill="#FFFBEB" stroke="#D97706" stroke-width="3.5"/><circle cx="102" cy="112" r="5" fill="#F59E0B" opacity=".5"/><circle cx="138" cy="134" r="6" fill="#F59E0B" opacity=".45"/><circle cx="114" cy="156" r="4.5" fill="#F59E0B" opacity=".45"/></g>`,
    },
    'cpk-646': {
      summary: 'Cozy woven twig bird nest cradling three sky-blue eggs on a leafy branch',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: `<g class="sw"><path d="M24 166 Q120 184 216 154" stroke="#78350F" stroke-width="12" stroke-linecap="round" fill="none"/><ellipse cx="98" cy="126" rx="18" ry="22" fill="#7DD3FC" stroke="#0284C7" stroke-width="2.5"/><ellipse cx="122" cy="122" rx="18" ry="22" fill="#BAE6FD" stroke="#0284C7" stroke-width="2.5"/><ellipse cx="144" cy="126" rx="18" ry="22" fill="#7DD3FC" stroke="#0284C7" stroke-width="2.5"/><path d="M54 134 C54 178 186 178 186 134 Z" fill="#B45309" stroke="#78350F" stroke-width="3"/><path d="M64 146 Q120 162 176 146 M74 158 Q120 170 166 158" stroke="#FDE68A" stroke-width="3" fill="none"/></g>`,
    },
    'cpk-647': {
      summary: 'Arched golden hanging birdcage swaying gently from its top ring',
      bg: '#FEF9C3',
      css: CSS_SWAY,
      body: `<g class="sw"><circle cx="120" cy="40" r="10" fill="none" stroke="#B45309" stroke-width="4"/><path d="M68 176 V108 C68 64 172 64 172 108 V176 Z" fill="#FEF3C7" fill-opacity=".6" stroke="#B45309" stroke-width="4"/><line x1="94" y1="68" x2="94" y2="176" stroke="#D97706" stroke-width="3.5"/><line x1="120" y1="62" x2="120" y2="176" stroke="#D97706" stroke-width="3.5"/><line x1="146" y1="68" x2="146" y2="176" stroke="#D97706" stroke-width="3.5"/><rect x="60" y="174" width="120" height="16" rx="8" fill="#B45309"/><line x1="88" y1="138" x2="152" y2="138" stroke="#78350F" stroke-width="4" stroke-linecap="round"/></g>`,
    },
    'cpk-648': {
      summary: 'Winged nocturnal bat flapping smoothly beneath a soft crescent moon',
      bg: '#1E1B4B',
      css: CSS_FLAP,
      body: `<path d="M182 44 A22 22 0 1 0 202 74 A17 17 0 1 1 182 44 Z" fill="#FDE047"/><g class="flp"><path class="wg" d="M120 120 C88 86 48 90 28 118 Q54 118 68 134 Q90 124 114 134 Z" fill="#4C1D95" stroke="#A78BFA" stroke-width="2"/><path class="wg" d="M120 120 C152 86 192 90 212 118 Q186 118 172 134 Q150 124 126 134 Z" fill="#4C1D95" stroke="#A78BFA" stroke-width="2"/><ellipse cx="120" cy="126" rx="16" ry="22" fill="#312E81"/><polygon points="108,108 112,92 118,106" fill="#312E81"/><polygon points="122,106 128,92 132,108" fill="#312E81"/><circle cx="114" cy="116" r="3" fill="#FDE047"/><circle cx="126" cy="116" r="3" fill="#FDE047"/></g>`,
    },
    'cpk-649': {
      summary: 'Buzzing housefly hovering briskly with translucent fluttering wings',
      bg: '#F1F5F9',
      css: CSS_FLAP,
      body: `<g class="flp"><ellipse class="wg" cx="92" cy="98" rx="34" ry="18" transform="rotate(-26 92 98)" fill="#E0F2FE" fill-opacity=".8" stroke="#64748B" stroke-width="2.5"/><ellipse class="wg" cx="148" cy="98" rx="34" ry="18" transform="rotate(26 148 98)" fill="#E0F2FE" fill-opacity=".8" stroke="#64748B" stroke-width="2.5"/><ellipse cx="120" cy="138" rx="22" ry="30" fill="#334155"/><circle cx="120" cy="100" r="15" fill="#1E293B"/><circle cx="112" cy="96" r="6" fill="#DC2626"/><circle cx="128" cy="96" r="6" fill="#DC2626"/></g>`,
    },
    'cpk-650': {
      summary: 'Striped yellow-and-black honeybee buzzing cheerfully with fluttering wings',
      bg: '#FEF9C3',
      css: CSS_FLAP,
      body: `<g class="flp"><ellipse class="wg" cx="104" cy="86" rx="22" ry="30" transform="rotate(-22 104 86)" fill="#E0F2FE" fill-opacity=".85" stroke="#0284C7" stroke-width="2.5"/><ellipse class="wg" cx="136" cy="86" rx="22" ry="30" transform="rotate(22 136 86)" fill="#E0F2FE" fill-opacity=".85" stroke="#0284C7" stroke-width="2.5"/><ellipse cx="120" cy="132" rx="44" ry="28" fill="#FACC15" stroke="#1C1917" stroke-width="3"/><rect x="98" y="106" width="12" height="52" fill="#1C1917"/><rect x="124" y="106" width="12" height="52" fill="#1C1917"/><circle cx="164" cy="126" r="16" fill="#1C1917"/><circle cx="169" cy="122" r="3" fill="#FFF"/><polygon points="76,132 62,136 76,140" fill="#1C1917"/></g>`,
    },
    'cpk-651': {
      summary: 'Golden hexagonal honeycomb glistening with rich amber drops of honey',
      bg: '#FEF3C7',
      css: CSS_PULSE,
      body: `<g class="pl">${[
        [94, 88],
        [146, 88],
        [68, 128],
        [120, 128],
        [172, 128],
        [94, 168],
        [146, 168],
      ]
        .map(
          ([x, y]) =>
            `<polygon points="${x},${y - 24} ${x + 22},${y - 12} ${x + 22},${y + 12} ${x},${y + 24} ${x - 22},${y + 12} ${x - 22},${y - 12}" fill="#F59E0B" stroke="#B45309" stroke-width="3"/>`,
        )
        .join('')}<path d="M120 184 C128 198 132 206 120 212 C108 206 112 198 120 184 Z" fill="#D97706"/></g>`,
    },
    'cpk-652': {
      summary: 'Slender yellow-and-black wasp hovering sharply with fluttering wings',
      bg: '#FEFCE8',
      css: CSS_FLAP,
      body: `<g class="flp"><ellipse class="wg" cx="106" cy="90" rx="28" ry="14" transform="rotate(-30 106 90)" fill="#E0F2FE" stroke="#64748B" stroke-width="2"/><ellipse class="wg" cx="134" cy="90" rx="28" ry="14" transform="rotate(30 134 90)" fill="#E0F2FE" stroke="#64748B" stroke-width="2"/><ellipse cx="92" cy="138" rx="34" ry="16" fill="#FACC15" stroke="#1C1917" stroke-width="3"/><line x1="80" y1="124" x2="80" y2="152" stroke="#1C1917" stroke-width="7"/><line x1="98" y1="124" x2="98" y2="152" stroke="#1C1917" stroke-width="7"/><ellipse cx="144" cy="128" rx="18" ry="14" fill="#1C1917"/><circle cx="168" cy="122" r="12" fill="#FACC15" stroke="#1C1917" stroke-width="2.5"/></g>`,
    },
    'cpk-653': {
      summary: 'Flat reddish-brown oval bedbug crawling across a surface',
      bg: '#FEF2F2',
      css: CSS_SLITHER,
      body: `<g class="sl"><path d="M84 96 L56 80 M80 124 L50 124 M84 152 L56 170 M156 96 L184 80 M160 124 L190 124 M156 152 L184 170" stroke="#7F1D1D" stroke-width="4" stroke-linecap="round"/><ellipse cx="120" cy="136" rx="44" ry="50" fill="#991B1B" stroke="#7F1D1D" stroke-width="3"/><path d="M82 118 H158 M78 136 H162 M82 154 H158" stroke="#7F1D1D" stroke-width="2.5"/><circle cx="120" cy="78" r="14" fill="#7F1D1D"/></g>`,
    },
    'cpk-654': {
      summary: 'Tiny pale six-legged louse magnified cleanly for clear identification',
      bg: '#F8FAFC',
      css: CSS_SLITHER,
      body: `<g class="sl"><path d="M96 98 L68 84 M92 124 L64 122 M96 150 L68 164 M144 98 L172 84 M148 124 L176 122 M144 150 L172 164" stroke="#64748B" stroke-width="4" stroke-linecap="round"/><ellipse cx="120" cy="144" rx="30" ry="44" fill="#CBD5E1" stroke="#475569" stroke-width="3"/><ellipse cx="120" cy="90" rx="14" ry="18" fill="#94A3B8" stroke="#475569" stroke-width="2.5"/></g>`,
    },
    'cpk-655': {
      summary: 'Slender long-legged mosquito with narrow proboscis hovering in flight',
      bg: '#F1F5F9',
      css: CSS_FLAP,
      body: `<g class="flp"><ellipse class="wg" cx="106" cy="96" rx="36" ry="12" transform="rotate(-24 106 96)" fill="#E2E8F0" stroke="#475569" stroke-width="2"/><ellipse cx="96" cy="130" rx="34" ry="10" transform="rotate(14 96 130)" fill="#334155"/><circle cx="140" cy="122" r="10" fill="#1E293B"/><line x1="150" y1="124" x2="196" y2="140" stroke="#0F172A" stroke-width="3" stroke-linecap="round"/><path d="M114 136 L92 184 M126 134 L126 188 M136 132 L162 182" stroke="#475569" stroke-width="3" stroke-linecap="round"/></g>`,
    },
    'cpk-656': {
      summary: 'Three-segmented reddish-brown ant marching busily along a path',
      bg: '#FEF3C7',
      css: CSS_SLITHER,
      body: `<g class="sl"><path d="M96 134 L82 174 M120 134 L120 176 M142 132 L156 172" stroke="#78350F" stroke-width="4" stroke-linecap="round"/><ellipse cx="76" cy="134" rx="26" ry="20" fill="#9A3412" stroke="#431407" stroke-width="3"/><ellipse cx="118" cy="128" rx="18" ry="15" fill="#B45309" stroke="#431407" stroke-width="3"/><circle cx="152" cy="118" r="18" fill="#9A3412" stroke="#431407" stroke-width="3"/><path d="M164 104 Q178 82 192 88 M160 100 Q170 74 182 74" stroke="#431407" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="158" cy="114" r="3" fill="#FFF"/></g>`,
    },
    'cpk-657': {
      summary: 'Glossy blue-black bumblebee/beetle hovering near a bright blossom',
      bg: '#EEF2FF',
      css: CSS_FLAP,
      body: `<g class="flp"><ellipse class="wg" cx="94" cy="96" rx="28" ry="18" transform="rotate(-24 94 96)" fill="#DDD6FE" fill-opacity=".8" stroke="#4F46E5" stroke-width="2"/><ellipse class="wg" cx="146" cy="96" rx="28" ry="18" transform="rotate(24 146 96)" fill="#DDD6FE" fill-opacity=".8" stroke="#4F46E5" stroke-width="2"/><ellipse cx="120" cy="136" rx="40" ry="34" fill="#1E1B4B" stroke="#4338CA" stroke-width="3"/><line x1="120" y1="104" x2="120" y2="170" stroke="#818CF8" stroke-width="3"/><circle cx="120" cy="92" r="16" fill="#312E81"/></g>`,
    },
    'cpk-659': {
      summary: 'Vibrant green grasshopper poised with tall folded jumping hind legs',
      bg: '#ECFDF5',
      css: CSS_HOP,
      body: `<g class="hp"><path d="M108 134 L82 78 L64 166" stroke="#15803D" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><ellipse cx="118" cy="136" rx="52" ry="18" fill="#22C55E" stroke="#14532D" stroke-width="3"/><circle cx="170" cy="124" r="16" fill="#16A34A" stroke="#14532D" stroke-width="3"/><path d="M178 110 Q192 84 206 86" stroke="#14532D" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="176" cy="120" r="3.5" fill="#0F172A"/></g>`,
    },
    'cpk-660': {
      summary: 'Pale cream termite crawling beside an earthen termite mound',
      bg: '#FEF3C7',
      css: CSS_SLITHER,
      body: `<path d="M150 186 Q178 110 206 186 Z" fill="#B45309"/><g class="sl"><ellipse cx="78" cy="144" rx="26" ry="16" fill="#FDE68A" stroke="#B45309" stroke-width="2.5"/><ellipse cx="116" cy="142" rx="14" ry="12" fill="#FEF3C7" stroke="#B45309" stroke-width="2.5"/><circle cx="140" cy="138" r="14" fill="#D97706" stroke="#78350F" stroke-width="2.5"/><path d="M104 152 L96 174 M120 152 L120 176 M132 150 L142 174" stroke="#92400E" stroke-width="3"/></g>`,
    },
    'cpk-661': {
      summary: 'Eight-legged spider descending gently along a silky cobweb strand',
      bg: '#F1F5F9',
      css: CSS_FLOAT,
      body: `<line x1="120" y1="12" x2="120" y2="112" stroke="#94A3B8" stroke-width="2.5"/><g class="fl"><path d="M98 116 L54 92 M96 126 L48 122 M96 136 L52 150 M102 146 L68 176 M142 116 L186 92 M144 126 L192 122 M144 136 L188 150 M138 146 L172 176" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/><circle cx="120" cy="138" r="24" fill="#1E293B"/><circle cx="120" cy="108" r="15" fill="#334155"/><circle cx="114" cy="104" r="3" fill="#FFF"/><circle cx="126" cy="104" r="3" fill="#FFF"/></g>`,
    },
    'cpk-662': {
      summary: 'Reddish-brown cockroach with long sweeping antennae scurrying swiftly',
      bg: '#FEF3C7',
      css: CSS_SLITHER,
      body: `<g class="sl"><path d="M162 112 Q194 74 212 78 M164 126 Q198 104 216 116" stroke="#78350F" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M96 144 L80 176 M120 146 L120 180 M144 144 L160 176" stroke="#78350F" stroke-width="4" stroke-linecap="round"/><ellipse cx="114" cy="128" rx="48" ry="26" fill="#92400E" stroke="#451A03" stroke-width="3"/><circle cx="158" cy="124" r="14" fill="#78350F"/></g>`,
    },
    'cpk-663': {
      summary: 'Pale golden house gecko lizard climbing lightly with splayed toes',
      bg: '#FEF9C3',
      css: CSS_SLITHER,
      body: `<g class="sl"><path d="M46 176 Q84 146 116 124 Q146 104 176 86" stroke="#D97706" stroke-width="18" stroke-linecap="round" fill="none"/><path d="M46 176 Q84 146 116 124 Q146 104 176 86" stroke="#FDE68A" stroke-width="12" stroke-linecap="round" fill="none"/><ellipse cx="176" cy="84" rx="18" ry="13" transform="rotate(-34 176 84)" fill="#FBBF24" stroke="#B45309" stroke-width="2.5"/><path d="M108 128 L88 106 M124 128 L142 152 M146 104 L126 84 M156 106 L176 126" stroke="#D97706" stroke-width="6" stroke-linecap="round"/><circle cx="180" cy="79" r="2.8" fill="#0F172A"/></g>`,
    },
    'cpk-664': {
      summary: 'Vibrant green chameleon with coiled tail perched steadily on a branch',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: `<line x1="28" y1="162" x2="212" y2="152" stroke="#78350F" stroke-width="10" stroke-linecap="round"/><g class="sw"><path d="M76 138 C46 138 48 106 70 112 C80 116 74 128 66 124" stroke="#16A34A" stroke-width="9" stroke-linecap="round" fill="none"/><path d="M74 142 C82 96 146 90 162 126 L162 144 Z" fill="#22C55E" stroke="#15803D" stroke-width="3"/><polygon points="154,104 178,94 188,128 158,134" fill="#16A34A" stroke="#14532D" stroke-width="2.5"/><circle cx="172" cy="112" r="7" fill="#FEF08A" stroke="#14532D" stroke-width="2"/><circle cx="174" cy="112" r="2.5" fill="#0F172A"/></g>`,
    },
    'cpk-666': {
      summary: 'Armored desert scorpion raising its segmented curved stinger tail and pincers',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: `<g class="rk"><path d="M98 148 C62 146 52 94 84 68 C98 58 118 66 112 82" stroke="#9A3412" stroke-width="14" stroke-linecap="round" fill="none"/><polygon points="112,82 126,90 106,94" fill="#DC2626"/><ellipse cx="128" cy="148" rx="34" ry="18" fill="#B45309" stroke="#78350F" stroke-width="3"/><path d="M156 140 Q186 122 194 102 M156 154 Q186 168 194 152" stroke="#9A3412" stroke-width="8" stroke-linecap="round" fill="none"/><circle cx="196" cy="98" r="10" fill="#B45309" stroke="#78350F" stroke-width="2.5"/><circle cx="196" cy="154" r="10" fill="#B45309" stroke="#78350F" stroke-width="2.5"/></g>`,
    },
    'cpk-667': {
      summary: 'Bright green segmented caterpillar inching happily along a garden leaf',
      bg: '#ECFDF5',
      css: CSS_SLITHER,
      body: `<g class="sl"><circle cx="64" cy="144" r="16" fill="#4ADE80" stroke="#15803D" stroke-width="3"/><circle cx="88" cy="134" r="18" fill="#22C55E" stroke="#15803D" stroke-width="3"/><circle cx="114" cy="126" r="19" fill="#4ADE80" stroke="#15803D" stroke-width="3"/><circle cx="140" cy="134" r="18" fill="#22C55E" stroke="#15803D" stroke-width="3"/><circle cx="166" cy="126" r="21" fill="#16A34A" stroke="#14532D" stroke-width="3"/><circle cx="174" cy="122" r="3.5" fill="#0F172A"/><path d="M168 106 L164 88 M178 108 L186 92" stroke="#14532D" stroke-width="3" stroke-linecap="round"/></g>`,
    },
    'cpk-668': {
      summary: 'Smooth pink segmented earthworm wiggling softly through garden soil',
      bg: '#FEF3C7',
      css: CSS_SLITHER,
      body: `<rect x="4" y="168" width="232" height="68" fill="#92400E" opacity=".35"/><g class="sl"><path d="M46 154 C74 114 106 168 138 122 C164 86 186 124 196 134" stroke="#F472B6" stroke-width="20" stroke-linecap="round" fill="none"/><path d="M46 154 C74 114 106 168 138 122 C164 86 186 124 196 134" stroke="#BE185D" stroke-width="4" stroke-dasharray="3 12" stroke-linecap="round" fill="none"/></g>`,
    },
    'cpk-669': {
      summary: 'Many-legged amber centipede undulating smoothly across forest ground',
      bg: '#FFF7ED',
      css: CSS_SLITHER,
      body: `<g class="sl">${[0, 1, 2, 3, 4, 5].map((i) => `<line x1="${60 + i * 24}" y1="118" x2="${54 + i * 24}" y2="96" stroke="#78350F" stroke-width="3.5" stroke-linecap="round"/><line x1="${60 + i * 24}" y1="142" x2="${54 + i * 24}" y2="164" stroke="#78350F" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="${60 + i * 24}" cy="${130 + (i % 2 === 0 ? -4 : 4)}" rx="15" ry="13" fill="#EA580C" stroke="#9A3412" stroke-width="2.5"/>`).join('')}<circle cx="188" cy="128" r="14" fill="#DC2626"/></g>`,
    },
    'cpk-670': {
      summary: 'Spiral-shelled brown garden snail gliding gently forward',
      bg: '#ECFDF5',
      css: CSS_SLITHER,
      body: `<g class="sl"><path d="M48 166 C86 166 154 166 184 152 C194 146 186 136 172 140 L60 150 Z" fill="#FDE68A" stroke="#B45309" stroke-width="3"/><circle cx="106" cy="124" r="38" fill="#D97706" stroke="#78350F" stroke-width="3.5"/><path d="M106 124 m-24 0 a24 24 0 1 1 48 0 a16 16 0 1 1 -32 0 a8 8 0 1 1 16 0" fill="none" stroke="#78350F" stroke-width="4"/><line x1="176" y1="140" x2="186" y2="116" stroke="#B45309" stroke-width="3"/><circle cx="186" cy="114" r="4" fill="#0F172A"/><line x1="168" y1="140" x2="174" y2="118" stroke="#B45309" stroke-width="3"/><circle cx="174" cy="116" r="4" fill="#0F172A"/></g>`,
    },
    'cpk-671': {
      summary: 'Fluted marine oyster shell opening gently to reveal a luminous white pearl',
      bg: '#E0F2FE',
      css: `${CSS_PULSE}${CSS_SPARKLE}`,
      body: `<path d="M52 146 C64 188 176 188 188 146 Z" fill="#FBCFE8" stroke="#BE185D" stroke-width="3"/><path class="pl" d="M52 144 C56 76 184 76 188 144 Z" fill="#F9A8D4" stroke="#BE185D" stroke-width="3"/><circle cx="120" cy="142" r="20" fill="#FFF" stroke="#CBD5E1" stroke-width="2.5"/>${sparkle(120, 128, 7, '#FACC15', 'sk')}`,
    },
    'cpk-672': {
      summary: 'Dark olive-brown aquatic leech undulating smoothly through pond water',
      bg: '#CFFAFE',
      css: `${CSS_SWIM}${CSS_RIPPLE}`,
      body: `<rect x="4" y="150" width="232" height="86" fill="#06B6D4" opacity=".35"/><g class="swm"><path d="M48 136 C78 96 124 156 162 114 C178 96 190 108 194 118" stroke="#3F6212" stroke-width="22" stroke-linecap="round" fill="none"/><path d="M48 136 C78 96 124 156 162 114 C178 96 190 108 194 118" stroke="#65A30D" stroke-width="8" stroke-dasharray="10 10" stroke-linecap="round" fill="none"/></g><path class="rp" d="M28 184 Q120 176 212 184" stroke="#0891B2" stroke-width="3" fill="none"/>`,
    },
    'cpk-673': {
      summary: 'Bright red crab scuttling sideways with raised snapping pincers',
      bg: '#E0F2FE',
      css: CSS_SLITHER,
      body: `<rect x="4" y="176" width="232" height="60" fill="#FDE68A"/><g class="sl"><path d="M84 120 Q56 96 58 72 M156 120 Q184 96 182 72" stroke="#DC2626" stroke-width="9" stroke-linecap="round" fill="none"/><circle cx="58" cy="70" r="16" fill="#EF4444" stroke="#991B1B" stroke-width="3"/><circle cx="182" cy="70" r="16" fill="#EF4444" stroke="#991B1B" stroke-width="3"/><path d="M74 146 L46 162 M76 158 L54 178 M166 146 L194 162 M164 158 L186 178" stroke="#B91C1C" stroke-width="5" stroke-linecap="round"/><ellipse cx="120" cy="144" rx="46" ry="30" fill="#EF4444" stroke="#991B1B" stroke-width="3"/><circle cx="104" cy="112" r="6" fill="#FFF" stroke="#991B1B" stroke-width="2"/><circle cx="104" cy="112" r="2.5" fill="#0F172A"/><circle cx="136" cy="112" r="6" fill="#FFF" stroke="#991B1B" stroke-width="2"/><circle cx="136" cy="112" r="2.5" fill="#0F172A"/></g>`,
    },
    'cpk-676': {
      summary: 'Playful dark tadpole swishing its slender tail through clear pond water',
      bg: '#CFFAFE',
      css: `${CSS_SWIM}${CSS_RIPPLE}`,
      body: `<g class="swm"><path d="M116 122 C82 126 62 108 38 126 C64 136 86 134 116 134 Z" fill="#334155"/><ellipse cx="148" cy="124" rx="34" ry="24" fill="#1E293B"/><circle cx="164" cy="118" r="4" fill="#FFF"/><circle cx="165" cy="118" r="2" fill="#0F172A"/></g><path class="rp" d="M36 176 Q120 166 204 176" stroke="#06B6D4" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
    },
    'cpk-677': {
      summary: 'Scaly armored green crocodile gliding smoothly through river ripples',
      bg: '#E0F2FE',
      css: `${CSS_SWIM}${CSS_RIPPLE}`,
      body: `<rect x="4" y="152" width="232" height="84" fill="#0EA5E9" opacity=".35"/><g class="swm"><path d="M26 144 Q64 130 112 130 L196 132 Q212 138 198 148 L112 152 Q64 154 26 144 Z" fill="#15803D" stroke="#14532D" stroke-width="3"/><path d="M64 130 L74 120 L84 130 L94 120 L104 130 L114 120 L124 130" fill="#166534"/><circle cx="148" cy="126" r="8" fill="#15803D" stroke="#14532D" stroke-width="2"/><circle cx="150" cy="125" r="3" fill="#FDE047"/><path d="M164 144 L170 150 L176 144 L182 150 L188 144" stroke="#FFF" stroke-width="3" fill="none"/></g><path class="rp" d="M24 178 Q120 170 216 178" stroke="#0284C7" stroke-width="3.5" fill="none"/>`,
    },
    'cpk-679': {
      summary: 'Sleek ocean shark with tall dorsal fin cutting swiftly through blue water',
      bg: '#E0F2FE',
      css: `${CSS_SWIM}${CSS_RIPPLE}`,
      body: `<rect x="4" y="158" width="232" height="78" fill="#0284C7" opacity=".3"/><g class="swm"><polygon points="106,104 128,62 142,106" fill="#475569"/><polygon points="48,126 24,96 36,126 24,156" fill="#475569"/><path d="M44 126 C78 96 156 96 204 126 C170 150 96 152 44 126 Z" fill="#64748B" stroke="#334155" stroke-width="3"/><path d="M96 144 C132 148 168 144 192 132 C164 136 126 138 96 144 Z" fill="#F8FAFC"/><circle cx="174" cy="118" r="3.5" fill="#0F172A"/></g><path class="rp" d="M28 184 Q120 176 212 184" stroke="#0284C7" stroke-width="3.5" fill="none"/>`,
    },
    'cpk-680': {
      summary: 'Long slender-snouted Indian gharial/alligator gliding calmly through river water',
      bg: '#CCFBF1',
      css: `${CSS_SWIM}${CSS_RIPPLE}`,
      body: `<g class="swm"><path d="M22 142 Q64 126 116 128 L142 128 L212 136 L212 144 L142 148 Q74 154 22 142 Z" fill="#0F766E" stroke="#134E4A" stroke-width="3"/><circle cx="136" cy="124" r="7" fill="#0F766E" stroke="#134E4A" stroke-width="2"/><circle cx="138" cy="123" r="2.5" fill="#FDE047"/><circle cx="210" cy="138" r="5" fill="#134E4A"/></g><path class="rp" d="M24 176 Q120 168 216 176" stroke="#0D9488" stroke-width="3.5" fill="none"/>`,
    },
    'cpk-681': {
      summary: 'Giant blue whale swimming gracefully and spouting a sparkling ocean spray',
      bg: '#E0F2FE',
      css: `${CSS_SWIM}${CSS_RIPPLE}`,
      body: `<rect x="4" y="156" width="232" height="80" fill="#0284C7"/><g class="swm"><path d="M138 92 Q132 62 114 66 M142 92 Q150 62 168 66" stroke="#38BDF8" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M46 138 C52 94 126 84 172 104 C196 114 198 148 176 160 C138 168 78 166 46 138 Z" fill="#1D4ED8" stroke="#1E3A8A" stroke-width="3"/><polygon points="52,136 22,110 34,138 22,158" fill="#1D4ED8"/><circle cx="164" cy="128" r="4" fill="#FFF"/><path d="M134 156 Q162 152 186 144" stroke="#DBEAFE" stroke-width="4" fill="none"/></g><path class="rp" d="M24 184 Q120 176 216 184" stroke="#BAE6FD" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    },
    'cpk-682': {
      summary: 'Sinuous emerald-green snake slithering smoothly in graceful S-curves',
      bg: '#ECFDF5',
      css: CSS_SLITHER,
      body: `<g class="sl"><path d="M40 168 C68 122 104 176 132 132 C156 96 168 94 186 104" stroke="#16A34A" stroke-width="18" stroke-linecap="round" fill="none"/><path d="M40 168 C68 122 104 176 132 132 C156 96 168 94 186 104" stroke="#86EFAC" stroke-width="5" stroke-dasharray="10 12" stroke-linecap="round" fill="none"/><ellipse cx="186" cy="102" rx="16" ry="11" fill="#15803D"/><circle cx="190" cy="98" r="3" fill="#FDE047"/><path d="M202 104 L214 100 M202 104 L214 108" stroke="#EF4444" stroke-width="2.5" stroke-linecap="round"/></g>`,
    },
    'cpk-683': {
      summary: 'Flared spectacled cobra hood rising proudly and swaying rhythmically',
      bg: '#FEF3C7',
      css: CSS_SWAY,
      body: `<g class="sw"><ellipse cx="120" cy="186" rx="56" ry="16" fill="#78350F" stroke="#451A03" stroke-width="3"/><path d="M120 184 L120 128" stroke="#92400E" stroke-width="24" stroke-linecap="round"/><path d="M120 52 C164 56 176 108 148 140 L92 140 C64 108 76 56 120 52 Z" fill="#B45309" stroke="#78350F" stroke-width="3.5"/><ellipse cx="120" cy="96" rx="22" ry="30" fill="#FEF3C7"/><circle cx="110" cy="84" r="4" fill="#0F172A"/><circle cx="130" cy="84" r="4" fill="#0F172A"/><path d="M120 100 L114 114 M120 100 L126 114" stroke="#DC2626" stroke-width="2.5" stroke-linecap="round"/></g>`,
    },
    'cpk-684': {
      summary: 'Thick diamond-patterned golden-brown python coiled powerfully',
      bg: '#FEF3C7',
      css: CSS_PULSE,
      body: `<g class="pl"><ellipse cx="120" cy="158" rx="68" ry="26" fill="#A16207" stroke="#713F12" stroke-width="3"/><ellipse cx="120" cy="136" rx="54" ry="22" fill="#CA8A04" stroke="#713F12" stroke-width="3"/><path d="M84 136 Q120 116 156 136" stroke="#713F12" stroke-width="6" stroke-dasharray="10 10" fill="none"/><ellipse cx="134" cy="96" rx="22" ry="15" fill="#A16207" stroke="#713F12" stroke-width="3"/><circle cx="144" cy="92" r="3.2" fill="#FDE047"/></g>`,
    },
  };

  const entry = map[id];
  if (entry) {
    return {
      motionSummary: entry.summary,
      svg: wrapSceneSvg(entry.bg, entry.css, entry.body, title, entry.bgBottom),
    };
  }

  return {
    motionSummary: `${word.english} animated cleanly in vector silhouette`,
    svg: wrapSceneSvg('#FEF3C7', CSS_HOP, quadruped({ bodyColor: '#D97706', stroke: '#78350F' }), title),
  };
}

/**
 * Clean friendly anatomical face diagram with pulsing focus halo on the exact requested feature.
 */
function faceDiagram(opts: {
  highlightX: number;
  highlightY: number;
  rx?: number;
  ry?: number;
  extra?: string;
  hairStyle?: 'normal' | 'bald' | 'shaved' | 'parting' | 'braid';
  moustache?: boolean;
}): string {
  const rx = opts.rx ?? 22;
  const ry = opts.ry ?? 14;
  let hair = '<path d="M68 106 C72 52 168 52 172 106 C158 84 82 84 68 106 Z" fill="#1E293B"/>';
  if (opts.hairStyle === 'bald') {
    hair =
      '<path d="M68 110 C68 96 74 90 78 96 M172 110 C172 96 166 90 162 96" stroke="#475569" stroke-width="8" stroke-linecap="round"/><path d="M98 76 Q114 68 128 74" stroke="#FFF" stroke-width="5" stroke-linecap="round" fill="none" opacity=".7"/>';
  } else if (opts.hairStyle === 'shaved') {
    hair = '<path d="M72 106 C76 58 164 58 168 106" fill="#CBD5E1" opacity=".35"/>';
  } else if (opts.hairStyle === 'parting') {
    hair =
      '<path d="M68 108 C72 52 168 52 172 108 C158 86 82 86 68 108 Z" fill="#1E293B"/><line x1="120" y1="62" x2="120" y2="94" stroke="#FDE68A" stroke-width="5" stroke-linecap="round"/>';
  } else if (opts.hairStyle === 'braid') {
    hair =
      '<path d="M68 108 C72 52 168 52 172 108 C158 86 82 86 68 108 Z" fill="#1E293B"/><g class="sw"><circle cx="166" cy="128" r="12" fill="#1E293B"/><circle cx="170" cy="148" r="11" fill="#1E293B"/><circle cx="172" cy="168" r="10" fill="#1E293B"/><circle cx="172" cy="186" r="8" fill="#1E293B"/><rect x="164" y="190" width="16" height="7" rx="3.5" fill="#F43F5E"/></g>';
  }

  return `
    <rect x="104" y="168" width="32" height="36" rx="12" fill="#F1C27D"/>
    <path d="M62 216 C68 192 92 186 120 186 C148 186 172 192 178 216 Z" fill="#3B82F6"/>
    <circle cx="68" cy="124" r="11" fill="#F1C27D" stroke="#D97706" stroke-width="2"/>
    <circle cx="172" cy="124" r="11" fill="#F1C27D" stroke="#D97706" stroke-width="2"/>
    <ellipse cx="120" cy="122" rx="50" ry="56" fill="#F1C27D" stroke="#D97706" stroke-width="2.5"/>
    ${hair}
    <circle cx="100" cy="120" r="4.5" fill="#0F172A"/><circle cx="140" cy="120" r="4.5" fill="#0F172A"/>
    <path d="M90 108 Q100 104 110 108 M130 108 Q140 104 150 108" stroke="#1E293B" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M120 120 L116 138 L124 138" stroke="#C2410C" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    ${opts.moustache ? '<path d="M98 148 Q110 140 120 145 Q130 140 142 148" stroke="#1E293B" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M84 148 C86 184 154 184 156 148 C142 164 98 164 84 148 Z" fill="#1E293B"/>' : '<path d="M104 152 Q120 164 136 152" stroke="#BE123C" stroke-width="3.5" fill="none" stroke-linecap="round"/>'}
    ${opts.extra ?? ''}
    <ellipse class="hl" cx="${opts.highlightX}" cy="${opts.highlightY}" rx="${rx}" ry="${ry}" fill="#F59E0B" fill-opacity=".22" stroke="#EA580C" stroke-width="4" stroke-dasharray="7 5"/>
  `;
}

/** Clean standing figure silhouette highlighting torso/limb regions */
function bodyRegionDiagram(hx: number, hy: number, rx = 26, ry = 18, backView = false): string {
  return `
    <g fill="#F1C27D" stroke="#B45309" stroke-width="2.5">
      <circle cx="120" cy="54" r="20"/>
      ${backView ? '<path d="M100 54 C100 32 140 32 140 54 C140 66 100 66 100 54 Z" fill="#1E293B" stroke="none"/>' : ''}
      <rect x="94" y="78" width="52" height="66" rx="18" fill="${backView ? '#F59E0B' : '#38BDF8'}" stroke="${backView ? '#B45309' : '#0369A1'}"/>
      <path d="M92 84 L66 132 M148 84 L174 132" stroke="#F1C27D" stroke-width="14" stroke-linecap="round"/>
      <rect x="98" y="142" width="18" height="66" rx="9" fill="#1E40AF" stroke="#1E3A8A"/>
      <rect x="124" y="142" width="18" height="66" rx="9" fill="#1E40AF" stroke="#1E3A8A"/>
    </g>
    <ellipse class="hl" cx="${hx}" cy="${hy}" rx="${rx}" ry="${ry}" fill="#F59E0B" fill-opacity=".28" stroke="#EA580C" stroke-width="4" stroke-dasharray="7 5"/>
  `;
}

function buildBodyPartScene(word: SanskritWord, title: string): VisualSceneSpec {
  const id = word.id;
  const map: Record<string, EntryDef> = {
    'cpk-1': { summary: 'Friendly illustrated head highlighted cleanly with a warm focus halo', bg: '#FEF3C7', css: CSS_RING, body: faceDiagram({ highlightX: 120, highlightY: 112, rx: 58, ry: 64 }) },
    'cpk-2': { summary: 'Smiling human face clearly highlighted in crisp portrait view', bg: '#FFF7ED', css: CSS_RING, body: faceDiagram({ highlightX: 120, highlightY: 128, rx: 46, ry: 46 }) },
    'cpk-3': { summary: 'Forehead region highlighted gently above the eyebrows', bg: '#FEF3C7', css: CSS_RING, body: faceDiagram({ highlightX: 120, highlightY: 94, rx: 34, ry: 13 }) },
    'cpk-4': { summary: 'Rosy cheek highlighted cleanly on a smiling face', bg: '#FFF1F2', css: CSS_RING, body: faceDiagram({ highlightX: 146, highlightY: 136, rx: 16, ry: 14, extra: '<circle cx="94" cy="136" r="10" fill="#FDA4AF" opacity=".6"/><circle cx="146" cy="136" r="10" fill="#FDA4AF" opacity=".6"/>' }) },
    'cpk-5': { summary: 'Detailed expressive human eye blinking smoothly', bg: '#E0F2FE', css: CSS_BLINK, body: `<g class="eb"><path d="M36 120 Q120 58 204 120 Q120 182 36 120 Z" fill="#FFF" stroke="#1E293B" stroke-width="4"/><circle cx="120" cy="120" r="32" fill="#0284C7"/><circle cx="120" cy="120" r="15" fill="#0F172A"/><circle cx="130" cy="110" r="6" fill="#FFF"/></g>` },
    'cpk-6': { summary: 'Arched eyebrow highlighted clearly above a crisp eye', bg: '#FEF3C7', css: CSS_RING, body: `<path d="M48 134 Q120 92 192 134 Q120 176 48 134 Z" fill="#FFF" stroke="#64748B" stroke-width="3"/><circle cx="120" cy="134" r="20" fill="#0284C7"/><circle cx="120" cy="134" r="9" fill="#0F172A"/><path d="M46 94 Q120 56 194 94" stroke="#1E293B" stroke-width="14" stroke-linecap="round" fill="none"/><ellipse class="hl" cx="120" cy="80" rx="76" ry="20" fill="#F59E0B" fill-opacity=".22" stroke="#EA580C" stroke-width="3.5" stroke-dasharray="7 5"/>` },
    'cpk-7': { summary: 'Curved eyelashes fanning gracefully along the upper eyelid', bg: '#FDF2F8', css: CSS_PULSE, body: `<path d="M44 134 Q120 88 196 134 Q120 178 44 134 Z" fill="#FFF" stroke="#475569" stroke-width="3"/><circle cx="120" cy="134" r="20" fill="#0284C7"/><circle cx="120" cy="134" r="9" fill="#0F172A"/><g class="pl" stroke="#1E293B" stroke-width="5" stroke-linecap="round"><line x1="68" y1="112" x2="54" y2="86"/><line x1="92" y1="100" x2="84" y2="70"/><line x1="120" y1="96" x2="120" y2="64"/><line x1="148" y1="100" x2="156" y2="70"/><line x1="172" y1="112" x2="186" y2="86"/></g>` },
    'cpk-8': { summary: 'Human eye spotlighting the central iris and pupil pulsing gently', bg: '#E0F2FE', css: CSS_RING, body: `<path d="M36 120 Q120 58 204 120 Q120 182 36 120 Z" fill="#FFF" stroke="#1E293B" stroke-width="4"/><circle cx="120" cy="120" r="34" fill="#0EA5E9"/><circle cx="120" cy="120" r="16" fill="#0F172A"/><circle cx="128" cy="112" r="5" fill="#FFF"/><circle class="hl" cx="120" cy="120" r="40" fill="none" stroke="#EA580C" stroke-width="4" stroke-dasharray="7 5"/>` },
    'cpk-9': { summary: 'Glistening teardrop rolling gently from the corner of a soft eye', bg: '#E0F2FE', css: CSS_FLOAT, body: `<path d="M44 96 Q120 52 196 96 Q120 140 44 96 Z" fill="#FFF" stroke="#334155" stroke-width="3.5"/><circle cx="120" cy="96" r="22" fill="#0284C7"/><circle cx="120" cy="96" r="10" fill="#0F172A"/><g class="fl"><path d="M168 124 C184 148 190 162 190 172 C190 184 180 194 168 194 C156 194 146 184 146 172 C146 162 152 148 168 124 Z" fill="#38BDF8" stroke="#0284C7" stroke-width="3"/><ellipse cx="160" cy="168" rx="4" ry="9" fill="#FFF" opacity=".6"/></g>` },
    'cpk-10': { summary: 'Clean profile illustration of a human nose with subtle breathing highlight', bg: '#FFF7ED', css: CSS_PULSE, body: `<g class="pl"><path d="M112 48 C116 92 150 124 152 148 C154 166 132 176 108 172 C92 170 86 158 96 150" fill="#F1C27D" stroke="#B45309" stroke-width="4" stroke-linecap="round"/><ellipse cx="114" cy="160" rx="8" ry="5" fill="#92400E"/></g>` },
    'cpk-11': { summary: 'Face clearly highlighting a neat curved moustache and full beard', bg: '#FEF3C7', css: CSS_RING, body: faceDiagram({ highlightX: 120, highlightY: 158, rx: 38, ry: 22, moustache: true }) },
    'cpk-12': { summary: 'Expressive smiling lips curving warmly', bg: '#FFF1F2', css: CSS_PULSE, body: `<g class="pl"><path d="M46 120 Q84 82 120 100 Q156 82 194 120 Q156 164 120 162 Q84 164 46 120 Z" fill="#E11D48" stroke="#9F1239" stroke-width="3.5"/><path d="M56 120 Q120 132 184 120" stroke="#881337" stroke-width="3.5" fill="none"/><path d="M88 106 Q104 98 116 106" stroke="#FDA4AF" stroke-width="4" stroke-linecap="round" fill="none"/></g>` },
    'cpk-13': { summary: 'Open cheerful smiling mouth showing bright teeth', bg: '#FFF1F2', css: CSS_PULSE, body: `<g class="pl"><path d="M48 106 Q120 96 192 106 C188 164 156 178 120 178 C84 178 52 164 48 106 Z" fill="#9F1239" stroke="#881337" stroke-width="4"/><path d="M60 112 Q120 106 180 112 L174 130 H66 Z" fill="#FFF"/><ellipse cx="120" cy="162" rx="34" ry="14" fill="#FB7185"/></g>` },
    'cpk-14': { summary: 'Playful pink tongue clearly shown extending from a smiling mouth', bg: '#FFF1F2', css: CSS_ROCK, body: `<path d="M56 100 Q120 88 184 100 Q168 134 120 134 Q72 134 56 100 Z" fill="#881337"/><g class="rk"><path d="M86 112 H154 V156 C154 184 138 196 120 196 C102 196 86 184 86 156 Z" fill="#FB7185" stroke="#BE123C" stroke-width="3.5"/><line x1="120" y1="118" x2="120" y2="176" stroke="#E11D48" stroke-width="3" stroke-linecap="round"/></g>` },
    'cpk-15': { summary: 'Sparkling clean white tooth gleaming with health', bg: '#F0F9FF', css: `${CSS_PULSE}${CSS_SPARKLE}`, body: `<g class="pl"><path d="M84 58 C66 64 62 96 72 132 L82 184 C88 194 104 192 108 176 L114 148 H126 L132 176 C136 192 152 194 158 184 L168 132 C178 96 174 64 156 58 C140 52 128 62 120 62 C112 62 100 52 84 58 Z" fill="#FFF" stroke="#38BDF8" stroke-width="4"/></g>${sparkle(168, 66, 9, '#FACC15', 'sk')}${sparkle(72, 162, 7, '#38BDF8', 'sk2')}` },
    'cpk-16': { summary: 'Healthy pink gums cleanly highlighted around a neat row of white teeth', bg: '#FFF1F2', css: CSS_RING, body: `<path d="M44 82 Q120 56 196 82 V128 H44 Z" fill="#FB7185" stroke="#BE123C" stroke-width="3"/><g fill="#FFF" stroke="#94A3B8" stroke-width="2.5"><rect x="58" y="120" width="28" height="44" rx="8"/><rect x="88" y="120" width="30" height="48" rx="8"/><rect x="120" y="120" width="30" height="48" rx="8"/><rect x="152" y="120" width="28" height="44" rx="8"/></g><ellipse class="hl" cx="120" cy="100" rx="68" ry="20" fill="#F59E0B" fill-opacity=".22" stroke="#EA580C" stroke-width="3.5" stroke-dasharray="7 5"/>` },
    'cpk-17': { summary: 'Lower chin region clearly highlighted on a smiling portrait', bg: '#FEF3C7', css: CSS_RING, body: faceDiagram({ highlightX: 120, highlightY: 170, rx: 24, ry: 13 }) },
    'cpk-19': { summary: 'Detailed human ear receiving gentle radiating sound ripples', bg: '#FEF3C7', css: CSS_PULSE, body: `<path d="M108 56 C148 52 164 88 156 122 C148 154 134 186 112 186 C96 186 88 172 94 158" fill="#F1C27D" stroke="#B45309" stroke-width="4" stroke-linecap="round"/><path d="M114 78 C134 78 140 100 132 122 C126 138 114 144 114 156" fill="none" stroke="#B45309" stroke-width="3.5" stroke-linecap="round"/><path class="pl" d="M172 92 Q188 120 172 148 M188 78 Q210 120 188 162" stroke="#0EA5E9" stroke-width="4" fill="none" stroke-linecap="round"/>` },
    'cpk-20': { summary: 'Neck and throat region highlighted clearly beneath the chin', bg: '#FEF3C7', css: CSS_RING, body: faceDiagram({ highlightX: 120, highlightY: 184, rx: 24, ry: 14 }) },
    'cpk-21': { summary: 'Neat central parting of hair highlighted cleanly at the top of the head', bg: '#FEF3C7', css: CSS_RING, body: faceDiagram({ highlightX: 120, highlightY: 76, rx: 14, ry: 20, hairStyle: 'parting' }) },
    'cpk-22': { summary: 'Glossy flowing dark waves of hair swaying gently', bg: '#F5F3FF', css: CSS_SWAY, body: `<g class="sw"><path d="M68 186 C56 116 74 52 120 48 C166 52 184 116 172 186 C154 176 138 188 120 178 C102 188 86 176 68 186 Z" fill="#1E293B"/><path d="M96 68 Q84 118 94 166 M120 64 Q112 118 122 166 M144 68 Q154 118 144 166" stroke="#64748B" stroke-width="3.5" fill="none" stroke-linecap="round"/></g>` },
    'cpk-23': { summary: 'Neatly woven long hair braid tied with a bright red ribbon swaying softly', bg: '#FFF1F2', css: `${CSS_SWAY}${CSS_RING}`, body: faceDiagram({ highlightX: 170, highlightY: 162, rx: 20, ry: 44, hairStyle: 'braid' }) },
    'cpk-24': { summary: 'Smooth gleaming bald head clearly illustrated', bg: '#FEF3C7', css: CSS_RING, body: faceDiagram({ highlightX: 120, highlightY: 78, rx: 40, ry: 22, hairStyle: 'bald' }) },
    'cpk-25': { summary: 'Cleanly shaved head clearly illustrated with focus halo', bg: '#F1F5F9', css: CSS_RING, body: faceDiagram({ highlightX: 120, highlightY: 78, rx: 42, ry: 24, hairStyle: 'shaved' }) },
    'cpk-26': { summary: 'Human shoulder region clearly highlighted on upper torso', bg: '#E0F2FE', css: CSS_RING, body: bodyRegionDiagram(150, 88, 22, 16) },
    'cpk-27': { summary: 'Open friendly waving hand with five clear fingers', bg: '#FEF3C7', css: CSS_ROCK, body: `<g class="rk"><path d="M84 198 V142 L68 112 C64 104 76 98 82 108 L92 126 V74 C92 64 104 64 104 74 V116 V60 C104 50 116 50 116 60 V116 V62 C116 52 128 52 128 62 V116 V78 C128 68 140 68 140 78 V146 C140 168 130 184 126 198 Z" fill="#F1C27D" stroke="#B45309" stroke-width="3.5" stroke-linejoin="round"/></g>` },
    'cpk-28': { summary: 'Bent arm clearly highlighting the elbow joint', bg: '#FEF3C7', css: CSS_RING, body: `<path d="M74 64 L102 146 L178 134" stroke="#F1C27D" stroke-width="26" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M74 64 L102 146 L178 134" stroke="#B45309" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity=".35"/><circle class="hl" cx="102" cy="146" r="24" fill="#F59E0B" fill-opacity=".26" stroke="#EA580C" stroke-width="4" stroke-dasharray="7 5"/>` },
    'cpk-29': { summary: 'Hand and forearm clearly highlighting the wrist joint', bg: '#FEF3C7', css: CSS_RING, body: `<rect x="98" y="138" width="44" height="66" rx="14" fill="#F1C27D" stroke="#B45309" stroke-width="3"/><path d="M90 138 L80 96 C78 88 90 86 94 94 L100 116 V66 C100 58 112 58 112 66 V110 V60 C112 52 124 52 124 60 V110 V68 C124 60 136 60 136 68 V114 V82 C136 74 148 74 148 82 V138 Z" fill="#F1C27D" stroke="#B45309" stroke-width="3"/><ellipse class="hl" cx="120" cy="146" rx="34" ry="14" fill="#F59E0B" fill-opacity=".28" stroke="#EA580C" stroke-width="4" stroke-dasharray="7 5"/>` },
    'cpk-30': { summary: 'Open hand clearly highlighting the center of the palm', bg: '#FEF3C7', css: CSS_RING, body: `<path d="M84 196 V140 L68 110 C64 102 76 96 82 106 L92 124 V74 C92 64 104 64 104 74 V116 V60 C104 50 116 50 116 60 V116 V62 C116 52 128 52 128 62 V116 V78 C128 68 140 68 140 78 V146 C140 168 130 184 126 196 Z" fill="#F1C27D" stroke="#B45309" stroke-width="3.5"/><circle class="hl" cx="114" cy="148" r="22" fill="#F59E0B" fill-opacity=".28" stroke="#EA580C" stroke-width="4" stroke-dasharray="7 5"/>` },
    'cpk-31': { summary: 'Hand clearly pointing and highlighting a single upright finger', bg: '#FEF3C7', css: CSS_RING, body: `<rect x="86" y="128" width="68" height="62" rx="22" fill="#F1C27D" stroke="#B45309" stroke-width="3"/><rect x="108" y="48" width="24" height="90" rx="12" fill="#F1C27D" stroke="#B45309" stroke-width="3"/><ellipse class="hl" cx="120" cy="84" rx="20" ry="40" fill="#F59E0B" fill-opacity=".25" stroke="#EA580C" stroke-width="4" stroke-dasharray="7 5"/>` },
    'cpk-32': { summary: 'Hand giving a clear upright thumbs-up highlighting the thumb', bg: '#FEF3C7', css: CSS_ROCK, body: `<g class="rk"><rect x="92" y="114" width="68" height="68" rx="20" fill="#F1C27D" stroke="#B45309" stroke-width="3"/><path d="M96 122 L96 74 C96 58 118 58 118 74 L118 118" fill="#F1C27D" stroke="#B45309" stroke-width="3"/><circle class="hl" cx="107" cy="86" r="22" fill="#F59E0B" fill-opacity=".25" stroke="#EA580C" stroke-width="4" stroke-dasharray="6 4"/></g>` },
    'cpk-33': { summary: 'Close-up fingertip clearly highlighting a clean smooth fingernail', bg: '#FFF1F2', css: CSS_RING, body: `<path d="M84 204 V104 C84 62 156 62 156 104 V204 Z" fill="#F1C27D" stroke="#B45309" stroke-width="3.5"/><path d="M98 118 V92 C98 72 142 72 142 92 V118 Q120 126 98 118 Z" fill="#FFE4E6" stroke="#E11D48" stroke-width="3"/><ellipse class="hl" cx="120" cy="96" rx="30" ry="28" fill="#F59E0B" fill-opacity=".2" stroke="#EA580C" stroke-width="3.5" stroke-dasharray="7 5"/>` },
    'cpk-34': { summary: 'Closed strong fist pulsing lightly with energy', bg: '#FEF3C7', css: CSS_PULSE, body: `<g class="pl"><rect x="70" y="96" width="100" height="84" rx="26" fill="#F1C27D" stroke="#B45309" stroke-width="3.5"/><path d="M96 96 V132 M120 96 V132 M144 96 V132" stroke="#B45309" stroke-width="3"/><rect x="74" y="130" width="58" height="22" rx="11" fill="#F1C27D" stroke="#B45309" stroke-width="3"/></g>` },
    'cpk-35': { summary: 'Upper torso diagram highlighting the chest region clearly', bg: '#E0F2FE', css: CSS_RING, body: bodyRegionDiagram(120, 102, 26, 16) },
    'cpk-36': { summary: 'Torso diagram clearly highlighting the stomach and abdomen', bg: '#E0F2FE', css: CSS_RING, body: bodyRegionDiagram(120, 128, 24, 15) },
    'cpk-37': { summary: 'Abdomen diagram clearly highlighting the central navel', bg: '#FEF3C7', css: CSS_RING, body: `<rect x="64" y="54" width="112" height="132" rx="28" fill="#F1C27D" stroke="#B45309" stroke-width="3"/><circle cx="120" cy="134" r="6" fill="#92400E"/><circle class="hl" cx="120" cy="134" r="22" fill="#F59E0B" fill-opacity=".25" stroke="#EA580C" stroke-width="4" stroke-dasharray="6 4"/>` },
    'cpk-38': { summary: 'Standing figure highlighting the waistline clearly', bg: '#E0F2FE', css: CSS_RING, body: bodyRegionDiagram(120, 140, 32, 12) },
    'cpk-39': { summary: 'Standing figure highlighting the upper leg/thigh region clearly', bg: '#E0F2FE', css: CSS_RING, body: bodyRegionDiagram(133, 162, 18, 22) },
    'cpk-40': { summary: 'Full lower limb leg clearly illustrated stepping gently', bg: '#FEF3C7', css: CSS_ROCK, body: `<g class="rk"><path d="M98 44 H134 L128 168 L168 182 C176 186 172 198 160 198 H94 V168 Z" fill="#F1C27D" stroke="#B45309" stroke-width="3.5" stroke-linejoin="round"/></g>` },
    'cpk-41': { summary: 'Leg profile clearly highlighting the bending knee joint', bg: '#FEF3C7', css: CSS_RING, body: `<path d="M96 46 L132 120 L102 196" stroke="#F1C27D" stroke-width="28" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M96 46 L132 120 L102 196" stroke="#B45309" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity=".35"/><circle class="hl" cx="132" cy="120" r="24" fill="#F59E0B" fill-opacity=".28" stroke="#EA580C" stroke-width="4" stroke-dasharray="7 5"/>` },
    'cpk-42': { summary: 'Clean profile of a human foot with toes gently tapping', bg: '#FEF3C7', css: CSS_ROCK, body: `<g class="rk"><path d="M72 64 V136 C72 162 84 176 108 176 H174 C188 176 192 162 180 154 L132 132 V64 Z" fill="#F1C27D" stroke="#B45309" stroke-width="3.5" stroke-linejoin="round"/></g>` },
    'cpk-43': { summary: 'Foot profile clearly highlighting the ankle joint', bg: '#FEF3C7', css: CSS_RING, body: `<path d="M76 62 V136 C76 162 88 176 110 176 H176 C188 176 190 162 178 154 L130 132 V62 Z" fill="#F1C27D" stroke="#B45309" stroke-width="3.5"/><circle class="hl" cx="104" cy="134" r="24" fill="#F59E0B" fill-opacity=".28" stroke="#EA580C" stroke-width="4" stroke-dasharray="7 5"/>` },
    'cpk-44': { summary: 'Foot profile clearly highlighting the rear heel', bg: '#FEF3C7', css: CSS_RING, body: `<path d="M76 62 V136 C76 162 88 176 110 176 H176 C188 176 190 162 178 154 L130 132 V62 Z" fill="#F1C27D" stroke="#B45309" stroke-width="3.5"/><circle class="hl" cx="84" cy="164" r="22" fill="#F59E0B" fill-opacity=".28" stroke="#EA580C" stroke-width="4" stroke-dasharray="7 5"/>` },
    'cpk-45': { summary: 'Bottom view of a human foot clearly highlighting the sole', bg: '#FEF3C7', css: CSS_RING, body: `<ellipse cx="120" cy="138" rx="34" ry="52" fill="#F1C27D" stroke="#B45309" stroke-width="3"/><circle cx="96" cy="74" r="10" fill="#F1C27D" stroke="#B45309" stroke-width="2.5"/><circle cx="114" cy="68" r="8" fill="#F1C27D" stroke="#B45309" stroke-width="2.5"/><circle cx="130" cy="72" r="7.5" fill="#F1C27D" stroke="#B45309" stroke-width="2.5"/><circle cx="144" cy="80" r="7" fill="#F1C27D" stroke="#B45309" stroke-width="2.5"/><ellipse class="hl" cx="120" cy="138" rx="26" ry="42" fill="#F59E0B" fill-opacity=".25" stroke="#EA580C" stroke-width="4" stroke-dasharray="7 5"/>` },
    'cpk-46': { summary: 'Rear view of human torso clearly highlighting the back', bg: '#FEF3C7', css: CSS_RING, body: bodyRegionDiagram(120, 110, 28, 28, true) },
    'cpk-47': { summary: 'Clean medical bandage covering a small skin wound gently pulsing', bg: '#FFF1F2', css: CSS_PULSE, body: `<rect x="44" y="88" width="152" height="64" rx="28" fill="#F1C27D" stroke="#B45309" stroke-width="3"/><g class="pl"><rect x="74" y="102" width="92" height="36" rx="14" transform="rotate(-14 120 120)" fill="#FDE68A" stroke="#D97706" stroke-width="3"/><rect x="106" y="108" width="28" height="24" rx="4" transform="rotate(-14 120 120)" fill="#FFF"/><path d="M120 112 V128 M112 120 H128" stroke="#EF4444" stroke-width="3.5" stroke-linecap="round"/></g>` },
    'cpk-48': { summary: 'Glistening crimson blood drop pulsing softly', bg: '#FEF2F2', css: CSS_PULSE, body: `<g class="pl"><path d="M120 42 C156 90 168 118 168 140 C168 168 146 188 120 188 C94 188 72 168 72 140 C72 118 84 90 120 42 Z" fill="#DC2626" stroke="#991B1B" stroke-width="3.5"/><ellipse cx="102" cy="130" rx="8" ry="18" transform="rotate(14 102 130)" fill="#FCA5A5" opacity=".55"/></g>` },
    'cpk-49': { summary: 'Close-up cheek highlighting a small dark beauty mole', bg: '#FEF3C7', css: CSS_RING, body: faceDiagram({ highlightX: 144, highlightY: 142, rx: 14, ry: 14, extra: '<circle cx="144" cy="142" r="4.5" fill="#1C1917"/>' }) },
    'cpk-50': { summary: 'Skin surface clearly illustrating a raised pulsing swelling bump', bg: '#FFF1F2', css: CSS_PULSE, body: `<path d="M24 156 Q86 156 102 126 Q120 92 138 126 Q154 156 216 156 L216 208 L24 208 Z" fill="#F1C27D" stroke="#B45309" stroke-width="3"/><ellipse class="pl" cx="120" cy="124" rx="28" ry="18" fill="#FB7185" fill-opacity=".45" stroke="#E11D48" stroke-width="3" stroke-dasharray="6 4"/>` },
    'cpk-51': { summary: 'Close-up skin bump highlighting a small raised pimple/boil', bg: '#FFF1F2', css: CSS_PULSE, body: `<path d="M28 164 Q120 156 212 164 L212 208 L28 208 Z" fill="#F1C27D" stroke="#B45309" stroke-width="3"/><g class="pl"><path d="M88 160 Q120 100 152 160 Z" fill="#F43F5E" stroke="#BE123C" stroke-width="3"/><circle cx="120" cy="126" r="8" fill="#FEF9C3"/></g>` },
    'cpk-52': { summary: 'Clean educational anatomical skull gently floating', bg: '#F1F5F9', css: CSS_FLOAT, body: `<g class="fl"><path d="M68 110 C68 62 172 62 172 110 C172 136 158 152 148 160 V182 H92 V160 C82 152 68 136 68 110 Z" fill="#FFF" stroke="#475569" stroke-width="3.5"/><circle cx="98" cy="116" r="14" fill="#334155"/><circle cx="142" cy="116" r="14" fill="#334155"/><polygon points="120,130 112,146 128,146" fill="#334155"/><line x1="106" y1="166" x2="106" y2="182" stroke="#475569" stroke-width="3"/><line x1="120" y1="166" x2="120" y2="182" stroke="#475569" stroke-width="3"/><line x1="134" y1="166" x2="134" y2="182" stroke="#475569" stroke-width="3"/></g>` },
    'cpk-53': { summary: 'Detailed rosy human brain pulsing softly with bright thought waves', bg: '#FDF2F8', css: CSS_PULSE, body: `<g class="pl"><path d="M118 68 C78 66 56 96 64 128 C58 156 84 176 116 172 Z" fill="#F472B6" stroke="#BE185D" stroke-width="3.5"/><path d="M122 68 C162 66 184 96 176 128 C182 156 156 176 124 172 Z" fill="#F9A8D4" stroke="#BE185D" stroke-width="3.5"/><path d="M84 102 Q100 94 108 110 M82 136 Q98 128 110 144 M156 102 Q140 94 132 110 M158 136 Q142 128 130 144" stroke="#BE185D" stroke-width="3" fill="none" stroke-linecap="round"/></g>` },
    'cpk-54': { summary: 'Friendly educational human skeleton showing skull, ribcage and limb bones', bg: '#F1F5F9', css: CSS_FLOAT, body: `<g class="fl" stroke="#475569" stroke-width="3" fill="#FFF"><circle cx="120" cy="54" r="18"/><line x1="120" y1="72" x2="120" y2="144" stroke-width="6"/><path d="M94 88 H146 M96 102 H144 M98 116 H142 M102 130 H138" stroke-width="4.5" stroke-linecap="round"/><path d="M94 88 L72 132 M146 88 L168 132 M104 146 L96 198 M136 146 L144 198" stroke-width="6" stroke-linecap="round"/><circle cx="113" cy="52" r="3.5" fill="#334155"/><circle cx="127" cy="52" r="3.5" fill="#334155"/></g>` },
    'cpk-55': { summary: 'Stacked vertebral spine/backbone curving smoothly', bg: '#F1F5F9', css: CSS_SWAY, body: `<g class="sw">${[52, 74, 96, 118, 140, 162, 184].map((y, i) => `<rect x="${96 + Math.sin(i * 0.8) * 8}" y="${y}" width="48" height="16" rx="7" fill="#FFF" stroke="#475569" stroke-width="3"/>`).join('')}</g>` },
    'cpk-56': { summary: 'Clean ivory anatomical bone gently rocking', bg: '#F1F5F9', css: CSS_ROCK, body: `<g class="rk" transform="rotate(-24 120 120)"><rect x="64" y="106" width="112" height="28" fill="#FFF" stroke="#475569" stroke-width="3.5"/><circle cx="64" cy="106" r="16" fill="#FFF" stroke="#475569" stroke-width="3.5"/><circle cx="64" cy="134" r="16" fill="#FFF" stroke="#475569" stroke-width="3.5"/><circle cx="176" cy="106" r="16" fill="#FFF" stroke="#475569" stroke-width="3.5"/><circle cx="176" cy="134" r="16" fill="#FFF" stroke="#475569" stroke-width="3.5"/><rect x="64" y="109" width="112" height="22" fill="#FFF"/></g>` },
    'cpk-57': { summary: 'Warm crimson heart beating steadily with rhythmic life pulse', bg: '#FFF1F2', css: CSS_BEAT, body: `<path class="bt" d="M120 186 C64 148 48 114 48 88 C48 64 68 48 92 48 C108 48 116 58 120 68 C124 58 132 48 148 48 C172 48 192 64 192 88 C192 114 176 148 120 186 Z" fill="#E11D48" stroke="#9F1239" stroke-width="3.5"/>` },
    'cpk-58': { summary: 'Pair of healthy rosy lungs expanding and relaxing smoothly with breath', bg: '#FFF1F2', css: CSS_PULSE, body: `<rect x="113" y="42" width="14" height="58" rx="6" fill="#CBD5E1" stroke="#64748B" stroke-width="2.5"/><path d="M120 88 L94 108 M120 88 L146 108" stroke="#94A3B8" stroke-width="8" stroke-linecap="round"/><g class="pl"><path d="M108 86 C70 90 52 134 58 176 C64 192 98 188 108 172 Z" fill="#FB7185" stroke="#BE123C" stroke-width="3"/><path d="M132 86 C170 90 188 134 182 176 C176 192 142 188 132 172 Z" fill="#FB7185" stroke="#BE123C" stroke-width="3"/></g>` },
    'cpk-59': { summary: 'Coiled digestive intestine clearly illustrated in soft anatomical pink', bg: '#FFF1F2', css: CSS_PULSE, body: `<g class="pl"><path d="M68 74 H172 C184 74 184 102 168 102 H72 C56 102 56 130 72 130 H168 C184 130 184 158 168 158 H88 C74 158 74 182 96 182 H120" stroke="#F472B6" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M68 74 H172 C184 74 184 102 168 102 H72 C56 102 56 130 72 130 H168 C184 130 184 158 168 158 H88 C74 158 74 182 96 182 H120" stroke="#BE185D" stroke-width="3" fill="none"/></g>` },
    'cpk-60': { summary: 'Anatomical reddish-brown liver with twin lobes pulsing softly', bg: '#FEF2F2', css: CSS_PULSE, body: `<g class="pl"><path d="M56 134 C56 86 112 72 186 84 C194 106 164 130 124 142 C96 152 72 174 58 166 C52 160 54 146 56 134 Z" fill="#B91C1C" stroke="#7F1D1D" stroke-width="3.5"/><line x1="118" y1="82" x2="112" y2="144" stroke="#7F1D1D" stroke-width="3"/></g>` },
  };

  const entry = map[id];
  if (entry) {
    return {
      motionSummary: entry.summary,
      svg: wrapSceneSvg(entry.bg, entry.css, entry.body, title, entry.bgBottom),
    };
  }
  return {
    motionSummary: `Clear anatomical highlight for ${word.english}`,
    svg: wrapSceneSvg('#FEF3C7', CSS_RING, faceDiagram({ highlightX: 120, highlightY: 122, rx: 46, ry: 46 }), title),
  };
}
