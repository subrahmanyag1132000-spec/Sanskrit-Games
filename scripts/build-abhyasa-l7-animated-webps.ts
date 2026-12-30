import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';

const OUT_DIR = 'public/assets/abhyasa-l7';
const BG_GARDEN = 'src/assets/images/aam_bg_garden_stage_1798624367097.jpg';

type Kind = 'male' | 'female' | 'obj';
type ConfirmMode = 'confirm-yes' | 'confirm-no' | 'confirm-ask';

interface SheetSpec {
  src: string;
  kind: Kind;
  bottomCropRatio: number;
  subjects: [string, string, string, string, string];
}

const SHEETS: SheetSpec[] = [
  // Male sheets (sky-blue #DCEFFF background)
  { src: 'src/assets/images/sah_sheet1_chars_1798598701922.jpg', kind: 'male', bottomCropRatio: 0.99,
    subjects: ['male-balakah', 'male-vaidyah', 'male-arakshakah', 'male-shikshakah', 'male-krishakah'] },
  { src: 'src/assets/images/sah_sheet2_chars_1798598701313.jpg', kind: 'male', bottomCropRatio: 0.99,
    subjects: ['male-gayakah', 'male-lekhakah', 'male-sevakah', 'male-raja', 'male-sainikah'] },
  { src: 'src/assets/images/sah_sheet3_chars_1798598702319.jpg', kind: 'male', bottomCropRatio: 0.99,
    subjects: ['male-chalakah', 'male-chitrakarah', 'male-pachakah', 'male-takshakah', 'male-shilpi'] },
  { src: 'src/assets/images/sah_sheet4_chars_1798598704779.jpg', kind: 'male', bottomCropRatio: 0.99,
    subjects: ['male-napitah', 'male-kumbhakarah', 'male-sauchikah', 'male-vaijnanikah', 'male-kridakah'] },
  { src: 'src/assets/images/sah_sheet5_chars_1798598706146.jpg', kind: 'male', bottomCropRatio: 0.99,
    subjects: ['male-navikah', 'male-mali', 'male-vyapari', 'male-dhivarah', 'male-vadakah'] },

  // Female sheets (sky-blue #DCEFFF background; sheets 1 & 4 crop bottom text labels)
  { src: 'src/assets/images/saa_sheet1_chars_1798597858231.jpg', kind: 'female', bottomCropRatio: 0.905,
    subjects: ['female-balika', 'female-shikshika', 'female-vaidya', 'female-sevika', 'female-lekhika'] },
  { src: 'src/assets/images/saa_sheet2_chars_1798597857214.jpg', kind: 'female', bottomCropRatio: 0.985,
    subjects: ['female-gayika', 'female-nartaki', 'female-mata', 'female-chitrakartri', 'female-pachika'] },
  { src: 'src/assets/images/saa_sheet3_chars_1798597859621.jpg', kind: 'female', bottomCropRatio: 0.985,
    subjects: ['female-krishika', 'female-chalika', 'female-kridika', 'female-vaijnanika', 'female-arakshika'] },
  { src: 'src/assets/images/saa_sheet4_chars_1798597861801.jpg', kind: 'female', bottomCropRatio: 0.905,
    subjects: ['female-rajni', 'female-adhyapika', 'female-chhatra', 'female-sakhi', 'female-bhagini'] },
  { src: 'src/assets/images/saa_sheet5_chars_1798597861619.jpg', kind: 'female', bottomCropRatio: 0.985,
    subjects: ['female-pitamahi', 'female-kavayitri', 'female-vadika', 'female-malini', 'female-nayika'] },

  // Neuter object sheets (pastel-lilac #EADFF8 background)
  { src: 'src/assets/images/tat_sheet1_objs_1798599314416.jpg', kind: 'obj', bottomCropRatio: 1.0,
    subjects: ['obj-pustakam', 'obj-phalam', 'obj-pushpam', 'obj-griham', 'obj-vahanam'] },
  { src: 'src/assets/images/tat_sheet2_objs_1798599315792.jpg', kind: 'obj', bottomCropRatio: 1.0,
    subjects: ['obj-kandukam', 'obj-kamalam', 'obj-patram', 'obj-mandiram', 'obj-udyanam'] },
  { src: 'src/assets/images/tat_sheet3_objs_1798599317444.jpg', kind: 'obj', bottomCropRatio: 1.0,
    subjects: ['obj-vimanam', 'obj-chhatram', 'obj-chakram', 'obj-bhojanam', 'obj-jalam'] },
  { src: 'src/assets/images/tat_sheet4_objs_1798599317335.jpg', kind: 'obj', bottomCropRatio: 1.0,
    subjects: ['obj-vastram', 'obj-vyajanam', 'obj-asanam', 'obj-upanetram', 'obj-chitram'] },
  { src: 'src/assets/images/tat_sheet5_objs_1798599318640.jpg', kind: 'obj', bottomCropRatio: 1.0,
    subjects: ['obj-sanganakam', 'obj-dvaram', 'obj-patram-vessel', 'obj-kridanakam', 'obj-kankanam'] },
];

