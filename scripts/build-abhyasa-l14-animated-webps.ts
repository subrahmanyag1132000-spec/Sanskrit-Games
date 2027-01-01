import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';

const OUT_DIR = 'public/assets/abhyasa-l14';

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
  // Female owners (sky-blue bg; sheets 1 & 4 crop bottom text labels)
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
    src: 'src/assets/images/tat_sheet5_objs_1798599318640.jpg',
    kind: 'obj',
    bottomCropRatio: 1.0,
    useColumnSplit: true,
    subjects: ['obj-sanganakam', 'obj-dvaram', 'obj-patram-vessel', 'obj-kridanaka', 'obj-kankanam'],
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
// FFmpeg & Resvg helpers (un-premultiplied RGBA for luminous glows)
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
// Zero-text feminine "-आः / -याः" genitive relationship diagram:
//   LEFT  (Lotus Rose-Magenta halo + pedestal): Female Owner / Whole (सीता / जननी)
//   CENTER (Animated rose -> gold arrow bridge + interlocking gem medallion): ──► ("her / of")
//   RIGHT (Warm Honey-Amber halo + pedestal): Belonging / Part (पुष्पम् / भोजनम्)
// ============================================================================

function buildFemPairUnderlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const pulseRxL = (156 + 18 * phase).toFixed(1);
  const pulseRyL = (36 + 5 * phase).toFixed(1);
  const pulseOpL = Math.max(0.14, 0.72 * (1 - phase)).toFixed(3);
  const dashOffset = (-phase * 44).toFixed(1);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <defs>
      <radialGradient id="ownerRoseGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#FFE4E6" stop-opacity="0.72"/>
        <stop offset="65%" stop-color="#FECDD3" stop-opacity="0.32"/>
        <stop offset="100%" stop-color="#E11D48" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="itemGoldGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#FEF3C7" stop-opacity="0.72"/>
        <stop offset="65%" stop-color="#FDE68A" stop-opacity="0.30"/>
        <stop offset="100%" stop-color="#D97706" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="femPairBridgeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#E11D48"/>
        <stop offset="50%" stop-color="#F43F5E"/>
        <stop offset="100%" stop-color="#D97706"/>
      </linearGradient>
    </defs>

    <!-- Radiant left (Owner) & right (Belonging) spotlight halos -->
    <circle cx="256" cy="322" r="${(176 + 8 * wave).toFixed(1)}" fill="url(#ownerRoseGlow)"/>
    <circle cx="768" cy="336" r="${(166 + 8 * wave).toFixed(1)}" fill="url(#itemGoldGlow)"/>

    <!-- Ground contact shadows -->
    <ellipse cx="256" cy="492" rx="128" ry="28" fill="#0F172A" opacity="0.24"/>
    <ellipse cx="768" cy="492" rx="124" ry="26" fill="#0F172A" opacity="0.22"/>

    <!-- Rose-magenta feminine Owner pedestal ring (left) -->
    <ellipse cx="256" cy="488" rx="154" ry="34" fill="#E11D48" opacity="0.16"/>
    <ellipse cx="256" cy="488" rx="${pulseRxL}" ry="${pulseRyL}" fill="none" stroke="#FB7185" stroke-width="5.5" opacity="${pulseOpL}"/>
    <ellipse cx="256" cy="488" rx="150" ry="31" fill="none" stroke="#BE123C" stroke-width="5.5" opacity="${(0.86 + 0.12 * wave).toFixed(3)}"/>

    <!-- Warm amber-gold Belonging pedestal ring (right) -->
    <ellipse cx="768" cy="488" rx="148" ry="32" fill="#D97706" opacity="0.17"/>
    <ellipse cx="768" cy="488" rx="144" ry="29" fill="none" stroke="#B45309" stroke-width="5" opacity="${(0.84 + 0.14 * wave).toFixed(3)}"/>

    <!-- Luminous curved dashed energy bridge connecting Owner -> Belonging -->
    <path d="M 382 342 C 456 296, 568 296, 626 336" fill="none" stroke="#FFFFFF" stroke-width="18" stroke-linecap="round" opacity="0.82"/>
    <path d="M 382 342 C 456 296, 568 296, 626 336" fill="none" stroke="url(#femPairBridgeGrad)" stroke-width="9.5" stroke-linecap="round" stroke-dasharray="20 14" stroke-dashoffset="${dashOffset}"/>

    <!-- Ground shadow bridge ribbon tying both pedestals together visually -->
    <path d="M 398 488 L 624 488" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round" opacity="0.58"/>
    <path d="M 398 488 L 624 488" fill="none" stroke="#E11D48" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="14 14" stroke-dashoffset="${dashOffset}"/>
  </svg>`;
}

function buildFemPairOverlaySvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const pulseScale = 0.96 + 0.1 * wave;
  const arrowShift = 4 * wave;
  const gemY = 308 - 5 * wave;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <!-- Crisp glowing arrowhead pointing Owner -> Belonging -->
    <g transform="translate(${(624 + arrowShift).toFixed(1)} 338)">
      <polygon points="22,0 -14,-22 -8,0 -14,22" fill="#FFFFFF"/>
      <polygon points="15,0 -10,-16 -5,0 -10,16" fill="#D97706"/>
    </g>

    <!-- Center glowing rose-gold ownership link medallion -->
    <g transform="translate(512 ${gemY.toFixed(1)}) scale(${pulseScale.toFixed(3)})">
      <circle cx="0" cy="4" r="30" fill="#881337" opacity="0.22"/>
      <circle cx="0" cy="0" r="27" fill="#FFFFFF" stroke="#E11D48" stroke-width="5.5"/>
      <!-- Interlocking ring/chain glyph symbolizing "belongs to / of" -->
      <ellipse cx="-6.5" cy="0" rx="8.5" ry="5.8" fill="none" stroke="#BE123C" stroke-width="4.2"/>
      <ellipse cx="6.5" cy="0" rx="8.5" ry="5.8" fill="none" stroke="#D97706" stroke-width="4.2"/>
      <line x1="-2" y1="0" x2="2" y2="0" stroke="#E11D48" stroke-width="3.2" stroke-linecap="round"/>
    </g>

    <!-- Soft floating star accents -->
    ${sparkleSvg(144, 198 - 7 * wave, 14, '#FB7185', 0.65 + 0.32 * wave)}
    ${sparkleSvg(364, 168 - 5 * wave, 11, '#F43F5E', 0.55 + 0.38 * wave)}
    ${sparkleSvg(668, 194 - 6 * wave, 12, '#FBBF24', 0.62 + 0.34 * wave)}
    ${sparkleSvg(888, 224 - 8 * wave, 15, '#FDE047', 0.66 + 0.3 * wave)}
  </svg>`;
}

