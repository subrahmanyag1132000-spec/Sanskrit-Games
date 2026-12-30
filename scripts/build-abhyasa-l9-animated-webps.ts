import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';

const OUT_DIR = 'public/assets/abhyasa-l9';

const CONTAINER_BGS: Record<string, string> = {
  table:  'src/assets/images/asti_bg_table_1798635275902.jpg',
  bowl:   'src/assets/images/asti_bg_bowl_1798635276466.jpg',
  basket: 'src/assets/images/asti_bg_basket_1798635276769.jpg',
  pond:   'src/assets/images/asti_bg_pond_1798635277503.jpg',
  bag:    'src/assets/images/asti_bg_bag_1798635279604.jpg',
  room:   'src/assets/images/asti_bg_room_1798635279606.jpg',
  tree:   'src/assets/images/aam_bg_garden_stage_1798624367097.jpg',
  hand:   'src/assets/images/aam_bg_garden_stage_1798624367097.jpg',
};

interface Slot { cx: number; cy: number; maxW: number; maxH: number; ringY: number; ringRx: number; ghostR: number; }
const SLOTS: Record<string, Slot> = {
  table:  { cx: 454, cy: 348, maxW: 255, maxH: 245, ringY: 444, ringRx: 112, ghostR: 92 },
  bowl:   { cx: 512, cy: 282, maxW: 225, maxH: 205, ringY: 356, ringRx: 114, ghostR: 86 },
  basket: { cx: 522, cy: 310, maxW: 210, maxH: 185, ringY: 382, ringRx: 102, ghostR: 82 },
  pond:   { cx: 512, cy: 320, maxW: 260, maxH: 230, ringY: 398, ringRx: 122, ghostR: 94 },
  bag:    { cx: 512, cy: 274, maxW: 210, maxH: 192, ringY: 346, ringRx: 98,  ghostR: 82 },
  room:   { cx: 512, cy: 344, maxW: 300, maxH: 368, ringY: 504, ringRx: 126, ghostR: 104 },
  tree:   { cx: 518, cy: 224, maxW: 190, maxH: 180, ringY: 292, ringRx: 92,  ghostR: 80 },
  hand:   { cx: 512, cy: 268, maxW: 200, maxH: 185, ringY: 356, ringRx: 102, ghostR: 84 },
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
  { src: 'src/assets/images/sah_sheet1_chars_1798598701922.jpg', kind: 'male', bottomCropRatio: 0.99,
    subjects: ['male-balakah', 'male-vaidyah', 'male-arakshakah', 'male-shikshakah', 'male-krishakah'] },
  { src: 'src/assets/images/saa_sheet1_chars_1798597858231.jpg', kind: 'female', bottomCropRatio: 0.905,
    subjects: ['female-balika', 'female-shikshika', 'female-vaidya', 'female-sevika', 'female-lekhika'] },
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
  { src: 'src/assets/images/vastu_sheet1_masc1_1798634447277.jpg', kind: 'obj', bottomCropRatio: 1.0, useColumnSplit: true,
    subjects: ['obj-dipah', 'obj-chamasah', 'obj-syutah', 'obj-ghatah', 'obj-darpana'] },
  { src: 'src/assets/images/vastu_sheet2_mixed_1798634447482.jpg', kind: 'obj', bottomCropRatio: 1.0, useColumnSplit: true,
    subjects: ['obj-vrkshah', 'obj-suryah', 'obj-akasha', 'obj-ghati', 'obj-lekhani'] },
  { src: 'src/assets/images/vastu_sheet3_fem_1798634447568.jpg', kind: 'obj', bottomCropRatio: 1.0, useColumnSplit: true,
    subjects: ['obj-utpithika', 'obj-kunchika', 'obj-petika', 'obj-naukah', 'obj-mala'] },
];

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
      if (code === 0) { const [w, h] = out.trim().split(/\s+/).map(Number); resolve({ w, h }); }
      else reject(new Error(`identify failed for ${srcPath}`));
    });
  });
}

function decodeToRgba(srcPath: string, width: number, height: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const args = ['-loglevel', 'error', '-i', srcPath, '-frames:v', '1', '-vf', `scale=${width}:${height}:flags=lanczos`, '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1'];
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
      if (code === 0 && fs.existsSync(tmpPath)) { fs.renameSync(tmpPath, outPath); resolve(); }
      else { try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {} reject(new Error(`ffmpeg exited ${code} for ${outPath}: ${errText}`)); }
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
  for (let y = 0; y < copyH; y++) px.copy(out, y * width * 4, y * rendered.width * 4, y * rendered.width * 4 + copyW * 4);
  return out;
}

