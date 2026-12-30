import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';
import { createSeedAbhyasaExercises } from '../shared/abhyasaSeedData';

const OUT_DIR = 'public/assets/abhyasa-l3';

const BG_SCENE_PATH = 'src/assets/images/saa_bg_pointing_girl_1798597860308.jpg';

interface SheetSpec {
  src: string;
  bottomCropRatio: number; // Crop out bottom text labels on sheets that have them
  subjects: [string, string, string, string, string];
}

const SHEETS: SheetSpec[] = [
  {
    src: 'src/assets/images/saa_sheet1_chars_1798597858231.jpg',
    bottomCropRatio: 0.905,
    subjects: [
      'female-balika',
      'female-shikshika',
      'female-vaidya',
      'female-sevika',
      'female-lekhika',
    ],
  },
  {
    src: 'src/assets/images/saa_sheet2_chars_1798597857214.jpg',
    bottomCropRatio: 0.985,
    subjects: [
      'female-gayika',
      'female-nartaki',
      'female-mata',
      'female-chitrakartri',
      'female-pachika',
    ],
  },
  {
    src: 'src/assets/images/saa_sheet3_chars_1798597859621.jpg',
    bottomCropRatio: 0.985,
    subjects: [
      'female-krishika',
      'female-chalika',
      'female-kridika',
      'female-vaijnanika',
      'female-arakshika',
    ],
  },
  {
    src: 'src/assets/images/saa_sheet4_chars_1798597861801.jpg',
    bottomCropRatio: 0.905,
    subjects: [
      'female-rajni',
      'female-adhyapika',
      'female-chhatra',
      'female-sakhi',
      'female-bhagini',
    ],
  },
  {
    src: 'src/assets/images/saa_sheet5_chars_1798597861619.jpg',
    bottomCropRatio: 0.985,
    subjects: [
      'female-pitamahi',
      'female-kavayitri',
      'female-vadika',
      'female-malini',
      'female-nayika',
    ],
  },
];

// Subtle atmospheric lighting tints per settingId so all 25 question scenes look rich and varied
// while keeping the pointing girl & distant pathway crystal clear.
const SETTING_TINTS: Record<string, { r: number; g: number; b: number; sat: number; bri: number; flip?: boolean }> = {
  garden:     { r: 1.01, g: 1.02, b: 0.98, sat: 1.04, bri: 1.00 },
  courtyard:  { r: 1.04, g: 1.00, b: 0.94, sat: 1.02, bri: 1.02 },
  schoolyard: { r: 0.98, g: 1.01, b: 1.03, sat: 1.00, bri: 1.02 },
  village:    { r: 1.05, g: 0.99, b: 0.92, sat: 1.05, bri: 1.00 },
  riverside:  { r: 0.95, g: 1.02, b: 1.06, sat: 1.02, bri: 1.01 },
  market:     { r: 1.06, g: 0.97, b: 0.95, sat: 1.06, bri: 0.99 },
  park:       { r: 0.97, g: 1.05, b: 0.96, sat: 1.06, bri: 1.01 },
  classroom:  { r: 1.02, g: 1.01, b: 0.97, sat: 0.98, bri: 1.03 },
};

// ============================================================================
// FFmpeg raw RGBA decode & animated WebP encode helpers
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
      '-loglevel', 'error',
      '-i', srcPath,
      '-frames:v', '1',
      '-vf', `scale=${width}:${height}:flags=lanczos`,
      '-f', 'rawvideo',
      '-pix_fmt', 'rgba',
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
      '-loglevel', 'error',
      '-f', 'rawvideo',
      '-pix_fmt', 'rgba',
      '-s', `${width}x${height}`,
      '-r', String(fps),
      '-i', 'pipe:0',
      '-c:v', 'libwebp_anim',
      '-lossless', '0',
      '-quality', String(quality),
      '-compression_level', '5',
      '-preset', 'picture',
      '-loop', '0',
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
        try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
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
// High-precision per-row background matting & automatic 5-character slicing
// ============================================================================

interface CutoutSprite {
  w: number;
  h: number;
  rgba: Buffer;
}

function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Computes average background RGB for every row using the extreme left & right clear edge strips.
 * Handles subtle vertical sky-blue studio gradients cleanly!
 */
