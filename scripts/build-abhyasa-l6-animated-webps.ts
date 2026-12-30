import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';

const OUT_DIR = 'public/assets/abhyasa-l6';

const BG_AHAM   = 'src/assets/images/aham_bg_courtyard_stage_1798605822345.jpg';
const BG_BHAVAN = 'src/assets/images/near_bg_eshah_boy_1798604677560.jpg';
const BG_BHAVATI = 'src/assets/images/near_bg_eshaa_girl_1798604678601.jpg';

type Kind = 'male' | 'female';
type Pronoun = 'aham' | 'bhavan' | 'bhavati';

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

  // Female sheets (sky-blue #DCEFFF background; sheets 1 & 4 have bottom text labels cropped out)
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

const PALETTE: Record<Pronoun, { accent: string; soft: string; deep: string; skyTop: string; skyMid: string; skyBot: string; glow: string; floorTop: string; floorBot: string }> = {
  aham: {
    accent: '#D97706', soft: '#FBBF24', deep: '#92400E',
    skyTop: '#FFF3D1', skyMid: '#FFFCF2', skyBot: '#FDE6B8', glow: '#FDE68A',
    floorTop: '#F6D195', floorBot: '#E6AE63',
  },
  bhavan: {
    accent: '#0284C7', soft: '#38BDF8', deep: '#075985',
    skyTop: '#E6F4FE', skyMid: '#F6FBFF', skyBot: '#FEF3D6', glow: '#BAE6FD',
    floorTop: '#F5D7A4', floorBot: '#E7BA78',
  },
  bhavati: {
    accent: '#DB2777', soft: '#F472B6', deep: '#9D174D',
    skyTop: '#FFEFF6', skyMid: '#FFF7F2', skyBot: '#FDECC8', glow: '#FCE7F3',
    floorTop: '#F5D7A4', floorBot: '#E7BA78',
  },
};

