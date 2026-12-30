import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Resvg } from '@resvg/resvg-js';
import { createSeedAbhyasaExercises } from '../shared/abhyasaSeedData';
import type { AbhyasaMediaRef } from '../shared/abhyasaTypes';
import { AbhyasaVisualScene } from '../src/components/abhyasa/AbhyasaVisualScene';

// ============================================================================
// Canonical visual signature (zero accidental reuse of different meanings!)
// ============================================================================

export function computeVisualSignature(
  role: 'q' | 'o',
  media: AbhyasaMediaRef,
): string {
  const baseFields = [
    role,
    media.spatialMode || 'portrait',
    media.subjectId || '',
    role === 'q' ? media.settingId || '' : '',
    media.dialoguePose || '',
    media.speakerRole || '',
    media.addresseeRole || '',
    '',
    '',
    media.characterVariant ?? 0,
    media.letterGlyph || '',
  ];
  const hasExtended =
    Boolean(media.claimedSubjectId) ||
    Boolean(media.ownerId) ||
    Boolean(media.containerId) ||
    Boolean(media.proximity) ||
    Boolean(media.actionVerb) ||
    Boolean(media.genderTag);
  if (!hasExtended) {
    return JSON.stringify(baseFields);
  }
  return JSON.stringify([
    'v2',
    ...baseFields,
    media.claimedSubjectId || '',
    media.ownerId || '',
    media.containerId || '',
    media.proximity || '',
    media.actionVerb || '',
    media.genderTag || '',
  ]);
}

function hashKey(sig: string): string {
  return crypto.createHash('sha1').update(sig).digest('hex').slice(0, 12);
}

// ============================================================================
// Lightweight SVG AST tokenizer & geometry bbox estimator for exact pivot animation
// ============================================================================

interface SvgNode {
  type: 'el' | 'text';
  tag?: string;
  attrs?: Record<string, string>;
  children?: SvgNode[];
  raw?: string;
  selfClosing?: boolean;
}

function parseAttrs(attrStr: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrStr)) !== null) {
    attrs[m[1]] = m[2] ?? m[3] ?? '';
  }
  return attrs;
}

function parseSvg(svg: string): SvgNode[] {
  const root: SvgNode[] = [];
  const stack: SvgNode[][] = [root];
  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)([^>]*?)(\/?)\s*>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(svg)) !== null) {
    if (m[0].startsWith('<!--')) continue;
    if (m[1]) {
      // closing tag
      if (stack.length > 1) stack.pop();
    } else if (m[2]) {
      const node: SvgNode = {
        type: 'el',
        tag: m[2],
        attrs: parseAttrs(m[3] || ''),
        children: [],
        selfClosing: m[4] === '/',
      };
      stack[stack.length - 1].push(node);
      if (!node.selfClosing) {
        stack.push(node.children!);
      }
    } else if (m[5]) {
      stack[stack.length - 1].push({ type: 'text', raw: m[5] });
    }
  }
  return root;
}

function escAttr(v: string): string {
  return v.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

function serializeSvg(nodes: SvgNode[]): string {
  let out = '';
  for (const n of nodes) {
    if (n.type === 'text') {
      out += n.raw || '';
      continue;
    }
    const a = n.attrs || {};
    const attrStr = Object.entries(a)
      .map(([k, v]) => ` ${k}="${escAttr(v)}"`)
      .join('');
    if (n.selfClosing || (!n.children || n.children.length === 0)) {
      if (n.selfClosing) {
        out += `<${n.tag}${attrStr}/>`;
      } else {
        out += `<${n.tag}${attrStr}></${n.tag}>`;
      }
    } else {
      out += `<${n.tag}${attrStr}>${serializeSvg(n.children)}</${n.tag}>`;
    }
  }
  return out;
}

type BBox = { minX: number; minY: number; maxX: number; maxY: number };

function mergeBBox(a: BBox | null, b: BBox | null): BBox | null {
  if (!a) return b;
  if (!b) return a;
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

function applySimpleTranslateToBBox(box: BBox | null, transform?: string): BBox | null {
  if (!box || !transform) return box;
  let tx = 0;
  let ty = 0;
  let sx = 1;
  let sy = 1;
  const re = /(translate|scale)\(([^)]*)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(transform)) !== null) {
    const nums = m[2].trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
    if (m[1] === 'translate') {
      tx += nums[0] ?? 0;
      ty += nums[1] ?? 0;
    } else if (m[1] === 'scale') {
      sx *= nums[0] ?? 1;
      sy *= nums[1] ?? nums[0] ?? 1;
    }
  }
  return {
    minX: box.minX * sx + tx,
    minY: box.minY * sy + ty,
    maxX: box.maxX * sx + tx,
    maxY: box.maxY * sy + ty,
  };
}

