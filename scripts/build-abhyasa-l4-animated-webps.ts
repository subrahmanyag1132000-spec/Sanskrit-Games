import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';
import { createSeedAbhyasaExercises } from '../shared/abhyasaSeedData';

const OUT_DIR = 'public/assets/abhyasa-l4';
const BG_SCENE_PATH = 'src/assets/images/tat_bg_pointing_child_1798599319534.jpg';

interface SheetSpec {
  src: string;
  subjects: [string, string, string, string, string];
}

const SHEETS: SheetSpec[] = [
  {
    src: 'src/assets/images/tat_sheet1_objs_1798599314416.jpg',
    subjects: ['obj-pustakam', 'obj-phalam', 'obj-pushpam', 'obj-griham', 'obj-vahanam'],
  },
  {
    src: 'src/assets/images/tat_sheet2_objs_1798599315792.jpg',
    subjects: ['obj-kandukam', 'obj-kamalam', 'obj-patram', 'obj-mandiram', 'obj-udyanam'],
  },
  {
    src: 'src/assets/images/tat_sheet3_objs_1798599317444.jpg',
    subjects: ['obj-vimanam', 'obj-chhatram', 'obj-chakram', 'obj-bhojanam', 'obj-jalam'],
  },
  {
    src: 'src/assets/images/tat_sheet4_objs_1798599317335.jpg',
    subjects: ['obj-vastram', 'obj-vyajanam', 'obj-asanam', 'obj-upanetram', 'obj-chitram'],
  },
  {
    src: 'src/assets/images/tat_sheet5_objs_1798599318640.jpg',
    subjects: ['obj-sanganakam', 'obj-dvaram', 'obj-patram-vessel', 'obj-kridanakam', 'obj-kankanam'],
  },
];

// Subtle atmospheric lighting tints per settingId so all 25 question scenes feel rich and varied
const SETTING_TINTS: Record<string, { r: number; g: number; b: number; sat: number; bri: number }> = {
  garden:     { r: 1.00, g: 1.03, b: 0.98, sat: 1.05, bri: 1.00 },
  courtyard:  { r: 1.04, g: 1.00, b: 0.95, sat: 1.02, bri: 1.01 },
  schoolyard: { r: 0.98, g: 1.01, b: 1.04, sat: 1.00, bri: 1.02 },
  village:    { r: 1.05, g: 0.99, b: 0.92, sat: 1.06, bri: 1.00 },
  riverside:  { r: 0.94, g: 1.02, b: 1.06, sat: 1.02, bri: 1.01 },
  market:     { r: 1.06, g: 0.97, b: 0.95, sat: 1.06, bri: 0.99 },
  park:       { r: 0.96, g: 1.05, b: 0.97, sat: 1.06, bri: 1.01 },
  classroom:  { r: 1.02, g: 1.01, b: 0.98, sat: 0.99, bri: 1.03 },
};

// Gentle floating motion for airborne / spherical objects vs grounded objects
const FLOATING_SUBJECTS = new Set(['obj-vimanam', 'obj-kandukam', 'obj-patram', 'obj-upanetram', 'obj-kankanam']);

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
// Pastel-lilac (#EADFF8) BFS edge floodfill + enclosed hole clearing +
// 8-connected component labeling for all 25 objects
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

function isLilacPixel(r: number, g: number, b: number, br: number, bg: number, bb: number, maxDist: number): boolean {
  const d = colorDist(r, g, b, br, bg, bb);
  if (d > maxDist) return false;
  // Strict pastel lilac signature measured directly from sheets:
  // bg ≈ (227,212,253) -> b-r ≈ 21..26, b-g ≈ 35..41, r-g ≈ 14..15
  // Cool white/silver shading has r <= g, so r-g >= 8 cleanly protects it!
  return r - g >= 8 && b - g >= 22 && b - r >= 14 && b - r <= 38;
}