// ============================================================================
// Main builder for Abhyāsa 1.14 (sita-sitayah-janani-jananyah) — 1024×576 HD
// ============================================================================

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const t0 = Date.now();

  const exercises = JSON.parse(fs.readFileSync('abhyasa-library/exercises.json', 'utf8'));
  const l14 = exercises.find((e: { id: string }) => e.id === 'sita-sitayah-janani-jananyah');
  if (!l14) throw new Error('sita-sitayah-janani-jananyah not found');

  const neededSubjs = new Set<string>();
  type SceneSpec = {
    key: string;
    ownerId: string;
    subjectId: string;
    settingId: string;
  };
  const optMap = new Map<string, SceneSpec>();

  const sceneKeyOf = (m: { ownerId: string; subjectId: string; settingId: string }) =>
    `pair-${m.settingId}-${m.ownerId}-${m.subjectId}`;

  for (const q of l14.questions) {
    const m = q.questionMedia;
    neededSubjs.add(m.ownerId);
    neededSubjs.add(m.subjectId);
    for (const o of q.options) {
      const om = o.media;
      neededSubjs.add(om.ownerId);
      neededSubjs.add(om.subjectId);
      const key = sceneKeyOf(om);
      optMap.set(key, {
        key,
        ownerId: om.ownerId,
        subjectId: om.subjectId,
        settingId: om.settingId,
      });
    }
  }

  console.log(`[1/3] Extracting crisp HD sprites for ${neededSubjs.size} subjects (female owners + belongings)...`);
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
    const ownerSp = spriteMap.get(spec.ownerId)!;
    const itemSp = spriteMap.get(spec.subjectId)!;

    const frames: Buffer[] = [];
    for (let f = 0; f < FRAMES; f++) {
      const phase = f / FRAMES;
      const wave = easeWave(phase);
      const canvas = Buffer.from(base);

      alphaOver(canvas, renderSvgToRgba(buildFemPairUnderlaySvg(W, H, phase), W, H), canvas.length);

      // Left pedestal: Female Owner (person stands grounded; feminine object hovers centered)
      if (ownerSp.kind !== 'obj') {
        blitBottomAligned(canvas, W, H, ownerSp, 256, 488, 240, 344, 1.0);
      } else {
        const ownerBob = -4.5 * wave;
        blitCentered(canvas, W, H, ownerSp, 256, 352 + ownerBob, 266, 252, 1 + 0.022 * wave);
      }

      // Right pedestal: Belonging / Part
      const itemBob = -5.5 * wave;
      blitCentered(canvas, W, H, itemSp, 768, 356 + itemBob, 258, 246, 1 + 0.026 * wave);

      alphaOver(canvas, renderSvgToRgba(buildFemPairOverlaySvg(W, H, phase), W, H), canvas.length);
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

  // 3. Produce all 25 question scenes (reuse identical encoded option file when available)
  console.log(`[3/3] Creating ${l14.questions.length} HD question animated WebPs...`);
  for (let i = 0; i < l14.questions.length; i++) {
    const q = l14.questions[i];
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
          ownerId: m.ownerId,
          subjectId: m.subjectId,
          settingId: m.settingId,
        },
        48,
      );
    }
    keptFiles.add(qFname);
    totalBytes += sz;
    if ((i + 1) % 5 === 0 || i === l14.questions.length - 1) {
      console.log(`  [${i + 1}/${l14.questions.length}] ${qFname} [${key}] (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  // Clean up any stale WebP files left over from earlier versions of Lesson 14
  let removed = 0;
  for (const entry of fs.readdirSync(OUT_DIR)) {
    if (entry.endsWith('.webp') && !keptFiles.has(entry)) {
      fs.unlinkSync(path.join(OUT_DIR, entry));
      removed++;
    }
  }

  const totalFiles = optList.length + l14.questions.length;
  console.log(
    `DONE! ${totalFiles} HD (${W}x${H}) animated WebPs in ${OUT_DIR} (removed ${removed} stale) — ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB total (${(totalBytes / totalFiles / 1024).toFixed(1)} KB avg) in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
