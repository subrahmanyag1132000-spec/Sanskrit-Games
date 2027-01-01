import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';

const OUT_DIR = 'public/assets/abhyasa-l15';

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

type Kind = 'male' | 'female' | 'obj';
interface SheetSpec {
  src: string;
  kind: Kind;
  bottomCropRatio: number;
  subjects: [string, string, string, string, string];
  useColumnSplit?: boolean;
}

const SHEETS: SheetSpec[] = [
  // Male actors
  {
    src: 'src/assets/images/sah_sheet1_chars_1798598701922.jpg',
    kind: 'male',
    bottomCropRatio: 0.99,
    subjects: ['male-balakah', 'male-vaidyah', 'male-arakshakah', 'male-shikshakah', 'male-krishakah'],
  },
  {
    src: 'src/assets/images/sah_sheet2_chars_1798598701313.jpg',
    kind: 'male',
    bottomCropRatio: 0.99,
    subjects: ['male-gayakah', 'male-lekhakah', 'male-sevakah', 'male-raja', 'male-sainikah'],
  },
  {
    src: 'src/assets/images/sah_sheet3_chars_1798598702319.jpg',
    kind: 'male',
    bottomCropRatio: 0.99,
    subjects: ['male-chalakah', 'male-chitrakarah', 'male-pachakah', 'male-takshakah', 'male-shilpi'],
  },
  {
    src: 'src/assets/images/sah_sheet4_chars_1798598704779.jpg',
    kind: 'male',
    bottomCropRatio: 0.99,
    subjects: ['male-napitah', 'male-kumbhakarah', 'male-sauchikah', 'male-vaijnanikah', 'male-kridakah'],
  },
  {
    src: 'src/assets/images/sah_sheet5_chars_1798598706146.jpg',
    kind: 'male',
    bottomCropRatio: 0.99,
    subjects: ['male-navikah', 'male-mali', 'male-vyapari', 'male-dhivarah', 'male-vadakah'],
  },
  // Female actors
  {
    src: 'src/assets/images/saa_sheet1_chars_1798597858231.jpg',
    kind: 'female',
    bottomCropRatio: 0.905,
    subjects: ['female-balika', 'female-shikshika', 'female-vaidya', 'female-sevika', 'female-lekhika'],
  },
  {
    src: 'src/assets/images/saa_sheet2_chars_1798597857214.jpg',
    kind: 'female',
    bottomCropRatio: 0.985,
    subjects: ['female-gayika', 'female-nartaki', 'female-mata', 'female-chitrakartri', 'female-pachika'],
  },
  {
    src: 'src/assets/images/saa_sheet3_chars_1798597859621.jpg',
    kind: 'female',
    bottomCropRatio: 0.985,
    subjects: ['female-krishika', 'female-chalika', 'female-kridika', 'female-vaijnanika', 'female-arakshika'],
  },
  {
    src: 'src/assets/images/saa_sheet4_chars_1798597861801.jpg',
    kind: 'female',
    bottomCropRatio: 0.905,
    subjects: ['female-rajni', 'female-adhyapika', 'female-chhatra', 'female-sakhi', 'female-bhagini'],
  },
  {
    src: 'src/assets/images/saa_sheet5_chars_1798597861619.jpg',
    kind: 'female',
    bottomCropRatio: 0.985,
    subjects: ['female-pitamahi', 'female-kavayitri', 'female-vadika', 'female-malini', 'female-nayika'],
  },
  // 10 crisp Pixar action props (pastel-lilac bg, zero text!)
  {
    src: 'src/assets/images/kriya_sheet1_notext_1798698022871.jpg',
    kind: 'obj',
    bottomCropRatio: 1.0,
    useColumnSplit: true,
    subjects: ['verb-go', 'verb-come', 'verb-read', 'verb-write', 'verb-eat'],
  },
  {
    src: 'src/assets/images/kriya_sheet2_actions_1798698005718.jpg',
    kind: 'obj',
    bottomCropRatio: 1.0,
    useColumnSplit: true,
    subjects: ['verb-drink', 'verb-stand', 'verb-sit', 'verb-play', 'verb-run'],
  },
];

