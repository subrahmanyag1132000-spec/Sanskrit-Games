import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';
import { createSection3Exercises } from '../shared/abhyasaSection2And3Data.ts';

const OUT_DIR = 'public/assets/abhyasa-l10';

const SETTING_BGS: Record<string, string> = {
  garden: 'src/assets/images/aam_bg_garden_stage_1798624367097.jpg',
  courtyard: 'src/assets/images/aham_bg_courtyard_stage_1798605822345.jpg',
  schoolyard: 'src/assets/images/atra_bg_schoolyard_1798683939891.jpg',
  village: 'src/assets/images/atra_bg_village_1798683940629.jpg',
  riverside: 'src/assets/images/atra_bg_riverside_1798683940446.jpg',
  market: 'src/assets/images/atra_bg_market_1798683941563.jpg',
  park: 'src/assets/images/atra_bg_park_1798683941733.jpg',
  classroom: 'src/assets/images/atra_bg_classroom_1798683941351.jpg',
};

type SpatialMode =
  | 'location-here'
  | 'location-there'
  | 'location-where'
  | 'location-elsewhere'
  | 'location-everywhere';

const MODE_SHORT: Record<SpatialMode, string> = {
  'location-here': 'here',
  'location-there': 'there',
  'location-where': 'where',
  'location-elsewhere': 'else',
  'location-everywhere': 'every',
};

type Kind = 'male' | 'obj' | 'ani-banded' | 'ani-flat';
interface SheetSpec {
  src: string;
  kind: Kind;
  bottomCropRatio: number;
  subjects: [string, string, string, string, string];
  useColumnSplit?: boolean;
}

const SHEETS: SheetSpec[] = [
  {
    src: 'src/assets/images/sah_sheet1_chars_1798598701922.jpg',
    kind: 'male',
    bottomCropRatio: 0.99,
    subjects: ['male-balakah', 'male-vaidyah', 'male-arakshakah', 'male-shikshakah', 'male-krishakah'],
  },
  {
    src: 'src/assets/images/tat_sheet1_objs_1798599314416.jpg',
    kind: 'obj',
    bottomCropRatio: 1.0,
    subjects: ['obj-pustakam', 'obj-phalam', 'obj-pushpam', 'obj-griham', 'obj-vahanam'],
  },
  {
    src: 'src/assets/images/tat_sheet2_objs_1798599315792.jpg',
    kind: 'obj',
    bottomCropRatio: 1.0,
    subjects: ['obj-kandukam', 'obj-kamalam', 'obj-patram', 'obj-mandiram', 'obj-udyanam'],
  },
  {
    src: 'src/assets/images/tat_sheet3_objs_1798599317444.jpg',
    kind: 'obj',
    bottomCropRatio: 1.0,
    subjects: ['obj-vimanam', 'obj-chhatram', 'obj-chakram', 'obj-bhojanam', 'obj-jalam'],
  },
  {
    src: 'src/assets/images/vastu_sheet1_masc1_1798634447277.jpg',
    kind: 'obj',
    bottomCropRatio: 1.0,
    useColumnSplit: true,
    subjects: ['obj-dipah', 'obj-chamasah', 'obj-syutah', 'obj-ghatah', 'obj-darpana'],
  },
  {
    src: 'src/assets/images/vastu_sheet2_mixed_1798634447482.jpg',
    kind: 'obj',
    bottomCropRatio: 1.0,
    useColumnSplit: true,
    subjects: ['obj-vrkshah', 'obj-suryah', 'obj-akasha', 'obj-ghati', 'obj-lekhani'],
  },
  {
    src: 'src/assets/images/vastu_sheet3_fem_1798634447568.jpg',
    kind: 'obj',
    bottomCropRatio: 1.0,
    useColumnSplit: true,
    subjects: ['obj-utpithika', 'obj-kunchika', 'obj-petika', 'obj-naukah', 'obj-mala'],
  },
  {
    src: 'src/assets/images/asti_animals_sheet1_1798716815668.jpg',
    kind: 'ani-banded',
    bottomCropRatio: 1.0,
    useColumnSplit: true,
    subjects: ['ani-shunakah', 'ani-bidalah', 'ani-dhenuh', 'ani-ashvah', 'ani-shashakah'],
  },
  {
    src: 'src/assets/images/asti_animals_sheet2_1798716814842.jpg',
    kind: 'ani-flat',
    bottomCropRatio: 1.0,
    useColumnSplit: true,
    subjects: ['ani-gajah', 'ani-simhah', 'ani-vanarah', 'ani-mayurah', 'ani-shukah'],
  },
];

// ============================================================================
// FFmpeg & Resvg helpers
// ============================================================================

function getImageSize(srcPath: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const p = spawn('identify', ['-format', '%w %h', srcPath]);
    let out = '';
    p.stdout.on('data', (d) => (out += d.toString()));
    p.on('error', reject);
    p.on('close', (code) => {
      if (code === 0) {
        const [w, h] = out.trim().split(/\s+/).map(Number);
        resolve({ w, h });
      } else {
        reject(new Error(`identify failed for ${srcPath}`));
      }
    });
  });
}

function decodeToRgba(srcPath: string, width: number, height: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const args = [
      '-loglevel',
      'error',
      '-i',
      srcPath,
      '-frames:v',
      '1',
      '-vf',
      `scale=${width}:${height}:flags=lanczos`,
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      'pipe:1',
    ];
    const ff = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks: Buffer[] = [];
    let errText = '';
    ff.stdout.on('data', (d) => chunks.push(d));
    ff.stderr.on('data', (d) => (errText += d.toString()));
    ff.on('error', reject);
    ff.on('close', (code) => {
      if (code === 0) resolve(Buffer.concat(chunks));
      else reject(new Error(`decode failed for ${srcPath}: ${errText}`));
    });
  });
}

function encodeAnimatedWebp(
  frames: Buffer[],
  width: number,
  height: number,
  fps: number,
  quality: number,
  outPath: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const tmpPath = `${outPath}.tmp.webp`;
    const args = [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      `${width}x${height}`,
      '-r',
      String(fps),
      '-i',
      'pipe:0',
      '-c:v',
      'libwebp_anim',
      '-lossless',
      '0',
      '-quality',
      String(quality),
      '-compression_level',
      '5',
      '-preset',
      'picture',
      '-loop',
      '0',
      '-an',
      tmpPath,
    ];
    const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
    let errText = '';
    ff.stderr.on('data', (d) => (errText += d.toString()));
    ff.on('error', reject);
    ff.on('close', (code) => {
      if (code === 0 && fs.existsSync(tmpPath)) {
        fs.renameSync(tmpPath, outPath);
        resolve();
      } else {
        try {
          if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
        } catch {}
        reject(new Error(`ffmpeg exited ${code} for ${outPath}: ${errText}`));
      }
    });
    for (const f of frames) ff.stdin.write(f);
    ff.stdin.end();
  });
}

function renderSvgToRgba(svgStr: string, width: number, height: number): Buffer {
  const resvg = new Resvg(svgStr, {
    fitTo: { mode: 'width', value: width },
    font: { loadSystemFonts: true },
  });
  const rendered = resvg.render();
  const px = Buffer.from(rendered.pixels);
  // Resvg outputs premultiplied RGBA; un-premultiply so straight-alpha compositing stays luminous
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3];
    if (a > 0 && a < 255) {
      px[i] = Math.min(255, Math.round((px[i] * 255) / a));
      px[i + 1] = Math.min(255, Math.round((px[i + 1] * 255) / a));
      px[i + 2] = Math.min(255, Math.round((px[i + 2] * 255) / a));
    }
  }
  if (rendered.width === width && rendered.height === height) return px;
  const out = Buffer.alloc(width * height * 4, 0);
  const copyW = Math.min(width, rendered.width);
  const copyH = Math.min(height, rendered.height);
  for (let y = 0; y < copyH; y++) {
    px.copy(out, y * width * 4, y * rendered.width * 4, y * rendered.width * 4 + copyW * 4);
  }
  return out;
}