function estimateNodeBBox(node: SvgNode): BBox | null {
  if (node.type !== 'el' || !node.attrs) return null;
  const a = node.attrs;
  const num = (k: string, d = 0) => {
    const v = parseFloat(a[k] ?? '');
    return Number.isFinite(v) ? v : d;
  };
  let box: BBox | null = null;
  switch (node.tag) {
    case 'circle': {
      const cx = num('cx');
      const cy = num('cy');
      const r = num('r');
      box = { minX: cx - r, minY: cy - r, maxX: cx + r, maxY: cy + r };
      break;
    }
    case 'ellipse': {
      const cx = num('cx');
      const cy = num('cy');
      const rx = num('rx');
      const ry = num('ry');
      box = { minX: cx - rx, minY: cy - ry, maxX: cx + rx, maxY: cy + ry };
      break;
    }
    case 'rect': {
      const x = num('x');
      const y = num('y');
      box = { minX: x, minY: y, maxX: x + num('width'), maxY: y + num('height') };
      break;
    }
    case 'line': {
      const x1 = num('x1'), y1 = num('y1'), x2 = num('x2'), y2 = num('y2');
      box = {
        minX: Math.min(x1, x2),
        minY: Math.min(y1, y2),
        maxX: Math.max(x1, x2),
        maxY: Math.max(y1, y2),
      };
      break;
    }
    case 'polygon':
    case 'polyline': {
      const nums = (a.points || '').match(/-?\d*\.?\d+/g)?.map(Number) || [];
      if (nums.length >= 2) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (let i = 0; i + 1 < nums.length; i += 2) {
          minX = Math.min(minX, nums[i]);
          maxX = Math.max(maxX, nums[i]);
          minY = Math.min(minY, nums[i + 1]);
          maxY = Math.max(maxY, nums[i + 1]);
        }
        box = { minX, minY, maxX, maxY };
      }
      break;
    }
    case 'path': {
      const d = a.d || '';
      const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || [];
      let cx = 0, cy = 0;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      const track = (x: number, y: number) => {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      };
      let cmd = '';
      let i = 0;
      while (i < tokens.length) {
        if (/^[a-zA-Z]$/.test(tokens[i])) {
          cmd = tokens[i++];
          if (cmd === 'Z' || cmd === 'z') continue;
        }
        const n = () => parseFloat(tokens[i++] || '0');
        if (cmd === 'M' || cmd === 'L' || cmd === 'T') {
          cx = n(); cy = n(); track(cx, cy);
        } else if (cmd === 'm' || cmd === 'l' || cmd === 't') {
          cx += n(); cy += n(); track(cx, cy);
        } else if (cmd === 'H') {
          cx = n(); track(cx, cy);
        } else if (cmd === 'h') {
          cx += n(); track(cx, cy);
        } else if (cmd === 'V') {
          cy = n(); track(cx, cy);
        } else if (cmd === 'v') {
          cy += n(); track(cx, cy);
        } else if (cmd === 'Q' || cmd === 'S') {
          track(n(), n()); cx = n(); cy = n(); track(cx, cy);
        } else if (cmd === 'q' || cmd === 's') {
          track(cx + n(), cy + n()); cx += n(); cy += n(); track(cx, cy);
        } else if (cmd === 'C') {
          track(n(), n()); track(n(), n()); cx = n(); cy = n(); track(cx, cy);
        } else if (cmd === 'c') {
          track(cx + n(), cy + n()); track(cx + n(), cy + n()); cx += n(); cy += n(); track(cx, cy);
        } else if (cmd === 'A' || cmd === 'a') {
          n(); n(); n(); n(); n();
          const x = n(), y = n();
          if (cmd === 'A') { cx = x; cy = y; } else { cx += x; cy += y; }
          track(cx, cy);
        } else {
          i++;
        }
      }
      if (minX < Infinity) {
        box = { minX, minY, maxX, maxY };
      }
      break;
    }
    case 'g': {
      for (const ch of node.children || []) {
        box = mergeBBox(box, estimateNodeBBox(ch));
      }
      break;
    }
    default:
      break;
  }
  return applySimpleTranslateToBBox(box, a.transform);
}

// ============================================================================
// Exact keyframe evaluators matching src/index.css .sf-ab-* classes (seamless loop!)
// ============================================================================

interface AnimState {
  tx?: number;
  ty?: number;
  sx?: number;
  sy?: number;
  rot?: number;
  opacityMult?: number;
  strokeDashoffset?: number;
  origin?: 'center' | 'bottom' | 'bottom-left';
}

function easeWave(p: number): number {
  return 0.5 - 0.5 * Math.cos(2 * Math.PI * p); // smooth 0 -> 1 -> 0
}