function sampleRowBg(buf: Buffer, W: number, H: number): Array<[number, number, number]> {
  const rowBg: Array<[number, number, number]> = new Array(H);
  for (let y = 0; y < H; y++) {
    let rs = 0, gs = 0, bs = 0, n = 0;
    for (let x = 0; x < 18; x++) {
      const i = (y * W + x) * 4;
      rs += buf[i]; gs += buf[i + 1]; bs += buf[i + 2]; n++;
    }
    for (let x = W - 18; x < W; x++) {
      const i = (y * W + x) * 4;
      rs += buf[i]; gs += buf[i + 1]; bs += buf[i + 2]; n++;
    }
    rowBg[y] = [rs / n, gs / n, bs / n];
  }
  return rowBg;
}

/**
 * Edge BFS floodfill matting:
 * Removes pale sky-blue studio background connected to the outer border,
 * preserves ALL white interior pixels (doctor coat, lab coat, chef hat, eyes, teeth, scroll),
 * and produces soft anti-aliased edges with gentle blue-despill.
 */
function extractCutoutsFromSheet(
  buf: Buffer,
  W: number,
  fullH: number,
  bottomCropRatio: number,
): CutoutSprite[] {
  const H = Math.floor(fullH * bottomCropRatio);
  const rowBg = sampleRowBg(buf, W, H);

  // Compute foreground mask via BFS from outer boundary
  const visited = new Uint8Array(W * H);
  const isBg = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0, tail = 0;

  const BG_HARD = 30; // Clearly studio sky-blue background
  const isBgCandidate = (x: number, y: number): boolean => {
    const i = (y * W + x) * 4;
    const [br, bg, bb] = rowBg[y];
    const r = buf[i], g = buf[i + 1], b = buf[i + 2];
    const d = colorDist(r, g, b, br, bg, bb);
    if (d <= BG_HARD) return true;
    // Also tolerate soft cast drop shadow directly on the pale blue floor (cool grey-blue)
    if (y > H * 0.80 && b >= g && b >= r && (b - r) >= 8 && Math.abs(g - (r + b) * 0.5) < 22 && d <= 68 && r > 125) {
      return true;
    }
    return false;
  };

  const push = (x: number, y: number) => {
    const idx = y * W + x;
    if (visited[idx]) return;
    if (!isBgCandidate(x, y)) return;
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

  // Also clear sky-blue holes enclosed between arm and torso / legs (still strongly sky-blue tinted!)
  for (let y = 0; y < H; y++) {
    const [br, bg, bb] = rowBg[y];
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      if (isBg[idx]) continue;
      const i = idx * 4;
      const r = buf[i], g = buf[i + 1], b = buf[i + 2];
      // Strictly sky-blue match (never touches white coats where b-r is near 0!)
      const d = colorDist(r, g, b, br, bg, bb);
      if (d <= 22 && (b - r) >= 24 && b >= g + 4) {
        isBg[idx] = 1;
      }
    }
  }

  // Build soft anti-aliased RGBA buffer
  const out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    const [br, bg, bb] = rowBg[y];
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      const si = idx * 4;
      if (isBg[idx]) {
        out[si] = 0; out[si + 1] = 0; out[si + 2] = 0; out[si + 3] = 0;
        continue;
      }
      let r = buf[si], g = buf[si + 1], b = buf[si + 2];
      let alpha = 255;

      // Soften 1px-2px border pixels adjacent to background to eliminate blue fringes
      let touchesBg = false;
      if (x > 0 && isBg[idx - 1]) touchesBg = true;
      else if (x + 1 < W && isBg[idx + 1]) touchesBg = true;
      else if (y > 0 && isBg[idx - W]) touchesBg = true;
      else if (y + 1 < H && isBg[idx + W]) touchesBg = true;

      if (touchesBg) {
        const d = colorDist(r, g, b, br, bg, bb);
        if (d < 56) {
          alpha = Math.max(0, Math.min(255, Math.round(((d - 18) / 38) * 255)));
        }
        // Subtle blue despill on sky-blue-adjacent edge pixels
        if (b > r + 12 && b > g + 4) {
          const spill = (b - Math.max(r, g)) * 0.65;
          b = Math.max(0, Math.round(b - spill));
          g = Math.max(0, Math.round(g - spill * 0.25));
        }
      }

      out[si] = r;
      out[si + 1] = g;
      out[si + 2] = b;
      out[si + 3] = alpha;
    }
  }

  // Split into 5 characters using 8-connected component labeling so diagonally overlapping
  // props (e.g., veena scroll, walking cane, lehenga hem) NEVER clip or bleed across neighbours!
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
      let hPtr = 0, tPtr = 0;
      bfsQ[tPtr++] = startIdx;
      labels[startIdx] = cid;
      let mass = 0, minX = x0, maxX = x0, minY = y0, maxY = y0, sumX = 0;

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

  // Keep the 5 largest connected components (the 5 standing characters), ordered left-to-right
  const main5 = [...comps]
    .sort((a, b) => b.mass - a.mass)
    .slice(0, 5)
    .sort((a, b) => a.sumX / a.mass - b.sumX / b.mass);

  // Assign each main component ID to its slot 0..4, and absorb tiny nearby detached fragments
  // (e.g., thin cane segment or pointer tip within 22px bbox gap) into their closest main character.
  const slotOfLabel = new Int8Array(nextLabel).fill(-1);
  main5.forEach((c, slot) => {
    slotOfLabel[c.id] = slot;
  });
  for (const c of comps) {
    if (slotOfLabel[c.id] !== -1 || c.mass < 12) continue;
    let bestSlot = -1;
    let bestGap = Infinity;
    for (let s = 0; s < 5; s++) {
      const m = main5[s];
      const gx = Math.max(0, c.minX - m.maxX, m.minX - c.maxX);
      const gy = Math.max(0, c.minY - m.maxY, m.minY - c.maxY);
      const gap = Math.hypot(gx, gy);
      if (gap < bestGap) {
        bestGap = gap;
        bestSlot = s;
      }
    }
    if (bestSlot >= 0 && bestGap <= 22) {
      slotOfLabel[c.id] = bestSlot;
    }
  }

  // Tightly crop each character with ONLY its own labeled pixels (zero neighbour bleed!)
  const sprites: CutoutSprite[] = [];
  for (let s = 0; s < 5; s++) {
    let minX = W, maxX = 0, minY = H, maxY = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (slotOfLabel[labels[y * W + x]] === s) {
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
        const sx = minX + x;
        const sy = minY + y;
        const idx = sy * W + sx;
        if (slotOfLabel[labels[idx]] === s) {
          const di = (y * sw + x) * 4;
          const si = idx * 4;
          rgba[di] = out[si];
          rgba[di + 1] = out[si + 1];
          rgba[di + 2] = out[si + 2];
          rgba[di + 3] = out[si + 3];
        }
      }
    }
    sprites.push({ w: sw, h: sh, rgba });
  }
  return sprites;
}

