export interface VisualSceneSpec {
  svg: string;
  motionSummary: string;
}

export function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Wraps a crisp 240×240 vector scene with accessible metadata and reduced-motion support.
 * Uses pure GPU-friendly CSS transform/opacity animations with zero raster or emoji text fallbacks.
 */
export function wrapSceneSvg(
  bg: string,
  css: string,
  body: string,
  title: string,
  bgBottom?: string,
): string {
  const minCss = css.replace(/\s+/g, ' ').trim();
  const minBody = body.replace(/\n\s+/g, '').trim();
  const gradId = 'bgG';
  const bgFill = bgBottom
    ? `<defs><linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${bg}"/><stop offset="100%" stop-color="${bgBottom}"/></linearGradient></defs><rect x="4" y="4" width="232" height="232" rx="36" fill="url(#${gradId})"/>`
    : `<rect x="4" y="4" width="232" height="232" rx="36" fill="${bg}"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" role="img" aria-label="${escapeXml(title)}" data-vector-scene="true"><style>@media(prefers-reduced-motion:reduce){*{animation:none!important}}${minCss}</style>${bgFill}<clipPath id="cp"><rect x="4" y="4" width="232" height="232" rx="36"/></clipPath><g clip-path="url(#cp)">${minBody}</g></svg>`;
}

/** Standard gentle animations reusable across vector scenes */
export const CSS_FLOAT =
  '.fl{transform-box:fill-box;transform-origin:center;animation:flt 2.8s ease-in-out infinite}@keyframes flt{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}';

export const CSS_SWAY =
  '.sw{transform-box:fill-box;transform-origin:50% 90%;animation:swy 3s ease-in-out infinite}@keyframes swy{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(4deg)}}';

export const CSS_ROCK =
  '.rk{transform-box:fill-box;transform-origin:center;animation:rck 2.6s ease-in-out infinite}@keyframes rck{0%,100%{transform:rotate(-5deg) translateY(0)}50%{transform:rotate(5deg) translateY(-3px)}}';

export const CSS_PULSE =
  '.pl{transform-box:fill-box;transform-origin:center;animation:pls 2.4s ease-in-out infinite}@keyframes pls{0%,100%{transform:scale(.96)}50%{transform:scale(1.06)}}';

export const CSS_RIPPLE =
  '.rp{animation:rpl 2.8s ease-in-out infinite}.rp2{animation:rpl 2.8s ease-in-out .9s infinite}@keyframes rpl{0%,100%{transform:translateX(-5px);opacity:.55}50%{transform:translateX(5px);opacity:1}}';

export const CSS_SPIN =
  '.sp{transform-box:fill-box;transform-origin:center;animation:spn 4.5s linear infinite}@keyframes spn{from{transform:rotate(0)}to{transform:rotate(360deg)}}';

export const CSS_GLIDE =
  '.gl{animation:gld 2.6s ease-in-out infinite}@keyframes gld{0%,100%{transform:translateX(-7px)}50%{transform:translateX(7px)}}';

export const CSS_STEAM =
  '.st{animation:stm 2.4s ease-out infinite}.st2{animation:stm 2.4s ease-out .8s infinite}@keyframes stm{0%{opacity:0;transform:translateY(6px)}40%{opacity:.8}100%{opacity:0;transform:translateY(-14px)}}';

export const CSS_FLICKER =
  '.fk{transform-box:fill-box;transform-origin:50% 85%;animation:flk 1.5s ease-in-out infinite}@keyframes flk{0%,100%{transform:scaleY(.93) rotate(-3deg)}50%{transform:scaleY(1.09) rotate(3deg)}}';

export const CSS_SPARKLE =
  '.sk{transform-box:fill-box;transform-origin:center;animation:spk 2s ease-in-out infinite}.sk2{transform-box:fill-box;transform-origin:center;animation:spk 2s ease-in-out .7s infinite}@keyframes spk{0%,100%{opacity:.25;transform:scale(.6)}50%{opacity:1;transform:scale(1.25)}}';