function evalAnimClass(classes: Set<string>, phase: number): AnimState | null {
  let delay = 0;
  if (classes.has('sf-ab-delay-1')) delay = 0.16;
  else if (classes.has('sf-ab-delay-2')) delay = 0.32;
  else if (classes.has('sf-ab-delay-3')) delay = 0.48;
  else if (classes.has('sf-ab-delay-4')) delay = 0.64;

  const p = (phase + delay) % 1;
  const w = easeWave(p);
  const s = Math.sin(2 * Math.PI * p);

  if (classes.has('sf-ab-dash-flow')) {
    return { strokeDashoffset: 26 * (1 - p) };
  }
  if (classes.has('sf-ab-near-pulse')) {
    return { sx: 1 + 0.08 * w, sy: 1 + 0.08 * w, opacityMult: 0.72 + 0.38 * w, origin: 'center' };
  }
  if (classes.has('sf-ab-far-bob')) {
    return { ty: -4.5 * w, origin: 'center' };
  }
  if (classes.has('sf-ab-pin-ring')) {
    const scale = 0.8 + 0.52 * p;
    return { sx: scale, sy: scale, opacityMult: Math.max(0.05, 1 - p * 0.92), origin: 'center' };
  }
  if (classes.has('sf-ab-story-ring')) {
    const scale = 0.86 + 0.34 * p;
    return { sx: scale, sy: scale, opacityMult: Math.max(0.04, 1 - p * 0.95), origin: 'center' };
  }
  if (classes.has('sf-ab-story-glow')) {
    return { sx: 0.95 + 0.11 * w, sy: 0.95 + 0.11 * w, opacityMult: 0.62 + 0.52 * w, origin: 'center' };
  }
  if (classes.has('sf-ab-story-dot-1')) {
    const bounce = Math.max(0, Math.sin(2 * Math.PI * phase));
    return { ty: -5 * bounce, opacityMult: 0.55 + 0.45 * bounce, origin: 'center' };
  }
  if (classes.has('sf-ab-story-dot-2')) {
    const bounce = Math.max(0, Math.sin(2 * Math.PI * ((phase + 0.82) % 1)));
    return { ty: -5 * bounce, opacityMult: 0.55 + 0.45 * bounce, origin: 'center' };
  }
  if (classes.has('sf-ab-story-dot-3')) {
    const bounce = Math.max(0, Math.sin(2 * Math.PI * ((phase + 0.64) % 1)));
    return { ty: -5 * bounce, opacityMult: 0.55 + 0.45 * bounce, origin: 'center' };
  }
  if (classes.has('sf-ab-badge-pop')) {
    return { sx: 1 + 0.1 * w, sy: 1 + 0.1 * w, origin: 'center' };
  }
  if (classes.has('sf-ab-empty-shimmer')) {
    return { opacityMult: 0.55 + 0.45 * w };
  }
  if (classes.has('sf-ab-mag-scan')) {
    return { tx: -7 * s, ty: -4 * Math.sin(4 * Math.PI * p), rot: -5 * s, origin: 'center' };
  }
  if (classes.has('sf-ab-arrow-right')) {
    return { tx: 7 * w, origin: 'center' };
  }
  if (classes.has('sf-ab-arrow-left')) {
    return { tx: -7 * w, origin: 'center' };
  }
  if (classes.has('sf-ab-arrow-up')) {
    return { ty: 2 - 9 * w, origin: 'center' };
  }
  if (classes.has('sf-ab-arrow-down')) {
    return { ty: -6 + 10 * w, origin: 'center' };
  }
  if (classes.has('sf-ab-run-stride')) {
    return { tx: -5 + 10 * w, opacityMult: 0.58 + 0.42 * w };
  }
  if (classes.has('sf-ab-write-pen')) {
    return { tx: 4.5 * s, ty: -2.5 * Math.cos(2 * Math.PI * p), rot: 5 * s, origin: 'bottom-left' };
  }
  if (classes.has('sf-ab-read-book')) {
    return { ty: -4 * w, sx: 1 + 0.05 * w, sy: 1 + 0.05 * w, origin: 'center' };
  }
  if (classes.has('sf-ab-drink-tilt')) {
    return { rot: -12 * w, ty: -3.5 * w, origin: 'bottom' };
  }
  if (classes.has('sf-ab-ball-bounce')) {
    const bounce = Math.abs(Math.sin(Math.PI * p));
    return { ty: 2 - 12 * bounce, sy: bounce < 0.15 ? 0.92 : 1.03, origin: 'bottom' };
  }
  if (classes.has('sf-ab-every-pop')) {
    return { sx: 1 + 0.11 * w, sy: 1 + 0.11 * w, opacityMult: 0.85 + 0.15 * w, origin: 'center' };
  }
  if (classes.has('sf-ab-bubble-pop')) {
    return { ty: -4 * w, sx: 1 + 0.07 * w, sy: 1 + 0.07 * w, origin: 'bottom' };
  }
  if (classes.has('sf-ab-point-nudge')) {
    return { tx: 4 * w, ty: -2.5 * w, origin: 'bottom-left' };
  }
  if (classes.has('sf-ab-speaker-bob')) {
    return { ty: -3.5 * w, sx: 1 + 0.015 * w, sy: 1 + 0.015 * w, origin: 'bottom' };
  }
  if (classes.has('sf-ab-act-walk-right')) {
    return { tx: 6 * s, ty: -4.5 * Math.abs(s), rot: 3.5 * s, origin: 'bottom' };
  }
  if (classes.has('sf-ab-act-walk-left')) {
    return { tx: -6 * s, ty: -4.5 * Math.abs(s), rot: -3.5 * s, origin: 'bottom' };
  }
  if (classes.has('sf-ab-act-run')) {
    return { tx: 6.5 * w, ty: -6.5 * w, rot: 6 + 6 * w, origin: 'bottom' };
  }
  if (classes.has('sf-ab-act-stand')) {
    return { ty: 7 - 13 * w, origin: 'bottom' };
  }
  if (classes.has('sf-ab-act-sit')) {
    return { ty: 7.5 * w, origin: 'bottom' };
  }
  if (classes.has('sf-ab-act-play')) {
    const bounce = Math.abs(Math.sin(Math.PI * p));
    return { ty: -9 * bounce, sx: 1 + 0.03 * bounce, sy: 1 + 0.03 * bounce, origin: 'bottom' };
  }
  if (classes.has('sf-ab-act-nod')) {
    return { rot: 4.5 * w, ty: 2.5 * w, origin: 'bottom' };
  }
  if (classes.has('sf-ab-act-eat')) {
    return { ty: -3 * w, sx: 1 + 0.03 * w, sy: 1 + 0.03 * w, origin: 'bottom' };
  }
  return null;
}

function applyAnimationAtPhase(nodes: SvgNode[], phase: number, insideDefs = false): number {
  let count = 0;
  for (const node of nodes) {
    if (node.type !== 'el' || !node.attrs) continue;
    const isDefs = insideDefs || node.tag === 'defs' || node.tag === 'filter';
    if (isDefs) continue;

    const clsStr = node.attrs.class || '';
    if (clsStr.includes('sf-ab-')) {
      const classes = new Set(clsStr.split(/\s+/).filter(Boolean));
      const anim = evalAnimClass(classes, phase);
      if (anim) {
        count++;
        if (anim.strokeDashoffset !== undefined) {
          node.attrs['stroke-dashoffset'] = anim.strokeDashoffset.toFixed(2);
        }
        if (anim.opacityMult !== undefined) {
          const baseOp = parseFloat(node.attrs.opacity ?? '1');
          node.attrs.opacity = Math.max(0, Math.min(1, baseOp * anim.opacityMult)).toFixed(3);
        }
        const hasXform =
          (anim.tx ?? 0) !== 0 ||
          (anim.ty ?? 0) !== 0 ||
          (anim.sx ?? 1) !== 1 ||
          (anim.sy ?? 1) !== 1 ||
          (anim.rot ?? 0) !== 0;
        if (hasXform) {
          const box = estimateNodeBBox(node);
          let px = 0;
          let py = 0;
          if (box) {
            if (anim.origin === 'bottom') {
              px = (box.minX + box.maxX) / 2;
              py = box.maxY;
            } else if (anim.origin === 'bottom-left') {
              px = box.minX;
              py = box.maxY;
            } else {
              px = (box.minX + box.maxX) / 2;
              py = (box.minY + box.maxY) / 2;
            }
          }
          const parts: string[] = [];
          if ((anim.tx ?? 0) !== 0 || (anim.ty ?? 0) !== 0) {
            parts.push(`translate(${(anim.tx ?? 0).toFixed(2)} ${(anim.ty ?? 0).toFixed(2)})`);
          }
          const needPivot = (anim.sx ?? 1) !== 1 || (anim.sy ?? 1) !== 1 || (anim.rot ?? 0) !== 0;
          if (needPivot) {
            parts.push(`translate(${px.toFixed(2)} ${py.toFixed(2)})`);
            if ((anim.rot ?? 0) !== 0) parts.push(`rotate(${(anim.rot ?? 0).toFixed(2)})`);
            if ((anim.sx ?? 1) !== 1 || (anim.sy ?? 1) !== 1) {
              parts.push(`scale(${(anim.sx ?? 1).toFixed(3)} ${(anim.sy ?? 1).toFixed(3)})`);
            }
            parts.push(`translate(${(-px).toFixed(2)} ${(-py).toFixed(2)})`);
          }
          const existing = node.attrs.transform ? ` ${node.attrs.transform}` : '';
          node.attrs.transform = `${parts.join(' ')}${existing}`.trim();
        }
        // Clean class attribute so resvg stays spotless
        delete node.attrs.class;
      }
    }

    if (node.children && node.children.length > 0) {
      count += applyAnimationAtPhase(node.children, phase, false);
    }
  }
  return count;
}

