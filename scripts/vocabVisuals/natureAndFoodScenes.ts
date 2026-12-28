import type { SanskritWord } from '../../src/data/sanskritData.ts';
import {
  CSS_FLOAT,
  CSS_GLIDE,
  CSS_PULSE,
  CSS_RIPPLE,
  CSS_ROCK,
  CSS_SPARKLE,
  CSS_SPIN,
  CSS_STEAM,
  CSS_SWAY,
  sparkle,
  wrapSceneSvg,
  type VisualSceneSpec,
} from './svgHelpers.ts';

/**
 * Hand-crafted animated vector scenes for EVERY Plants & Nature (86) and Food & Fruits (47) vocabulary word.
 * Zero emoji-text substitutes — e.g. सरोवरम् (Lake) renders a wide sunlit lake with banks, hills & gentle ripples.
 */
export function buildNatureOrFoodScene(word: SanskritWord): VisualSceneSpec | null {
  const id = word.id;
  const title = `${word.devanagari} — ${word.english}`;

  // =========================================================================
  // 1. WATER BODIES & LANDFORMS (सरोवरम् Lake, तडागः Pond, जलपातः Waterfall, etc.)
  // =========================================================================

  // सरोवरम् (Lake) — Large scenic blue lake with surrounding green banks, distant hills, lotus & gentle ripples!
  if (id === 'cpk-788') {
    return {
      motionSummary: 'Wide serene lake surrounded by lush green banks and hills with gently shimmering water ripples',
      svg: wrapSceneSvg(
        '#BAE6FD',
        `${CSS_RIPPLE}.bt{animation:bt 4.2s ease-in-out infinite}.cl{animation:cl 6s ease-in-out infinite}@keyframes bt{0%,100%{transform:translateX(-4px) rotate(-2deg)}50%{transform:translateX(5px) rotate(2deg)}}@keyframes cl{0%,100%{transform:translateX(-6px)}50%{transform:translateX(6px)}}`,
        `
        <circle cx="188" cy="48" r="20" fill="#FDE047"/>
        <g class="cl"><ellipse cx="72" cy="46" rx="24" ry="11" fill="#FFF" opacity=".9"/><ellipse cx="88" cy="42" rx="16" ry="9" fill="#FFF" opacity=".95"/></g>
        <path d="M4 122 Q58 64 118 112 Q172 68 236 118 L236 132 L4 132 Z" fill="#16A34A" opacity=".55"/>
        <path d="M4 128 Q62 88 128 118 Q186 92 236 124 L236 236 L4 236 Z" fill="#22C55E"/>
        <ellipse cx="120" cy="164" rx="102" ry="44" fill="#0EA5E9" stroke="#38BDF8" stroke-width="4"/>
        <ellipse cx="120" cy="162" rx="86" ry="33" fill="#38BDF8" opacity=".45"/>
        <path class="rp" d="M62 154 Q88 148 114 154 T166 154" stroke="#E0F2FE" stroke-width="3.5" stroke-linecap="round" fill="none"/>
        <path class="rp2" d="M78 174 Q108 168 138 174 T182 174" stroke="#BAE6FD" stroke-width="3" stroke-linecap="round" fill="none"/>
        <path class="rp" d="M94 190 Q120 185 148 190" stroke="#E0F2FE" stroke-width="2.5" stroke-linecap="round" fill="none"/>
        <g class="bt">
          <ellipse cx="164" cy="162" rx="13" ry="5.5" fill="#15803D"/>
          <path d="M164 152 C158 156 158 162 164 162 C170 162 170 156 164 152 Z" fill="#F472B6"/>
          <path d="M158 155 C154 159 156 162 162 162" stroke="#EC4899" stroke-width="2.5" fill="none" stroke-linecap="round"/>
          <path d="M170 155 C174 159 172 162 166 162" stroke="#EC4899" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        </g>
        <path d="M22 146 L26 122 M28 148 L36 126 M206 146 L212 124 M214 148 L220 128" stroke="#15803D" stroke-width="3" stroke-linecap="round"/>
        `,
        title,
        '#E0F2FE',
      ),
    };
  }

  // तडागः (Pond/Tank) — Traditional stepped stone village pond with calm turquoise water & lilies
  if (id === 'cpk-789') {
    return {
      motionSummary: 'Traditional stepped village pond with calm turquoise water and gently rippling surface',
      svg: wrapSceneSvg(
        '#DCFCE7',
        `${CSS_RIPPLE}`,
        `
        <rect x="20" y="56" width="200" height="148" rx="22" fill="#D6D3D1" stroke="#78716C" stroke-width="3"/>
        <rect x="34" y="70" width="172" height="120" rx="16" fill="#A8A29E" stroke="#78716C" stroke-width="2"/>
        <rect x="48" y="84" width="144" height="92" rx="12" fill="#06B6D4"/>
        <path class="rp" d="M68 112 Q94 106 120 112 T172 112" stroke="#CFFAFE" stroke-width="3.5" stroke-linecap="round" fill="none"/>
        <path class="rp2" d="M76 144 Q106 138 136 144 T168 144" stroke="#A5F3FC" stroke-width="3" stroke-linecap="round" fill="none"/>
        <ellipse cx="84" cy="128" rx="11" ry="5" fill="#16A34A"/><circle cx="84" cy="125" r="4" fill="#F472B6"/>
        <ellipse cx="156" cy="154" rx="10" ry="4.5" fill="#16A34A"/>
        <line x1="94" y1="56" x2="94" y2="84" stroke="#78716C" stroke-width="2"/><line x1="146" y1="56" x2="146" y2="84" stroke="#78716C" stroke-width="2"/>
        <line x1="94" y1="65" x2="146" y2="65" stroke="#78716C" stroke-width="2"/><line x1="94" y1="74" x2="146" y2="74" stroke="#78716C" stroke-width="2"/>
        `,
        title,
      ),
    };
  }

  // कुल्या (Canal) — Straight clear irrigation canal flowing smoothly between green farm banks
  if (id === 'cpk-790') {
    return {
      motionSummary: 'Clear irrigation canal flowing steadily between lush green agricultural banks',
      svg: wrapSceneSvg(
        '#E0F2FE',
        `.flw{animation:fw 1.8s linear infinite}@keyframes fw{0%{stroke-dashoffset:0}100%{stroke-dashoffset:-36}}`,
        `
        <rect x="4" y="88" width="232" height="148" fill="#4ADE80"/>
        <polygon points="94,88 146,88 188,236 52,236" fill="#0284C7"/>
        <polygon points="98,88 142,88 176,236 64,236" fill="#38BDF8"/>
        <path class="flw" d="M120 96 L120 228" stroke="#E0F2FE" stroke-width="4" stroke-dasharray="12 12" stroke-linecap="round"/>
        <path class="flw" d="M104 114 L92 224 M136 114 L148 224" stroke="#BAE6FD" stroke-width="3" stroke-dasharray="10 14" stroke-linecap="round"/>
        <line x1="94" y1="88" x2="52" y2="236" stroke="#D97706" stroke-width="5"/>
        <line x1="146" y1="88" x2="188" y2="236" stroke="#D97706" stroke-width="5"/>
        <circle cx="44" cy="116" r="16" fill="#16A34A"/><rect x="41" y="130" width="6" height="16" fill="#78350F"/>
        <circle cx="196" cy="112" r="16" fill="#16A34A"/><rect x="193" y="126" width="6" height="16" fill="#78350F"/>
        `,
        title,
      ),
    };
  }

  // आवर्तः (Whirlpool) — Swirling spiral water vortex spinning smoothly
  if (id === 'cpk-791') {
    return {
      motionSummary: 'Swirling blue water whirlpool rotating smoothly in spiral rings',
      svg: wrapSceneSvg(
        '#E0F2FE',
        `${CSS_SPIN}`,
        `
        <circle cx="120" cy="120" r="88" fill="#0284C7"/>
        <g class="sp">
          <path d="M120 46 A74 74 0 1 1 54 152" fill="none" stroke="#7DD3FC" stroke-width="9" stroke-linecap="round"/>
          <path d="M120 68 A52 52 0 1 1 74 144" fill="none" stroke="#BAE6FD" stroke-width="7.5" stroke-linecap="round"/>
          <path d="M120 90 A30 30 0 1 1 94 134" fill="none" stroke="#E0F2FE" stroke-width="6" stroke-linecap="round"/>
          <circle cx="120" cy="120" r="12" fill="#0369A1"/>
        </g>
        `,
        title,
      ),
    };
  }

  // जलबन्धः (Dam) — Arched concrete dam wall holding a blue reservoir with rushing spillway water
  if (id === 'cpk-793') {
    return {
      motionSummary: 'Mighty concrete dam holding back a blue reservoir with rushing white spillway water',
      svg: wrapSceneSvg(
        '#E0F2FE',
        `.spw{animation:spw 1.2s linear infinite}@keyframes spw{0%{stroke-dashoffset:0}100%{stroke-dashoffset:-28}}`,
        `
        <path d="M4 114 L54 64 L96 106 L176 62 L236 112 L236 144 L4 144 Z" fill="#22C55E"/>
        <rect x="38" y="96" width="164" height="28" fill="#0284C7"/>
        <polygon points="24,116 216,116 202,196 38,196" fill="#94A3B8" stroke="#475569" stroke-width="3"/>
        <rect x="64" y="116" width="26" height="22" fill="#334155"/><rect x="107" y="116" width="26" height="22" fill="#334155"/><rect x="150" y="116" width="26" height="22" fill="#334155"/>
        <path class="spw" d="M77 132 L72 198 M120 132 L120 198 M163 132 L168 198" stroke="#E0F2FE" stroke-width="11" stroke-dasharray="14 8" stroke-linecap="round"/>
        <rect x="4" y="192" width="232" height="44" fill="#0EA5E9"/>
        <ellipse cx="74" cy="196" rx="18" ry="7" fill="#FFF" opacity=".8"/><ellipse cx="120" cy="198" rx="22" ry="8" fill="#FFF" opacity=".85"/><ellipse cx="166" cy="196" rx="18" ry="7" fill="#FFF" opacity=".8"/>
        `,
        title,
      ),
    };
  }

  // जलपातः (Waterfall) — Cascading blue-white waterfall plunging off rocky cliff into misty pool
  if (id === 'cpk-794') {
    return {
      motionSummary: 'Tall waterfall cascading down a mossy cliff into a sparkling misty pool below',
      svg: wrapSceneSvg(
        '#DBEAFE',
        `.wf{animation:wf 1.1s linear infinite}.ms{animation:ms 2.2s ease-in-out infinite}@keyframes wf{0%{stroke-dashoffset:0}100%{stroke-dashoffset:-30}}@keyframes ms{0%,100%{transform:scale(.94);opacity:.7}50%{transform:scale(1.08);opacity:1}}`,
        `
        <path d="M4 76 L92 76 L104 186 L4 186 Z" fill="#64748B"/>
        <path d="M148 76 L236 76 L236 186 L136 186 Z" fill="#64748B"/>
        <path d="M4 62 Q48 48 92 66 L92 80 L4 80 Z" fill="#16A34A"/>
        <path d="M148 66 Q192 48 236 62 L236 80 L148 80 Z" fill="#16A34A"/>
        <rect x="90" y="72" width="60" height="122" fill="#38BDF8"/>
        <path class="wf" d="M104 74 L104 190 M120 74 L120 190 M136 74 L136 190" stroke="#F0F9FF" stroke-width="7" stroke-dasharray="16 14" stroke-linecap="round"/>
        <rect x="4" y="182" width="232" height="54" fill="#0284C7"/>
        <g class="ms" style="transform-origin:120px 186px"><ellipse cx="98" cy="186" rx="22" ry="11" fill="#FFF" opacity=".82"/><ellipse cx="122" cy="188" rx="28" ry="12" fill="#FFF" opacity=".9"/><ellipse cx="144" cy="186" rx="20" ry="10" fill="#FFF" opacity=".8"/></g>
        `,
        title,
      ),
    };
  }

  // समुद्रः (Sea/Ocean) — Wide sunlit ocean with layered rolling waves
  if (id === 'cpk-775') {
    return {
      motionSummary: 'Vast sunlit ocean with layered blue waves rolling smoothly beneath the horizon',
      svg: wrapSceneSvg(
        '#BAE6FD',
        `${CSS_RIPPLE}`,
        `
        <circle cx="120" cy="86" r="28" fill="#FDE047"/>
        <rect x="4" y="106" width="232" height="130" fill="#0284C7"/>
        <path class="rp" d="M-10 132 Q30 116 70 132 T150 132 T230 132 T310 132 L310 236 L-10 236 Z" fill="#0EA5E9"/>
        <path class="rp2" d="M-10 166 Q30 150 70 166 T150 166 T230 166 T310 166 L310 236 L-10 236 Z" fill="#0369A1"/>
        <path class="rp" d="M-10 198 Q30 184 70 198 T150 198 T230 198 T310 198 L310 236 L-10 236 Z" fill="#075985"/>
        <path d="M58 58 Q66 52 74 58 Q82 52 90 58" stroke="#0369A1" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        <path d="M156 50 Q162 45 168 50 Q174 45 180 50" stroke="#0369A1" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        `,
        title,
        '#FEF3C7',
      ),
    };
  }

  // तरङ्गः (Wave) — Curling turquoise ocean wave crest with white seafoam
  if (id === 'cpk-776') {
    return {
      motionSummary: 'Curling ocean wave cresting forward with sparkling white seafoam',
      svg: wrapSceneSvg(
        '#E0F2FE',
        `${CSS_GLIDE}`,
        `
        <rect x="4" y="176" width="232" height="60" fill="#0369A1"/>
        <g class="gl">
          <path d="M16 184 C52 178 86 144 98 102 C108 66 154 62 162 94 C168 118 142 132 130 114 C126 108 134 100 140 104 C132 92 114 98 114 122 C114 156 156 178 222 184 Z" fill="#0284C7"/>
          <path d="M100 102 C110 72 152 68 158 94" stroke="#E0F2FE" stroke-width="8" stroke-linecap="round" fill="none"/>
          <circle cx="164" cy="84" r="6" fill="#FFF"/><circle cx="176" cy="96" r="4" fill="#FFF"/><circle cx="152" cy="72" r="4.5" fill="#FFF"/>
        </g>
        `,
        title,
      ),
    };
  }

  // वेला (Shore/Beach) — Golden sandy beach meeting gentle turquoise waves and leaning palm
  if (id === 'cpk-777') {
    return {
      motionSummary: 'Golden sandy shore with gentle turquoise ocean waves lapping onto the beach',
      svg: wrapSceneSvg(
        '#BAE6FD',
        `${CSS_RIPPLE}`,
        `
        <circle cx="182" cy="52" r="20" fill="#FDE047"/>
        <rect x="4" y="102" width="232" height="72" fill="#0EA5E9"/>
        <path class="rp" d="M4 158 Q74 140 140 160 T236 152 L236 184 L4 184 Z" fill="#E0F2FE"/>
        <path d="M4 166 Q84 148 164 172 L236 168 L236 236 L4 236 Z" fill="#FCD34D"/>
        <path d="M52 178 Q42 126 62 84" stroke="#92400E" stroke-width="10" stroke-linecap="round" fill="none"/>
        <path d="M62 84 Q34 72 20 92 M62 84 Q42 60 28 66 M62 84 Q88 64 106 82 M62 84 Q94 84 104 104" stroke="#16A34A" stroke-width="9" stroke-linecap="round" fill="none"/>
        `,
        title,
      ),
    };
  }

  // मरुभूमिः (Desert) — Rolling golden sand dunes under a warm desert sun with cactus
  if (id === 'cpk-778') {
    return {
      motionSummary: 'Sunlit golden desert sand dunes shimmering warmly beneath the desert sky',
      svg: wrapSceneSvg(
        '#FEF3C7',
        `${CSS_PULSE}`,
        `
        <circle class="pl" cx="178" cy="58" r="24" fill="#F97316"/>
        <path d="M4 156 Q68 106 138 148 Q188 122 236 150 L236 236 L4 236 Z" fill="#F59E0B"/>
        <path d="M4 178 Q84 144 164 184 Q202 170 236 184 L236 236 L4 236 Z" fill="#FBBF24"/>
        <rect x="52" y="128" width="12" height="44" rx="6" fill="#15803D"/>
        <path d="M52 146 L40 146 L40 134 M64 142 L74 142 L74 132" stroke="#15803D" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        `,
        title,
        '#FDE68A',
      ),
    };
  }

  // अरण्यम् (Forest) — Layered lush multi-tree forest swaying in the breeze
  if (id === 'cpk-779') {
    return {
      motionSummary: 'Dense sunlit forest of layered leafy trees swaying softly in the breeze',
      svg: wrapSceneSvg(
        '#DCFCE7',
        `${CSS_SWAY}`,
        `
        <rect x="4" y="182" width="232" height="54" fill="#86EFAC"/>
        <g class="sw">
          <rect x="46" y="138" width="14" height="52" fill="#78350F"/><circle cx="53" cy="112" r="34" fill="#15803D"/>
          <rect x="176" y="138" width="14" height="52" fill="#78350F"/><circle cx="183" cy="114" r="34" fill="#15803D"/>
          <rect x="111" y="124" width="18" height="68" fill="#92400E"/><circle cx="120" cy="96" r="44" fill="#16A34A"/><circle cx="96" cy="112" r="26" fill="#22C55E"/><circle cx="144" cy="112" r="26" fill="#22C55E"/>
        </g>
        `,
        title,
      ),
    };
  }

  // अग्निपर्वतः (Volcano) — Dramatic volcano with glowing lava plume & rising smoke
  if (id === 'cpk-780') {
    return {
      motionSummary: 'Volcano erupting with glowing molten lava and rising volcanic smoke puffs',
      svg: wrapSceneSvg(
        '#FFEDD5',
        `${CSS_STEAM}`,
        `
        <g class="st"><circle cx="106" cy="56" r="18" fill="#94A3B8" opacity=".7"/><circle cx="132" cy="48" r="22" fill="#64748B" opacity=".65"/></g>
        <g class="st2"><circle cx="120" cy="70" r="16" fill="#CBD5E1" opacity=".75"/></g>
        <polygon points="34,206 96,94 144,94 206,206" fill="#57534E"/>
        <path d="M96 94 Q120 112 144 94 L138 134 Q128 118 120 144 Q112 118 102 132 Z" fill="#EA580C"/>
        <path d="M108 94 Q120 56 132 94" fill="#F97316"/>
        <circle cx="102" cy="70" r="4.5" fill="#F59E0B"/><circle cx="138" cy="66" r="4" fill="#EF4444"/>
        `,
        title,
      ),
    };
  }

  // शिखरम् (Peak) — Snow-capped high mountain summit gleaming in the sky
  if (id === 'cpk-782') {
    return {
      motionSummary: 'Tall snow-capped mountain peak gleaming brightly under drifting summit clouds',
      svg: wrapSceneSvg(
        '#E0F2FE',
        `${CSS_SPARKLE}`,
        `
        <polygon points="22,208 120,44 218,208" fill="#475569"/>
        <polygon points="120,44 168,208 218,208" fill="#334155"/>
        <polygon points="120,44 86,102 106,92 120,108 134,92 154,102" fill="#F8FAFC"/>
        ${sparkle(120, 34, 10, '#F59E0B', 'sk')}
        `,
        title,
      ),
    };
  }

  // गुहा (Cave) — Natural rocky hillside with arched dark cave entrance
  if (id === 'cpk-783') {
    return {
      motionSummary: 'Rocky hillside cave entrance with warm glowing lanterns illuminating the opening',
      svg: wrapSceneSvg(
        '#FEF3C7',
        `${CSS_PULSE}`,
        `
        <rect x="4" y="178" width="232" height="58" fill="#86EFAC"/>
        <path d="M24 188 C28 92 72 52 120 52 C168 52 212 92 216 188 Z" fill="#78716C" stroke="#57534E" stroke-width="4"/>
        <path d="M74 188 C74 122 92 102 120 102 C148 102 166 122 166 188 Z" fill="#1C1917"/>
        <ellipse class="pl" cx="120" cy="170" rx="22" ry="8" fill="#F59E0B" opacity=".35"/>
        <path d="M58 92 Q78 82 94 94 M148 84 Q170 76 188 92" stroke="#A8A29E" stroke-width="3" fill="none" stroke-linecap="round"/>
        `,
        title,
      ),
    };
  }

  // सुरङ्गा (Tunnel) — Arched hillside tunnel with road passing through
  if (id === 'cpk-784') {
    return {
      motionSummary: 'Arched mountain tunnel with a clear paved road leading inside',
      svg: wrapSceneSvg(
        '#E0F2FE',
        `${CSS_PULSE}`,
        `
        <path d="M4 174 Q64 62 120 58 Q176 62 236 174 L236 236 L4 236 Z" fill="#22C55E"/>
        <path d="M62 174 C62 106 86 88 120 88 C154 88 178 106 178 174 Z" fill="#94A3B8" stroke="#475569" stroke-width="5"/>
        <path d="M76 174 C76 118 94 102 120 102 C146 102 164 118 164 174 Z" fill="#1E293B"/>
        <polygon points="76,174 164,174 198,236 42,236" fill="#475569"/>
        <line x1="120" y1="176" x2="120" y2="232" stroke="#FACC15" stroke-width="5" stroke-dasharray="12 10"/>
        `,
        title,
      ),
    };
  }

  // शिला (Rock/Stone) — Solid faceted boulder resting firmly on grassy earth
  if (id === 'cpk-785') {
    return {
      motionSummary: 'Solid faceted granite rock resting firmly on natural ground with subtle sunlit highlight',
      svg: wrapSceneSvg(
        '#F1F5F9',
        `${CSS_PULSE}`,
        `
        <ellipse cx="120" cy="186" rx="80" ry="16" fill="#CBD5E1"/>
        <polygon class="pl" points="48,180 62,108 112,72 174,88 194,146 184,182" fill="#64748B" stroke="#475569" stroke-width="3" stroke-linejoin="round"/>
        <polygon points="62,108 112,72 138,118 82,138" fill="#94A3B8"/>
        <polygon points="112,72 174,88 138,118" fill="#CBD5E1" opacity=".7"/>
        `,
        title,
      ),
    };
  }

  // द्वीपः (Island) — Tropical sandy island with swaying palm tree surrounded by rippling ocean
  if (id === 'cpk-786') {
    return {
      motionSummary: 'Tropical island with a swaying palm tree surrounded by gently rippling ocean water',
      svg: wrapSceneSvg(
        '#BAE6FD',
        `${CSS_RIPPLE}${CSS_SWAY}`,
        `
        <rect x="4" y="138" width="232" height="98" fill="#0284C7"/>
        <path class="rp" d="M22 188 Q68 180 118 188 T216 188" stroke="#BAE6FD" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path class="rp2" d="M40 208 Q96 200 152 208 T206 208" stroke="#7DD3FC" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M52 162 Q120 116 188 162 Z" fill="#FBBF24" stroke="#D97706" stroke-width="2"/>
        <g class="sw">
          <path d="M122 142 Q112 104 128 70" stroke="#92400E" stroke-width="9" stroke-linecap="round" fill="none"/>
          <path d="M128 70 Q98 58 84 78 M128 70 Q106 46 92 52 M128 70 Q156 54 172 72 M128 70 Q156 76 166 94" stroke="#16A34A" stroke-width="8" stroke-linecap="round" fill="none"/>
        </g>
        `,
        title,
      ),
    };
  }

  // सेतुः (Bridge) — Arched stone bridge spanning gracefully over a flowing blue river
  if (id === 'cpk-792') {
    return {
      motionSummary: 'Graceful arched stone bridge spanning across a gently flowing blue river',
      svg: wrapSceneSvg(
        '#E0F2FE',
        `${CSS_RIPPLE}`,
        `
        <rect x="4" y="156" width="232" height="80" fill="#0EA5E9"/>
        <path class="rp" d="M24 184 Q72 178 120 184 T216 184" stroke="#E0F2FE" stroke-width="3.5" fill="none" stroke-linecap="round"/>
        <path class="rp2" d="M36 206 Q86 200 136 206 T204 206" stroke="#BAE6FD" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M12 122 Q120 96 228 122 L228 166 L192 166 C192 134 156 134 156 166 L138 166 C138 134 102 134 102 166 L84 166 C84 134 48 134 48 166 L12 166 Z" fill="#D97706" stroke="#92400E" stroke-width="3"/>
        <path d="M12 114 Q120 88 228 114" stroke="#78350F" stroke-width="5" fill="none" stroke-linecap="round"/>
        `,
        title,
      ),
    };
  }

  // बिन्दुः (Drop) — Single glistening crystal-blue water drop falling into ripples
  if (id === 'cpk-796') {
    return {
      motionSummary: 'Single glistening blue water drop gently falling above expanding concentric ripples',
      svg: wrapSceneSvg(
        '#E0F2FE',
        `${CSS_FLOAT}${CSS_PULSE}`,
        `
        <ellipse class="pl" cx="120" cy="192" rx="54" ry="12" fill="none" stroke="#0284C7" stroke-width="3" opacity=".55"/>
        <ellipse cx="120" cy="192" rx="30" ry="7" fill="none" stroke="#38BDF8" stroke-width="2.5"/>
        <g class="fl">
          <path d="M120 42 C154 90 166 116 166 136 C166 162 145 180 120 180 C95 180 74 162 74 136 C74 116 86 90 120 42 Z" fill="#0EA5E9" stroke="#0369A1" stroke-width="3"/>
          <ellipse cx="102" cy="126" rx="8" ry="18" transform="rotate(14 102 126)" fill="#FFF" opacity=".48"/>
        </g>
        `,
        title,
      ),
    };
  }

  // बुद्बुदः (Bubble) — Iridescent shimmering bubbles floating gracefully upward
  if (id === 'cpk-797') {
    return {
      motionSummary: 'Iridescent translucent soap bubbles floating gently upward with soft reflections',
      svg: wrapSceneSvg(
        '#ECFEFF',
        `${CSS_FLOAT}.b2{animation:flt 3.2s ease-in-out .6s infinite}`,
        `
        <g class="fl">
          <circle cx="116" cy="126" r="46" fill="#CFFAFE" fill-opacity=".65" stroke="#06B6D4" stroke-width="3"/>
          <path d="M90 108 A32 32 0 0 1 116 88" stroke="#FFF" stroke-width="6" stroke-linecap="round" fill="none"/>
          <circle cx="136" cy="144" r="6" fill="#F472B6" opacity=".45"/>
        </g>
        <g class="b2">
          <circle cx="174" cy="76" r="22" fill="#E0F2FE" fill-opacity=".7" stroke="#38BDF8" stroke-width="2.5"/>
          <circle cx="166" cy="68" r="5" fill="#FFF" opacity=".85"/>
          <circle cx="64" cy="176" r="18" fill="#E0F2FE" fill-opacity=".7" stroke="#38BDF8" stroke-width="2.5"/>
          <circle cx="58" cy="170" r="4" fill="#FFF" opacity=".85"/>
        </g>
        `,
        title,
      ),
    };
  }

  // फेनः (Foam) — Fluffy clustered white soap/sea foam lather pulsing gently
  if (id === 'cpk-798') {
    return {
      motionSummary: 'Fluffy cluster of glistening white foam bubbles gently expanding and settling',
      svg: wrapSceneSvg(
        '#DBEAFE',
        `${CSS_PULSE}`,
        `
        <rect x="4" y="164" width="232" height="72" fill="#38BDF8"/>
        <g class="pl">
          <circle cx="72" cy="156" r="30" fill="#FFF" stroke="#CBD5E1" stroke-width="2"/>
          <circle cx="118" cy="136" r="38" fill="#FFF" stroke="#CBD5E1" stroke-width="2"/>
          <circle cx="164" cy="154" r="32" fill="#FFF" stroke="#CBD5E1" stroke-width="2"/>
          <circle cx="92" cy="116" r="22" fill="#FFF" stroke="#E2E8F0" stroke-width="2"/>
          <circle cx="146" cy="118" r="24" fill="#FFF" stroke="#E2E8F0" stroke-width="2"/>
          <circle cx="120" cy="100" r="18" fill="#FFF" stroke="#E2E8F0" stroke-width="2"/>
          <circle cx="120" cy="156" r="30" fill="#FFF"/>
        </g>
        `,
        title,
      ),
    };
  }

  // ग्रामः (Village) — Warm Indian village scene with thatched huts, mango tree & winding path
  if (id === 'cpk-799') {
    return {
      motionSummary: 'Peaceful sunlit village with cozy thatched huts, leafy trees and a winding pathway',
      svg: wrapSceneSvg(
        '#FEF3C7',
        `${CSS_SWAY}`,
        `
        <circle cx="188" cy="48" r="20" fill="#FBBF24"/>
        <rect x="4" y="148" width="232" height="88" fill="#86EFAC"/>
        <path d="M126 168 Q110 198 134 236 L104 236 Q84 198 112 168 Z" fill="#FDE68A"/>
        <g class="sw"><rect x="34" y="114" width="10" height="44" fill="#78350F"/><circle cx="39" cy="96" r="24" fill="#16A34A"/></g>
        <rect x="64" y="132" width="54" height="38" rx="4" fill="#FEF9C3" stroke="#B45309" stroke-width="2.5"/>
        <polygon points="56,134 91,100 126,134" fill="#D97706" stroke="#92400E" stroke-width="2.5"/>
        <rect x="83" y="148" width="16" height="22" rx="2" fill="#78350F"/>
        <rect x="142" y="138" width="58" height="36" rx="4" fill="#FFEDD5" stroke="#B45309" stroke-width="2.5"/>
        <polygon points="134,140 171,108 208,140" fill="#EA580C" stroke="#9A3412" stroke-width="2.5"/>
        <rect x="163" y="152" width="16" height="22" rx="2" fill="#78350F"/>
        `,
        title,
      ),
    };
  }

  // नगरम् (City/Town) — Vibrant city skyline with multi-storey buildings & road
  if (id === 'cpk-800') {
    return {
      motionSummary: 'Lively city skyline with glowing multi-storey buildings and a sunlit boulevard',
      svg: wrapSceneSvg(
        '#DBEAFE',
        `${CSS_PULSE}`,
        `
        <rect x="4" y="182" width="232" height="54" fill="#64748B"/>
        <line x1="16" y1="208" x2="224" y2="208" stroke="#FACC15" stroke-width="4" stroke-dasharray="18 14"/>
        <rect x="26" y="102" width="44" height="82" rx="4" fill="#3B82F6"/>
        <rect x="76" y="64" width="52" height="120" rx="4" fill="#1D4ED8"/>
        <rect x="134" y="86" width="46" height="98" rx="4" fill="#0284C7"/>
        <rect x="184" y="116" width="34" height="68" rx="4" fill="#6366F1"/>
        <g class="pl" fill="#FEF08A">
          <rect x="36" y="114" width="8" height="10"/><rect x="52" y="114" width="8" height="10"/><rect x="36" y="134" width="8" height="10"/><rect x="52" y="134" width="8" height="10"/>
          <rect x="88" y="78" width="10" height="12"/><rect x="106" y="78" width="10" height="12"/><rect x="88" y="100" width="10" height="12"/><rect x="106" y="100" width="10" height="12"/><rect x="88" y="122" width="10" height="12"/><rect x="106" y="122" width="10" height="12"/>
          <rect x="144" y="98" width="10" height="12"/><rect x="160" y="98" width="10" height="12"/><rect x="144" y="120" width="10" height="12"/><rect x="160" y="120" width="10" height="12"/>
        </g>
        `,
        title,
      ),
    };
  }

  // दुर्गम् (Fort) — Majestic Indian sandstone fort with battlements, towers & waving saffron banner
  if (id === 'cpk-801') {
    return {
      motionSummary: 'Majestic sandstone fort with crenellated walls, towers and a gently waving banner',
      svg: wrapSceneSvg(
        '#FEF3C7',
        `${CSS_SWAY}`,
        `
        <rect x="4" y="182" width="232" height="54" fill="#BBF7D0"/>
        <g class="sw"><line x1="120" y1="42" x2="120" y2="88" stroke="#78350F" stroke-width="3.5"/><polygon points="120,44 156,55 120,66" fill="#F97316"/></g>
        <rect x="36" y="98" width="38" height="92" fill="#D97706" stroke="#92400E" stroke-width="2.5"/>
        <rect x="166" y="98" width="38" height="92" fill="#D97706" stroke="#92400E" stroke-width="2.5"/>
        <rect x="74" y="114" width="92" height="76" fill="#F59E0B" stroke="#92400E" stroke-width="2.5"/>
        <rect x="34" y="86" width="12" height="14" fill="#B45309"/><rect x="52" y="86" width="12" height="14" fill="#B45309"/><rect x="70" y="102" width="12" height="14" fill="#B45309"/><rect x="94" y="102" width="12" height="14" fill="#B45309"/><rect x="114" y="102" width="12" height="14" fill="#B45309"/><rect x="134" y="102" width="12" height="14" fill="#B45309"/><rect x="158" y="102" width="12" height="14" fill="#B45309"/><rect x="176" y="86" width="12" height="14" fill="#B45309"/><rect x="194" y="86" width="12" height="14" fill="#B45309"/>
        <path d="M98 190 L98 148 C98 134 142 134 142 148 L142 190 Z" fill="#78350F"/>
        `,
        title,
      ),
    };
  }

  // केदारः (Field) — Lush terraced farm field with neat green crop rows
  if (id === 'cpk-802') {
    return {
      motionSummary: 'Sunlit agricultural field with neat rows of green crops swaying softly',
      svg: wrapSceneSvg(
        '#E0F2FE',
        `${CSS_SWAY}`,
        `
        <circle cx="186" cy="50" r="20" fill="#FDE047"/>
        <rect x="4" y="110" width="232" height="126" fill="#84CC16"/>
        <path d="M4 134 L236 134 M4 162 L236 162 M4 192 L236 192" stroke="#65A30D" stroke-width="5"/>
        <g class="sw" stroke="#15803D" stroke-width="3.5" stroke-linecap="round">
          <path d="M40 130 L40 116 M74 130 L74 116 M108 130 L108 116 M142 130 L142 116 M176 130 L176 116 M206 130 L206 116"/>
          <path d="M32 158 L32 142 M68 158 L68 142 M104 158 L104 142 M140 158 L140 142 M176 158 L176 142 M210 158 L210 142"/>
          <path d="M44 188 L44 170 M84 188 L84 170 M124 188 L124 170 M164 188 L164 170 M204 188 L204 170"/>
        </g>
        `,
        title,
      ),
    };
  }

  // उद्यानम् (Garden/Park) — Sunny garden with shade tree, flowerbeds & wooden bench
  if (id === 'cpk-803') {
    return {
      motionSummary: 'Sunny garden park with a leafy shade tree, blooming flowers and a wooden bench',
      svg: wrapSceneSvg(
        '#DCFCE7',
        `${CSS_SWAY}`,
        `
        <rect x="4" y="160" width="232" height="76" fill="#86EFAC"/>
        <g class="sw"><rect x="52" y="106" width="14" height="62" fill="#78350F"/><circle cx="59" cy="86" r="34" fill="#16A34A"/></g>
        <rect x="108" y="138" width="90" height="12" rx="4" fill="#B45309"/>
        <rect x="104" y="156" width="98" height="10" rx="4" fill="#D97706"/>
        <rect x="116" y="150" width="8" height="30" fill="#78350F"/><rect x="182" y="150" width="8" height="30" fill="#78350F"/>
        <circle cx="48" cy="196" r="8" fill="#EC4899"/><circle cx="48" cy="196" r="3" fill="#FACC15"/>
        <circle cx="80" cy="202" r="8" fill="#F97316"/><circle cx="80" cy="202" r="3" fill="#FEF08A"/>
        <circle cx="176" cy="200" r="8" fill="#8B5CF6"/><circle cx="176" cy="200" r="3" fill="#FACC15"/>
        <circle cx="204" cy="194" r="8" fill="#EF4444"/><circle cx="204" cy="194" r="3" fill="#FACC15"/>
        `,
        title,
      ),
    };
  }

  // गर्तः (Pit/Ditch) — Clearly dug deep earthen pit in cross-section with soil rim
  if (id === 'cpk-804') {
    return {
      motionSummary: 'Deep earthen pit dug into grassy ground showing its recessed depth clearly',
      svg: wrapSceneSvg(
        '#FEF3C7',
        `${CSS_PULSE}`,
        `
        <rect x="4" y="114" width="232" height="122" fill="#B45309"/>
        <rect x="4" y="106" width="64" height="14" rx="4" fill="#16A34A"/>
        <rect x="172" y="106" width="64" height="14" rx="4" fill="#16A34A"/>
        <path d="M64 114 L84 196 L156 196 L176 114 Z" fill="#451A03"/>
        <ellipse cx="120" cy="114" rx="56" ry="14" fill="#78350F" stroke="#FDE68A" stroke-width="2"/>
        <path class="pl" d="M120 62 L120 144 M106 130 L120 146 L134 130" stroke="#EA580C" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        `,
        title,
      ),
    };
  }

  // =========================================================================
  // 2. SKY, ASTRONOMY, DIRECTIONS & WEATHER
  // =========================================================================

  if (id === 'akasha') {
    return {
      motionSummary: 'Open bright blue sky with soft drifting clouds and soaring distant birds',
      svg: wrapSceneSvg(
        '#38BDF8',
        `${CSS_GLIDE}`,
        `
        <g class="gl">
          <ellipse cx="76" cy="96" rx="34" ry="18" fill="#FFF"/><ellipse cx="102" cy="90" rx="24" ry="16" fill="#FFF"/>
          <ellipse cx="168" cy="144" rx="32" ry="16" fill="#FFF" opacity=".92"/><ellipse cx="190" cy="138" rx="20" ry="13" fill="#FFF"/>
        </g>
        <path d="M148 64 Q156 56 164 64 Q172 56 180 64" stroke="#0C4A6E" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M52 152 Q58 146 64 152 Q70 146 76 152" stroke="#0C4A6E" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        `,
        title,
        '#BAE6FD',
      ),
    };
  }

  if (id === 'cpk-757') {
    // सौरव्यूहः (Solar system)
    return {
      motionSummary: 'Planets orbiting steadily around a radiant glowing sun in the solar system',
      svg: wrapSceneSvg(
        '#0F172A',
        `.o1{transform-origin:120px 120px;animation:sp 5s linear infinite}.o2{transform-origin:120px 120px;animation:sp 8.5s linear infinite}@keyframes sp{from{transform:rotate(0)}to{transform:rotate(360deg)}}`,
        `
        <circle cx="120" cy="120" r="46" fill="none" stroke="#334155" stroke-width="1.8" stroke-dasharray="4 4"/>
        <circle cx="120" cy="120" r="78" fill="none" stroke="#334155" stroke-width="1.8" stroke-dasharray="4 4"/>
        <circle cx="120" cy="120" r="24" fill="#F59E0B"/><circle cx="120" cy="120" r="18" fill="#FDE047"/>
        <g class="o1"><circle cx="166" cy="120" r="9" fill="#38BDF8"/><circle cx="78" cy="100" r="6" fill="#F97316"/></g>
        <g class="o2"><circle cx="120" cy="42" r="11" fill="#A855F7"/><ellipse cx="120" cy="42" rx="18" ry="4" fill="none" stroke="#FDE047" stroke-width="2"/><circle cx="192" cy="150" r="8" fill="#22C55E"/></g>
        `,
        title,
        '#1E293B',
      ),
    };
  }

  if (id === 'cpk-760') {
    // नक्षत्रम् (Star / Constellation)
    return {
      motionSummary: 'Bright golden stars twinkling softly across a deep twilight sky',
      svg: wrapSceneSvg(
        '#1E1B4B',
        `${CSS_SPARKLE}`,
        `
        <polygon class="sk" points="120,52 134,94 178,96 144,122 156,164 120,140 84,164 96,122 62,96 106,94" fill="#FACC15" stroke="#FEF08A" stroke-width="2"/>
        ${sparkle(56, 66, 9, '#FEF08A', 'sk2')}
        ${sparkle(184, 62, 8, '#BAE6FD', 'sk')}
        ${sparkle(182, 176, 10, '#FDE047', 'sk2')}
        `,
        title,
        '#312E81',
      ),
    };
  }

  if (id === 'cpk-761') {
    // धूमकेतुः (Comet)
    return {
      motionSummary: 'Luminous comet streaking smoothly across the night sky with a glowing tail',
      svg: wrapSceneSvg(
        '#0F172A',
        `${CSS_FLOAT}`,
        `
        <circle cx="44" cy="66" r="2.5" fill="#FFF"/><circle cx="192" cy="172" r="2.5" fill="#FFF"/><circle cx="164" cy="48" r="2" fill="#BAE6FD"/>
        <g class="fl">
          <path d="M96 144 L204 54 L182 96 L212 88 L112 158 Z" fill="#38BDF8" opacity=".55"/>
          <path d="M96 144 L186 70 L108 156 Z" fill="#FEF08A" opacity=".85"/>
          <circle cx="94" cy="150" r="22" fill="#FDE047" stroke="#F59E0B" stroke-width="3"/>
        </g>
        `,
        title,
        '#1E293B',
      ),
    };
  }

  if (id === 'cpk-762') {
    // भूमिः (Earth)
    return {
      motionSummary: 'Blue-and-green planet Earth gently floating in space with lush continents',
      svg: wrapSceneSvg(
        '#0F172A',
        `${CSS_FLOAT}`,
        `
        <g class="fl">
          <circle cx="120" cy="120" r="74" fill="#0284C7" stroke="#38BDF8" stroke-width="3"/>
          <path d="M74 86 C94 74 114 82 118 102 C122 118 104 134 92 128 C76 120 62 100 74 86 Z" fill="#22C55E"/>
          <path d="M134 90 C156 84 180 102 178 128 C176 150 152 162 138 148 C126 136 120 96 134 90 Z" fill="#16A34A"/>
          <path d="M94 152 C110 148 128 160 124 176 C112 184 92 174 94 152 Z" fill="#4ADE80"/>
          <ellipse cx="98" cy="80" rx="22" ry="7" fill="#FFF" opacity=".45"/>
        </g>
        `,
        title,
      ),
    };
  }

  // Compass Directions: प्राची (East), प्रतीची (West), उदीची (North), अवाची (South)
  if (id === 'cpk-763' || id === 'cpk-764' || id === 'cpk-765' || id === 'cpk-766') {
    const dirMap: Record<string, { angle: number; label: string; name: string }> = {
      'cpk-765': { angle: 0, label: 'N', name: 'North' },
      'cpk-763': { angle: 90, label: 'E', name: 'East' },
      'cpk-766': { angle: 180, label: 'S', name: 'South' },
      'cpk-764': { angle: 270, label: 'W', name: 'West' },
    };
    const d = dirMap[id];
    return {
      motionSummary: `Animated compass rose clearly highlighting the ${d.name} direction`,
      svg: wrapSceneSvg(
        '#EFF6FF',
        `${CSS_PULSE}`,
        `
        <circle cx="120" cy="120" r="76" fill="#FFF" stroke="#1E40AF" stroke-width="4"/>
        <circle cx="120" cy="120" r="64" fill="none" stroke="#BFDBFE" stroke-width="2" stroke-dasharray="4 4"/>
        <text x="120" y="70" text-anchor="middle" font-family="system-ui,sans-serif" font-size="18" font-weight="800" fill="${d.label === 'N' ? '#DC2626' : '#64748B'}">N</text>
        <text x="174" y="126" text-anchor="middle" font-family="system-ui,sans-serif" font-size="18" font-weight="800" fill="${d.label === 'E' ? '#DC2626' : '#64748B'}">E</text>
        <text x="120" y="182" text-anchor="middle" font-family="system-ui,sans-serif" font-size="18" font-weight="800" fill="${d.label === 'S' ? '#DC2626' : '#64748B'}">S</text>
        <text x="66" y="126" text-anchor="middle" font-family="system-ui,sans-serif" font-size="18" font-weight="800" fill="${d.label === 'W' ? '#DC2626' : '#64748B'}">W</text>
        <g transform="rotate(${d.angle} 120 120)"><g class="pl"><polygon points="120,76 132,120 108,120" fill="#EF4444"/><polygon points="120,164 132,120 108,120" fill="#CBD5E1"/><circle cx="120" cy="120" r="7" fill="#1E293B"/></g></g>
        `,
        title,
      ),
    };
  }

  if (id === 'cpk-767') {
    // तमः (Darkness)
    return {
      motionSummary: 'Deep night sky softly illustrating darkness with quiet distant stars',
      svg: wrapSceneSvg(
        '#020617',
        `${CSS_PULSE}`,
        `
        <circle class="pl" cx="120" cy="120" r="62" fill="#0F172A" stroke="#334155" stroke-width="2"/>
        <path d="M132 82 A38 38 0 1 0 132 158 A28 28 0 1 1 132 82 Z" fill="#475569"/>
        <circle cx="62" cy="70" r="2.5" fill="#94A3B8"/><circle cx="176" cy="84" r="2" fill="#94A3B8"/><circle cx="72" cy="176" r="2" fill="#64748B"/>
        `,
        title,
        '#0F172A',
      ),
    };
  }

  if (id === 'cpk-768') {
    // प्रकाशः (Light)
    return {
      motionSummary: 'Radiant golden rays of light expanding warmly across the frame',
      svg: wrapSceneSvg(
        '#FEF9C3',
        `${CSS_PULSE}${CSS_SPIN}`,
        `
        <g class="sp" stroke="#F59E0B" stroke-width="6" stroke-linecap="round">
          <line x1="120" y1="30" x2="120" y2="54"/><line x1="120" y1="186" x2="120" y2="210"/>
          <line x1="30" y1="120" x2="54" y2="120"/><line x1="186" y1="120" x2="210" y2="120"/>
          <line x1="56" y1="56" x2="74" y2="74"/><line x1="166" y1="166" x2="184" y2="184"/>
          <line x1="184" y1="56" x2="166" y2="74"/><line x1="74" y1="166" x2="56" y2="184"/>
        </g>
        <circle class="pl" cx="120" cy="120" r="46" fill="#FDE047" stroke="#F59E0B" stroke-width="4"/>
        <circle cx="120" cy="120" r="26" fill="#FFF" opacity=".7"/>
        `,
        title,
      ),
    };
  }

  if (id === 'cpk-769') {
    // छाया (Shadow / Shade)
    return {
      motionSummary: 'Sunlit green tree casting a cool shaded shadow across the sunny ground',
      svg: wrapSceneSvg(
        '#FEF9C3',
        `${CSS_SWAY}`,
        `
        <circle cx="48" cy="52" r="20" fill="#F59E0B"/>
        <rect x="4" y="168" width="232" height="68" fill="#BBF7D0"/>
        <ellipse cx="152" cy="184" rx="58" ry="14" fill="#334155" opacity=".42"/>
        <g class="sw"><rect x="86" y="124" width="16" height="58" fill="#78350F"/><circle cx="94" cy="100" r="36" fill="#16A34A"/></g>
        `,
        title,
      ),
    };
  }

  if (id === 'cpk-772') {
    // सौदामिनी (Lightning)
    return {
      motionSummary: 'Dark storm cloud flashing a bright golden lightning bolt downward',
      svg: wrapSceneSvg(
        '#1E293B',
        `.lt{animation:lt 1.6s ease-in-out infinite}@keyframes lt{0%,55%,100%{opacity:.25;transform:scale(.95)}65%,78%{opacity:1;transform:scale(1.06)}}`,
        `
        <ellipse cx="92" cy="86" rx="44" ry="26" fill="#64748B"/><ellipse cx="144" cy="88" rx="42" ry="24" fill="#475569"/><ellipse cx="118" cy="70" rx="36" ry="22" fill="#94A3B8"/>
        <polygon class="lt" style="transform-origin:120px 140px" points="128,96 96,144 120,144 106,196 150,132 126,132" fill="#FACC15" stroke="#FEF08A" stroke-width="2"/>
        `,
        title,
      ),
    };
  }

  if (id === 'cpk-773') {
    // वृष्टिः (Rain)
    return {
      motionSummary: 'Rain cloud pouring glistening blue raindrops steadily toward the ground',
      svg: wrapSceneSvg(
        '#DBEAFE',
        `.rn{animation:rn 1.3s linear infinite}.rn2{animation:rn 1.3s linear .65s infinite}@keyframes rn{0%{transform:translateY(-8px);opacity:0}30%{opacity:1}100%{transform:translateY(26px);opacity:0}}`,
        `
        <ellipse cx="92" cy="82" rx="44" ry="26" fill="#64748B"/><ellipse cx="146" cy="84" rx="42" ry="24" fill="#94A3B8"/><ellipse cx="118" cy="66" rx="36" ry="22" fill="#CBD5E1"/>
        <g class="rn" stroke="#0284C7" stroke-width="4.5" stroke-linecap="round"><line x1="76" y1="122" x2="70" y2="148"/><line x1="118" y1="126" x2="112" y2="152"/><line x1="160" y1="122" x2="154" y2="148"/></g>
        <g class="rn2" stroke="#38BDF8" stroke-width="4.5" stroke-linecap="round"><line x1="96" y1="146" x2="90" y2="172"/><line x1="138" y1="146" x2="132" y2="172"/></g>
        `,
        title,
      ),
    };
  }

  if (id === 'cpk-774') {
    // इन्द्रधनुः (Rainbow)
    return {
      motionSummary: 'Vibrant rainbow arching gracefully between two fluffy white clouds',
      svg: wrapSceneSvg(
        '#E0F2FE',
        `${CSS_PULSE}`,
        `
        <g class="pl" fill="none" stroke-width="10" stroke-linecap="round">
          <path d="M36 168 A84 84 0 0 1 204 168" stroke="#EF4444"/>
          <path d="M46 168 A74 74 0 0 1 194 168" stroke="#F97316"/>
          <path d="M56 168 A64 64 0 0 1 184 168" stroke="#FACC15"/>
          <path d="M66 168 A54 54 0 0 1 174 168" stroke="#22C55E"/>
          <path d="M76 168 A44 44 0 0 1 164 168" stroke="#3B82F6"/>
          <path d="M86 168 A34 34 0 0 1 154 168" stroke="#8B5CF6"/>
        </g>
        <ellipse cx="48" cy="176" rx="28" ry="16" fill="#FFF"/><ellipse cx="192" cy="176" rx="28" ry="16" fill="#FFF"/>
        `,
        title,
      ),
    };
  }

  // =========================================================================
  // 3. TREES, PLANTS, BOTANICAL PARTS & FLOWERS (57 remaining Plants & Nature words)
  // =========================================================================
  if (word.category === 'Plants & Nature') {
    return buildBotanicalScene(word, title);
  }

  // =========================================================================
  // 4. FOOD, FRUITS, VEGETABLES & SPICES (47 Food & Fruits words)
  // =========================================================================
  if (word.category === 'Food & Fruits') {
    return buildFoodScene(word, title);
  }

  return null;
}