// ============================================================================
// Proven matting (sky-blue for characters, pastel-lilac for objects)
// ============================================================================

interface CutoutSprite {
  w: number;
  h: number;
  rgba: Buffer;
  kind: Kind;
}

function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function sampleRowBg(buf: Buffer, W: number, H: number): Array<[number, number, number]> {
  const rowBg: Array<[number, number, number]> = new Array(H);
  for (let y = 0; y < H; y++) {
    let rs = 0;
    let gs = 0;
    let bs = 0;
    let n = 0;
    for (let x = 0; x < 18; x++) {
      const i = (y * W + x) * 4;
      rs += buf[i];
      gs += buf[i + 1];
      bs += buf[i + 2];
      n++;
    }
    for (let x = W - 18; x < W; x++) {
      const i = (y * W + x) * 4;
      rs += buf[i];
      gs += buf[i + 1];
      bs += buf[i + 2];
      n++;
    }
    rowBg[y] = [rs / n, gs / n, bs / n];
  }
  return rowBg;
}

function cleanDiyaFlameHalo(sp: CutoutSprite): CutoutSprite {
  const rgba = Buffer.from(sp.rgba);
  const midY = sp.h * 0.56;
  for (let y = 0; y < sp.h; y++) {
    if (y > midY) break;
    for (let x = 0; x < sp.w; x++) {
      const i = (y * sp.w + x) * 4;
      if (rgba[i + 3] === 0) continue;
      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];
      const warmth = Math.min(r, g) - b;
      const isLav = b > g + 3 || (r > 195 && b > 175 && warmth < 28);
      if (isLav) {
        if (warmth <= 2 || (b - g >= 12 && r - g >= 4)) rgba[i + 3] = 0;
        else {
          const f = Math.max(0, Math.min(1, warmth / 28));
          rgba[i + 3] = Math.round(rgba[i + 3] * f * f);
        }
      }
    }
  }
  return { w: sp.w, h: sp.h, rgba, kind: sp.kind };
}