// ============================================================================
// Ensure root SVG is standalone & properly sized for resvg
// ============================================================================

function normalizeRootSvg(rawSvg: string, width: number, height: number): string {
  let svg = rawSvg.trim();
  if (!svg.includes('xmlns="http://www.w3.org/2000/svg"')) {
    svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  // Strip any role/aria/class on root <svg> and inject explicit width/height
  svg = svg.replace(/<svg\b([^>]*)>/, (_m, attrs) => {
    const cleaned = attrs
      .replace(/\s(width|height|class)="[^"]*"/g, '');
    return `<svg${cleaned} width="${width}" height="${height}">`;
  });
  return svg;
}

// ============================================================================
// Encode raw RGBA frames -> genuine animated WebP via ffmpeg libwebp_anim
// ============================================================================

function encodeAnimatedWebp(
  frames: Buffer[],
  width: number,
  height: number,
  fps: number,
  quality: number,
  outPath: string,
  preset: 'picture' | 'drawing' = 'drawing',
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
      '-preset', preset,
      '-loop', '0',
      '-an',
      tmpPath,
    ];
    const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
    let errText = '';
    ff.stderr.on('data', (d) => { errText += d.toString(); });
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
    for (const f of frames) {
      ff.stdin.write(f);
    }
    ff.stdin.end();
  });
}

function decodeImageToRgba(srcPath: string, width: number, height: number): Promise<Buffer> {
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
    ff.stderr.on('data', (d) => { errText += d.toString(); });
    ff.on('error', reject);
    ff.on('close', (code) => {
      if (code === 0) resolve(Buffer.concat(chunks));
      else reject(new Error(`decode failed for ${srcPath}: ${errText}`));
    });
  });
}

function isAlreadyAnimatedWebp(filePath: string): boolean {
  try {
    if (!fs.existsSync(filePath)) return false;
    const buf = fs.readFileSync(filePath);
    if (buf.length < 120) return false;
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP' &&
      buf.includes(Buffer.from('ANIM')) &&
      buf.includes(Buffer.from('ANMF'))
    );
  } catch {
    return false;
  }
}

// ============================================================================
// Alpha composite RGBA overlay onto RGBA background (with optional subtle zoom/pan)
// ============================================================================

function compositeFrame(
  bg: Buffer,
  overlay: Buffer | null,
  width: number,
  height: number,
  zoom: number,
  panX: number,
  panY: number,
): Buffer {
  const out = Buffer.allocUnsafe(width * height * 4);
  const invZ = 1 / zoom;
  const cx = width / 2;
  const cy = height / 2;

  for (let y = 0; y < height; y++) {
    const sy = Math.min(height - 1, Math.max(0, Math.round((y - cy) * invZ + cy + panY)));
    const rowOff = y * width * 4;
    const srcRowOff = sy * width * 4;
    for (let x = 0; x < width; x++) {
      const sx = Math.min(width - 1, Math.max(0, Math.round((x - cx) * invZ + cx + panX)));
      const di = rowOff + x * 4;
      const si = srcRowOff + sx * 4;

      let r = bg[si];
      let g = bg[si + 1];
      let b = bg[si + 2];

      if (overlay) {
        const oa = overlay[di + 3];
        if (oa === 255) {
          r = overlay[di];
          g = overlay[di + 1];
          b = overlay[di + 2];
        } else if (oa > 0) {
          const a = oa / 255;
          const inv = 1 - a;
          r = Math.round(overlay[di] * a + r * inv);
          g = Math.round(overlay[di + 1] * a + g * inv);
          b = Math.round(overlay[di + 2] * a + b * inv);
        }
      }
      out[di] = r;
      out[di + 1] = g;
      out[di + 2] = b;
      out[di + 3] = 255;
    }
  }
  return out;
}

// ============================================================================
// Render SVG string -> RGBA Buffer via resvg
// ============================================================================

const resvgOpts = {
  fitTo: { mode: 'original' as const },
  font: { loadSystemFonts: true },
};

function renderSvgToRgba(svgStr: string, width: number, height: number): Buffer {
  const resvg = new Resvg(svgStr, {
    ...resvgOpts,
    fitTo: { mode: 'width', value: width },
  });
  const rendered = resvg.render();
  const px = Buffer.from(rendered.pixels);
  if (rendered.width === width && rendered.height === height) {
    return px;
  }
  // Safe fallback if aspect differs by 1px
  const out = Buffer.alloc(width * height * 4, 255);
  const copyW = Math.min(width, rendered.width);
  const copyH = Math.min(height, rendered.height);
  for (let y = 0; y < copyH; y++) {
    px.copy(out, y * width * 4, y * rendered.width * 4, y * rendered.width * 4 + copyW * 4);
  }
  return out;
}

// ============================================================================
// Bespoke animated overlays for existing Lesson 1.1 & Lesson 1.2 WebPs
// ============================================================================

interface BespokeSpec {
  src: string;
  out: string;
  w: number;
  h: number;
  kind: 'dialogue-ask-male' | 'dialogue-ask-female' | 'self-intro' | 'distant' | 'ganesha-svg';
  fx?: number;
  fy?: number;
  tx?: number;
  ty?: number;
  r?: number;
}

