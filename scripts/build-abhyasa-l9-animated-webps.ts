import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';
import { createSection3Exercises } from '../shared/abhyasaSection2And3Data.ts';

const OUT_DIR = 'public/assets/abhyasa-l9';
const STAGE_BG = 'src/assets/images/asti_clean_stage_1798716832572.jpg';

const SLOT = {
  cx: 512,
  cy: 306,
  maxW: 340,
  maxH: 300,
  ringY: 446,
  ringRx: 148,
  ghostR: 118,
};

type Kind = 'obj' | 'ani-banded' | 'ani-flat';
interface SheetSpec {
  src: string;
  kind: Kind;
  subjects: [string, string, string, string, string];
  useColumnSplit?: boolean;
}

const SHEETS: SheetSpec[] = [
  {
    src: 'src/assets/images/tat_sheet1_objs_1798599314416.jpg',
    kind: 'obj',
    subjects: ['obj-pustakam', 'obj-phalam', 'obj-pushpam', 'obj-griham', 'obj-vahanam'],
  },
  {
    src: 'src/assets/images/tat_sheet2_objs_1798599315792.jpg',
    kind: 'obj',
    subjects: ['obj-kandukam', 'obj-kamalam', 'obj-patram', 'obj-mandiram', 'obj-udyanam'],
  },
  {
    src: 'src/assets/images/tat_sheet3_objs_1798599317444.jpg',
    kind: 'obj',
    subjects: ['obj-vimanam', 'obj-chhatram', 'obj-chakram', 'obj-bhojanam', 'obj-jalam'],
  },
  {
    src: 'src/assets/images/vastu_sheet1_masc1_1798634447277.jpg',
    kind: 'obj',
    useColumnSplit: true,
    subjects: ['obj-dipah', 'obj-chamasah', 'obj-syutah', 'obj-ghatah', 'obj-darpana'],
  },
  {
    src: 'src/assets/images/vastu_sheet2_mixed_1798634447482.jpg',
    kind: 'obj',
    useColumnSplit: true,
    subjects: ['obj-vrkshah', 'obj-suryah', 'obj-akasha', 'obj-ghati', 'obj-lekhani'],
  },
  {
    src: 'src/assets/images/vastu_sheet3_fem_1798634447568.jpg',
    kind: 'obj',
    useColumnSplit: true,
    subjects: ['obj-utpithika', 'obj-kunchika', 'obj-petika', 'obj-naukah', 'obj-mala'],
  },
  {
    src: 'src/assets/images/asti_animals_sheet1_1798716815668.jpg',
    kind: 'ani-banded',
    useColumnSplit: true,
    subjects: ['ani-shunakah', 'ani-bidalah', 'ani-dhenuh', 'ani-ashvah', 'ani-shashakah'],
  },
  {
    src: 'src/assets/images/asti_animals_sheet2_1798716814842.jpg',
    kind: 'ani-flat',
    useColumnSplit: true,
    subjects: ['ani-gajah', 'ani-simhah', 'ani-vanarah', 'ani-mayurah', 'ani-shukah'],
  },
];

// ============================================================================
// FFmpeg & SVG helpers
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

function encodeAnimatedWebp(
  frames: Buffer[], width: number, height: number, fps: number, quality: number, outPath: string,
): Promise<void> {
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
  const copyW = Math.min(width, rendered.width);
  const copyH = Math.min(height, rendered.height);
  for (let y = 0; y < copyH; y++) {
    px.copy(out, y * width * 4, y * rendered.width * 4, y * rendered.width * 4 + copyW * 4);
  }
  return out;
}

// ============================================================================
// Proven lavender matting (+ per-column sampling for banded animal sheet!)
// ============================================================================

interface CutoutSprite { w: number; h: number; rgba: Buffer; }

function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function isLavenderBg(r: number, g: number, b: number, br: number, bg: number, bb: number, tol: number): boolean {
  const d = colorDist(r, g, b, br, bg, bb);
  // Strict pastel lavender test: preserves white rabbit fur, grey elephant skin, blue peacock feathers
  return d <= tol && r - g >= 6 && b - g >= 16 && b - r >= 8;
}

