import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';

const OUT_DIR = 'public/assets/abhyasa-l8';

// Reuse all 6 proven ultra-sharp 1376x768 3D Pixar presenter backgrounds!
const BG_NEAR_MASC = 'src/assets/images/near_bg_eshah_boy_1798604677560.jpg';
const BG_NEAR_FEM  = 'src/assets/images/near_bg_eshaa_girl_1798604678601.jpg';
const BG_NEAR_NEUT = 'src/assets/images/near_bg_etat_child_1798604677580.jpg';
const BG_DIST_MASC = 'src/assets/images/sah_bg_pointing_boy_1798598707064.jpg';
const BG_DIST_FEM  = 'src/assets/images/saa_bg_pointing_girl_1798597860308.jpg';
const BG_DIST_NEUT = 'src/assets/images/tat_bg_pointing_child_1798599319534.jpg';

type Gender = 'masc' | 'fem' | 'neut';

const GENDER_OF: Record<string, Gender> = {
  // Masculine (एषः / सः)
  'obj-dipah': 'masc', 'obj-chamasah': 'masc', 'obj-syutah': 'masc', 'obj-ghatah': 'masc',
  'obj-darpana': 'masc', 'obj-vrkshah': 'masc', 'obj-suryah': 'masc', 'obj-akasha': 'masc',
  // Feminine (एषा / सा)
  'obj-ghati': 'fem', 'obj-lekhani': 'fem', 'obj-utpithika': 'fem', 'obj-kunchika': 'fem',
  'obj-petika': 'fem', 'obj-naukah': 'fem', 'obj-mala': 'fem',
  // Neuter (एतत् / तत्)
  'obj-pustakam': 'neut', 'obj-phalam': 'neut', 'obj-pushpam': 'neut', 'obj-griham': 'neut',
  'obj-vahanam': 'neut', 'obj-kandukam': 'neut', 'obj-kamalam': 'neut', 'obj-chhatram': 'neut',
  'obj-chakram': 'neut', 'obj-upanetram': 'neut',
};

const PALETTE: Record<Gender, { accent: string; soft: string; skyTop: string; skyMid: string; skyBot: string; glow: string }> = {
  masc: { accent: '#0284C7', soft: '#38BDF8', skyTop: '#E6F4FE', skyMid: '#F6FBFF', skyBot: '#FEF3D6', glow: '#BAE6FD' },
  fem:  { accent: '#DB2777', soft: '#F472B6', skyTop: '#FFEFF6', skyMid: '#FFF7F2', skyBot: '#FDECC8', glow: '#FCE7F3' },
  neut: { accent: '#0D9488', soft: '#2DD4BF', skyTop: '#E6FBF6', skyMid: '#F7FFFC', skyBot: '#FEF6DF', glow: '#99F6E4' },
};

interface SheetSpec {
  src: string;
  subjects: [string, string, string, string, string];
  useColumnSplit?: boolean;
}