function buildBotanicalScene(word: SanskritWord, title: string): VisualSceneSpec {
  const id = word.id;

  // Specific flowers
  if (id === 'cpk-750') {
    // Hibiscus (जपाकुसुमम्)
    return {
      motionSummary: 'Crimson hibiscus blossom swaying gently with its golden stamen',
      svg: wrapSceneSvg(
        '#FFF1F2',
        `${CSS_SWAY}`,
        `<g class="sw">${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="120" cy="84" rx="24" ry="38" transform="rotate(${a} 120 120)" fill="#E11D48" stroke="#FDA4AF" stroke-width="2"/>`).join('')}<circle cx="120" cy="120" r="14" fill="#9F1239"/><line x1="120" y1="120" x2="120" y2="68" stroke="#FACC15" stroke-width="4" stroke-linecap="round"/><circle cx="116" cy="66" r="4" fill="#FDE047"/><circle cx="124" cy="68" r="4" fill="#FDE047"/><circle cx="120" cy="62" r="4.5" fill="#F59E0B"/></g>`,
        title,
      ),
    };
  }
  if (id === 'cpk-751') {
    // Rose (पाटलम्)
    return {
      motionSummary: 'Layered red rose blossom swaying gently on a leafy green stem',
      svg: wrapSceneSvg(
        '#FFF1F2',
        `${CSS_SWAY}`,
        `<g class="sw"><line x1="120" y1="128" x2="120" y2="206" stroke="#15803D" stroke-width="6" stroke-linecap="round"/><ellipse cx="96" cy="168" rx="18" ry="9" transform="rotate(-24 96 168)" fill="#22C55E"/><ellipse cx="144" cy="162" rx="18" ry="9" transform="rotate(24 144 162)" fill="#22C55E"/><circle cx="120" cy="96" r="40" fill="#E11D48"/><circle cx="106" cy="92" r="24" fill="#F43F5E"/><circle cx="134" cy="92" r="24" fill="#FB7185"/><path d="M104 96 C104 78 136 78 136 96 C136 112 108 112 110 96 C112 86 128 86 126 96" fill="none" stroke="#9F1239" stroke-width="4" stroke-linecap="round"/></g>`,
        title,
      ),
    };
  }
  if (id === 'cpk-752') {
    // Chrysanthemum (सेवन्तिका)
    return {
      motionSummary: 'Golden chrysanthemum with layered radiating petals swaying gently',
      svg: wrapSceneSvg(
        '#FEFCE8',
        `${CSS_SWAY}`,
        `<g class="sw"><line x1="120" y1="142" x2="120" y2="210" stroke="#15803D" stroke-width="6" stroke-linecap="round"/>${Array.from({ length: 12 }, (_, i) => `<ellipse cx="120" cy="70" rx="10" ry="32" transform="rotate(${i * 30} 120 112)" fill="${i % 2 === 0 ? '#F59E0B' : '#FACC15'}"/>`).join('')}<circle cx="120" cy="112" r="18" fill="#D97706"/></g>`,
        title,
      ),
    };
  }
  if (id === 'cpk-753') {
    // Sunflower (सूर्यकान्तिः)
    return {
      motionSummary: 'Bright yellow sunflower nodding warmly toward the sunlight',
      svg: wrapSceneSvg(
        '#FEF9C3',
        `${CSS_SWAY}`,
        `<g class="sw"><line x1="120" y1="146" x2="120" y2="212" stroke="#15803D" stroke-width="8" stroke-linecap="round"/><ellipse cx="94" cy="176" rx="20" ry="10" transform="rotate(-24 94 176)" fill="#22C55E"/>${Array.from({ length: 12 }, (_, i) => `<ellipse cx="120" cy="64" rx="11" ry="26" transform="rotate(${i * 30} 120 108)" fill="#FACC15" stroke="#EAB308" stroke-width="1.5"/>`).join('')}<circle cx="120" cy="108" r="28" fill="#78350F"/><circle cx="112" cy="102" r="3" fill="#B45309"/><circle cx="128" cy="102" r="3" fill="#B45309"/><circle cx="120" cy="116" r="3" fill="#B45309"/></g>`,
        title,
      ),
    };
  }
  if (id === 'cpk-754') {
    // Jasmine (जाती)
    return {
      motionSummary: 'Fragrant white jasmine blossoms gleaming delicately among green leaves',
      svg: wrapSceneSvg(
        '#ECFDF5',
        `${CSS_SWAY}`,
        `<g class="sw"><ellipse cx="78" cy="154" rx="28" ry="14" transform="rotate(-30 78 154)" fill="#16A34A"/><ellipse cx="164" cy="152" rx="28" ry="14" transform="rotate(30 164 152)" fill="#16A34A"/>${[0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="120" cy="84" rx="12" ry="30" transform="rotate(${a} 120 116)" fill="#FFF" stroke="#CBD5E1" stroke-width="2"/>`).join('')}<circle cx="120" cy="116" r="10" fill="#FACC15"/></g>`,
        title,
      ),
    };
  }
  if (id === 'cpk-755') {
    // Bouquet (पुष्पगुच्छः)
    return {
      motionSummary: 'Colourful tied bouquet of blooming flowers swaying cheerfully',
      svg: wrapSceneSvg(
        '#FDF2F8',
        `${CSS_SWAY}`,
        `<g class="sw"><polygon points="84,126 156,126 132,204 108,204" fill="#F472B6" stroke="#DB2777" stroke-width="2.5"/><rect x="104" y="154" width="32" height="10" rx="5" fill="#FACC15"/><circle cx="88" cy="104" r="20" fill="#EF4444"/><circle cx="88" cy="104" r="7" fill="#FDE047"/><circle cx="120" cy="84" r="22" fill="#8B5CF6"/><circle cx="120" cy="84" r="8" fill="#FDE047"/><circle cx="152" cy="104" r="20" fill="#F97316"/><circle cx="152" cy="104" r="7" fill="#FEF08A"/></g>`,
        title,
      ),
    };
  }
  if (id === 'cpk-756') {
    // Flowerpot (पुष्पकुण्डः)
    return {
      motionSummary: 'Terracotta flowerpot holding a blooming green plant swaying gently',
      svg: wrapSceneSvg(
        '#FFF7ED',
        `${CSS_SWAY}`,
        `<g class="sw"><line x1="120" y1="84" x2="120" y2="136" stroke="#15803D" stroke-width="6"/><ellipse cx="96" cy="114" rx="18" ry="9" transform="rotate(-24 96 114)" fill="#22C55E"/><ellipse cx="144" cy="114" rx="18" ry="9" transform="rotate(24 144 114)" fill="#22C55E"/><circle cx="120" cy="76" r="20" fill="#EC4899"/><circle cx="120" cy="76" r="8" fill="#FACC15"/></g><polygon points="74,136 166,136 152,202 88,202" fill="#EA580C" stroke="#9A3412" stroke-width="3"/><rect x="66" y="128" width="108" height="16" rx="6" fill="#C2410C"/>`,
        title,
      ),
    };
  }

  // Specific trees (Coconut, Mango, Tamarind, Jackfruit, Papaya, Areca, Palm, Banyan, Lemon)
  if (id === 'cpk-729' || id === 'cpk-737' || id === 'cpk-739') {
    const isAreca = id === 'cpk-737';
    const isFanPalm = id === 'cpk-739';
    return {
      motionSummary: `${word.english} swaying smoothly in a warm tropical breeze`,
      svg: wrapSceneSvg(
        '#ECFDF5',
        `${CSS_SWAY}`,
        `<ellipse cx="120" cy="204" rx="64" ry="12" fill="#BBF7D0"/><g class="sw"><path d="M120 202 Q${isAreca ? '120 130 120' : '108 140 122'} 74" stroke="#92400E" stroke-width="${isAreca ? 10 : 14}" stroke-linecap="round" fill="none"/>${isFanPalm ? '<circle cx="122" cy="72" r="34" fill="#16A34A"/><circle cx="94" cy="84" r="22" fill="#22C55E"/><circle cx="150" cy="84" r="22" fill="#22C55E"/>' : '<path d="M122 74 Q82 54 62 84 M122 74 Q92 40 72 52 M122 74 Q162 54 182 84 M122 74 Q152 40 172 52 M122 74 Q122 36 122 38" stroke="#16A34A" stroke-width="11" stroke-linecap="round" fill="none"/>'}${id === 'cpk-729' ? '<circle cx="114" cy="86" r="8" fill="#78350F"/><circle cx="130" cy="86" r="8" fill="#78350F"/><circle cx="122" cy="94" r="8" fill="#92400E"/>' : ''}</g>`,
        title,
      ),
    };
  }

  if (id === 'cpk-740') {
    // Banyan tree (वटवृक्षः)
    return {
      motionSummary: 'Wide sacred banyan tree with hanging aerial prop roots swaying gently',
      svg: wrapSceneSvg(
        '#ECFDF5',
        `${CSS_SWAY}`,
        `<ellipse cx="120" cy="202" rx="84" ry="12" fill="#BBF7D0"/><g class="sw"><rect x="106" y="114" width="28" height="86" fill="#78350F"/><line x1="72" y1="116" x2="72" y2="196" stroke="#92400E" stroke-width="5"/><line x1="168" y1="116" x2="168" y2="196" stroke="#92400E" stroke-width="5"/><line x1="90" y1="120" x2="90" y2="180" stroke="#B45309" stroke-width="3.5"/><line x1="150" y1="120" x2="150" y2="180" stroke="#B45309" stroke-width="3.5"/><ellipse cx="120" cy="92" rx="76" ry="42" fill="#15803D"/><ellipse cx="86" cy="100" rx="38" ry="26" fill="#16A34A"/><ellipse cx="154" cy="100" rx="38" ry="26" fill="#22C55E"/></g>`,
        title,
      ),
    };
  }

  if (id === 'cpk-733' || id === 'cpk-734' || id === 'cpk-735' || id === 'cpk-736' || id === 'cpk-741') {
    const fruitColor =
      id === 'cpk-733' ? '#F59E0B' : id === 'cpk-734' ? '#92400E' : id === 'cpk-735' ? '#84CC16' : id === 'cpk-736' ? '#F97316' : '#FACC15';
    return {
      motionSummary: `${word.english} bearing fresh fruits and swaying gently in the breeze`,
      svg: wrapSceneSvg(
        '#ECFDF5',
        `${CSS_SWAY}`,
        `<ellipse cx="120" cy="204" rx="68" ry="12" fill="#BBF7D0"/><g class="sw"><rect x="108" y="124" width="24" height="78" rx="6" fill="#78350F"/><circle cx="120" cy="92" r="52" fill="#16A34A"/><circle cx="84" cy="106" r="30" fill="#22C55E"/><circle cx="156" cy="106" r="30" fill="#15803D"/><circle cx="94" cy="104" r="9" fill="${fruitColor}"/><circle cx="144" cy="98" r="9" fill="${fruitColor}"/><circle cx="120" cy="122" r="9" fill="${fruitColor}"/></g>`,
        title,
      ),
    };
  }

  // Remaining botanical parts, crops, stalks & plants
  const botMap: Record<string, { summary: string; bg: string; css: string; body: string }> = {
    'cpk-710': {
      summary: 'Young leafy shrub gently swaying in a soft garden breeze',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<rect x="4" y="182" width="232" height="54" fill="#D97706" opacity=".35"/><g class="sw"><path d="M120 186 L120 112 M120 156 L84 128 M120 144 L156 118" stroke="#15803D" stroke-width="7" stroke-linecap="round"/><ellipse cx="120" cy="92" rx="22" ry="14" fill="#22C55E"/><ellipse cx="76" cy="118" rx="22" ry="12" transform="rotate(-24 76 118)" fill="#16A34A"/><ellipse cx="164" cy="110" rx="22" ry="12" transform="rotate(24 164 110)" fill="#16A34A"/><ellipse cx="94" cy="156" rx="18" ry="10" fill="#4ADE80"/><ellipse cx="148" cy="152" rx="18" ry="10" fill="#4ADE80"/></g>',
    },
    'cpk-711': {
      summary: 'Twining green creeper climbing gracefully upward with curling tendrils',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<rect x="116" y="42" width="8" height="168" rx="4" fill="#92400E"/><g class="sw"><path d="M120 202 C78 184 162 154 120 126 C78 98 162 70 120 44" fill="none" stroke="#16A34A" stroke-width="6" stroke-linecap="round"/><ellipse cx="88" cy="166" rx="14" ry="8" transform="rotate(-25 88 166)" fill="#22C55E"/><ellipse cx="152" cy="134" rx="14" ry="8" transform="rotate(25 152 134)" fill="#22C55E"/><ellipse cx="88" cy="96" rx="14" ry="8" transform="rotate(-25 88 96)" fill="#4ADE80"/><ellipse cx="150" cy="68" rx="14" ry="8" transform="rotate(25 150 68)" fill="#4ADE80"/></g>',
    },
    'cpk-712': {
      summary: 'Tuft of fresh green grass blades swaying together in the breeze',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<ellipse cx="120" cy="196" rx="76" ry="14" fill="#A3E635"/><g class="sw" fill="none" stroke-linecap="round"><path d="M72 194 Q64 134 52 94" stroke="#16A34A" stroke-width="8"/><path d="M96 194 Q92 122 86 76" stroke="#22C55E" stroke-width="9"/><path d="M120 194 Q122 116 126 64" stroke="#15803D" stroke-width="9"/><path d="M144 194 Q152 126 162 80" stroke="#22C55E" stroke-width="9"/><path d="M168 194 Q178 140 190 100" stroke="#16A34A" stroke-width="8"/></g>',
    },
    'cpk-713': {
      summary: 'Tree base showing branching underground roots anchoring into the soil',
      bg: '#FEF3C7',
      css: CSS_PULSE,
      body: '<rect x="4" y="108" width="232" height="128" fill="#B45309" opacity=".32"/><line x1="4" y1="108" x2="236" y2="108" stroke="#16A34A" stroke-width="8"/><rect x="102" y="42" width="36" height="72" fill="#78350F"/><g class="pl" stroke="#92400E" stroke-linecap="round" fill="none"><path d="M120 112 L120 194" stroke-width="10"/><path d="M112 118 Q84 148 54 174" stroke-width="8"/><path d="M128 118 Q156 148 186 174" stroke-width="8"/><path d="M116 146 Q94 176 80 202" stroke-width="6"/><path d="M124 146 Q146 176 160 202" stroke-width="6"/></g>',
    },
    'cpk-714': {
      summary: 'Sturdy textured brown tree trunk standing tall with bark grain',
      bg: '#FEF3C7',
      css: CSS_PULSE,
      body: '<ellipse cx="120" cy="204" rx="74" ry="14" fill="#86EFAC"/><path class="pl" d="M84 202 Q96 140 94 56 L146 56 Q144 140 156 202 Z" fill="#92400E" stroke="#78350F" stroke-width="3"/><path d="M108 78 L108 164 M124 94 L124 182 M136 70 L136 146" stroke="#78350F" stroke-width="3.5" stroke-linecap="round"/>',
    },
    'cpk-715': {
      summary: 'Hanging aerial roots descending from a high leafy tree branch',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<path d="M18 76 Q120 60 222 80" stroke="#78350F" stroke-width="16" stroke-linecap="round" fill="none"/><ellipse cx="78" cy="56" rx="44" ry="22" fill="#16A34A"/><ellipse cx="164" cy="56" rx="44" ry="22" fill="#22C55E"/><g class="sw" stroke="#92400E" stroke-width="5" stroke-linecap="round" fill="none"><path d="M74 80 Q68 134 76 188"/><path d="M104 76 Q110 132 102 194"/><path d="M138 76 Q132 128 140 184"/><path d="M168 80 Q174 132 164 178"/></g>',
    },
    'cpk-716': {
      summary: 'Leafy green tree branch swaying smoothly in the breeze',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<g class="sw"><path d="M26 168 Q112 132 204 82" stroke="#78350F" stroke-width="11" stroke-linecap="round" fill="none"/><path d="M102 136 L144 156 M136 116 L124 72" stroke="#78350F" stroke-width="6" stroke-linecap="round"/><ellipse cx="122" cy="64" rx="22" ry="12" transform="rotate(-24 122 64)" fill="#22C55E"/><ellipse cx="176" cy="84" rx="24" ry="13" transform="rotate(-18 176 84)" fill="#16A34A"/><ellipse cx="204" cy="76" rx="18" ry="10" fill="#4ADE80"/><ellipse cx="152" cy="160" rx="20" ry="11" transform="rotate(20 152 160)" fill="#22C55E"/></g>',
    },
    'cpk-717': {
      summary: 'Crisp veined green leaf fluttering gently in the breeze',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<g class="sw"><path d="M62 182 C54 114 98 62 182 54 C174 138 126 186 62 182 Z" fill="#22C55E" stroke="#15803D" stroke-width="3.5"/><path d="M46 196 L168 68" stroke="#15803D" stroke-width="4.5" stroke-linecap="round"/><path d="M96 144 L94 114 M124 116 L122 88 M104 136 L134 138 M132 108 L156 110" stroke="#86EFAC" stroke-width="3" stroke-linecap="round"/></g>',
    },
    'cpk-718': {
      summary: 'Pink flower bud gently pulsing as it prepares to bloom',
      bg: '#FDF2F8',
      css: CSS_SWAY,
      body: '<g class="sw"><line x1="120" y1="148" x2="120" y2="206" stroke="#15803D" stroke-width="7" stroke-linecap="round"/><path d="M120 56 C148 86 152 128 120 150 C88 128 92 86 120 56 Z" fill="#EC4899" stroke="#BE185D" stroke-width="3"/><path d="M96 124 Q120 158 144 124 Q120 144 96 124 Z" fill="#16A34A"/></g>',
    },
    'cpk-720': {
      summary: 'Slender green plant stalk highlighted cleanly supporting a blossom',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<g class="sw"><path d="M116 204 Q112 142 122 86" stroke="#16A34A" stroke-width="10" stroke-linecap="round" fill="none"/><ellipse cx="94" cy="148" rx="18" ry="8" transform="rotate(-28 94 148)" fill="#86EFAC"/><circle cx="124" cy="70" r="22" fill="#FDA4AF" opacity=".75"/><circle cx="124" cy="70" r="9" fill="#FACC15"/></g>',
    },
    'cpk-721': {
      summary: 'Single delicate pink flower petal drifting softly through the air',
      bg: '#FDF2F8',
      css: CSS_FLOAT,
      body: '<g class="fl"><path d="M120 54 C166 78 172 152 120 186 C68 152 74 78 120 54 Z" fill="#F472B6" stroke="#DB2777" stroke-width="3"/><path d="M120 72 C136 96 138 142 120 166" stroke="#FBCFE8" stroke-width="4" stroke-linecap="round" fill="none"/></g>',
    },
    'cpk-722': {
      summary: 'Fresh green unripe fruit hanging gently from a leafy twig',
      bg: '#F0FDF4',
      css: CSS_SWAY,
      body: '<path d="M40 62 Q120 52 200 66" stroke="#78350F" stroke-width="8" stroke-linecap="round" fill="none"/><g class="sw"><line x1="120" y1="60" x2="120" y2="94" stroke="#15803D" stroke-width="4"/><path d="M120 92 C152 94 162 128 150 160 C138 186 100 186 88 158 C78 130 88 92 120 92 Z" fill="#84CC16" stroke="#4D7C0F" stroke-width="3"/><ellipse cx="106" cy="126" rx="6" ry="14" fill="#D9F99D" opacity=".7"/></g>',
    },
    'cpk-723': {
      summary: 'Plump natural seeds resting cleanly ready to sprout into new plants',
      bg: '#FEF3C7',
      css: CSS_PULSE,
      body: '<g class="pl"><ellipse cx="94" cy="124" rx="22" ry="34" transform="rotate(-18 94 124)" fill="#92400E" stroke="#78350F" stroke-width="3"/><ellipse cx="148" cy="128" rx="22" ry="34" transform="rotate(18 148 128)" fill="#B45309" stroke="#78350F" stroke-width="3"/><ellipse cx="120" cy="162" rx="20" ry="30" fill="#78350F"/><ellipse cx="90" cy="116" rx="5" ry="12" transform="rotate(-18 90 116)" fill="#FDE68A" opacity=".45"/></g>',
    },
    'cpk-724': {
      summary: 'Fresh green sprout emerging upward from a seed planted in rich soil',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<path d="M24 186 Q120 164 216 186 L216 226 L24 226 Z" fill="#92400E"/><ellipse cx="120" cy="176" rx="18" ry="12" fill="#D97706"/><g class="sw"><path d="M120 170 L120 104" stroke="#16A34A" stroke-width="7" stroke-linecap="round"/><ellipse cx="92" cy="100" rx="28" ry="14" transform="rotate(-24 92 100)" fill="#22C55E"/><ellipse cx="148" cy="100" rx="28" ry="14" transform="rotate(24 148 100)" fill="#4ADE80"/></g>',
    },
    'cpk-725': {
      summary: 'Healthy young green seedlings sprouting in neat sunlit farm rows',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: `<rect x="4" y="168" width="232" height="68" fill="#A16207" opacity=".45"/><g class="sw">${[60, 120, 180].map((x) => `<line x1="${x}" y1="174" x2="${x}" y2="112" stroke="#16A34A" stroke-width="6" stroke-linecap="round"/><ellipse cx="${x - 16}" cy="118" rx="16" ry="8" transform="rotate(-26 ${x - 16} 118)" fill="#22C55E"/><ellipse cx="${x + 16}" cy="118" rx="16" ry="8" transform="rotate(26 ${x + 16} 118)" fill="#4ADE80"/>`).join('')}</g>`,
    },
    'cpk-726': {
      summary: 'Plant branch clearly highlighting sharp protective thorns along the stem',
      bg: '#FEF3C7',
      css: CSS_PULSE,
      body: '<path d="M36 184 Q120 132 204 72" stroke="#78350F" stroke-width="12" stroke-linecap="round" fill="none"/><g class="pl" fill="#DC2626" stroke="#991B1B" stroke-width="2"><polygon points="84,154 70,118 102,142"/><polygon points="134,122 124,84 152,110"/><polygon points="154,116 184,136 142,130"/></g>',
    },
    'cpk-727': {
      summary: 'Desert green cactus with branching arms and a tiny desert blossom',
      bg: '#FEF9C3',
      css: CSS_SWAY,
      body: '<ellipse cx="120" cy="202" rx="68" ry="12" fill="#FDE68A"/><g class="sw"><rect x="104" y="64" width="32" height="136" rx="16" fill="#16A34A" stroke="#15803D" stroke-width="3"/><path d="M104 128 L72 128 L72 96" stroke="#16A34A" stroke-width="20" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M136 116 L168 116 L168 84" stroke="#16A34A" stroke-width="20" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="120" cy="58" r="10" fill="#F43F5E"/></g>',
    },
    'cpk-728': {
      summary: 'Cut wooden log clearly showing tree bark and concentric annual rings',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: '<g class="rk"><rect x="44" y="88" width="128" height="68" rx="18" fill="#92400E" stroke="#78350F" stroke-width="3"/><ellipse cx="172" cy="122" rx="22" ry="34" fill="#FDE68A" stroke="#78350F" stroke-width="3"/><ellipse cx="172" cy="122" rx="13" ry="20" fill="none" stroke="#B45309" stroke-width="2"/><ellipse cx="172" cy="122" rx="5" ry="9" fill="none" stroke="#B45309" stroke-width="2"/></g>',
    },
    'cpk-730': {
      summary: 'Feathered green coconut palm frond swaying smoothly in tropical air',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: `<g class="sw"><path d="M36 184 Q112 110 202 64" stroke="#15803D" stroke-width="7" stroke-linecap="round" fill="none"/>${[0, 1, 2, 3, 4, 5].map((i) => `<line x1="${62 + i * 24}" y1="${156 - i * 16}" x2="${44 + i * 24}" y2="${118 - i * 14}" stroke="#22C55E" stroke-width="6" stroke-linecap="round"/><line x1="${68 + i * 24}" y1="${150 - i * 16}" x2="${98 + i * 22}" y2="${174 - i * 14}" stroke="#16A34A" stroke-width="6" stroke-linecap="round"/>`).join('')}</g>`,
    },
    'cpk-731': {
      summary: 'Boat-shaped coconut palm spathe cradling delicate cream blossoms',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M44 156 Q120 72 198 92 Q154 176 44 156 Z" fill="#92400E" stroke="#78350F" stroke-width="3"/><path d="M72 142 Q128 96 182 104 Q148 156 72 142 Z" fill="#FEF3C7"/><circle cx="118" cy="120" r="6" fill="#F59E0B"/><circle cx="136" cy="116" r="6" fill="#F59E0B"/><circle cx="152" cy="114" r="5" fill="#F59E0B"/></g>',
    },
    'cpk-732': {
      summary: 'Hard brown half coconut shell rocking gently',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M48 122 A72 68 0 0 0 192 122 Z" fill="#78350F" stroke="#451A03" stroke-width="3"/><ellipse cx="120" cy="122" rx="72" ry="18" fill="#D6D3D1" stroke="#78350F" stroke-width="3"/><ellipse cx="120" cy="122" rx="56" ry="11" fill="#A8A29E"/></g>',
    },
    'cpk-742': {
      summary: 'Tall segmented green sugarcane stalks swaying gently together',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<g class="sw"><rect x="92" y="54" width="18" height="150" rx="6" fill="#84CC16" stroke="#4D7C0F" stroke-width="2.5"/><rect x="130" y="64" width="18" height="140" rx="6" fill="#A3E635" stroke="#4D7C0F" stroke-width="2.5"/><path d="M92 92 H110 M92 132 H110 M92 172 H110 M130 100 H148 M130 140 H148 M130 180 H148" stroke="#3F6212" stroke-width="3"/><path d="M100 54 Q70 36 54 58 M139 64 Q170 42 186 64" stroke="#16A34A" stroke-width="7" stroke-linecap="round" fill="none"/></g>',
    },
    'cpk-743': {
      summary: 'Plant stalk clearly highlighting the ringed stem node/joint',
      bg: '#ECFDF5',
      css: CSS_PULSE,
      body: '<rect x="102" y="40" width="36" height="160" rx="8" fill="#4ADE80" stroke="#15803D" stroke-width="3"/><g class="pl"><rect x="96" y="110" width="48" height="18" rx="6" fill="#F59E0B" stroke="#B45309" stroke-width="2.5"/><circle cx="120" cy="119" r="32" fill="none" stroke="#EA580C" stroke-width="3" stroke-dasharray="6 4"/></g>',
    },
    'cpk-744': {
      summary: 'Cluster of tall green bamboo stalks swaying smoothly with slender leaves',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<g class="sw"><rect x="74" y="46" width="18" height="158" rx="5" fill="#22C55E" stroke="#15803D" stroke-width="2.5"/><rect x="111" y="38" width="20" height="166" rx="5" fill="#16A34A" stroke="#14532D" stroke-width="2.5"/><rect x="150" y="54" width="18" height="150" rx="5" fill="#4ADE80" stroke="#15803D" stroke-width="2.5"/><path d="M74 96 H92 M74 146 H92 M111 88 H131 M111 138 H131 M150 104 H168 M150 154 H168" stroke="#14532D" stroke-width="3"/><ellipse cx="182" cy="84" rx="18" ry="6" transform="rotate(-24 182 84)" fill="#16A34A"/></g>',
    },
    'cpk-745': {
      summary: 'Bundled flexible golden rattan cane stalks gently flexing',
      bg: '#FEF3C7',
      css: CSS_SWAY,
      body: '<g class="sw"><path d="M84 202 Q90 120 74 48" stroke="#D97706" stroke-width="10" stroke-linecap="round" fill="none"/><path d="M120 202 Q122 120 120 42" stroke="#B45309" stroke-width="11" stroke-linecap="round" fill="none"/><path d="M156 202 Q150 120 166 48" stroke="#F59E0B" stroke-width="10" stroke-linecap="round" fill="none"/><rect x="82" y="132" width="76" height="12" rx="6" fill="#78350F"/></g>',
    },
    'cpk-746': {
      summary: 'Golden-green paddy rice stalks drooping gracefully with ripe grains',
      bg: '#FEF9C3',
      css: CSS_SWAY,
      body: '<g class="sw"><path d="M88 202 Q84 126 64 76" stroke="#16A34A" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M120 202 Q122 122 138 66" stroke="#16A34A" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M152 202 Q154 132 174 82" stroke="#16A34A" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cx="62" cy="76" rx="9" ry="18" transform="rotate(-28 62 76)" fill="#EAB308"/><ellipse cx="140" cy="68" rx="10" ry="20" transform="rotate(22 140 68)" fill="#F59E0B"/><ellipse cx="176" cy="84" rx="9" ry="18" transform="rotate(30 176 84)" fill="#EAB308"/></g>',
    },
    'cpk-747': {
      summary: 'Golden ear of wheat/grain swaying softly in harvest sunlight',
      bg: '#FEF3C7',
      css: CSS_SWAY,
      body: `<g class="sw"><line x1="120" y1="204" x2="120" y2="56" stroke="#B45309" stroke-width="5" stroke-linecap="round"/>${[70, 92, 114, 136].map((y) => `<ellipse cx="106" cy="${y}" rx="12" ry="7" transform="rotate(-32 106 ${y})" fill="#F59E0B" stroke="#B45309" stroke-width="1.5"/><ellipse cx="134" cy="${y}" rx="12" ry="7" transform="rotate(32 134 ${y})" fill="#FBBF24" stroke="#B45309" stroke-width="1.5"/>`).join('')}<ellipse cx="120" cy="54" rx="8" ry="14" fill="#F59E0B"/></g>`,
    },
    'cpk-748': {
      summary: 'Plump golden ear of corn nestled inside green peeled husks',
      bg: '#FEF9C3',
      css: CSS_ROCK,
      body: '<g class="rk"><ellipse cx="120" cy="116" rx="28" ry="58" fill="#FACC15" stroke="#CA8A04" stroke-width="3"/><path d="M98 92 H142 M94 114 H146 M98 136 H142 M112 66 V164 M128 66 V164" stroke="#EAB308" stroke-width="2"/><path d="M120 184 C76 174 66 126 88 94 C94 132 102 156 120 172 Z" fill="#16A34A"/><path d="M120 184 C164 174 174 126 152 94 C146 132 138 156 120 172 Z" fill="#22C55E"/></g>',
    },
  };

  const b = botMap[id];
  if (b) {
    return { motionSummary: b.summary, svg: wrapSceneSvg(b.bg, b.css, b.body, title) };
  }
  return {
    motionSummary: `${word.english} gently swaying in a natural breeze`,
    svg: wrapSceneSvg(
      '#ECFDF5',
      CSS_SWAY,
      '<g class="sw"><rect x="112" y="130" width="16" height="68" fill="#78350F"/><circle cx="120" cy="100" r="44" fill="#16A34A"/></g>',
      title,
    ),
  };
}