const SETTING_TINTS: Record<string, { r: number; g: number; b: number; sat: number; bri: number }> = {
  garden:     { r: 1.00, g: 1.02, b: 0.98, sat: 1.04, bri: 1.00 },
  courtyard:  { r: 1.03, g: 1.00, b: 0.96, sat: 1.02, bri: 1.01 },
  schoolyard: { r: 0.98, g: 1.01, b: 1.03, sat: 1.00, bri: 1.02 },
  village:    { r: 1.04, g: 0.99, b: 0.94, sat: 1.05, bri: 1.00 },
  riverside:  { r: 0.95, g: 1.02, b: 1.05, sat: 1.02, bri: 1.01 },
  market:     { r: 1.05, g: 0.98, b: 0.96, sat: 1.05, bri: 0.99 },
  park:       { r: 0.97, g: 1.04, b: 0.97, sat: 1.05, bri: 1.01 },
  classroom:  { r: 1.02, g: 1.01, b: 0.98, sat: 0.99, bri: 1.02 },
};

const FLOATING_OBJS = new Set(['obj-vimanam', 'obj-kandukam', 'obj-patram', 'obj-upanetram', 'obj-kankanam']);

// ============================================================================
// FFmpeg helpers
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
// Proven 8-connected component matting (sky-blue for people, lilac for objects)
// ============================================================================

interface CutoutSprite {
  w: number;
  h: number;
  rgba: Buffer;
  kind: Kind;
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

function extractCutoutsFromSheet(
  buf: Buffer,
  W: number,
  fullH: number,
  bottomCropRatio: number,
  kind: Kind,
): CutoutSprite[] {
  const H = Math.floor(fullH * bottomCropRatio);
  const rowBg = sampleRowBg(buf, W, H);
  const isObj = kind === 'obj';

  const visited = new Uint8Array(W * H);
  const isBg = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0, tail = 0;

  const isBgCandidate = (x: number, y: number): boolean => {
    const i = (y * W + x) * 4;
    const [br, bg, bb] = rowBg[y];
    const r = buf[i], g = buf[i + 1], b = buf[i + 2];
    const d = colorDist(r, g, b, br, bg, bb);
    if (isObj) return d <= 18 && r - g >= 6 && b - g >= 18 && b - r >= 10;
    if (d <= 30) return true;
    if (y > H * 0.80 && b >= g && b >= r && (b - r) >= 8 && Math.abs(g - (r + b) * 0.5) < 22 && d <= 80 && r > 110) {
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

  for (let y = 0; y < H; y++) {
    const [br, bg, bb] = rowBg[y];
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      if (isBg[idx]) continue;
      const i = idx * 4;
      const r = buf[i], g = buf[i + 1], b = buf[i + 2];
      const d = colorDist(r, g, b, br, bg, bb);
      if (isObj) {
        if (d <= 20 && r - g >= 8 && b - g >= 22 && b - r >= 14 && b - r <= 38) {
          isBg[idx] = 1;
        }
      } else {
        if (d <= 26 && (b - r) >= 22 && b >= g + 3) {
          isBg[idx] = 1;
        }
      }
    }
  }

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
        if (isObj) {
          if (b > g + 8 && r > g + 2 && b >= r) {
            const spill = (b - g) * 0.45;
            b = Math.max(0, Math.round(b - spill));
            r = Math.max(0, Math.round(r - spill * 0.25));
          }
        } else {
          if (b > r + 12 && b > g + 4) {
            const spill = (b - Math.max(r, g)) * 0.65;
            b = Math.max(0, Math.round(b - spill));
            g = Math.max(0, Math.round(g - spill * 0.25));
          }
        }
      }

      out[si] = r;
      out[si + 1] = g;
      out[si + 2] = b;
      out[si + 3] = alpha;
    }
  }

  const labels = new Int32Array(W * H);
  interface Comp { id: number; mass: number; minX: number; maxX: number; minY: number; maxY: number; sumX: number; }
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

  const slotOfLabel = new Int8Array(nextLabel).fill(-1);
  main5.forEach((c, slot) => { slotOfLabel[c.id] = slot; });
  const maxGap = isObj ? 48 : 28;
  for (const c of comps) {
    if (slotOfLabel[c.id] !== -1 || c.mass < 10) continue;
    let bestSlot = -1, bestGap = Infinity;
    for (let s = 0; s < 5; s++) {
      const m = main5[s];
      const gx = Math.max(0, c.minX - m.maxX, m.minX - c.maxX);
      const gy = Math.max(0, c.minY - m.maxY, m.minY - c.maxY);
      const gap = Math.hypot(gx, gy);
      if (gap < bestGap) { bestGap = gap; bestSlot = s; }
    }
    if (bestSlot >= 0 && bestGap <= maxGap) slotOfLabel[c.id] = bestSlot;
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
        const sx = minX + x, sy = minY + y, idx = sy * W + sx;
        if (slotOfLabel[labels[idx]] === s) {
          const di = (y * sw + x) * 4, si = idx * 4;
          rgba[di] = out[si]; rgba[di + 1] = out[si + 1]; rgba[di + 2] = out[si + 2]; rgba[di + 3] = out[si + 3];
        }
      }
    }
    sprites.push({ w: sw, h: sh, rgba, kind });
  }
  return sprites;
}