// ============================================================================
// Proven matting (sky-blue for people, pastel-lilac for objects + diya cleanup!)
// ============================================================================

interface CutoutSprite { w: number; h: number; rgba: Buffer; kind: Kind; }

function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function sampleRowBg(buf: Buffer, W: number, H: number): Array<[number, number, number]> {
  const rowBg: Array<[number, number, number]> = new Array(H);
  for (let y = 0; y < H; y++) {
    let rs = 0, gs = 0, bs = 0, n = 0;
    for (let x = 0; x < 18; x++) { const i = (y * W + x) * 4; rs += buf[i]; gs += buf[i + 1]; bs += buf[i + 2]; n++; }
    for (let x = W - 18; x < W; x++) { const i = (y * W + x) * 4; rs += buf[i]; gs += buf[i + 1]; bs += buf[i + 2]; n++; }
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
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      const warmth = Math.min(r, g) - b;
      const isLav = (b > g + 3) || (r > 195 && b > 175 && warmth < 28);
      if (isLav) {
        if (warmth <= 2 || (b - g >= 12 && r - g >= 4)) rgba[i + 3] = 0;
        else { const f = Math.max(0, Math.min(1, warmth / 28)); rgba[i + 3] = Math.round(rgba[i + 3] * f * f); }
      }
    }
  }
  return { w: sp.w, h: sp.h, rgba, kind: sp.kind };
}

function stripMangoesFromTree(sp: CutoutSprite): CutoutSprite {
  // Recolor yellow/orange mangoes in the canopy to shaded lush foliage greens so
  // "tree:presence-no:obj-phalam" never contradicts the scene by showing hanging mangoes.
  const rgba = Buffer.from(sp.rgba);
  const w = sp.w, h = sp.h;
  const maxY = Math.round(h * 0.72);
  const isMangoMask = new Uint8Array(w * h);
  for (let y = 0; y < maxY; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const i = idx * 4;
      if (rgba[i + 3] < 40) continue;
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      // Exclude brown trunk near center bottom
      if (y > h * 0.56 && x > w * 0.38 && x < w * 0.62 && g < 120) continue;
      // Warm golden/orange/reddish mango pixels vs crisp green leaves
      const warmth = r - g;
      if (r > 135 && r - b > 60 && warmth > -16 && g > 75 && b < 130) {
        isMangoMask[idx] = 1;
      }
    }
  }
  // Only replace connected warm blobs inside canopy (dilate 1px to kill orange rim)
  const dil = new Uint8Array(w * h);
  for (let y = 1; y < maxY - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (isMangoMask[idx]) {
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const ni = (y + dy) * w + (x + dx);
            if (ni >= 0 && ni < w * h && rgba[ni * 4 + 3] > 30) dil[ni] = 1;
          }
        }
      }
    }
  }
  for (let y = 0; y < maxY; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (!dil[idx]) continue;
      const i = idx * 4;
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      // Match natural foliage green shading with subtle sun-top / deep-bottom gradient
      const shade = 0.68 + 0.42 * lum - 0.14 * (y / maxY);
      rgba[i]     = Math.max(20, Math.min(130, Math.round(68 * shade + 12 * (1 - y / maxY))));
      rgba[i + 1] = Math.max(55, Math.min(205, Math.round(162 * shade + 14 * (1 - y / maxY))));
      rgba[i + 2] = Math.max(12, Math.min(72,  Math.round(34 * shade)));
    }
  }
  return { w, h, rgba, kind: sp.kind };
}

function makeGhostSprite(src: CutoutSprite): CutoutSprite {
  const rgba = Buffer.allocUnsafe(src.rgba.length);
  for (let i = 0; i < src.rgba.length; i += 4) {
    const r = src.rgba[i], g = src.rgba[i + 1], b = src.rgba[i + 2], a = src.rgba[i + 3];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    rgba[i] = Math.round(lum * 0.42 + r * 0.58);
    rgba[i + 1] = Math.round(lum * 0.42 + g * 0.58);
    rgba[i + 2] = Math.round(lum * 0.42 + b * 0.58);
    rgba[i + 3] = Math.round(a * 0.78);
  }
  return { w: src.w, h: src.h, rgba, kind: src.kind };
}