function extractCutoutsFromSheet(buf: Buffer, W: number, H: number): CutoutSprite[] {
  const rowBg = sampleRowBg(buf, W, H);

  const visited = new Uint8Array(W * H);
  const isBg = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0, tail = 0;

  const isBgCandidate = (x: number, y: number): boolean => {
    const i = (y * W + x) * 4;
    const [br, bg, bb] = rowBg[y];
    const r = buf[i], g = buf[i + 1], b = buf[i + 2];
    const d = colorDist(r, g, b, br, bg, bb);
    return d <= 24;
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

  // Clear enclosed pastel-lilac pockets (cart wheel spokes, fan grille, chair slats,
  // bangle center) strictly matching the measured flat lilac tone so white/silver
  // surfaces on airplane & laptop stay 100% opaque!
  for (let y = 0; y < H; y++) {
    const [br, bg, bb] = rowBg[y];
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      if (isBg[idx]) continue;
      const i = idx * 4;
      const r = buf[i], g = buf[i + 1], b = buf[i + 2];
      if (isLilacPixel(r, g, b, br, bg, bb, 20)) {
        isBg[idx] = 1;
      }
    }
  }

  // Soft anti-aliased RGBA output with gentle lilac edge despill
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
        // Subtle lilac despill on border pixels
        if (b > g + 8 && r > g + 2 && b >= r) {
          const spill = (b - g) * 0.45;
          b = Math.max(0, Math.round(b - spill));
          r = Math.max(0, Math.round(r - spill * 0.25));
        }
      }

      out[si] = r;
      out[si + 1] = g;
      out[si + 2] = b;
      out[si + 3] = alpha;
    }
  }

  // 8-connected component labeling to isolate the 5 objects cleanly left-to-right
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

  const main5 = [...comps]
    .sort((a, b) => b.mass - a.mass)
    .slice(0, 5)
    .sort((a, b) => a.sumX / a.mass - b.sumX / b.mass);

  // Absorb nearby detached parts (like the playful splash droplet above the water glass!)
  const slotOfLabel = new Int8Array(nextLabel).fill(-1);
  main5.forEach((c, slot) => {
    slotOfLabel[c.id] = slot;
  });
  for (const c of comps) {
    if (slotOfLabel[c.id] !== -1 || c.mass < 10) continue;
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
    if (bestSlot >= 0 && bestGap <= 48) {
      slotOfLabel[c.id] = bestSlot;
    }
  }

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
// Bilinear bounding-box sprite blitter (centers wide & tall objects evenly!)
// ============================================================================

function blitSpriteCentered(
  canvas: Buffer,
  cw: number,
  ch: number,
  sprite: CutoutSprite,
  centerX: number,
  centerY: number,
  maxW: number,
  maxH: number,
  scaleMult = 1,
  haze = 0,
  hazeRgb: [number, number, number] = [255, 248, 232],
): void {
  const baseScale = Math.min(maxW / sprite.w, maxH / sprite.h);
  const scale = baseScale * scaleMult;
  const dw = Math.max(1, Math.round(sprite.w * scale));
  const dh = Math.max(1, Math.round(sprite.h * scale));
  const x0 = Math.round(centerX - dw / 2);
  const y0 = Math.round(centerY - dh / 2);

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
// Emerald-teal (#0D9488) overlays for Neuter तत् / किम्!
// Distinct from Masculine sky-blue (#0284C7) and Feminine rose-magenta (#DB2777).
// ============================================================================

function easeWave(phase: number): number {
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * phase);
}