function buildAirSprite(): CutoutSprite {
  const size = 280;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 280" width="${size}" height="${size}">
    <defs>
      <linearGradient id="windA" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#E0F2FE" stop-opacity="0.25"/>
        <stop offset="50%" stop-color="#38BDF8"/>
        <stop offset="100%" stop-color="#0284C7"/>
      </linearGradient>
      <linearGradient id="windB" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.2"/>
        <stop offset="55%" stop-color="#7DD3FC"/>
        <stop offset="100%" stop-color="#0EA5E9"/>
      </linearGradient>
      <linearGradient id="leafG" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#86EFAC"/>
        <stop offset="100%" stop-color="#16A34A"/>
      </linearGradient>
      <filter id="softDrop" x="-15%" y="-15%" width="130%" height="130%">
        <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#0369A1" flood-opacity="0.25"/>
      </filter>
    </defs>
    <g filter="url(#softDrop)" fill="none" stroke-linecap="round">
      <path d="M 28 112 C 74 96, 128 116, 178 96 C 210 83, 232 62, 214 42 C 198 26, 170 40, 174 62" stroke="#FFFFFF" stroke-width="24" opacity="0.72"/>
      <path d="M 28 112 C 74 96, 128 116, 178 96 C 210 83, 232 62, 214 42 C 198 26, 170 40, 174 62" stroke="url(#windA)" stroke-width="14"/>
      <path d="M 18 152 C 76 138, 140 162, 206 146 C 238 138, 258 148, 252 170 C 246 190, 218 194, 210 176" stroke="#FFFFFF" stroke-width="24" opacity="0.76"/>
      <path d="M 18 152 C 76 138, 140 162, 206 146 C 238 138, 258 148, 252 170 C 246 190, 218 194, 210 176" stroke="url(#windB)" stroke-width="14"/>
      <path d="M 48 198 C 96 184, 140 202, 180 198 C 204 196, 216 216, 202 232 C 188 248, 166 240, 166 224" stroke="#FFFFFF" stroke-width="20" opacity="0.68"/>
      <path d="M 48 198 C 96 184, 140 202, 180 198 C 204 196, 216 216, 202 232 C 188 248, 166 240, 166 224" stroke="url(#windA)" stroke-width="11"/>
    </g>
    <g transform="translate(88 68) rotate(-28)">
      <path d="M -20 0 C -10 -14, 12 -14, 22 0 C 12 14, -10 14, -20 0 Z" fill="url(#leafG)" stroke="#FFFFFF" stroke-width="2.5"/>
      <path d="M -16 0 Q 2 -2 18 0" fill="none" stroke="#DCFCE7" stroke-width="2" stroke-linecap="round"/>
    </g>
    <g transform="translate(216 214) rotate(22) scale(0.8)">
      <path d="M -20 0 C -10 -14, 12 -14, 22 0 C 12 14, -10 14, -20 0 Z" fill="url(#leafG)" stroke="#FFFFFF" stroke-width="2.5"/>
      <path d="M -16 0 Q 2 -2 18 0" fill="none" stroke="#DCFCE7" stroke-width="2" stroke-linecap="round"/>
    </g>
    <circle cx="148" cy="60" r="6" fill="#FFFFFF" opacity="0.9"/>
    <circle cx="66" cy="230" r="5" fill="#E0F2FE" opacity="0.9"/>
    <circle cx="242" cy="112" r="7" fill="#FFFFFF" opacity="0.88"/>
  </svg>`;
  return { w: size, h: size, rgba: renderSvgToRgba(svg, size, size), kind: 'obj' };
}

function makeGhostSprite(src: CutoutSprite): CutoutSprite {
  const rgba = Buffer.allocUnsafe(src.rgba.length);
  for (let i = 0; i < src.rgba.length; i += 4) {
    const r = src.rgba[i];
    const g = src.rgba[i + 1];
    const b = src.rgba[i + 2];
    const a = src.rgba[i + 3];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    rgba[i] = Math.round(lum * 0.55 + r * 0.45);
    rgba[i + 1] = Math.round(lum * 0.55 + g * 0.45);
    rgba[i + 2] = Math.round(lum * 0.55 + b * 0.45);
    rgba[i + 3] = Math.round(a * 0.48);
  }
  return { w: src.w, h: src.h, rgba, kind: src.kind };
}

function extractCutouts(
  buf: Buffer,
  W: number,
  fullH: number,
  bottomCropRatio: number,
  kind: Kind,
  useColumnSplit = false,
): CutoutSprite[] {
  const H = Math.floor(fullH * bottomCropRatio);
  const rowBg = sampleRowBg(buf, W, H);
  const isObj = kind === 'obj';
  const visited = new Uint8Array(W * H);
  const isBg = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0;
  let tail = 0;

  const isBgCand = (x: number, y: number) => {
    const i = (y * W + x) * 4;
    const [br, bg, bb] = rowBg[y];
    const r = buf[i];
    const g = buf[i + 1];
    const b = buf[i + 2];
    const d = colorDist(r, g, b, br, bg, bb);
    if (isObj) return d <= 20 && r - g >= 6 && b - g >= 18 && b - r >= 10;
    if (d <= 30) return true;
    if (y > H * 0.8 && b >= g && b >= r && b - r >= 8 && Math.abs(g - (r + b) * 0.5) < 22 && d <= 80 && r > 110) {
      return true;
    }
    return false;
  };
  const push = (x: number, y: number) => {
    const idx = y * W + x;
    if (visited[idx] || !isBgCand(x, y)) return;
    visited[idx] = 1;
    isBg[idx] = 1;
    queue[tail++] = idx;
  };
  for (let x = 0; x < W; x++) {
    push(x, 0);
    push(x, H - 1);
  }
  for (let y = 0; y < H; y++) {
    push(0, y);
    push(W - 1, y);
  }
  while (head < tail) {
    const idx = queue[head++];
    const x = idx % W;
    const y = (idx - x) / W;
    if (x > 0) push(x - 1, y);
    if (x + 1 < W) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y + 1 < H) push(x, y + 1);
  }
  for (let y = 0; y < H; y++) {
    const [br, bg, bb] = rowBg[y];
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      if (isBg[idx]) continue;
      const i = idx * 4;
      const r = buf[i];
      const g = buf[i + 1];
      const b = buf[i + 2];
      const d = colorDist(r, g, b, br, bg, bb);
      if (isObj) {
        if (d <= 22 && r - g >= 8 && b - g >= 22 && b - r >= 14 && b - r <= 38) isBg[idx] = 1;
      } else {
        if (d <= 26 && b - r >= 22 && b >= g + 3) isBg[idx] = 1;
      }
    }
  }
  const out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    const [br, bg, bb] = rowBg[y];
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      const si = idx * 4;
      if (isBg[idx]) continue;
      let r = buf[si];
      let g = buf[si + 1];
      let b = buf[si + 2];
      let alpha = 255;
      const touches =
        (x > 0 && isBg[idx - 1]) ||
        (x + 1 < W && isBg[idx + 1]) ||
        (y > 0 && isBg[idx - W]) ||
        (y + 1 < H && isBg[idx + W]);
      if (touches) {
        const d = colorDist(r, g, b, br, bg, bb);
        if (d < 56) alpha = Math.max(0, Math.min(255, Math.round(((d - 18) / 38) * 255)));
        if (isObj && b > g + 8 && r > g + 2 && b >= r) {
          const sp = (b - g) * 0.45;
          b = Math.max(0, Math.round(b - sp));
          r = Math.max(0, Math.round(r - sp * 0.25));
        } else if (!isObj && b > r + 12 && b > g + 4) {
          const sp = (b - Math.max(r, g)) * 0.65;
          b = Math.max(0, Math.round(b - sp));
          g = Math.max(0, Math.round(g - sp * 0.25));
        }
      }
      out[si] = r;
      out[si + 1] = g;
      out[si + 2] = b;
      out[si + 3] = alpha;
    }
  }
  if (useColumnSplit) {
    const colMass = new Int32Array(W);
    for (let x = 0; x < W; x++) {
      let m = 0;
      for (let y = 0; y < H; y++) if (out[(y * W + x) * 4 + 3] > 28) m++;
      colMass[x] = m;
    }
    const cuts = [0];
    for (let b = 1; b <= 4; b++) {
      const center = Math.round((W * b) / 5);
      const lo = Math.max(cuts[cuts.length - 1] + 20, center - Math.round(W * 0.08));
      const hi = Math.min(W - 20, center + Math.round(W * 0.08));
      let bestX = center;
      let bestM = Infinity;
      for (let x = lo; x <= hi; x++) {
        if (colMass[x] < bestM) {
          bestM = colMass[x];
          bestX = x;
        }
      }
      cuts.push(bestX);
    }
    cuts.push(W);
    return Array.from({ length: 5 }, (_, s) => {
      const xStart = cuts[s];
      const xEnd = cuts[s + 1];
      let minX = xEnd;
      let maxX = xStart;
      let minY = H;
      let maxY = 0;
      for (let y = 0; y < H; y++) {
        for (let x = xStart; x < xEnd; x++) {
          if (out[(y * W + x) * 4 + 3] > 24) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      const pad = 4;
      minX = Math.max(xStart, minX - pad);
      maxX = Math.min(xEnd - 1, maxX + pad);
      minY = Math.max(0, minY - pad);
      maxY = Math.min(H - 1, maxY + pad);
      const sw = Math.max(1, maxX - minX + 1);
      const sh = Math.max(1, maxY - minY + 1);
      const rgba = Buffer.alloc(sw * sh * 4);
      for (let y = 0; y < sh; y++) {
        out.copy(rgba, y * sw * 4, ((minY + y) * W + minX) * 4, ((minY + y) * W + minX + sw) * 4);
      }
      return { w: sw, h: sh, rgba, kind };
    });
  }

  const labels = new Int32Array(W * H);
  interface Comp {
    id: number;
    mass: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    sumX: number;
  }
  const comps: Comp[] = [];
  const bfsQ = new Int32Array(W * H);
  let nextLabel = 1;
  for (let y0 = 0; y0 < H; y0++) {
    for (let x0 = 0; x0 < W; x0++) {
      const startIdx = y0 * W + x0;
      if (labels[startIdx] !== 0 || out[startIdx * 4 + 3] <= 20) continue;
      const cid = nextLabel++;
      let hPtr = 0;
      let tPtr = 0;
      bfsQ[tPtr++] = startIdx;
      labels[startIdx] = cid;
      let mass = 0;
      let minX = x0;
      let maxX = x0;
      let minY = y0;
      let maxY = y0;
      let sumX = 0;
      while (hPtr < tPtr) {
        const cur = bfsQ[hPtr++];
        const cx = cur % W;
        const cy = (cur - cx) / W;
        mass++;
        sumX += cx;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= W) continue;
            const nIdx = ny * W + nx;
            if (labels[nIdx] === 0 && out[nIdx * 4 + 3] > 20) {
              labels[nIdx] = cid;
              bfsQ[tPtr++] = nIdx;
            }
          }
        }
      }
      comps.push({ id: cid, mass, minX, maxX, minY, maxY, sumX });
    }
  }
  const main5 = [...comps]
    .sort((a, b) => b.mass - a.mass)
    .slice(0, 5)
    .sort((a, b) => a.sumX / a.mass - b.sumX / b.mass);
  const slotOf = new Int8Array(nextLabel).fill(-1);
  main5.forEach((c, s) => {
    slotOf[c.id] = s;
  });
  const maxGap = isObj ? 48 : 28;
  for (const c of comps) {
    if (slotOf[c.id] !== -1 || c.mass < 10) continue;
    let bestS = -1;
    let bestG = Infinity;
    for (let s = 0; s < 5; s++) {
      const m = main5[s];
      const g = Math.hypot(
        Math.max(0, c.minX - m.maxX, m.minX - c.maxX),
        Math.max(0, c.minY - m.maxY, m.minY - c.maxY),
      );
      if (g < bestG) {
        bestG = g;
        bestS = s;
      }
    }
    if (bestS >= 0 && bestG <= maxGap) slotOf[c.id] = bestS;
  }
  return Array.from({ length: 5 }, (_, s) => {
    let minX = W;
    let maxX = 0;
    let minY = H;
    let maxY = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (slotOf[labels[y * W + x]] === s) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const pad = 4;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(W - 1, maxX + pad);
    maxY = Math.min(H - 1, maxY + pad);
    const sw = Math.max(1, maxX - minX + 1);
    const sh = Math.max(1, maxY - minY + 1);
    const rgba = Buffer.alloc(sw * sh * 4);
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const idx = (minY + y) * W + (minX + x);
        if (slotOf[labels[idx]] === s) {
          const di = (y * sw + x) * 4;
          const si = idx * 4;
          rgba[di] = out[si];
          rgba[di + 1] = out[si + 1];
          rgba[di + 2] = out[si + 2];
          rgba[di + 3] = out[si + 3];
        }
      }
    }
    return { w: sw, h: sh, rgba, kind };
  });
}

// ============================================================================
// Bilinear compositors & spatial overlays
// ============================================================================

function blitRaw(
  canvas: Buffer,
  cw: number,
  ch: number,
  sp: CutoutSprite,
  x0: number,
  y0: number,
  dw: number,
  dh: number,
  alphaMult = 1,
): void {
  for (let dy = 0; dy < dh; dy++) {
    const cy = y0 + dy;
    if (cy < 0 || cy >= ch) continue;
    const sy = Math.min(sp.h - 1, Math.max(0, (dy / dh) * (sp.h - 1)));
    const sy0 = Math.floor(sy);
    const sy1 = Math.min(sp.h - 1, sy0 + 1);
    const fy = sy - sy0;
    for (let dx = 0; dx < dw; dx++) {
      const cx = x0 + dx;
      if (cx < 0 || cx >= cw) continue;
      const sx = Math.min(sp.w - 1, Math.max(0, (dx / dw) * (sp.w - 1)));
      const sx0 = Math.floor(sx);
      const sx1 = Math.min(sp.w - 1, sx0 + 1);
      const fx = sx - sx0;
      const i00 = (sy0 * sp.w + sx0) * 4;
      const i10 = (sy0 * sp.w + sx1) * 4;
      const i01 = (sy1 * sp.w + sx0) * 4;
      const i11 = (sy1 * sp.w + sx1) * 4;
      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;
      const sa =
        (sp.rgba[i00 + 3] * w00 +
          sp.rgba[i10 + 3] * w10 +
          sp.rgba[i01 + 3] * w01 +
          sp.rgba[i11 + 3] * w11) *
        alphaMult;
      if (sa <= 2) continue;
      const rawSa =
        sp.rgba[i00 + 3] * w00 +
        sp.rgba[i10 + 3] * w10 +
        sp.rgba[i01 + 3] * w01 +
        sp.rgba[i11 + 3] * w11;
      const alpha = Math.min(1, sa / 255);
      const inv = 1 - alpha;
      const denom = Math.max(1, rawSa);
      const sr =
        (sp.rgba[i00] * sp.rgba[i00 + 3] * w00 +
          sp.rgba[i10] * sp.rgba[i10 + 3] * w10 +
          sp.rgba[i01] * sp.rgba[i01 + 3] * w01 +
          sp.rgba[i11] * sp.rgba[i11 + 3] * w11) /
        denom;
      const sg =
        (sp.rgba[i00 + 1] * sp.rgba[i00 + 3] * w00 +
          sp.rgba[i10 + 1] * sp.rgba[i10 + 3] * w10 +
          sp.rgba[i01 + 1] * sp.rgba[i01 + 3] * w01 +
          sp.rgba[i11 + 1] * sp.rgba[i11 + 3] * w11) /
        denom;
      const sb =
        (sp.rgba[i00 + 2] * sp.rgba[i00 + 3] * w00 +
          sp.rgba[i10 + 2] * sp.rgba[i10 + 3] * w10 +
          sp.rgba[i01 + 2] * sp.rgba[i01 + 3] * w01 +
          sp.rgba[i11 + 2] * sp.rgba[i11 + 3] * w11) /
        denom;
      const di = (cy * cw + cx) * 4;
      canvas[di] = Math.round(sr * alpha + canvas[di] * inv);
      canvas[di + 1] = Math.round(sg * alpha + canvas[di + 1] * inv);
      canvas[di + 2] = Math.round(sb * alpha + canvas[di + 2] * inv);
      canvas[di + 3] = 255;
    }
  }
}

function blitCentered(
  canvas: Buffer,
  cw: number,
  ch: number,
  sp: CutoutSprite,
  cx: number,
  cy: number,
  maxW: number,
  maxH: number,
  scaleMult = 1,
  alphaMult = 1,
): void {
  const s = Math.min(maxW / sp.w, maxH / sp.h) * scaleMult;
  const dw = Math.max(1, Math.round(sp.w * s));
  const dh = Math.max(1, Math.round(sp.h * s));
  blitRaw(canvas, cw, ch, sp, Math.round(cx - dw / 2), Math.round(cy - dh / 2), dw, dh, alphaMult);
}

function alphaOver(dst: Buffer, overlay: Buffer, len: number): void {
  for (let i = 0; i < len; i += 4) {
    const oa = overlay[i + 3];
    if (oa === 0) continue;
    if (oa === 255) {
      dst[i] = overlay[i];
      dst[i + 1] = overlay[i + 1];
      dst[i + 2] = overlay[i + 2];
      dst[i + 3] = 255;
    } else {
      const a = oa / 255;
      const inv = 1 - a;
      dst[i] = Math.round(overlay[i] * a + dst[i] * inv);
      dst[i + 1] = Math.round(overlay[i + 1] * a + dst[i + 1] * inv);
      dst[i + 2] = Math.round(overlay[i + 2] * a + dst[i + 2] * inv);
      dst[i + 3] = 255;
    }
  }
}

function easeWave(phase: number): number {
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * phase);
}

function pinIconSvg(cx: number, cy: number, color: string, scale = 1): string {
  return `<g transform="translate(${cx} ${cy.toFixed(1)}) scale(${scale.toFixed(3)})">
    <ellipse cx="0" cy="40" rx="20" ry="6" fill="#0F172A" opacity="0.22"/>
    <path d="M 0 -36 C -22 -36, -34 -18, -34 0 C -34 24, 0 42, 0 42 C 0 42, 34 24, 34 0 C 34 -18, 22 -36, 0 -36 Z"
          fill="${color}" stroke="#FFFFFF" stroke-width="6"/>
    <circle cx="0" cy="-2" r="11" fill="#FFFFFF"/>
  </g>`;
}

function sparkleSvg(cx: number, cy: number, r: number, color: string, op: number): string {
  const k = r * 0.28;
  return `<path transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})" fill="${color}" opacity="${op.toFixed(3)}"
    d="M 0 ${-r} L ${k} ${-k} L ${r} 0 L ${k} ${k} L 0 ${r} L ${-k} ${k} L ${-r} 0 L ${-k} ${-k} Z"/>`;
}

// ============================================================================
// Pure, zero-text visual overlays for all 5 Abhyāsa 1.10 location modes
// ============================================================================

function buildHereUnderlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const pulseRx = (210 + 24 * phase).toFixed(1);
  const pulseRy = (56 + 7 * phase).toFixed(1);
  const pulseOp = Math.max(0.12, 0.72 * (1 - phase)).toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <!-- Soft unified ground shadow uniting child + nearby object -->
    <ellipse cx="182" cy="510" rx="92" ry="22" fill="#0F172A" opacity="0.22"/>
    <ellipse cx="428" cy="488" rx="118" ry="28" fill="#0F172A" opacity="0.24"/>
    <!-- Bright emerald proximity zone encompassing child and object together (HERE) -->
    <ellipse cx="316" cy="488" rx="224" ry="58" fill="#22C55E" opacity="0.16"/>
    <ellipse cx="316" cy="488" rx="${pulseRx}" ry="${pulseRy}" fill="none" stroke="#4ADE80" stroke-width="6" opacity="${pulseOp}"/>
    <ellipse cx="316" cy="488" rx="206" ry="52" fill="none" stroke="#16A34A" stroke-width="5.5" opacity="${(0.84 + 0.14 * wave).toFixed(3)}"/>
    <!-- Short glowing spotlight glow behind the near object -->
    <radialGradient id="hereGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#DCFCE7" stop-opacity="0.70"/>
      <stop offset="100%" stop-color="#22C55E" stop-opacity="0"/>
    </radialGradient>
    <circle cx="428" cy="368" r="142" fill="url(#hereGlow)"/>
  </svg>`;
}

function buildHereOverlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const pinY = 178 - 10 * wave;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <!-- Animated emerald location pin right above the nearby object -->
    ${pinIconSvg(428, pinY, '#16A34A', 0.96 + 0.08 * wave)}
    <!-- Crisp downward arrow right beneath pin pointing at the object -->
    <path d="M 428 ${(pinY + 52).toFixed(1)} L 428 ${(pinY + 72).toFixed(1)}" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round"/>
    <path d="M 428 ${(pinY + 52).toFixed(1)} L 428 ${(pinY + 72).toFixed(1)}" stroke="#16A34A" stroke-width="6" stroke-linecap="round"/>
    ${sparkleSvg(548, 250 - 8 * wave, 16, '#4ADE80', 0.55 + 0.4 * wave)}
    ${sparkleSvg(322, 232 - 6 * wave, 12, '#86EFAC', 0.45 + 0.4 * wave)}
  </svg>`;
}

function buildThereUnderlaySvg(w: number, h: number, phase: number): string {
  const dashOffset = (-phase * 48).toFixed(1);
  const pulseRx = (98 + 20 * phase).toFixed(1);
  const pulseRy = (28 + 6 * phase).toFixed(1);
  const pulseOp = Math.max(0.12, 0.78 * (1 - phase)).toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <ellipse cx="164" cy="510" rx="88" ry="20" fill="#0F172A" opacity="0.22"/>
    <ellipse cx="834" cy="340" rx="74" ry="18" fill="#0F172A" opacity="0.22"/>
    <!-- Sky-blue distant focus ring -->
    <ellipse cx="834" cy="336" rx="92" ry="26" fill="#0284C7" opacity="0.18"/>
    <ellipse cx="834" cy="336" rx="${pulseRx}" ry="${pulseRy}" fill="none" stroke="#38BDF8" stroke-width="5.5" opacity="${pulseOp}"/>
    <ellipse cx="834" cy="336" rx="88" ry="24" fill="none" stroke="#0284C7" stroke-width="5" opacity="0.92"/>
    <!-- Long sweeping dashed distance trajectory arc from child (near left) to distant spot (far right) -->
    <path d="M 278 362 Q 530 228 746 286" fill="none" stroke="#FFFFFF" stroke-width="14" stroke-linecap="round" stroke-dasharray="18 22" stroke-dashoffset="${dashOffset}" opacity="0.72"/>
    <path d="M 278 362 Q 530 228 746 286" fill="none" stroke="#0284C7" stroke-width="8" stroke-linecap="round" stroke-dasharray="18 22" stroke-dashoffset="${dashOffset}" opacity="0.95"/>
    <!-- Arrowhead pointing right toward the far object -->
    <polygon points="758,290 726,268 724,302" fill="#FFFFFF"/>
    <polygon points="752,289 729,274 727,298" fill="#0284C7"/>
  </svg>`;
}

function buildThereOverlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const pinY = 148 - 9 * wave;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    ${pinIconSvg(834, pinY, '#0284C7', 0.92 + 0.08 * wave)}
    ${sparkleSvg(918, 210 - 7 * wave, 14, '#38BDF8', 0.55 + 0.4 * wave)}
  </svg>`;
}

function buildWhereUnderlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const dashOffset = (phase * 40).toFixed(1);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <ellipse cx="176" cy="510" rx="90" ry="20" fill="#0F172A" opacity="0.22"/>
    <!-- Soft misty empty search spotlight in center-right -->
    <radialGradient id="whereHalo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#EDE9FE" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#7C3AED" stop-opacity="0"/>
    </radialGradient>
    <circle cx="596" cy="316" r="${(158 + 10 * wave).toFixed(1)}" fill="url(#whereHalo)"/>
    <circle cx="596" cy="316" r="126" fill="#FFFFFF" fill-opacity="0.30" stroke="#7C3AED" stroke-width="6.5" stroke-dasharray="16 12" stroke-dashoffset="${dashOffset}"/>
    <ellipse cx="596" cy="462" rx="112" ry="24" fill="none" stroke="#7C3AED" stroke-width="4" stroke-dasharray="12 10" opacity="0.65"/>
  </svg>`;
}

function buildWhereOverlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const bob = -8 * wave;
  const sc = 0.95 + 0.08 * wave;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <!-- Purple question badge placed cleanly at upper-right rim so the object inside stays 100% visible! -->
    <g transform="translate(706 ${(204 + bob).toFixed(1)}) scale(${sc.toFixed(3)})">
      <circle cx="0" cy="5" r="46" fill="#2E1065" opacity="0.22"/>
      <circle cx="0" cy="0" r="42" fill="#7C3AED" stroke="#FFFFFF" stroke-width="7"/>
      <path d="M -13 -11 C -13 -21, -6 -27, 2 -27 C 11 -27, 17 -21, 17 -13 C 17 -6, 12 -2, 6 2 C 2 4, 1 7, 1 12"
            fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round"/>
      <circle cx="1" cy="23" r="5.5" fill="#FFFFFF"/>
    </g>
    <!-- Floating sparkles around the search spot -->
    ${sparkleSvg(462, 232 - bob * 0.5, 13, '#C4B5FD', 0.45 + 0.4 * wave)}
    <!-- Small speech-bubble ? beside curious child -->
    <g transform="translate(310 ${(176 + bob * 0.5).toFixed(1)})">
      <circle cx="0" cy="0" r="28" fill="#FFFFFF" stroke="#7C3AED" stroke-width="4.5"/>
      <path d="M -8 -7 C -8 -14, -4 -17, 1 -17 C 6 -17, 10 -14, 10 -8 C 10 -4, 7 -1, 3 1 C 1 2, 0 4, 0 7"
            fill="none" stroke="#7C3AED" stroke-width="5.5" stroke-linecap="round"/>
      <circle cx="0" cy="14" r="3.4" fill="#7C3AED"/>
    </g>
  </svg>`;
}

function buildElsewhereUnderlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const arrowShift = 10 * wave;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <ellipse cx="176" cy="510" rx="90" ry="20" fill="#0F172A" opacity="0.22"/>
    <!-- Empty "NOT here" dashed red circle right next to child -->
    <ellipse cx="428" cy="466" rx="96" ry="22" fill="#FEE2E2" fill-opacity="0.34" stroke="#DC2626" stroke-width="4.5" stroke-dasharray="12 8"/>
    <circle cx="428" cy="364" r="78" fill="#FFFFFF" fill-opacity="0.22" stroke="#DC2626" stroke-width="5" stroke-dasharray="12 10"/>
    <!-- Gentle red X inside the empty near spot -->
    <g stroke-linecap="round" opacity="0.86">
      <line x1="398" y1="334" x2="458" y2="394" stroke="#FFFFFF" stroke-width="16"/>
      <line x1="458" y1="334" x2="398" y2="394" stroke="#FFFFFF" stroke-width="16"/>
      <line x1="398" y1="334" x2="458" y2="394" stroke="#DC2626" stroke-width="9"/>
      <line x1="458" y1="334" x2="398" y2="394" stroke="#DC2626" stroke-width="9"/>
    </g>
    <!-- Animated bold orange directional chevron pointing AWAY off-frame -->
    <g transform="translate(${(586 + arrowShift).toFixed(1)} 338)">
      <path d="M -30 -18 L 42 -18 L 42 -42 L 96 0 L 42 42 L 42 18 L -30 18 Z"
            fill="#F97316" stroke="#FFFFFF" stroke-width="7" stroke-linejoin="round"/>
    </g>
    <!-- Cloud/portal badge on far right edge signifying "SOMEWHERE ELSE" -->
    <g transform="translate(838 228)">
      <circle cx="0" cy="4" r="106" fill="#7C2D12" opacity="0.20"/>
      <circle cx="0" cy="0" r="100" fill="#FFF7ED" fill-opacity="0.94" stroke="#F97316" stroke-width="8" stroke-dasharray="18 10"/>
    </g>
  </svg>`;
}

function buildElsewhereOverlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const arrowShift = 8 * wave;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <!-- Small outward arrow right beside the off-scene bubble emphasizing "elsewhere beyond here" -->
    <g transform="translate(${(948 + arrowShift).toFixed(1)} 228)">
      <path d="M -10 -20 L 22 0 L -10 20" fill="none" stroke="#FFFFFF" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M -10 -20 L 22 0 L -10 20" fill="none" stroke="#EA580C" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    ${sparkleSvg(760, 128 - 6 * wave, 14, '#FB923C', 0.5 + 0.4 * wave)}
  </svg>`;
}

function buildEverywhereUnderlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const rPulseNum = 288 + 18 * wave;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <!-- Soft golden sunlit halo embracing the entire panoramic scene -->
    <radialGradient id="everyGlow" cx="50%" cy="46%" r="58%">
      <stop offset="0%" stop-color="#FEF3C7" stop-opacity="0.45"/>
      <stop offset="62%" stop-color="#FDE68A" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/>
    </radialGradient>
    <rect x="0" y="0" width="1024" height="576" fill="url(#everyGlow)"/>
    <ellipse cx="512" cy="290" rx="${(rPulseNum * 1.38).toFixed(1)}" ry="${(rPulseNum * 0.72).toFixed(1)}"
             fill="none" stroke="#F59E0B" stroke-width="4.5" stroke-dasharray="14 14" opacity="0.58"/>
    <ellipse cx="512" cy="516" rx="92" ry="20" fill="#0F172A" opacity="0.22"/>
  </svg>`;
}