/** Create a softly desaturated/faded version of a sprite for the REJECTED `claimedSubjectId` side! */
function makeMutedSprite(src: CutoutSprite): CutoutSprite {
  const rgba = Buffer.allocUnsafe(src.rgba.length);
  for (let i = 0; i < src.rgba.length; i += 4) {
    const r = src.rgba[i], g = src.rgba[i + 1], b = src.rgba[i + 2], a = src.rgba[i + 3];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    rgba[i] = Math.round(lum * 0.72 + r * 0.28 + 18 * (1 - lum / 255));
    rgba[i + 1] = Math.round(lum * 0.72 + g * 0.28 + 6 * (1 - lum / 255));
    rgba[i + 2] = Math.round(lum * 0.72 + b * 0.28 + 6 * (1 - lum / 255));
    rgba[i + 3] = Math.round(a * 0.74);
  }
  return { w: src.w, h: src.h, rgba, kind: src.kind };
}

// ============================================================================
// Bilinear compositors
// ============================================================================

function blitRaw(
  canvas: Buffer, cw: number, ch: number, sprite: CutoutSprite,
  x0: number, y0: number, dw: number, dh: number,
): void {
  for (let dy = 0; dy < dh; dy++) {
    const cy = y0 + dy;
    if (cy < 0 || cy >= ch) continue;
    const sy = Math.min(sprite.h - 1, Math.max(0, (dy / dh) * (sprite.h - 1)));
    const sy0 = Math.floor(sy), sy1 = Math.min(sprite.h - 1, sy0 + 1), fy = sy - sy0;
    for (let dx = 0; dx < dw; dx++) {
      const cx = x0 + dx;
      if (cx < 0 || cx >= cw) continue;
      const sx = Math.min(sprite.w - 1, Math.max(0, (dx / dw) * (sprite.w - 1)));
      const sx0 = Math.floor(sx), sx1 = Math.min(sprite.w - 1, sx0 + 1), fx = sx - sx0;
      const i00 = (sy0 * sprite.w + sx0) * 4, i10 = (sy0 * sprite.w + sx1) * 4;
      const i01 = (sy1 * sprite.w + sx0) * 4, i11 = (sy1 * sprite.w + sx1) * 4;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      const sa = sprite.rgba[i00 + 3] * w00 + sprite.rgba[i10 + 3] * w10 + sprite.rgba[i01 + 3] * w01 + sprite.rgba[i11 + 3] * w11;
      if (sa <= 2) continue;
      const alpha = sa / 255, inv = 1 - alpha;
      const sr = (sprite.rgba[i00] * sprite.rgba[i00 + 3] * w00 + sprite.rgba[i10] * sprite.rgba[i10 + 3] * w10 + sprite.rgba[i01] * sprite.rgba[i01 + 3] * w01 + sprite.rgba[i11] * sprite.rgba[i11 + 3] * w11) / Math.max(1, sa);
      const sg = (sprite.rgba[i00 + 1] * sprite.rgba[i00 + 3] * w00 + sprite.rgba[i10 + 1] * sprite.rgba[i10 + 3] * w10 + sprite.rgba[i01 + 1] * sprite.rgba[i01 + 3] * w01 + sprite.rgba[i11 + 1] * sprite.rgba[i11 + 3] * w11) / Math.max(1, sa);
      const sb = (sprite.rgba[i00 + 2] * sprite.rgba[i00 + 3] * w00 + sprite.rgba[i10 + 2] * sprite.rgba[i10 + 3] * w10 + sprite.rgba[i01 + 2] * sprite.rgba[i01 + 3] * w01 + sprite.rgba[i11 + 2] * sprite.rgba[i11 + 3] * w11) / Math.max(1, sa);
      const di = (cy * cw + cx) * 4;
      canvas[di] = Math.round(sr * alpha + canvas[di] * inv);
      canvas[di + 1] = Math.round(sg * alpha + canvas[di + 1] * inv);
      canvas[di + 2] = Math.round(sb * alpha + canvas[di + 2] * inv);
      canvas[di + 3] = 255;
    }
  }
}

function blitSubjectFitted(
  canvas: Buffer, cw: number, ch: number, sp: CutoutSprite,
  cx: number, footY: number, maxW: number, maxH: number, scaleMult = 1,
): void {
  if (sp.kind === 'obj') {
    const s = Math.min(maxW / sp.w, maxH / sp.h) * scaleMult;
    const dw = Math.max(1, Math.round(sp.w * s)), dh = Math.max(1, Math.round(sp.h * s));
    blitRaw(canvas, cw, ch, sp, Math.round(cx - dw / 2), Math.round(footY - dh - (maxH - dh) * 0.25), dw, dh);
  } else {
    const s = Math.min(maxW / sp.w, maxH / sp.h) * scaleMult;
    const dw = Math.max(1, Math.round(sp.w * s)), dh = Math.max(1, Math.round(sp.h * s));
    blitRaw(canvas, cw, ch, sp, Math.round(cx - dw / 2), Math.round(footY - dh), dw, dh);
  }
}