function buildOptionBackdropSvg(w: number, h: number): string {
  // Identical lush mint-cream storybook showcase backdrop for ALL 25 options
  // (zero visual reveal before selection!)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270" width="${w}" height="${h}">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#E6FBF6"/>
        <stop offset="56%" stop-color="#F7FFFC"/>
        <stop offset="100%" stop-color="#FEF6DF"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="46%" r="48%">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.96"/>
        <stop offset="65%" stop-color="#99F6E4" stop-opacity="0.40"/>
        <stop offset="100%" stop-color="#99F6E4" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#F5D7A4"/>
        <stop offset="100%" stop-color="#E7BA78"/>
      </linearGradient>
    </defs>
    <rect width="480" height="270" fill="url(#sky)"/>
    <circle cx="72" cy="52" r="46" fill="#FFFFFF" opacity="0.55"/>
    <circle cx="410" cy="48" r="54" fill="#FFFBEB" opacity="0.7"/>
    <circle cx="240" cy="132" r="134" fill="url(#glow)"/>
    <ellipse cx="48" cy="238" rx="74" ry="38" fill="#BBF7D0" opacity="0.55"/>
    <ellipse cx="436" cy="236" rx="80" ry="42" fill="#A7F3D0" opacity="0.55"/>
    <path d="M0 222 Q240 206 480 222 L480 270 L0 270 Z" fill="url(#floor)"/>
    <ellipse cx="240" cy="236" rx="84" ry="14" fill="#92400E" opacity="0.20"/>
    <circle cx="58" cy="212" r="5.5" fill="#F97316" opacity="0.8"/>
    <circle cx="72" cy="218" r="4.5" fill="#14B8A6" opacity="0.75"/>
    <circle cx="412" cy="214" r="5.5" fill="#F59E0B" opacity="0.8"/>
    <circle cx="428" cy="208" r="4.5" fill="#14B8A6" opacity="0.75"/>
  </svg>`;
}

function buildOptionHaloSvg(w: number, h: number, phase: number): string {
  const wave = easeWave(phase);
  const r1 = (94 + 14 * phase).toFixed(1);
  const op1 = Math.max(0.06, 0.56 * (1 - phase)).toFixed(3);
  const r2 = (82 + 8 * wave).toFixed(1);
  const sp1Y = (76 - 8 * wave).toFixed(1);
  const sp2Y = (102 + 6 * wave).toFixed(1);
  const spOp = (0.35 + 0.55 * wave).toFixed(3);
  const spOp2 = (0.85 - 0.5 * wave).toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270" width="${w}" height="${h}">
    <circle cx="240" cy="132" r="${r1}" fill="none" stroke="#0D9488" stroke-width="3.5" opacity="${op1}"/>
    <circle cx="240" cy="132" r="${r2}" fill="none" stroke="#F59E0B" stroke-width="2" stroke-dasharray="6 8" opacity="0.45"/>
    <g fill="#F59E0B" opacity="${spOp}" transform="translate(110 ${sp1Y})">
      <path d="M0,-9 L2.4,-2.4 L9,0 L2.4,2.4 L0,9 L-2.4,2.4 L-9,0 L-2.4,-2.4 Z"/>
    </g>
    <g fill="#0D9488" opacity="${spOp2}" transform="translate(370 ${sp2Y})">
      <path d="M0,-8 L2.2,-2.2 L8,0 L2.2,2.2 L0,8 L-2.2,2.2 L-8,0 L-2.2,-2.2 Z"/>
    </g>
    <circle cx="144" cy="${(162 - 5 * wave).toFixed(1)}" r="3.5" fill="#2DD4BF" opacity="${spOp2}"/>
    <circle cx="336" cy="${(172 + 5 * wave).toFixed(1)}" r="3.5" fill="#FBBF24" opacity="${spOp}"/>
  </svg>`;
}