const SHEETS: SheetSpec[] = [
  // Existing crisp tat_sheet1..4 (10 reused objects)
  { src: 'src/assets/images/tat_sheet1_objs_1798599314416.jpg',
    subjects: ['obj-pustakam', 'obj-phalam', 'obj-pushpam', 'obj-griham', 'obj-vahanam'] },
  { src: 'src/assets/images/tat_sheet2_objs_1798599315792.jpg',
    subjects: ['obj-kandukam', 'obj-kamalam', 'obj-patram', 'obj-mandiram', 'obj-udyanam'] },
  { src: 'src/assets/images/tat_sheet3_objs_1798599317444.jpg',
    subjects: ['obj-vimanam', 'obj-chhatram', 'obj-chakram', 'obj-bhojanam', 'obj-jalam'] },
  { src: 'src/assets/images/tat_sheet4_objs_1798599317335.jpg',
    subjects: ['obj-vastram', 'obj-vyajanam', 'obj-asanam', 'obj-upanetram', 'obj-chitram'] },
  // 3 NEW ultra-sharp sprite sheets for all 15 everyday objects (useColumnSplit keeps detached sun rays intact!)
  { src: 'src/assets/images/vastu_sheet1_masc1_1798634447277.jpg', useColumnSplit: true,
    subjects: ['obj-dipah', 'obj-chamasah', 'obj-syutah', 'obj-ghatah', 'obj-darpana'] },
  { src: 'src/assets/images/vastu_sheet2_mixed_1798634447482.jpg', useColumnSplit: true,
    subjects: ['obj-vrkshah', 'obj-suryah', 'obj-akasha', 'obj-ghati', 'obj-lekhani'] },
  { src: 'src/assets/images/vastu_sheet3_fem_1798634447568.jpg', useColumnSplit: true,
    subjects: ['obj-utpithika', 'obj-kunchika', 'obj-petika', 'obj-naukah', 'obj-mala'] },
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

const FLOATING_OBJS = new Set(['obj-suryah', 'obj-akasha', 'obj-kandukam', 'obj-upanetram', 'obj-mala', 'obj-kunchika', 'obj-lekhani']);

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
      '-loglevel', 'error', '-i', srcPath, '-frames:v', '1',
      '-vf', `scale=${width}:${height}:flags=lanczos`,
      '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1',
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

function encodeAnimatedWebp(frames: Buffer[], width: number, height: number, fps: number, quality: number, outPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const tmpPath = `${outPath}.tmp.webp`;
    const args = [
      '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba',
      '-s', `${width}x${height}`, '-r', String(fps), '-i', 'pipe:0',
      '-c:v', 'libwebp_anim', '-lossless', '0', '-quality', String(quality),
      '-compression_level', '5', '-preset', 'picture', '-loop', '0', '-an', tmpPath,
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
  const resvg = new Resvg(svgStr, { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: true } });
  const rendered = resvg.render();
  const px = Buffer.from(rendered.pixels);
  if (rendered.width === width && rendered.height === height) return px;
  const out = Buffer.alloc(width * height * 4, 0);
  const copyW = Math.min(width, rendered.width), copyH = Math.min(height, rendered.height);
  for (let y = 0; y < copyH; y++) {
    px.copy(out, y * width * 4, y * rendered.width * 4, y * rendered.width * 4 + copyW * 4);
  }
  return out;
}

// ============================================================================
// Proven pastel-lilac matting (with clean 5-column split option for sun rays!)
// ============================================================================

interface CutoutSprite { w: number; h: number; rgba: Buffer; }

function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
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

function extractObjSprites(buf: Buffer, W: number, H: number, useColumnSplit = false): CutoutSprite[] {
  const rowBg = sampleRowBg(buf, W, H);
  const visited = new Uint8Array(W * H);
  const isBg = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0, tail = 0;

  const isBgCand = (x: number, y: number) => {
    const i = (y * W + x) * 4;
    const [br, bg, bb] = rowBg[y];
    const r = buf[i], g = buf[i + 1], b = buf[i + 2];
    const d = colorDist(r, g, b, br, bg, bb);
    return d <= 20 && r - g >= 6 && b - g >= 18 && b - r >= 10;
  };
  const push = (x: number, y: number) => {
    const idx = y * W + x;
    if (visited[idx] || !isBgCand(x, y)) return;
    visited[idx] = 1; isBg[idx] = 1; queue[tail++] = idx;
  };
  for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); }
  for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }
  while (head < tail) {
    const idx = queue[head++];
    const x = idx % W, y = (idx - x) / W;
    if (x > 0) push(x - 1, y);
    if (x + 1 < W) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y + 1 < H) push(x, y + 1);
  }

  // Enclosed lilac hole clearing (strict pastel-lilac signature protects white clouds/silver spoon/jasmine!)
  for (let y = 0; y < H; y++) {
    const [br, bg, bb] = rowBg[y];
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      if (isBg[idx]) continue;
      const i = idx * 4;
      const r = buf[i], g = buf[i + 1], b = buf[i + 2];
      const d = colorDist(r, g, b, br, bg, bb);
      if (d <= 22 && r - g >= 8 && b - g >= 22 && b - r >= 14 && b - r <= 38) {
        isBg[idx] = 1;
      }
    }
  }

  const out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    const [br, bg, bb] = rowBg[y];
    for (let x = 0; x < W; x++) {
      const idx = y * W + x, si = idx * 4;
      if (isBg[idx]) { continue; }
      let r = buf[si], g = buf[si + 1], b = buf[si + 2], alpha = 255;
      const touches = (x > 0 && isBg[idx - 1]) || (x + 1 < W && isBg[idx + 1]) || (y > 0 && isBg[idx - W]) || (y + 1 < H && isBg[idx + W]);
      if (touches) {
        const d = colorDist(r, g, b, br, bg, bb);
        if (d < 56) alpha = Math.max(0, Math.min(255, Math.round(((d - 18) / 38) * 255)));
        if (b > g + 8 && r > g + 2 && b >= r) {
          const spill = (b - g) * 0.45;
          b = Math.max(0, Math.round(b - spill));
          r = Math.max(0, Math.round(r - spill * 0.25));
        }
      }
      out[si] = r; out[si + 1] = g; out[si + 2] = b; out[si + 3] = alpha;
    }
  }

  if (useColumnSplit) {
    // Find 4 deepest empty vertical valleys between the 5 cleanly spaced objects!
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
      let bestX = center, bestM = Infinity;
      for (let x = lo; x <= hi; x++) {
        if (colMass[x] < bestM) { bestM = colMass[x]; bestX = x; }
      }
      cuts.push(bestX);
    }
    cuts.push(W);

    const sprites: CutoutSprite[] = [];
    for (let s = 0; s < 5; s++) {
      const xStart = cuts[s], xEnd = cuts[s + 1];
      let minX = xEnd, maxX = xStart, minY = H, maxY = 0;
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
      minX = Math.max(xStart, minX - pad); maxX = Math.min(xEnd - 1, maxX + pad);
      minY = Math.max(0, minY - pad); maxY = Math.min(H - 1, maxY + pad);
      const sw = Math.max(1, maxX - minX + 1), sh = Math.max(1, maxY - minY + 1);
      const rgba = Buffer.alloc(sw * sh * 4);
      for (let y = 0; y < sh; y++) {
        const si = ((minY + y) * W + minX) * 4;
        out.copy(rgba, y * sw * 4, si, si + sw * 4);
      }
      sprites.push({ w: sw, h: sh, rgba });
    }
    return sprites;
  }

  // Proven 8-connected components for existing tat_sheet1..4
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
      bfsQ[tPtr++] = startIdx; labels[startIdx] = cid;
      let mass = 0, minX = x0, maxX = x0, minY = y0, maxY = y0, sumX = 0;
      while (hPtr < tPtr) {
        const cur = bfsQ[hPtr++], cx = cur % W, cy = (cur - cx) / W;
        mass++; sumX += cx;
        if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy; if (ny < 0 || ny >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx; if (nx < 0 || nx >= W) continue;
            const nIdx = ny * W + nx;
            if (labels[nIdx] === 0 && out[nIdx * 4 + 3] > 20) { labels[nIdx] = cid; bfsQ[tPtr++] = nIdx; }
          }
        }
      }
      comps.push({ id: cid, mass, minX, maxX, minY, maxY, sumX });
    }
  }
  const main5 = [...comps].sort((a, b) => b.mass - a.mass).slice(0, 5).sort((a, b) => a.sumX / a.mass - b.sumX / b.mass);
  const slotOfLabel = new Int8Array(nextLabel).fill(-1);
  main5.forEach((c, slot) => { slotOfLabel[c.id] = slot; });
  for (const c of comps) {
    if (slotOfLabel[c.id] !== -1 || c.mass < 10) continue;
    let bestSlot = -1, bestGap = Infinity;
    for (let s = 0; s < 5; s++) {
      const m = main5[s];
      const gap = Math.hypot(Math.max(0, c.minX - m.maxX, m.minX - c.maxX), Math.max(0, c.minY - m.maxY, m.minY - c.maxY));
      if (gap < bestGap) { bestGap = gap; bestSlot = s; }
    }
    if (bestSlot >= 0 && bestGap <= 48) slotOfLabel[c.id] = bestSlot;
  }
  const sprites: CutoutSprite[] = [];
  for (let s = 0; s < 5; s++) {
    let minX = W, maxX = 0, minY = H, maxY = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (slotOfLabel[labels[y * W + x]] === s) {
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    const pad = 4;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(W - 1, maxX + pad); maxY = Math.min(H - 1, maxY + pad);
    const sw = Math.max(1, maxX - minX + 1), sh = Math.max(1, maxY - minY + 1);
    const rgba = Buffer.alloc(sw * sh * 4);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const idx = (minY + y) * W + (minX + x);
      if (slotOfLabel[labels[idx]] === s) {
        const di = (y * sw + x) * 4, si = idx * 4;
        rgba[di] = out[si]; rgba[di + 1] = out[si + 1]; rgba[di + 2] = out[si + 2]; rgba[di + 3] = out[si + 3];
      }
    }
    sprites.push({ w: sw, h: sh, rgba });
  }
  return sprites;
}