function alphaOver(dst: Buffer, overlay: Buffer, len: number): void {
  for (let i = 0; i < len; i += 4) {
    const oa = overlay[i + 3];
    if (oa === 0) continue;
    if (oa === 255) {
      dst[i] = overlay[i]; dst[i + 1] = overlay[i + 1]; dst[i + 2] = overlay[i + 2]; dst[i + 3] = 255;
    } else {
      const a = oa / 255, inv = 1 - a;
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
    let r = src[i] * tint.bri * tint.r, g = src[i + 1] * tint.bri * tint.g, b = src[i + 2] * tint.bri * tint.b;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    r = lum + (r - lum) * tint.sat; g = lum + (g - lum) * tint.sat; b = lum + (b - lum) * tint.sat;
    out[i] = Math.max(0, Math.min(255, Math.round(r)));
    out[i + 1] = Math.max(0, Math.min(255, Math.round(g)));
    out[i + 2] = Math.max(0, Math.min(255, Math.round(b)));
    out[i + 3] = 255;
  }
  return out;
}

// ============================================================================
// Crisp HD 1024×576 SVG grammar for आम् (✓) / न (✗ → ✓) / वा? (?)
// ============================================================================

function easeWave(phase: number): number {
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * phase);
}

function checkBadgeSvg(cx: number, cy: number, r: number, scale = 1): string {
  return `<g transform="translate(${cx} ${cy}) scale(${scale.toFixed(3)})">
    <circle cx="0" cy="4" r="${r + 4}" fill="#052E16" opacity="0.20"/>
    <circle cx="0" cy="0" r="${r}" fill="#16A34A" stroke="#FFFFFF" stroke-width="7"/>
    <path d="M ${-r * 0.44} ${r * 0.04} L ${-r * 0.12} ${r * 0.36} L ${r * 0.46} ${-r * 0.32}"
          fill="none" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;
}

function crossBadgeSvg(cx: number, cy: number, r: number, scale = 1): string {
  const k = r * 0.40;
  return `<g transform="translate(${cx} ${cy}) scale(${scale.toFixed(3)})">
    <circle cx="0" cy="4" r="${r + 4}" fill="#450A0A" opacity="0.20"/>
    <circle cx="0" cy="0" r="${r}" fill="#DC2626" stroke="#FFFFFF" stroke-width="7"/>
    <path d="M ${-k} ${-k} L ${k} ${k} M ${k} ${-k} L ${-k} ${k}"
          fill="none" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round"/>
  </g>`;
}

function bigCrossOverlaySvg(cx: number, cy: number, half: number, opacity = 0.88): string {
  return `<g opacity="${opacity.toFixed(3)}" stroke-linecap="round">
    <line x1="${cx - half}" y1="${cy - half}" x2="${cx + half}" y2="${cy + half}" stroke="#FFFFFF" stroke-width="24"/>
    <line x1="${cx + half}" y1="${cy - half}" x2="${cx - half}" y2="${cy + half}" stroke="#FFFFFF" stroke-width="24"/>
    <line x1="${cx - half}" y1="${cy - half}" x2="${cx + half}" y2="${cy + half}" stroke="#DC2626" stroke-width="14"/>
    <line x1="${cx + half}" y1="${cy - half}" x2="${cx - half}" y2="${cy + half}" stroke="#DC2626" stroke-width="14"/>
  </g>`;
}

function questionBadgeSvg(cx: number, cy: number, r: number, scale = 1): string {
  return `<g transform="translate(${cx} ${cy}) scale(${scale.toFixed(3)})">
    <circle cx="0" cy="4" r="${r + 4}" fill="#451A03" opacity="0.20"/>
    <circle cx="0" cy="0" r="${r}" fill="#D97706" stroke="#FFFFFF" stroke-width="7"/>
    <text x="0" y="${Math.round(r * 0.37)}" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="900" font-size="${Math.round(r * 1.15)}" fill="#FFFFFF">?</text>
  </g>`;
}

function buildOptionBackdropSvg(w: number, h: number, mode: ConfirmMode): string {
  if (mode === 'confirm-yes') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#DCFCE7"/>
          <stop offset="56%" stop-color="#F4FFF7"/>
          <stop offset="100%" stop-color="#FEF6DB"/>
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="46%" r="48%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.96"/>
          <stop offset="65%" stop-color="#BBF7D0" stop-opacity="0.48"/>
          <stop offset="100%" stop-color="#BBF7D0" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#D7F3C2"/>
          <stop offset="100%" stop-color="#AEDFA0"/>
        </linearGradient>
      </defs>
      <rect width="1024" height="576" fill="url(#sky)"/>
      <circle cx="154" cy="112" r="96" fill="#FFFFFF" opacity="0.55"/>
      <circle cx="876" cy="102" r="112" fill="#FFFBEB" opacity="0.65"/>
      <circle cx="512" cy="276" r="284" fill="url(#glow)"/>
      <path d="M0 474 Q512 440 1024 474 L1024 576 L0 576 Z" fill="url(#floor)"/>
      <ellipse cx="512" cy="516" rx="184" ry="28" fill="#14532D" opacity="0.18"/>
      <circle cx="122" cy="452" r="11" fill="#22C55E" opacity="0.72"/>
      <circle cx="154" cy="468" r="8" fill="#FBBF24" opacity="0.75"/>
      <circle cx="888" cy="454" r="11" fill="#16A34A" opacity="0.72"/>
    </svg>`;
  }

  if (mode === 'confirm-ask') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FEF0C7"/>
          <stop offset="56%" stop-color="#FFFBF0"/>
          <stop offset="100%" stop-color="#FDE6B8"/>
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="46%" r="48%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.96"/>
          <stop offset="65%" stop-color="#FDE68A" stop-opacity="0.46"/>
          <stop offset="100%" stop-color="#FDE68A" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#F6D79A"/>
          <stop offset="100%" stop-color="#E7BA73"/>
        </linearGradient>
      </defs>
      <rect width="1024" height="576" fill="url(#sky)"/>
      <circle cx="154" cy="112" r="96" fill="#FFFFFF" opacity="0.55"/>
      <circle cx="876" cy="102" r="112" fill="#FFFBEB" opacity="0.72"/>
      <circle cx="512" cy="276" r="284" fill="url(#glow)"/>
      <path d="M0 474 Q512 440 1024 474 L1024 576 L0 576 Z" fill="url(#floor)"/>
      <ellipse cx="512" cy="516" rx="184" ry="28" fill="#78350F" opacity="0.20"/>
      <circle cx="122" cy="452" r="11" fill="#F59E0B" opacity="0.76"/>
      <circle cx="888" cy="454" r="11" fill="#D97706" opacity="0.72"/>
    </svg>`;
  }

  // confirm-no: split warm-rose left (REJECTED ✗) -> fresh-mint right (ACTUAL ✓)!
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#FEE2E2"/>
        <stop offset="44%" stop-color="#FFF5F5"/>
        <stop offset="56%" stop-color="#F0FDF4"/>
        <stop offset="100%" stop-color="#DCFCE7"/>
      </linearGradient>
      <linearGradient id="floor" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#F8CFD0"/>
        <stop offset="46%" stop-color="#F3DFD6"/>
        <stop offset="54%" stop-color="#E3F2D4"/>
        <stop offset="100%" stop-color="#BCECC4"/>
      </linearGradient>
    </defs>
    <rect width="1024" height="576" fill="url(#sky)"/>
    <rect x="78" y="88" width="320" height="414" rx="34" fill="#FFFFFF" fill-opacity="0.72" stroke="#FCA5A5" stroke-width="5" stroke-dasharray="14 10"/>
    <circle cx="718" cy="276" r="218" fill="#FFFFFF" opacity="0.74"/>
    <path d="M0 478 Q512 448 1024 478 L1024 576 L0 576 Z" fill="url(#floor)"/>
    <ellipse cx="238" cy="492" rx="106" ry="18" fill="#7F1D1D" opacity="0.14"/>
    <ellipse cx="718" cy="518" rx="154" ry="25" fill="#14532D" opacity="0.20"/>
  </svg>`;
}