type Verb = 'go' | 'come' | 'read' | 'write' | 'eat' | 'drink' | 'stand' | 'sit' | 'play' | 'run';

const VERB_COLOR: Record<Verb, { main: string; light: string; glow: string }> = {
  go: { main: '#0284C7', light: '#38BDF8', glow: '#E0F2FE' },
  come: { main: '#059669', light: '#34D399', glow: '#D1FAE5' },
  read: { main: '#7C3AED', light: '#A78BFA', glow: '#EDE9FE' },
  write: { main: '#D97706', light: '#FBBF24', glow: '#FEF3C7' },
  eat: { main: '#EA580C', light: '#FB923C', glow: '#FFEDD5' },
  drink: { main: '#0891B2', light: '#22D3EE', glow: '#CFFAFE' },
  stand: { main: '#0D9488', light: '#2DD4BF', glow: '#CCFBF1' },
  sit: { main: '#C2410C', light: '#F97316', glow: '#FFEDD5' },
  play: { main: '#DB2777', light: '#F472B6', glow: '#FCE7F3' },
  run: { main: '#DC2626', light: '#F87171', glow: '#FEE2E2' },
};

// ============================================================================
// FFmpeg & Resvg helpers (un-premultiplied RGBA for crisp vibrant glows)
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
      } else reject(new Error(`identify failed for ${srcPath}`));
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
// Proven matting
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
// Bilinear compositors & SVG helpers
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
        sp.rgba[i00 + 3] * w00 +
        sp.rgba[i10 + 3] * w10 +
        sp.rgba[i01 + 3] * w01 +
        sp.rgba[i11 + 3] * w11;
      if (sa <= 2) continue;
      const alpha = sa / 255;
      const inv = 1 - alpha;
      const denom = Math.max(1, sa);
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
): void {
  const s = Math.min(maxW / sp.w, maxH / sp.h) * scaleMult;
  const dw = Math.max(1, Math.round(sp.w * s));
  const dh = Math.max(1, Math.round(sp.h * s));
  blitRaw(canvas, cw, ch, sp, Math.round(cx - dw / 2), Math.round(cy - dh / 2), dw, dh);
}