function extractCutouts(buf: Buffer, W: number, fullH: number, bottomCropRatio: number, kind: Kind, useColumnSplit = false): CutoutSprite[] {
  const H = Math.floor(fullH * bottomCropRatio);
  const rowBg = sampleRowBg(buf, W, H);
  const isObj = kind === 'obj';
  const visited = new Uint8Array(W * H);
  const isBg = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let head = 0, tail = 0;

  const isBgCand = (x: number, y: number) => {
    const i = (y * W + x) * 4;
    const [br, bg, bb] = rowBg[y];
    const r = buf[i], g = buf[i + 1], b = buf[i + 2];
    const d = colorDist(r, g, b, br, bg, bb);
    if (isObj) return d <= 20 && r - g >= 6 && b - g >= 18 && b - r >= 10;
    if (d <= 30) return true;
    if (y > H * 0.80 && b >= g && b >= r && (b - r) >= 8 && Math.abs(g - (r + b) * 0.5) < 22 && d <= 80 && r > 110) return true;
    return false;
  };
  const push = (x: number, y: number) => {
    const idx = y * W + x;
    if (visited[idx] || !isBgCand(x, y)) return;
    visited[idx] = 1; isBg[idx] = 1; queue[tail++] = idx;
  };
  for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); }
  for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }
  while (head < tail) {
    const idx = queue[head++], x = idx % W, y = (idx - x) / W;
    if (x > 0) push(x - 1, y); if (x + 1 < W) push(x + 1, y);
    if (y > 0) push(x, y - 1); if (y + 1 < H) push(x, y + 1);
  }
  for (let y = 0; y < H; y++) {
    const [br, bg, bb] = rowBg[y];
    for (let x = 0; x < W; x++) {
      const idx = y * W + x; if (isBg[idx]) continue;
      const i = idx * 4, r = buf[i], g = buf[i + 1], b = buf[i + 2];
      const d = colorDist(r, g, b, br, bg, bb);
      if (isObj) { if (d <= 22 && r - g >= 8 && b - g >= 22 && b - r >= 14 && b - r <= 38) isBg[idx] = 1; }
      else { if (d <= 26 && (b - r) >= 22 && b >= g + 3) isBg[idx] = 1; }
    }
  }
  const out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    const [br, bg, bb] = rowBg[y];
    for (let x = 0; x < W; x++) {
      const idx = y * W + x, si = idx * 4;
      if (isBg[idx]) continue;
      let r = buf[si], g = buf[si + 1], b = buf[si + 2], alpha = 255;
      const touches = (x > 0 && isBg[idx - 1]) || (x + 1 < W && isBg[idx + 1]) || (y > 0 && isBg[idx - W]) || (y + 1 < H && isBg[idx + W]);
      if (touches) {
        const d = colorDist(r, g, b, br, bg, bb);
        if (d < 56) alpha = Math.max(0, Math.min(255, Math.round(((d - 18) / 38) * 255)));
        if (isObj && b > g + 8 && r > g + 2 && b >= r) {
          const sp = (b - g) * 0.45; b = Math.max(0, Math.round(b - sp)); r = Math.max(0, Math.round(r - sp * 0.25));
        } else if (!isObj && b > r + 12 && b > g + 4) {
          const sp = (b - Math.max(r, g)) * 0.65; b = Math.max(0, Math.round(b - sp)); g = Math.max(0, Math.round(g - sp * 0.25));
        }
      }
      out[si] = r; out[si + 1] = g; out[si + 2] = b; out[si + 3] = alpha;
    }
  }
  if (useColumnSplit) {
    const colMass = new Int32Array(W);
    for (let x = 0; x < W; x++) { let m = 0; for (let y = 0; y < H; y++) if (out[(y * W + x) * 4 + 3] > 28) m++; colMass[x] = m; }
    const cuts = [0];
    for (let b = 1; b <= 4; b++) {
      const center = Math.round((W * b) / 5);
      const lo = Math.max(cuts[cuts.length - 1] + 20, center - Math.round(W * 0.08));
      const hi = Math.min(W - 20, center + Math.round(W * 0.08));
      let bestX = center, bestM = Infinity;
      for (let x = lo; x <= hi; x++) if (colMass[x] < bestM) { bestM = colMass[x]; bestX = x; }
      cuts.push(bestX);
    }
    cuts.push(W);
    return Array.from({ length: 5 }, (_, s) => {
      const xStart = cuts[s], xEnd = cuts[s + 1];
      let minX = xEnd, maxX = xStart, minY = H, maxY = 0;
      for (let y = 0; y < H; y++) for (let x = xStart; x < xEnd; x++) if (out[(y * W + x) * 4 + 3] > 24) {
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      const pad = 4; minX = Math.max(xStart, minX - pad); maxX = Math.min(xEnd - 1, maxX + pad);
      minY = Math.max(0, minY - pad); maxY = Math.min(H - 1, maxY + pad);
      const sw = Math.max(1, maxX - minX + 1), sh = Math.max(1, maxY - minY + 1);
      const rgba = Buffer.alloc(sw * sh * 4);
      for (let y = 0; y < sh; y++) out.copy(rgba, y * sw * 4, ((minY + y) * W + minX) * 4, ((minY + y) * W + minX + sw) * 4);
      return { w: sw, h: sh, rgba, kind };
    });
  }

  const labels = new Int32Array(W * H);
  interface Comp { id: number; mass: number; minX: number; maxX: number; minY: number; maxY: number; sumX: number; }
  const comps: Comp[] = [];
  const bfsQ = new Int32Array(W * H);
  let nextLabel = 1;
  for (let y0 = 0; y0 < H; y0++) for (let x0 = 0; x0 < W; x0++) {
    const startIdx = y0 * W + x0;
    if (labels[startIdx] !== 0 || out[startIdx * 4 + 3] <= 20) continue;
    const cid = nextLabel++; let hPtr = 0, tPtr = 0; bfsQ[tPtr++] = startIdx; labels[startIdx] = cid;
    let mass = 0, minX = x0, maxX = x0, minY = y0, maxY = y0, sumX = 0;
    while (hPtr < tPtr) {
      const cur = bfsQ[hPtr++], cx = cur % W, cy = (cur - cx) / W; mass++; sumX += cx;
      if (cx < minX) minX = cx; if (cx > maxX) maxX = cx; if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;
      for (let dy = -1; dy <= 1; dy++) { const ny = cy + dy; if (ny < 0 || ny >= H) continue;
        for (let dx = -1; dx <= 1; dx++) { if (dx === 0 && dy === 0) continue; const nx = cx + dx; if (nx < 0 || nx >= W) continue;
          const nIdx = ny * W + nx; if (labels[nIdx] === 0 && out[nIdx * 4 + 3] > 20) { labels[nIdx] = cid; bfsQ[tPtr++] = nIdx; }
        }
      }
    }
    comps.push({ id: cid, mass, minX, maxX, minY, maxY, sumX });
  }
  const main5 = [...comps].sort((a, b) => b.mass - a.mass).slice(0, 5).sort((a, b) => a.sumX / a.mass - b.sumX / b.mass);
  const slotOf = new Int8Array(nextLabel).fill(-1);
  main5.forEach((c, s) => { slotOf[c.id] = s; });
  const maxGap = isObj ? 48 : 28;
  for (const c of comps) {
    if (slotOf[c.id] !== -1 || c.mass < 10) continue;
    let bestS = -1, bestG = Infinity;
    for (let s = 0; s < 5; s++) {
      const m = main5[s];
      const g = Math.hypot(Math.max(0, c.minX - m.maxX, m.minX - c.maxX), Math.max(0, c.minY - m.maxY, m.minY - c.maxY));
      if (g < bestG) { bestG = g; bestS = s; }
    }
    if (bestS >= 0 && bestG <= maxGap) slotOf[c.id] = bestS;
  }
  return Array.from({ length: 5 }, (_, s) => {
    let minX = W, maxX = 0, minY = H, maxY = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (slotOf[labels[y * W + x]] === s) {
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    const pad = 4; minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad); maxX = Math.min(W - 1, maxX + pad); maxY = Math.min(H - 1, maxY + pad);
    const sw = Math.max(1, maxX - minX + 1), sh = Math.max(1, maxY - minY + 1);
    const rgba = Buffer.alloc(sw * sh * 4);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const idx = (minY + y) * W + (minX + x);
      if (slotOf[labels[idx]] === s) {
        const di = (y * sw + x) * 4, si = idx * 4;
        rgba[di] = out[si]; rgba[di + 1] = out[si + 1]; rgba[di + 2] = out[si + 2]; rgba[di + 3] = out[si + 3];
      }
    }
    return { w: sw, h: sh, rgba, kind };
  });
}