// ============================================================================
// Bilinear compositors
// ============================================================================

function cleanDiyaFlameHalo(sp: CutoutSprite): CutoutSprite {
  const rgba = Buffer.from(sp.rgba);
  const midY = sp.h * 0.56;
  for (let y = 0; y < sp.h; y++) {
    if (y > midY) break;
    for (let x = 0; x < sp.w; x++) {
      const i = (y * sp.w + x) * 4;
      const a = rgba[i + 3];
      if (a === 0) continue;
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      // Keep the bright crisp white-yellow-orange flame core; fade the faint lilac-tinted glow ring cleanly
      const warmth = Math.min(r, g) - b;
      const isLavenderHalo = (b > g + 3) || (r > 195 && b > 175 && warmth < 28);
      if (isLavenderHalo) {
        if (warmth <= 2 || (b - g >= 12 && r - g >= 4)) {
          rgba[i + 3] = 0;
        } else {
          const factor = Math.max(0, Math.min(1, warmth / 28));
          rgba[i + 3] = Math.round(a * factor * factor);
        }
      }
    }
  }
  return { w: sp.w, h: sp.h, rgba };
}

function blitRaw(canvas: Buffer, cw: number, ch: number, sp: CutoutSprite, x0: number, y0: number, dw: number, dh: number): void {
  for (let dy = 0; dy < dh; dy++) {
    const cy = y0 + dy; if (cy < 0 || cy >= ch) continue;
    const sy = Math.min(sp.h - 1, Math.max(0, (dy / dh) * (sp.h - 1)));
    const sy0 = Math.floor(sy), sy1 = Math.min(sp.h - 1, sy0 + 1), fy = sy - sy0;
    for (let dx = 0; dx < dw; dx++) {
      const cx = x0 + dx; if (cx < 0 || cx >= cw) continue;
      const sx = Math.min(sp.w - 1, Math.max(0, (dx / dw) * (sp.w - 1)));
      const sx0 = Math.floor(sx), sx1 = Math.min(sp.w - 1, sx0 + 1), fx = sx - sx0;
      const i00 = (sy0 * sp.w + sx0) * 4, i10 = (sy0 * sp.w + sx1) * 4, i01 = (sy1 * sp.w + sx0) * 4, i11 = (sy1 * sp.w + sx1) * 4;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      const sa = sp.rgba[i00 + 3] * w00 + sp.rgba[i10 + 3] * w10 + sp.rgba[i01 + 3] * w01 + sp.rgba[i11 + 3] * w11;
      if (sa <= 2) continue;
      const alpha = sa / 255, inv = 1 - alpha;
      const sr = (sp.rgba[i00] * sp.rgba[i00 + 3] * w00 + sp.rgba[i10] * sp.rgba[i10 + 3] * w10 + sp.rgba[i01] * sp.rgba[i01 + 3] * w01 + sp.rgba[i11] * sp.rgba[i11 + 3] * w11) / Math.max(1, sa);
      const sg = (sp.rgba[i00 + 1] * sp.rgba[i00 + 3] * w00 + sp.rgba[i10 + 1] * sp.rgba[i10 + 3] * w10 + sp.rgba[i01 + 1] * sp.rgba[i01 + 3] * w01 + sp.rgba[i11 + 1] * sp.rgba[i11 + 3] * w11) / Math.max(1, sa);
      const sb = (sp.rgba[i00 + 2] * sp.rgba[i00 + 3] * w00 + sp.rgba[i10 + 2] * sp.rgba[i10 + 3] * w10 + sp.rgba[i01 + 2] * sp.rgba[i01 + 3] * w01 + sp.rgba[i11 + 2] * sp.rgba[i11 + 3] * w11) / Math.max(1, sa);
      const di = (cy * cw + cx) * 4;
      canvas[di] = Math.round(sr * alpha + canvas[di] * inv);
      canvas[di + 1] = Math.round(sg * alpha + canvas[di + 1] * inv);
      canvas[di + 2] = Math.round(sb * alpha + canvas[di + 2] * inv);
      canvas[di + 3] = 255;
    }
  }
}