function blitBottomAligned(
  canvas: Buffer,
  cw: number,
  ch: number,
  sp: CutoutSprite,
  cx: number,
  bottomY: number,
  maxW: number,
  maxH: number,
  scaleMult = 1,
): void {
  const s = Math.min(maxW / sp.w, maxH / sp.h) * scaleMult;
  const dw = Math.max(1, Math.round(sp.w * s));
  const dh = Math.max(1, Math.round(sp.h * s));
  blitRaw(canvas, cw, ch, sp, Math.round(cx - dw / 2), Math.round(bottomY - dh), dw, dh);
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

function sparkleSvg(cx: number, cy: number, r: number, color: string, op: number): string {
  const k = r * 0.28;
  return `<path transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})" fill="${color}" opacity="${op.toFixed(3)}"
    d="M 0 ${-r} L ${k} ${-k} L ${r} 0 L ${k} ${k} L 0 ${r} L ${-k} ${k} L ${-r} 0 L ${-k} ${-k} Z"/>`;
}

// ============================================================================
// Verb-specific luminous underlays & dynamic action overlays (zero text!)
// ============================================================================

function buildActionUnderlaySvg(w: number, h: number, verb: Verb, phase: number): string {
  const c = VERB_COLOR[verb];
  const wave = easeWave(phase);
  const pulseR = (176 + 16 * phase).toFixed(1);
  const pulseOp = Math.max(0.12, 0.68 * (1 - phase)).toFixed(3);
  const dashOff = (verb === 'come' ? phase * 44 : -phase * 44).toFixed(1);

  const actorSpeedLines =
    verb === 'run'
      ? `<g opacity="0.88">
          <line x1="${(56 - 14 * phase).toFixed(1)}" y1="248" x2="${(164 - 14 * phase).toFixed(1)}" y2="248" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/>
          <line x1="${(38 - 18 * phase).toFixed(1)}" y1="306" x2="${(158 - 18 * phase).toFixed(1)}" y2="306" stroke="#FCA5A5" stroke-width="8" stroke-linecap="round"/>
          <line x1="${(74 - 12 * phase).toFixed(1)}" y1="376" x2="${(168 - 12 * phase).toFixed(1)}" y2="376" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round"/>
          <line x1="${(48 - 16 * phase).toFixed(1)}" y1="432" x2="${(150 - 16 * phase).toFixed(1)}" y2="432" stroke="#F87171" stroke-width="7" stroke-linecap="round"/>
        </g>`
      : '';

  const bridgePath =
    verb === 'go'
      ? `<path d="M 358 358 Q 444 338 522 356" fill="none" stroke="#FFFFFF" stroke-width="16" stroke-linecap="round" stroke-dasharray="16 14" stroke-dashoffset="${dashOff}" opacity="0.86"/>
         <path d="M 358 358 Q 444 338 522 356" fill="none" stroke="${c.main}" stroke-width="8.5" stroke-linecap="round" stroke-dasharray="16 14" stroke-dashoffset="${dashOff}"/>`
      : verb === 'come'
        ? `<path d="M 526 356 Q 444 338 358 358" fill="none" stroke="#FFFFFF" stroke-width="16" stroke-linecap="round" stroke-dasharray="16 14" stroke-dashoffset="${(-phase * 44).toFixed(1)}" opacity="0.86"/>
           <path d="M 526 356 Q 444 338 358 358" fill="none" stroke="${c.main}" stroke-width="8.5" stroke-linecap="round" stroke-dasharray="16 14" stroke-dashoffset="${(-phase * 44).toFixed(1)}"/>`
        : `<path d="M 356 346 Q 436 284 516 324" fill="none" stroke="#FFFFFF" stroke-width="14" stroke-linecap="round" stroke-dasharray="14 14" stroke-dashoffset="${dashOff}" opacity="0.8"/>
           <path d="M 356 346 Q 436 284 516 324" fill="none" stroke="${c.main}" stroke-width="7" stroke-linecap="round" stroke-dasharray="14 14" stroke-dashoffset="${dashOff}"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <defs>
      <radialGradient id="verbHalo" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.90"/>
        <stop offset="58%" stop-color="${c.glow}" stop-opacity="0.65"/>
        <stop offset="100%" stop-color="${c.light}" stop-opacity="0"/>
      </radialGradient>
    </defs>

    ${actorSpeedLines}

    <!-- Soft contact shadow & glowing ring under character -->
    <ellipse cx="238" cy="494" rx="112" ry="24" fill="#0F172A" opacity="0.22"/>
    <ellipse cx="238" cy="492" rx="126" ry="28" fill="${c.main}" opacity="0.16"/>
    <ellipse cx="238" cy="492" rx="122" ry="25" fill="none" stroke="${c.main}" stroke-width="5" opacity="${(0.84 + 0.14 * wave).toFixed(3)}"/>

    <!-- Radiant verb action cloud/bubble stage on the right -->
    <circle cx="718" cy="316" r="198" fill="url(#verbHalo)"/>
    <circle cx="718" cy="316" r="${pulseR}" fill="none" stroke="${c.light}" stroke-width="5" opacity="${pulseOp}"/>
    <circle cx="718" cy="316" r="168" fill="#FFFFFF" fill-opacity="0.68" stroke="${c.main}" stroke-width="6.5"/>
    <circle cx="718" cy="316" r="154" fill="none" stroke="${c.light}" stroke-width="2.5" stroke-dasharray="10 10" opacity="0.65"/>

    <!-- Soft thought/action tail connecting character to verb bubble -->
    <circle cx="394" cy="248" r="11" fill="#FFFFFF" stroke="${c.main}" stroke-width="4" opacity="0.88"/>
    <circle cx="446" cy="222" r="16" fill="#FFFFFF" stroke="${c.main}" stroke-width="4.5" opacity="0.92"/>

    ${bridgePath}
  </svg>`;
}

function buildActionOverlaySvg(w: number, h: number, verb: Verb, phase: number): string {
  const c = VERB_COLOR[verb];
  const wave = easeWave(phase);
  let cue = '';

  if (verb === 'go') {
    const sx = (phase * 14).toFixed(1);
    cue = `
      <!-- Bold OUTGOING arrow (character -> away toward gate) -->
      <g transform="translate(${(482 + Number(sx)).toFixed(1)} 356)">
        <polygon points="44,0 8,-28 16,-10 -34,-10 -34,10 16,10 8,28" fill="#FFFFFF"/>
        <polygon points="36,0 10,-20 16,-6 -28,-6 -28,6 16,6 10,20" fill="${c.main}"/>
      </g>
      <g transform="translate(${(874 + Number(sx) * 0.6).toFixed(1)} 316)">
        <polygon points="34,0 2,-24 8,-8 -16,-8 -16,8 8,8 2,24" fill="#FFFFFF"/>
        <polygon points="27,0 4,-17 9,-5 -12,-5 -12,5 9,5 4,17" fill="#0284C7"/>
      </g>`;
  } else if (verb === 'come') {
    const sx = (-phase * 14).toFixed(1);
    cue = `
      <!-- Bold INCOMING arrow (doorway -> toward character) -->
      <g transform="translate(${(426 + Number(sx)).toFixed(1)} 356)">
        <polygon points="-44,0 -8,-28 -16,-10 34,-10 34,10 -16,10 -8,28" fill="#FFFFFF"/>
        <polygon points="-36,0 -10,-20 -16,-6 28,-6 28,6 -16,6 -10,20" fill="${c.main}"/>
      </g>
      <g transform="translate(${(548 + Number(sx) * 0.5).toFixed(1)} 316)">
        <polygon points="-34,0 -2,-24 -8,-8 16,-8 16,8 -8,8 -2,24" fill="#FFFFFF"/>
        <polygon points="-27,0 -4,-17 -9,-5 12,-5 12,5 -9,5 -4,17" fill="#059669"/>
      </g>`;
  } else if (verb === 'stand') {
    const sy = (-14 * wave).toFixed(1);
    cue = `
      <!-- Bold RISING UP arrow above the chair -->
      <g transform="translate(718 ${(170 + Number(sy)).toFixed(1)})">
        <polygon points="0,-46 -32,-6 -13,-6 -13,34 13,34 13,-6 32,-6" fill="#FFFFFF"/>
        <polygon points="0,-38 -24,-8 -8,-8 -8,28 8,28 8,-8 24,-8" fill="${c.main}"/>
      </g>
      ${sparkleSvg(624, 198 - 8 * wave, 14, '#2DD4BF', 0.65 + 0.3 * wave)}
      ${sparkleSvg(812, 202 - 6 * wave, 13, '#5EEAD4', 0.6 + 0.35 * wave)}`;
  } else if (verb === 'sit') {
    const sy = (14 * wave).toFixed(1);
    cue = `
      <!-- Bold PRESSING DOWN arrow pointing onto the cushioned stool -->
      <g transform="translate(718 ${(182 + Number(sy)).toFixed(1)})">
        <polygon points="0,46 -32,6 -13,6 -13,-34 13,-34 13,6 32,6" fill="#FFFFFF"/>
        <polygon points="0,38 -24,8 -8,8 -8,-28 8,-28 8,8 24,8" fill="${c.main}"/>
      </g>
      ${sparkleSvg(622, 240 + 6 * wave, 12, '#FB923C', 0.6 + 0.35 * wave)}
      ${sparkleSvg(814, 240 + 6 * wave, 12, '#FDBA74', 0.6 + 0.35 * wave)}`;
  } else if (verb === 'run') {
    cue = `
      <!-- Crisp cartoon speed puffs & zip lines behind sneakers -->
      <g opacity="${(0.65 + 0.3 * (1 - phase)).toFixed(3)}">
        <circle cx="${(592 - 14 * phase).toFixed(1)}" cy="356" r="${(18 + 6 * phase).toFixed(1)}" fill="#FFFFFF"/>
        <circle cx="${(568 - 16 * phase).toFixed(1)}" cy="340" r="${(13 + 5 * phase).toFixed(1)}" fill="#FFFFFF"/>
        <line x1="${(560 - 14 * phase).toFixed(1)}" y1="268" x2="${(642 - 14 * phase).toFixed(1)}" y2="268" stroke="#DC2626" stroke-width="7" stroke-linecap="round"/>
        <line x1="${(546 - 18 * phase).toFixed(1)}" y1="298" x2="${(632 - 18 * phase).toFixed(1)}" y2="298" stroke="#F87171" stroke-width="6" stroke-linecap="round"/>
      </g>
      ${sparkleSvg(842, 246 - 6 * wave, 13, '#F87171', 0.6 + 0.35 * wave)}`;
  } else if (verb === 'play') {
    cue = `
      <!-- Playful bouncing motion arcs + confetti stars -->
      <path d="M 612 232 Q 664 176 724 218" fill="none" stroke="${c.main}" stroke-width="5" stroke-dasharray="10 10" stroke-linecap="round" opacity="0.8"/>
      ${sparkleSvg(618, 224 - 10 * wave, 16, '#FACC15', 0.72 + 0.25 * wave)}
      ${sparkleSvg(818, 218 - 8 * wave, 15, '#F472B6', 0.68 + 0.28 * wave)}
      ${sparkleSvg(798, 412 - 5 * wave, 12, '#38BDF8', 0.65 + 0.3 * wave)}`;
  } else if (verb === 'read') {
    cue = `
      <!-- Golden reading glow rays & floating wonder sparkles above storybook -->
      ${sparkleSvg(646, 206 - 9 * wave, 15, '#FACC15', 0.7 + 0.28 * wave)}
      ${sparkleSvg(718, 182 - 11 * wave, 18, '#A78BFA', 0.75 + 0.22 * wave)}
      ${sparkleSvg(794, 210 - 8 * wave, 14, '#FDE047', 0.68 + 0.28 * wave)}`;
  } else if (verb === 'write') {
    cue = `
      <!-- Glowing amber writing sparkle dots near pencil tip -->
      ${sparkleSvg(710, 356 - 5 * wave, 13, '#F59E0B', 0.75 + 0.22 * wave)}
      ${sparkleSvg(668, 344 - 4 * wave, 9, '#FBBF24', 0.6 + 0.35 * wave)}
      ${sparkleSvg(806, 212 - 8 * wave, 15, '#FDE047', 0.65 + 0.3 * wave)}`;
  } else if (verb === 'eat') {
    const sy = (-10 * wave).toFixed(1);
    cue = `
      <!-- Warm rising yummy aroma curls & sparkles above plate -->
      <path d="M 678 ${248 + Number(sy)} Q 664 ${224 + Number(sy)} 682 ${202 + Number(sy)}" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" opacity="0.82"/>
      <path d="M 728 ${242 + Number(sy)} Q 744 ${216 + Number(sy)} 724 ${194 + Number(sy)}" fill="none" stroke="#FB923C" stroke-width="6" stroke-linecap="round" opacity="0.78"/>
      ${sparkleSvg(814, 232 - 8 * wave, 14, '#FBBF24', 0.7 + 0.25 * wave)}`;
  } else if (verb === 'drink') {
    const dy = (-9 * wave).toFixed(1);
    cue = `
      <!-- Crisp cyan/gold splashing droplets popping joyfully -->
      <circle cx="654" cy="${(208 + Number(dy)).toFixed(1)}" r="7.5" fill="#22D3EE" stroke="#FFFFFF" stroke-width="2.5"/>
      <circle cx="688" cy="${(186 + Number(dy) * 1.15).toFixed(1)}" r="6" fill="#FBBF24" stroke="#FFFFFF" stroke-width="2"/>
      <circle cx="786" cy="${(212 + Number(dy) * 0.8).toFixed(1)}" r="6.5" fill="#67E8F9" stroke="#FFFFFF" stroke-width="2"/>
      ${sparkleSvg(806, 246 - 7 * wave, 14, '#22D3EE', 0.68 + 0.28 * wave)}`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">${cue}</svg>`;
}

// ============================================================================
// Main builder for Abhyāsa 1.15 (kriyapadani-vartamana) — 1024×576 HD
// ============================================================================

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const t0 = Date.now();

  const exercises = JSON.parse(fs.readFileSync('abhyasa-library/exercises.json', 'utf8'));
  const l15 = exercises.find((e: { id: string }) => e.id === 'kriyapadani-vartamana');
  if (!l15) throw new Error('kriyapadani-vartamana not found');

  const neededSubjs = new Set<string>();
  const neededVerbs = new Set<Verb>();
  type SceneSpec = {
    key: string;
    verb: Verb;
    subjectId: string;
    settingId: string;
  };
  const optMap = new Map<string, SceneSpec>();

  const sceneKeyOf = (m: { actionVerb: Verb; subjectId: string; settingId: string }) =>
    `${m.actionVerb}-${m.settingId}-${m.subjectId}`;

  for (const q of l15.questions) {
    const m = q.questionMedia;
    neededSubjs.add(m.subjectId);
    neededVerbs.add(m.actionVerb);
    for (const o of q.options) {
      const om = o.media;
      neededSubjs.add(om.subjectId);
      neededVerbs.add(om.actionVerb);
      const key = sceneKeyOf(om);
      optMap.set(key, {
        key,
        verb: om.actionVerb,
        subjectId: om.subjectId,
        settingId: om.settingId,
      });
    }
  }

  console.log(`[1/3] Extracting HD sprites for ${neededSubjs.size} actors + ${neededVerbs.size} verb action props...`);
  const spriteMap = new Map<string, CutoutSprite>();
  for (const sheet of SHEETS) {
    const isNeeded =
      sheet.subjects.some((s) => neededSubjs.has(s)) ||
      sheet.subjects.some((s) => s.startsWith('verb-') && neededVerbs.has(s.slice(5) as Verb));
    if (!isNeeded) continue;
    const { w, h } = await getImageSize(sheet.src);
    const raw = await decodeToRgba(sheet.src, w, h);
    const cutouts = extractCutouts(raw, w, h, sheet.bottomCropRatio, sheet.kind, sheet.useColumnSplit);
    for (let i = 0; i < 5; i++) spriteMap.set(sheet.subjects[i], cutouts[i]);
  }
  for (const id of neededSubjs) {
    if (!spriteMap.has(id)) throw new Error(`Missing actor sprite for ${id}`);
  }
  for (const v of neededVerbs) {
    if (!spriteMap.has(`verb-${v}`)) throw new Error(`Missing verb sprite for verb-${v}`);
  }

  const W = 1024;
  const H = 576;
  const FRAMES = 6;
  const FPS = 5;

  const bgCache: Record<string, Buffer> = {};
  for (const [sid, bgPath] of Object.entries(SETTING_BGS)) {
    bgCache[sid] = await decodeToRgba(bgPath, W, H);
  }

  async function renderScene(outPath: string, spec: SceneSpec, quality: number): Promise<number> {
    const base = bgCache[spec.settingId];
    if (!base) throw new Error(`Missing background for setting ${spec.settingId}`);
    const actorSp = spriteMap.get(spec.subjectId)!;
    const verbSp = spriteMap.get(`verb-${spec.verb}`)!;

    const frames: Buffer[] = [];
    for (let f = 0; f < FRAMES; f++) {
      const phase = f / FRAMES;
      const wave = easeWave(phase);
      const bounce = Math.abs(Math.sin(Math.PI * 2 * phase));
      const canvas = Buffer.from(base);

      alphaOver(canvas, renderSvgToRgba(buildActionUnderlaySvg(W, H, spec.verb, phase), W, H), canvas.length);

      // Character with lively verb-matched motion
      let ax = 238;
      let abot = 492;
      if (spec.verb === 'go') ax += 9 * wave;
      else if (spec.verb === 'come') ax -= 9 * wave;
      else if (spec.verb === 'run') {
        ax += 10 * wave;
        abot -= 11 * bounce;
      } else if (spec.verb === 'stand') abot -= 13 * wave;
      else if (spec.verb === 'sit') abot += 7 * wave;
      else if (spec.verb === 'play') abot -= 10 * bounce;
      else abot -= 3.5 * wave;

      blitBottomAligned(canvas, W, H, actorSp, ax, abot, 238, 356, 1.0);

      // Action prop centered inside the bright action bubble
      let px = 718;
      let py = 324;
      let pScale = 1 + 0.03 * wave;
      if (spec.verb === 'play') {
        py -= 14 * bounce;
        pScale = 1 + 0.045 * wave;
      } else if (spec.verb === 'stand') {
        py += 20;
      } else if (spec.verb === 'sit') {
        py += 24;
      } else if (spec.verb === 'run') {
        px += 10 * wave;
        py -= 6 * bounce;
      } else if (spec.verb === 'write') {
        px += 4 * Math.sin(2 * Math.PI * phase);
        py -= 3 * wave;
      } else {
        py -= 5 * wave;
      }

      blitCentered(canvas, W, H, verbSp, px, py, 246, 224, pScale);

      alphaOver(canvas, renderSvgToRgba(buildActionOverlaySvg(W, H, spec.verb, phase), W, H), canvas.length);
      frames.push(canvas);
    }

    await encodeAnimatedWebp(frames, W, H, FPS, quality, outPath);
    return fs.statSync(outPath).size;
  }

  let totalBytes = 0;
  const keptFiles = new Set<string>();

  // 2. Encode all unique option scenes
  const optList = [...optMap.values()].sort((a, b) => a.key.localeCompare(b.key));
  console.log(`[2/3] Encoding ${optList.length} HD option animated WebPs (${W}x${H}, ${FRAMES}f@${FPS}fps)...`);
  const optPathByKey = new Map<string, string>();
  for (let i = 0; i < optList.length; i++) {
    const it = optList[i];
    const fname = `s-opt-${it.key}.webp`;
    const outPath = path.join(OUT_DIR, fname);
    const sz = await renderScene(outPath, it, 46);
    optPathByKey.set(it.key, outPath);
    keptFiles.add(fname);
    totalBytes += sz;
    if ((i + 1) % 20 === 0 || i === optList.length - 1) {
      console.log(`  [${i + 1}/${optList.length}] ${fname} (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  // 3. Produce all 25 question scenes (reuse identical encoded option file for instant speed & exact match)
  console.log(`[3/3] Creating ${l15.questions.length} HD question animated WebPs...`);
  for (let i = 0; i < l15.questions.length; i++) {
    const q = l15.questions[i];
    const m = q.questionMedia;
    const key = sceneKeyOf(m);
    const qFname = `s-q-${q.id}.webp`;
    const qPath = path.join(OUT_DIR, qFname);
    const srcOpt = optPathByKey.get(key);
    let sz: number;
    if (srcOpt && fs.existsSync(srcOpt)) {
      fs.copyFileSync(srcOpt, qPath);
      sz = fs.statSync(qPath).size;
    } else {
      sz = await renderScene(
        qPath,
        {
          key,
          verb: m.actionVerb,
          subjectId: m.subjectId,
          settingId: m.settingId,
        },
        48,
      );
    }
    keptFiles.add(qFname);
    totalBytes += sz;
    if ((i + 1) % 5 === 0 || i === l15.questions.length - 1) {
      console.log(`  [${i + 1}/${l15.questions.length}] ${qFname} [${key}] (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  // Clean up any stale WebP files left over from earlier versions of Lesson 15
  let removed = 0;
  for (const entry of fs.readdirSync(OUT_DIR)) {
    if (entry.endsWith('.webp') && !keptFiles.has(entry)) {
      fs.unlinkSync(path.join(OUT_DIR, entry));
      removed++;
    }
  }

  const totalFiles = optList.length + l15.questions.length;
  console.log(
    `DONE! ${totalFiles} HD (${W}x${H}) animated WebPs in ${OUT_DIR} (removed ${removed} stale) — ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB total (${(totalBytes / totalFiles / 1024).toFixed(1)} KB avg) in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