// ============================================================================
// Bilinear compositors + Open Palm & Tree container stages
// ============================================================================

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

function buildOpenPalmSvg(w: number, h: number): string {
  // Warm, sculpted 3D-shaded open palm with rounded fingers, natural wrist, and
  // soft golden-trimmed kurta cuff (matches sunlit courtyard lighting).
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <defs>
      <radialGradient id="handShadow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#3B1D0A" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="#3B1D0A" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="skinMain" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#F7C79E"/>
        <stop offset="48%" stop-color="#E49F6E"/>
        <stop offset="100%" stop-color="#B96C40"/>
      </linearGradient>
      <linearGradient id="skinFingerBack" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#E8A979"/>
        <stop offset="100%" stop-color="#BC7045"/>
      </linearGradient>
      <linearGradient id="skinEdge" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#CC7F50"/>
        <stop offset="50%" stop-color="#F9D2AF"/>
        <stop offset="100%" stop-color="#B96B3E"/>
      </linearGradient>
      <radialGradient id="palmGlow" cx="50%" cy="38%" r="52%">
        <stop offset="0%" stop-color="#FFE6CC" stop-opacity="0.65"/>
        <stop offset="100%" stop-color="#FFE6CC" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="kurtaSleeve" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#0C4A6E"/>
        <stop offset="32%" stop-color="#0284C7"/>
        <stop offset="68%" stop-color="#38BDF8"/>
        <stop offset="100%" stop-color="#075985"/>
      </linearGradient>
      <linearGradient id="goldTrim" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#B45309"/>
        <stop offset="50%" stop-color="#FDE047"/>
        <stop offset="100%" stop-color="#B45309"/>
      </linearGradient>
    </defs>

    <!-- Soft ambient ground shadow -->
    <ellipse cx="512" cy="524" rx="260" ry="38" fill="url(#handShadow)"/>

    <!-- Slightly flared blue kurta forearm entering from bottom center -->
    <path d="M 412 576 C 424 522 436 476 446 446 L 578 446 C 588 476 600 522 612 576 Z" fill="url(#kurtaSleeve)"/>
    <path d="M 438 446 C 482 464 542 464 586 446 L 589 462 C 542 480 482 480 435 462 Z" fill="url(#goldTrim)"/>
    <path d="M 442 440 C 482 456 542 456 582 440" fill="none" stroke="#FFFFFF" stroke-width="3" opacity="0.45"/>

    <!-- Natural wrist transition -->
    <path d="M 454 446 L 456 418 L 568 418 L 570 446 C 538 456 486 456 454 446 Z" fill="#C97B4C"/>

    <!-- Slightly curled fingertips visible along far rim of palm -->
    <ellipse cx="384" cy="346" rx="34" ry="18" transform="rotate(-14 384 346)" fill="url(#skinFingerBack)"/>
    <ellipse cx="438" cy="336" rx="36" ry="19" transform="rotate(-7 438 336)" fill="url(#skinFingerBack)"/>
    <ellipse cx="508" cy="332" rx="40" ry="20" fill="url(#skinFingerBack)"/>
    <ellipse cx="578" cy="336" rx="38" ry="19" transform="rotate(6 578 336)" fill="url(#skinFingerBack)"/>

    <!-- Main sculpted cupped open palm -->
    <path d="M 284 366 C 276 348 296 334 326 342 L 382 358 C 420 338 468 330 516 330 C 574 330 624 340 658 358 L 710 330 C 738 316 764 334 752 358 C 742 376 704 402 664 418 C 626 436 574 448 512 448 C 446 448 390 432 340 408 C 308 392 290 380 284 366 Z"
          fill="url(#skinMain)"/>
    <!-- Soft outer rim shading -->
    <path d="M 288 368 C 308 394 374 434 512 444 C 632 436 724 392 750 356"
          fill="none" stroke="url(#skinEdge)" stroke-width="5" opacity="0.55" stroke-linecap="round"/>

    <!-- Warm top-light palm highlight -->
    <ellipse cx="514" cy="378" rx="146" ry="42" fill="url(#palmGlow)"/>
    <!-- Soft thumb pad highlight on right -->
    <ellipse cx="678" cy="364" rx="40" ry="20" transform="rotate(-24 678 364)" fill="#F9CAA2" opacity="0.48"/>
    <!-- Subtle pink palm tint -->
    <ellipse cx="512" cy="384" rx="108" ry="24" fill="#D97254" opacity="0.16"/>

    <!-- Soft organic palm crease lines -->
    <path d="M 416 384 Q 512 408 612 380" fill="none" stroke="#A6552D" stroke-width="3.2" stroke-linecap="round" opacity="0.38"/>
    <path d="M 454 364 Q 516 376 582 362" fill="none" stroke="#A6552D" stroke-width="2.5" stroke-linecap="round" opacity="0.30"/>
    <!-- Subtle under-palm ambient occlusion right above wrist -->
    <path d="M 358 416 C 420 442 604 442 664 416 C 618 446 572 454 512 454 C 450 454 402 444 358 416 Z" fill="#8C421C" opacity="0.32"/>
  </svg>`;
}

// ============================================================================
// Crisp HD SVG overlays for अस्ति (✓) vs नास्ति (empty + clear ghost + light ✗)
// ============================================================================

function easeWave(phase: number): number { return 0.5 - 0.5 * Math.cos(2 * Math.PI * phase); }

function checkBadgeSvg(cx: number, cy: number, r: number, scale = 1): string {
  return `<g transform="translate(${cx} ${cy}) scale(${scale.toFixed(3)})">
    <circle cx="0" cy="4" r="${r + 4}" fill="#052E16" opacity="0.22"/>
    <circle cx="0" cy="0" r="${r}" fill="#16A34A" stroke="#FFFFFF" stroke-width="7"/>
    <path d="M ${-r * 0.44} ${r * 0.04} L ${-r * 0.12} ${r * 0.36} L ${r * 0.46} ${-r * 0.32}"
          fill="none" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;
}

