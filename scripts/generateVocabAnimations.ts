import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { SANSKRIT_WORDS, type SanskritWord, type WordCategory } from '../src/data/sanskritData.ts';

type AnimationTier = 'bespoke-hero' | 'concept-visual' | 'semantic-scene' | 'static-fallback';

interface GeneratedManifestEntry {
  wordId: string;
  devanagari: string;
  english: string;
  category: WordCategory;
  status: 'animated' | 'static-fallback';
  tier: AnimationTier;
  assetPath: string | null;
  motionSummary: string;
  sizeBytes: number;
  gzipBytes: number;
}

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'vocab-animations');
const MANIFEST_PATH = path.join(ROOT, 'src', 'data', 'vocabAnimationManifest.ts');

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapSvg(bg: string, css: string, body: string, title: string): string {
  const minCss = css.replace(/\s+/g, ' ').trim();
  const minBody = body.replace(/\n\s+/g, '\n').trim();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" role="img" aria-label="${escapeXml(title)}"><style>@media(prefers-reduced-motion:reduce){*{animation:none!important}}${minCss}</style><rect x="2" y="2" width="92" height="92" rx="22" fill="${bg}"/>${minBody}</svg>`;
}

/**
 * Hand-crafted bespoke multi-part storybook vector animations for flagship words
 * (animals, verbs/actions, nature, fruits/food, people, home/classroom, transport, music, geometry).
 */
interface BespokeSpec {
  svg: string;
  motionSummary: string;
}