function pronounFromPoseOrSentence(pose: string | undefined, sentence: string): Pronoun {
  if (pose === 'self-role') return 'aham';
  if (pose === 'address-male') return 'bhavan';
  if (pose === 'address-female') return 'bhavati';
  if (sentence.startsWith('अह')) return 'aham';
  if (sentence.startsWith('भवान्')) return 'bhavan';
  if (sentence.startsWith('भवती')) return 'bhavati';
  throw new Error(`Cannot infer pronoun from pose=${pose}, sentence=${sentence}`);
}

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
// Proven 8-connected component matting (sky-blue #DCEFFF sheets)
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

  const visited = new Uint8Array(W * H);
  const isBg = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0, tail = 0;

  const isBgCandidate = (x: number, y: number): boolean => {
    const i = (y * W + x) * 4;
    const [br, bg, bb] = rowBg[y];
    const r = buf[i], g = buf[i + 1], b = buf[i + 2];
    const d = colorDist(r, g, b, br, bg, bb);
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

  // Enclosed hole clearing (strict sky-blue signature protects white coats & uniforms)
  for (let y = 0; y < H; y++) {
    const [br, bg, bb] = rowBg[y];
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      if (isBg[idx]) continue;
      const i = idx * 4;
      const r = buf[i], g = buf[i + 1], b = buf[i + 2];
      const d = colorDist(r, g, b, br, bg, bb);
      if (d <= 26 && (b - r) >= 22 && b >= g + 3) {
        isBg[idx] = 1;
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
    if (bestSlot >= 0 && bestGap <= 28) slotOfLabel[c.id] = bestSlot;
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

function blitPerson(canvas: Buffer, cw: number, ch: number, sp: CutoutSprite, cx: number, footY: number, targetH: number): void {
  const s = targetH / sp.h;
  const dw = Math.max(1, Math.round(sp.w * s)), dh = Math.max(1, Math.round(targetH));
  blitRaw(canvas, cw, ch, sp, Math.round(cx - dw / 2), Math.round(footY - dh), dw, dh);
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
// HD 1024×576 SVG helpers — crystal-clear grammar for अहम् / भवान् / भवती
// ============================================================================

function easeWave(phase: number): number {
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * phase);
}

/** Bold rounded arrow with white outline pointing along vector (x1,y1) -> (x2,y2). */
function boldArrowSvg(
  x1: number, y1: number, x2: number, y2: number,
  color: string, shaftW = 13, headLen = 28, headHalfW = 19,
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return '';
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const bx = x2 - ux * headLen;
  const by = y2 - uy * headLen;
  const pTipX = x2.toFixed(1), pTipY = y2.toFixed(1);
  const pL1X = (bx + nx * headHalfW).toFixed(1), pL1Y = (by + ny * headHalfW).toFixed(1);
  const pR1X = (bx - nx * headHalfW).toFixed(1), pR1Y = (by - ny * headHalfW).toFixed(1);
  return `
    <g stroke-linecap="round" stroke-linejoin="round">
      <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="#FFFFFF" stroke-width="${shaftW + 8}"/>
      <polygon points="${pTipX},${pTipY} ${pL1X},${pL1Y} ${pR1X},${pR1Y}" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="7"/>
      <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${color}" stroke-width="${shaftW}"/>
      <polygon points="${pTipX},${pTipY} ${pL1X},${pL1Y} ${pR1X},${pR1Y}" fill="${color}"/>
    </g>
  `;
}

/** 4 animated golden-amber arrows pointing INWARD toward chest (cx, cy) — unmistakable "अहम् (I)" signifier! */
function inwardGoldenArrowsSvg(cx: number, cy: number, spread: number, phase: number): string {
  const wave = easeWave(phase);
  const shift = 18 * wave;
  const color = '#D97706';
  const shaft = 12;
  const headL = 26;
  const headW = 17;
  // Horizontal left & right inward arrows at chest level
  const lStart = cx - spread - 92 + shift;
  const lEnd   = cx - spread + shift;
  const rStart = cx + spread + 92 - shift;
  const rEnd   = cx + spread - shift;
  // Upper diagonal left & right inward arrows angled gently toward shoulders/chest
  const ulX1 = cx - spread - 66 + shift * 0.8;
  const ulY1 = cy - 118 + shift * 0.55;
  const ulX2 = cx - spread + 14 + shift * 0.8;
  const ulY2 = cy - 58 + shift * 0.55;

  const urX1 = cx + spread + 66 - shift * 0.8;
  const urY1 = cy - 118 + shift * 0.55;
  const urX2 = cx + spread - 14 - shift * 0.8;
  const urY2 = cy - 58 + shift * 0.55;

  return `
    ${boldArrowSvg(lStart, cy + 8, lEnd, cy + 8, color, shaft, headL, headW)}
    ${boldArrowSvg(rStart, cy + 8, rEnd, cy + 8, color, shaft, headL, headW)}
    ${boldArrowSvg(ulX1, ulY1, ulX2, ulY2, '#F59E0B', shaft - 1, headL - 2, headW - 2)}
    ${boldArrowSvg(urX1, urY1, urX2, urY2, '#F59E0B', shaft - 1, headL - 2, headW - 2)}
  `;
}

function buildOptionBackdropSvg(w: number, h: number, pronoun: Pronoun): string {
  const p = PALETTE[pronoun];
  const shadowCx = pronoun === 'aham' ? 512 : 566;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${p.skyTop}"/>
        <stop offset="56%" stop-color="${p.skyMid}"/>
        <stop offset="100%" stop-color="${p.skyBot}"/>
      </linearGradient>
      <radialGradient id="glow" cx="${pronoun === 'aham' ? '50%' : '55%'}" cy="46%" r="48%">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.96"/>
        <stop offset="65%" stop-color="${p.glow}" stop-opacity="0.48"/>
        <stop offset="100%" stop-color="${p.glow}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${p.floorTop}"/>
        <stop offset="100%" stop-color="${p.floorBot}"/>
      </linearGradient>
    </defs>
    <rect width="1024" height="576" fill="url(#sky)"/>
    <circle cx="154" cy="112" r="96" fill="#FFFFFF" opacity="0.55"/>
    <circle cx="876" cy="102" r="112" fill="#FFFBEB" opacity="0.72"/>
    <circle cx="${shadowCx}" cy="276" r="284" fill="url(#glow)"/>
    <ellipse cx="96" cy="508" rx="156" ry="80" fill="#BBF7D0" opacity="0.52"/>
    <ellipse cx="932" cy="504" rx="170" ry="88" fill="#A7F3D0" opacity="0.52"/>
    <path d="M0 474 Q512 440 1024 474 L1024 576 L0 576 Z" fill="url(#floor)"/>
    <ellipse cx="${shadowCx}" cy="516" rx="184" ry="28" fill="#92400E" opacity="0.22"/>
    <circle cx="122" cy="452" r="11" fill="#F97316" opacity="0.78"/>
    <circle cx="152" cy="466" r="9" fill="${p.soft}" opacity="0.80"/>
    <circle cx="878" cy="456" r="11" fill="#F59E0B" opacity="0.78"/>
    <circle cx="912" cy="444" r="9" fill="${p.soft}" opacity="0.80"/>
  </svg>`;
}

function buildOptionHaloSvg(w: number, h: number, pronoun: Pronoun, phase: number): string {
  const p = PALETTE[pronoun];
  const wave = easeWave(phase);
  const cx = pronoun === 'aham' ? 512 : 566;
  const r1 = (206 + 26 * phase).toFixed(1);
  const op1 = Math.max(0.06, 0.56 * (1 - phase)).toFixed(3);
  const r2 = (180 + 14 * wave).toFixed(1);
  const sp1Y = (162 - 14 * wave).toFixed(1);
  const sp2Y = (212 + 12 * wave).toFixed(1);
  const spOp = (0.35 + 0.55 * wave).toFixed(3);
  const spOp2 = (0.85 - 0.5 * wave).toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <circle cx="${cx}" cy="286" r="${r1}" fill="none" stroke="${p.accent}" stroke-width="7" opacity="${op1}"/>
    <circle cx="${cx}" cy="286" r="${r2}" fill="none" stroke="${p.soft}" stroke-width="4" stroke-dasharray="14 16" opacity="0.50"/>
    <g fill="#F59E0B" opacity="${spOp}" transform="translate(${cx - 270} ${sp1Y})">
      <path d="M0,-16 L4.4,-4.4 L16,0 L4.4,4.4 L0,16 L-4.4,4.4 L-16,0 L-4.4,-4.4 Z"/>
    </g>
    <g fill="${p.accent}" opacity="${spOp2}" transform="translate(${cx + 268} ${sp2Y})">
      <path d="M0,-15 L4,-4 L15,0 L4,4 L0,15 L-4,4 L-15,0 L-4,-4 Z"/>
    </g>
  </svg>`;
}

/** Foreground directional overlay drawn OVER the character on option cards so grammar is unmistakably clear! */
function buildOptionCueSvg(w: number, h: number, pronoun: Pronoun, phase: number): string {
  const p = PALETTE[pronoun];
  const wave = easeWave(phase);

  if (pronoun === 'aham') {
    const ringR = (106 + 18 * phase).toFixed(1);
    const ringOp = Math.max(0.08, 0.72 * (1 - phase)).toFixed(3);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
      <ellipse cx="512" cy="520" rx="${ringR}" ry="${(20 + 4 * phase).toFixed(1)}" fill="none" stroke="${p.soft}" stroke-width="5" opacity="${ringOp}"/>
      <ellipse cx="512" cy="520" rx="102" ry="19" fill="none" stroke="${p.accent}" stroke-width="4.5" opacity="0.88"/>
      ${inwardGoldenArrowsSvg(512, 300, 146, phase)}
    </svg>`;
  }

  // भवान् (sky-blue) & भवती (rose-magenta): respectful outgoing address wave from left side toward the person!
  const px = 212;
  const py = 304;
  const tipX = 414 + 14 * wave;
  const tipY = 286;
  const midX = (px + tipX) * 0.5;
  const midY = 240;
  const pulseR = (20 + 28 * phase).toFixed(1);
  const pulseOp = Math.max(0.08, 0.72 * (1 - phase)).toFixed(3);
  const dashOff = (24 * (1 - phase)).toFixed(1);
  const ringR = (114 + 16 * phase).toFixed(1);
  const ringOp = Math.max(0.08, 0.72 * (1 - phase)).toFixed(3);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <ellipse cx="566" cy="520" rx="${ringR}" ry="${(21 + 4 * phase).toFixed(1)}" fill="none" stroke="${p.soft}" stroke-width="5" opacity="${ringOp}"/>
    <ellipse cx="566" cy="520" rx="106" ry="20" fill="none" stroke="${p.accent}" stroke-width="4.5" opacity="0.88"/>
    <path d="M ${px + 18} ${py} Q ${midX} ${midY} ${tipX - 18} ${tipY}" fill="none" stroke="#FFFFFF" stroke-width="15" stroke-linecap="round" opacity="0.85"/>
    <path d="M ${px + 18} ${py} Q ${midX} ${midY} ${tipX - 18} ${tipY}" fill="none" stroke="${p.accent}" stroke-width="8" stroke-linecap="round" stroke-dasharray="16 11" stroke-dashoffset="${dashOff}"/>
    <polygon points="${tipX + 6},${tipY + 4} ${tipX - 24},${tipY - 17} ${tipX - 20},${tipY + 17}" fill="${p.accent}" stroke="#FFFFFF" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="${px}" cy="${py}" r="${pulseR}" fill="none" stroke="${p.soft}" stroke-width="6" opacity="${pulseOp}"/>
    <circle cx="${px}" cy="${py}" r="18" fill="${p.accent}" stroke="#FFFFFF" stroke-width="4.5"/>
    <circle cx="${px}" cy="${py}" r="7" fill="#FFFFFF"/>
  </svg>`;
}

function buildUnderlayShadowSvg(w: number, h: number, tx: number, footY: number, rx: number, ry: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <ellipse cx="${tx}" cy="${footY}" rx="${rx}" ry="${ry}" fill="#5C3A16" opacity="0.30"/>
    <ellipse cx="${tx}" cy="${footY}" rx="${Math.round(rx * 0.62)}" ry="${Math.round(ry * 0.60)}" fill="#3B230A" opacity="0.22"/>
  </svg>`;
}

/** Courtyard self-intro overlay for "अहम् (I)" questions: pulsing golden ring + 4 bold inward golden arrows + '?' bubble. */
function buildAhamQuestionOverlaySvg(w: number, h: number, phase: number, tx: number, footY: number): string {
  const wave = easeWave(phase);
  const pulseR = (122 + 20 * phase).toFixed(1);
  const pulseOp = Math.max(0.08, 0.72 * (1 - phase)).toFixed(3);
  const bubbleY = (-9 * wave).toFixed(1);
  const bubbleS = (0.97 + 0.06 * wave).toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <ellipse cx="${tx}" cy="${footY}" rx="${pulseR}" ry="${(25 + 5 * phase).toFixed(1)}" fill="none" stroke="#FBBF24" stroke-width="6" opacity="${pulseOp}"/>
    <ellipse cx="${tx}" cy="${footY}" rx="112" ry="22" fill="none" stroke="#D97706" stroke-width="5" opacity="0.90"/>
    ${inwardGoldenArrowsSvg(tx, 304, 152, phase)}
    <g fill="#FBBF24" opacity="${(0.45 + 0.50 * wave).toFixed(3)}" transform="translate(${tx - 186} ${(136 - 8 * wave).toFixed(1)})">
      <path d="M0,-16 L4.4,-4.4 L16,0 L4.4,4.4 L0,16 L-4.4,4.4 L-16,0 L-4.4,-4.4 Z"/>
    </g>
    <g transform="translate(${tx + 188} ${(134 + Number(bubbleY)).toFixed(1)}) scale(${bubbleS})">
      <path d="M-48,-36 h96 a20,20 0 0 1 20,20 v22 a20,20 0 0 1 -20,20 h-32 l-16,18 l-14,-18 h-34 a20,20 0 0 1 -20,-20 v-22 a20,20 0 0 1 20,-20 z"
            fill="#FFFDF8" stroke="#D97706" stroke-width="6" stroke-linejoin="round"/>
      <text x="0" y="15" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="900" font-size="48" fill="#D97706">?</text>
    </g>
  </svg>`;
}

/** Respectful address overlay for "भवान्" (sky-blue) and "भवती" (rose-magenta) dialogue questions. */
function buildAddressQuestionOverlaySvg(
  w: number, h: number, pronoun: 'bhavan' | 'bhavati', phase: number,
  px: number, py: number, tx: number, topY: number, footY: number,
): string {
  const p = PALETTE[pronoun];
  const wave = easeWave(phase);
  const pulseR = (18 + 26 * phase).toFixed(1);
  const pulseOp = Math.max(0.06, 0.72 * (1 - phase)).toFixed(3);
  const bubbleY = (-9 * wave).toFixed(1);
  const bubbleS = (0.97 + 0.06 * wave).toFixed(3);
  const bx = tx + 150;
  const by = topY + 62;
  const dotEndX = tx - 118;
  const dotEndY = py - 8;
  const midX = (px + dotEndX) / 2;
  const midY = py - 34;
  const dashOff = (22 * (1 - phase)).toFixed(1);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <ellipse cx="${tx}" cy="${footY}" rx="${(118 + 16 * phase).toFixed(1)}" ry="${(24 + 4 * phase).toFixed(1)}" fill="none" stroke="${p.soft}" stroke-width="5" opacity="${pulseOp}"/>
    <ellipse cx="${tx}" cy="${footY}" rx="108" ry="20" fill="none" stroke="${p.accent}" stroke-width="4.5" opacity="0.88"/>
    <path d="M ${px + 14} ${py} Q ${midX} ${midY} ${dotEndX} ${dotEndY}" fill="none" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round" opacity="0.72"/>
    <path d="M ${px + 14} ${py} Q ${midX} ${midY} ${dotEndX} ${dotEndY}" fill="none" stroke="${p.accent}" stroke-width="6" stroke-linecap="round" stroke-dasharray="14 10" stroke-dashoffset="${dashOff}"/>
    <polygon points="${dotEndX + 14},${dotEndY + 5} ${dotEndX - 8},${dotEndY - 12} ${dotEndX - 4},${dotEndY + 12}" fill="${p.accent}" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="${px}" cy="${py}" r="${pulseR}" fill="none" stroke="${p.soft}" stroke-width="5" opacity="${pulseOp}"/>
    <circle cx="${px}" cy="${py}" r="11" fill="${p.accent}" stroke="#FFFFFF" stroke-width="3"/>
    <g fill="#F59E0B" opacity="${(0.45 + 0.50 * wave).toFixed(3)}" transform="translate(${tx - 152} ${(topY + 46 - 8 * wave).toFixed(1)})">
      <path d="M0,-14 L3.8,-3.8 L14,0 L3.8,3.8 L0,14 L-3.8,3.8 L-14,0 L-3.8,-3.8 Z"/>
    </g>
    <g transform="translate(${bx} ${(by + Number(bubbleY)).toFixed(1)}) scale(${bubbleS})">
      <path d="M-48,-36 h96 a20,20 0 0 1 20,20 v22 a20,20 0 0 1 -20,20 h-32 l-16,18 l-14,-18 h-34 a20,20 0 0 1 -20,-20 v-22 a20,20 0 0 1 20,-20 z"
            fill="#FFFDF8" stroke="${p.accent}" stroke-width="6" stroke-linejoin="round"/>
      <text x="0" y="15" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="900" font-size="48" fill="${p.accent}">?</text>
    </g>
  </svg>`;
}

// ============================================================================
// Main builder for Abhyāsa 6 (aham-bhavan-bhavati) — TRUE 1024×576 HD!
// ============================================================================

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const t0 = Date.now();

  const exercises = JSON.parse(fs.readFileSync('abhyasa-library/exercises.json', 'utf8'));
  const l6 = exercises.find((e: { id: string }) => e.id === 'aham-bhavan-bhavati');
  if (!l6) throw new Error('aham-bhavan-bhavati not found in abhyasa-library/exercises.json');

  const neededSubjIds = new Set<string>();
  const neededOptPairs = new Map<string, { pronoun: Pronoun; subjId: string }>();
  const neededQItems: Array<{ qId: string; subjId: string; settingId: string; pronoun: Pronoun }> = [];

  for (const q of l6.questions) {
    const qSubj: string = q.questionMedia.subjectId;
    const corrOpt = q.options[q.correctIndex];
    const qPronoun = pronounFromPoseOrSentence(q.questionMedia.dialoguePose, corrOpt.sentence);
    const corrPronoun = pronounFromPoseOrSentence(corrOpt.media.dialoguePose, corrOpt.sentence);
    if (qPronoun !== corrPronoun) {
      throw new Error(`Pronoun mismatch on ${q.id}: q=${qPronoun}, corr=${corrPronoun}`);
    }
    neededSubjIds.add(qSubj);
    neededQItems.push({ qId: q.id, subjId: qSubj, settingId: q.questionMedia.settingId || 'courtyard', pronoun: qPronoun });

    for (const o of q.options) {
      const oSubj: string = o.media.subjectId;
      const oPronoun = pronounFromPoseOrSentence(o.media.dialoguePose, o.sentence);
      neededSubjIds.add(oSubj);
      const key = `${oPronoun}-${oSubj}`;
      neededOptPairs.set(key, { pronoun: oPronoun, subjId: oSubj });
    }
  }

  console.log(`[1/3] Extracting sprites for ${neededSubjIds.size} unique L6 character subjects...`);
  const spriteMap = new Map<string, CutoutSprite>();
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
  console.log(`  Extracted ${spriteMap.size} crisp HD sprites.`);

  const W = 1024;
  const H = 576;
  const FRAMES = 6;
  const FPS = 5;

  const bgAhamRgba = await decodeToRgba(BG_AHAM, W, H);
  const bgBhavanRgba = await decodeToRgba(BG_BHAVAN, W, H);
  const bgBhavatiRgba = await decodeToRgba(BG_BHAVATI, W, H);

  const optBackdrops: Record<Pronoun, Buffer> = {
    aham: renderSvgToRgba(buildOptionBackdropSvg(W, H, 'aham'), W, H),
    bhavan: renderSvgToRgba(buildOptionBackdropSvg(W, H, 'bhavan'), W, H),
    bhavati: renderSvgToRgba(buildOptionBackdropSvg(W, H, 'bhavati'), W, H),
  };

  let totalBytes = 0;

  // 2. Encode ALL 46 unique HD Option animated WebPs (opt-<pronoun>-<subjId>.webp)
  const optList = [...neededOptPairs.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  console.log(`[2/3] Encoding ${optList.length} HD option animated WebPs (${W}x${H}, ${FRAMES}f@${FPS}fps)...`);
  for (let i = 0; i < optList.length; i++) {
    const [key, { pronoun, subjId }] = optList[i];
    const sp = spriteMap.get(subjId)!;
    const outPath = path.join(OUT_DIR, `opt-${key}.webp`);
    const charCx = pronoun === 'aham' ? 512 : 566;
    const frames: Buffer[] = [];
    for (let f = 0; f < FRAMES; f++) {
      const phase = f / FRAMES;
      const wave = easeWave(phase);
      const canvas = Buffer.from(optBackdrops[pronoun]);
      const halo = renderSvgToRgba(buildOptionHaloSvg(W, H, pronoun, phase), W, H);
      alphaOver(canvas, halo, canvas.length);
      const bobY = -7.5 * wave;
      blitPerson(canvas, W, H, sp, charCx, H * 0.905 + bobY, H * (0.81 + 0.018 * wave));
      const cue = renderSvgToRgba(buildOptionCueSvg(W, H, pronoun, phase), W, H);
      alphaOver(canvas, cue, canvas.length);
      frames.push(canvas);
    }
    await encodeAnimatedWebp(frames, W, H, FPS, 58, outPath);
    totalBytes += fs.statSync(outPath).size;
    if ((i + 1) % 10 === 0 || i === optList.length - 1) {
      console.log(`  [${i + 1}/${optList.length}] opt-${key}.webp (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
    }
  }

  // 3. Encode ALL 25 unique HD Question animated WebPs (q-<q.id>.webp)
  console.log(`[3/3] Encoding ${neededQItems.length} HD question animated WebPs (${W}x${H}, ${FRAMES}f@${FPS}fps)...`);
  for (let i = 0; i < neededQItems.length; i++) {
    const { qId, subjId, settingId, pronoun } = neededQItems[i];
    const sp = spriteMap.get(subjId)!;
    const outPath = path.join(OUT_DIR, `q-${qId}.webp`);
    const tint = SETTING_TINTS[settingId] || SETTING_TINTS.courtyard;
    const baseBg = pronoun === 'aham' ? bgAhamRgba : pronoun === 'bhavan' ? bgBhavanRgba : bgBhavatiRgba;
    const tintedBg = tintBackground(baseBg, tint);

    const frames: Buffer[] = [];
    if (pronoun === 'aham') {
      const tx = 512, footY = 532, charH = 442;
      const underlay = renderSvgToRgba(buildUnderlayShadowSvg(W, H, tx, footY, 102, 20), W, H);
      for (let f = 0; f < FRAMES; f++) {
        const phase = f / FRAMES;
        const wave = easeWave(phase);
        const canvas = Buffer.from(tintedBg);
        alphaOver(canvas, underlay, canvas.length);
        const bobY = -6.0 * wave;
        blitPerson(canvas, W, H, sp, tx, footY + bobY, charH * (1 + 0.016 * wave));
        const overlay = renderSvgToRgba(buildAhamQuestionOverlaySvg(W, H, phase, tx, footY), W, H);
        alphaOver(canvas, overlay, canvas.length);
        frames.push(canvas);
      }
    } else {
      const cfg = pronoun === 'bhavan'
        ? { px: 400, py: 322, tx: 686, footY: 546, charH: 452, shadowRx: 94, shadowRy: 18, topY: 94 }
        : { px: 468, py: 326, tx: 706, footY: 548, charH: 446, shadowRx: 96, shadowRy: 18, topY: 100 };
      const underlay = renderSvgToRgba(buildUnderlayShadowSvg(W, H, cfg.tx, cfg.footY, cfg.shadowRx, cfg.shadowRy), W, H);
      for (let f = 0; f < FRAMES; f++) {
        const phase = f / FRAMES;
        const wave = easeWave(phase);
        const canvas = Buffer.from(tintedBg);
        alphaOver(canvas, underlay, canvas.length);
        const bobY = -6.0 * wave;
        blitPerson(canvas, W, H, sp, cfg.tx, cfg.footY + bobY, cfg.charH * (1 + 0.016 * wave));
        const overlay = renderSvgToRgba(
          buildAddressQuestionOverlaySvg(W, H, pronoun, phase, cfg.px, cfg.py, cfg.tx, cfg.topY, cfg.footY),
          W, H,
        );
        alphaOver(canvas, overlay, canvas.length);
        frames.push(canvas);
      }
    }

    await encodeAnimatedWebp(frames, W, H, FPS, 55, outPath);
    totalBytes += fs.statSync(outPath).size;
    if ((i + 1) % 5 === 0 || i === neededQItems.length - 1) {
      console.log(`  [${i + 1}/${neededQItems.length}] q-${qId}.webp [${pronoun}:${subjId}] (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
    }
  }

  const totalFiles = optList.length + neededQItems.length;
  console.log(
    `DONE! ${totalFiles} HD (${W}x${H}) animated WebPs in ${OUT_DIR} — ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB total (${(totalBytes / totalFiles / 1024).toFixed(1)} KB avg) in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