function crossBadgeSvg(cx: number, cy: number, r: number, scale = 1): string {
  const k = r * 0.40;
  return `<g transform="translate(${cx} ${cy}) scale(${scale.toFixed(3)})">
    <circle cx="0" cy="4" r="${r + 4}" fill="#450A0A" opacity="0.22"/>
    <circle cx="0" cy="0" r="${r}" fill="#DC2626" stroke="#FFFFFF" stroke-width="7"/>
    <path d="M ${-k} ${-k} L ${k} ${k} M ${k} ${-k} L ${-k} ${k}"
          fill="none" stroke="#FFFFFF" stroke-width="11" stroke-linecap="round"/>
  </g>`;
}

function buildPresenceYesUnderlaySvg(w: number, h: number, slot: Slot, phase: number): string {
  const rx = (slot.ringRx + 20 * phase).toFixed(1);
  const op = Math.max(0.10, 0.72 * (1 - phase)).toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <ellipse cx="${slot.cx}" cy="${slot.ringY}" rx="${slot.ringRx}" ry="${Math.round(slot.ringRx * 0.22)}" fill="#16A34A" opacity="0.16"/>
    <ellipse cx="${slot.cx}" cy="${slot.ringY}" rx="${rx}" ry="${(slot.ringRx * 0.23 + 5 * phase).toFixed(1)}" fill="none" stroke="#4ADE80" stroke-width="6" opacity="${op}"/>
    <ellipse cx="${slot.cx}" cy="${slot.ringY}" rx="${slot.ringRx}" ry="${Math.round(slot.ringRx * 0.20)}" fill="none" stroke="#16A34A" stroke-width="5.5" opacity="0.92"/>
  </svg>`;
}

function buildPresenceYesOverlaySvg(w: number, h: number, slot: Slot, phase: number): string {
  const wave = easeWave(phase);
  const badgeScale = 0.94 + 0.11 * wave;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <g fill="#4ADE80" opacity="${(0.50 + 0.45 * wave).toFixed(3)}" transform="translate(${slot.cx - slot.ringRx - 38} ${(slot.cy - 92 - 9 * wave).toFixed(1)})">
      <path d="M0,-16 L4.4,-4.4 L16,0 L4.4,4.4 L0,16 L-4.4,4.4 L-16,0 L-4.4,-4.4 Z"/>
    </g>
    ${checkBadgeSvg(786, 126 - 6 * wave, 46, badgeScale)}
  </svg>`;
}