function buildCompareUnderlaySvg(w: number, h: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <rect x="92" y="96" width="318" height="404" rx="34" fill="#FFF7F7" fill-opacity="0.80" stroke="#EF4444" stroke-width="5" stroke-dasharray="14 10"/>
    <ellipse cx="251" cy="492" rx="108" ry="19" fill="#7F1D1D" opacity="0.16"/>
    <ellipse cx="716" cy="524" rx="146" ry="25" fill="#052E16" opacity="0.26"/>
    <ellipse cx="716" cy="524" rx="92" ry="16" fill="#052E16" opacity="0.18"/>
  </svg>`;
}

function buildSingleUnderlaySvg(w: number, h: number, tx: number, footY: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <ellipse cx="${tx}" cy="${footY}" rx="126" ry="23" fill="#451A03" opacity="0.24"/>
    <ellipse cx="${tx}" cy="${footY}" rx="78" ry="14" fill="#291202" opacity="0.18"/>
  </svg>`;
}

function buildSingleHaloSvg(w: number, h: number, mode: 'confirm-yes' | 'confirm-ask', phase: number, isOption: boolean): string {
  const wave = easeWave(phase);
  const accent = mode === 'confirm-yes' ? '#16A34A' : '#D97706';
  const soft = mode === 'confirm-yes' ? '#4ADE80' : '#FBBF24';
  const r1 = (206 + 26 * phase).toFixed(1);
  const op1 = Math.max(0.06, 0.56 * (1 - phase)).toFixed(3);
  const r2 = (180 + 14 * wave).toFixed(1);
  const spOp = (0.35 + 0.55 * wave).toFixed(3);
  const spOp2 = (0.85 - 0.50 * wave).toFixed(3);
  if (!isOption) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}"></svg>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <circle cx="512" cy="286" r="${r1}" fill="none" stroke="${accent}" stroke-width="7" opacity="${op1}"/>
    <circle cx="512" cy="286" r="${r2}" fill="none" stroke="${soft}" stroke-width="4" stroke-dasharray="14 16" opacity="0.52"/>
    <g fill="${soft}" opacity="${spOp}" transform="translate(244 ${(168 - 14 * wave).toFixed(1)})">
      <path d="M0,-16 L4.4,-4.4 L16,0 L4.4,4.4 L0,16 L-4.4,4.4 L-16,0 L-4.4,-4.4 Z"/>
    </g>
    <g fill="${accent}" opacity="${spOp2}" transform="translate(776 ${(344 + 12 * wave).toFixed(1)})">
      <path d="M0,-15 L4,-4 L15,0 L4,4 L0,15 L-4,4 L-15,0 L-4,-4 Z"/>
    </g>
  </svg>`;
}

function buildSingleOverlaySvg(
  w: number, h: number, mode: 'confirm-yes' | 'confirm-ask', phase: number, footY: number, isOption: boolean,
): string {
  const wave = easeWave(phase);
  const accent = mode === 'confirm-yes' ? '#16A34A' : '#D97706';
  const soft = mode === 'confirm-yes' ? '#4ADE80' : '#FBBF24';
  const ringRx = (122 + 20 * phase).toFixed(1);
  const ringOp = Math.max(0.08, 0.72 * (1 - phase)).toFixed(3);
  const badgeScale = 0.94 + 0.11 * wave;
  const badgeY = (isOption ? 142 : 138) - 8 * wave;
  const badgeX = isOption ? 726 : 716;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <ellipse cx="512" cy="${footY}" rx="${ringRx}" ry="${(24 + 5 * phase).toFixed(1)}" fill="none" stroke="${soft}" stroke-width="6" opacity="${ringOp}"/>
    <ellipse cx="512" cy="${footY}" rx="112" ry="21" fill="none" stroke="${accent}" stroke-width="5" opacity="0.90"/>
    <g fill="${soft}" opacity="${(0.45 + 0.50 * wave).toFixed(3)}" transform="translate(304 ${(156 - 9 * wave).toFixed(1)})">
      <path d="M0,-16 L4.4,-4.4 L16,0 L4.4,4.4 L0,16 L-4.4,4.4 L-16,0 L-4.4,-4.4 Z"/>
    </g>
    ${mode === 'confirm-yes'
      ? checkBadgeSvg(badgeX, badgeY, 46, badgeScale)
      : questionBadgeSvg(badgeX, badgeY, 46, badgeScale)}
  </svg>`;
}