/** Renders a 4-point sparkle star at (cx, cy) */
export function sparkle(cx: number, cy: number, r = 7, fill = '#FBBF24', cls = 'sk'): string {
  return `<path class="${cls}" d="M${cx} ${cy - r} Q${cx} ${cy} ${cx + r} ${cy} Q${cx} ${cy} ${cx} ${cy + r} Q${cx} ${cy} ${cx - r} ${cy} Q${cx} ${cy} ${cx} ${cy - r} Z" fill="${fill}"/>`;
}

/** Renders a friendly animated character base (head + torso + arms) for People & Professions */
export function renderCharacterBase(opts: {
  skin?: string;
  hair?: string;
  shirt: string;
  shirtAccent?: string;
  female?: boolean;
  elder?: boolean;
  headgear?: string;
  propSvg?: string;
  glasses?: boolean;
  moustache?: boolean;
  beard?: boolean;
  smile?: 'happy' | 'calm' | 'solemn';
  animClass?: string;
}): string {
  const skin = opts.skin ?? '#F1C27D';
  const hair = opts.elder ? '#CBD5E1' : (opts.hair ?? '#1E293B');
  const accent = opts.shirtAccent ?? opts.shirt;
  const cls = opts.animClass ?? 'fl';

  const hairBack = opts.female
    ? `<ellipse cx="120" cy="94" rx="34" ry="34" fill="${hair}"/><circle cx="148" cy="108" r="11" fill="${hair}"/><circle cx="148" cy="108" r="4" fill="#F43F5E"/>`
    : `<path d="M90 88 C90 62 150 62 150 88 C142 74 98 74 90 88 Z" fill="${hair}"/>`;

  const mouth =
    opts.smile === 'solemn'
      ? `<line x1="112" y1="106" x2="128" y2="106" stroke="#78350F" stroke-width="2.5" stroke-linecap="round"/>`
      : `<path d="M111 104 Q120 113 129 104" stroke="#78350F" stroke-width="2.6" stroke-linecap="round" fill="none"/>`;

  const bindi = opts.female ? `<circle cx="120" cy="83" r="2.6" fill="#E11D48"/>` : '';
  const glasses = opts.glasses
    ? `<circle cx="109" cy="92" r="7" fill="none" stroke="#334155" stroke-width="2.2"/><circle cx="131" cy="92" r="7" fill="none" stroke="#334155" stroke-width="2.2"/><line x1="116" y1="92" x2="124" y2="92" stroke="#334155" stroke-width="2.2"/>`
    : '';
  const moustache = opts.moustache
    ? `<path d="M108 103 Q114 98 120 101 Q126 98 132 103" stroke="${hair}" stroke-width="3.2" stroke-linecap="round" fill="none"/>`
    : '';
  const beard = opts.beard
    ? `<path d="M96 98 C96 122 144 122 144 98 C136 112 104 112 96 98 Z" fill="${hair}" opacity=".9"/>`
    : '';

  return `
    <ellipse cx="120" cy="210" rx="60" ry="11" fill="#0F172A" opacity=".08"/>
    <g class="${cls}">
      ${hairBack}
      <path d="M74 202 C76 154 92 134 120 134 C148 134 164 154 166 202 Z" fill="${opts.shirt}"/>
      <path d="M104 136 L120 162 L136 136 Z" fill="${accent}" opacity=".85"/>
      <rect x="111" y="116" width="18" height="22" rx="8" fill="${skin}"/>
      <circle cx="91" cy="94" r="6" fill="${skin}"/><circle cx="149" cy="94" r="6" fill="${skin}"/>
      <circle cx="120" cy="92" r="28" fill="${skin}"/>
      <path d="M92 84 C98 66 142 66 148 84 C138 76 102 76 92 84 Z" fill="${hair}"/>
      <circle cx="109" cy="92" r="3" fill="#0F172A"/><circle cx="131" cy="92" r="3" fill="#0F172A"/>
      <circle cx="110" cy="91" r="1" fill="#FFF"/><circle cx="132" cy="91" r="1" fill="#FFF"/>
      ${bindi}${glasses}${beard}${moustache}${mouth}
      ${opts.headgear ?? ''}
      ${opts.propSvg ?? ''}
    </g>
  `;
}