function buildEverywhereOverlaySvg(w: number, h: number, subjId: string, phase: number): string {
  const wave = easeWave(phase);
  let extra = '';
  if (subjId === 'obj-suryah' || subjId === 'obj-prakashah') {
    const rot = (phase * 15).toFixed(2);
    extra = `<g transform="translate(512 246) rotate(${rot})" opacity="${(0.32 + 0.16 * wave).toFixed(3)}">
      ${Array.from({ length: 12 }, (_, i) => {
        const ang = i * 30;
        return `<polygon transform="rotate(${ang})" points="0,-54 -24,-540 24,-540" fill="#FDE047"/>`;
      }).join('')}
    </g>`;
  } else if (subjId === 'obj-vayuh') {
    const dx = (-24 + 48 * wave).toFixed(1);
    extra = `<g transform="translate(${dx} 0)" fill="none" stroke-linecap="round" opacity="${(0.45 + 0.25 * wave).toFixed(3)}">
      <path d="M 40 120 Q 260 80 480 120 T 940 110" stroke="#FFFFFF" stroke-width="9"/>
      <path d="M 70 280 Q 290 240 540 280 T 980 265" stroke="#BAE6FD" stroke-width="8"/>
      <path d="M 30 430 Q 260 390 500 430 T 960 410" stroke="#FFFFFF" stroke-width="7"/>
    </g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    ${extra}
    ${sparkleSvg(146, 98 - 8 * wave, 15, '#FDE047', 0.65 + 0.32 * wave)}
    ${sparkleSvg(882, 102 + 6 * wave, 15, '#FEF08A', 0.62 + 0.34 * wave)}
    ${sparkleSvg(320, 446 - 7 * wave, 13, '#FBBF24', 0.55 + 0.35 * wave)}
    ${sparkleSvg(712, 438 + 5 * wave, 13, '#FDE047', 0.58 + 0.35 * wave)}
  </svg>`;
}

const EVERYWHERE_SPOTS: Array<{ x: number; y: number; size: number; phaseOff: number }> = [
  { x: 162, y: 142, size: 128, phaseOff: 0.0 },
  { x: 512, y: 108, size: 142, phaseOff: 0.16 },
  { x: 862, y: 144, size: 128, phaseOff: 0.33 },
  { x: 144, y: 344, size: 136, phaseOff: 0.5 },
  { x: 880, y: 346, size: 136, phaseOff: 0.66 },
  { x: 294, y: 458, size: 124, phaseOff: 0.8 },
  { x: 730, y: 458, size: 124, phaseOff: 0.24 },
];

// ============================================================================
// Per-column lavender matting for animal sprite sheets + golden light sprite
// ============================================================================

function isAnimalLavBg(r: number, g: number, b: number, br: number, bg: number, bb: number, tol: number): boolean {
  const d = colorDist(r, g, b, br, bg, bb);
  return d <= tol && r - g >= 6 && b - g >= 16 && b - r >= 8;
}

function matteAnimalSlice(buf: Buffer, W: number, H: number, x0: number, x1: number): CutoutSprite {
  const sw = x1 - x0;
  const rowBg: Array<[number, number, number]> = new Array(H);
  const margin = Math.min(14, Math.max(4, Math.floor(sw * 0.06)));
  for (let y = 0; y < H; y++) {
    let rs = 0, gs = 0, bs = 0, n = 0;
    for (let dx = 0; dx < margin; dx++) {
      const il = (y * W + (x0 + dx)) * 4;
      const ir = (y * W + (x1 - 1 - dx)) * 4;
      rs += buf[il] + buf[ir]; gs += buf[il + 1] + buf[ir + 1]; bs += buf[il + 2] + buf[ir + 2]; n += 2;
    }
    rowBg[y] = [rs / n, gs / n, bs / n];
  }
  const visited = new Uint8Array(sw * H);
  const isBg = new Uint8Array(sw * H);
  const queue = new Int32Array(sw * H);
  let head = 0, tail = 0;
  const cand = (lx: number, y: number) => {
    const i = (y * W + (x0 + lx)) * 4;
    const [br, bg, bb] = rowBg[y];
    const r = buf[i], g = buf[i + 1], b = buf[i + 2];
    if (isAnimalLavBg(r, g, b, br, bg, bb, 26)) return true;
    const d = colorDist(r, g, b, br, bg, bb);
    if (y > H * 0.62 && d <= 44 && b >= r + 12 && b >= g + 18 && r > 150) return true;
    return false;
  };
  const push = (lx: number, y: number) => {
    const idx = y * sw + lx;
    if (visited[idx] || !cand(lx, y)) return;
    visited[idx] = 1; isBg[idx] = 1; queue[tail++] = idx;
  };
  for (let lx = 0; lx < sw; lx++) { push(lx, 0); push(lx, H - 1); }
  for (let y = 0; y < H; y++) { push(0, y); push(sw - 1, y); }
  while (head < tail) {
    const idx = queue[head++], lx = idx % sw, y = (idx - lx) / sw;
    if (lx > 0) push(lx - 1, y); if (lx + 1 < sw) push(lx + 1, y);
    if (y > 0) push(lx, y - 1); if (y + 1 < H) push(lx, y + 1);
  }
  for (let y = 0; y < H; y++) {
    const [br, bg, bb] = rowBg[y];
    for (let lx = 0; lx < sw; lx++) {
      const idx = y * sw + lx;
      if (isBg[idx]) continue;
      const i = (y * W + (x0 + lx)) * 4;
      if (isAnimalLavBg(buf[i], buf[i + 1], buf[i + 2], br, bg, bb, 24)) isBg[idx] = 1;
    }
  }
  let minX = sw, maxX = -1, minY = H, maxY = -1;
  const full = Buffer.alloc(sw * H * 4);
  for (let y = 0; y < H; y++) {
    const [br, bg, bb] = rowBg[y];
    for (let lx = 0; lx < sw; lx++) {
      const idx = y * sw + lx;
      if (isBg[idx]) continue;
      const si = (y * W + (x0 + lx)) * 4;
      let r = buf[si], g = buf[si + 1], b = buf[si + 2], alpha = 255;
      const touches = (lx > 0 && isBg[idx - 1]) || (lx + 1 < sw && isBg[idx + 1]) || (y > 0 && isBg[idx - sw]) || (y + 1 < H && isBg[idx + sw]);
      if (touches) {
        const d = colorDist(r, g, b, br, bg, bb);
        if (d < 56) alpha = Math.max(0, Math.min(255, Math.round(((d - 16) / 40) * 255)));
        if (b > g + 8 && r > g + 2 && b >= r) {
          const sp = (b - g) * 0.48; b = Math.max(0, Math.round(b - sp)); r = Math.max(0, Math.round(r - sp * 0.25));
        }
      }
      if (alpha > 20) {
        if (lx < minX) minX = lx; if (lx > maxX) maxX = lx;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      const di = idx * 4;
      full[di] = r; full[di + 1] = g; full[di + 2] = b; full[di + 3] = alpha;
    }
  }
  if (maxX < minX || maxY < minY) return { w: 1, h: 1, rgba: Buffer.alloc(4), kind: 'obj' };
  const pad = 4;
  minX = Math.max(0, minX - pad); maxX = Math.min(sw - 1, maxX + pad);
  minY = Math.max(0, minY - pad); maxY = Math.min(H - 1, maxY + pad);
  const cw = maxX - minX + 1, ch = maxY - minY + 1;
  const rgba = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) full.copy(rgba, y * cw * 4, ((minY + y) * sw + minX) * 4, ((minY + y) * sw + minX + cw) * 4);
  return { w: cw, h: ch, rgba, kind: 'obj' };
}

function buildLightSprite(): CutoutSprite {
  const S = 220;
  const rays = Array.from({ length: 8 }, (_, i) =>
    `<polygon transform="rotate(${i * 45})" points="-9,-48 9,-48 0,-96" fill="#FBBF24" opacity="0.92"/>`,
  ).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}">
    <defs><radialGradient id="lg" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFFFFF"/>
      <stop offset="45%" stop-color="#FEF08A"/>
      <stop offset="85%" stop-color="#F59E0B" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/>
    </radialGradient></defs>
    <circle cx="${S / 2}" cy="${S / 2}" r="102" fill="url(#lg)"/>
    <g transform="translate(${S / 2} ${S / 2})">${rays}</g>
    <circle cx="${S / 2}" cy="${S / 2}" r="42" fill="#FEF08A" stroke="#FFFFFF" stroke-width="6"/>
  </svg>`;
  return { w: S, h: S, rgba: renderSvgToRgba(svg, S, S), kind: 'obj' };
}

// ============================================================================
// Main builder for Abhyāsa 1.10 (atra-tatra-kutra) — Simplified & HD 1024×576!
// ============================================================================

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const t0 = Date.now();

  const sec3 = createSection3Exercises();
  const l10 = sec3.find((e) => e.id === 'atra-tatra-kutra');
  if (!l10) throw new Error('atra-tatra-kutra not found in createSection3Exercises()');

  const neededSubjs = new Set<string>(['male-balakah']);
  const optMap = new Map<
    string,
    { key: string; mode: SpatialMode; settingId: string; subjId: string }
  >();
  const questionAnimEntries: Record<string, string> = {};
  const optionAnimEntries: Record<string, string> = {};

  for (const q of l10.questions) {
    neededSubjs.add(q.questionMedia.subjectId!);
    const qFilename = `s-q-${q.id}.webp`;
    const qUrl = `/assets/abhyasa-l10/${qFilename}`;
    q.questionMedia.type = 'image';
    q.questionMedia.url = qUrl;
    q.questionMedia.animatedClip = true;
    questionAnimEntries[`atra-tatra-kutra::${q.id}`] = qUrl;

    for (const o of q.options) {
      const om = o.media;
      neededSubjs.add(om.subjectId!);
      const mode = om.spatialMode as SpatialMode;
      const key = `${MODE_SHORT[mode]}-${om.subjectId}`;
      const oUrl = `/assets/abhyasa-l10/s-opt-${key}.webp`;
      om.type = 'image';
      om.url = oUrl;
      om.animatedClip = true;
      optionAnimEntries[`atra-tatra-kutra::${q.id}::${o.id}`] = oUrl;
      optMap.set(key, { key, mode, settingId: om.settingId!, subjId: om.subjectId! });
    }
  }

  console.log(`[1/4] Extracting crisp HD sprites for ${neededSubjs.size} subjects (objects + animals + air + light)...`);
  const spriteMap = new Map<string, CutoutSprite>();
  const ghostMap = new Map<string, CutoutSprite>();
  for (const sheet of SHEETS) {
    if (!sheet.subjects.some((s) => neededSubjs.has(s))) continue;
    const { w, h } = await getImageSize(sheet.src);
    const raw = await decodeToRgba(sheet.src, w, h);
    let cutouts: CutoutSprite[];
    if (sheet.kind === 'ani-banded') {
      cutouts = Array.from({ length: 5 }, (_, s) =>
        matteAnimalSlice(raw, w, h, Math.round((w * s) / 5), Math.round((w * (s + 1)) / 5)),
      );
    } else if (sheet.kind === 'ani-flat') {
      const whole = matteAnimalSlice(raw, w, h, 0, w);
      const colMass = new Int32Array(whole.w);
      for (let x = 0; x < whole.w; x++) {
        let m = 0;
        for (let y = 0; y < whole.h; y++) if (whole.rgba[(y * whole.w + x) * 4 + 3] > 28) m++;
        colMass[x] = m;
      }
      const cuts = [0];
      for (let b = 1; b <= 4; b++) {
        const center = Math.round((whole.w * b) / 5);
        const lo = Math.max(cuts[cuts.length - 1] + 20, center - Math.round(whole.w * 0.08));
        const hi = Math.min(whole.w - 20, center + Math.round(whole.w * 0.08));
        let bestX = center, bestM = Infinity;
        for (let x = lo; x <= hi; x++) if (colMass[x] < bestM) { bestM = colMass[x]; bestX = x; }
        cuts.push(bestX);
      }
      cuts.push(whole.w);
      cutouts = Array.from({ length: 5 }, (_, s) => {
        const xs = cuts[s], xe = cuts[s + 1];
        let minX = xe, maxX = xs, minY = whole.h, maxY = 0;
        for (let y = 0; y < whole.h; y++) for (let x = xs; x < xe; x++) if (whole.rgba[(y * whole.w + x) * 4 + 3] > 24) {
          if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
        const pad = 4; minX = Math.max(xs, minX - pad); maxX = Math.min(xe - 1, maxX + pad);
        minY = Math.max(0, minY - pad); maxY = Math.min(whole.h - 1, maxY + pad);
        const sw = Math.max(1, maxX - minX + 1), sh = Math.max(1, maxY - minY + 1);
        const rgba = Buffer.alloc(sw * sh * 4);
        for (let y = 0; y < sh; y++) whole.rgba.copy(rgba, y * sw * 4, ((minY + y) * whole.w + minX) * 4, ((minY + y) * whole.w + minX + sw) * 4);
        return { w: sw, h: sh, rgba, kind: 'obj' as const };
      });
    } else {
      cutouts = extractCutouts(raw, w, h, sheet.bottomCropRatio, sheet.kind, sheet.useColumnSplit);
    }
    for (let i = 0; i < 5; i++) spriteMap.set(sheet.subjects[i], cutouts[i]);
  }
  spriteMap.set('obj-vayuh', buildAirSprite());
  spriteMap.set('obj-prakashah', buildLightSprite());
  if (spriteMap.has('obj-dipah')) {
    spriteMap.set('obj-dipah', cleanDiyaFlameHalo(spriteMap.get('obj-dipah')!));
  }
  for (const id of neededSubjs) {
    if (!spriteMap.has(id)) throw new Error(`Missing sprite for ${id}`);
  }
  const childSp = spriteMap.get('male-balakah')!;

  const W = 1024, H = 576, FRAMES = 6, FPS = 5;
  const bgCache: Record<string, Buffer> = {};
  for (const [sid, bgPath] of Object.entries(SETTING_BGS)) {
    bgCache[sid] = await decodeToRgba(bgPath, W, H);
  }
  const keepFiles = new Set<string>();

  async function renderScene(
    outName: string,
    mode: SpatialMode,
    settingId: string,
    subjId: string,
    quality: number,
  ): Promise<number> {
    const outPath = path.join(OUT_DIR, outName);
    keepFiles.add(outName);
    const base = bgCache[settingId];
    if (!base) throw new Error(`Missing background for setting ${settingId}`);
    const sp = spriteMap.get(subjId)!;

    const frames: Buffer[] = [];
    for (let f = 0; f < FRAMES; f++) {
      const phase = f / FRAMES;
      const wave = easeWave(phase);
      const canvas = Buffer.from(base);

      if (mode === 'location-here') {
        const bobY = -6 * wave;
        alphaOver(canvas, renderSvgToRgba(buildHereUnderlaySvg(W, H, phase), W, H), canvas.length);
        blitCentered(canvas, W, H, childSp, 182, 366, 200, 304, 1.0);
        blitCentered(canvas, W, H, sp, 428, 376 + bobY, 224, 212, 1 + 0.03 * wave);
        alphaOver(canvas, renderSvgToRgba(buildHereOverlaySvg(W, H, phase), W, H), canvas.length);
      } else if (mode === 'location-there') {
        const bobY = -4.5 * wave;
        alphaOver(canvas, renderSvgToRgba(buildThereUnderlaySvg(W, H, phase), W, H), canvas.length);
        blitCentered(canvas, W, H, childSp, 164, 368, 198, 298, 1.0);
        blitCentered(canvas, W, H, sp, 834, 276 + bobY, 146, 134, 1 + 0.025 * wave);
        alphaOver(canvas, renderSvgToRgba(buildThereOverlaySvg(W, H, phase), W, H), canvas.length);
      } else if (mode === 'location-where') {
        // Render object FULL CLARITY inside purple search spotlight, ? badge cleanly at upper-right rim!
        alphaOver(canvas, renderSvgToRgba(buildWhereUnderlaySvg(W, H, phase), W, H), canvas.length);
        blitCentered(canvas, W, H, childSp, 176, 366, 198, 302, 1.0);
        blitCentered(canvas, W, H, sp, 594, 322 - 4 * wave, 202, 188, 1 + 0.02 * wave);
        alphaOver(canvas, renderSvgToRgba(buildWhereOverlaySvg(W, H, phase), W, H), canvas.length);
      } else if (mode === 'location-elsewhere') {
        const bobY = -5 * wave;
        alphaOver(canvas, renderSvgToRgba(buildElsewhereUnderlaySvg(W, H, phase), W, H), canvas.length);
        blitCentered(canvas, W, H, childSp, 176, 366, 198, 302, 1.0);
        blitCentered(canvas, W, H, sp, 838, 228 + bobY, 148, 138, 1 + 0.03 * wave);
        alphaOver(canvas, renderSvgToRgba(buildElsewhereOverlaySvg(W, H, phase), W, H), canvas.length);
      } else {
        alphaOver(canvas, renderSvgToRgba(buildEverywhereUnderlaySvg(W, H, phase), W, H), canvas.length);
        alphaOver(canvas, renderSvgToRgba(buildEverywhereOverlaySvg(W, H, subjId, phase), W, H), canvas.length);
        for (const spot of EVERYWHERE_SPOTS) {
          const wv = easeWave((phase + spot.phaseOff) % 1);
          blitCentered(canvas, W, H, sp, spot.x, spot.y - 7 * wv, spot.size, spot.size * 0.92, 0.96 + 0.08 * wv);
        }
        blitCentered(canvas, W, H, childSp, 512, 392, 174, 260, 1.0);
      }
      frames.push(canvas);
    }
    await encodeAnimatedWebp(frames, W, H, FPS, quality, outPath);
    return fs.statSync(outPath).size;
  }

  let totalBytes = 0;
  const optList = [...optMap.values()].sort((a, b) => a.key.localeCompare(b.key));
  console.log(`[2/4] Encoding ${optList.length} HD option animated WebPs (${W}x${H}, ${FRAMES}f@${FPS}fps)...`);
  const optPathByKey = new Map<string, string>();
  for (let i = 0; i < optList.length; i++) {
    const it = optList[i];
    const outName = `s-opt-${it.key}.webp`;
    const sz = await renderScene(outName, it.mode, it.settingId, it.subjId, 46);
    optPathByKey.set(it.key, path.join(OUT_DIR, outName));
    totalBytes += sz;
    if ((i + 1) % 20 === 0 || i === optList.length - 1) {
      console.log(`  [${i + 1}/${optList.length}] ${outName} (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  console.log(`[3/4] Creating ${l10.questions.length} HD question animated WebPs...`);
  for (let i = 0; i < l10.questions.length; i++) {
    const q = l10.questions[i];
    const m = q.questionMedia;
    const mode = m.spatialMode as SpatialMode;
    const key = `${MODE_SHORT[mode]}-${m.subjectId}`;
    const qName = `s-q-${q.id}.webp`;
    const qPath = path.join(OUT_DIR, qName);
    keepFiles.add(qName);
    const srcOpt = optPathByKey.get(key);
    let sz: number;
    if (srcOpt && fs.existsSync(srcOpt)) {
      fs.copyFileSync(srcOpt, qPath);
      sz = fs.statSync(qPath).size;
    } else {
      sz = await renderScene(qName, mode, m.settingId!, m.subjectId!, 48);
    }
    totalBytes += sz;
    if ((i + 1) % 5 === 0 || i === l10.questions.length - 1) {
      console.log(`  [${i + 1}/${l10.questions.length}] ${qName} [${key}] (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  let removedOld = 0;
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (!keepFiles.has(f) && f.endsWith('.webp')) {
      fs.unlinkSync(path.join(OUT_DIR, f));
      removedOld++;
    }
  }

  console.log(`[4/4] Updating shared/abhyasaAnimManifest.ts & abhyasa-library/exercises.json (removed ${removedOld} old files)...`);
  const manifestPath = 'shared/abhyasaAnimManifest.ts';
  let manifestText = fs.readFileSync(manifestPath, 'utf8');
  manifestText = manifestText.replace(/^  "atra-tatra-kutra::[^"]+": "[^"]+",?\n/gm, '');
  const qLines = Object.entries(questionAnimEntries).map(([k, v]) => `  "${k}": "${v}",`).join('\n');
  const oLines = Object.entries(optionAnimEntries).map(([k, v]) => `  "${k}": "${v}",`).join('\n');
  manifestText = manifestText.replace(
    /export const ABHYASA_ANIM_QUESTION_URLS: Record<string, string> = \{\n/,
    `export const ABHYASA_ANIM_QUESTION_URLS: Record<string, string> = {\n${qLines}\n`,
  );
  manifestText = manifestText.replace(
    /export const ABHYASA_ANIM_OPTION_URLS: Record<string, string> = \{\n/,
    `export const ABHYASA_ANIM_OPTION_URLS: Record<string, string> = {\n${oLines}\n`,
  );
  fs.writeFileSync(manifestPath, manifestText, 'utf8');

  const exPath = 'abhyasa-library/exercises.json';
  const allEx = JSON.parse(fs.readFileSync(exPath, 'utf8'));
  const idx = allEx.findIndex((e: { id: string }) => e.id === 'atra-tatra-kutra');
  if (idx === -1) throw new Error('atra-tatra-kutra missing from abhyasa-library/exercises.json');
  allEx[idx] = { ...l10, updatedAt: new Date().toISOString() };
  fs.writeFileSync(exPath, JSON.stringify(allEx, null, 2) + '\n', 'utf8');

  const totalFiles = optList.length + l10.questions.length;
  console.log(
    `DONE! ${totalFiles} fresh HD (${W}x${H}) animated WebPs in ${OUT_DIR} — ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB total (${(totalBytes / totalFiles / 1024).toFixed(1)} KB avg) in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