function buildCompareOverlaySvg(
  w: number, h: number, phase: number, leftCx: number, rightCx: number, footY: number,
): string {
  const wave = easeWave(phase);
  const ringRx = (118 + 18 * phase).toFixed(1);
  const ringOp = Math.max(0.08, 0.72 * (1 - phase)).toFixed(3);
  const xPulse = 0.86 + 0.14 * wave;
  const badgeScale = 0.94 + 0.10 * wave;
  const ax1 = leftCx + 158;
  const ax2 = rightCx - 166;
  const ay = 294;
  const dashOff = (26 * (1 - phase)).toFixed(1);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <defs>
      <linearGradient id="corrArrow" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#DC2626"/>
        <stop offset="100%" stop-color="#16A34A"/>
      </linearGradient>
    </defs>
    <!-- Left rejected red X stamp + corner badge -->
    ${bigCrossOverlaySvg(leftCx, 296, 86, 0.78 + 0.16 * wave)}
    ${crossBadgeSvg(leftCx - 118, 126, 36, xPulse)}

    <!-- Center red -> green animated correction arrow -->
    <path d="M ${ax1} ${ay} Q ${(ax1 + ax2) / 2} ${ay - 44} ${ax2 - 14} ${ay}" fill="none" stroke="#FFFFFF" stroke-width="16" stroke-linecap="round" opacity="0.88"/>
    <path d="M ${ax1} ${ay} Q ${(ax1 + ax2) / 2} ${ay - 44} ${ax2 - 14} ${ay}" fill="none" stroke="url(#corrArrow)" stroke-width="9" stroke-linecap="round" stroke-dasharray="16 11" stroke-dashoffset="${dashOff}"/>
    <polygon points="${ax2 + 12},${ay + 5} ${ax2 - 22},${ay - 17} ${ax2 - 18},${ay + 18}" fill="#16A34A" stroke="#FFFFFF" stroke-width="4" stroke-linejoin="round"/>

    <!-- Right actual subject green highlight ring + checkmark badge -->
    <ellipse cx="${rightCx}" cy="${footY}" rx="${ringRx}" ry="${(23 + 5 * phase).toFixed(1)}" fill="none" stroke="#4ADE80" stroke-width="6" opacity="${ringOp}"/>
    <ellipse cx="${rightCx}" cy="${footY}" rx="108" ry="20" fill="none" stroke="#16A34A" stroke-width="5" opacity="0.90"/>
    ${checkBadgeSvg(rightCx + 124, 128 - 6 * wave, 40, badgeScale)}
  </svg>`;
}

// ============================================================================
// Main builder for Abhyāsa 7 (aam-na-vaa) — TRUE 1024×576 HD!
// ============================================================================

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const t0 = Date.now();

  const exercises = JSON.parse(fs.readFileSync('abhyasa-library/exercises.json', 'utf8'));
  const l7 = exercises.find((e: { id: string }) => e.id === 'aam-na-vaa');
  if (!l7) throw new Error('aam-na-vaa not found in abhyasa-library/exercises.json');

  const neededSubjIds = new Set<string>();
  const optMap = new Map<string, { key: string; mode: ConfirmMode; subjId: string; claimedId?: string }>();
  const qItems: Array<{ qId: string; mode: ConfirmMode; subjId: string; claimedId?: string; settingId: string }> = [];

  for (const q of l7.questions) {
    const m = q.questionMedia;
    neededSubjIds.add(m.subjectId);
    if (m.claimedSubjectId) neededSubjIds.add(m.claimedSubjectId);
    qItems.push({
      qId: q.id,
      mode: m.spatialMode,
      subjId: m.subjectId,
      claimedId: m.claimedSubjectId,
      settingId: m.settingId || 'garden',
    });

    for (const o of q.options) {
      const om = o.media;
      neededSubjIds.add(om.subjectId);
      if (om.claimedSubjectId) neededSubjIds.add(om.claimedSubjectId);
      const key = om.spatialMode === 'confirm-no'
        ? `no-${om.claimedSubjectId}__${om.subjectId}`
        : `${om.spatialMode === 'confirm-yes' ? 'yes' : 'ask'}-${om.subjectId}`;
      optMap.set(key, { key, mode: om.spatialMode, subjId: om.subjectId, claimedId: om.claimedSubjectId });
    }
  }

  console.log(`[1/3] Extracting crisp HD sprites for ${neededSubjIds.size} unique L7 subjects...`);
  const spriteMap = new Map<string, CutoutSprite>();
  const mutedMap = new Map<string, CutoutSprite>();
  for (const sheet of SHEETS) {
    if (!sheet.subjects.some((s) => neededSubjIds.has(s))) continue;
    const { w, h } = await getImageSize(sheet.src);
    const raw = await decodeToRgba(sheet.src, w, h);
    const cutouts = extractCutoutsFromSheet(raw, w, h, sheet.bottomCropRatio, sheet.kind);
    for (let i = 0; i < 5; i++) {
      spriteMap.set(sheet.subjects[i], cutouts[i]);
    }
  }
  for (const id of neededSubjIds) {
    if (!spriteMap.has(id)) throw new Error(`Missing sprite for subjectId: ${id}`);
  }
  const getMuted = (id: string) => {
    if (!mutedMap.has(id)) mutedMap.set(id, makeMutedSprite(spriteMap.get(id)!));
    return mutedMap.get(id)!;
  };
  console.log(`  Extracted ${spriteMap.size} sprites (all ${neededSubjIds.size} needed subjects ready).`);

  const W = 1024;
  const H = 576;
  const FRAMES = 6;
  const FPS = 5;

  const bgGardenRgba = await decodeToRgba(BG_GARDEN, W, H);
  const optBackdrops: Record<ConfirmMode, Buffer> = {
    'confirm-yes': renderSvgToRgba(buildOptionBackdropSvg(W, H, 'confirm-yes'), W, H),
    'confirm-ask': renderSvgToRgba(buildOptionBackdropSvg(W, H, 'confirm-ask'), W, H),
    'confirm-no':  renderSvgToRgba(buildOptionBackdropSvg(W, H, 'confirm-no'), W, H),
  };

  let totalBytes = 0;

  // 2. Encode ALL 94 unique HD Option animated WebPs
  const optList = [...optMap.values()].sort((a, b) => a.key.localeCompare(b.key));
  console.log(`[2/3] Encoding ${optList.length} HD option animated WebPs (${W}x${H}, ${FRAMES}f@${FPS}fps)...`);
  for (let i = 0; i < optList.length; i++) {
    const item = optList[i];
    const outPath = path.join(OUT_DIR, `opt-${item.key}.webp`);
    const frames: Buffer[] = [];

    if (item.mode === 'confirm-no') {
      const leftSp = getMuted(item.claimedId!);
      const rightSp = spriteMap.get(item.subjId)!;
      const isFloatR = FLOATING_OBJS.has(item.subjId);
      for (let f = 0; f < FRAMES; f++) {
        const phase = f / FRAMES;
        const wave = easeWave(phase);
        const canvas = Buffer.from(optBackdrops['confirm-no']);
        blitSubjectFitted(canvas, W, H, leftSp, 238, 474, 260, 326, 0.96);
        const bobY = (isFloatR ? -12 : -7) * wave;
        blitSubjectFitted(canvas, W, H, rightSp, 718, 514 + bobY, 340, 412, 1 + 0.024 * wave);
        const ov = renderSvgToRgba(buildCompareOverlaySvg(W, H, phase, 238, 718, 516), W, H);
        alphaOver(canvas, ov, canvas.length);
        frames.push(canvas);
      }
    } else {
      const sp = spriteMap.get(item.subjId)!;
      const isFloat = FLOATING_OBJS.has(item.subjId);
      for (let f = 0; f < FRAMES; f++) {
        const phase = f / FRAMES;
        const wave = easeWave(phase);
        const canvas = Buffer.from(optBackdrops[item.mode]);
        const halo = renderSvgToRgba(buildSingleHaloSvg(W, H, item.mode, phase, true), W, H);
        alphaOver(canvas, halo, canvas.length);
        const bobY = (isFloat ? -14 : -7.5) * wave;
        blitSubjectFitted(canvas, W, H, sp, 512, 516 + bobY, 420, sp.kind === 'obj' ? 378 : 464, 1 + 0.022 * wave);
        const ov = renderSvgToRgba(buildSingleOverlaySvg(W, H, item.mode, phase, 516, true), W, H);
        alphaOver(canvas, ov, canvas.length);
        frames.push(canvas);
      }
    }

    await encodeAnimatedWebp(frames, W, H, FPS, 50, outPath);
    totalBytes += fs.statSync(outPath).size;
    if ((i + 1) % 20 === 0 || i === optList.length - 1) {
      console.log(`  [${i + 1}/${optList.length}] opt-${item.key}.webp (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
    }
  }

  // 3. Encode ALL 25 unique HD Question animated WebPs
  console.log(`[3/3] Encoding ${qItems.length} HD question animated WebPs (${W}x${H}, ${FRAMES}f@${FPS}fps)...`);
  const compareUnderlay = renderSvgToRgba(buildCompareUnderlaySvg(W, H), W, H);
  const singleUnderlay = renderSvgToRgba(buildSingleUnderlaySvg(W, H, 512, 526), W, H);

  for (let i = 0; i < qItems.length; i++) {
    const { qId, mode, subjId, claimedId, settingId } = qItems[i];
    const outPath = path.join(OUT_DIR, `q-${qId}.webp`);
    const tint = SETTING_TINTS[settingId] || SETTING_TINTS.garden;
    const tintedBg = tintBackground(bgGardenRgba, tint);
    const frames: Buffer[] = [];

    if (mode === 'confirm-no') {
      const leftSp = getMuted(claimedId!);
      const rightSp = spriteMap.get(subjId)!;
      const isFloatR = FLOATING_OBJS.has(subjId);
      for (let f = 0; f < FRAMES; f++) {
        const phase = f / FRAMES;
        const wave = easeWave(phase);
        const canvas = Buffer.from(tintedBg);
        alphaOver(canvas, compareUnderlay, canvas.length);
        blitSubjectFitted(canvas, W, H, leftSp, 251, 476, 260, 326, 0.96);
        const bobY = (isFloatR ? -11 : -6.5) * wave;
        blitSubjectFitted(canvas, W, H, rightSp, 716, 520 + bobY, 340, 412, 1 + 0.022 * wave);
        const ov = renderSvgToRgba(buildCompareOverlaySvg(W, H, phase, 251, 716, 524), W, H);
        alphaOver(canvas, ov, canvas.length);
        frames.push(canvas);
      }
    } else {
      const sp = spriteMap.get(subjId)!;
      const isFloat = FLOATING_OBJS.has(subjId);
      for (let f = 0; f < FRAMES; f++) {
        const phase = f / FRAMES;
        const wave = easeWave(phase);
        const canvas = Buffer.from(tintedBg);
        alphaOver(canvas, singleUnderlay, canvas.length);
        const bobY = (isFloat ? -13 : -6.5) * wave;
        blitSubjectFitted(canvas, W, H, sp, 512, 524 + bobY, 430, sp.kind === 'obj' ? 378 : 444, 1 + 0.020 * wave);
        const ov = renderSvgToRgba(buildSingleOverlaySvg(W, H, mode, phase, 526, false), W, H);
        alphaOver(canvas, ov, canvas.length);
        frames.push(canvas);
      }
    }

    await encodeAnimatedWebp(frames, W, H, FPS, 48, outPath);
    totalBytes += fs.statSync(outPath).size;
    if ((i + 1) % 5 === 0 || i === qItems.length - 1) {
      console.log(`  [${i + 1}/${qItems.length}] q-${qId}.webp [${mode}:${subjId}] (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
    }
  }

  const totalFiles = optList.length + qItems.length;
  console.log(
    `DONE! ${totalFiles} HD (${W}x${H}) animated WebPs in ${OUT_DIR} — ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB total (${(totalBytes / totalFiles / 1024).toFixed(1)} KB avg) in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