// ============================================================================
// Bilinear sprite blitter with optional gentle scale, atmospheric haze, & shadow
// ============================================================================

function blitSprite(
  canvas: Buffer,
  cw: number,
  ch: number,
  sprite: CutoutSprite,
  centerX: number,
  bottomY: number,
  targetH: number,
  haze = 0,
  hazeRgb: [number, number, number] = [255, 245, 224],
): void {
  const scale = targetH / sprite.h;
  const dw = Math.max(1, Math.round(sprite.w * scale));
  const dh = Math.max(1, Math.round(targetH));
  const x0 = Math.round(centerX - dw / 2);
  const y0 = Math.round(bottomY - dh);

  for (let dy = 0; dy < dh; dy++) {
    const cy = y0 + dy;
    if (cy < 0 || cy >= ch) continue;
    const sy = Math.min(sprite.h - 1, Math.max(0, (dy / dh) * (sprite.h - 1)));
    const sy0 = Math.floor(sy);
    const sy1 = Math.min(sprite.h - 1, sy0 + 1);
    const fy = sy - sy0;

    for (let dx = 0; dx < dw; dx++) {
      const cx = x0 + dx;
      if (cx < 0 || cx >= cw) continue;
      const sx = Math.min(sprite.w - 1, Math.max(0, (dx / dw) * (sprite.w - 1)));
      const sx0 = Math.floor(sx);
      const sx1 = Math.min(sprite.w - 1, sx0 + 1);
      const fx = sx - sx0;

      const i00 = (sy0 * sprite.w + sx0) * 4;
      const i10 = (sy0 * sprite.w + sx1) * 4;
      const i01 = (sy1 * sprite.w + sx0) * 4;
      const i11 = (sy1 * sprite.w + sx1) * 4;

      const w00 = (1 - fx) * (1 - fy);
      const w10 = fx * (1 - fy);
      const w01 = (1 - fx) * fy;
      const w11 = fx * fy;

      const sa =
        sprite.rgba[i00 + 3] * w00 +
        sprite.rgba[i10 + 3] * w10 +
        sprite.rgba[i01 + 3] * w01 +
        sprite.rgba[i11 + 3] * w11;
      if (sa <= 2) continue;

      const alpha = sa / 255;
      let sr =
        (sprite.rgba[i00] * sprite.rgba[i00 + 3] * w00 +
          sprite.rgba[i10] * sprite.rgba[i10 + 3] * w10 +
          sprite.rgba[i01] * sprite.rgba[i01 + 3] * w01 +
          sprite.rgba[i11] * sprite.rgba[i11 + 3] * w11) /
        Math.max(1, sa);
      let sg =
        (sprite.rgba[i00 + 1] * sprite.rgba[i00 + 3] * w00 +
          sprite.rgba[i10 + 1] * sprite.rgba[i10 + 3] * w10 +
          sprite.rgba[i01 + 1] * sprite.rgba[i01 + 3] * w01 +
          sprite.rgba[i11 + 1] * sprite.rgba[i11 + 3] * w11) /
        Math.max(1, sa);
      let sb =
        (sprite.rgba[i00 + 2] * sprite.rgba[i00 + 3] * w00 +
          sprite.rgba[i10 + 2] * sprite.rgba[i10 + 3] * w10 +
          sprite.rgba[i01 + 2] * sprite.rgba[i01 + 3] * w01 +
          sprite.rgba[i11 + 2] * sprite.rgba[i11 + 3] * w11) /
        Math.max(1, sa);

      if (haze > 0) {
        sr = sr * (1 - haze) + hazeRgb[0] * haze;
        sg = sg * (1 - haze) + hazeRgb[1] * haze;
        sb = sb * (1 - haze) + hazeRgb[2] * haze;
      }

      const di = (cy * cw + cx) * 4;
      const inv = 1 - alpha;
      canvas[di] = Math.round(sr * alpha + canvas[di] * inv);
      canvas[di + 1] = Math.round(sg * alpha + canvas[di + 1] * inv);
      canvas[di + 2] = Math.round(sb * alpha + canvas[di + 2] * inv);
      canvas[di + 3] = 255;
    }
  }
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

function tintBackground(src: Buffer, tint: { r: number; g: number; b: number; sat: number; bri: number }): Buffer {
  const out = Buffer.allocUnsafe(src.length);
  for (let i = 0; i < src.length; i += 4) {
    let r = src[i] * tint.bri * tint.r;
    let g = src[i + 1] * tint.bri * tint.g;
    let b = src[i + 2] * tint.bri * tint.b;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    r = lum + (r - lum) * tint.sat;
    g = lum + (g - lum) * tint.sat;
    b = lum + (b - lum) * tint.sat;
    out[i] = Math.max(0, Math.min(255, Math.round(r)));
    out[i + 1] = Math.max(0, Math.min(255, Math.round(g)));
    out[i + 2] = Math.max(0, Math.min(255, Math.round(b)));
    out[i + 3] = 255;
  }
  return out;
}

// ============================================================================
// Animated SVG overlays for Options (uniform card!) & Questions (distant सा का?)
// ============================================================================

function easeWave(phase: number): number {
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * phase);
}