function buildFoodScene(word: SanskritWord, title: string): VisualSceneSpec {
  const id = word.id;
  const foods: Record<string, { summary: string; bg: string; css: string; body: string }> = {
    narikela: {
      summary: 'Fresh tropical coconut showing both fibrous outer shell and crisp white meat',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: '<g class="rk"><circle cx="102" cy="118" r="46" fill="#78350F" stroke="#451A03" stroke-width="3"/><circle cx="88" cy="108" r="4.5" fill="#451A03"/><circle cx="102" cy="104" r="4.5" fill="#451A03"/><circle cx="96" cy="118" r="4.5" fill="#451A03"/><circle cx="152" cy="144" r="38" fill="#92400E" stroke="#451A03" stroke-width="3"/><circle cx="152" cy="144" r="30" fill="#FFF"/><circle cx="152" cy="144" r="18" fill="#E0F2FE"/></g>',
    },
    'cpk-351': {
      summary: 'Whole fresh coconut with glossy shell and white coconut half',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: '<g class="rk"><circle cx="104" cy="120" r="46" fill="#78350F" stroke="#451A03" stroke-width="3"/><circle cx="152" cy="144" r="36" fill="#92400E" stroke="#451A03" stroke-width="3"/><circle cx="152" cy="144" r="28" fill="#FFF"/><circle cx="152" cy="144" r="16" fill="#E0F2FE"/></g>',
    },
    sharkara: {
      summary: 'Sparkling white sugar crystals piled cleanly in a ceramic bowl',
      bg: '#F0F9FF',
      css: CSS_SPARKLE,
      body: '<path d="M56 128 Q120 72 184 128 Z" fill="#FFF" stroke="#CBD5E1" stroke-width="2"/><path d="M52 128 H188 C184 176 156 194 120 194 C84 194 56 176 52 128 Z" fill="#0EA5E9" stroke="#0369A1" stroke-width="3"/>' + sparkle(96, 98, 7, '#38BDF8', 'sk') + sparkle(144, 104, 7, '#0EA5E9', 'sk2') + sparkle(120, 82, 8, '#FACC15', 'sk'),
    },
    'cpk-313': {
      summary: 'Plump purple onion bulb with layered papery skin and green sprout tip',
      bg: '#FDF2F8',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M120 56 C126 78 168 98 168 140 C168 174 146 192 120 192 C94 192 72 174 72 140 C72 98 114 78 120 56 Z" fill="#9333EA" stroke="#6B21A8" stroke-width="3"/><path d="M120 70 C102 104 96 146 112 188 M120 70 C138 104 144 146 128 188" stroke="#E9D5FF" stroke-width="2.5" fill="none" opacity=".6"/><path d="M114 58 L108 38 M120 56 L120 34 M126 58 L132 38" stroke="#16A34A" stroke-width="4" stroke-linecap="round"/></g>',
    },
    'cpk-314': {
      summary: 'Fresh white garlic bulb clearly showing its curved cloves',
      bg: '#F8FAFC',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M120 52 C126 80 166 104 166 144 C166 172 144 188 120 188 C96 188 74 172 74 144 C74 104 114 80 120 52 Z" fill="#F8FAFC" stroke="#94A3B8" stroke-width="3"/><path d="M120 78 C98 106 94 152 104 184 M120 78 C142 106 146 152 136 184 M120 78 L120 186" stroke="#CBD5E1" stroke-width="3" fill="none"/></g>',
    },
    'cpk-315': {
      summary: 'Golden-brown potato gently rocking with natural potato eyes',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: '<g class="rk"><ellipse cx="120" cy="126" rx="68" ry="48" transform="rotate(-12 120 126)" fill="#D97706" stroke="#92400E" stroke-width="3"/><ellipse cx="102" cy="108" rx="18" ry="8" transform="rotate(-12 102 108)" fill="#FDE68A" opacity=".45"/><circle cx="96" cy="134" r="3" fill="#78350F"/><circle cx="142" cy="116" r="3" fill="#78350F"/><circle cx="152" cy="142" r="2.8" fill="#78350F"/></g>',
    },
    'cpk-316': {
      summary: 'Round earthy elephant foot yam tuber with textured rough rind',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: '<g class="rk"><ellipse cx="120" cy="134" rx="66" ry="52" fill="#92400E" stroke="#451A03" stroke-width="3"/><path d="M76 118 Q120 102 164 118 M70 144 Q120 158 170 144" stroke="#78350F" stroke-width="3" fill="none"/><circle cx="96" cy="132" r="5" fill="#B45309"/><circle cx="144" cy="130" r="6" fill="#B45309"/><circle cx="120" cy="154" r="5" fill="#B45309"/></g>',
    },
    'cpk-317': {
      summary: 'Open green pea pod revealing plump round green peas inside',
      bg: '#ECFDF5',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M46 154 C64 96 134 62 194 74 C178 134 116 184 46 154 Z" fill="#16A34A" stroke="#14532D" stroke-width="3"/><circle cx="88" cy="136" r="14" fill="#86EFAC" stroke="#15803D" stroke-width="2"/><circle cx="118" cy="118" r="15" fill="#86EFAC" stroke="#15803D" stroke-width="2"/><circle cx="148" cy="100" r="14" fill="#86EFAC" stroke="#15803D" stroke-width="2"/></g>',
    },
    'cpk-318': {
      summary: 'Curved creamy cashew nuts gently rocking',
      bg: '#FEF9C3',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M84 82 C136 62 178 100 156 156 C144 182 108 186 106 160 C104 140 126 134 124 116 C122 100 94 106 84 82 Z" fill="#FEF3C7" stroke="#D97706" stroke-width="3.5"/></g>',
    },
    'cpk-319': {
      summary: 'Branching golden ginger rhizome root rocking softly',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M56 142 C56 118 82 110 96 122 C102 90 132 82 142 106 C158 92 186 104 182 132 C178 158 148 166 124 162 C100 174 56 168 56 142 Z" fill="#D97706" stroke="#92400E" stroke-width="3"/><path d="M84 134 Q120 124 156 136" stroke="#FDE68A" stroke-width="3" fill="none" opacity=".6"/></g>',
    },
    'cpk-320': {
      summary: 'Bright glossy red chilli pepper with green stem gently rocking',
      bg: '#FEF2F2',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M148 64 C168 104 150 166 78 188 C98 150 116 112 118 74 C122 60 142 54 148 64 Z" fill="#DC2626" stroke="#991B1B" stroke-width="3"/><path d="M128 66 Q134 44 150 42" stroke="#16A34A" stroke-width="7" stroke-linecap="round" fill="none"/><path d="M138 84 Q138 124 108 156" stroke="#FCA5A5" stroke-width="4" stroke-linecap="round" fill="none" opacity=".65"/></g>',
    },
    'cpk-321': {
      summary: 'Aromatic green cardamom pods with fragrant black seeds',
      bg: '#ECFDF5',
      css: CSS_ROCK,
      body: '<g class="rk"><ellipse cx="94" cy="116" rx="22" ry="38" transform="rotate(-24 94 116)" fill="#84CC16" stroke="#3F6212" stroke-width="3"/><ellipse cx="148" cy="116" rx="22" ry="38" transform="rotate(24 148 116)" fill="#A3E635" stroke="#3F6212" stroke-width="3"/><path d="M88 86 L102 146 M152 86 L138 146" stroke="#4D7C0F" stroke-width="2"/><circle cx="110" cy="168" r="6" fill="#1C1917"/><circle cx="124" cy="176" r="6" fill="#1C1917"/><circle cx="136" cy="166" r="5.5" fill="#1C1917"/></g>',
    },
    'cpk-322': {
      summary: 'Aromatic dark-brown clove spice buds arranged cleanly',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: '<g class="rk"><g transform="rotate(-24 100 126)"><rect x="94" y="102" width="12" height="74" rx="5" fill="#78350F"/><circle cx="100" cy="96" r="14" fill="#92400E" stroke="#451A03" stroke-width="2.5"/></g><g transform="rotate(22 146 126)"><rect x="140" y="102" width="12" height="74" rx="5" fill="#78350F"/><circle cx="146" cy="96" r="14" fill="#92400E" stroke="#451A03" stroke-width="2.5"/></g></g>',
    },
    'cpk-325': {
      summary: 'Golden diamond-patterned pineapple with spiky green leafy crown',
      bg: '#FEF9C3',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M120 90 L94 42 L114 68 L120 34 L126 68 L146 42 Z" fill="#16A34A"/><ellipse cx="120" cy="144" rx="46" ry="54" fill="#F59E0B" stroke="#B45309" stroke-width="3"/><path d="M86 116 L154 172 M86 144 L144 190 M96 102 L158 150 M154 116 L86 172 M144 102 L82 150" stroke="#B45309" stroke-width="2.2" opacity=".65"/></g>',
    },
    'cpk-326': {
      summary: 'Large textured green-gold jackfruit with distinctive bumpy skin',
      bg: '#F0FDF4',
      css: CSS_ROCK,
      body: `<g class="rk"><line x1="120" y1="42" x2="120" y2="68" stroke="#78350F" stroke-width="8" stroke-linecap="round"/><ellipse cx="120" cy="134" rx="56" ry="66" fill="#84CC16" stroke="#3F6212" stroke-width="3.5"/>${[92, 118, 144, 170].map((y) => [92, 120, 148].map((x) => `<circle cx="${x}" cy="${y}" r="4.5" fill="#4D7C0F" opacity=".55"/>`).join('')).join('')}</g>`,
    },
    'cpk-328': {
      summary: 'Halved ripe orange papaya revealing glistening dark seeds inside',
      bg: '#FFF7ED',
      css: CSS_ROCK,
      body: `<g class="rk"><ellipse cx="120" cy="126" rx="48" ry="68" fill="#16A34A" stroke="#15803D" stroke-width="3"/><ellipse cx="120" cy="126" rx="38" ry="58" fill="#FB923C"/><ellipse cx="120" cy="128" rx="16" ry="34" fill="#FED7AA"/>${[106, 120, 134, 148].map((y) => `<circle cx="116" cy="${y}" r="4" fill="#1C1917"/><circle cx="125" cy="${y + 4}" r="4" fill="#1C1917"/>`).join('')}</g>`,
    },
    'cpk-329': {
      summary: 'Yellow-red cashew apple with its curved grey-brown cashew nut underneath',
      bg: '#FEF9C3',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M120 56 C152 62 162 114 148 144 C138 162 102 162 92 144 C78 114 88 62 120 56 Z" fill="#F59E0B" stroke="#D97706" stroke-width="3"/><path d="M116 154 C144 156 148 188 122 192 C106 194 102 178 116 174 Z" fill="#78716C" stroke="#44403C" stroke-width="2.5"/></g>',
    },
    'cpk-330': {
      summary: 'Ripe ruby pomegranate with a crown and sparkling red aril seeds',
      bg: '#FFF1F2',
      css: CSS_ROCK,
      body: '<g class="rk"><polygon points="104,68 112,50 120,62 128,50 136,68" fill="#BE123C"/><circle cx="120" cy="130" r="60" fill="#E11D48" stroke="#9F1239" stroke-width="3"/><circle cx="136" cy="144" r="24" fill="#FFF1F2"/><circle cx="128" cy="138" r="5" fill="#BE123C"/><circle cx="142" cy="138" r="5" fill="#E11D48"/><circle cx="134" cy="150" r="5" fill="#BE123C"/><circle cx="146" cy="150" r="5" fill="#9F1239"/></g>',
    },
    'cpk-331': {
      summary: 'Juicy bright orange fruit with fresh green leaf and citrus slice',
      bg: '#FFF7ED',
      css: CSS_ROCK,
      body: '<g class="rk"><circle cx="114" cy="130" r="54" fill="#F97316" stroke="#C2410C" stroke-width="3"/><path d="M114 76 Q134 52 154 64 Q134 82 114 76 Z" fill="#16A34A"/><circle cx="154" cy="158" r="32" fill="#FDBA74" stroke="#EA580C" stroke-width="4"/><circle cx="154" cy="158" r="24" fill="#FB923C"/><line x1="154" y1="134" x2="154" y2="182" stroke="#FFF7ED" stroke-width="2.5"/><line x1="130" y1="158" x2="178" y2="158" stroke="#FFF7ED" stroke-width="2.5"/></g>',
    },
    'cpk-332': {
      summary: 'Crisp glossy red apple with green leaf rocking gently',
      bg: '#FEF2F2',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M120 84 C154 66 184 94 178 142 C172 182 146 196 124 188 C120 186 120 186 116 188 C94 196 68 182 62 142 C56 94 86 66 120 84 Z" fill="#EF4444" stroke="#B91C1C" stroke-width="3"/><path d="M120 84 Q124 58 136 52" stroke="#78350F" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M128 68 Q154 50 166 72 Q144 82 128 68 Z" fill="#16A34A"/><ellipse cx="94" cy="120" rx="9" ry="22" transform="rotate(-14 94 120)" fill="#FFF" opacity=".42"/></g>',
    },
    'cpk-333': {
      summary: 'Crisp orange carrot with feathery green leafy top gently rocking',
      bg: '#FFF7ED',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M148 76 L176 46 M142 72 L152 38 M152 82 L188 70" stroke="#16A34A" stroke-width="7" stroke-linecap="round"/><path d="M134 68 C154 74 164 94 150 112 L72 190 C62 198 52 188 60 178 L114 82 C120 70 128 66 134 68 Z" fill="#F97316" stroke="#C2410C" stroke-width="3"/><path d="M114 104 L132 118 M96 128 L112 142 M80 152 L92 162" stroke="#C2410C" stroke-width="3" stroke-linecap="round"/></g>',
    },
    'cpk-334': {
      summary: 'Fresh crisp white radish with vibrant leafy green greens',
      bg: '#F0FDF4',
      css: CSS_ROCK,
      body: '<g class="rk"><ellipse cx="104" cy="64" rx="16" ry="28" transform="rotate(-20 104 64)" fill="#16A34A"/><ellipse cx="136" cy="64" rx="16" ry="28" transform="rotate(20 136 64)" fill="#22C55E"/><path d="M96 86 C96 76 144 76 144 86 L132 184 C128 200 112 200 108 184 Z" fill="#F8FAFC" stroke="#94A3B8" stroke-width="3"/><path d="M104 114 H126 M108 144 H128" stroke="#CBD5E1" stroke-width="3" stroke-linecap="round"/></g>',
    },
    'cpk-335': {
      summary: 'Crisp bundle of slender green vegetable beans gently swaying',
      bg: '#ECFDF5',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M74 186 Q96 120 108 58" stroke="#16A34A" stroke-width="14" stroke-linecap="round" fill="none"/><path d="M116 190 Q124 122 134 56" stroke="#22C55E" stroke-width="14" stroke-linecap="round" fill="none"/><path d="M156 184 Q152 122 160 64" stroke="#15803D" stroke-width="14" stroke-linecap="round" fill="none"/></g>',
    },
    'cpk-336': {
      summary: 'Plump ruby-purple beetroot/turnip with green leaf stalks',
      bg: '#FDF2F8',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M110 86 L94 46 M120 84 L120 40 M130 86 L146 46" stroke="#16A34A" stroke-width="7" stroke-linecap="round"/><path d="M120 80 C162 82 174 118 164 148 C154 172 132 182 120 202 C108 182 86 172 76 148 C66 118 78 82 120 80 Z" fill="#9D174D" stroke="#831843" stroke-width="3"/></g>',
    },
    'cpk-337': {
      summary: 'Neat bunch of slender green cluster beans tied together',
      bg: '#ECFDF5',
      css: CSS_ROCK,
      body: `<g class="rk">${[-22, -11, 0, 11, 22].map((dx, i) => `<rect x="${115 + dx}" y="${58 + (i % 2) * 8}" width="9" height="128" rx="4.5" fill="${i % 2 === 0 ? '#16A34A' : '#22C55E'}" stroke="#14532D" stroke-width="1.5"/>`).join('')}<rect x="88" y="118" width="64" height="10" rx="5" fill="#F59E0B"/></g>`,
    },
    'cpk-338': {
      summary: 'Fresh leafy green vegetables bunched neatly for cooking',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<g class="sw"><ellipse cx="88" cy="96" rx="28" ry="42" transform="rotate(-18 88 96)" fill="#16A34A"/><ellipse cx="152" cy="96" rx="28" ry="42" transform="rotate(18 152 96)" fill="#16A34A"/><ellipse cx="120" cy="86" rx="30" ry="46" fill="#22C55E"/><path d="M104 134 L114 196 M120 130 L120 198 M136 134 L126 196" stroke="#86EFAC" stroke-width="8" stroke-linecap="round"/><rect x="102" y="158" width="36" height="9" rx="4.5" fill="#DC2626"/></g>',
    },
    'cpk-339': {
      summary: 'Rich dark-green spinach leaves swaying freshly',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<g class="sw"><ellipse cx="94" cy="108" rx="30" ry="46" transform="rotate(-22 94 108)" fill="#15803D" stroke="#14532D" stroke-width="2.5"/><ellipse cx="146" cy="108" rx="30" ry="46" transform="rotate(22 146 108)" fill="#16A34A" stroke="#14532D" stroke-width="2.5"/><ellipse cx="120" cy="94" rx="28" ry="44" fill="#22C55E" stroke="#15803D" stroke-width="2.5"/><line x1="120" y1="136" x2="120" y2="196" stroke="#15803D" stroke-width="7" stroke-linecap="round"/></g>',
    },
    'cpk-340': {
      summary: 'Glossy deep-purple brinjal/eggplant with green calyx cap',
      bg: '#F5F3FF',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M120 74 C146 76 168 126 162 164 C156 192 84 192 78 164 C72 126 94 76 120 74 Z" fill="#6D28D9" stroke="#4C1D95" stroke-width="3"/><path d="M94 86 Q120 106 146 86 Q134 64 120 68 Q106 64 94 86 Z" fill="#16A34A"/><line x1="120" y1="68" x2="120" y2="48" stroke="#15803D" stroke-width="6" stroke-linecap="round"/><ellipse cx="102" cy="136" rx="7" ry="20" transform="rotate(-8 102 136)" fill="#DDD6FE" opacity=".45"/></g>',
    },
    'cpk-341': {
      summary: 'Maroon teardrop banana flower hanging gracefully from its stalk',
      bg: '#FFF1F2',
      css: CSS_SWAY,
      body: '<g class="sw"><line x1="120" y1="36" x2="120" y2="66" stroke="#15803D" stroke-width="7" stroke-linecap="round"/><path d="M120 62 C158 84 160 156 120 198 C80 156 82 84 120 62 Z" fill="#9F1239" stroke="#881337" stroke-width="3"/><path d="M120 66 C140 94 140 154 120 192 M120 66 C100 94 100 154 120 192" stroke="#FDA4AF" stroke-width="2.5" fill="none" opacity=".55"/></g>',
    },
    'cpk-342': {
      summary: 'Textured dark-green ridged bitter gourd gently rocking',
      bg: '#ECFDF5',
      css: CSS_ROCK,
      body: `<g class="rk"><ellipse cx="120" cy="126" rx="34" ry="68" transform="rotate(24 120 126)" fill="#15803D" stroke="#14532D" stroke-width="3"/>${[84, 108, 132, 156].map((y) => `<circle cx="${134 - (y - 84) * 0.4}" cy="${y}" r="6" fill="#22C55E"/><circle cx="${116 - (y - 84) * 0.4}" cy="${y + 8}" r="5.5" fill="#4ADE80"/>`).join('')}</g>`,
    },
    'cpk-343': {
      summary: 'Crisp green cucumber with fresh sliced cucumber rounds beside it',
      bg: '#ECFDF5',
      css: CSS_ROCK,
      body: '<g class="rk"><rect x="46" y="96" width="140" height="44" rx="22" transform="rotate(-24 116 118)" fill="#16A34A" stroke="#14532D" stroke-width="3"/><circle cx="164" cy="166" r="24" fill="#16A34A"/><circle cx="164" cy="166" r="19" fill="#DCFCE7"/><circle cx="158" cy="162" r="2.5" fill="#86EFAC"/><circle cx="170" cy="162" r="2.5" fill="#86EFAC"/><circle cx="164" cy="172" r="2.5" fill="#86EFAC"/></g>',
    },
    'cpk-344': {
      summary: 'Long slender green drumstick pods arranged cleanly',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<g class="sw"><rect x="88" y="42" width="12" height="156" rx="6" transform="rotate(-12 94 120)" fill="#16A34A" stroke="#14532D" stroke-width="2"/><rect x="116" y="38" width="12" height="164" rx="6" fill="#22C55E" stroke="#14532D" stroke-width="2"/><rect x="144" y="42" width="12" height="156" rx="6" transform="rotate(12 150 120)" fill="#15803D" stroke="#14532D" stroke-width="2"/></g>',
    },
    'cpk-345': {
      summary: 'Plump glossy red tomato with starry green leaf crown',
      bg: '#FEF2F2',
      css: CSS_ROCK,
      body: '<g class="rk"><ellipse cx="120" cy="134" rx="62" ry="52" fill="#EF4444" stroke="#B91C1C" stroke-width="3"/><path d="M120 82 L100 68 L114 84 L94 94 L118 90 L120 104 L126 90 L146 94 L128 84 L140 68 Z" fill="#16A34A"/><ellipse cx="94" cy="122" rx="10" ry="18" transform="rotate(-16 94 122)" fill="#FFF" opacity=".4"/></g>',
    },
    'cpk-346': {
      summary: 'Ribbed orange pumpkin with curved green stem rocking gently',
      bg: '#FFF7ED',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M120 84 Q124 58 138 56" stroke="#15803D" stroke-width="8" stroke-linecap="round" fill="none"/><ellipse cx="86" cy="136" rx="34" ry="50" fill="#EA580C" stroke="#9A3412" stroke-width="2.5"/><ellipse cx="154" cy="136" rx="34" ry="50" fill="#EA580C" stroke="#9A3412" stroke-width="2.5"/><ellipse cx="120" cy="136" rx="34" ry="54" fill="#F97316" stroke="#9A3412" stroke-width="2.5"/></g>',
    },
    'cpk-347': {
      summary: 'Large pale-green ash gourd (winter melon) with soft waxy bloom',
      bg: '#F0FDF4',
      css: CSS_ROCK,
      body: '<g class="rk"><ellipse cx="120" cy="130" rx="66" ry="54" fill="#BBF7D0" stroke="#4D7C0F" stroke-width="3"/><ellipse cx="120" cy="130" rx="46" ry="52" fill="none" stroke="#86EFAC" stroke-width="2.5"/><path d="M120 76 Q124 54 136 52" stroke="#15803D" stroke-width="7" stroke-linecap="round" fill="none"/></g>',
    },
    'cpk-348': {
      summary: 'Tapered green okra (lady’s finger) pods gently swaying',
      bg: '#ECFDF5',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M90 64 L106 64 L96 184 Q92 194 88 184 Z" fill="#16A34A" stroke="#14532D" stroke-width="2.5"/><path d="M114 54 L132 54 L126 186 Q122 198 118 186 Z" fill="#22C55E" stroke="#14532D" stroke-width="2.5"/><path d="M140 66 L156 66 L154 182 Q150 192 146 182 Z" fill="#15803D" stroke="#14532D" stroke-width="2.5"/></g>',
    },
    'cpk-349': {
      summary: 'Curved pale-striped green snake gourd hanging gracefully',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<g class="sw"><path d="M112 48 C154 78 78 134 148 188" stroke="#22C55E" stroke-width="20" stroke-linecap="round" fill="none"/><path d="M112 48 C154 78 78 134 148 188" stroke="#DCFCE7" stroke-width="5" stroke-dasharray="10 10" stroke-linecap="round" fill="none"/></g>',
    },
    'cpk-350': {
      summary: 'Long ribbed green ridge gourd gently rocking',
      bg: '#ECFDF5',
      css: CSS_ROCK,
      body: '<g class="rk"><ellipse cx="120" cy="126" rx="28" ry="72" transform="rotate(-24 120 126)" fill="#16A34A" stroke="#14532D" stroke-width="3"/><line x1="90" y1="62" x2="150" y2="190" stroke="#86EFAC" stroke-width="3"/><line x1="104" y1="56" x2="162" y2="182" stroke="#14532D" stroke-width="2"/></g>',
    },
    'cpk-352': {
      summary: 'Curved brown tamarind pod with visible bean segments',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: '<g class="rk"><path d="M62 152 C74 96 124 68 178 86 C168 118 136 132 114 156 C94 176 58 178 62 152 Z" fill="#92400E" stroke="#451A03" stroke-width="3"/><circle cx="92" cy="146" r="14" fill="#B45309"/><circle cx="122" cy="122" r="14" fill="#B45309"/><circle cx="152" cy="100" r="13" fill="#B45309"/></g>',
    },
    'cpk-353': {
      summary: 'Bright yellow lemon with fresh halved citrus slice',
      bg: '#FEFCE8',
      css: CSS_ROCK,
      body: '<g class="rk"><ellipse cx="106" cy="120" rx="52" ry="40" transform="rotate(-18 106 120)" fill="#FACC15" stroke="#CA8A04" stroke-width="3"/><circle cx="156" cy="158" r="30" fill="#FDE047" stroke="#CA8A04" stroke-width="3.5"/><circle cx="156" cy="158" r="22" fill="#FEF9C3"/><line x1="156" y1="136" x2="156" y2="180" stroke="#EAB308" stroke-width="2"/><line x1="134" y1="158" x2="178" y2="158" stroke="#EAB308" stroke-width="2"/></g>',
    },
    'cpk-354': {
      summary: 'Spotted woodland mushroom gently bobbing on grassy earth',
      bg: '#FFF1F2',
      css: CSS_FLOAT,
      body: '<g class="fl"><rect x="102" y="122" width="36" height="68" rx="14" fill="#FEF3C7" stroke="#D97706" stroke-width="2.5"/><path d="M52 128 C52 72 188 72 188 128 Z" fill="#EF4444" stroke="#B91C1C" stroke-width="3"/><circle cx="92" cy="102" r="9" fill="#FFF"/><circle cx="132" cy="92" r="11" fill="#FFF"/><circle cx="154" cy="112" r="7" fill="#FFF"/></g>',
    },
    'cpk-355': {
      summary: 'Aromatic sprig of paired glossy green curry leaves swaying softly',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: `<g class="sw"><path d="M56 184 Q120 120 184 56" stroke="#15803D" stroke-width="5" stroke-linecap="round" fill="none"/>${[0, 1, 2, 3].map((i) => `<ellipse cx="${86 + i * 24}" cy="${128 - i * 22}" rx="18" ry="8" transform="rotate(-65 ${86 + i * 24} ${128 - i * 22})" fill="#16A34A"/><ellipse cx="${112 + i * 24}" cy="${152 - i * 22}" rx="18" ry="8" transform="rotate(-15 ${112 + i * 24} ${152 - i * 22})" fill="#22C55E"/>`).join('')}</g>`,
    },
    'cpk-356': {
      summary: 'Heart-shaped glossy green betel leaf (paan) swaying gently',
      bg: '#ECFDF5',
      css: CSS_SWAY,
      body: '<g class="sw"><path d="M120 194 C64 152 54 96 86 72 C104 58 118 72 120 84 C122 72 136 58 154 72 C186 96 176 152 120 194 Z" fill="#16A34A" stroke="#14532D" stroke-width="3"/><line x1="120" y1="84" x2="120" y2="188" stroke="#86EFAC" stroke-width="3.5"/><path d="M120 118 Q94 114 84 128 M120 118 Q146 114 156 128" stroke="#86EFAC" stroke-width="2.5" fill="none"/></g>',
    },
    'cpk-357': {
      summary: 'Round brown areca/betel nut alongside a patterned cross-section half',
      bg: '#FEF3C7',
      css: CSS_ROCK,
      body: '<g class="rk"><circle cx="96" cy="126" r="38" fill="#92400E" stroke="#451A03" stroke-width="3"/><circle cx="152" cy="138" r="34" fill="#78350F" stroke="#451A03" stroke-width="3"/><circle cx="152" cy="138" r="25" fill="#FEF3C7"/><path d="M136 128 Q152 144 168 128 M136 148 Q152 134 168 148" stroke="#92400E" stroke-width="3" fill="none"/></g>',
    },
    'cpk-358': {
      summary: 'Traditional wholesome Indian thali meal radiating warm aromatic steam',
      bg: '#FFF7ED',
      css: CSS_STEAM,
      body: '<g class="st" stroke="#FB923C" stroke-width="4" stroke-linecap="round" fill="none"><path d="M96 66 Q90 50 98 36"/><path d="M144 66 Q138 50 146 36"/></g><circle cx="120" cy="138" r="72" fill="#E2E8F0" stroke="#64748B" stroke-width="4"/><circle cx="120" cy="138" r="60" fill="#F8FAFC"/><circle cx="120" cy="154" r="24" fill="#FFF" stroke="#CBD5E1" stroke-width="2"/><circle cx="88" cy="116" r="15" fill="#F59E0B"/><circle cx="122" cy="108" r="15" fill="#16A34A"/><circle cx="154" cy="118" r="14" fill="#EA580C"/>',
    },
    'cpk-359': {
      summary: 'Fluffy steaming white idlis served cleanly on a green banana leaf with chutney',
      bg: '#ECFDF5',
      css: CSS_STEAM,
      body: '<g class="st" stroke="#94A3B8" stroke-width="4" stroke-linecap="round" fill="none"><path d="M88 86 Q82 70 90 56"/><path d="M138 82 Q132 66 140 52"/></g><ellipse cx="120" cy="150" rx="84" ry="44" fill="#16A34A" stroke="#15803D" stroke-width="3"/><ellipse cx="88" cy="144" rx="28" ry="18" fill="#FFF" stroke="#CBD5E1" stroke-width="2.5"/><ellipse cx="136" cy="136" rx="28" ry="18" fill="#FFF" stroke="#CBD5E1" stroke-width="2.5"/><ellipse cx="152" cy="166" rx="18" ry="11" fill="#F97316"/>',
    },
    'cpk-360': {
      summary: 'Golden crispy rolled dosa radiating warm steam beside bowls of sambar and chutney',
      bg: '#FFFBEB',
      css: CSS_STEAM,
      body: '<g class="st" stroke="#FB923C" stroke-width="4" stroke-linecap="round" fill="none"><path d="M112 78 Q106 62 114 48"/><path d="M148 76 Q142 60 150 46"/></g><ellipse cx="120" cy="158" rx="86" ry="38" fill="#E2E8F0" stroke="#94A3B8" stroke-width="3"/><polygon points="50,152 192,114 196,158 54,174" fill="#D97706" stroke="#92400E" stroke-width="3" stroke-linejoin="round"/><ellipse cx="192" cy="136" rx="10" ry="22" fill="#FEF3C7" stroke="#92400E" stroke-width="2.5"/><circle cx="88" cy="176" r="14" fill="#EA580C"/><circle cx="124" cy="178" r="14" fill="#FFF" stroke="#CBD5E1" stroke-width="2"/>',
    },
  };

  const f = foods[id];
  if (f) {
    return { motionSummary: f.summary, svg: wrapSceneSvg(f.bg, f.css, f.body, title) };
  }
  return {
    motionSummary: `Fresh ${word.english.toLowerCase()} gently rocking`,
    svg: wrapSceneSvg(
      '#FFF7ED',
      CSS_ROCK,
      '<g class="rk"><circle cx="120" cy="126" r="52" fill="#F97316" stroke="#C2410C" stroke-width="3"/></g>',
      title,
    ),
  };
}