function buildPresenceNoUnderlaySvg(w: number, h: number, slot: Slot): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <circle cx="${slot.cx}" cy="${slot.cy}" r="${slot.ghostR + 18}" fill="#FFFFFF" fill-opacity="0.24" stroke="#EF4444" stroke-width="5.5" stroke-dasharray="14 10"/>
    <ellipse cx="${slot.cx}" cy="${slot.cy + slot.ghostR + 18}" rx="${slot.ringRx * 0.88}" ry="${Math.round(slot.ringRx * 0.16)}" fill="none" stroke="#DC2626" stroke-width="3.5" stroke-dasharray="12 8" opacity="0.65"/>
  </svg>`;
}

function buildPresenceNoOverlaySvg(w: number, h: number, slot: Slot, phase: number): string {
  const wave = easeWave(phase);
  const k = Math.round(slot.ghostR * 0.62);
  const pulse = 0.72 + 0.18 * wave;
  const badgeScale = 0.94 + 0.11 * wave;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <g opacity="${pulse.toFixed(3)}" stroke-linecap="round">
      <line x1="${slot.cx - k}" y1="${slot.cy - k}" x2="${slot.cx + k}" y2="${slot.cy + k}" stroke="#FFFFFF" stroke-width="17" opacity="0.82"/>
      <line x1="${slot.cx + k}" y1="${slot.cy - k}" x2="${slot.cx - k}" y2="${slot.cy + k}" stroke="#FFFFFF" stroke-width="17" opacity="0.82"/>
      <line x1="${slot.cx - k}" y1="${slot.cy - k}" x2="${slot.cx + k}" y2="${slot.cy + k}" stroke="#DC2626" stroke-width="10"/>
      <line x1="${slot.cx + k}" y1="${slot.cy - k}" x2="${slot.cx - k}" y2="${slot.cy + k}" stroke="#DC2626" stroke-width="10"/>
    </g>
    ${crossBadgeSvg(786, 126 - 6 * wave, 46, badgeScale)}
  </svg>`;
}