function buildOptionBackdropSvg(w: number, h: number): string {
  // Identical lush sunlit warm-cream storybook portrait card backdrop for ALL 25 options
  // (zero visual reveal before selection!)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270" width="${w}" height="${h}">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FFEFF6"/>
        <stop offset="56%" stop-color="#FFF7E8"/>
        <stop offset="100%" stop-color="#FDECC8"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="46%" r="48%">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.95"/>
        <stop offset="65%" stop-color="#FCE7F3" stop-opacity="0.45"/>
        <stop offset="100%" stop-color="#FCE7F3" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#F5D7A4"/>
        <stop offset="100%" stop-color="#E7BA78"/>
      </linearGradient>
    </defs>
    <rect width="480" height="270" fill="url(#sky)"/>
    <circle cx="72" cy="52" r="46" fill="#FFFFFF" opacity="0.5"/>
    <circle cx="410" cy="48" r="54" fill="#FFFBEB" opacity="0.65"/>
    <circle cx="240" cy="128" r="130" fill="url(#glow)"/>
    <ellipse cx="48" cy="238" rx="74" ry="38" fill="#BBF7D0" opacity="0.55"/>
    <ellipse cx="436" cy="236" rx="80" ry="42" fill="#A7F3D0" opacity="0.55"/>
    <path d="M0 222 Q240 206 480 222 L480 270 L0 270 Z" fill="url(#floor)"/>
    <ellipse cx="240" cy="242" rx="78" ry="13" fill="#B45309" opacity="0.22"/>
    <circle cx="58" cy="212" r="5.5" fill="#F97316" opacity="0.8"/>
    <circle cx="72" cy="218" r="4.5" fill="#EC4899" opacity="0.75"/>
    <circle cx="412" cy="214" r="5.5" fill="#F59E0B" opacity="0.8"/>
    <circle cx="428" cy="208" r="4.5" fill="#EC4899" opacity="0.75"/>
  </svg>`;
}

function buildOptionHaloSvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const r1 = (94 + 14 * phase).toFixed(1);
  const op1 = Math.max(0.06, 0.58 * (1 - phase)).toFixed(3);
  const r2 = (82 + 8 * wave).toFixed(1);
  const sp1Y = (80 - 8 * wave).toFixed(1);
  const sp2Y = (104 + 6 * wave).toFixed(1);
  const spOp = (0.35 + 0.55 * wave).toFixed(3);
  const spOp2 = (0.85 - 0.5 * wave).toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270" width="${w}" height="${h}">
    <circle cx="240" cy="136" r="${r1}" fill="none" stroke="#EC4899" stroke-width="3.5" opacity="${op1}"/>
    <circle cx="240" cy="136" r="${r2}" fill="none" stroke="#F59E0B" stroke-width="2" stroke-dasharray="6 8" opacity="0.45"/>
    <g fill="#F59E0B" opacity="${spOp}" transform="translate(116 ${sp1Y})">
      <path d="M0,-9 L2.4,-2.4 L9,0 L2.4,2.4 L0,9 L-2.4,2.4 L-9,0 L-2.4,-2.4 Z"/>
    </g>
    <g fill="#EC4899" opacity="${spOp2}" transform="translate(364 ${sp2Y})">
      <path d="M0,-8 L2.2,-2.2 L8,0 L2.2,2.2 L0,8 L-2.2,2.2 L-8,0 L-2.2,-2.2 Z"/>
    </g>
    <circle cx="148" cy="${(160 - 5 * wave).toFixed(1)}" r="3.5" fill="#F472B6" opacity="${spOp2}"/>
    <circle cx="332" cy="${(172 + 5 * wave).toFixed(1)}" r="3.5" fill="#FBBF24" opacity="${spOp}"/>
  </svg>`;
}