function blitCentered(canvas: Buffer, cw: number, ch: number, sp: CutoutSprite, cx: number, cy: number, maxW: number, maxH: number, scaleMult = 1): void {
  const s = Math.min(maxW / sp.w, maxH / sp.h) * scaleMult;
  const dw = Math.max(1, Math.round(sp.w * s)), dh = Math.max(1, Math.round(sp.h * s));
  blitRaw(canvas, cw, ch, sp, Math.round(cx - dw / 2), Math.round(cy - dh / 2), dw, dh);
}

function alphaOver(dst: Buffer, overlay: Buffer, len: number): void {
  for (let i = 0; i < len; i += 4) {
    const oa = overlay[i + 3]; if (oa === 0) continue;
    if (oa === 255) { dst[i] = overlay[i]; dst[i + 1] = overlay[i + 1]; dst[i + 2] = overlay[i + 2]; dst[i + 3] = 255; }
    else {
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
// HD 1024×576 SVG Backdrops & Gender + Distance Overlays
// ============================================================================

function easeWave(phase: number): number { return 0.5 - 0.5 * Math.cos(2 * Math.PI * phase); }

function buildOptionBackdropSvg(w: number, h: number, gender: Gender): string {
  const p = PALETTE[gender];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${p.skyTop}"/>
        <stop offset="56%" stop-color="${p.skyMid}"/>
        <stop offset="100%" stop-color="${p.skyBot}"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="46%" r="48%">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.96"/>
        <stop offset="65%" stop-color="${p.glow}" stop-opacity="0.48"/>
        <stop offset="100%" stop-color="${p.glow}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#F5D7A4"/>
        <stop offset="100%" stop-color="#E7BA78"/>
      </linearGradient>
    </defs>
    <rect width="1024" height="576" fill="url(#sky)"/>
    <circle cx="154" cy="112" r="96" fill="#FFFFFF" opacity="0.55"/>
    <circle cx="876" cy="102" r="112" fill="#FFFBEB" opacity="0.72"/>
    <circle cx="512" cy="276" r="284" fill="url(#glow)"/>
    <ellipse cx="96" cy="508" rx="156" ry="80" fill="#BBF7D0" opacity="0.52"/>
    <ellipse cx="932" cy="504" rx="170" ry="88" fill="#A7F3D0" opacity="0.52"/>
    <path d="M0 474 Q512 440 1024 474 L1024 576 L0 576 Z" fill="url(#floor)"/>
    <ellipse cx="512" cy="516" rx="184" ry="28" fill="#92400E" opacity="0.20"/>
    <circle cx="122" cy="452" r="11" fill="#F97316" opacity="0.80"/>
    <circle cx="152" cy="466" r="9" fill="${p.soft}" opacity="0.80"/>
    <circle cx="878" cy="456" r="11" fill="#F59E0B" opacity="0.80"/>
    <circle cx="912" cy="444" r="9" fill="${p.soft}" opacity="0.80"/>
  </svg>`;
}

function buildOptionHaloSvg(w: number, h: number, gender: Gender, phase: number): string {
  const p = PALETTE[gender];
  const wave = easeWave(phase);
  const r1 = (206 + 26 * phase).toFixed(1), op1 = Math.max(0.06, 0.56 * (1 - phase)).toFixed(3);
  const r2 = (180 + 14 * wave).toFixed(1);
  const spOp = (0.35 + 0.55 * wave).toFixed(3), spOp2 = (0.85 - 0.50 * wave).toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <circle cx="512" cy="286" r="${r1}" fill="none" stroke="${p.accent}" stroke-width="7" opacity="${op1}"/>
    <circle cx="512" cy="286" r="${r2}" fill="none" stroke="#F59E0B" stroke-width="4" stroke-dasharray="14 16" opacity="0.46"/>
    <g fill="#F59E0B" opacity="${spOp}" transform="translate(236 ${(168 - 14 * wave).toFixed(1)})">
      <path d="M0,-17 L4.6,-4.6 L17,0 L4.6,4.6 L0,17 L-4.6,4.6 L-17,0 L-4.6,-4.6 Z"/>
    </g>
    <g fill="${p.accent}" opacity="${spOp2}" transform="translate(788 ${(216 + 12 * wave).toFixed(1)})">
      <path d="M0,-16 L4.4,-4.4 L16,0 L4.4,4.4 L0,16 L-4.4,4.4 L-16,0 L-4.4,-4.4 Z"/>
    </g>
  </svg>`;
}

function buildUnderlaySvg(w: number, h: number, tx: number, footY: number, rx: number, ry: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <ellipse cx="${tx}" cy="${footY}" rx="${rx}" ry="${ry}" fill="#5C3A16" opacity="0.28"/>
    <ellipse cx="${tx}" cy="${footY}" rx="${Math.round(rx * 0.60)}" ry="${Math.round(ry * 0.58)}" fill="#3B230A" opacity="0.20"/>
  </svg>`;
}

function buildQuestionOverlaySvg(
  w: number, h: number, gender: Gender, isNearby: boolean, phase: number,
  px: number, py: number, tx: number, ty: number, ringY: number, ringRx: number,
): string {
  const p = PALETTE[gender];
  const wave = easeWave(phase);
  const pulseR = (18 + 26 * phase).toFixed(1);
  const pulseOp = Math.max(0.06, 0.72 * (1 - phase)).toFixed(3);
  const bubbleY = (-9 * wave).toFixed(1);
  const bubbleS = (0.97 + 0.06 * wave).toFixed(3);
  const dashOff = (22 * (1 - phase)).toFixed(1);

  const arrowEndX = isNearby ? tx - 134 : tx - 118;
  const arrowEndY = isNearby ? py - 6 : ty + 20;
  const midX = (px + arrowEndX) / 2;
  const midY = Math.min(py, arrowEndY) - (isNearby ? 32 : 76);

  // Nearby neuter object sits directly beside child's hand on table -> clean palm ripple + table ring (no awkward stub!)
  const arrowSvg = (isNearby && gender === 'neut')
    ? ''
    : `<path d="M ${px + 14} ${py} Q ${midX} ${midY} ${arrowEndX} ${arrowEndY}" fill="none" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round" opacity="0.78"/>
       <path d="M ${px + 14} ${py} Q ${midX} ${midY} ${arrowEndX} ${arrowEndY}" fill="none" stroke="${p.accent}" stroke-width="6" stroke-linecap="round" stroke-dasharray="14 10" stroke-dashoffset="${dashOff}"/>
       <polygon points="${arrowEndX + 16},${arrowEndY + 5} ${arrowEndX - 10},${arrowEndY - 13} ${arrowEndX - 6},${arrowEndY + 13}" fill="${p.accent}" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>`;

  const bx = isNearby ? tx : tx;
  const by = isNearby ? (gender === 'neut' ? 142 : 128) : 132;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <ellipse cx="${tx}" cy="${ringY}" rx="${(ringRx + 14 * phase).toFixed(1)}" ry="${(ringRx * 0.21 + 4 * phase).toFixed(1)}" fill="none" stroke="${p.soft}" stroke-width="5" opacity="${pulseOp}"/>
    <ellipse cx="${tx}" cy="${ringY}" rx="${ringRx}" ry="${Math.round(ringRx * 0.19)}" fill="none" stroke="${p.accent}" stroke-width="4.5" opacity="0.88"/>
    ${arrowSvg}
    <circle cx="${px}" cy="${py}" r="${pulseR}" fill="none" stroke="${p.soft}" stroke-width="5" opacity="${pulseOp}"/>
    <circle cx="${px}" cy="${py}" r="11" fill="${p.accent}" stroke="#FFFFFF" stroke-width="3"/>
    <g fill="#F59E0B" opacity="${(0.45 + 0.50 * wave).toFixed(3)}" transform="translate(${tx - 150} ${(by + 58 - 8 * wave).toFixed(1)})">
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
// Main builder for Abhyāsa 8 (vastunam-namani) — TRUE 1024×576 HD!
// ============================================================================

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const t0 = Date.now();

  const exercises = JSON.parse(fs.readFileSync('abhyasa-library/exercises.json', 'utf8'));
  const l8 = exercises.find((e: { id: string }) => e.id === 'vastunam-namani');
  if (!l8) throw new Error('vastunam-namani not found');

  const neededIds = new Set<string>();
  for (const q of l8.questions) {
    neededIds.add(q.questionMedia.subjectId);
    for (const o of q.options) neededIds.add(o.media.subjectId);
  }

  console.log(`[1/3] Extracting crisp HD sprites for ${neededIds.size} everyday objects...`);
  const spriteMap = new Map<string, CutoutSprite>();
  for (const sheet of SHEETS) {
    if (!sheet.subjects.some((s) => neededIds.has(s))) continue;
    const { w, h } = await getImageSize(sheet.src);
    const raw = await decodeToRgba(sheet.src, w, h);
    const cutouts = extractObjSprites(raw, w, h, sheet.useColumnSplit);
    for (let i = 0; i < 5; i++) spriteMap.set(sheet.subjects[i], cutouts[i]);
  }
  for (const id of neededIds) {
    if (!spriteMap.has(id)) throw new Error(`Missing sprite for ${id}`);
  }
  if (spriteMap.has('obj-dipah')) {
    spriteMap.set('obj-dipah', cleanDiyaFlameHalo(spriteMap.get('obj-dipah')!));
  }
  console.log(`  Extracted all ${neededIds.size} needed object sprites.`);

  const W = 1024, H = 576, FRAMES = 6, FPS = 5;

  const bgs = {
    'nearby-masc':  await decodeToRgba(BG_NEAR_MASC, W, H),
    'nearby-fem':   await decodeToRgba(BG_NEAR_FEM, W, H),
    'nearby-neut':  await decodeToRgba(BG_NEAR_NEUT, W, H),
    'distant-masc': await decodeToRgba(BG_DIST_MASC, W, H),
    'distant-fem':  await decodeToRgba(BG_DIST_FEM, W, H),
    'distant-neut': await decodeToRgba(BG_DIST_NEUT, W, H),
  };

  const optBackdrops: Record<Gender, Buffer> = {
    masc: renderSvgToRgba(buildOptionBackdropSvg(W, H, 'masc'), W, H),
    fem:  renderSvgToRgba(buildOptionBackdropSvg(W, H, 'fem'), W, H),
    neut: renderSvgToRgba(buildOptionBackdropSvg(W, H, 'neut'), W, H),
  };

  let totalBytes = 0;

  // 2. Encode ALL 25 unique HD Option animated WebPs
  const optList = [...neededIds].sort();
  console.log(`[2/3] Encoding ${optList.length} HD option animated WebPs (${W}x${H}, ${FRAMES}f@${FPS}fps)...`);
  for (let i = 0; i < optList.length; i++) {
    const id = optList[i];
    const gender = GENDER_OF[id];
    const sp = spriteMap.get(id)!;
    const outPath = path.join(OUT_DIR, `opt-${id}.webp`);
    const isFloat = FLOATING_OBJS.has(id);
    const frames: Buffer[] = [];
    for (let f = 0; f < FRAMES; f++) {
      const phase = f / FRAMES, wave = easeWave(phase);
      const canvas = Buffer.from(optBackdrops[gender]);
      const halo = renderSvgToRgba(buildOptionHaloSvg(W, H, gender, phase), W, H);
      alphaOver(canvas, halo, canvas.length);
      const bobY = (isFloat ? -14 : -7.5) * wave;
      if (id === 'obj-dipah') {
        const glowR = (108 + 16 * wave).toFixed(1);
        const fGlow = renderSvgToRgba(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${W}" height="${H}"><defs><radialGradient id="fg"><stop offset="0%" stop-color="#FEF08A" stop-opacity="0.85"/><stop offset="50%" stop-color="#FBBF24" stop-opacity="0.32"/><stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/></radialGradient></defs><circle cx="512" cy="${(198 + bobY).toFixed(1)}" r="${glowR}" fill="url(#fg)"/></svg>`, W, H);
        alphaOver(canvas, fGlow, canvas.length);
      }
      blitCentered(canvas, W, H, sp, W / 2, H * 0.495 + bobY, W * 0.42, H * 0.67, 1 + 0.025 * wave);
      frames.push(canvas);
    }
    await encodeAnimatedWebp(frames, W, H, FPS, 58, outPath);
    totalBytes += fs.statSync(outPath).size;
  }
  console.log(`  Encoded all ${optList.length} option WebPs.`);

  // 3. Encode ALL 25 unique HD Question animated WebPs (exact gender + distance!)
  console.log(`[3/3] Encoding ${l8.questions.length} HD question animated WebPs (${W}x${H}, ${FRAMES}f@${FPS}fps)...`);
  for (let i = 0; i < l8.questions.length; i++) {
    const q = l8.questions[i];
    const subjId: string = q.questionMedia.subjectId;
    const gender = GENDER_OF[subjId];
    const isNearby = q.questionMedia.spatialMode === 'nearby';
    const sp = spriteMap.get(subjId)!;
    const outPath = path.join(OUT_DIR, `q-${q.id}.webp`);
    const tint = SETTING_TINTS[q.questionMedia.settingId || 'courtyard'] || SETTING_TINTS.courtyard;
    const bgKey = `${isNearby ? 'nearby' : 'distant'}-${gender}` as keyof typeof bgs;
    const tintedBg = tintBackground(bgs[bgKey], tint);
    const isFloat = FLOATING_OBJS.has(subjId);

    const cfg = isNearby
      ? (gender === 'masc'
          ? { px: 400, py: 322, tx: 716, cy: 334, maxW: 300, maxH: 295, ringY: 498, ringRx: 132 }
          : gender === 'fem'
          ? { px: 468, py: 326, tx: 736, cy: 334, maxW: 290, maxH: 290, ringY: 498, ringRx: 128 }
          : { px: 572, py: 360, tx: 742, cy: 344, maxW: 290, maxH: 265, ringY: 492, ringRx: 142 })
      : (gender === 'masc'
          ? { px: 416, py: 264, tx: 760, cy: 294, maxW: 245, maxH: 240, ringY: 424, ringRx: 102 }
          : gender === 'fem'
          ? { px: 412, py: 260, tx: 764, cy: 294, maxW: 245, maxH: 240, ringY: 424, ringRx: 102 }
          : { px: 414, py: 268, tx: 764, cy: 296, maxW: 245, maxH: 240, ringY: 424, ringRx: 102 });

    const underlay = renderSvgToRgba(buildUnderlaySvg(W, H, cfg.tx, cfg.ringY, cfg.ringRx * 0.86, cfg.ringRx * 0.16), W, H);

    const frames: Buffer[] = [];
    for (let f = 0; f < FRAMES; f++) {
      const phase = f / FRAMES, wave = easeWave(phase);
      const canvas = Buffer.from(tintedBg);
      alphaOver(canvas, underlay, canvas.length);
      const bobY = (isFloat ? -11 : -6) * wave;
      if (subjId === 'obj-dipah') {
        const glowR = (96 + 14 * wave).toFixed(1);
        const fGlow = renderSvgToRgba(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${W}" height="${H}"><defs><radialGradient id="fg"><stop offset="0%" stop-color="#FEF08A" stop-opacity="0.88"/><stop offset="48%" stop-color="#FBBF24" stop-opacity="0.34"/><stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/></radialGradient></defs><circle cx="${cfg.tx}" cy="${(cfg.cy - 68 + bobY).toFixed(1)}" r="${glowR}" fill="url(#fg)"/></svg>`, W, H);
        alphaOver(canvas, fGlow, canvas.length);
      }
      blitCentered(canvas, W, H, sp, cfg.tx, cfg.cy + bobY, cfg.maxW, cfg.maxH, 1 + 0.022 * wave);
      const ov = renderSvgToRgba(
        buildQuestionOverlaySvg(W, H, gender, isNearby, phase, cfg.px, cfg.py, cfg.tx, cfg.cy, cfg.ringY, cfg.ringRx),
        W, H,
      );
      alphaOver(canvas, ov, canvas.length);
      frames.push(canvas);
    }
    await encodeAnimatedWebp(frames, W, H, FPS, 55, outPath);
    totalBytes += fs.statSync(outPath).size;
    if ((i + 1) % 5 === 0 || i === l8.questions.length - 1) {
      console.log(`  [${i + 1}/${l8.questions.length}] q-${q.id}.webp [${isNearby?'near':'dist'}:${gender}:${subjId}] (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
    }
  }

  const totalFiles = optList.length + l8.questions.length;
  console.log(
    `DONE! ${totalFiles} HD (${W}x${H}) animated WebPs in ${OUT_DIR} — ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB total (${(totalBytes / totalFiles / 1024).toFixed(1)} KB avg) in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
  );
}

main().catch((err) => { console.error(err); process.exit(1); });