// ============================================================================
// Main builder for Abhyāsa 9 (asti-nasti) — TRUE 1024×576 HD!
// ============================================================================

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const t0 = Date.now();

  const exercises = JSON.parse(fs.readFileSync('abhyasa-library/exercises.json', 'utf8'));
  const l9 = exercises.find((e: { id: string }) => e.id === 'asti-nasti');
  if (!l9) throw new Error('asti-nasti not found');

  const neededSubjs = new Set<string>(['obj-vrkshah']);
  const optMap = new Map<string, { key: string; mode: 'presence-yes' | 'presence-no'; containerId: string; subjId: string }>();

  for (const q of l9.questions) {
    neededSubjs.add(q.questionMedia.subjectId);
    for (const o of q.options) {
      const om = o.media;
      neededSubjs.add(om.subjectId);
      const key = `${om.spatialMode === 'presence-yes' ? 'yes' : 'no'}-${om.containerId}-${om.subjectId}`;
      optMap.set(key, { key, mode: om.spatialMode, containerId: om.containerId, subjId: om.subjectId });
    }
  }

  console.log(`[1/3] Extracting crisp HD sprites for ${neededSubjs.size} subjects (incl. tree)...`);
  const spriteMap = new Map<string, CutoutSprite>();
  const ghostMap = new Map<string, CutoutSprite>();
  for (const sheet of SHEETS) {
    if (!sheet.subjects.some((s) => neededSubjs.has(s))) continue;
    const { w, h } = await getImageSize(sheet.src);
    const raw = await decodeToRgba(sheet.src, w, h);
    const cutouts = extractCutouts(raw, w, h, sheet.bottomCropRatio, sheet.kind, sheet.useColumnSplit);
    for (let i = 0; i < 5; i++) spriteMap.set(sheet.subjects[i], cutouts[i]);
  }
  for (const id of neededSubjs) if (!spriteMap.has(id)) throw new Error(`Missing sprite for ${id}`);
  if (spriteMap.has('obj-dipah')) spriteMap.set('obj-dipah', cleanDiyaFlameHalo(spriteMap.get('obj-dipah')!));
  const getGhost = (id: string) => { if (!ghostMap.has(id)) ghostMap.set(id, makeGhostSprite(spriteMap.get(id)!)); return ghostMap.get(id)!; };

  const W = 1024, H = 576, FRAMES = 6, FPS = 5;

  // Build all 8 full-frame HD container base stages once in memory!
  const containerBases: Record<string, Buffer> = {};
  for (const [cid, bgPath] of Object.entries(CONTAINER_BGS)) {
    const base = await decodeToRgba(bgPath, W, H);
    if (cid === 'tree') {
      const treeSp = stripMangoesFromTree(spriteMap.get('obj-vrkshah')!);
      // Large lush mango-free green tree centered over sunlit garden terrace
      blitCentered(base, W, H, treeSp, 512, 304, 520, 500, 1.0);
    } else if (cid === 'hand') {
      const palm = renderSvgToRgba(buildOpenPalmSvg(W, H), W, H);
      alphaOver(base, palm, base.length);
    }
    containerBases[cid] = base;
  }

  async function renderScene(outPath: string, mode: 'presence-yes' | 'presence-no', containerId: string, subjId: string, quality: number) {
    const slot = SLOTS[containerId];
    if (!slot) throw new Error(`Missing slot for container ${containerId}`);
    const base = containerBases[containerId];
    const sp = mode === 'presence-yes' ? spriteMap.get(subjId)! : getGhost(subjId);
    const noUnderlay = mode === 'presence-no' ? renderSvgToRgba(buildPresenceNoUnderlaySvg(W, H, slot), W, H) : null;

    const frames: Buffer[] = [];
    for (let f = 0; f < FRAMES; f++) {
      const phase = f / FRAMES, wave = easeWave(phase);
      const canvas = Buffer.from(base);
      if (mode === 'presence-yes') {
        const bobY = -5.5 * wave;
        const under = renderSvgToRgba(buildPresenceYesUnderlaySvg(W, H, slot, phase), W, H);
        alphaOver(canvas, under, canvas.length);
        if (subjId === 'obj-dipah') {
          const glowR = (84 + 12 * wave).toFixed(1);
          const fGlow = renderSvgToRgba(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${W}" height="${H}"><defs><radialGradient id="fg"><stop offset="0%" stop-color="#FEF08A" stop-opacity="0.82"/><stop offset="50%" stop-color="#FBBF24" stop-opacity="0.30"/><stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/></radialGradient></defs><circle cx="${slot.cx}" cy="${(slot.cy - 44 + bobY).toFixed(1)}" r="${glowR}" fill="url(#fg)"/></svg>`, W, H);
          alphaOver(canvas, fGlow, canvas.length);
        }
        blitCentered(canvas, W, H, sp, slot.cx, slot.cy + bobY, slot.maxW, slot.maxH, 1 + 0.022 * wave);
        const ov = renderSvgToRgba(buildPresenceYesOverlaySvg(W, H, slot, phase), W, H);
        alphaOver(canvas, ov, canvas.length);
      } else {
        alphaOver(canvas, noUnderlay!, canvas.length);
        blitCentered(canvas, W, H, sp, slot.cx, slot.cy, slot.ghostR * 1.66, slot.ghostR * 1.66, 1.0);
        const ov = renderSvgToRgba(buildPresenceNoOverlaySvg(W, H, slot, phase), W, H);
        alphaOver(canvas, ov, canvas.length);
      }
      frames.push(canvas);
    }
    await encodeAnimatedWebp(frames, W, H, FPS, quality, outPath);
    return fs.statSync(outPath).size;
  }

  let totalBytes = 0;

  // 2. Encode ALL 82 unique HD Option animated WebPs
  const optList = [...optMap.values()].sort((a, b) => a.key.localeCompare(b.key));
  console.log(`[2/3] Encoding ${optList.length} HD option animated WebPs (${W}x${H}, ${FRAMES}f@${FPS}fps)...`);
  for (let i = 0; i < optList.length; i++) {
    const it = optList[i];
    const sz = await renderScene(path.join(OUT_DIR, `opt-${it.key}.webp`), it.mode, it.containerId, it.subjId, 46);
    totalBytes += sz;
    if ((i + 1) % 20 === 0 || i === optList.length - 1) {
      console.log(`  [${i + 1}/${optList.length}] opt-${it.key}.webp (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  // 3. Encode ALL 25 unique HD Question animated WebPs
  console.log(`[3/3] Encoding ${l9.questions.length} HD question animated WebPs (${W}x${H}, ${FRAMES}f@${FPS}fps)...`);
  for (let i = 0; i < l9.questions.length; i++) {
    const q = l9.questions[i];
    const m = q.questionMedia;
    const sz = await renderScene(path.join(OUT_DIR, `q-${q.id}.webp`), m.spatialMode, m.containerId, m.subjectId, 48);
    totalBytes += sz;
    if ((i + 1) % 5 === 0 || i === l9.questions.length - 1) {
      console.log(`  [${i + 1}/${l9.questions.length}] q-${q.id}.webp [${m.spatialMode}:${m.containerId}:${m.subjectId}] (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  const totalFiles = optList.length + l9.questions.length;
  console.log(`DONE! ${totalFiles} HD (${W}x${H}) animated WebPs in ${OUT_DIR} — ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB total (${(totalBytes / totalFiles / 1024).toFixed(1)} KB avg) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main().catch((err) => { console.error(err); process.exit(1); });
