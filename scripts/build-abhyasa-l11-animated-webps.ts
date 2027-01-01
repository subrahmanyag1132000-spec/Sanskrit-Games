import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';

const OUT_DIR = 'public/assets/abhyasa-l11';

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
  // Male owners (sky-blue bg)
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
  // Neutral observer girl for "तस्य" (far) pointing arc so the male owner is never duplicated
  {
    src: 'src/assets/images/saa_sheet1_chars_1798597858231.jpg',
    kind: 'female',
    bottomCropRatio: 0.905,
    subjects: ['female-balika', 'female-shikshika', 'female-vaidya', 'female-sevika', 'female-lekhika'],
  },
  // Object sheets (pastel-lilac bg)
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
    src: 'src/assets/images/tat_sheet4_objs_1798599317335.jpg',
    kind: 'obj',
    bottomCropRatio: 1.0,
    subjects: ['obj-vastram', 'obj-vyajanam', 'obj-asanam', 'obj-upanetram', 'obj-chitram'],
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
];

// ============================================================================
// FFmpeg & Resvg helpers (un-premultiplied RGBA for luminous glows!)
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
// Bilinear compositors & overlays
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
    <ellipse cx="0" cy="40" rx="18" ry="6" fill="#0F172A" opacity="0.22"/>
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
// Pure zero-text ownership scenes for एतस्य (near) / तस्य (far) / कस्य? (ask)
// ============================================================================

function buildNearPossessionUnderlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const pulseRx = (242 + 24 * phase).toFixed(1);
  const pulseRy = (60 + 7 * phase).toFixed(1);
  const pulseOp = Math.max(0.12, 0.72 * (1 - phase)).toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <defs>
      <radialGradient id="nearOwnGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#FEF08A" stop-opacity="0.65"/>
        <stop offset="100%" stop-color="#22C55E" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <!-- Soft ground shadows under owner + owned item -->
    <ellipse cx="222" cy="512" rx="92" ry="20" fill="#0F172A" opacity="0.24"/>
    <ellipse cx="476" cy="492" rx="108" ry="24" fill="#0F172A" opacity="0.22"/>
    <!-- Unified emerald proximity ring enclosing THIS nearby owner + item together -->
    <ellipse cx="352" cy="496" rx="250" ry="62" fill="#22C55E" opacity="0.16"/>
    <ellipse cx="352" cy="496" rx="${pulseRx}" ry="${pulseRy}" fill="none" stroke="#4ADE80" stroke-width="6" opacity="${pulseOp}"/>
    <ellipse cx="352" cy="496" rx="242" ry="56" fill="none" stroke="#16A34A" stroke-width="5.5" opacity="${(0.84 + 0.14 * wave).toFixed(3)}"/>
    <circle cx="476" cy="356" r="134" fill="url(#nearOwnGlow)"/>
    <!-- Golden glowing ownership ribbon linking owner directly to his object -->
    <path d="M 284 342 Q 378 274 468 326" fill="none" stroke="#FFFFFF" stroke-width="14" stroke-linecap="round" opacity="0.82"/>
    <path d="M 284 342 Q 378 274 468 326" fill="none" stroke="#F59E0B" stroke-width="7.5" stroke-linecap="round"/>
  </svg>`;
}

function buildNearPossessionOverlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    ${pinIconSvg(222, 134 - 9 * wave, '#16A34A', 0.94 + 0.08 * wave)}
    <!-- Crisp golden star link badge between owner and item -->
    <g transform="translate(362 ${(292 - 4 * wave).toFixed(1)}) scale(${(0.95 + 0.1 * wave).toFixed(3)})">
      <circle cx="0" cy="0" r="18" fill="#F59E0B" stroke="#FFFFFF" stroke-width="4"/>
      ${sparkleSvg(0, 0, 10, '#FFFFFF', 1)}
    </g>
    ${sparkleSvg(586, 232 - 8 * wave, 15, '#FDE047', 0.65 + 0.3 * wave)}
    ${sparkleSvg(324, 198 - 6 * wave, 12, '#4ADE80', 0.55 + 0.4 * wave)}
  </svg>`;
}