function buildBespokeHero(word: SanskritWord): BespokeSpec | null {
  const id = word.id;
  const en = word.english.toLowerCase();

  // 1. सिंहः — Lion gives a short friendly roar with golden sound arcs, then sits calmly
  if (id === 'simha') {
    return {
      motionSummary: 'Golden lion gives a friendly roar with sound waves, then settles naturally',
      svg: wrapSvg(
        '#FEF3C7',
        `
        .jaw{transform-origin:48px 54px;animation:roar 3.4s ease-in-out infinite}
        .wave{opacity:0;transform-origin:70px 48px;animation:rw 3.4s ease-out infinite}
        .wave2{opacity:0;transform-origin:70px 48px;animation:rw 3.4s ease-out .18s infinite}
        .tail{transform-origin:70px 72px;animation:tw 3.4s ease-in-out infinite}
        .head{transform-origin:48px 52px;animation:hd 3.4s ease-in-out infinite}
        .eye{transform-origin:48px 43px;animation:bl 3.4s ease-in-out infinite}
        @keyframes roar{0%,15%{transform:scaleY(.25)}28%,42%{transform:scaleY(1.15)}55%,100%{transform:scaleY(.25)}}
        @keyframes rw{0%,22%{opacity:0;transform:scale(.5)}32%{opacity:.9;transform:scale(1)}46%,100%{opacity:0;transform:scale(1.25)}}
        @keyframes hd{0%,15%{transform:translateY(0) scale(1)}30%,42%{transform:translateY(-2px) scale(1.04)}58%,100%{transform:translateY(1px) scale(1)}}
        @keyframes tw{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(12deg)}}
        @keyframes bl{0%,72%,78%,100%{transform:scaleY(1)}75%{transform:scaleY(.12)}}
        `,
        `
        <ellipse cx="48" cy="82" rx="25" ry="5" fill="#FDE68A"/>
        <path class="tail" d="M67 72 Q82 68 80 55" stroke="#D97706" stroke-width="4" stroke-linecap="round" fill="none"/>
        <circle class="tail" cx="80" cy="54" r="4.5" fill="#92400E"/>
        <rect x="33" y="59" width="30" height="21" rx="12" fill="#F59E0B"/>
        <rect x="36" y="71" width="9" height="10" rx="4.5" fill="#FBBF24"/>
        <rect x="51" y="71" width="9" height="10" rx="4.5" fill="#FBBF24"/>
        <g class="head">
          <circle cx="48" cy="45" r="22" fill="#B45309"/>
          <circle cx="31" cy="31" r="6" fill="#D97706"/><circle cx="65" cy="31" r="6" fill="#D97706"/>
          <circle cx="31" cy="31" r="3" fill="#FDE68A"/><circle cx="65" cy="31" r="3" fill="#FDE68A"/>
          <circle cx="48" cy="45" r="16" fill="#FBBF24"/>
          <ellipse cx="48" cy="52" rx="9" ry="6" fill="#FEF3C7"/>
          <g class="eye"><circle cx="41" cy="42" r="2.6" fill="#1E293B"/><circle cx="55" cy="42" r="2.6" fill="#1E293B"/><circle cx="42" cy="41" r=".9" fill="#FFF"/><circle cx="56" cy="41" r=".9" fill="#FFF"/></g>
          <polygon points="44,48 52,48 48,52" fill="#78350F"/>
          <ellipse class="jaw" cx="48" cy="55" rx="5.5" ry="4.8" fill="#991B1B"/>
          <path d="M34 51 L26 49 M34 54 L26 55 M62 51 L70 49 M62 54 L70 55" stroke="#78350F" stroke-width="1.5" stroke-linecap="round"/>
        </g>
        <path class="wave" d="M72 39 Q79 46 72 54" stroke="#EA580C" stroke-width="2.6" stroke-linecap="round" fill="none"/>
        <path class="wave2" d="M78 35 Q87 46 78 58" stroke="#F97316" stroke-width="2.2" stroke-linecap="round" fill="none"/>
        `,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 2. गजः — Elephant gently moves trunk and flaps both wide ears
  if (id === 'gaja') {
    return {
      motionSummary: 'Friendly elephant gently swings its trunk and flaps its wide ears',
      svg: wrapSvg(
        '#E0F2FE',
        `
        .el{transform-origin:34px 44px;animation:earL 2.8s ease-in-out infinite}
        .er{transform-origin:62px 44px;animation:earR 2.8s ease-in-out infinite}
        .tr{transform-origin:48px 50px;animation:trk 2.8s ease-in-out infinite}
        .puff{opacity:0;animation:pf 2.8s ease-out infinite}
        @keyframes earL{0%,100%{transform:rotate(0deg)}50%{transform:rotate(12deg)}}
        @keyframes earR{0%,100%{transform:rotate(0deg)}50%{transform:rotate(-12deg)}}
        @keyframes trk{0%,100%{transform:rotate(-6deg)}45%{transform:rotate(18deg) translateY(-2px)}}
        @keyframes pf{0%,35%{opacity:0;transform:translate(0,0) scale(.5)}52%{opacity:.85;transform:translate(6px,-6px) scale(1)}70%,100%{opacity:0;transform:translate(10px,-11px) scale(1.2)}}
        `,
        `
        <ellipse cx="48" cy="83" rx="26" ry="5" fill="#BAE6FD"/>
        <ellipse class="el" cx="24" cy="46" rx="14" ry="18" fill="#64748B"/>
        <ellipse class="el" cx="25" cy="47" rx="9" ry="12" fill="#FDA4AF" opacity=".55"/>
        <ellipse class="er" cx="72" cy="46" rx="14" ry="18" fill="#64748B"/>
        <ellipse class="er" cx="71" cy="47" rx="9" ry="12" fill="#FDA4AF" opacity=".55"/>
        <rect x="31" y="55" width="34" height="24" rx="13" fill="#64748B"/>
        <rect x="34" y="70" width="9" height="11" rx="4" fill="#475569"/>
        <rect x="53" y="70" width="9" height="11" rx="4" fill="#475569"/>
        <circle cx="48" cy="43" r="18" fill="#94A3B8"/>
        <circle cx="41" cy="40" r="2.6" fill="#0F172A"/><circle cx="55" cy="40" r="2.6" fill="#0F172A"/>
        <circle cx="42" cy="39" r=".9" fill="#FFF"/><circle cx="56" cy="39" r=".9" fill="#FFF"/>
        <path d="M39 51 Q35 56 39 58" stroke="#F8FAFC" stroke-width="3" stroke-linecap="round" fill="none"/>
        <path d="M57 51 Q61 56 57 58" stroke="#F8FAFC" stroke-width="3" stroke-linecap="round" fill="none"/>
        <path class="tr" d="M48 48 C48 61 53 69 62 66 C66 64 66 59 62 59" stroke="#94A3B8" stroke-width="8" stroke-linecap="round" fill="none"/>
        <circle class="puff" cx="69" cy="54" r="3" fill="#38BDF8"/>
        <circle class="puff" cx="75" cy="49" r="2" fill="#7DD3FC"/>
        `,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 3. अश्वः — Horse smoothly gallops with articulated legs & flowing tail
  if (id === 'ashva') {
    return {
      motionSummary: 'Chestnut horse gallops briskly with moving legs and flowing mane',
      svg: wrapSvg(
        '#ECFDF5',
        `
        .bd{animation:glp .95s ease-in-out infinite}
        .lf{transform-origin:36px 59px;animation:legF .95s ease-in-out infinite}
        .lb{transform-origin:60px 59px;animation:legB .95s ease-in-out infinite}
        .tl{transform-origin:68px 50px;animation:tail .95s ease-in-out infinite}
        .dst{animation:dust .95s linear infinite}
        @keyframes glp{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-5px) rotate(3deg)}}
        @keyframes legF{0%,100%{transform:rotate(24deg)}50%{transform:rotate(-26deg)}}
        @keyframes legB{0%,100%{transform:rotate(-24deg)}50%{transform:rotate(26deg)}}
        @keyframes tail{0%,100%{transform:rotate(8deg)}50%{transform:rotate(-16deg)}}
        @keyframes dust{0%{opacity:.7;transform:translateX(0) scale(.6)}100%{opacity:0;transform:translateX(14px) scale(1.3)}}
        `,
        `
        <rect x="6" y="75" width="84" height="12" rx="6" fill="#BBF7D0"/>
        <circle class="dst" cx="62" cy="76" r="4" fill="#D9F99D"/>
        <g class="bd">
          <path class="tl" d="M67 49 Q81 48 82 61" stroke="#451A03" stroke-width="5" stroke-linecap="round" fill="none"/>
          <path class="lf" d="M36 59 L30 75" stroke="#92400E" stroke-width="5.5" stroke-linecap="round"/>
          <path class="lb" d="M60 59 L66 75" stroke="#92400E" stroke-width="5.5" stroke-linecap="round"/>
          <ellipse cx="49" cy="54" rx="20" ry="12" fill="#B45309"/>
          <path d="M35 47 L28 30 L38 30 L45 48 Z" fill="#B45309"/>
          <path d="M37 31 Q43 37 42 46" stroke="#451A03" stroke-width="4.5" stroke-linecap="round" fill="none"/>
          <ellipse cx="26" cy="34" rx="11" ry="7" transform="rotate(-18 26 34)" fill="#B45309"/>
          <polygon points="31,26 35,20 37,27" fill="#92400E"/>
          <circle cx="27" cy="32" r="2" fill="#0F172A"/>
          <path class="lb" d="M40 59 L36 75" stroke="#B45309" stroke-width="5.5" stroke-linecap="round"/>
          <path class="lf" d="M56 59 L60 75" stroke="#B45309" stroke-width="5.5" stroke-linecap="round"/>
        </g>
        `,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 4. वानरः / कपिः — Monkey jumps playfully with curling tail
  if (id === 'vanara' || id === 'cpk-601') {
    return {
      motionSummary: 'Playful monkey hops energetically with swinging arms and curling tail',
      svg: wrapSvg(
        '#FEF9C3',
        `
        .mk{animation:jmp 1.4s cubic-bezier(.34,1.3,.64,1) infinite}
        .sh{transform-origin:48px 82px;animation:shd 1.4s ease-in-out infinite}
        .tl{transform-origin:60px 62px;animation:tlw 1.4s ease-in-out infinite}
        @keyframes jmp{0%,100%{transform:translateY(0)}45%{transform:translateY(-13px)}}
        @keyframes shd{0%,100%{transform:scaleX(1);opacity:.8}45%{transform:scaleX(.62);opacity:.35}}
        @keyframes tlw{0%,100%{transform:rotate(-10deg)}50%{transform:rotate(18deg)}}
        `,
        `
        <ellipse class="sh" cx="48" cy="82" rx="18" ry="4.5" fill="#FDE047"/>
        <g class="mk">
          <path class="tl" d="M59 62 C74 62 79 47 71 42 C66 39 64 46 69 47" stroke="#92400E" stroke-width="4" stroke-linecap="round" fill="none"/>
          <path d="M35 55 Q23 47 26 38" stroke="#92400E" stroke-width="5" stroke-linecap="round" fill="none"/>
          <path d="M61 55 Q73 47 70 38" stroke="#92400E" stroke-width="5" stroke-linecap="round" fill="none"/>
          <ellipse cx="48" cy="61" rx="13" ry="14" fill="#92400E"/>
          <ellipse cx="48" cy="62" rx="8" ry="9" fill="#FDE68A"/>
          <path d="M40 72 L36 79 M56 72 L60 79" stroke="#78350F" stroke-width="5" stroke-linecap="round"/>
          <circle cx="32" cy="40" r="6" fill="#92400E"/><circle cx="64" cy="40" r="6" fill="#92400E"/>
          <circle cx="32" cy="40" r="3" fill="#FDE68A"/><circle cx="64" cy="40" r="3" fill="#FDE68A"/>
          <circle cx="48" cy="41" r="14" fill="#92400E"/>
          <ellipse cx="48" cy="45" rx="10" ry="7.5" fill="#FDE68A"/>
          <circle cx="43" cy="39" r="2.2" fill="#0F172A"/><circle cx="53" cy="39" r="2.2" fill="#0F172A"/>
          <path d="M44 47 Q48 51 52 47" stroke="#78350F" stroke-width="2" stroke-linecap="round" fill="none"/>
        </g>
        `,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 5. मयूरः — Peacock fans open its dazzling tail feathers
  if (id === 'mayura') {
    return {
      motionSummary: 'Radiant peacock gracefully fans open its jewel-spotted tail feathers',
      svg: wrapSvg(
        '#CCFBF1',
        `
        .fan{transform-origin:48px 66px;animation:fn 3.2s ease-in-out infinite}
        @keyframes fn{0%,100%{transform:scale(.62);opacity:.85}45%,65%{transform:scale(1.03);opacity:1}}
        `,
        `
        <g class="fan">
          ${[-60, -36, -12, 12, 36, 60]
            .map(
              (deg) => `<g transform="rotate(${deg} 48 66)">
            <ellipse cx="48" cy="31" rx="8.5" ry="20" fill="#0D9488"/>
            <ellipse cx="48" cy="23" rx="5" ry="6.5" fill="#FACC15"/>
            <circle cx="48" cy="23" r="2.8" fill="#1D4ED8"/>
          </g>`,
            )
            .join('')}
        </g>
        <ellipse cx="48" cy="69" rx="11" ry="13" fill="#1D4ED8"/>
        <path d="M48 60 L48 41" stroke="#1E40AF" stroke-width="7" stroke-linecap="round"/>
        <circle cx="48" cy="38" r="7.5" fill="#2563EB"/>
        <path d="M46 30 L44 24 M48 29 L48 23 M50 30 L52 24" stroke="#0F766E" stroke-width="1.6" stroke-linecap="round"/>
        <polygon points="54,37 61,39 54,41" fill="#F59E0B"/>
        <circle cx="50" cy="37" r="1.6" fill="#FFF"/>
        <path d="M44 80 L43 87 M52 80 L53 87" stroke="#D97706" stroke-width="2.6" stroke-linecap="round"/>
        `,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 6. मण्डूकः — Frog hops joyfully over a lily pad with water ripples
  if (id === 'manduka') {
    return {
      motionSummary: 'Cheerful green frog hops in a playful arc above a lily pad',
      svg: wrapSvg(
        '#DCFCE7',
        `
        .fg{animation:hp 1.8s cubic-bezier(.32,1.25,.64,1) infinite}
        .rp{transform-origin:48px 77px;animation:rip 1.8s ease-out infinite}
        @keyframes hp{0%,18%,100%{transform:translateY(0) scaleY(1)}10%{transform:translateY(2px) scaleY(.88)}52%{transform:translateY(-16px) scaleY(1.06)}}
        @keyframes rip{0%,15%{opacity:.85;transform:scale(.8)}60%{opacity:.2;transform:scale(1.22)}100%{opacity:0;transform:scale(1.3)}}
        `,
        `
        <ellipse cx="48" cy="77" rx="34" ry="8" fill="#7DD3FC" opacity=".55"/>
        <ellipse class="rp" cx="48" cy="77" rx="28" ry="6.5" fill="none" stroke="#38BDF8" stroke-width="2"/>
        <path d="M22 76 C22 69 74 69 74 76 C74 82 54 83 48 77 C42 83 22 82 22 76 Z" fill="#16A34A"/>
        <g class="fg">
          <ellipse cx="48" cy="60" rx="17" ry="13" fill="#22C55E"/>
          <ellipse cx="48" cy="64" rx="11" ry="7.5" fill="#BBF7D0"/>
          <circle cx="38" cy="47" r="6.5" fill="#22C55E"/><circle cx="58" cy="47" r="6.5" fill="#22C55E"/>
          <circle cx="38" cy="46" r="3.8" fill="#FFF"/><circle cx="58" cy="46" r="3.8" fill="#FFF"/>
          <circle cx="39" cy="46" r="2" fill="#0F172A"/><circle cx="59" cy="46" r="2" fill="#0F172A"/>
          <path d="M40 58 Q48 64 56 58" stroke="#14532D" stroke-width="2.2" stroke-linecap="round" fill="none"/>
          <circle cx="36" cy="57" r="2.5" fill="#FDA4AF" opacity=".7"/><circle cx="60" cy="57" r="2.5" fill="#FDA4AF" opacity=".7"/>
        </g>
        `,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 7. मत्स्यः — Fish swims smoothly with swishing tail & rising bubbles
  if (id === 'matsya') {
    return {
      motionSummary: 'Bright fish swims smoothly with a swishing tail fin and rising bubbles',
      svg: wrapSvg(
        '#E0F2FE',
        `
        .fsh{animation:swm 2.4s ease-in-out infinite}
        .tl{transform-origin:66px 50px;animation:ft .65s ease-in-out infinite}
        .b1{animation:bub 2.2s ease-in infinite}
        .b2{animation:bub 2.2s ease-in .7s infinite}
        @keyframes swm{0%,100%{transform:translate(0,0)}50%{transform:translate(-5px,-4px)}}
        @keyframes ft{0%,100%{transform:scaleX(1)}50%{transform:scaleX(.72)}}
        @keyframes bub{0%{opacity:0;transform:translateY(0) scale(.5)}25%{opacity:.85}100%{opacity:0;transform:translateY(-24px) scale(1.15)}}
        `,
        `
        <path d="M8 76 Q28 70 48 76 T88 76" stroke="#7DD3FC" stroke-width="3" fill="none" stroke-linecap="round"/>
        <circle class="b1" cx="22" cy="44" r="3.5" fill="#FFF" stroke="#38BDF8" stroke-width="1.5"/>
        <circle class="b2" cx="16" cy="52" r="2.4" fill="#FFF" stroke="#38BDF8" stroke-width="1.4"/>
        <g class="fsh">
          <polygon class="tl" points="65,50 82,36 79,50 82,64" fill="#F97316"/>
          <ellipse cx="46" cy="50" rx="22" ry="15" fill="#FB923C"/>
          <path d="M40 36 Q48 25 56 36 Z" fill="#EA580C"/>
          <path d="M43 37 Q48 50 43 63 M53 37 Q58 50 53 63" stroke="#FEF3C7" stroke-width="3" fill="none" opacity=".8"/>
          <circle cx="34" cy="47" r="3.5" fill="#FFF"/><circle cx="33" cy="47" r="2" fill="#0F172A"/>
          <path d="M27 54 Q31 57 35 55" stroke="#7C2D12" stroke-width="1.8" stroke-linecap="round" fill="none"/>
        </g>
        `,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 8. शुकः / कपोतः / खगाः (Parrot / Dove / Birds flapping wings)
  if (id === 'shuka' || id === 'kapota' || id === 'cpk-845') {
    const isDove = id === 'kapota';
    const isFlock = id === 'cpk-845';
    if (isFlock) {
      return {
        motionSummary: 'Flock of cheerful birds flaps wings together in smooth flight',
        svg: wrapSvg(
          '#E0F2FE',
          `
          .b1{animation:fl 1.8s ease-in-out infinite}
          .b2{animation:fl 1.8s ease-in-out .35s infinite}
          .b3{animation:fl 1.8s ease-in-out .7s infinite}
          .w{transform-origin:center;animation:wg .55s ease-in-out infinite}
          @keyframes fl{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
          @keyframes wg{0%,100%{transform:scaleY(1)}50%{transform:scaleY(.35)}}
          `,
          `
          <g class="b1" transform="translate(14,16)"><ellipse cx="16" cy="18" rx="10" ry="6.5" fill="#3B82F6"/><path class="w" d="M12 16 Q18 4 24 15" fill="#1D4ED8"/><polygon points="5,18 9,16 9,20" fill="#F59E0B"/><circle cx="11" cy="16" r="1.4" fill="#FFF"/></g>
          <g class="b2" transform="translate(48,28)"><ellipse cx="16" cy="18" rx="10" ry="6.5" fill="#10B981"/><path class="w" d="M12 16 Q18 4 24 15" fill="#059669"/><polygon points="5,18 9,16 9,20" fill="#F59E0B"/><circle cx="11" cy="16" r="1.4" fill="#FFF"/></g>
          <g class="b3" transform="translate(26,52)"><ellipse cx="16" cy="18" rx="10" ry="6.5" fill="#F59E0B"/><path class="w" d="M12 16 Q18 4 24 15" fill="#D97706"/><polygon points="5,18 9,16 9,20" fill="#EF4444"/><circle cx="11" cy="16" r="1.4" fill="#FFF"/></g>
          `,
          `${word.devanagari} — ${word.english}`,
        ),
      };
    }
    const bodyCol = isDove ? '#F8FAFC' : '#22C55E';
    const wingCol = isDove ? '#CBD5E1' : '#15803D';
    const beakCol = isDove ? '#F59E0B' : '#EF4444';
    return {
      motionSummary: isDove
        ? 'Gentle dove flaps its wings smoothly in peaceful flight'
        : 'Bright green parrot flaps its wings happily on a sunny perch',
      svg: wrapSvg(
        isDove ? '#E0F2FE' : '#ECFDF5',
        `
        .bd{animation:hv 1.8s ease-in-out infinite}
        .wg{transform-origin:48px 50px;animation:flp .75s ease-in-out infinite}
        @keyframes hv{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
        @keyframes flp{0%,100%{transform:rotate(-16deg)}50%{transform:rotate(28deg)}}
        `,
        `
        <g class="bd">
          <ellipse cx="47" cy="54" rx="17" ry="13" fill="${bodyCol}" stroke="#94A3B8" stroke-width="${isDove ? '1.5' : '0'}"/>
          <circle cx="34" cy="39" r="10.5" fill="${bodyCol}" stroke="#94A3B8" stroke-width="${isDove ? '1.5' : '0'}"/>
          <path d="M24 39 Q18 43 24 46 Z" fill="${beakCol}"/>
          <circle cx="31" cy="37" r="2.2" fill="#0F172A"/>
          <polygon points="61,54 78,61 62,63" fill="${wingCol}"/>
          <path class="wg" d="M44 48 C54 27 72 31 66 51 C61 57 48 56 44 48 Z" fill="${wingCol}"/>
        </g>
        `,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 9. पुष्पम् / कमलम् / पुष्पाणि — Flower gently opens and sways
  if (id === 'pushpa' || id === 'kamala') {
    const isLotus = id === 'kamala';
    const p1 = isLotus ? '#F472B6' : '#FB7185';
    const p2 = isLotus ? '#EC4899' : '#F43F5E';
    return {
      motionSummary: isLotus
        ? 'Sacred pink lotus petals gently bloom open over calm rippling water'
        : 'Vibrant flower blossom gently opens its petals and sways on its stem',
      svg: wrapSvg(
        isLotus ? '#E0F2FE' : '#FFF1F2',
        `
        .sw{transform-origin:48px 80px;animation:sway 3.2s ease-in-out infinite}
        .pt{transform-origin:48px 44px;animation:blm 3.2s ease-in-out infinite}
        @keyframes sway{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}
        @keyframes blm{0%,100%{transform:scale(.9)}50%{transform:scale(1.08)}}
        `,
        `
        ${isLotus ? '<ellipse cx="48" cy="77" rx="34" ry="8" fill="#7DD3FC" opacity=".6"/><ellipse cx="48" cy="73" rx="26" ry="7" fill="#16A34A"/>' : '<path class="sw" d="M48 48 Q45 65 48 83" stroke="#16A34A" stroke-width="5" stroke-linecap="round" fill="none"/><ellipse class="sw" cx="37" cy="69" rx="10" ry="5" transform="rotate(-24 37 69)" fill="#22C55E"/><ellipse class="sw" cx="59" cy="66" rx="10" ry="5" transform="rotate(24 59 66)" fill="#22C55E"/>'}
        <g class="${isLotus ? '' : 'sw'}">
          <g class="pt">
            ${[0, 60, 120, 180, 240, 300]
              .map(
                (deg, idx) =>
                  `<ellipse cx="48" cy="${isLotus ? 45 : 30}" rx="8.5" ry="15" transform="rotate(${deg} 48 ${isLotus ? 56 : 44})" fill="${idx % 2 === 0 ? p1 : p2}"/>`,
              )
              .join('')}
            <circle cx="48" cy="${isLotus ? 56 : 44}" r="9.5" fill="#FACC15"/>
            <circle cx="45" cy="${isLotus ? 54 : 42}" r="1.5" fill="#CA8A04"/><circle cx="51" cy="${isLotus ? 55 : 43}" r="1.5" fill="#CA8A04"/><circle cx="48" cy="${isLotus ? 59 : 47}" r="1.5" fill="#CA8A04"/>
          </g>
        </g>
        `,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 10. फलम् / आम्रम् / कदली / द्राक्षा — Fruit gently rotates/bobs & glistens
  if (id === 'phala' || id === 'amra' || id === 'cpk-324' || id === 'kadali' || id === 'cpk-323' || id === 'draksha') {
    if (id === 'amra' || id === 'cpk-324') {
      return {
        motionSummary: 'Ripe golden mango gently sways with a glistening tropical leaf',
        svg: wrapSvg(
          '#FEF3C7',
          `.fr{transform-origin:48px 26px;animation:rk 2.8s ease-in-out infinite}.sh{animation:gl 2.8s ease-in-out infinite}@keyframes rk{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(8deg)}}@keyframes gl{0%,100%{opacity:.35}50%{opacity:.9}}`,
          `<g class="fr"><path d="M48 22 L48 30" stroke="#78350F" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="58" cy="26" rx="10" ry="5" transform="rotate(-18 58 26)" fill="#16A34A"/><path d="M48 29 C65 29 70 50 61 68 C53 81 36 81 32 69 C26 52 33 29 48 29 Z" fill="#F59E0B"/><path d="M48 29 C60 29 66 43 63 58 C54 49 41 44 34 49 C35 35 41 29 48 29 Z" fill="#FB923C" opacity=".6"/><ellipse class="sh" cx="42" cy="46" rx="4" ry="9" transform="rotate(14 42 46)" fill="#FEF9C3"/></g>`,
          `${word.devanagari} — ${word.english}`,
        ),
      };
    }
    if (id === 'kadali' || id === 'cpk-323') {
      return {
        motionSummary: 'Golden banana curves and bobs playfully with a soft highlight',
        svg: wrapSvg(
          '#FEFCE8',
          `.bn{transform-origin:48px 50px;animation:bb 2.4s ease-in-out infinite}@keyframes bb{0%,100%{transform:rotate(-7deg) translateY(0)}50%{transform:rotate(7deg) translateY(-4px)}}`,
          `<g class="bn"><path d="M24 62 C34 76 66 72 74 42 C76 34 71 25 66 26 C64 46 47 59 26 57 Z" fill="#FACC15" stroke="#CA8A04" stroke-width="2.2" stroke-linejoin="round"/><path d="M34 59 C46 65 62 56 68 38" stroke="#FEF9C3" stroke-width="3" stroke-linecap="round" fill="none"/><rect x="64" y="21" width="5" height="7" rx="2" fill="#78350F"/></g>`,
          `${word.devanagari} — ${word.english}`,
        ),
      };
    }
    if (id === 'draksha') {
      return {
        motionSummary: 'Cluster of plump purple grapes gently sways from a vine',
        svg: wrapSvg(
          '#F3E8FF',
          `.gr{transform-origin:48px 22px;animation:sw 2.8s ease-in-out infinite}@keyframes sw{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(7deg)}}`,
          `<g class="gr"><path d="M48 18 L48 30" stroke="#78350F" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="58" cy="24" rx="10" ry="5" transform="rotate(-16 58 24)" fill="#16A34A"/>${[[36,38],[48,38],[60,38],[42,49],[54,49],[36,59],[48,59],[60,59],[42,69],[54,69],[48,78]].map(([cx,cy])=>`<circle cx="${cx}" cy="${cy}" r="7.5" fill="#9333EA" stroke="#6B21A8" stroke-width="1.4"/><circle cx="${cx-2}" cy="${cy-2}" r="2" fill="#E9D5FF" opacity=".7"/>`).join('')}</g>`,
          `${word.devanagari} — ${word.english}`,
        ),
      };
    }
    return {
      motionSummary: 'Fresh glossy fruit gently rocks and gleams with a crisp green leaf',
      svg: wrapSvg(
        '#FEE2E2',
        `.fr{transform-origin:48px 54px;animation:rk 2.6s ease-in-out infinite}.sp{animation:tw 2.6s ease-in-out infinite}@keyframes rk{0%,100%{transform:rotate(-8deg) translateY(0)}50%{transform:rotate(8deg) translateY(-4px)}}@keyframes tw{0%,100%{opacity:.35;transform:scale(.8)}50%{opacity:1;transform:scale(1.15)}}`,
        `<ellipse cx="48" cy="82" rx="20" ry="4.5" fill="#FECACA"/><g class="fr"><path d="M48 25 Q50 18 54 17" stroke="#78350F" stroke-width="3.5" stroke-linecap="round" fill="none"/><ellipse cx="60" cy="24" rx="10" ry="5" transform="rotate(-22 60 24)" fill="#22C55E"/><path d="M48 31 C36 27 24 38 26 55 C28 71 39 78 48 74 C57 78 68 71 70 55 C72 38 60 27 48 31 Z" fill="#EF4444"/><ellipse cx="37" cy="46" rx="4" ry="8" transform="rotate(18 37 46)" fill="#FCA5A5" opacity=".75"/></g><circle class="sp" cx="73" cy="32" r="3" fill="#FACC15"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 11. बालकः / बालिका — Smiling boy / girl waves warmly and blinks
  if (id === 'balaka' || id === 'cpk-879') {
    const isGirl = id === 'cpk-879';
    return {
      motionSummary: isGirl
        ? 'Smiling girl waves warmly with gently bouncing ribbons'
        : 'Cheerful boy waves hello and blinks naturally',
      svg: wrapSvg(
        isGirl ? '#FCE7F3' : '#DBEAFE',
        `
        .wv{transform-origin:64px 63px;animation:wave 1.5s ease-in-out infinite}
        .ey{transform-origin:48px 43px;animation:bl 3.2s ease-in-out infinite}
        @keyframes wave{0%,100%{transform:rotate(-14deg)}50%{transform:rotate(24deg)}}
        @keyframes bl{0%,86%,92%,100%{transform:scaleY(1)}89%{transform:scaleY(.1)}}
        `,
        `
        <path d="M32 63 C32 54 64 54 64 63 L66 84 L30 84 Z" fill="${isGirl ? '#EC4899' : '#2563EB'}"/>
        <path class="wv" d="M62 63 L76 47" stroke="#FDBA74" stroke-width="7.5" stroke-linecap="round"/>
        <circle class="wv" cx="77" cy="45" r="4.5" fill="#FDBA74"/>
        ${isGirl ? '<circle cx="28" cy="42" r="6" fill="#1E293B"/><circle cx="68" cy="42" r="6" fill="#1E293B"/><circle cx="31" cy="39" r="2.5" fill="#F43F5E"/><circle cx="65" cy="39" r="2.5" fill="#F43F5E"/>' : ''}
        <circle cx="48" cy="41" r="17" fill="#FDBA74"/>
        <path d="M31 38 C32 23 64 23 65 38 C59 31 37 31 31 38 Z" fill="#1E293B"/>
        <g class="ey"><circle cx="42" cy="42" r="2.4" fill="#0F172A"/><circle cx="54" cy="42" r="2.4" fill="#0F172A"/></g>
        <circle cx="38" cy="47" r="2.6" fill="#FB7185" opacity=".45"/><circle cx="58" cy="47" r="2.6" fill="#FB7185" opacity=".45"/>
        <path d="M42 49 Q48 55 54 49" stroke="#7C2D12" stroke-width="2.2" stroke-linecap="round" fill="none"/>
        `,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 12. पठति — Child reads an open book with fluttering page & rising reading sparkles
  if (id === 'pathati') {
    return {
      motionSummary: 'Child reads an open book happily as pages flutter and golden sparkles rise',
      svg: wrapSvg(
        '#EEF2FF',
        `
        .pg{transform-origin:48px 66px;animation:flp 2.4s ease-in-out infinite}
        .ey{animation:scn 2.4s ease-in-out infinite}
        .sp{animation:rs 2.4s ease-out infinite}
        @keyframes flp{0%,100%{transform:scaleX(1)}50%{transform:scaleX(.2)}}
        @keyframes scn{0%,100%{transform:translateX(-1.5px)}50%{transform:translateX(1.5px)}}
        @keyframes rs{0%{opacity:0;transform:translateY(4px)}50%{opacity:1}100%{opacity:0;transform:translateY(-10px)}}
        `,
        `
        <circle cx="48" cy="31" r="14" fill="#FDBA74"/>
        <path d="M34 29 C36 16 60 16 62 29 C56 23 40 23 34 29 Z" fill="#1E293B"/>
        <g class="ey"><circle cx="43" cy="33" r="2" fill="#0F172A"/><circle cx="53" cy="33" r="2" fill="#0F172A"/></g>
        <path d="M44 39 Q48 42 52 39" stroke="#7C2D12" stroke-width="2" stroke-linecap="round" fill="none"/>
        <path d="M22 52 Q35 46 48 53 Q61 46 74 52 L72 77 Q60 72 48 78 Q36 72 24 77 Z" fill="#4F46E5"/>
        <path d="M25 54 Q36 49 48 55 L48 75 Q36 70 26 74 Z" fill="#FFF"/>
        <path d="M71 54 Q60 49 48 55 L48 75 Q60 70 70 74 Z" fill="#F8FAFC"/>
        <path class="pg" d="M48 55 Q59 49 69 54 L68 74 Q58 69 48 75 Z" fill="#E0E7FF" stroke="#818CF8" stroke-width="1"/>
        <path d="M30 60 H43 M30 65 H41 M53 60 H65 M53 65 H63" stroke="#94A3B8" stroke-width="2" stroke-linecap="round"/>
        <circle class="sp" cx="26" cy="36" r="2.6" fill="#F59E0B"/><circle class="sp" cx="71" cy="34" r="2.2" fill="#6366F1"/>
        `,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 13. धावति — Energetic child runs forward with pumping arms, stride, and speed lines
  if (id === 'dhavati') {
    return {
      motionSummary: 'Energetic runner strides forward with pumping arms and motion lines',
      svg: wrapSvg(
        '#ECFEFF',
        `
        .rn{animation:hop .55s ease-in-out infinite}
        .la{transform-origin:48px 58px;animation:l1 .55s ease-in-out infinite}
        .lb{transform-origin:48px 58px;animation:l2 .55s ease-in-out infinite}
        .ln{animation:spd .55s linear infinite}
        @keyframes hop{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
        @keyframes l1{0%,100%{transform:rotate(28deg)}50%{transform:rotate(-28deg)}}
        @keyframes l2{0%,100%{transform:rotate(-28deg)}50%{transform:rotate(28deg)}}
        @keyframes spd{0%{opacity:.9;transform:translateX(0)}100%{opacity:0;transform:translateX(-12px)}}
        `,
        `
        <line class="ln" x1="14" y1="36" x2="28" y2="36" stroke="#06B6D4" stroke-width="3" stroke-linecap="round"/>
        <line class="ln" x1="10" y1="52" x2="26" y2="52" stroke="#38BDF8" stroke-width="3" stroke-linecap="round"/>
        <rect x="10" y="79" width="76" height="6" rx="3" fill="#A5F3FC"/>
        <g class="rn">
          <circle cx="52" cy="27" r="10" fill="#FDBA74"/>
          <path d="M43 24 C45 15 60 15 61 24 Z" fill="#1E293B"/>
          <path d="M49 38 L45 58" stroke="#0EA5E9" stroke-width="11" stroke-linecap="round"/>
          <path class="lb" d="M48 44 L66 49" stroke="#FDBA74" stroke-width="5.5" stroke-linecap="round"/>
          <path class="la" d="M48 44 L33 49" stroke="#FDBA74" stroke-width="5.5" stroke-linecap="round"/>
          <path class="la" d="M46 58 L60 76" stroke="#1E3A8A" stroke-width="6" stroke-linecap="round"/>
          <path class="lb" d="M46 58 L32 76" stroke="#1E3A8A" stroke-width="6" stroke-linecap="round"/>
        </g>
        `,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 14. हसति — Joyful laughing face with crinkling happy eyes & sparkles
  if (id === 'hasati') {
    return {
      motionSummary: 'Joyful face laughs heartily with crinkled happy eyes and floating sparkles',
      svg: wrapSvg(
        '#FEF9C3',
        `.fc{transform-origin:48px 50px;animation:lg 1.3s ease-in-out infinite}.sp{animation:tw 1.3s ease-in-out infinite}@keyframes lg{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-4px) scale(1.05)}}@keyframes tw{0%,100%{opacity:.3;transform:scale(.7)}50%{opacity:1;transform:scale(1.2)}}`,
        `<g class="fc"><circle cx="48" cy="50" r="27" fill="#FACC15" stroke="#EAB308" stroke-width="2.5"/><path d="M34 44 Q39 38 44 44 M52 44 Q57 38 62 44" stroke="#78350F" stroke-width="3" stroke-linecap="round" fill="none"/><circle cx="33" cy="53" r="4" fill="#FB7185" opacity=".55"/><circle cx="63" cy="53" r="4" fill="#FB7185" opacity=".55"/><path d="M35 54 Q48 70 61 54 Z" fill="#991B1B"/><path d="M41 62 Q48 67 55 62" fill="#FB7185"/></g><circle class="sp" cx="20" cy="24" r="3.5" fill="#F97316"/><circle class="sp" cx="76" cy="26" r="3" fill="#EC4899"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 15. गायति / गीतम् — Singing / Song with floating colorful musical notes
  if (id === 'gayati' || id === 'gita') {
    return {
      motionSummary: id === 'gayati'
        ? 'Joyful singer hums a melody as colorful musical notes float upward'
        : 'Musical notes dance and float along a glowing melody wave',
      svg: wrapSvg(
        '#FDF2F8',
        `.n1{animation:nt 2s ease-out infinite}.n2{animation:nt 2s ease-out .65s infinite}.n3{animation:nt 2s ease-out 1.3s infinite}.sw{transform-origin:48px 60px;animation:hd 1.6s ease-in-out infinite}@keyframes nt{0%{opacity:0;transform:translate(0,8px) scale(.7)}30%{opacity:1}100%{opacity:0;transform:translate(8px,-18px) scale(1.1)}}@keyframes hd{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}`,
        `<g class="sw"><circle cx="38" cy="56" r="18" fill="#FDBA74"/><path d="M20 53 C22 36 54 36 56 53 C48 45 28 45 20 53 Z" fill="#1E293B"/><path d="M31 53 Q34 50 37 53 M42 53 Q45 50 48 53" stroke="#0F172A" stroke-width="2.2" stroke-linecap="round" fill="none"/><ellipse cx="42" cy="63" rx="4.5" ry="5.5" fill="#BE123C"/></g><g class="n1" fill="#EC4899"><circle cx="66" cy="48" r="4.5"/><rect x="69" y="30" width="3" height="18"/><path d="M69 30 L78 27 L78 32 L69 35 Z"/></g><g class="n2" fill="#8B5CF6"><circle cx="74" cy="62" r="4"/><rect x="77" y="46" width="2.8" height="16"/></g><g class="n3" fill="#F59E0B"><circle cx="58" cy="34" r="3.5"/><rect x="60.5" y="20" width="2.5" height="14"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 16. नृत्यति — Graceful dancer twirling with rhythmic hand mudras
  if (id === 'nrityati') {
    return {
      motionSummary: 'Graceful classical dancer sways rhythmically with expressive hand movements',
      svg: wrapSvg(
        '#FFF7ED',
        `.dn{transform-origin:48px 72px;animation:sw 1.6s ease-in-out infinite}.am{transform-origin:48px 44px;animation:ar 1.6s ease-in-out infinite}@keyframes sw{0%,100%{transform:rotate(-8deg) translateY(0)}50%{transform:rotate(8deg) translateY(-4px)}}@keyframes ar{0%,100%{transform:rotate(10deg)}50%{transform:rotate(-12deg)}}`,
        `<ellipse cx="48" cy="83" rx="22" ry="4.5" fill="#FED7AA"/><g class="dn"><circle cx="48" cy="24" r="9.5" fill="#FDBA74"/><path d="M39 22 C41 13 55 13 57 22 Z" fill="#1E293B"/><path class="am" d="M48 41 Q30 33 23 23 M48 41 Q66 36 74 47" stroke="#FDBA74" stroke-width="5.5" stroke-linecap="round" fill="none"/><polygon points="48,36 31,72 65,72" fill="#EA580C"/><path d="M35 66 Q48 73 61 66" stroke="#FACC15" stroke-width="3" fill="none"/><path d="M42 72 L38 82 M54 72 L59 81" stroke="#FDBA74" stroke-width="4.5" stroke-linecap="round"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 17. नमस्ते — Hands pressed together in Añjali mudrā with warm golden greeting glow
  if (id === 'namaste') {
    return {
      motionSummary: 'Hands folded in a warm Namaste greeting with a gentle bow and golden aura',
      svg: wrapSvg(
        '#FEF3C7',
        `.gl{transform-origin:48px 48px;animation:au 2.6s ease-in-out infinite}.hn{transform-origin:48px 76px;animation:bw 2.6s ease-in-out infinite}@keyframes au{0%,100%{transform:scale(.88);opacity:.55}50%{transform:scale(1.1);opacity:1}}@keyframes bw{0%,100%{transform:translateY(0)}50%{transform:translateY(4px)}}`,
        `<circle class="gl" cx="48" cy="46" r="30" fill="#FDE68A"/><g class="hn"><path d="M47 23 C42 30 35 45 36 61 L47 68 Z" fill="#FDBA74" stroke="#C2410C" stroke-width="2" stroke-linejoin="round"/><path d="M49 23 C54 30 61 45 60 61 L49 68 Z" fill="#FB923C" stroke="#C2410C" stroke-width="2" stroke-linejoin="round"/><rect x="33" y="66" width="30" height="12" rx="6" fill="#EA580C"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 18. शान्तिः — Calm breathing concentric rings with peaceful floating lotus/sparkle
  if (id === 'shanti') {
    return {
      motionSummary: 'Peaceful dove floats serenely above calm breathing ripples',
      svg: wrapSvg(
        '#ECFEFF',
        `.r1{transform-origin:48px 54px;animation:br 3.6s ease-in-out infinite}.dv{animation:fl 3.6s ease-in-out infinite}@keyframes br{0%,100%{transform:scale(.82);opacity:.85}50%{transform:scale(1.12);opacity:.35}}@keyframes fl{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}`,
        `<circle class="r1" cx="48" cy="54" r="28" fill="none" stroke="#38BDF8" stroke-width="3"/><circle class="r1" cx="48" cy="54" r="19" fill="#BAE6FD" opacity=".5"/><g class="dv"><ellipse cx="48" cy="54" rx="15" ry="10" fill="#FFF" stroke="#94A3B8" stroke-width="1.6"/><circle cx="36" cy="44" r="7.5" fill="#FFF" stroke="#94A3B8" stroke-width="1.6"/><polygon points="29,44 24,46 29,48" fill="#F59E0B"/><path d="M46 49 C54 33 69 36 63 52 Z" fill="#E2E8F0"/><path d="M22 49 Q26 45 30 49" stroke="#22C55E" stroke-width="2.5" stroke-linecap="round" fill="none"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 19. विद्या / क्रीडा
  if (id === 'vidya') {
    return {
      motionSummary: 'Warm lamp of wisdom glows brightly with rising golden light motes',
      svg: wrapSvg(
        '#FEF3C7',
        `.fl{transform-origin:48px 46px;animation:flk 1.4s ease-in-out infinite}.ry{transform-origin:48px 36px;animation:gl 2.2s ease-in-out infinite}@keyframes flk{0%,100%{transform:scale(1,1) rotate(-3deg)}50%{transform:scale(.92,1.12) rotate(3deg)}}@keyframes gl{0%,100%{opacity:.4;transform:scale(.9)}50%{opacity:1;transform:scale(1.12)}}`,
        `<circle class="ry" cx="48" cy="36" r="24" fill="#FDE047" opacity=".45"/><path class="fl" d="M48 18 C56 30 56 42 48 46 C40 42 40 30 48 18 Z" fill="#F97316"/><path class="fl" d="M48 27 C52 34 52 41 48 44 C44 41 44 34 48 27 Z" fill="#FEF08A"/><path d="M24 54 Q36 48 48 55 Q60 48 72 54 L70 76 Q59 71 48 77 Q37 71 26 76 Z" fill="#FFF" stroke="#D97706" stroke-width="2.5"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'krida') {
    return {
      motionSummary: 'Colorful playground ball bounces cheerfully with joyful sparkles',
      svg: wrapSvg(
        '#EEF2FF',
        `.bl{animation:bnc 1.2s cubic-bezier(.34,1.3,.64,1) infinite}.sh{transform-origin:48px 82px;animation:shd 1.2s ease-in-out infinite}@keyframes bnc{0%,100%{transform:translateY(0) rotate(0deg)}45%{transform:translateY(-24px) rotate(120deg)}}@keyframes shd{0%,100%{transform:scaleX(1);opacity:.75}45%{transform:scaleX(.5);opacity:.3}}`,
        `<ellipse class="sh" cx="48" cy="82" rx="18" ry="4.5" fill="#C7D2FE"/><g class="bl"><circle cx="48" cy="58" r="18" fill="#EF4444"/><path d="M30 58 Q48 48 66 58" stroke="#FACC15" stroke-width="5" fill="none"/><path d="M48 40 Q38 58 48 76" stroke="#3B82F6" stroke-width="5" fill="none"/><circle cx="48" cy="58" r="18" fill="none" stroke="#1E293B" stroke-width="2"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 20. सूर्यः — Smiling golden sun with gently rotating rays
  if (id === 'surya') {
    return {
      motionSummary: 'Radiant golden sun rotates its warm beams smoothly',
      svg: wrapSvg(
        '#FEF3C7',
        `.ry{transform-origin:48px 48px;animation:sp 12s linear infinite}@keyframes sp{from{transform:rotate(0)}to{transform:rotate(360deg)}}`,
        `<g class="ry">${[0,45,90,135,180,225,270,315].map(d=>`<line x1="48" y1="12" x2="48" y2="22" stroke="#F59E0B" stroke-width="5" stroke-linecap="round" transform="rotate(${d} 48 48)"/>`).join('')}</g><circle cx="48" cy="48" r="21" fill="#FACC15" stroke="#F59E0B" stroke-width="3"/><circle cx="41" cy="45" r="2.3" fill="#78350F"/><circle cx="55" cy="45" r="2.3" fill="#78350F"/><path d="M42 53 Q48 58 54 53" stroke="#78350F" stroke-width="2.4" stroke-linecap="round" fill="none"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 21. चन्द्रः — Luminous crescent moon gently rocks with twinkling stars
  if (id === 'chandra') {
    return {
      motionSummary: 'Luminous crescent moon rocks peacefully beside twinkling stars',
      svg: wrapSvg(
        '#1E293B',
        `.mn{transform-origin:48px 48px;animation:rk 3.4s ease-in-out infinite}.st{animation:tw 2.2s ease-in-out infinite}@keyframes rk{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(8deg)}}@keyframes tw{0%,100%{opacity:.35;transform:scale(.75)}50%{opacity:1;transform:scale(1.2)}}`,
        `<path class="mn" d="M56 20 A27 27 0 1 0 74 62 A21 21 0 1 1 56 20 Z" fill="#FDE047"/><circle class="st" cx="68" cy="27" r="3.5" fill="#FEF9C3"/><circle class="st" cx="76" cy="42" r="2.2" fill="#BAE6FD"/><circle class="st" cx="25" cy="26" r="2.2" fill="#FEF9C3"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 22. तारा — Star pulses and twinkles softly
  if (id === 'tara') {
    return {
      motionSummary: 'Golden star pulses and twinkles warmly in the night sky',
      svg: wrapSvg(
        '#1E1B4B',
        `.st{transform-origin:48px 48px;animation:tw 2.2s ease-in-out infinite}@keyframes tw{0%,100%{transform:scale(.88) rotate(-5deg)}50%{transform:scale(1.1) rotate(5deg)}}`,
        `<polygon class="st" points="48,15 57,36 80,38 62,53 68,76 48,64 28,76 34,53 16,38 39,36" fill="#FACC15" stroke="#FEF08A" stroke-width="2" stroke-linejoin="round"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 23. वृक्षः / वनम् — Leafy tree sways in gentle breeze with drifting leaf
  if (id === 'vriksha' || id === 'vana') {
    return {
      motionSummary: id === 'vana'
        ? 'Lush woodland trees sway gently together in a soft forest breeze'
        : 'Leafy green tree sways gently in the breeze as a leaf drifts down',
      svg: wrapSvg(
        '#DCFCE7',
        `.cn{transform-origin:48px 66px;animation:sw 3.2s ease-in-out infinite}.lf{animation:dr 3.2s ease-in infinite}@keyframes sw{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}@keyframes dr{0%{opacity:0;transform:translate(0,0) rotate(0)}20%{opacity:1}100%{opacity:0;transform:translate(16px,26px) rotate(65deg)}}`,
        `<ellipse cx="48" cy="83" rx="28" ry="5" fill="#86EFAC"/><rect x="42" y="54" width="12" height="29" rx="4" fill="#92400E"/><g class="cn"><circle cx="48" cy="36" r="20" fill="#16A34A"/><circle cx="33" cy="46" r="14" fill="#22C55E"/><circle cx="63" cy="46" r="14" fill="#15803D"/><circle cx="48" cy="48" r="15" fill="#22C55E"/></g><ellipse class="lf" cx="62" cy="52" rx="4.5" ry="2.5" fill="#4ADE80"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 24. मेघः / वर्षा — Cloud drifting / Rain falling gently
  if (id === 'megha' || id === 'varsha') {
    const isRain = id === 'varsha';
    return {
      motionSummary: isRain
        ? 'Soft rain cloud pours glistening droplets gently downward'
        : 'Fluffy cloud drifts smoothly across a calm sky',
      svg: wrapSvg(
        '#E0F2FE',
        `.cl{animation:dr 3.6s ease-in-out infinite}.d1{animation:rn 1.3s linear infinite}.d2{animation:rn 1.3s linear .45s infinite}.d3{animation:rn 1.3s linear .85s infinite}@keyframes dr{0%,100%{transform:translateX(-4px)}50%{transform:translateX(4px)}}@keyframes rn{0%{opacity:0;transform:translateY(-4px)}25%{opacity:1}100%{opacity:0;transform:translateY(18px)}}`,
        `<g class="cl"><circle cx="34" cy="42" r="14" fill="${isRain ? '#94A3B8' : '#FFF'}"/><circle cx="50" cy="36" r="18" fill="${isRain ? '#CBD5E1' : '#FFF'}"/><circle cx="65" cy="44" r="12" fill="${isRain ? '#94A3B8' : '#FFF'}"/><rect x="28" y="42" width="42" height="14" rx="7" fill="${isRain ? '#94A3B8' : '#FFF'}"/></g>${isRain ? '<path class="d1" d="M34 60 L31 70" stroke="#0284C7" stroke-width="3.2" stroke-linecap="round"/><path class="d2" d="M48 62 L45 72" stroke="#0284C7" stroke-width="3.2" stroke-linecap="round"/><path class="d3" d="M62 60 L59 70" stroke="#0284C7" stroke-width="3.2" stroke-linecap="round"/>' : ''}`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 25. जलम् / नदी / सागरः — Flowing undulating waves & glistening droplets
  if (id === 'jala' || id === 'nadi' || id === 'sagara') {
    return {
      motionSummary: 'Clear blue water waves ripple and flow smoothly with glistening droplets',
      svg: wrapSvg(
        '#E0F2FE',
        `.w1{animation:wv 2.4s ease-in-out infinite}.w2{animation:wv 2.4s ease-in-out .6s infinite}.dp{animation:dp 2.4s ease-in-out infinite}@keyframes wv{0%,100%{transform:translateX(-5px)}50%{transform:translateX(5px)}}@keyframes dp{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}`,
        `<path class="dp" d="M48 18 C58 32 60 41 48 46 C36 41 38 32 48 18 Z" fill="#0EA5E9"/><path class="w1" d="M10 60 Q24 52 38 60 T66 60 T90 60" stroke="#0284C7" stroke-width="5" stroke-linecap="round" fill="none"/><path class="w2" d="M8 73 Q24 65 40 73 T72 73 T92 73" stroke="#38BDF8" stroke-width="5" stroke-linecap="round" fill="none"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 26. अग्निः / दीपः — Warm flickering flame / Traditional diya lamp
  if (id === 'agni' || id === 'dipa' || id === 'cpk-490') {
    const isLamp = id === 'dipa';
    return {
      motionSummary: isLamp
        ? 'Traditional clay diya lamp glows with a warmly flickering flame'
        : 'Warm golden-orange flame dances and flickers gently',
      svg: wrapSvg(
        '#FFF7ED',
        `.fl{transform-origin:48px ${isLamp ? '54px' : '74px'};animation:fk 1.2s ease-in-out infinite}.gl{transform-origin:48px 40px;animation:gl 1.6s ease-in-out infinite}@keyframes fk{0%,100%{transform:scale(1,1) rotate(-4deg)}50%{transform:scale(.92,1.1) rotate(4deg)}}@keyframes gl{0%,100%{opacity:.4;transform:scale(.9)}50%{opacity:.85;transform:scale(1.12)}}`,
        `<circle class="gl" cx="48" cy="40" r="24" fill="#FDE047" opacity=".45"/><path class="fl" d="M48 ${isLamp ? 20 : 16} C62 ${isLamp ? 34 : 38} 60 ${isLamp ? 50 : 68} 48 ${isLamp ? 54 : 76} C36 ${isLamp ? 50 : 68} 34 ${isLamp ? 34 : 38} 48 ${isLamp ? 20 : 16} Z" fill="#F97316"/><path class="fl" d="M48 ${isLamp ? 31 : 34} C54 ${isLamp ? 40 : 48} 54 ${isLamp ? 48 : 64} 48 ${isLamp ? 52 : 70} C42 ${isLamp ? 48 : 64} 42 ${isLamp ? 40 : 48} 48 ${isLamp ? 31 : 34} Z" fill="#FDE047"/>${isLamp ? '<path d="M22 57 C24 74 72 74 74 57 Z" fill="#B45309"/><ellipse cx="48" cy="57" rx="26" ry="6" fill="#D97706"/>' : ''}`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 27. वायुः — Swirling breeze ribbons sweeping a floating leaf
  if (id === 'vayu') {
    return {
      motionSummary: 'Gentle breeze ribbons swirl smoothly carrying a floating leaf',
      svg: wrapSvg(
        '#ECFEFF',
        `.w1{animation:fl 2.4s ease-in-out infinite}.lf{animation:dr 2.4s ease-in-out infinite}@keyframes fl{0%,100%{transform:translateX(-4px);opacity:.75}50%{transform:translateX(5px);opacity:1}}@keyframes dr{0%,100%{transform:translate(-6px,2px) rotate(-14deg)}50%{transform:translate(8px,-6px) rotate(18deg)}}`,
        `<path class="w1" d="M16 40 H62 C70 40 72 28 62 28 C56 28 56 34 60 35" stroke="#0EA5E9" stroke-width="4.5" stroke-linecap="round" fill="none"/><path class="w1" d="M12 56 H70 C79 56 80 68 70 68 C64 68 64 62 68 61" stroke="#38BDF8" stroke-width="4.5" stroke-linecap="round" fill="none"/><ellipse class="lf" cx="46" cy="48" rx="8" ry="4" fill="#22C55E"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 28. पर्वतः — Mountain peaks with drifting mist cloud
  if (id === 'parvata') {
    return {
      motionSummary: 'Majestic snow-capped peaks stand tall while soft mist drifts past',
      svg: wrapSvg(
        '#E0F2FE',
        `.cl{animation:dr 4s ease-in-out infinite}@keyframes dr{0%,100%{transform:translateX(-6px)}50%{transform:translateX(7px)}}`,
        `<polygon points="12,78 42,26 72,78" fill="#64748B"/><polygon points="36,78 62,36 86,78" fill="#475569"/><polygon points="42,26 33,42 42,38 51,42" fill="#F8FAFC"/><polygon points="62,36 55,48 62,45 69,48" fill="#F8FAFC"/><g class="cl" opacity=".9"><ellipse cx="28" cy="34" rx="12" ry="6" fill="#FFF"/><ellipse cx="70" cy="27" rx="10" ry="5" fill="#FFF"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 29. पुस्तकम् / लेखनी / गृहम्
  if (id === 'pustaka') {
    return {
      motionSummary: 'Open storybook smoothly turns a crisp page',
      svg: wrapSvg(
        '#EFF6FF',
        `.pg{transform-origin:48px 50px;animation:tr 2.4s ease-in-out infinite}@keyframes tr{0%,100%{transform:scaleX(1)}50%{transform:scaleX(.12)}}`,
        `<rect x="16" y="25" width="64" height="46" rx="8" fill="#2563EB"/><path d="M21 30 Q35 26 48 32 L48 66 Q35 61 21 65 Z" fill="#FFF"/><path d="M75 30 Q61 26 48 32 L48 66 Q61 61 75 65 Z" fill="#F8FAFC"/><path class="pg" d="M48 32 Q61 26 73 30 L73 64 Q61 60 48 66 Z" fill="#DBEAFE" stroke="#60A5FA" stroke-width="1.2"/><path d="M26 40 H42 M26 48 H40 M54 40 H69 M54 48 H66" stroke="#94A3B8" stroke-width="2.2" stroke-linecap="round"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'lekhan' || id === 'cpk-380') {
    return {
      motionSummary: 'Pencil glides across paper drawing a smooth wavy line',
      svg: wrapSvg(
        '#FEF9C3',
        `.pn{animation:wr 2.4s ease-in-out infinite}.ln{stroke-dasharray:46;animation:dr 2.4s ease-in-out infinite}@keyframes wr{0%,100%{transform:translate(0,0)}50%{transform:translate(22px,-3px)}}@keyframes dr{0%{stroke-dashoffset:46}65%,100%{stroke-dashoffset:0}}`,
        `<path class="ln" d="M22 72 Q36 64 50 72 T76 70" stroke="#2563EB" stroke-width="3.5" stroke-linecap="round" fill="none"/><g class="pn" transform="rotate(34 38 44)"><rect x="34" y="18" width="12" height="36" rx="3" fill="#F59E0B"/><rect x="34" y="18" width="12" height="8" rx="2" fill="#FB7185"/><polygon points="34,54 46,54 40,66" fill="#FDE68A"/><polygon points="38,62 42,62 40,66" fill="#1E293B"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'griha') {
    return {
      motionSummary: 'Cozy home glows warmly with gentle smoke puffs from the chimney',
      svg: wrapSvg(
        '#FEF3C7',
        `.sm{animation:pf 2.6s ease-out infinite}.wn{animation:gl 2.6s ease-in-out infinite}@keyframes pf{0%{opacity:0;transform:translateY(0) scale(.6)}35%{opacity:.85}100%{opacity:0;transform:translate(6px,-15px) scale(1.3)}}@keyframes gl{0%,100%{opacity:.7}50%{opacity:1}}`,
        `<rect x="61" y="24" width="9" height="18" rx="2" fill="#92400E"/><circle class="sm" cx="66" cy="20" r="4" fill="#CBD5E1"/><rect x="24" y="45" width="48" height="34" rx="4" fill="#FFF7ED" stroke="#D97706" stroke-width="2.5"/><polygon points="16,47 48,20 80,47" fill="#EA580C"/><rect x="42" y="57" width="12" height="22" rx="3" fill="#92400E"/><rect class="wn" x="29" y="53" width="9" height="9" rx="2" fill="#FDE047" stroke="#D97706" stroke-width="1.5"/><rect class="wn" x="58" y="53" width="9" height="9" rx="2" fill="#FDE047" stroke="#D97706" stroke-width="1.5"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 30. Additional Curated Animals (शशकः, मार्जारः, शुनकः, व्याघ्रः, मृगः, हंसः, भल्लूकः, उलूकः, कूर्मः, चित्रपतङ्गः)
  if (id === 'shashaka') {
    return {
      motionSummary: 'Fluffy rabbit twitches its long ears and performs cute soft hops',
      svg: wrapSvg(
        '#FCE7F3',
        `.rb{animation:hp 1.7s ease-in-out infinite}.er{transform-origin:42px 34px;animation:tw 1.7s ease-in-out infinite}@keyframes hp{0%,100%{transform:translateY(0)}45%{transform:translateY(-10px)}}@keyframes tw{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(10deg)}}`,
        `<ellipse cx="48" cy="82" rx="18" ry="4" fill="#FBCFE8"/><g class="rb"><ellipse class="er" cx="40" cy="24" rx="5.5" ry="15" fill="#FFF" stroke="#CBD5E1" stroke-width="1.5"/><ellipse class="er" cx="40" cy="24" rx="2.6" ry="10" fill="#FDA4AF"/><ellipse cx="56" cy="25" rx="5.5" ry="14" fill="#FFF" stroke="#CBD5E1" stroke-width="1.5"/><ellipse cx="56" cy="25" rx="2.6" ry="9" fill="#FDA4AF"/><ellipse cx="48" cy="64" rx="16" ry="13" fill="#FFF" stroke="#CBD5E1" stroke-width="1.5"/><circle cx="48" cy="45" r="14" fill="#FFF" stroke="#CBD5E1" stroke-width="1.5"/><circle cx="43" cy="43" r="2.2" fill="#0F172A"/><circle cx="53" cy="43" r="2.2" fill="#0F172A"/><circle cx="48" cy="48" r="2.4" fill="#FB7185"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'marjara') {
    return {
      motionSummary: 'Cozy ginger cat blinks softly and sways its curled tail',
      svg: wrapSvg(
        '#FFEDD5',
        `.tl{transform-origin:64px 70px;animation:sw 2.4s ease-in-out infinite}.ey{transform-origin:48px 46px;animation:bl 3.2s ease-in-out infinite}@keyframes sw{0%,100%{transform:rotate(-12deg)}50%{transform:rotate(16deg)}}@keyframes bl{0%,86%,92%,100%{transform:scaleY(1)}89%{transform:scaleY(.1)}}`,
        `<path class="tl" d="M62 70 Q79 65 76 48" stroke="#EA580C" stroke-width="5" stroke-linecap="round" fill="none"/><ellipse cx="48" cy="67" rx="16" ry="14" fill="#FB923C"/><polygon points="33,39 36,24 45,34" fill="#FB923C"/><polygon points="63,39 60,24 51,34" fill="#FB923C"/><circle cx="48" cy="46" r="15" fill="#FB923C"/><g class="ey"><circle cx="42" cy="45" r="2.4" fill="#059669"/><circle cx="54" cy="45" r="2.4" fill="#059669"/></g><polygon points="46,49 50,49 48,52" fill="#FB7185"/><path d="M35 50 L26 49 M35 53 L26 55 M61 50 L70 49 M61 53 L70 55" stroke="#7C2D12" stroke-width="1.5" stroke-linecap="round"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'shunaka') {
    return {
      motionSummary: 'Friendly puppy wags its tail briskly with happy floppy ears',
      svg: wrapSvg(
        '#FEF3C7',
        `.tl{transform-origin:64px 68px;animation:wg .55s ease-in-out infinite}.el{transform-origin:33px 40px;animation:er 1.4s ease-in-out infinite}@keyframes wg{0%,100%{transform:rotate(-18deg)}50%{transform:rotate(22deg)}}@keyframes er{0%,100%{transform:rotate(0)}50%{transform:rotate(10deg)}}`,
        `<path class="tl" d="M63 68 L78 55" stroke="#B45309" stroke-width="5" stroke-linecap="round"/><ellipse cx="48" cy="66" rx="16" ry="13" fill="#D97706"/><ellipse class="el" cx="31" cy="47" rx="6" ry="12" fill="#92400E"/><ellipse cx="65" cy="47" rx="6" ry="12" fill="#92400E"/><circle cx="48" cy="45" r="15" fill="#D97706"/><ellipse cx="48" cy="51" rx="8" ry="6" fill="#FEF3C7"/><circle cx="42" cy="42" r="2.4" fill="#0F172A"/><circle cx="54" cy="42" r="2.4" fill="#0F172A"/><circle cx="48" cy="49" r="3" fill="#1E293B"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'vyaghra') {
    return {
      motionSummary: 'Striped tiger swishes its tail and blinks steadily',
      svg: wrapSvg(
        '#FFEDD5',
        `.tl{transform-origin:66px 70px;animation:sw 2.2s ease-in-out infinite}@keyframes sw{0%,100%{transform:rotate(-10deg)}50%{transform:rotate(14deg)}}`,
        `<path class="tl" d="M64 70 Q81 66 79 52" stroke="#EA580C" stroke-width="4.5" stroke-linecap="round" fill="none"/><ellipse cx="48" cy="67" rx="17" ry="13" fill="#F97316"/><circle cx="34" cy="34" r="5.5" fill="#EA580C"/><circle cx="62" cy="34" r="5.5" fill="#EA580C"/><circle cx="48" cy="46" r="16" fill="#F97316"/><path d="M44 31 L48 38 L52 31 M33 44 L39 46 M63 44 L57 46" stroke="#1E293B" stroke-width="2.4" stroke-linecap="round" fill="none"/><ellipse cx="48" cy="52" rx="8" ry="5.5" fill="#FFF7ED"/><circle cx="42" cy="44" r="2.3" fill="#0F172A"/><circle cx="54" cy="44" r="2.3" fill="#0F172A"/><polygon points="45,50 51,50 48,53" fill="#7C2D12"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'mriga') {
    return {
      motionSummary: 'Graceful spotted deer leaps lightly with twitching ears',
      svg: wrapSvg(
        '#ECFDF5',
        `.dr{animation:lp 1.9s ease-in-out infinite}@keyframes lp{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-8px) rotate(3deg)}}`,
        `<ellipse cx="48" cy="83" rx="22" ry="4" fill="#BBF7D0"/><g class="dr"><ellipse cx="52" cy="58" rx="16" ry="10" fill="#D97706"/><circle cx="49" cy="55" r="2" fill="#FEF3C7"/><circle cx="57" cy="57" r="2" fill="#FEF3C7"/><path d="M40 53 L34 36" stroke="#D97706" stroke-width="7" stroke-linecap="round"/><circle cx="33" cy="34" r="8" fill="#D97706"/><path d="M35 27 L39 18 M37 22 L42 21" stroke="#78350F" stroke-width="2.2" stroke-linecap="round"/><circle cx="30" cy="33" r="1.8" fill="#0F172A"/><path d="M41 66 L36 79 M62 66 L68 79" stroke="#B45309" stroke-width="4" stroke-linecap="round"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'hamsa') {
    return {
      motionSummary: 'Graceful white swan glides serenely across rippling pond water',
      svg: wrapSvg(
        '#E0F2FE',
        `.sw{animation:gl 3s ease-in-out infinite}@keyframes gl{0%,100%{transform:translateX(-4px)}50%{transform:translateX(4px)}}`,
        `<path d="M12 75 Q30 69 48 75 T84 75" stroke="#38BDF8" stroke-width="3.5" stroke-linecap="round" fill="none"/><g class="sw"><ellipse cx="52" cy="61" rx="20" ry="12" fill="#FFF" stroke="#CBD5E1" stroke-width="1.5"/><path d="M37 59 C28 45 27 25 38 25 C43 25 44 31 39 33" stroke="#FFF" stroke-width="7" stroke-linecap="round" fill="none"/><polygon points="27,27 21,29 27,31" fill="#F97316"/><circle cx="33" cy="27" r="1.6" fill="#0F172A"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'bhalluka') {
    return {
      motionSummary: 'Friendly brown bear waves its warm paw cheerfully',
      svg: wrapSvg(
        '#FEF3C7',
        `.pw{transform-origin:64px 62px;animation:wv 1.8s ease-in-out infinite}@keyframes wv{0%,100%{transform:rotate(-10deg)}50%{transform:rotate(24deg)}}`,
        `<ellipse cx="48" cy="67" rx="18" ry="15" fill="#78350F"/><path class="pw" d="M62 62 L75 49" stroke="#78350F" stroke-width="8" stroke-linecap="round"/><circle cx="34" cy="33" r="6.5" fill="#78350F"/><circle cx="62" cy="33" r="6.5" fill="#78350F"/><circle cx="48" cy="45" r="16" fill="#92400E"/><ellipse cx="48" cy="51" rx="8" ry="6" fill="#FDE68A"/><circle cx="42" cy="43" r="2.3" fill="#0F172A"/><circle cx="54" cy="43" r="2.3" fill="#0F172A"/><circle cx="48" cy="49" r="2.8" fill="#1E293B"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'uluka') {
    return {
      motionSummary: 'Wise owl blinks its wide golden eyes and tilts its head gently',
      svg: wrapSvg(
        '#EDE9FE',
        `.hd{transform-origin:48px 54px;animation:tl 3.2s ease-in-out infinite}.ey{transform-origin:48px 43px;animation:bl 3.2s ease-in-out infinite}@keyframes tl{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}@keyframes bl{0%,75%,81%,100%{transform:scaleY(1)}78%{transform:scaleY(.1)}}`,
        `<rect x="16" y="74" width="64" height="6" rx="3" fill="#92400E"/><g class="hd"><ellipse cx="48" cy="52" rx="20" ry="24" fill="#7C3AED"/><ellipse cx="48" cy="59" rx="12" ry="14" fill="#DDD6FE"/><g class="ey"><circle cx="40" cy="43" r="7" fill="#FDE047"/><circle cx="56" cy="43" r="7" fill="#FDE047"/><circle cx="40" cy="43" r="3.2" fill="#0F172A"/><circle cx="56" cy="43" r="3.2" fill="#0F172A"/></g><polygon points="45,49 51,49 48,55" fill="#F59E0B"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'kurma') {
    return {
      motionSummary: 'Gentle tortoise peeks its head out and waddles forward calmly',
      svg: wrapSvg(
        '#DCFCE7',
        `.tr{animation:wd 2.6s ease-in-out infinite}@keyframes wd{0%,100%{transform:translateX(-4px)}50%{transform:translateX(4px)}}`,
        `<ellipse cx="48" cy="78" rx="28" ry="5" fill="#86EFAC"/><g class="tr"><path d="M26 64 C26 40 70 40 70 64 Z" fill="#15803D"/><path d="M36 48 L48 54 L60 48" stroke="#86EFAC" stroke-width="2" fill="none"/><circle cx="22" cy="58" r="8" fill="#4ADE80"/><circle cx="19" cy="56" r="1.8" fill="#0F172A"/><rect x="32" y="64" width="8" height="10" rx="4" fill="#22C55E"/><rect x="56" y="64" width="8" height="10" rx="4" fill="#22C55E"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'cpk-658') {
    return {
      motionSummary: 'Colorful butterfly flutters its painted wings smoothly',
      svg: wrapSvg(
        '#FDF4FF',
        `.bf{animation:hv 2s ease-in-out infinite}.wl{transform-origin:48px 48px;animation:fl .5s ease-in-out infinite}.wr{transform-origin:48px 48px;animation:fr .5s ease-in-out infinite}@keyframes hv{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}@keyframes fl{0%,100%{transform:scaleX(1)}50%{transform:scaleX(.42)}}@keyframes fr{0%,100%{transform:scaleX(1)}50%{transform:scaleX(.42)}}`,
        `<g class="bf"><g class="wl"><ellipse cx="31" cy="40" rx="15" ry="12" fill="#EC4899"/><ellipse cx="34" cy="57" rx="11" ry="9" fill="#F59E0B"/></g><g class="wr"><ellipse cx="65" cy="40" rx="15" ry="12" fill="#EC4899"/><ellipse cx="62" cy="57" rx="11" ry="9" fill="#F59E0B"/></g><rect x="45" y="33" width="6" height="30" rx="3" fill="#1E293B"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 31. Iconic Vehicles & Space (Bicycle, Car, Bus, Train, Boat, Ship, Aeroplane, Rocket, Satellite)
  if (id === 'cpk-549' || id === 'cpk-550' || id === 'cpk-557') {
    const col = id === 'cpk-550' ? '#F59E0B' : id === 'cpk-557' ? '#2563EB' : '#EF4444';
    return {
      motionSummary: 'Vehicle rolls smoothly forward along the road with spinning wheels',
      svg: wrapSvg(
        '#F1F5F9',
        `.vh{animation:mv 1.8s ease-in-out infinite}.wh{transform-origin:center;animation:sp 1s linear infinite}@keyframes mv{0%,100%{transform:translateX(-4px) translateY(0)}50%{transform:translateX(4px) translateY(-1.5px)}}@keyframes sp{from{transform:rotate(0)}to{transform:rotate(360deg)}}`,
        `<rect x="8" y="74" width="80" height="6" rx="3" fill="#94A3B8"/><g class="vh"><rect x="18" y="45" width="60" height="22" rx="7" fill="${col}"/><path d="M28 45 L35 31 H61 L68 45 Z" fill="${col}"/><rect x="35" y="35" width="11" height="10" rx="2" fill="#BAE6FD"/><rect x="50" y="35" width="11" height="10" rx="2" fill="#BAE6FD"/><circle cx="32" cy="68" r="8" fill="#1E293B"/><circle cx="32" cy="68" r="3" fill="#CBD5E1"/><circle cx="64" cy="68" r="8" fill="#1E293B"/><circle cx="64" cy="68" r="3" fill="#CBD5E1"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'cpk-559' || id === 'cpk-560') {
    return {
      motionSummary: 'Sailing vessel rocks peacefully across undulating ocean waves',
      svg: wrapSvg(
        '#E0F2FE',
        `.bt{transform-origin:48px 66px;animation:rk 2.8s ease-in-out infinite}@keyframes rk{0%,100%{transform:rotate(-6deg) translateY(0)}50%{transform:rotate(6deg) translateY(-3px)}}`,
        `<g class="bt"><rect x="46" y="22" width="3.5" height="36" fill="#78350F"/><polygon points="49,24 72,50 49,50" fill="#FFF" stroke="#CBD5E1" stroke-width="1.5"/><polygon points="46,28 28,50 46,50" fill="#FDE047"/><path d="M20 55 H76 L67 70 H29 Z" fill="#B45309"/></g><path d="M8 73 Q24 66 40 73 T72 73 T92 73" stroke="#0284C7" stroke-width="5" stroke-linecap="round" fill="none"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'cpk-562' || id === 'cpk-563') {
    const isRocket = id === 'cpk-563';
    return {
      motionSummary: isRocket
        ? 'Rocket blasts upward with a glowing orange thruster flame'
        : 'Aeroplane glides smoothly across fluffy sky clouds',
      svg: wrapSvg(
        isRocket ? '#0F172A' : '#E0F2FE',
        `.fl{animation:mv 2.2s ease-in-out infinite}.th{transform-origin:48px 72px;animation:fk .45s ease-in-out infinite}@keyframes mv{0%,100%{transform:translate(-3px,3px)}50%{transform:translate(4px,-5px)}}@keyframes fk{0%,100%{transform:scaleY(.85)}50%{transform:scaleY(1.25)}}`,
        isRocket
          ? `<circle cx="22" cy="24" r="2" fill="#FEF08A"/><circle cx="76" cy="30" r="2" fill="#FEF08A"/><g class="fl"><polygon class="th" points="42,68 54,68 48,86" fill="#F97316"/><path d="M48 16 C59 28 60 52 58 68 H38 C36 52 37 28 48 16 Z" fill="#F8FAFC"/><circle cx="48" cy="40" r="6" fill="#38BDF8" stroke="#1E293B" stroke-width="2"/><polygon points="38,54 27,68 38,68" fill="#EF4444"/><polygon points="58,54 69,68 58,68" fill="#EF4444"/></g>`
          : `<g class="fl"><path d="M18 52 L76 34 L79 40 L24 58 Z" fill="#FFF" stroke="#94A3B8" stroke-width="1.5"/><polygon points="40,46 54,24 61,27 51,45" fill="#3B82F6"/><polygon points="44,52 60,68 65,64 53,50" fill="#2563EB"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 32. Geometry & Math Concepts (Circle, Triangle, Square, Rectangle, Addition, Subtraction, Multiplication, Division)
  if (id === 'cpk-390' || id === 'cpk-392' || id === 'cpk-393' || id === 'cpk-394') {
    const shape =
      id === 'cpk-390'
        ? '<circle class="sh" cx="48" cy="48" r="26" fill="#DBEAFE" stroke="#2563EB" stroke-width="5"/>'
        : id === 'cpk-392'
          ? '<polygon class="sh" points="48,20 76,72 20,72" fill="#FEF3C7" stroke="#D97706" stroke-width="5" stroke-linejoin="round"/>'
          : id === 'cpk-393'
            ? '<rect class="sh" x="23" y="23" width="50" height="50" rx="4" fill="#DCFCE7" stroke="#16A34A" stroke-width="5"/>'
            : '<rect class="sh" x="15" y="30" width="66" height="36" rx="4" fill="#FCE7F3" stroke="#DB2777" stroke-width="5"/>';
    return {
      motionSummary: `Visual geometry shape draws and highlights ${word.english.toLowerCase()}`,
      svg: wrapSvg(
        '#F8FAFC',
        `.sh{transform-origin:48px 48px;animation:pl 2.6s ease-in-out infinite}@keyframes pl{0%,100%{transform:scale(.92)}50%{transform:scale(1.06)}}`,
        shape,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'cpk-395' || id === 'cpk-396' || id === 'cpk-397' || id === 'cpk-398') {
    const sym = id === 'cpk-395' ? '+' : id === 'cpk-396' ? '−' : id === 'cpk-397' ? '×' : '÷';
    const col = id === 'cpk-395' ? '#16A34A' : id === 'cpk-396' ? '#EA580C' : id === 'cpk-397' ? '#7C3AED' : '#0284C7';
    return {
      motionSummary: `Animated visual diagram illustrating ${word.english.toLowerCase()}`,
      svg: wrapSvg(
        '#F8FAFC',
        `.op{transform-origin:48px 48px;animation:pl 2.2s ease-in-out infinite}@keyframes pl{0%,100%{transform:scale(.9)}50%{transform:scale(1.12)}}`,
        `<circle cx="48" cy="48" r="30" fill="${col}" opacity=".14"/><text class="op" x="48" y="61" text-anchor="middle" font-family="system-ui,sans-serif" font-size="44" font-weight="800" fill="${col}">${sym}</text>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 33. Food items: Milk, Honey, Modaka, Meal, Coconut, Sugar
  if (id === 'dugdha' || id === 'madhu' || id === 'modaka' || id === 'anna' || id === 'narikela' || id === 'sharkara') {
    if (id === 'dugdha') {
      return {
        motionSummary: 'Glass of fresh milk gently ripples with a creamy sheen',
        svg: wrapSvg(
          '#EFF6FF',
          `.rp{animation:sw 2.4s ease-in-out infinite}@keyframes sw{0%,100%{transform:translateX(-2px)}50%{transform:translateX(2px)}}`,
          `<polygon points="29,24 67,24 61,76 35,76" fill="#FFF" stroke="#94A3B8" stroke-width="2.5"/><ellipse class="rp" cx="48" cy="34" rx="17" ry="4.5" fill="#E0F2FE"/>`,
          `${word.devanagari} — ${word.english}`,
        ),
      };
    }
    if (id === 'madhu') {
      return {
        motionSummary: 'Golden honey jar drips a slow, glossy drop of sweet honey',
        svg: wrapSvg(
          '#FEF3C7',
          `.dr{animation:dp 2.4s ease-in-out infinite}@keyframes dp{0%,100%{transform:translateY(0)}50%{transform:translateY(9px)}}`,
          `<rect x="33" y="22" width="30" height="8" rx="3" fill="#B45309"/><rect x="25" y="30" width="46" height="46" rx="14" fill="#F59E0B" stroke="#B45309" stroke-width="2.2"/><path class="dr" d="M58 30 C64 38 64 46 58 48 C52 46 52 38 58 30 Z" fill="#FDE047"/>`,
          `${word.devanagari} — ${word.english}`,
        ),
      };
    }
    if (id === 'modaka' || id === 'anna') {
      return {
        motionSummary: id === 'modaka'
          ? 'Festive pleated sweet modaka radiates warm aromatic steam'
          : 'Warm bowl of nourishing food sends gentle wisps of steam upward',
        svg: wrapSvg(
          '#FFF7ED',
          `.st{animation:rs 2.2s ease-out infinite}@keyframes rs{0%{opacity:0;transform:translateY(5px)}40%{opacity:.9}100%{opacity:0;transform:translateY(-10px)}}`,
          id === 'modaka'
            ? `<path class="st" d="M39 24 Q36 18 40 13 M57 24 Q60 18 56 13" stroke="#FB923C" stroke-width="2.6" stroke-linecap="round" fill="none"/><path d="M48 25 C58 39 72 48 69 68 C67 77 29 77 27 68 C24 48 38 39 48 25 Z" fill="#FEF3C7" stroke="#D97706" stroke-width="2.5"/><path d="M48 28 V73 M38 42 Q40 60 36 73 M58 42 Q56 60 60 73" stroke="#F59E0B" stroke-width="2" fill="none"/>`
            : `<path class="st" d="M36 36 Q33 27 38 20 M48 34 Q45 25 50 18 M60 36 Q57 27 62 20" stroke="#94A3B8" stroke-width="2.8" stroke-linecap="round" fill="none"/><path d="M20 48 H76 C74 71 62 78 48 78 C34 78 22 71 20 48 Z" fill="#EA580C"/><ellipse cx="48" cy="48" rx="28" ry="8" fill="#FEF3C7"/>`,
          `${word.devanagari} — ${word.english}`,
        ),
      };
    }
  }

  // 34. Additional Family / People (Mother, Father, Brother, Sister, Friend, Teacher)
  if (id === 'mata' || id === 'pita_dad' || id === 'bhrata' || id === 'bhagini' || id === 'mitra' || id === 'guru') {
    const bg = id === 'mata' ? '#FCE7F3' : id === 'pita_dad' ? '#DBEAFE' : id === 'guru' ? '#FEF3C7' : '#ECFDF5';
    const shirt = id === 'mata' ? '#DB2777' : id === 'pita_dad' ? '#1D4ED8' : id === 'guru' ? '#D97706' : '#059669';
    return {
      motionSummary: id === 'mitra'
        ? 'Two happy friends wave together warmly'
        : `${word.english} greets warmly with a gentle smile and wave`,
      svg: wrapSvg(
        bg,
        `.hd{transform-origin:48px 50px;animation:nd 2.6s ease-in-out infinite}.wv{transform-origin:64px 64px;animation:wv 1.8s ease-in-out infinite}@keyframes nd{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}}@keyframes wv{0%,100%{transform:rotate(-12deg)}50%{transform:rotate(20deg)}}`,
        id === 'mitra'
          ? `<g class="hd"><circle cx="34" cy="40" r="12" fill="#FDBA74"/><circle cx="62" cy="40" r="12" fill="#FDBA74"/><rect x="22" y="54" width="24" height="26" rx="10" fill="#2563EB"/><rect x="50" y="54" width="24" height="26" rx="10" fill="#10B981"/><path d="M30 43 Q34 47 38 43 M58 43 Q62 47 66 43" stroke="#7C2D12" stroke-width="2" stroke-linecap="round" fill="none"/></g>`
          : `<path d="M30 64 C30 55 66 55 66 64 L68 84 L28 84 Z" fill="${shirt}"/><path class="wv" d="M63 64 L76 49" stroke="#FDBA74" stroke-width="7" stroke-linecap="round"/><g class="hd"><circle cx="48" cy="40" r="16" fill="#FDBA74"/><path d="M32 37 C34 22 62 22 64 37 C58 30 38 30 32 37 Z" fill="#1E293B"/>${id === 'mata' ? '<circle cx="48" cy="37" r="2.2" fill="#EF4444"/>' : ''}<circle cx="42" cy="41" r="2.2" fill="#0F172A"/><circle cx="54" cy="41" r="2.2" fill="#0F172A"/><path d="M43 48 Q48 53 53 48" stroke="#7C2D12" stroke-width="2" stroke-linecap="round" fill="none"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 35. Temple bell / Charkha / Akasha / Nama
  if (id === 'cpk-488') {
    return {
      motionSummary: 'Golden temple bell swings gently with shimmering sound arcs',
      svg: wrapSvg(
        '#FEF3C7',
        `.bl{transform-origin:48px 20px;animation:sw 1.6s ease-in-out infinite}@keyframes sw{0%,100%{transform:rotate(-14deg)}50%{transform:rotate(14deg)}}`,
        `<g class="bl"><circle cx="48" cy="20" r="4.5" fill="#B45309"/><path d="M48 24 C34 24 28 40 26 62 H70 C68 40 62 24 48 24 Z" fill="#F59E0B" stroke="#B45309" stroke-width="2"/><circle cx="48" cy="68" r="5" fill="#92400E"/></g>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }
  if (id === 'cpk-438') {
    return {
      motionSummary: 'Traditional spinning wheel rotates smoothly drawing fine yarn',
      svg: wrapSvg(
        '#FEF3C7',
        `.wh{transform-origin:38px 46px;animation:sp 4s linear infinite}@keyframes sp{from{transform:rotate(0)}to{transform:rotate(360deg)}}`,
        `<rect x="14" y="68" width="68" height="9" rx="4" fill="#92400E"/><g class="wh"><circle cx="38" cy="46" r="19" fill="none" stroke="#B45309" stroke-width="4.5"/><line x1="38" y1="27" x2="38" y2="65" stroke="#B45309" stroke-width="2.5"/><line x1="19" y1="46" x2="57" y2="46" stroke="#B45309" stroke-width="2.5"/><circle cx="38" cy="46" r="4" fill="#78350F"/></g><line x1="55" y1="36" x2="74" y2="56" stroke="#64748B" stroke-width="2.5"/><rect x="70" y="50" width="8" height="18" rx="2" fill="#B45309"/>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // Keep `en` referenced cleanly
  if (en === '__never__') return null;
  return null;
}

/**
 * Tier 2A: Dedicated Visual Concept Animations for:
 * - Colors (animated paint-bloom swatch in exact color)
 * - Numbers & Fractions (animated counting beads / fraction pie slice)
 * - Plural Words (3-item synchronized plural cluster showing बहुवचनम्)
 */
const COLOR_HEX_MAP: Array<[RegExp, string, string]> = [
  [/\bred\b|crimson|scarlet/i, '#EF4444', '#FEE2E2'],
  [/\bblue\b|azure|sky/i, '#2563EB', '#DBEAFE'],
  [/\byellow\b|golden|gold/i, '#FACC15', '#FEF9C3'],
  [/\bgreen\b|emerald/i, '#16A34A', '#DCFCE7'],
  [/\bwhite\b|snow/i, '#F8FAFC', '#E2E8F0'],
  [/\bblack\b|dark/i, '#1E293B', '#E2E8F0'],
  [/\bpink\b|rose/i, '#EC4899', '#FCE7F3'],
  [/\borange\b|saffron/i, '#F97316', '#FFEDD5'],
  [/\bpurple\b|violet|indigo/i, '#7C3AED', '#EDE9FE'],
  [/\bbrown\b|ochre/i, '#92400E', '#FEF3C7'],
  [/\bgrey\b|gray|ash/i, '#64748B', '#F1F5F9'],
  [/\bsilver\b/i, '#94A3B8', '#F1F5F9'],
];

const NUMBER_VALUE_MAP: Array<[RegExp, number]> = [
  [/\bquarter\b|1\/4/i, -1],
  [/\bhalf\b|1\/2/i, -2],
  [/three[- ]?quarter|3\/4/i, -3],
  [/\bone\b|\(1\)/i, 1],
  [/\btwo\b|\(2\)/i, 2],
  [/\bthree\b|\(3\)/i, 3],
  [/\bfour\b|\(4\)/i, 4],
  [/\bfive\b|\(5\)/i, 5],
  [/\bsix\b|\(6\)/i, 6],
  [/\bseven\b|\(7\)/i, 7],
  [/\beight\b|\(8\)/i, 8],
  [/\bnine\b|\(9\)/i, 9],
  [/\bten\b|\(10\)/i, 10],
];

function buildConceptVisual(word: SanskritWord): BespokeSpec | null {
  const en = word.english;

  // 1. Colors
  if (word.category === 'Colors & Adjectives') {
    for (const [rx, fill, bg] of COLOR_HEX_MAP) {
      if (rx.test(en)) {
        const stroke = fill === '#F8FAFC' ? '#94A3B8' : fill;
        return {
          motionSummary: `Animated paint-drop bloom clearly demonstrating the color ${en}`,
          svg: wrapSvg(
            bg,
            `.dr{transform-origin:48px 54px;animation:bl 2.4s ease-in-out infinite}.rg{transform-origin:48px 56px;animation:rp 2.4s ease-out infinite}@keyframes bl{0%,100%{transform:scale(.94)}50%{transform:scale(1.06)}}@keyframes rp{0%{opacity:.7;transform:scale(.75)}100%{opacity:0;transform:scale(1.32)}}`,
            `<circle class="rg" cx="48" cy="56" r="24" fill="none" stroke="${stroke}" stroke-width="3"/><path class="dr" d="M48 18 C64 38 71 49 71 60 C71 73 61 81 48 81 C35 81 25 73 25 60 C25 49 32 38 48 18 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/><ellipse cx="40" cy="55" rx="4" ry="8" transform="rotate(14 40 55)" fill="#FFF" opacity=".45"/>`,
            `${word.devanagari} — ${word.english}`,
          ),
        };
      }
    }
    // Non-color adjectives (e.g., Big, Small, Tall, Short, Hot, Cold, Round, etc.) -> clean visual explanation
    const lower = en.toLowerCase();
    if (/big|large|huge|tall|long|heavy|thick|wide/i.test(lower)) {
      return {
        motionSummary: `Visual scale animation expanding smoothly to illustrate "${en}"`,
        svg: wrapSvg(
          '#EEF2FF',
          `.lg{transform-origin:48px 52px;animation:ex 2.4s ease-in-out infinite}@keyframes ex{0%,100%{transform:scale(.82)}50%{transform:scale(1.14)}}`,
          `<circle class="lg" cx="48" cy="52" r="26" fill="#6366F1" opacity=".2"/><text class="lg" x="48" y="61" text-anchor="middle" font-size="38">${escapeXml(word.emoji)}</text>`,
          `${word.devanagari} — ${word.english}`,
        ),
      };
    }
    if (/small|tiny|short|thin|light|narrow/i.test(lower)) {
      return {
        motionSummary: `Visual contrast animation comparing small scale for "${en}"`,
        svg: wrapSvg(
          '#F0FDF4',
          `.sm{transform-origin:58px 58px;animation:pl 2.2s ease-in-out infinite}@keyframes pl{0%,100%{transform:scale(.85)}50%{transform:scale(1.05)}}`,
          `<circle cx="34" cy="46" r="20" fill="#CBD5E1" opacity=".45"/><circle class="sm" cx="62" cy="60" r="12" fill="#10B981"/><circle cx="62" cy="60" r="4" fill="#FFF"/>`,
          `${word.devanagari} — ${word.english}`,
        ),
      };
    }
  }

  // 2. Numbers & Fractions
  if (word.category === 'Numbers & Fractions') {
    for (const [rx, val] of NUMBER_VALUE_MAP) {
      if (rx.test(en)) {
        // Fractions: animated pie wedge
        if (val < 0) {
          const arc =
            val === -1
              ? 'M48 48 L48 20 A28 28 0 0 1 76 48 Z'
              : val === -2
                ? 'M48 48 L48 20 A28 28 0 0 1 48 76 Z'
                : 'M48 48 L48 20 A28 28 0 1 1 20 48 Z';
          return {
            motionSummary: `Animated fraction pie slice visually explaining ${en}`,
            svg: wrapSvg(
              '#EEF2FF',
              `.sl{transform-origin:48px 48px;animation:sl 2.4s ease-in-out infinite}@keyframes sl{0%,100%{transform:translate(0,0)}50%{transform:translate(4px,-3px)}}`,
              `<circle cx="48" cy="48" r="28" fill="#E2E8F0" stroke="#94A3B8" stroke-width="2.5"/><path class="sl" d="${arc}" fill="#4F46E5"/>`,
              `${word.devanagari} — ${word.english}`,
            ),
          };
        }
        // Small numbers 1..10: animated sequential counting dots + numeral
        const dots: string[] = [];
        const cols = val <= 3 ? val : val <= 6 ? 3 : val <= 8 ? 4 : 5;
        const rows = Math.ceil(val / cols);
        for (let i = 0; i < val; i++) {
          const c = i % cols;
          const r = Math.floor(i / cols);
          const x = 48 + (c - (cols - 1) / 2) * 14;
          const y = 62 + (r - (rows - 1) / 2) * 13;
          dots.push(
            `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="#F59E0B" style="animation:d 2.4s ease-in-out ${(i * 0.16).toFixed(2)}s infinite"/>`,
          );
        }
        return {
          motionSummary: `Animated counting visualization lighting up ${val} golden bead${val > 1 ? 's' : ''}`,
          svg: wrapSvg(
            '#FEF3C7',
            `@keyframes d{0%,100%{opacity:.4;transform:scale(.8)}45%{opacity:1;transform:scale(1.18)}}circle{transform-box:fill-box;transform-origin:center}`,
            `<text x="48" y="38" text-anchor="middle" font-family="system-ui,sans-serif" font-size="26" font-weight="800" fill="#B45309">${val}</text>${dots.join('')}`,
            `${word.devanagari} — ${word.english}`,
          ),
        };
      }
    }
    // Larger numbers (11..1000+): extract digits from english if present
    const numMatch = en.match(/\d+/);
    if (numMatch) {
      const n = numMatch[0];
      return {
        motionSummary: `Animated numeral card highlighting quantity ${n}`,
        svg: wrapSvg(
          '#FEF3C7',
          `.nm{transform-origin:48px 50px;animation:pl 2.4s ease-in-out infinite}@keyframes pl{0%,100%{transform:scale(.94)}50%{transform:scale(1.07)}}`,
          `<circle cx="48" cy="48" r="32" fill="#FDE68A" opacity=".75"/><text class="nm" x="48" y="57" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${n.length >= 4 ? 22 : n.length === 3 ? 26 : 32}" font-weight="800" fill="#92400E">${escapeXml(n)}</text>`,
          `${word.devanagari} — ${word.english}`,
        ),
      };
    }
  }

  // 3. Plural Words (बहुवचनम्): 3 synchronized items moving in harmony to visually teach plurality
  if (word.category === 'Plural Words' || word.vachana === 'bahuvachana') {
    const emoji = escapeXml(word.emoji || '✨');
    return {
      motionSummary: `Three ${word.english.toLowerCase()} animate together in harmony to show the Sanskrit plural (बहुवचनम्)`,
      svg: wrapSvg(
        '#F0FDFA',
        `.i1{animation:b 2s ease-in-out infinite}.i2{animation:b 2s ease-in-out .25s infinite}.i3{animation:b 2s ease-in-out .5s infinite}@keyframes b{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}`,
        `<circle cx="48" cy="52" r="32" fill="#CCFBF1" opacity=".65"/><text class="i1" x="28" y="52" text-anchor="middle" font-size="25">${emoji}</text><text class="i2" x="48" y="42" text-anchor="middle" font-size="27">${emoji}</text><text class="i3" x="68" y="54" text-anchor="middle" font-size="25">${emoji}</text><text x="48" y="81" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" font-weight="800" fill="#0F766E">×3 बहुवचनम्</text>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  return null;
}

/**
 * Words that are genuinely abstract, anatomical-obscure, architectural sub-parts,
 * or non-visual concepts where forcing a literal character animation would add clutter
 * rather than clarity — honestly marked as `static-fallback` so they show their crisp
 * static visual cleanly and appear transparently in the Developer Audit view.
 */
const STATIC_PREFERRED_PATTERNS: RegExp[] = [
  /\bcrack\b/i,
  /\bstain\b/i,
  /\bbald head\b/i,
  /\bshaved head\b/i,
  /\bparting of hair\b/i,
  /\bunderwear\b/i,
  /\btoilet\b|\blavatory\b/i,
  /\bthreshold\b/i,
  /\bbeam\/rafter\b/i,
  /\bhinge\b/i,
  /\bcorner\b/i,
  /\bcorpse\b|\bdead\b/i,
  /\bdate\b|\bmonth\b|\byear\b/i,
  /\bname\b/i,
  /\bgums\b|\bskin\b|\bflesh\b|\bvein\b|\bnerve\b|\bblood\b|\bbone\b|\brib\b|\bmarrow\b|\bjoint\b|\bwrist\b|\bwaist\b|\bhip\b|\bthigh\b|\bcalf\b|\bankle\b|\bheel\b|\bsole\b|\bnavel\b|\bback\b|\bchest\b|\bstomach\b|\bcheek\b|\bchin\b|\bforehead\b|\bneck\b|\bthroat\b|\bshoulder\b|\belbow\b|\bpalm\b|\bnail\b/i,
  /\bwall\b|\bfloor\b|\broof tile\b|\bpillar\b|\bbolt\/latch\b|\bhandle\b|\bwindow bar\b|\bdoor leaf\b/i,
  /\bpregnant\b|\bpatient\b/i,
];

/**
 * Tier 2B: Meaningful Semantic Scene Templates for all remaining suitable concrete vocabulary
 * (Animals/Birds/Insects, Plants/Fruits/Food, Transport, Music/Culture, Tools, Classroom, People, Clothes, House).
 * Every motion physics rule is matched to the actual meaning of the word (flying vs swimming vs walking vs swaying vs steaming vs ringing vs rolling vs sparkling).
 */
function buildSemanticScene(word: SanskritWord): BespokeSpec | null {
  const en = word.english;
  const lower = en.toLowerCase();
  const emoji = escapeXml(word.emoji || '✨');

  // Check honest static-fallback exclusions (only for CPK non-curated abstract/sub-part words)
  if (word.id.startsWith('cpk-') && STATIC_PREFERRED_PATTERNS.some((rx) => rx.test(lower))) {
    return null;
  }

  // 1. Flying Birds & Insects (wings flapping / gliding flight path)
  if (
    word.category === 'Animals & Birds' &&
    /bird|crow|sparrow|eagle|hawk|vulture|kite|crane|stork|heron|duck|goose|swan|owl|parrot|pigeon|dove|cock|rooster|hen|peacock|cuckoo|woodpecker|kingfisher|flamingo|bee|wasp|fly|mosquito|moth|butterfly|dragonfly|locust|bat|wing|feather/i.test(
      lower,
    )
  ) {
    return {
      motionSummary: `Flies and flaps softly along a gentle airy arc (${en})`,
      svg: wrapSvg(
        '#E0F2FE',
        `.fl{animation:fly 2.1s ease-in-out infinite}.tr{animation:tr 2.1s ease-in-out infinite}@keyframes fly{0%,100%{transform:translate(-4px,3px) rotate(-5deg)}50%{transform:translate(5px,-7px) rotate(6deg)}}@keyframes tr{0%,100%{opacity:.25}50%{opacity:.75}}`,
        `<path class="tr" d="M16 68 Q34 56 50 62" stroke="#7DD3FC" stroke-width="3" stroke-dasharray="5 5" stroke-linecap="round" fill="none"/><text class="fl" x="48" y="56" text-anchor="middle" font-size="40">${emoji}</text>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 2. Aquatic Animals (smooth swimming motion + rising bubbles)
  if (
    word.category === 'Animals & Birds' &&
    /fish|whale|dolphin|shark|crab|octopus|crocodile|alligator|turtle|tortoise|frog|snail|oyster|shell|conch|leech|prawn|shrimp/i.test(
      lower,
    )
  ) {
    return {
      motionSummary: `Glides smoothly through gentle ripples with rising water bubbles (${en})`,
      svg: wrapSvg(
        '#CFFAFE',
        `.sw{animation:sw 2.5s ease-in-out infinite}.bb{animation:bp 2.2s ease-out infinite}@keyframes sw{0%,100%{transform:translate(-4px,1px)}50%{transform:translate(4px,-4px)}}@keyframes bp{0%{opacity:0;transform:translateY(4px)}40%{opacity:.85}100%{opacity:0;transform:translateY(-14px)}}`,
        `<path d="M10 75 Q28 69 48 75 T86 75" stroke="#22D3EE" stroke-width="3.5" stroke-linecap="round" fill="none"/><circle class="bb" cx="26" cy="36" r="3" fill="#FFF" stroke="#06B6D4" stroke-width="1.4"/><circle class="bb" cx="72" cy="30" r="2.2" fill="#FFF" stroke="#06B6D4" stroke-width="1.4"/><text class="sw" x="48" y="59" text-anchor="middle" font-size="40">${emoji}</text>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 3. Snakes / Crawlers (smooth lateral slither)
  if (word.category === 'Animals & Birds' && /snake|cobra|python|worm|caterpillar|lizard|chameleon|ant|scorpion|spider|centipede/i.test(lower)) {
    return {
      motionSummary: `Moves along the ground with a smooth crawling wiggle (${en})`,
      svg: wrapSvg(
        '#ECFDF5',
        `.cr{animation:sl 2.2s ease-in-out infinite}@keyframes sl{0%,100%{transform:translateX(-5px) rotate(-4deg)}50%{transform:translateX(5px) rotate(4deg)}}`,
        `<ellipse cx="48" cy="76" rx="28" ry="5" fill="#BBF7D0"/><text class="cr" x="48" y="61" text-anchor="middle" font-size="40">${emoji}</text>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 4. All Other Land Animals (lively hop / stride with soft shadow)
  if (word.category === 'Animals & Birds') {
    return {
      motionSummary: `Moves naturally with a lively playful stride (${en})`,
      svg: wrapSvg(
        '#FEF3C7',
        `.an{animation:st 1.9s ease-in-out infinite}.sh{transform-origin:48px 79px;animation:sd 1.9s ease-in-out infinite}@keyframes st{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-7px) rotate(3deg)}}@keyframes sd{0%,100%{transform:scaleX(1);opacity:.7}50%{transform:scaleX(.72);opacity:.35}}`,
        `<ellipse class="sh" cx="48" cy="79" rx="22" ry="4.5" fill="#FDE68A"/><text class="an" x="48" y="61" text-anchor="middle" font-size="42">${emoji}</text>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 5. Plants, Trees, Flowers & Nature (gentle botanical breeze sway + sparkle)
  if (word.category === 'Plants & Nature') {
    return {
      motionSummary: `Sways softly in a gentle natural breeze (${en})`,
      svg: wrapSvg(
        '#ECFDF5',
        `.pl{transform-origin:48px 74px;animation:sw 3.1s ease-in-out infinite}@keyframes sw{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}`,
        `<ellipse cx="48" cy="80" rx="26" ry="5" fill="#BBF7D0"/><text class="pl" x="48" y="62" text-anchor="middle" font-size="42">${emoji}</text>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 6. Food & Fruits (warm aroma steam for cooked/drinks, gentle fresh harvest rock for fruits/veg)
  if (word.category === 'Food & Fruits') {
    const isWarm = /soup|curry|rice|bread|roti|dosa|idli|tea|coffee|meal|porridge|sweet|laddu|payasam|ghee|oil|butter|milk|curd/i.test(lower);
    return {
      motionSummary: isWarm
        ? `Radiates gentle warm aroma wisps (${en})`
        : `Fresh ${en.toLowerCase()} rocks gently with a crisp highlight`,
      svg: wrapSvg(
        '#FFF7ED',
        isWarm
          ? `.st{animation:rs 2.4s ease-out infinite}@keyframes rs{0%{opacity:0;transform:translateY(4px)}40%{opacity:.85}100%{opacity:0;transform:translateY(-10px)}}`
          : `.fr{transform-origin:48px 54px;animation:rk 2.8s ease-in-out infinite}@keyframes rk{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg)}}`,
        `${isWarm ? '<path class="st" d="M38 28 Q35 20 40 14 M58 28 Q55 20 60 14" stroke="#FB923C" stroke-width="2.5" stroke-linecap="round" fill="none"/>' : ''}<text class="${isWarm ? '' : 'fr'}" x="48" y="64" text-anchor="middle" font-size="42">${emoji}</text>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 7. Transport & Space (smooth rolling / gliding motion)
  if (word.category === 'Transport & Space') {
    return {
      motionSummary: `Glides smoothly forward along its path (${en})`,
      svg: wrapSvg(
        '#EFF6FF',
        `.mv{animation:gl 2.1s ease-in-out infinite}@keyframes gl{0%,100%{transform:translateX(-6px)}50%{transform:translateX(6px)}}`,
        `<rect x="14" y="76" width="68" height="4.5" rx="2.2" fill="#BFDBFE"/><text class="mv" x="48" y="60" text-anchor="middle" font-size="42">${emoji}</text>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 8. Culture, Music & Play (vibrating musical notes / festive glow)
  if (word.category === 'Culture, Music & Play') {
    const isMusic = /drum|flute|veena|tambura|cymbal|bell|conch|violin|harmonium|tabla|mridanga|sitar|trumpet|whistle|song|music|gramophone/i.test(lower);
    return {
      motionSummary: isMusic
        ? `Resonates rhythmically with floating musical notes (${en})`
        : `Animates with gentle celebratory movement (${en})`,
      svg: wrapSvg(
        '#FDF2F8',
        `.ob{transform-origin:48px 52px;animation:pl 1.8s ease-in-out infinite}.nt{animation:rs 1.8s ease-out infinite}@keyframes pl{0%,100%{transform:rotate(-5deg) scale(.97)}50%{transform:rotate(5deg) scale(1.05)}}@keyframes rs{0%{opacity:0;transform:translateY(6px)}40%{opacity:1}100%{opacity:0;transform:translateY(-10px)}}`,
        `${isMusic ? '<text class="nt" x="72" y="32" font-size="16" fill="#EC4899">♪</text><text class="nt" x="22" y="34" font-size="14" fill="#8B5CF6">♫</text>' : ''}<text class="ob" x="48" y="63" text-anchor="middle" font-size="42">${emoji}</text>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 9. Tools & Crafts (purposeful working swing)
  if (word.category === 'Tools & Crafts') {
    return {
      motionSummary: `Demonstrates gentle purposeful tool motion (${en})`,
      svg: wrapSvg(
        '#F1F5F9',
        `.tl{transform-origin:48px 56px;animation:wk 1.9s ease-in-out infinite}@keyframes wk{0%,100%{transform:rotate(-10deg)}50%{transform:rotate(12deg)}}`,
        `<circle cx="48" cy="52" r="28" fill="#E2E8F0" opacity=".6"/><text class="tl" x="48" y="64" text-anchor="middle" font-size="40">${emoji}</text>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 10. People & Professions (friendly warm bob & sparkle)
  if (word.category === 'People & Professions') {
    return {
      motionSummary: `Friendly character nods and greets warmly (${en})`,
      svg: wrapSvg(
        '#EFF6FF',
        `.pr{transform-origin:48px 66px;animation:nd 2.4s ease-in-out infinite}@keyframes nd{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-4px) rotate(3deg)}}`,
        `<circle cx="48" cy="52" r="29" fill="#DBEAFE" opacity=".7"/><text class="pr" x="48" y="63" text-anchor="middle" font-size="42">${emoji}</text>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 11. Clothes & Ornaments (sparkling glint for ornaments, soft breeze flutter for garments)
  if (word.category === 'Clothes & Ornaments') {
    const isJewel = /ring|necklace|bangle|earring|stud|chain|bead|garland|crown|ornament|jewel|amulet|anklet|bracelet/i.test(lower);
    return {
      motionSummary: isJewel
        ? `Glistens with a delicate shimmering sparkle (${en})`
        : `Flutters softly like light fabric in a gentle breeze (${en})`,
      svg: wrapSvg(
        isJewel ? '#FEF9C3' : '#FDF2F8',
        `.cl{transform-origin:48px 34px;animation:sw 2.8s ease-in-out infinite}.sp{animation:tw 1.8s ease-in-out infinite}@keyframes sw{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}@keyframes tw{0%,100%{opacity:.2;transform:scale(.7)}50%{opacity:1;transform:scale(1.25)}}`,
        `<text class="cl" x="48" y="63" text-anchor="middle" font-size="42">${emoji}</text>${isJewel ? '<circle class="sp" cx="26" cy="28" r="3" fill="#F59E0B"/><circle class="sp" cx="72" cy="34" r="2.5" fill="#F59E0B"/>' : ''}`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 12. Body Parts (expressive concrete sensory parts: Eye, Ear, Hand, Mouth, Tooth, Foot, Tongue, Nose, Hair)
  if (word.category === 'Body Parts') {
    return {
      motionSummary: `Highlights "${en}" with gentle expressive movement`,
      svg: wrapSvg(
        '#FFF1F2',
        `.bp{transform-origin:48px 52px;animation:pl 2.3s ease-in-out infinite}@keyframes pl{0%,100%{transform:scale(.94)}50%{transform:scale(1.07)}}`,
        `<circle cx="48" cy="52" r="28" fill="#FFE4E6" opacity=".75"/><text class="bp" x="48" y="63" text-anchor="middle" font-size="40">${emoji}</text>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  // 13. Education & Science + House & Utensils (clean subtle contextual object motion)
  if (word.category === 'Education & Science' || word.category === 'House & Utensils') {
    return {
      motionSummary: `Subtle friendly motion highlighting "${en}"`,
      svg: wrapSvg(
        word.category === 'Education & Science' ? '#EEF2FF' : '#FFFBEB',
        `.ob{transform-origin:48px 56px;animation:gt 2.8s ease-in-out infinite}@keyframes gt{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-4px) rotate(3deg)}}`,
        `<ellipse cx="48" cy="80" rx="22" ry="4" fill="${word.category === 'Education & Science' ? '#C7D2FE' : '#FDE68A'}"/><text class="ob" x="48" y="62" text-anchor="middle" font-size="40">${emoji}</text>`,
        `${word.devanagari} — ${word.english}`,
      ),
    };
  }

  return null;
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // Clean stale generated SVGs before writing fresh verified ones
  for (const file of fs.readdirSync(OUT_DIR)) {
    if (file.endsWith('.svg')) {
      fs.unlinkSync(path.join(OUT_DIR, file));
    }
  }

  const entries: GeneratedManifestEntry[] = [];
  let totalBytes = 0;
  let totalGzipBytes = 0;
  let maxBytes = 0;
  const countsByTier: Record<AnimationTier, number> = {
    'bespoke-hero': 0,
    'concept-visual': 0,
    'semantic-scene': 0,
    'static-fallback': 0,
  };

  for (const word of SANSKRIT_WORDS) {
    let tier: AnimationTier = 'static-fallback';
    let spec: BespokeSpec | null = buildBespokeHero(word);
    if (spec) {
      tier = 'bespoke-hero';
    } else {
      spec = buildConceptVisual(word);
      if (spec) {
        tier = 'concept-visual';
      } else {
        spec = buildSemanticScene(word);
        if (spec) {
          tier = 'semantic-scene';
        }
      }
    }

    countsByTier[tier] += 1;

    if (spec) {
      const safeId = word.id.replace(/[^a-zA-Z0-9_-]/g, '');
      const filename = `${safeId}.svg`;
      const fullPath = path.join(OUT_DIR, filename);
      const buf = Buffer.from(spec.svg, 'utf8');
      fs.writeFileSync(fullPath, buf);
      const gz = zlib.gzipSync(buf).length;
      totalBytes += buf.length;
      totalGzipBytes += gz;
      if (buf.length > maxBytes) maxBytes = buf.length;

      entries.push({
        wordId: word.id,
        devanagari: word.devanagari,
        english: word.english,
        category: word.category,
        status: 'animated',
        tier,
        assetPath: `/assets/vocab-animations/${filename}`,
        motionSummary: spec.motionSummary,
        sizeBytes: buf.length,
        gzipBytes: gz,
      });
    } else {
      entries.push({
        wordId: word.id,
        devanagari: word.devanagari,
        english: word.english,
        category: word.category,
        status: 'static-fallback',
        tier: 'static-fallback',
        assetPath: null,
        motionSummary: 'Static visual preferred for this abstract or sub-part concept',
        sizeBytes: 0,
        gzipBytes: 0,
      });
    }
  }

  const animatedCount = entries.filter((e) => e.status === 'animated').length;
  const staticCount = entries.length - animatedCount;
  const avgBytes = animatedCount > 0 ? Math.round(totalBytes / animatedCount) : 0;
  const avgGzipBytes = animatedCount > 0 ? Math.round(totalGzipBytes / animatedCount) : 0;

  // Generate strongly-typed compact TypeScript manifest indexed by exact wordId
  const manifestCode = `/* eslint-disable */
// AUTO-GENERATED by scripts/generateVocabAnimations.ts — DO NOT HAND-EDIT
// Explicit Content-ID-keyed Vocabulary Animation Manifest for ShabdaFun.

import type { WordCategory } from './sanskritData';

export type VocabAnimationTier = 'bespoke-hero' | 'concept-visual' | 'semantic-scene' | 'static-fallback';

export interface VocabAnimationEntry {
  wordId: string;
  devanagari: string;
  english: string;
  category: WordCategory;
  status: 'animated' | 'static-fallback';
  tier: VocabAnimationTier;
  assetPath: string | null;
  motionSummary: string;
  sizeBytes: number;
  gzipBytes: number;
}

export const VOCAB_ANIMATION_STATS = {
  totalWords: ${entries.length},
  animatedCount: ${animatedCount},
  staticFallbackCount: ${staticCount},
  bespokeHeroCount: ${countsByTier['bespoke-hero']},
  conceptVisualCount: ${countsByTier['concept-visual']},
  semanticSceneCount: ${countsByTier['semantic-scene']},
  totalBytes: ${totalBytes},
  totalGzipBytes: ${totalGzipBytes},
  averageBytes: ${avgBytes},
  averageGzipBytes: ${avgGzipBytes},
  maxBytes: ${maxBytes},
} as const;

export const VOCAB_ANIMATION_MANIFEST: readonly VocabAnimationEntry[] = ${JSON.stringify(entries, null, 0)} as const;

const MANIFEST_BY_ID = new Map<string, VocabAnimationEntry>(
  VOCAB_ANIMATION_MANIFEST.map((entry) => [entry.wordId, entry]),
);

/**
 * Looks up a verified vocabulary animation strictly by Content ID (and optional Devanagari check).
 * Never returns an unrelated animation if missing or mismatched.
 */
export function getVocabAnimationForWord(
  wordId: string | undefined,
  devanagari?: string,
): VocabAnimationEntry | null {
  if (!wordId) return null;
  const entry = MANIFEST_BY_ID.get(wordId);
  if (!entry || entry.status !== 'animated' || !entry.assetPath) return null;
  if (devanagari && entry.devanagari !== devanagari) return null;
  return entry;
}

export function getVocabAnimationEntry(wordId: string | undefined): VocabAnimationEntry | null {
  if (!wordId) return null;
  return MANIFEST_BY_ID.get(wordId) ?? null;
}
`;

  fs.writeFileSync(MANIFEST_PATH, manifestCode, 'utf8');

  console.log('=== VOCABULARY ANIMATION GENERATION COMPLETE ===');
  console.log(`Total words audited : ${entries.length}`);
  console.log(`Animated words      : ${animatedCount} (${((animatedCount / entries.length) * 100).toFixed(1)}%)`);
  console.log(`  - Bespoke Hero    : ${countsByTier['bespoke-hero']}`);
  console.log(`  - Concept Visual  : ${countsByTier['concept-visual']}`);
  console.log(`  - Semantic Scene  : ${countsByTier['semantic-scene']}`);
  console.log(`Static Fallback     : ${staticCount}`);
  console.log(`Total disk size     : ${(totalBytes / 1024).toFixed(1)} KB uncompressed | ${(totalGzipBytes / 1024).toFixed(1)} KB gzipped`);
  console.log(`Average per anim    : ${avgBytes} B uncompressed | ${avgGzipBytes} B gzipped`);
  console.log(`Max single anim     : ${maxBytes} B`);
  console.log(`Est. 20-word session: ${((avgGzipBytes * 20) / 1024).toFixed(1)} KB gzipped (cached thereafter!)`);
}

main();