function buildBespokeOverlaySvg(spec: BespokeSpec, phase: number): string {
  const w = easeWave(phase);
  const s = Math.sin(2 * Math.PI * phase);
  const ringScale = (0.86 + 0.28 * phase).toFixed(3);
  const ringOp = Math.max(0.04, 0.85 * (1 - phase)).toFixed(3);
  const glowOp = (0.14 + 0.22 * w).toFixed(3);
  const dashOff = (26 * (1 - phase)).toFixed(2);
  const bubbleY = (-6 * w).toFixed(2);
  const bubbleS = (0.97 + 0.07 * w).toFixed(3);

  if (spec.kind === 'self-intro') {
    const dot = (offset: number) => (-6 * Math.max(0, Math.sin(2 * Math.PI * ((phase + offset) % 1)))).toFixed(2);
    const tx = spec.tx ?? 760;
    const ty = spec.ty ?? 108;
    const hx = spec.fx ?? 650;
    const hy = spec.fy ?? 312;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="${spec.w}" height="${spec.h}">
      <g transform="translate(${hx} ${hy}) scale(${ringScale}) translate(${-hx} ${-hy})">
        <circle cx="${hx}" cy="${hy}" r="42" fill="none" stroke="#F59E0B" stroke-width="6" opacity="${ringOp}"/>
      </g>
      <circle cx="${hx}" cy="${hy}" r="28" fill="#FEF08A" opacity="${glowOp}"/>
      <g transform="translate(${tx} ${(ty + Number(bubbleY)).toFixed(2)}) scale(${bubbleS})">
        <path d="M-64,-34 h128 a22,22 0 0 1 22,22 v24 a22,22 0 0 1 -22,22 h-68 l-18,22 l-4,-22 h-38 a22,22 0 0 1 -22,-22 v-24 a22,22 0 0 1 22,-22 z"
              fill="#FFFDF6" stroke="#D97706" stroke-width="6" stroke-linejoin="round"/>
        <circle cx="-24" cy="${dot(0)}" r="9" fill="#D97706"/>
        <circle cx="0" cy="${dot(0.82)}" r="9" fill="#D97706"/>
        <circle cx="24" cy="${dot(0.64)}" r="9" fill="#D97706"/>
      </g>
    </svg>`;
  }

  if (spec.kind === 'dialogue-ask-male' || spec.kind === 'dialogue-ask-female') {
    const isFem = spec.kind === 'dialogue-ask-female';
    const accent = isFem ? '#DB2777' : '#0284C7';
    const soft = isFem ? '#FBCFE8' : '#BAE6FD';
    const cx = spec.tx ?? (isFem ? 635 : 640);
    const cy = spec.ty ?? 240;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="${spec.w}" height="${spec.h}">
      <g transform="translate(${cx} ${cy}) scale(${ringScale}) translate(${-cx} ${-cy})">
        <circle cx="${cx}" cy="${cy}" r="102" fill="none" stroke="${accent}" stroke-width="6.5" opacity="${ringOp}"/>
      </g>
      <circle cx="${cx}" cy="${cy}" r="92" fill="${soft}" opacity="${glowOp}"/>
      <path d="M 358 106 Q 485 52 590 124" fill="none" stroke="#FFFFFF" stroke-width="13" stroke-linecap="round" opacity="0.82"/>
      <path d="M 358 106 Q 485 52 590 124" fill="none" stroke="${accent}" stroke-width="7" stroke-linecap="round" stroke-dasharray="14 12" stroke-dashoffset="${dashOff}"/>
      <polygon points="604,132 578,134 590,111" fill="${accent}" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
      <g transform="translate(284 ${(102 + Number(bubbleY)).toFixed(2)}) scale(${bubbleS})">
        <path d="M-56,-40 h112 a24,24 0 0 1 24,24 v26 a24,24 0 0 1 -24,24 h-28 l20,24 l-36,-24 h-68 a24,24 0 0 1 -24,-24 v-26 a24,24 0 0 1 24,-24 z"
              fill="#FFFDF8" stroke="${accent}" stroke-width="6" stroke-linejoin="round"/>
        <text x="0" y="16" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="900" font-size="52" fill="${accent}">?</text>
      </g>
    </svg>`;
  }

  // distant pointing overlay (Lesson 1.2 Q1-Q6)
  const fx = spec.fx ?? 400;
  const fy = spec.fy ?? 220;
  const tx = spec.tx ?? 755;
  const ty = spec.ty ?? 228;
  const r = spec.r ?? 92;
  const arcEndX = tx - r * 0.88;
  const arcEndY = ty - r * 0.28;
  const arcMidX = (fx + arcEndX) / 2;
  const arcMidY = Math.min(fy, arcEndY) - 68;
  const ang = Math.atan2(arcEndY - arcMidY, arcEndX - arcMidX);
  const hl = 22;
  const tipX = (arcEndX + Math.cos(ang) * 8).toFixed(1);
  const tipY = (arcEndY + Math.sin(ang) * 8).toFixed(1);
  const lx = (arcEndX - Math.cos(ang - 0.55) * hl).toFixed(1);
  const ly = (arcEndY - Math.sin(ang - 0.55) * hl).toFixed(1);
  const rx = (arcEndX - Math.cos(ang + 0.55) * hl).toFixed(1);
  const ry = (arcEndY - Math.sin(ang + 0.55) * hl).toFixed(1);
  const bx = Math.min(885, Math.max(80, tx));
  const by = Math.max(66, ty - r - 36);
  const dotR = (12 + 4 * Math.abs(s)).toFixed(1);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="${spec.w}" height="${spec.h}">
    <g transform="translate(${tx} ${ty}) scale(${ringScale}) translate(${-tx} ${-ty})">
      <circle cx="${tx}" cy="${ty}" r="${r}" fill="none" stroke="#0284C7" stroke-width="6.5" opacity="${ringOp}"/>
    </g>
    <circle cx="${tx}" cy="${ty}" r="${r - 12}" fill="#BAE6FD" opacity="${glowOp}"/>
    <path d="M ${fx} ${fy} Q ${arcMidX} ${arcMidY} ${arcEndX} ${arcEndY}" fill="none" stroke="#FFFFFF" stroke-width="13" stroke-linecap="round" opacity="0.82"/>
    <path d="M ${fx} ${fy} Q ${arcMidX} ${arcMidY} ${arcEndX} ${arcEndY}" fill="none" stroke="#0284C7" stroke-width="7" stroke-linecap="round" stroke-dasharray="14 12" stroke-dashoffset="${dashOff}"/>
    <polygon points="${tipX},${tipY} ${lx},${ly} ${rx},${ry}" fill="#0284C7" stroke="#FFFFFF" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="${fx}" cy="${fy}" r="${dotR}" fill="#FFFFFF" opacity="0.72"/>
    <circle cx="${fx}" cy="${fy}" r="7.5" fill="#0284C7"/>
    <g transform="translate(${bx} ${(by + Number(bubbleY)).toFixed(2)}) scale(${bubbleS})">
      <path d="M-48,-36 h96 a22,22 0 0 1 22,22 v22 a22,22 0 0 1 -22,22 h-34 l-14,18 l-14,-18 h-34 a22,22 0 0 1 -22,-22 v-22 a22,22 0 0 1 22,-22 z"
            fill="#FFFDF8" stroke="#0284C7" stroke-width="6" stroke-linejoin="round"/>
      <text x="0" y="15" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="900" font-size="48" fill="#0284C7">?</text>
    </g>
  </svg>`;
}

const BESPOKE_SPECS: BespokeSpec[] = [
  // Lesson 1.1 questions (640x360, 10 frames @ 7fps)
  { src: 'public/assets/abhyasa-l1/q1-girl-asks-boy.webp', out: 'public/assets/abhyasa-l1/q1-girl-asks-boy.webp', w: 640, h: 360, kind: 'dialogue-ask-male' },
  { src: 'public/assets/abhyasa-l1/q2-rama-intro-self.webp', out: 'public/assets/abhyasa-l1/q2-rama-intro-self.webp', w: 640, h: 360, kind: 'self-intro' },
  { src: 'public/assets/abhyasa-l1/q3-boy-asks-girl.webp', out: 'public/assets/abhyasa-l1/q3-boy-asks-girl.webp', w: 640, h: 360, kind: 'dialogue-ask-female' },
  { src: 'public/assets/abhyasa-l1/q4-sita-intro-self.webp', out: 'public/assets/abhyasa-l1/q4-sita-intro-self.webp', w: 640, h: 360, kind: 'self-intro' },
  { src: 'public/assets/abhyasa-l1/q5-boy-asks-friend.webp', out: 'public/assets/abhyasa-l1/q5-boy-asks-friend.webp', w: 640, h: 360, kind: 'dialogue-ask-male' },
  { src: 'public/assets/abhyasa-l1/q6-girl-asks-friend.webp', out: 'public/assets/abhyasa-l1/q6-girl-asks-friend.webp', w: 640, h: 360, kind: 'dialogue-ask-female' },
  // Lesson 1.1 options (480x270, 10 frames @ 7fps — uniform self-intro pulse across all 7!)
  { src: 'public/assets/abhyasa-l1/opt-krishna.webp', out: 'public/assets/abhyasa-l1/opt-krishna.webp', w: 480, h: 270, kind: 'self-intro' },
  { src: 'public/assets/abhyasa-l1/opt-arjuna.webp', out: 'public/assets/abhyasa-l1/opt-arjuna.webp', w: 480, h: 270, kind: 'self-intro' },
  { src: 'public/assets/abhyasa-l1/opt-gita.webp', out: 'public/assets/abhyasa-l1/opt-gita.webp', w: 480, h: 270, kind: 'self-intro' },
  { src: 'public/assets/abhyasa-l1/opt-mohana.webp', out: 'public/assets/abhyasa-l1/opt-mohana.webp', w: 480, h: 270, kind: 'self-intro' },
  { src: 'public/assets/abhyasa-l1/opt-radha.webp', out: 'public/assets/abhyasa-l1/opt-radha.webp', w: 480, h: 270, kind: 'self-intro' },
  { src: 'public/assets/abhyasa-l1/opt-mira.webp', out: 'public/assets/abhyasa-l1/opt-mira.webp', w: 480, h: 270, kind: 'self-intro' },
  { src: 'src/assets/images/opt_ganesha_boy_intro_1798597549284.jpg', out: 'public/assets/abhyasa-l1/opt-ganesha.webp', w: 480, h: 270, kind: 'self-intro', fx: 616, fy: 276, tx: 808, ty: 88 },
  // Lesson 1.2 Q1-Q6 (640x360, 10 frames @ 7fps)
  { src: 'public/assets/abhyasa-l2/q1-balakah.webp', out: 'public/assets/abhyasa-l2/q1-balakah.webp', w: 640, h: 360, kind: 'distant', fx: 405, fy: 198, tx: 740, ty: 232, r: 94 },
  { src: 'public/assets/abhyasa-l2/q2-vaidyah.webp', out: 'public/assets/abhyasa-l2/q2-vaidyah.webp', w: 640, h: 360, kind: 'distant', fx: 440, fy: 200, tx: 742, ty: 238, r: 94 },
  { src: 'public/assets/abhyasa-l2/q3-arakshakah.webp', out: 'public/assets/abhyasa-l2/q3-arakshakah.webp', w: 640, h: 360, kind: 'distant', fx: 398, fy: 226, tx: 816, ty: 250, r: 90 },
  { src: 'public/assets/abhyasa-l2/q4-shikshakah.webp', out: 'public/assets/abhyasa-l2/q4-shikshakah.webp', w: 640, h: 360, kind: 'distant', fx: 378, fy: 240, tx: 726, ty: 206, r: 92 },
  { src: 'public/assets/abhyasa-l2/q5-krishakah.webp', out: 'public/assets/abhyasa-l2/q5-krishakah.webp', w: 640, h: 360, kind: 'distant', fx: 360, fy: 228, tx: 826, ty: 208, r: 88 },
  { src: 'public/assets/abhyasa-l2/q6-gayakah.webp', out: 'public/assets/abhyasa-l2/q6-gayakah.webp', w: 640, h: 360, kind: 'distant', fx: 395, fy: 248, tx: 772, ty: 220, r: 92 },
];

async function buildBespoke(spec: BespokeSpec, force: boolean): Promise<void> {
  if (!force && isAlreadyAnimatedWebp(spec.out)) {
    return;
  }
  const numFrames = 10;
  const fps = 7;
  let bgRgba: Buffer;
  if (spec.kind === 'ganesha-svg') {
    const rawSvg = normalizeRootSvg(fs.readFileSync(spec.src, 'utf8'), spec.w, spec.h);
    bgRgba = renderSvgToRgba(rawSvg, spec.w, spec.h);
  } else {
    bgRgba = await decodeImageToRgba(spec.src, spec.w, spec.h);
  }
  const overlaySpec: BespokeSpec =
    spec.kind === 'ganesha-svg'
      ? { ...spec, kind: 'self-intro', fx: 650, fy: 312, tx: 760, ty: 108 }
      : spec;

  const frames: Buffer[] = [];
  for (let i = 0; i < numFrames; i++) {
    const phase = i / numFrames;
    const overlaySvg = buildBespokeOverlaySvg(overlaySpec, phase);
    const overlayRgba = renderSvgToRgba(overlaySvg, spec.w, spec.h);
    frames.push(compositeFrame(bgRgba, overlayRgba, spec.w, spec.h, 1, 0, 0));
  }
  await encodeAnimatedWebp(frames, spec.w, spec.h, fps, spec.w >= 640 ? 64 : 58, spec.out);
}

// ============================================================================
// Render any AbhyasaVisualScene -> genuine multi-frame animated WebP
// ============================================================================

function ensureFallbackMotion(nodes: SvgNode[], phase: number, isPortrait: boolean): void {
  const w = easeWave(phase);
  // Find root <svg>
  const rootSvg = nodes.find((n) => n.type === 'el' && n.tag === 'svg');
  if (!rootSvg || !rootSvg.children) return;
  const target = rootSvg.children.find((c) => c.type === 'el' && c.tag === 'g');
  if (!target || !target.children) return;

  // Gently pulse pedestal glow circle (first white circle) and breathe the main subject
  for (const ch of target.children) {
    if (ch.type === 'el' && ch.tag === 'circle' && (ch.attrs?.fill || '').toUpperCase() === '#FFFFFF') {
      const r0 = parseFloat(ch.attrs?.r || '80');
      const baseOp = parseFloat(ch.attrs?.opacity || '0.75');
      ch.attrs!.r = (r0 + (isPortrait ? 4.5 : 3.5) * w).toFixed(2);
      ch.attrs!.opacity = Math.max(0.25, Math.min(0.95, baseOp - 0.14 + 0.2 * w)).toFixed(3);
    } else if (ch.type === 'el' && ch.tag === 'g' && !ch.attrs?.class) {
      const ty = (-4 * w).toFixed(2);
      const sc = (1 + 0.022 * w).toFixed(3);
      const existing = ch.attrs?.transform ? ` ${ch.attrs.transform}` : '';
      ch.attrs = {
        ...ch.attrs,
        transform: `translate(200 ${132 + Number(ty)}) scale(${sc}) translate(-200 -132)${existing}`,
      };
    }
  }
}

async function buildSceneWebp(
  role: 'q' | 'o',
  media: AbhyasaMediaRef,
  outPath: string,
  force: boolean,
): Promise<void> {
  if (!force && isAlreadyAnimatedWebp(outPath)) {
    return;
  }
  const width = role === 'q' ? 360 : 240;
  const height = role === 'q' ? 216 : 144;
  const numFrames = 6;
  const fps = 5;
  const quality = role === 'q' ? 42 : 38;

  // Render static JSX SVG cleanly once per scene
  const cleanMedia: AbhyasaMediaRef = {
    ...media,
    type: 'illustration',
    url: undefined,
    animatedClip: true,
  };
  const rawHtml = renderToStaticMarkup(
    React.createElement(AbhyasaVisualScene, {
      media: cleanMedia,
      compact: role === 'o',
    }),
  );
  const normalizedSvg = normalizeRootSvg(rawHtml, width, height);

  const frames: Buffer[] = [];
  for (let i = 0; i < numFrames; i++) {
    const phase = i / numFrames;
    const ast = parseSvg(normalizedSvg);
    const animHits = applyAnimationAtPhase(ast, phase);
    if (animHits === 0) {
      ensureFallbackMotion(ast, phase, media.spatialMode === 'portrait');
    }
    const frameSvg = serializeSvg(ast);
    frames.push(renderSvgToRgba(frameSvg, width, height));
  }
  await encodeAnimatedWebp(frames, width, height, fps, quality, outPath);
}

// ============================================================================
// Main runner (supports --bespoke-only, --scenes-only, --smoke, --force)
// ============================================================================

async function runPool<T>(items: T[], concurrency: number, worker: (item: T, idx: number) => Promise<void>) {
  let nextIdx = 0;
  const runners = Array.from({ length: concurrency }, async () => {
    while (true) {
      const idx = nextIdx++;
      if (idx >= items.length) break;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const force = args.has('--force');
  const smoke = args.has('--smoke');
  const bespokeOnly = args.has('--bespoke-only');
  const scenesOnly = args.has('--scenes-only');

  const exercises = createSeedAbhyasaExercises();
  const bespokeUrlSet = new Set([
    '/assets/abhyasa-l1/q1-girl-asks-boy.webp',
    '/assets/abhyasa-l1/q2-rama-intro-self.webp',
    '/assets/abhyasa-l1/q3-boy-asks-girl.webp',
    '/assets/abhyasa-l1/q4-sita-intro-self.webp',
    '/assets/abhyasa-l1/q5-boy-asks-friend.webp',
    '/assets/abhyasa-l1/q6-girl-asks-friend.webp',
    '/assets/abhyasa-l1/opt-krishna.webp',
    '/assets/abhyasa-l1/opt-arjuna.webp',
    '/assets/abhyasa-l1/opt-gita.webp',
    '/assets/abhyasa-l1/opt-mohana.webp',
    '/assets/abhyasa-l1/opt-radha.webp',
    '/assets/abhyasa-l1/opt-mira.webp',
    '/assets/abhyasa-l1/opt-ganesha.svg',
    '/assets/abhyasa-l1/opt-ganesha.webp',
    '/assets/abhyasa-l2/q1-balakah.webp',
    '/assets/abhyasa-l2/q2-vaidyah.webp',
    '/assets/abhyasa-l2/q3-arakshakah.webp',
    '/assets/abhyasa-l2/q4-shikshakah.webp',
    '/assets/abhyasa-l2/q5-krishakah.webp',
    '/assets/abhyasa-l2/q6-gayakah.webp',
  ]);

  if (smoke) {
    console.log('Running smoke test...');
    await buildBespoke(BESPOKE_SPECS[0], true);
    await buildBespoke(BESPOKE_SPECS.find((s) => s.kind === 'ganesha-svg')!, true);
    const l2q7 = exercises[1].questions[6];
    await buildSceneWebp('q', l2q7.questionMedia, 'public/assets/abhyasa-anim/_smoke-q.webp', true);
    await buildSceneWebp('o', l2q7.options[0].media, 'public/assets/abhyasa-anim/_smoke-o.webp', true);
    console.log('Smoke test finished!');
    return;
  }

  // 1. Upgrade all 19 bespoke L1 & L2 WebPs (including opt-ganesha.svg -> .webp)
  if (!scenesOnly) {
    const t0 = Date.now();
    console.log(`[1/2] Animating ${BESPOKE_SPECS.length} bespoke L1/L2 assets...`);
    await runPool(BESPOKE_SPECS, 2, async (spec, i) => {
      await buildBespoke(spec, force);
      console.log(`  [${i + 1}/${BESPOKE_SPECS.length}] ${spec.out}`);
    });
    console.log(`Bespoke done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    if (bespokeOnly) return;
  }

  // 2. Collect ALL unique question & option scene signatures across all 24 lessons
  const jobsMap = new Map<string, { sig: string; role: 'q' | 'o'; media: AbhyasaMediaRef; relUrl: string; outPath: string }>();
  const qManifest: Record<string, string> = {};
  const oManifest: Record<string, string> = {};

  for (const ex of exercises) {
    for (const q of ex.questions) {
      const existingUrl = q.questionMedia.url;
      if (existingUrl && bespokeUrlSet.has(existingUrl)) {
        const finalUrl = existingUrl.replace(/\.svg$/i, '.webp');
        qManifest[`${ex.id}::${q.id}`] = finalUrl;
      } else {
        const sig = computeVisualSignature('q', q.questionMedia);
        const id = hashKey(sig);
        const relUrl = `/assets/abhyasa-anim/q-${id}.webp`;
        qManifest[`${ex.id}::${q.id}`] = relUrl;
        if (!jobsMap.has(sig)) {
          jobsMap.set(sig, {
            sig,
            role: 'q',
            media: q.questionMedia,
            relUrl,
            outPath: path.join('public', relUrl.replace(/^\//, '')),
          });
        }
      }

      for (const opt of q.options) {
        const optUrl = opt.media.url;
        if (optUrl && bespokeUrlSet.has(optUrl)) {
          const finalUrl = optUrl.replace(/\.svg$/i, '.webp');
          oManifest[`${ex.id}::${q.id}::${opt.id}`] = finalUrl;
        } else {
          const sig = computeVisualSignature('o', opt.media);
          const id = hashKey(sig);
          const relUrl = `/assets/abhyasa-anim/o-${id}.webp`;
          oManifest[`${ex.id}::${q.id}::${opt.id}`] = relUrl;
          if (!jobsMap.has(sig)) {
            jobsMap.set(sig, {
              sig,
              role: 'o',
              media: opt.media,
              relUrl,
              outPath: path.join('public', relUrl.replace(/^\//, '')),
            });
          }
        }
      }
    }
  }

  const jobs = [...jobsMap.values()];
  const qJobs = jobs.filter((j) => j.role === 'q').length;
  const oJobs = jobs.filter((j) => j.role === 'o').length;

  const argv = process.argv.slice(2);
  const rangeIdx = argv.indexOf('--range');
  const rangeStart = rangeIdx >= 0 ? Math.max(0, Number(argv[rangeIdx + 1]) || 0) : 0;
  const rangeEnd = rangeIdx >= 0 ? Math.min(jobs.length, Number(argv[rangeIdx + 2]) || jobs.length) : jobs.length;
  const activeJobs = rangeIdx >= 0 ? jobs.slice(rangeStart, rangeEnd) : jobs;

  console.log(`[2/2] Generating ${activeJobs.length} unique animated WebPs (range ${rangeStart}..${rangeEnd} of ${jobs.length}: ${qJobs} Q + ${oJobs} O) for ${Object.keys(qManifest).length} Q slots & ${Object.keys(oManifest).length} O slots...`);

  const t1 = Date.now();
  let done = 0;
  await runPool(activeJobs, 2, async (job) => {
    await buildSceneWebp(job.role, job.media, job.outPath, force);
    done++;
    if (done % 50 === 0 || done === activeJobs.length) {
      const elapsed = (Date.now() - t1) / 1000;
      const rate = done / Math.max(0.1, elapsed);
      const eta = (activeJobs.length - done) / Math.max(0.1, rate);
      console.log(`  [${done}/${activeJobs.length}] ${elapsed.toFixed(0)}s elapsed, ~${eta.toFixed(0)}s remaining`);
    }
  });

  if (rangeIdx >= 0) {
    console.log(`Range ${rangeStart}..${rangeEnd} finished!`);
    return;
  }

  // Also ensure the 2 live disk-text-matched option WebPs exist in public/assets/abhyasa-anim/
  if (fs.existsSync('abhyasa-library/exercises.json')) {
    try {
      const diskExercises = JSON.parse(fs.readFileSync('abhyasa-library/exercises.json', 'utf8')) as typeof exercises;
      const diskFixes = [
        { exId: 'aham-bhavan-bhavati', qId: 't26-q-18', optId: 't26-q18-b', out: 'public/assets/abhyasa-anim/o-disk-krishakah-bhavan.webp' },
        { exId: 'aham-bhavan-bhavati', qId: 't26-q-20', optId: 't26-q20-b', out: 'public/assets/abhyasa-anim/o-disk-pachika-bhavati.webp' },
      ];
      for (const df of diskFixes) {
        if (!force && isAlreadyAnimatedWebp(df.out)) continue;
        const dex = diskExercises.find((e) => e.id === df.exId);
        const dq = dex?.questions.find((q) => q.id === df.qId);
        const dopt = dq?.options.find((o) => o.id === df.optId);
        if (dopt) {
          await buildSceneWebp('o', dopt.media, df.out, force);
          console.log(`  [disk-match] ${dopt.sentence} -> ${df.out}`);
        }
      }
    } catch (e) {
      console.warn('Could not check disk-match slots:', e);
    }
  }

  // 3. Emit shared/abhyasaAnimManifest.ts so seed data & server store map every single slot deterministically
  const manifestContent = `// AUTO-GENERATED by scripts/build-abhyasa-animated-webps.ts — DO NOT EDIT BY HAND.
// Maps every Abhyasa question (581) and option slot (2,324) to a genuine multi-frame animated WebP (.webp).

export const ABHYASA_ANIM_QUESTION_URLS: Record<string, string> = ${JSON.stringify(qManifest, null, 2)};

export const ABHYASA_ANIM_OPTION_URLS: Record<string, string> = ${JSON.stringify(oManifest, null, 2)};
`;
  fs.writeFileSync('shared/abhyasaAnimManifest.ts', manifestContent, 'utf8');
  console.log(`Wrote shared/abhyasaAnimManifest.ts (${(manifestContent.length / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