function buildFarPossessionUnderlaySvg(w: number, h: number, phase: number): string {
  const dashOffset = (-phase * 48).toFixed(1);
  const pulseRx = (162 + 20 * phase).toFixed(1);
  const pulseRy = (42 + 6 * phase).toFixed(1);
  const pulseOp = Math.max(0.12, 0.78 * (1 - phase)).toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <defs>
      <radialGradient id="farOwnGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#E0F2FE" stop-opacity="0.65"/>
        <stop offset="100%" stop-color="#0284C7" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <!-- Near-left observer shadow -->
    <ellipse cx="142" cy="512" rx="76" ry="18" fill="#0F172A" opacity="0.22"/>
    <!-- Far-right owner + object unified sky-blue target ring -->
    <ellipse cx="788" cy="406" rx="166" ry="40" fill="#0284C7" opacity="0.18"/>
    <ellipse cx="788" cy="406" rx="${pulseRx}" ry="${pulseRy}" fill="none" stroke="#38BDF8" stroke-width="5.5" opacity="${pulseOp}"/>
    <ellipse cx="788" cy="406" rx="158" ry="36" fill="none" stroke="#0284C7" stroke-width="5" opacity="0.92"/>
    <circle cx="878" cy="300" r="96" fill="url(#farOwnGlow)"/>
    <!-- Golden tether linking THAT distant owner directly to his object -->
    <path d="M 744 294 Q 814 252 872 288" fill="none" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round" opacity="0.82"/>
    <path d="M 744 294 Q 814 252 872 288" fill="none" stroke="#F59E0B" stroke-width="6" stroke-linecap="round"/>
    <!-- Long sweeping blue dashed pointing arc from observer (near left) to distant owner (far right) -->
    <path d="M 226 378 Q 452 248 634 316" fill="none" stroke="#FFFFFF" stroke-width="14" stroke-linecap="round" stroke-dasharray="18 22" stroke-dashoffset="${dashOffset}" opacity="0.78"/>
    <path d="M 226 378 Q 452 248 634 316" fill="none" stroke="#0284C7" stroke-width="8" stroke-linecap="round" stroke-dasharray="18 22" stroke-dashoffset="${dashOffset}"/>
    <polygon points="648,322 614,296 610,332" fill="#FFFFFF"/>
    <polygon points="642,320 618,302 614,328" fill="#0284C7"/>
  </svg>`;
}

function buildFarPossessionOverlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    ${pinIconSvg(712, 146 - 9 * wave, '#0284C7', 0.9 + 0.08 * wave)}
    <g transform="translate(808 ${(264 - 4 * wave).toFixed(1)}) scale(${(0.95 + 0.1 * wave).toFixed(3)})">
      <circle cx="0" cy="0" r="14" fill="#F59E0B" stroke="#FFFFFF" stroke-width="3.5"/>
      ${sparkleSvg(0, 0, 8, '#FFFFFF', 1)}
    </g>
    ${sparkleSvg(938, 224 - 6 * wave, 13, '#38BDF8', 0.6 + 0.35 * wave)}
  </svg>`;
}

function buildAskPossessionUnderlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const dashOffset = (phase * 40).toFixed(1);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <defs>
      <radialGradient id="askOwnHalo" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#EDE9FE" stop-opacity="0.72"/>
        <stop offset="100%" stop-color="#7C3AED" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="askObjGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#FEF3C7" stop-opacity="0.68"/>
        <stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <!-- Soft shadows -->
    <ellipse cx="322" cy="506" rx="108" ry="24" fill="#0F172A" opacity="0.22"/>
    <ellipse cx="678" cy="492" rx="126" ry="26" fill="#0F172A" opacity="0.24"/>
    <!-- Mystery owner silhouette halo on the left -->
    <circle cx="322" cy="316" r="${(158 + 10 * wave).toFixed(1)}" fill="url(#askOwnHalo)"/>
    <circle cx="322" cy="316" r="134" fill="#FFFFFF" fill-opacity="0.34" stroke="#7C3AED" stroke-width="6.5" stroke-dasharray="16 12" stroke-dashoffset="${dashOffset}"/>
    <!-- Sculpted mystery person silhouette (head + rounded shoulders) -->
    <circle cx="322" cy="252" r="46" fill="#6D28D9" opacity="0.82" stroke="#FFFFFF" stroke-width="5"/>
    <path d="M 244 410 C 244 344, 276 312, 322 312 C 368 312, 400 344, 400 410 Z"
          fill="#6D28D9" opacity="0.82" stroke="#FFFFFF" stroke-width="5"/>
    <!-- Glowing object spotlight on the right -->
    <circle cx="678" cy="340" r="158" fill="url(#askObjGlow)"/>
    <ellipse cx="678" cy="488" rx="134" ry="30" fill="#F59E0B" opacity="0.16"/>
    <ellipse cx="678" cy="488" rx="128" ry="28" fill="none" stroke="#F59E0B" stroke-width="5" stroke-dasharray="14 10"/>
    <!-- Dashed golden ownership question link between unknown owner and object -->
    <path d="M 454 316 Q 530 258 596 312" fill="none" stroke="#FFFFFF" stroke-width="13" stroke-linecap="round" stroke-dasharray="14 14" stroke-dashoffset="${dashOffset}"/>
    <path d="M 454 316 Q 530 258 596 312" fill="none" stroke="#7C3AED" stroke-width="7" stroke-linecap="round" stroke-dasharray="14 14" stroke-dashoffset="${dashOffset}"/>
  </svg>`;
}

function buildAskPossessionOverlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const bob = -8 * wave;
  const sc = 0.94 + 0.1 * wave;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <!-- Bold glowing purple ? right on the mystery owner silhouette -->
    <g transform="translate(322 ${(252 + bob * 0.45).toFixed(1)}) scale(${sc.toFixed(3)})">
      <circle cx="0" cy="4" r="38" fill="#2E1065" opacity="0.22"/>
      <circle cx="0" cy="0" r="34" fill="#FFFFFF" stroke="#7C3AED" stroke-width="6"/>
      <path d="M -11 -9 C -11 -18, -5 -22, 1 -22 C 8 -22, 13 -17, 13 -10 C 13 -4, 9 -1, 5 1 C 2 3, 1 6, 1 10"
            fill="none" stroke="#7C3AED" stroke-width="7.5" stroke-linecap="round"/>
      <circle cx="1" cy="20" r="4.5" fill="#7C3AED"/>
    </g>
    <!-- Floating smaller ? badge on the dashed link arc -->
    <g transform="translate(526 ${(254 + bob).toFixed(1)}) scale(${(0.92 + 0.08 * wave).toFixed(3)})">
      <circle cx="0" cy="4" r="28" fill="#2E1065" opacity="0.2"/>
      <circle cx="0" cy="0" r="25" fill="#7C3AED" stroke="#FFFFFF" stroke-width="5.5"/>
      <path d="M -8 -7 C -8 -13, -4 -16, 1 -16 C 6 -16, 10 -12, 10 -7 C 10 -3, 7 -1, 3 1 C 1 2, 0 4, 0 7"
            fill="none" stroke="#FFFFFF" stroke-width="5.5" stroke-linecap="round"/>
      <circle cx="0" cy="14" r="3.4" fill="#FFFFFF"/>
    </g>
    ${sparkleSvg(808, 224 + bob * 0.7, 15, '#A78BFA', 0.6 + 0.38 * wave)}
    ${sparkleSvg(188, 198 - bob * 0.6, 13, '#C4B5FD', 0.55 + 0.4 * wave)}
  </svg>`;
}