function buildQuestionUnderlaySvg(w: number, h: number, tx: number, footY: number): string {
  // Ground contact shadow directly beneath the distant woman so she sits naturally in 3D space
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="${w}" height="${h}">
    <ellipse cx="${tx}" cy="${footY}" rx="42" ry="9" fill="#5C3A16" opacity="0.34"/>
    <ellipse cx="${tx}" cy="${footY}" rx="28" ry="5.5" fill="#3B230A" opacity="0.22"/>
  </svg>`;
}

function buildQuestionOverlaySvg(
  w: number,
  h: number,
  phase: number,
  fx: number,
  fy: number,
  tx: number,
  ty: number,
  ringR: number,
): string {
  // Feminine सा / का? pointing arc in vibrant rose-magenta (#DB2777), matching Abhyasa's
  // existing feminine convention from q6-girl-asks-friend.webp!
  const wave = easeWave(phase);
  const dashOff = (28 * (1 - phase)).toFixed(2);
  const pulseR = (ringR * (0.94 + 0.14 * phase)).toFixed(1);
  const pulseOp = Math.max(0.08, 0.78 * (1 - phase)).toFixed(3);
  const dotR = (10 + 7 * wave).toFixed(1);
  const bubbleY = (-7 * wave).toFixed(1);
  const bubbleS = (0.97 + 0.06 * wave).toFixed(3);
  const bx = tx;
  const by = ty - ringR - 46;

  // Smooth parabolic pointing arc from girl's fingertip to left edge of distant focus ring
  const arcEndX = tx - ringR - 10;
  const arcEndY = ty - 14;
  const midX = (fx + arcEndX) / 2;
  const midY = Math.min(fy, arcEndY) - 64;

  // Arrowhead tangent at arc end
  const tangX = arcEndX - midX;
  const tangY = arcEndY - midY;
  const tLen = Math.hypot(tangX, tangY) || 1;
  const ux = tangX / tLen;
  const uy = tangY / tLen;
  const nx = -uy;
  const ny = ux;
  const tipX = (arcEndX + ux * 9).toFixed(1);
  const tipY = (arcEndY + uy * 9).toFixed(1);
  const lx = (arcEndX - ux * 15 + nx * 12).toFixed(1);
  const ly = (arcEndY - uy * 15 + ny * 12).toFixed(1);
  const rx = (arcEndX - ux * 15 - nx * 12).toFixed(1);
  const ry = (arcEndY - uy * 15 - ny * 12).toFixed(1);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="${w}" height="${h}">
    <circle cx="${tx}" cy="${ty}" r="${pulseR}" fill="none" stroke="#EC4899" stroke-width="5" opacity="${pulseOp}"/>
    <circle cx="${tx}" cy="${ty}" r="${ringR}" fill="none" stroke="#DB2777" stroke-width="5.5"/>
    <path d="M ${fx} ${fy} Q ${midX} ${midY} ${arcEndX} ${arcEndY}" fill="none" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round" opacity="0.72"/>
    <path d="M ${fx} ${fy} Q ${midX} ${midY} ${arcEndX} ${arcEndY}" fill="none" stroke="#DB2777" stroke-width="6.5" stroke-linecap="round" stroke-dasharray="15 13" stroke-dashoffset="${dashOff}"/>
    <polygon points="${tipX},${tipY} ${lx},${ly} ${rx},${ry}" fill="#DB2777" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="${fx}" cy="${fy}" r="${dotR}" fill="#FCE7F3" opacity="0.78"/>
    <circle cx="${fx}" cy="${fy}" r="8" fill="#DB2777" stroke="#FFFFFF" stroke-width="2"/>
    <g transform="translate(${bx} ${(by + Number(bubbleY)).toFixed(1)}) scale(${bubbleS})">
      <path d="M-46,-34 h92 a20,20 0 0 1 20,20 v20 a20,20 0 0 1 -20,20 h-32 l-14,17 l-14,-17 h-32 a20,20 0 0 1 -20,-20 v-20 a20,20 0 0 1 20,-20 z"
            fill="#FFFDF8" stroke="#DB2777" stroke-width="5.5" stroke-linejoin="round"/>
      <text x="0" y="14" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="900" font-size="46" fill="#DB2777">?</text>
    </g>
  </svg>`;
}