function buildQuestionUnderlaySvg(w: number, h: number, tx: number, shadowY: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="${w}" height="${h}">
    <ellipse cx="${tx}" cy="${shadowY}" rx="68" ry="13" fill="#6B441C" opacity="0.28"/>
    <ellipse cx="${tx}" cy="${shadowY}" rx="42" ry="8" fill="#462B10" opacity="0.18"/>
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
  // Emerald-teal #0D9488 distant pointing arc & '?' bubble for neuter तत् / किम्!
  const wave = easeWave(phase);
  const dashOff = (28 * (1 - phase)).toFixed(2);
  const pulseR = (ringR * (0.94 + 0.14 * phase)).toFixed(1);
  const pulseOp = Math.max(0.08, 0.78 * (1 - phase)).toFixed(3);
  const dotR = (10 + 7 * wave).toFixed(1);
  const bubbleY = (-7 * wave).toFixed(1);
  const bubbleS = (0.97 + 0.06 * wave).toFixed(3);
  const bx = tx;
  const by = ty - ringR - 46;

  const arcEndX = tx - ringR - 10;
  const arcEndY = ty - 22;
  const midX = (fx + arcEndX) / 2;
  const midY = Math.min(fy, arcEndY) - 62;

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
    <circle cx="${tx}" cy="${ty}" r="${pulseR}" fill="none" stroke="#2DD4BF" stroke-width="5" opacity="${pulseOp}"/>
    <circle cx="${tx}" cy="${ty}" r="${ringR}" fill="none" stroke="#0D9488" stroke-width="5.5"/>
    <path d="M ${fx} ${fy} Q ${midX} ${midY} ${arcEndX} ${arcEndY}" fill="none" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round" opacity="0.78"/>
    <path d="M ${fx} ${fy} Q ${midX} ${midY} ${arcEndX} ${arcEndY}" fill="none" stroke="#0D9488" stroke-width="6.5" stroke-linecap="round" stroke-dasharray="15 13" stroke-dashoffset="${dashOff}"/>
    <polygon points="${tipX},${tipY} ${lx},${ly} ${rx},${ry}" fill="#0D9488" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="${fx}" cy="${fy}" r="${dotR}" fill="#99F6E4" opacity="0.82"/>
    <circle cx="${fx}" cy="${fy}" r="8" fill="#0D9488" stroke="#FFFFFF" stroke-width="2"/>
    <g transform="translate(${bx} ${(by + Number(bubbleY)).toFixed(1)}) scale(${bubbleS})">
      <path d="M-46,-34 h92 a20,20 0 0 1 20,20 v20 a20,20 0 0 1 -20,20 h-32 l-14,17 l-14,-17 h-32 a20,20 0 0 1 -20,-20 v-20 a20,20 0 0 1 20,-20 z"
            fill="#FFFDF8" stroke="#0D9488" stroke-width="5.5" stroke-linejoin="round"/>
      <text x="0" y="14" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="900" font-size="46" fill="#0D9488">?</text>
    </g>
  </svg>`;
}

// ============================================================================
// Main builder for Abhyāsa 4 (tat-kim): 25 Q + 25 O = 50 crisp animated WebPs
// ============================================================================

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const t0 = Date.now();

  console.log('[1/3] Extracting 25 3D Pixar-style neuter object sprites from 5 sheets...');
  const spriteMap = new Map<string, CutoutSprite>();
  for (const sheet of SHEETS) {
    const { w, h } = await getImageSize(sheet.src);
    const raw = await decodeToRgba(sheet.src, w, h);
    const cutouts = extractCutoutsFromSheet(raw, w, h);
    for (let i = 0; i < 5; i++) {
      const id = sheet.subjects[i];
      const sp = cutouts[i];
      spriteMap.set(id, sp);
      console.log(`  - ${id.padEnd(20)} ${sp.w}x${sp.h}`);
    }
  }

  const Q_W = 640;
  const Q_H = 360;
  const O_W = 480;
  const O_H = 270;
  const FRAMES = 8;
  const FPS = 6;

  // Fingertip & wide-open sunlit courtyard position in 960x540 normalized viewBox
  const FX = 466;
  const FY = 197;
  const TX = 740;
  const TY = 304;
  const SHADOW_Y = 392;
  const RING_R = 104;
  const Q_BOX_W = 154;
  const Q_BOX_H = 142;

  const baseBgRgba = await decodeToRgba(BG_SCENE_PATH, Q_W, Q_H);
  const optBackdropRgba = renderSvgToRgba(buildOptionBackdropSvg(O_W, O_H), O_W, O_H);
  const qUnderlayRgba = renderSvgToRgba(buildQuestionUnderlaySvg(Q_W, Q_H, TX, SHADOW_Y), Q_W, Q_H);

  const seedEx = createSeedAbhyasaExercises().find((e) => e.id === 'tat-kim')!;
  const subjectSetting = new Map<string, string>();
  for (const q of seedEx.questions) {
    if (q.questionMedia.subjectId) {
      subjectSetting.set(q.questionMedia.subjectId, q.questionMedia.settingId || 'garden');
    }
  }

  console.log(`[2/3] Encoding 25 option animated WebPs (${O_W}x${O_H}, ${FRAMES}f@${FPS}fps)...`);
  const subjects = [...spriteMap.keys()];
  let totalBytes = 0;

  for (let idx = 0; idx < subjects.length; idx++) {
    const id = subjects[idx];
    const sprite = spriteMap.get(id)!;
    const isFloat = FLOATING_SUBJECTS.has(id);
    const outPath = path.join(OUT_DIR, `opt-${id}.webp`);
    const frames: Buffer[] = [];
    for (let f = 0; f < FRAMES; f++) {
      const phase = f / FRAMES;
      const wave = easeWave(phase);
      const canvas = Buffer.from(optBackdropRgba);
      const halo = renderSvgToRgba(buildOptionHaloSvg(O_W, O_H, phase), O_W, O_H);
      alphaOver(canvas, halo, canvas.length);
      const bobY = (isFloat ? -8.0 : -3.8) * wave;
      const scaleMult = 1 + 0.028 * wave;
      blitSpriteCentered(
        canvas, O_W, O_H, sprite,
        O_W / 2, O_H * 0.495 + bobY,
        O_W * 0.42, O_H * 0.66,
        scaleMult,
      );
      frames.push(canvas);
    }
    await encodeAnimatedWebp(frames, O_W, O_H, FPS, 60, outPath);
    const sz = fs.statSync(outPath).size;
    totalBytes += sz;
    if ((idx + 1) % 5 === 0 || idx === subjects.length - 1) {
      console.log(`  [${idx + 1}/25] opt-${id}.webp (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  console.log(`[3/3] Encoding 25 question animated WebPs (${Q_W}x${Q_H}, ${FRAMES}f@${FPS}fps)...`);
  const scaleX = Q_W / 960;
  const scaleY = Q_H / 540;

  for (let idx = 0; idx < subjects.length; idx++) {
    const id = subjects[idx];
    const sprite = spriteMap.get(id)!;
    const isFloat = FLOATING_SUBJECTS.has(id);
    const settingId = subjectSetting.get(id) || 'garden';
    const tint = SETTING_TINTS[settingId] || SETTING_TINTS.garden;
    const tintedBg = tintBackground(baseBgRgba, tint);
    const outPath = path.join(OUT_DIR, `q-${id}.webp`);

    const hazeRgb: [number, number, number] = [
      Math.round(255 * Math.min(1, tint.r)),
      Math.round(248 * Math.min(1, tint.g)),
      Math.round(232 * Math.min(1, tint.b)),
    ];

    const frames: Buffer[] = [];
    for (let f = 0; f < FRAMES; f++) {
      const phase = f / FRAMES;
      const wave = easeWave(phase);
      const canvas = Buffer.from(tintedBg);
      alphaOver(canvas, qUnderlayRgba, canvas.length);
      const bobY = (isFloat ? -6.5 : -2.6) * wave;
      const scaleMult = 1 + 0.03 * wave;
      blitSpriteCentered(
        canvas, Q_W, Q_H, sprite,
        TX * scaleX, (TY + bobY) * scaleY,
        Q_BOX_W * scaleX, Q_BOX_H * scaleY,
        scaleMult,
        0.05,
        hazeRgb,
      );
      const overlay = renderSvgToRgba(buildQuestionOverlaySvg(Q_W, Q_H, phase, FX, FY, TX, TY, RING_R), Q_W, Q_H);
      alphaOver(canvas, overlay, canvas.length);
      frames.push(canvas);
    }
    await encodeAnimatedWebp(frames, Q_W, Q_H, FPS, 55, outPath);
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