// ============================================================================
// Main builder for Abhyāsa 1.11 (tasya-etasya-kasya) — TRUE 1024×576 HD!
// ============================================================================

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const t0 = Date.now();

  const exercises = JSON.parse(fs.readFileSync('abhyasa-library/exercises.json', 'utf8'));
  const l11 = exercises.find((e: { id: string }) => e.id === 'tasya-etasya-kasya');
  if (!l11) throw new Error('tasya-etasya-kasya not found');

  const neededSubjs = new Set<string>(['female-balika']);
  type SceneSpec = {
    key: string;
    spatialMode: 'possession' | 'possession-ask';
    proximity?: 'near' | 'far';
    ownerId?: string;
    subjectId: string;
    settingId: string;
  };
  const optMap = new Map<string, SceneSpec>();

  const sceneKeyOf = (m: {
    spatialMode: string;
    proximity?: string;
    ownerId?: string;
    subjectId: string;
    settingId: string;
  }) => {
    if (m.spatialMode === 'possession-ask') {
      return `ask-${m.settingId}-${m.subjectId}`;
    }
    return `${m.proximity || 'near'}-${m.settingId}-${m.ownerId}-${m.subjectId}`;
  };

  for (const q of l11.questions) {
    const m = q.questionMedia;
    neededSubjs.add(m.subjectId);
    if (m.ownerId) neededSubjs.add(m.ownerId);
    for (const o of q.options) {
      const om = o.media;
      neededSubjs.add(om.subjectId);
      if (om.ownerId) neededSubjs.add(om.ownerId);
      const key = sceneKeyOf(om);
      optMap.set(key, {
        key,
        spatialMode: om.spatialMode,
        proximity: om.proximity,
        ownerId: om.ownerId,
        subjectId: om.subjectId,
        settingId: om.settingId,
      });
    }
  }

  console.log(`[1/3] Extracting crisp HD sprites for ${neededSubjs.size} subjects (owners + objects + observer)...`);
  const spriteMap = new Map<string, CutoutSprite>();
  for (const sheet of SHEETS) {
    if (!sheet.subjects.some((s) => neededSubjs.has(s))) continue;
    const { w, h } = await getImageSize(sheet.src);
    const raw = await decodeToRgba(sheet.src, w, h);
    const cutouts = extractCutouts(raw, w, h, sheet.bottomCropRatio, sheet.kind, sheet.useColumnSplit);
    for (let i = 0; i < 5; i++) spriteMap.set(sheet.subjects[i], cutouts[i]);
  }
  if (spriteMap.has('obj-dipah')) {
    spriteMap.set('obj-dipah', cleanDiyaFlameHalo(spriteMap.get('obj-dipah')!));
  }
  for (const id of neededSubjs) {
    if (!spriteMap.has(id)) throw new Error(`Missing sprite for ${id}`);
  }
  const observerGirlSp = spriteMap.get('female-balika')!;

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
    const objSp = spriteMap.get(spec.subjectId)!;
    const ownerSp = spec.ownerId ? spriteMap.get(spec.ownerId)! : null;

    const frames: Buffer[] = [];
    for (let f = 0; f < FRAMES; f++) {
      const phase = f / FRAMES;
      const wave = easeWave(phase);
      const canvas = Buffer.from(base);

      if (spec.spatialMode === 'possession-ask') {
        const bobY = -6 * wave;
        alphaOver(canvas, renderSvgToRgba(buildAskPossessionUnderlaySvg(W, H, phase), W, H), canvas.length);
        blitCentered(canvas, W, H, objSp, 678, 362 + bobY, 240, 232, 1 + 0.028 * wave);
        alphaOver(canvas, renderSvgToRgba(buildAskPossessionOverlaySvg(W, H, phase), W, H), canvas.length);
      } else if (spec.proximity === 'far') {
        const bobY = -4.5 * wave;
        alphaOver(canvas, renderSvgToRgba(buildFarPossessionUnderlaySvg(W, H, phase), W, H), canvas.length);
        // Near-left neutral girl observer pointing at THAT distant male owner + object
        blitCentered(canvas, W, H, observerGirlSp, 142, 384, 174, 260, 1.0);
        // Distant male owner + his owned object inside the sky-blue target ring
        blitCentered(canvas, W, H, ownerSp!, 712, 312, 154, 214, 1.0);
        blitCentered(canvas, W, H, objSp, 878, 298 + bobY, 134, 126, 1 + 0.025 * wave);
        alphaOver(canvas, renderSvgToRgba(buildFarPossessionOverlaySvg(W, H, phase), W, H), canvas.length);
      } else {
        // possession + near (एतस्य)
        const bobY = -5.5 * wave;
        alphaOver(canvas, renderSvgToRgba(buildNearPossessionUnderlaySvg(W, H, phase), W, H), canvas.length);
        blitCentered(canvas, W, H, ownerSp!, 222, 356, 214, 318, 1.0);
        blitCentered(canvas, W, H, objSp, 476, 366 + bobY, 218, 210, 1 + 0.028 * wave);
        alphaOver(canvas, renderSvgToRgba(buildNearPossessionOverlaySvg(W, H, phase), W, H), canvas.length);
      }

      frames.push(canvas);
    }

    await encodeAnimatedWebp(frames, W, H, FPS, quality, outPath);
    return fs.statSync(outPath).size;
  }

  let totalBytes = 0;

  // 2. Encode all unique option scenes
  const optList = [...optMap.values()].sort((a, b) => a.key.localeCompare(b.key));
  console.log(`[2/3] Encoding ${optList.length} HD option animated WebPs (${W}x${H}, ${FRAMES}f@${FPS}fps)...`);
  const optPathByKey = new Map<string, string>();
  const keepFiles = new Set<string>();
  for (let i = 0; i < optList.length; i++) {
    const it = optList[i];
    const fileName = `s-opt-${it.key}.webp`;
    const outPath = path.join(OUT_DIR, fileName);
    keepFiles.add(fileName);
    const sz = await renderScene(outPath, it, 46);
    optPathByKey.set(it.key, outPath);
    totalBytes += sz;
    if ((i + 1) % 20 === 0 || i === optList.length - 1) {
      console.log(`  [${i + 1}/${optList.length}] ${fileName} (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  // 3. Produce all 25 question scenes (reuse identical encoded option file for instant speed & exact match)
  console.log(`[3/3] Creating ${l11.questions.length} HD question animated WebPs...`);
  for (let i = 0; i < l11.questions.length; i++) {
    const q = l11.questions[i];
    const m = q.questionMedia;
    const key = sceneKeyOf(m);
    const fileName = `s-q-${q.id}.webp`;
    const qPath = path.join(OUT_DIR, fileName);
    keepFiles.add(fileName);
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
          spatialMode: m.spatialMode,
          proximity: m.proximity,
          ownerId: m.ownerId,
          subjectId: m.subjectId,
          settingId: m.settingId,
        },
        48,
      );
    }
    totalBytes += sz;
    if ((i + 1) % 5 === 0 || i === l11.questions.length - 1) {
      console.log(`  [${i + 1}/${l11.questions.length}] ${fileName} [${key}] (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  // Remove obsolete old WebPs in OUT_DIR
  let removedOld = 0;
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (f.endsWith('.webp') && !keepFiles.has(f)) {
      fs.unlinkSync(path.join(OUT_DIR, f));
      removedOld += 1;
    }
  }

  const totalFiles = optList.length + l11.questions.length;
  console.log(
    `DONE! ${totalFiles} HD (${W}x${H}) animated WebPs in ${OUT_DIR} — ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB total (${(totalBytes / totalFiles / 1024).toFixed(1)} KB avg), removed ${removedOld} old files in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