// ============================================================================
// Main builder for Abhyāsa 3 (saa-kaa): 25 Q + 25 O = 50 genuine animated WebPs
// ============================================================================

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const t0 = Date.now();

  // 1. Slice & matte all 25 unique 3D Pixar-style female character sprites
  console.log('[1/3] Extracting 25 3D cartoon female character sprites from 5 sheets...');
  const spriteMap = new Map<string, CutoutSprite>();
  for (const sheet of SHEETS) {
    const { w, h } = await getImageSize(sheet.src);
    const raw = await decodeToRgba(sheet.src, w, h);
    const cutouts = extractCutoutsFromSheet(raw, w, h, sheet.bottomCropRatio);
    for (let i = 0; i < 5; i++) {
      const id = sheet.subjects[i];
      const sp = cutouts[i];
      spriteMap.set(id, sp);
      console.log(`  - ${id.padEnd(20)} ${sp.w}x${sp.h}`);
    }
  }

  // 2. Load the sunlit pointing-girl courtyard background once
  const Q_W = 480;
  const Q_H = 270;
  const O_W = 384;
  const O_H = 216;
  const FRAMES = 8;
  const FPS = 6;

  // Fingertip & distant standing position in 960x540 normalized viewBox
  const FX = 420;
  const FY = 240;
  const TX = 696;
  const FOOT_Y = 344;
  const DIST_H = 164; // Distant woman height in 960x540 (~30% of scene height!)
  const TY = FOOT_Y - DIST_H / 2;
  const RING_R = 86;

  const baseBgRgba = await decodeToRgba(BG_SCENE_PATH, Q_W, Q_H);
  const optBackdropRgba = renderSvgToRgba(buildOptionBackdropSvg(O_W, O_H), O_W, O_H);
  const qUnderlayRgba = renderSvgToRgba(buildQuestionUnderlaySvg(Q_W, Q_H, TX, FOOT_Y), Q_W, Q_H);

  // Pull settingId per subject from the actual saa-kaa seed lesson
  const seedEx = createSeedAbhyasaExercises().find((e) => e.id === 'saa-kaa')!;
  const subjectSetting = new Map<string, string>();
  for (const q of seedEx.questions) {
    if (q.questionMedia.subjectId) {
      subjectSetting.set(q.questionMedia.subjectId, q.questionMedia.settingId || 'garden');
    }
  }

  // 3. Render 25 Question animated WebPs + 25 Option animated WebPs
  console.log(`[2/3] Encoding 25 option animated WebPs (${O_W}x${O_H}, ${FRAMES}f@${FPS}fps)...`);
  const subjects = [...spriteMap.keys()];
  let totalBytes = 0;

  for (let idx = 0; idx < subjects.length; idx++) {
    const id = subjects[idx];
    const sprite = spriteMap.get(id)!;
    const outPath = path.join(OUT_DIR, `opt-${id}.webp`);
    const frames: Buffer[] = [];
    for (let f = 0; f < FRAMES; f++) {
      const phase = f / FRAMES;
      const wave = easeWave(phase);
      const canvas = Buffer.from(optBackdropRgba);
      const halo = renderSvgToRgba(buildOptionHaloSvg(O_W, O_H, phase), O_W, O_H);
      alphaOver(canvas, halo, canvas.length);
      // Gentle breathing bob + tiny scale pulse so every character feels vividly alive!
      const bobY = -3.2 * wave;
      const charH = O_H * (0.815 + 0.018 * wave);
      blitSprite(canvas, O_W, O_H, sprite, O_W / 2, O_H * 0.905 + bobY, charH);
      frames.push(canvas);
    }
    await encodeAnimatedWebp(frames, O_W, O_H, FPS, 58, outPath);
    const sz = fs.statSync(outPath).size;
    totalBytes += sz;
    if ((idx + 1) % 5 === 0 || idx === subjects.length - 1) {
      console.log(`  [${idx + 1}/25] opt-${id}.webp (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  console.log(`[3/3] Encoding 25 question animated WebPs (${Q_W}x${Q_H}, ${FRAMES}f@${FPS}fps)...`);
  for (let idx = 0; idx < subjects.length; idx++) {
    const id = subjects[idx];
    const sprite = spriteMap.get(id)!;
    const settingId = subjectSetting.get(id) || 'garden';
    const tint = SETTING_TINTS[settingId] || SETTING_TINTS.garden;
    const tintedBg = tintBackground(baseBgRgba, tint);
    const outPath = path.join(OUT_DIR, `q-${id}.webp`);

    const scaleX = Q_W / 960;
    const scaleY = Q_H / 540;
    const hazeRgb: [number, number, number] = [
      Math.round(255 * Math.min(1, tint.r)),
      Math.round(245 * Math.min(1, tint.g)),
      Math.round(224 * Math.min(1, tint.b)),
    ];

    const frames: Buffer[] = [];
    for (let f = 0; f < FRAMES; f++) {
      const phase = f / FRAMES;
      const wave = easeWave(phase);
      const canvas = Buffer.from(tintedBg);
      alphaOver(canvas, qUnderlayRgba, canvas.length);
      // Gentle living breathing motion inside the distant spotlight ring
      const distBobY = -2.2 * wave;
      const distCharH = DIST_H * scaleY * (1 + 0.025 * wave);
      blitSprite(canvas, Q_W, Q_H, sprite, TX * scaleX, (FOOT_Y + distBobY) * scaleY, distCharH, 0.09, hazeRgb);
      const overlay = renderSvgToRgba(buildQuestionOverlaySvg(Q_W, Q_H, phase, FX, FY, TX, TY, RING_R), Q_W, Q_H);
      alphaOver(canvas, overlay, canvas.length);
      frames.push(canvas);
    }
    await encodeAnimatedWebp(frames, Q_W, Q_H, FPS, 56, outPath);
    const sz = fs.statSync(outPath).size;
    totalBytes += sz;
    if ((idx + 1) % 5 === 0 || idx === subjects.length - 1) {
      console.log(`  [${idx + 1}/25] q-${id}.webp (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  console.log(`DONE! 50 animated WebPs in ${OUT_DIR} — ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB total (${(totalBytes / 50 / 1024).toFixed(1)} KB avg) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