function matteSlice(buf: Buffer, W: number, H: number, x0: number, x1: number): CutoutSprite {
  const sw = x1 - x0;
  // Sample row background from left/right margins INSIDE this vertical slice
  const rowBg: Array<[number, number, number]> = new Array(H);
  const margin = Math.min(14, Math.max(4, Math.floor(sw * 0.06)));
  for (let y = 0; y < H; y++) {
    let rs = 0, gs = 0, bs = 0, n = 0;
    for (let dx = 0; dx < margin; dx++) {
      const il = (y * W + (x0 + dx)) * 4;
      const ir = (y * W + (x1 - 1 - dx)) * 4;
      rs += buf[il] + buf[ir];
      gs += buf[il + 1] + buf[ir + 1];
      bs += buf[il + 2] + buf[ir + 2];
      n += 2;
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
    if (isLavenderBg(r, g, b, br, bg, bb, 26)) return true;
    // Also clean soft pale-lavender floor shadows directly under hooves/paws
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
    if (lx > 0) push(lx - 1, y);
    if (lx + 1 < sw) push(lx + 1, y);
    if (y > 0) push(lx, y - 1);
    if (y + 1 < H) push(lx, y + 1);
  }
  // Remove tiny trapped lavender pockets inside legs/tails/handles/peacock feathers
  for (let y = 0; y < H; y++) {
    const [br, bg, bb] = rowBg[y];
    for (let lx = 0; lx < sw; lx++) {
      const idx = y * sw + lx;
      if (isBg[idx]) continue;
      const i = (y * W + (x0 + lx)) * 4;
      if (isLavenderBg(buf[i], buf[i + 1], buf[i + 2], br, bg, bb, 24)) {
        isBg[idx] = 1;
      }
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
      const touches =
        (lx > 0 && isBg[idx - 1]) || (lx + 1 < sw && isBg[idx + 1]) ||
        (y > 0 && isBg[idx - sw]) || (y + 1 < H && isBg[idx + sw]);
      if (touches) {
        const d = colorDist(r, g, b, br, bg, bb);
        if (d < 56) alpha = Math.max(0, Math.min(255, Math.round(((d - 16) / 40) * 255)));
        if (b > g + 8 && r > g + 2 && b >= r) {
          const sp = (b - g) * 0.48;
          b = Math.max(0, Math.round(b - sp));
          r = Math.max(0, Math.round(r - sp * 0.25));
        }
      }
      if (alpha > 20) {
        if (lx < minX) minX = lx;
        if (lx > maxX) maxX = lx;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
      const di = idx * 4;
      full[di] = r; full[di + 1] = g; full[di + 2] = b; full[di + 3] = alpha;
    }
  }
  if (maxX < minX || maxY < minY) return { w: 1, h: 1, rgba: Buffer.alloc(4) };
  const pad = 4;
  minX = Math.max(0, minX - pad); maxX = Math.min(sw - 1, maxX + pad);
  minY = Math.max(0, minY - pad); maxY = Math.min(H - 1, maxY + pad);
  const cw = maxX - minX + 1, ch = maxY - minY + 1;
  const rgba = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    full.copy(rgba, y * cw * 4, ((minY + y) * sw + minX) * 4, ((minY + y) * sw + minX + cw) * 4);
  }
  return { w: cw, h: ch, rgba };
}

function extractFiveCutouts(buf: Buffer, W: number, H: number, kind: Kind): CutoutSprite[] {
  if (kind === 'ani-banded') {
    // Sheet 1 has crisp equal vertical fifths with slightly varying lavender tints
    return Array.from({ length: 5 }, (_, s) => {
      const x0 = Math.round((W * s) / 5);
      const x1 = Math.round((W * (s + 1)) / 5);
      return matteSlice(buf, W, H, x0, x1);
    });
  }
  // Standard uniform lavender sheet — matte whole image, then split along lowest-density gaps
  const whole = matteSlice(buf, W, H, 0, W);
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
  return Array.from({ length: 5 }, (_, s) => {
    const xStart = cuts[s], xEnd = cuts[s + 1];
    let minX = xEnd, maxX = xStart, minY = whole.h, maxY = 0;
    for (let y = 0; y < whole.h; y++) {
      for (let x = xStart; x < xEnd; x++) {
        if (whole.rgba[(y * whole.w + x) * 4 + 3] > 24) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    const pad = 4;
    minX = Math.max(xStart, minX - pad); maxX = Math.min(xEnd - 1, maxX + pad);
    minY = Math.max(0, minY - pad); maxY = Math.min(whole.h - 1, maxY + pad);
    const sw = Math.max(1, maxX - minX + 1), sh = Math.max(1, maxY - minY + 1);
    const rgba = Buffer.alloc(sw * sh * 4);
    for (let y = 0; y < sh; y++) {
      whole.rgba.copy(rgba, y * sw * 4, ((minY + y) * whole.w + minX) * 4, ((minY + y) * whole.w + minX + sw) * 4);
    }
    return { w: sw, h: sh, rgba };
  });
}

function cleanDiyaFlameHalo(sp: CutoutSprite): CutoutSprite {
  const rgba = Buffer.from(sp.rgba);
  const midY = sp.h * 0.56;
  for (let y = 0; y < sp.h && y <= midY; y++) {
    for (let x = 0; x < sp.w; x++) {
      const i = (y * sp.w + x) * 4;
      if (rgba[i + 3] === 0) continue;
      const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
      const warmth = Math.min(r, g) - b;
      const isLav = b > g + 3 || (r > 195 && b > 175 && warmth < 28);
      if (isLav) {
        if (warmth <= 2 || (b - g >= 12 && r - g >= 4)) rgba[i + 3] = 0;
        else { const f = Math.max(0, Math.min(1, warmth / 28)); rgba[i + 3] = Math.round(rgba[i + 3] * f * f); }
      }
    }
  }
  return { w: sp.w, h: sp.h, rgba };
}

function makeGhostSprite(src: CutoutSprite): CutoutSprite {
  const rgba = Buffer.allocUnsafe(src.rgba.length);
  for (let i = 0; i < src.rgba.length; i += 4) {
    const r = src.rgba[i], g = src.rgba[i + 1], b = src.rgba[i + 2], a = src.rgba[i + 3];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    rgba[i] = Math.round(lum * 0.58 + r * 0.42);
    rgba[i + 1] = Math.round(lum * 0.58 + g * 0.42);
    rgba[i + 2] = Math.round(lum * 0.58 + b * 0.42);
    rgba[i + 3] = Math.round(a * 0.62);
  }
  return { w: src.w, h: src.h, rgba };
}

// ============================================================================
// Bilinear compositors + crisp visual SVG overlays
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
      const i00 = (sy0 * sp.w + sx0) * 4, i10 = (sy0 * sp.w + sx1) * 4;
      const i01 = (sy1 * sp.w + sx0) * 4, i11 = (sy1 * sp.w + sx1) * 4;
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

function easeWave(phase: number): number { return 0.5 - 0.5 * Math.cos(2 * Math.PI * phase); }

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

function buildYesUnderlaySvg(w: number, h: number, isHere: boolean, phase: number): string {
  const wave = easeWave(phase);
  const rx = (SLOT.ringRx + 24 * phase).toFixed(1);
  const op = Math.max(0.10, 0.72 * (1 - phase)).toFixed(3);
  const hereRing = isHere
    ? `<ellipse cx="${SLOT.cx}" cy="${SLOT.ringY + 6}" rx="${SLOT.ringRx + 54}" ry="${Math.round((SLOT.ringRx + 54) * 0.21)}" fill="none" stroke="#F59E0B" stroke-width="6" stroke-dasharray="16 10" opacity="${(0.65 + 0.3 * wave).toFixed(3)}"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    <defs><radialGradient id="softHalo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#DCFCE7" stop-opacity="0.72"/>
      <stop offset="70%" stop-color="#86EFAC" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="#4ADE80" stop-opacity="0"/>
    </radialGradient></defs>
    <circle cx="${SLOT.cx}" cy="${SLOT.cy}" r="${(205 + 10 * wave).toFixed(1)}" fill="url(#softHalo)"/>
    ${hereRing}
    <ellipse cx="${SLOT.cx}" cy="${SLOT.ringY}" rx="${SLOT.ringRx}" ry="${Math.round(SLOT.ringRx * 0.22)}" fill="#16A34A" opacity="0.18"/>
    <ellipse cx="${SLOT.cx}" cy="${SLOT.ringY}" rx="${rx}" ry="${(SLOT.ringRx * 0.23 + 5 * phase).toFixed(1)}" fill="none" stroke="#4ADE80" stroke-width="6.5" opacity="${op}"/>
    <ellipse cx="${SLOT.cx}" cy="${SLOT.ringY}" rx="${SLOT.ringRx}" ry="${Math.round(SLOT.ringRx * 0.20)}" fill="none" stroke="#16A34A" stroke-width="6" opacity="0.95"/>
  </svg>`;
}

function buildYesOverlaySvg(w: number, h: number, isHere: boolean, phase: number): string {
  const wave = easeWave(phase);
  const badgeScale = 0.94 + 0.11 * wave;
  const hereArrow = isHere
    ? `<g transform="translate(${SLOT.cx} ${(82 + 8 * wave).toFixed(1)})">
        <path d="M 0 38 L -20 12 L -8 12 L -8 -16 L 8 -16 L 8 12 L 20 12 Z" fill="#F59E0B" stroke="#FFFFFF" stroke-width="4" stroke-linejoin="round"/>
      </g>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    ${hereArrow}
    <g fill="#22C55E" opacity="${(0.50 + 0.45 * wave).toFixed(3)}" transform="translate(${SLOT.cx - 210} ${(SLOT.cy - 110 - 10 * wave).toFixed(1)})">
      <path d="M0,-18 L5,-5 L18,0 L5,5 L0,18 L-5,5 L-18,0 L-5,-5 Z"/>
    </g>
    <g fill="#FACC15" opacity="${(0.45 + 0.50 * (1 - wave)).toFixed(3)}" transform="translate(${SLOT.cx + 216} ${(SLOT.cy + 58 - 7 * wave).toFixed(1)})">
      <path d="M0,-13 L3.6,-3.6 L13,0 L3.6,3.6 L0,13 L-3.6,3.6 L-13,0 L-3.6,-3.6 Z"/>
    </g>
    ${checkBadgeSvg(822, 124 - 6 * wave, 52, badgeScale)}
  </svg>`;
}

function buildNoUnderlaySvg(w: number, h: number, isHere: boolean): string {
  const hereRing = isHere
    ? `<ellipse cx="${SLOT.cx}" cy="${SLOT.ringY + 6}" rx="${SLOT.ringRx + 54}" ry="${Math.round((SLOT.ringRx + 54) * 0.21)}" fill="none" stroke="#F59E0B" stroke-width="5.5" stroke-dasharray="16 10" opacity="0.65"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    ${hereRing}
    <circle cx="${SLOT.cx}" cy="${SLOT.cy}" r="${SLOT.ghostR + 28}" fill="#FFFFFF" fill-opacity="0.46" stroke="#EF4444" stroke-width="6.5" stroke-dasharray="18 12"/>
    <ellipse cx="${SLOT.cx}" cy="${SLOT.ringY}" rx="${SLOT.ringRx * 0.88}" ry="${Math.round(SLOT.ringRx * 0.16)}" fill="none" stroke="#DC2626" stroke-width="4" stroke-dasharray="12 8" opacity="0.62"/>
  </svg>`;
}

function buildNoOverlaySvg(w: number, h: number, isHere: boolean, phase: number): string {
  const wave = easeWave(phase);
  const k = Math.round(SLOT.ghostR * 0.72);
  const pulse = 0.74 + 0.18 * wave;
  const badgeScale = 0.94 + 0.11 * wave;
  const hereArrow = isHere
    ? `<g transform="translate(${SLOT.cx} ${(82 + 8 * wave).toFixed(1)})">
        <path d="M 0 38 L -20 12 L -8 12 L -8 -16 L 8 -16 L 8 12 L 20 12 Z" fill="#F59E0B" stroke="#FFFFFF" stroke-width="4" stroke-linejoin="round"/>
      </g>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${w}" height="${h}">
    ${hereArrow}
    <g opacity="${pulse.toFixed(3)}" stroke-linecap="round">
      <line x1="${SLOT.cx - k}" y1="${SLOT.cy - k}" x2="${SLOT.cx + k}" y2="${SLOT.cy + k}" stroke="#FFFFFF" stroke-width="20" opacity="0.88"/>
      <line x1="${SLOT.cx + k}" y1="${SLOT.cy - k}" x2="${SLOT.cx - k}" y2="${SLOT.cy + k}" stroke="#FFFFFF" stroke-width="20" opacity="0.88"/>
      <line x1="${SLOT.cx - k}" y1="${SLOT.cy - k}" x2="${SLOT.cx + k}" y2="${SLOT.cy + k}" stroke="#DC2626" stroke-width="11"/>
      <line x1="${SLOT.cx + k}" y1="${SLOT.cy - k}" x2="${SLOT.cx - k}" y2="${SLOT.cy + k}" stroke="#DC2626" stroke-width="11"/>
    </g>
    ${crossBadgeSvg(822, 124 - 6 * wave, 52, badgeScale)}
  </svg>`;
}

// ============================================================================
// Main builder — fresh simplified Abhyāsa 3.2 (अस्ति, नास्ति)
// ============================================================================

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const t0 = Date.now();

  const sec3 = createSection3Exercises();
  const l9 = sec3.find((e) => e.id === 'asti-nasti');
  if (!l9) throw new Error('asti-nasti not found in createSection3Exercises()');

  const neededSubjs = new Set<string>();
  const optMap = new Map<string, { filename: string; yes: boolean; isHere: boolean; subjId: string }>();

  const questionAnimEntries: Record<string, string> = {};
  const optionAnimEntries: Record<string, string> = {};

  for (const q of l9.questions) {
    const qm = q.questionMedia;
    if (!qm.subjectId) throw new Error(`Missing subjectId on ${q.id}`);
    neededSubjs.add(qm.subjectId);
    const qFilename = `s-q-${q.id}.webp`;
    const qUrl = `/assets/abhyasa-l9/${qFilename}`;
    qm.type = 'image';
    qm.url = qUrl;
    qm.animatedClip = true;
    questionAnimEntries[`asti-nasti::${q.id}`] = qUrl;

    for (const o of q.options) {
      const om = o.media;
      if (!om.subjectId) throw new Error(`Missing subjectId on ${q.id}/${o.id}`);
      neededSubjs.add(om.subjectId);
      const yes = om.spatialMode === 'presence-yes';
      const isHere = om.proximity === 'near';
      const tag = isHere ? 'here' : 'std';
      const key = `${yes ? 'yes' : 'no'}-${tag}-${om.subjectId}`;
      const filename = `s-opt-${key}.webp`;
      const oUrl = `/assets/abhyasa-l9/${filename}`;
      om.type = 'image';
      om.url = oUrl;
      om.animatedClip = true;
      optionAnimEntries[`asti-nasti::${q.id}::${o.id}`] = oUrl;
      optMap.set(key, { filename, yes, isHere, subjId: om.subjectId });
    }
  }

  console.log(`[1/4] Extracting crisp HD sprites for ${neededSubjs.size} subjects (objects + animals)...`);
  const spriteMap = new Map<string, CutoutSprite>();
  const ghostMap = new Map<string, CutoutSprite>();
  for (const sheet of SHEETS) {
    if (!sheet.subjects.some((s) => neededSubjs.has(s))) continue;
    const { w, h } = await getImageSize(sheet.src);
    const raw = await decodeToRgba(sheet.src, w, h);
    const cutouts = extractFiveCutouts(raw, w, h, sheet.kind);
    for (let i = 0; i < 5; i++) spriteMap.set(sheet.subjects[i], cutouts[i]);
  }
  for (const id of neededSubjs) {
    if (!spriteMap.has(id)) throw new Error(`Missing sprite for ${id}`);
  }
  if (spriteMap.has('obj-dipah')) {
    spriteMap.set('obj-dipah', cleanDiyaFlameHalo(spriteMap.get('obj-dipah')!));
  }
  const getGhost = (id: string) => {
    if (!ghostMap.has(id)) ghostMap.set(id, makeGhostSprite(spriteMap.get(id)!));
    return ghostMap.get(id)!;
  };

  const W = 1024, H = 576, FRAMES = 6, FPS = 5;
  const stageBase = await decodeToRgba(STAGE_BG, W, H);
  const keepFiles = new Set<string>();

  async function renderScene(outName: string, yes: boolean, isHere: boolean, subjId: string, quality: number) {
    const outPath = path.join(OUT_DIR, outName);
    keepFiles.add(outName);
    const sp = yes ? spriteMap.get(subjId)! : getGhost(subjId);
    const noUnderlay = !yes ? renderSvgToRgba(buildNoUnderlaySvg(W, H, isHere), W, H) : null;
    const frames: Buffer[] = [];
    for (let f = 0; f < FRAMES; f++) {
      const phase = f / FRAMES, wave = easeWave(phase);
      const canvas = Buffer.from(stageBase);
      if (yes) {
        const bobY = -6 * wave;
        alphaOver(canvas, renderSvgToRgba(buildYesUnderlaySvg(W, H, isHere, phase), W, H), canvas.length);
        if (subjId === 'obj-dipah') {
          const glowR = (96 + 14 * wave).toFixed(1);
          const fGlow = renderSvgToRgba(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 576" width="${W}" height="${H}"><defs><radialGradient id="fg"><stop offset="0%" stop-color="#FEF08A" stop-opacity="0.80"/><stop offset="50%" stop-color="#FBBF24" stop-opacity="0.28"/><stop offset="100%" stop-color="#F59E0B" stop-opacity="0"/></radialGradient></defs><circle cx="${SLOT.cx}" cy="${(SLOT.cy - 54 + bobY).toFixed(1)}" r="${glowR}" fill="url(#fg)"/></svg>`,
            W, H,
          );
          alphaOver(canvas, fGlow, canvas.length);
        }
        blitCentered(canvas, W, H, sp, SLOT.cx, SLOT.cy + bobY, SLOT.maxW, SLOT.maxH, 1 + 0.025 * wave);
        alphaOver(canvas, renderSvgToRgba(buildYesOverlaySvg(W, H, isHere, phase), W, H), canvas.length);
      } else {
        alphaOver(canvas, noUnderlay!, canvas.length);
        blitCentered(canvas, W, H, sp, SLOT.cx, SLOT.cy, SLOT.ghostR * 1.72, SLOT.ghostR * 1.72, 1.0);
        alphaOver(canvas, renderSvgToRgba(buildNoOverlaySvg(W, H, isHere, phase), W, H), canvas.length);
      }
      frames.push(canvas);
    }
    await encodeAnimatedWebp(frames, W, H, FPS, quality, outPath);
    return fs.statSync(outPath).size;
  }

  let totalBytes = 0;
  const optList = [...optMap.values()].sort((a, b) => a.filename.localeCompare(b.filename));
  console.log(`[2/4] Encoding ${optList.length} HD option animated WebPs (${W}x${H}, ${FRAMES}f@${FPS}fps)...`);
  for (let i = 0; i < optList.length; i++) {
    const it = optList[i];
    const sz = await renderScene(it.filename, it.yes, it.isHere, it.subjId, 46);
    totalBytes += sz;
    if ((i + 1) % 20 === 0 || i === optList.length - 1) {
      console.log(`  [${i + 1}/${optList.length}] ${it.filename} (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  console.log(`[3/4] Encoding ${l9.questions.length} HD question animated WebPs...`);
  for (let i = 0; i < l9.questions.length; i++) {
    const q = l9.questions[i];
    const m = q.questionMedia;
    const sz = await renderScene(
      `s-q-${q.id}.webp`,
      m.spatialMode === 'presence-yes',
      m.proximity === 'near',
      m.subjectId!,
      48,
    );
    totalBytes += sz;
    if ((i + 1) % 5 === 0 || i === l9.questions.length - 1) {
      console.log(`  [${i + 1}/${l9.questions.length}] s-q-${q.id}.webp (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  // Clean up old obsolete l9 WebPs (no other exercise references them)
  let removedOld = 0;
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (!keepFiles.has(f) && f.endsWith('.webp')) {
      fs.unlinkSync(path.join(OUT_DIR, f));
      removedOld++;
    }
  }

  // [4/4] Update shared/abhyasaAnimManifest.ts & abhyasa-library/exercises.json cleanly
  console.log(`[4/4] Updating shared/abhyasaAnimManifest.ts and abhyasa-library/exercises.json (removed ${removedOld} old files)...`);
  const manifestPath = 'shared/abhyasaAnimManifest.ts';
  let manifestText = fs.readFileSync(manifestPath, 'utf8');
  manifestText = manifestText.replace(/^  "asti-nasti::[^"]+": "[^"]+",?\n/gm, '');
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
  const idx = allEx.findIndex((e: { id: string }) => e.id === 'asti-nasti');
  if (idx === -1) throw new Error('asti-nasti missing from abhyasa-library/exercises.json');
  allEx[idx] = { ...l9, updatedAt: new Date().toISOString() };
  fs.writeFileSync(exPath, JSON.stringify(allEx, null, 2) + '\n', 'utf8');

  const totalFiles = optList.length + l9.questions.length;
  console.log(
    `DONE! ${totalFiles} fresh HD (${W}x${H}) animated WebPs in ${OUT_DIR} — ` +
    `${(totalBytes / (1024 * 1024)).toFixed(2)} MiB total (${(totalBytes / totalFiles / 1024).toFixed(1)} KB avg) ` +
    `in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
  );
}

main().catch((err) => { console.error(err); process.exit(1); });
