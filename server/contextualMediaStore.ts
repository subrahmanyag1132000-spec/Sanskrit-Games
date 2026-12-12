import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ContextualAbhyasaBinding,
  ContextualAnimationAsset,
  ContextualAudioAsset,
  ContextualImageAsset,
  ContextualMediaKind,
  ContextualMediaManifestResponse,
  ContextualMediaOverride,
  ContextualVideoAsset,
  RecycleBinEntry,
} from '../shared/contextualMediaTypes.ts';
import { detectRecordingMagicBytes } from './devVoiceRecordingStore.ts';

const MAX_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB
const MAX_VIDEO_BYTES = 40 * 1024 * 1024; // 40 MB
const MAX_ANIMATION_BYTES = 2 * 1024 * 1024; // 2 MB max for lightweight vocabulary animations
const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

interface DetectedVisual {
  kind: 'image' | 'video';
  ext: string;
  mimeType: string;
}

export function detectVisualMagicBytes(buf: Buffer): DetectedVisual | null {
  if (buf.length < 16) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { kind: 'image', ext: 'png', mimeType: 'image/png' };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { kind: 'image', ext: 'jpg', mimeType: 'image/jpeg' };
  }

  // WEBP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { kind: 'image', ext: 'webp', mimeType: 'image/webp' };
  }

  // GIF87a / GIF89a
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
    return { kind: 'image', ext: 'gif', mimeType: 'image/gif' };
  }

  // MP4 / MOV: 'ftyp' at byte 4
  if (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
    return { kind: 'video', ext: 'mp4', mimeType: 'video/mp4' };
  }

  // WebM video: EBML header 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { kind: 'video', ext: 'webm', mimeType: 'video/webm' };
  }

  return null;
}

/**
 * Validates lightweight animation uploads (animated WebP, GIF, WebM, MP4, or safe static/CSS SVG).
 * Strictly rejects SVGs containing scripts, event handlers, javascript: URLs, or embedded objects.
 */
export function detectSafeAnimationAsset(
  buf: Buffer,
): { ext: string; mimeType: string } | null {
  if (buf.length < 16) return null;

  const visual = detectVisualMagicBytes(buf);
  if (visual && (visual.ext === 'webp' || visual.ext === 'gif' || visual.ext === 'webm' || visual.ext === 'mp4')) {
    return { ext: visual.ext, mimeType: visual.mimeType };
  }

  // Check UTF-8 SVG payload safely
  const head = buf.subarray(0, Math.min(buf.length, 512)).toString('utf8').trimStart();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) {
    const fullText = buf.toString('utf8');
    const unsafeSvgPattern =
      /<\s*(script|foreignObject|iframe|object|embed|applet)\b|\bon[a-z]+\s*=|javascript\s*:|xlink:href\s*=\s*["']\s*javascript:/i;
    if (unsafeSvgPattern.test(fullText)) {
      return null;
    }
    return { ext: 'svg', mimeType: 'image/svg+xml' };
  }

  return null;
}

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 56);
}

function decodeBase64Payload(raw: string): Buffer | null {
  const clean = raw.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  if (!clean || !/^[A-Za-z0-9+/=]+$/.test(clean)) return null;
  try {
    return Buffer.from(clean, 'base64');
  } catch {
    return null;
  }
}

interface PersistedContextualState {
  version: 1;
  overrides: Record<string, ContextualMediaOverride>;
  recycleBin: RecycleBinEntry[];
  updatedAt: string;
}

export class ContextualMediaStore {
  public readonly dataDir: string;
  public readonly stateFile: string;
  public readonly recycleDir: string;
  public readonly publicBaseDir: string;
  public readonly publicImagesDir: string;
  public readonly publicVideosDir: string;
  public readonly publicAnimationsDir: string;
  public readonly publicAudioDir: string;

  private state: PersistedContextualState;

  constructor(rootDir: string) {
    this.dataDir = path.resolve(rootDir, 'media-library');
    this.stateFile = path.join(this.dataDir, 'contextual-media.json');
    this.recycleDir = path.join(this.dataDir, 'recycle-bin-files');
    this.publicBaseDir = path.resolve(rootDir, 'public', 'media', 'contextual');
    this.publicImagesDir = path.join(this.publicBaseDir, 'images');
    this.publicVideosDir = path.join(this.publicBaseDir, 'videos');
    this.publicAnimationsDir = path.join(this.publicBaseDir, 'animations');
    this.publicAudioDir = path.join(this.publicBaseDir, 'audio');

    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.mkdirSync(this.recycleDir, { recursive: true });
    fs.mkdirSync(this.publicImagesDir, { recursive: true });
    fs.mkdirSync(this.publicVideosDir, { recursive: true });
    fs.mkdirSync(this.publicAnimationsDir, { recursive: true });
    fs.mkdirSync(this.publicAudioDir, { recursive: true });

    this.state = this.load();
  }

  private load(): PersistedContextualState {
    try {
      if (fs.existsSync(this.stateFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.stateFile, 'utf8')) as Partial<PersistedContextualState>;
        if (parsed && typeof parsed === 'object') {
          return {
            version: 1,
            overrides:
              parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
            recycleBin: Array.isArray(parsed.recycleBin) ? parsed.recycleBin : [],
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
          };
        }
      }
    } catch {
      // Fallback to clean state if unreadable
    }
    return {
      version: 1,
      overrides: {},
      recycleBin: [],
      updatedAt: new Date().toISOString(),
    };
  }

  private save(): void {
    this.state.updatedAt = new Date().toISOString();
    const tmp = `${this.stateFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmp, this.stateFile);
  }

  private getPublicDirForKind(kind: ContextualMediaKind): string {
    if (kind === 'image') return this.publicImagesDir;
    if (kind === 'video') return this.publicVideosDir;
    if (kind === 'animation') return this.publicAnimationsDir;
    return this.publicAudioDir;
  }

  private getPublicUrlForFile(kind: ContextualMediaKind, filename: string): string {
    const folder =
      kind === 'image'
        ? 'images'
        : kind === 'video'
          ? 'videos'
          : kind === 'animation'
            ? 'animations'
            : 'audio';
    return `/media/contextual/${folder}/${filename}`;
  }

  private resolveSafePath(baseDir: string, filename: string): string | null {
    if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) return null;
    const resolved = path.resolve(baseDir, filename);
    const prefix = baseDir.endsWith(path.sep) ? baseDir : `${baseDir}${path.sep}`;
    if (!resolved.startsWith(prefix)) return null;
    return resolved;
  }

  private writeBufferAtomic(targetPath: string, buf: Buffer): void {
    const tmp = `${targetPath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, targetPath);
  }

  private moveFileToRecycleDir(kind: ContextualMediaKind, filename: string): boolean {
    const src = this.resolveSafePath(this.getPublicDirForKind(kind), filename);
    const dst = this.resolveSafePath(this.recycleDir, filename);
    if (!src || !dst) return false;
    if (!fs.existsSync(src)) return fs.existsSync(dst);
    try {
      fs.renameSync(src, dst);
      return true;
    } catch {
      fs.copyFileSync(src, dst);
      fs.unlinkSync(src);
      return true;
    }
  }

  private moveFileFromRecycleDir(kind: ContextualMediaKind, filename: string): boolean {
    const src = this.resolveSafePath(this.recycleDir, filename);
    const dst = this.resolveSafePath(this.getPublicDirForKind(kind), filename);
    if (!src || !dst) return false;
    if (!fs.existsSync(src)) return fs.existsSync(dst);
    try {
      fs.renameSync(src, dst);
      return true;
    } catch {
      fs.copyFileSync(src, dst);
      fs.unlinkSync(src);
      return true;
    }
  }

  public getPublicManifest(): ContextualMediaManifestResponse {
    return {
      overrides: { ...this.state.overrides },
      updatedAt: this.state.updatedAt,
    };
  }

  public getItemOverride(itemKey: string): ContextualMediaOverride | null {
    return this.state.overrides[itemKey.trim()] ?? null;
  }

  /**
   * Returns published contextual audio overrides formatted identically to DevVoiceRecordingStore
   * so audioAssetManager plays them seamlessly without regenerating AI voice.
   */
  public getPublishedAudioOverrides(): Array<{
    itemKey: string;
    sanskritText: string;
    publicUrl: string;
    mimeType: string;
    version: number;
    assetId: string;
    updatedAt: string;
  }> {
    const out: Array<{
      itemKey: string;
      sanskritText: string;
      publicUrl: string;
      mimeType: string;
      version: number;
      assetId: string;
      updatedAt: string;
    }> = [];
    for (const ov of Object.values(this.state.overrides)) {
      if (!ov.audio?.url) continue;
      out.push({
        itemKey: ov.itemKey,
        sanskritText: ov.sanskritText || ov.itemLabel,
        publicUrl: ov.audio.url,
        mimeType: ov.audio.mimeType,
        version: 1,
        assetId: `ctx_${ov.audio.filename}`,
        updatedAt: ov.audio.updatedAt,
      });
    }
    return out;
  }

  /**
   * Uploads/replaces a single media asset (image, video, or audio) for a specific learning item.
   * Writes & validates the new file BEFORE modifying existing metadata, and moves any replaced
   * custom file safely into the Recycle Bin so nothing is lost.
   */
  public saveItemMedia(params: {
    itemKey: string;
    kind: ContextualMediaKind;
    base64Data: string;
    sectionLabel: string;
    topicLabel: string;
    itemLabel: string;
    sanskritText?: string;
    altText?: string;
    durationSec?: number;
    source?: 'recorded' | 'uploaded';
    abhyasaBinding?: ContextualAbhyasaBinding;
    actor: string;
  }):
    | { ok: true; override: ContextualMediaOverride; replacedEntry?: RecycleBinEntry }
    | { ok: false; status: number; error: string } {
    const itemKey = params.itemKey.trim().slice(0, 180);
    if (!itemKey) {
      return { ok: false, status: 400, error: 'Missing content item key.' };
    }

    const buf = decodeBase64Payload(params.base64Data);
    if (!buf || buf.length < 16) {
      return { ok: false, status: 400, error: 'Invalid or empty file upload.' };
    }

    let ext = '';
    let mimeType = '';
    let audioFormat: ContextualAudioAsset['format'] | undefined;

    if (params.kind === 'image') {
      if (buf.length > MAX_IMAGE_BYTES) {
        return { ok: false, status: 413, error: 'Image exceeds the 12 MB maximum size.' };
      }
      const detected = detectVisualMagicBytes(buf);
      if (!detected || detected.kind !== 'image') {
        return {
          ok: false,
          status: 400,
          error: 'Unsupported image format. Please upload PNG, JPG, WebP, or GIF.',
        };
      }
      ext = detected.ext;
      mimeType = detected.mimeType;
    } else if (params.kind === 'video') {
      if (buf.length > MAX_VIDEO_BYTES) {
        return { ok: false, status: 413, error: 'Video exceeds the 40 MB maximum size.' };
      }
      const detected = detectVisualMagicBytes(buf);
      if (!detected || detected.kind !== 'video') {
        return {
          ok: false,
          status: 400,
          error: 'Unsupported video format. Please upload MP4 or WebM video.',
        };
      }
      ext = detected.ext;
      mimeType = detected.mimeType;
    } else if (params.kind === 'animation') {
      if (buf.length > MAX_ANIMATION_BYTES) {
        return {
          ok: false,
          status: 413,
          error: 'Animation exceeds the 2 MB lightweight budget. Please compress to WebP, SVG, or short WebM.',
        };
      }
      const detected = detectSafeAnimationAsset(buf);
      if (!detected) {
        return {
          ok: false,
          status: 400,
          error: 'Unsupported or unsafe animation file. Supported: animated WebP, SVG (script-free), GIF, WebM, or MP4.',
        };
      }
      ext = detected.ext;
      mimeType = detected.mimeType;
    } else {
      if (buf.length < 128) {
        return { ok: false, status: 400, error: 'Audio recording is empty or too short.' };
      }
      if (buf.length > MAX_AUDIO_BYTES) {
        return { ok: false, status: 413, error: 'Audio exceeds the 10 MB maximum size.' };
      }
      const detected = detectRecordingMagicBytes(buf);
      if (!detected) {
        return {
          ok: false,
          status: 400,
          error: 'Unsupported audio format. Supported: WebM, WAV, OGG, MP4/M4A, MP3.',
        };
      }
      ext = detected.format;
      mimeType = detected.mimeType;
      audioFormat = detected.format;
    }

    const nowIso = new Date().toISOString();
    const slug = sanitizeSlug(itemKey) || 'item';
    const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
    const filename = `${slug}-${Date.now().toString(36)}-${hash}.${ext}`;
    const targetDir = this.getPublicDirForKind(params.kind);
    const targetPath = this.resolveSafePath(targetDir, filename);
    if (!targetPath) {
      return { ok: false, status: 400, error: 'Invalid file destination.' };
    }

    // 1. Safely persist the new file to disk FIRST (never overwrite previous before new write succeeds!)
    this.writeBufferAtomic(targetPath, buf);

    const existing = this.state.overrides[itemKey];
    let replacedEntry: RecycleBinEntry | undefined;

    // 2. Archive any previously attached custom file on this exact slot into the Recycle Bin
    const archivePrevious = (
      prev:
        | ContextualImageAsset
        | ContextualVideoAsset
        | ContextualAnimationAsset
        | ContextualAudioAsset
        | null
        | undefined,
    ) => {
      if (!prev?.filename) return;
      this.moveFileToRecycleDir(params.kind, prev.filename);
      const binEntry: RecycleBinEntry = {
        id: `bin_${crypto.randomBytes(6).toString('hex')}`,
        kind: params.kind,
        itemKey,
        sectionLabel: params.sectionLabel.trim() || existing?.sectionLabel || 'General',
        topicLabel: params.topicLabel.trim() || existing?.topicLabel || 'Content',
        itemLabel: params.itemLabel.trim() || existing?.itemLabel || itemKey,
        sanskritText: params.sanskritText ?? existing?.sanskritText,
        filename: prev.filename,
        mimeType: prev.mimeType,
        format: 'format' in prev ? prev.format : undefined,
        sizeBytes: prev.sizeBytes,
        durationSec: 'durationSec' in prev ? prev.durationSec : undefined,
        altText: 'altText' in prev ? prev.altText : undefined,
        source: 'source' in prev ? prev.source : undefined,
        abhyasaBinding: params.abhyasaBinding ?? existing?.abhyasaBinding,
        deletedAt: nowIso,
        deletedBy: params.actor,
        retainUntil: new Date(Date.now() + THIRTY_DAYS_MS).toISOString(),
      };
      this.state.recycleBin = [binEntry, ...this.state.recycleBin];
      replacedEntry = binEntry;
    };

    const nextOverride: ContextualMediaOverride = {
      itemKey,
      sectionLabel: params.sectionLabel.trim() || existing?.sectionLabel || 'General',
      topicLabel: params.topicLabel.trim() || existing?.topicLabel || 'Content',
      itemLabel: params.itemLabel.trim() || existing?.itemLabel || itemKey,
      sanskritText: params.sanskritText?.trim() || existing?.sanskritText,
      image: existing?.image ?? null,
      video: existing?.video ?? null,
      animation: existing?.animation ?? null,
      activeVisualMode: existing?.activeVisualMode ?? 'default',
      audio: existing?.audio ?? null,
      abhyasaBinding: params.abhyasaBinding ?? existing?.abhyasaBinding,
      updatedAt: nowIso,
    };

    const publicUrl = this.getPublicUrlForFile(params.kind, filename);

    if (params.kind === 'image') {
      archivePrevious(existing?.image);
      nextOverride.image = {
        url: publicUrl,
        filename,
        mimeType,
        sizeBytes: buf.length,
        altText: params.altText?.trim() || nextOverride.itemLabel,
        updatedAt: nowIso,
        updatedBy: params.actor,
      };
      nextOverride.activeVisualMode = 'image';
    } else if (params.kind === 'video') {
      archivePrevious(existing?.video);
      nextOverride.video = {
        url: publicUrl,
        filename,
        mimeType,
        sizeBytes: buf.length,
        altText: params.altText?.trim() || nextOverride.itemLabel,
        updatedAt: nowIso,
        updatedBy: params.actor,
      };
      nextOverride.activeVisualMode = 'video';
    } else if (params.kind === 'animation') {
      archivePrevious(existing?.animation);
      nextOverride.animation = {
        url: publicUrl,
        filename,
        mimeType,
        sizeBytes: buf.length,
        altText: params.altText?.trim() || nextOverride.itemLabel,
        updatedAt: nowIso,
        updatedBy: params.actor,
      };
      nextOverride.activeVisualMode = 'animation';
    } else {
      archivePrevious(existing?.audio);
      nextOverride.audio = {
        url: publicUrl,
        filename,
        mimeType,
        format: audioFormat ?? 'webm',
        sizeBytes: buf.length,
        durationSec:
          typeof params.durationSec === 'number' && Number.isFinite(params.durationSec)
            ? Math.max(0, Number(params.durationSec.toFixed(2)))
            : undefined,
        source: params.source === 'uploaded' ? 'uploaded' : 'recorded',
        updatedAt: nowIso,
        updatedBy: params.actor,
      };
    }

    this.state.overrides[itemKey] = nextOverride;
    this.save();

    return { ok: true, override: nextOverride, replacedEntry };
  }

  /**
   * Switches which existing visual (animation vs image vs video vs default) is displayed for an item.
   */
  public setActiveVisualMode(
    itemKey: string,
    mode: 'default' | 'image' | 'video' | 'animation',
  ): { ok: true; override: ContextualMediaOverride } | { ok: false; status: number; error: string } {
    const ov = this.state.overrides[itemKey.trim()];
    if (!ov) {
      return { ok: false, status: 404, error: 'No custom media saved for this item yet.' };
    }
    if (mode === 'image' && !ov.image) {
      return { ok: false, status: 400, error: 'No custom image uploaded for this item.' };
    }
    if (mode === 'video' && !ov.video) {
      return { ok: false, status: 400, error: 'No custom video uploaded for this item.' };
    }
    if (mode === 'animation' && !ov.animation) {
      return { ok: false, status: 400, error: 'No custom animation uploaded for this item.' };
    }
    ov.activeVisualMode = mode;
    ov.updatedAt = new Date().toISOString();
    this.save();
    return { ok: true, override: ov };
  }

  /**
   * Reassigns a custom animation asset from one itemKey to another verified Sanskrit word itemKey.
   * Any displaced custom animation on the destination word is safely archived in the Recycle Bin.
   */
  public reassignItemAnimation(params: {
    fromItemKey: string;
    toItemKey: string;
    toSectionLabel: string;
    toTopicLabel: string;
    toItemLabel: string;
    toSanskritText?: string;
    actor: string;
  }):
    | {
        ok: true;
        fromOverride: ContextualMediaOverride | null;
        toOverride: ContextualMediaOverride;
      }
    | { ok: false; status: number; error: string } {
    const fromKey = params.fromItemKey.trim();
    const toKey = params.toItemKey.trim();
    if (!fromKey || !toKey || fromKey === toKey) {
      return { ok: false, status: 400, error: 'Please choose a different target Sanskrit word.' };
    }
    const sourceOv = this.state.overrides[fromKey];
    if (!sourceOv?.animation) {
      return { ok: false, status: 404, error: 'Source item does not have a custom animation to reassign.' };
    }

    const nowIso = new Date().toISOString();
    const animToMove = {
      ...sourceOv.animation,
      altText: params.toItemLabel.trim() || sourceOv.animation.altText,
      updatedAt: nowIso,
      updatedBy: params.actor,
    };

    const destExisting = this.state.overrides[toKey];
    if (destExisting?.animation && destExisting.animation.filename !== animToMove.filename) {
      this.moveFileToRecycleDir('animation', destExisting.animation.filename);
      this.state.recycleBin = [
        {
          id: `bin_${crypto.randomBytes(6).toString('hex')}`,
          kind: 'animation',
          itemKey: toKey,
          sectionLabel: destExisting.sectionLabel,
          topicLabel: destExisting.topicLabel,
          itemLabel: destExisting.itemLabel,
          sanskritText: destExisting.sanskritText,
          filename: destExisting.animation.filename,
          mimeType: destExisting.animation.mimeType,
          sizeBytes: destExisting.animation.sizeBytes,
          altText: destExisting.animation.altText,
          deletedAt: nowIso,
          deletedBy: params.actor,
          retainUntil: new Date(Date.now() + THIRTY_DAYS_MS).toISOString(),
        },
        ...this.state.recycleBin,
      ];
    }

    const nextDest: ContextualMediaOverride = {
      itemKey: toKey,
      sectionLabel: params.toSectionLabel.trim() || destExisting?.sectionLabel || 'Words',
      topicLabel: params.toTopicLabel.trim() || destExisting?.topicLabel || 'Vocabulary',
      itemLabel: params.toItemLabel.trim() || destExisting?.itemLabel || toKey,
      sanskritText: params.toSanskritText?.trim() || destExisting?.sanskritText,
      image: destExisting?.image ?? null,
      video: destExisting?.video ?? null,
      animation: animToMove,
      activeVisualMode: 'animation',
      audio: destExisting?.audio ?? null,
      abhyasaBinding: destExisting?.abhyasaBinding,
      updatedAt: nowIso,
    };

    sourceOv.animation = null;
    if (sourceOv.activeVisualMode === 'animation') {
      sourceOv.activeVisualMode = sourceOv.video ? 'video' : sourceOv.image ? 'image' : 'default';
    }
    sourceOv.updatedAt = nowIso;

    let remainingSource: ContextualMediaOverride | null = sourceOv;
    if (!sourceOv.image && !sourceOv.video && !sourceOv.animation && !sourceOv.audio) {
      delete this.state.overrides[fromKey];
      remainingSource = null;
    }

    this.state.overrides[toKey] = nextDest;
    this.save();

    return { ok: true, fromOverride: remainingSource, toOverride: nextDest };
  }

  /**
   * Soft-deletes a specific media asset (image, video, or audio) from a learning item:
   * - Removes it from learner-facing content immediately.
   * - Moves the actual file into media-library/recycle-bin-files/ (preserved for >= 30 days).
   * - Records original section, topic, itemKey, and deletion date in the Recycle Bin.
   */
  public softDeleteItemMedia(params: {
    itemKey: string;
    kind: ContextualMediaKind;
    actor: string;
  }):
    | { ok: true; binEntry: RecycleBinEntry; override: ContextualMediaOverride | null }
    | { ok: false; status: number; error: string } {
    const key = params.itemKey.trim();
    const ov = this.state.overrides[key];
    if (!ov) {
      return { ok: false, status: 404, error: 'No custom file exists for this content item.' };
    }

    const targetAsset =
      params.kind === 'image'
        ? ov.image
        : params.kind === 'video'
          ? ov.video
          : params.kind === 'animation'
            ? ov.animation
            : ov.audio;
    if (!targetAsset) {
      return {
        ok: false,
        status: 404,
        error: `No custom ${params.kind} is currently attached to this item.`,
      };
    }

    const nowIso = new Date().toISOString();
    this.moveFileToRecycleDir(params.kind, targetAsset.filename);

    const binEntry: RecycleBinEntry = {
      id: `bin_${crypto.randomBytes(6).toString('hex')}`,
      kind: params.kind,
      itemKey: ov.itemKey,
      sectionLabel: ov.sectionLabel,
      topicLabel: ov.topicLabel,
      itemLabel: ov.itemLabel,
      sanskritText: ov.sanskritText,
      filename: targetAsset.filename,
      mimeType: targetAsset.mimeType,
      format: 'format' in targetAsset ? targetAsset.format : undefined,
      sizeBytes: targetAsset.sizeBytes,
      durationSec: 'durationSec' in targetAsset ? targetAsset.durationSec : undefined,
      altText: 'altText' in targetAsset ? targetAsset.altText : undefined,
      source: 'source' in targetAsset ? targetAsset.source : undefined,
      abhyasaBinding: ov.abhyasaBinding,
      deletedAt: nowIso,
      deletedBy: params.actor,
      retainUntil: new Date(Date.now() + THIRTY_DAYS_MS).toISOString(),
    };

    if (params.kind === 'image') {
      ov.image = null;
      if (ov.activeVisualMode === 'image') {
        ov.activeVisualMode = ov.animation ? 'animation' : ov.video ? 'video' : 'default';
      }
    } else if (params.kind === 'video') {
      ov.video = null;
      if (ov.activeVisualMode === 'video') {
        ov.activeVisualMode = ov.animation ? 'animation' : ov.image ? 'image' : 'default';
      }
    } else if (params.kind === 'animation') {
      ov.animation = null;
      if (ov.activeVisualMode === 'animation') {
        ov.activeVisualMode = ov.video ? 'video' : ov.image ? 'image' : 'default';
      }
    } else {
      ov.audio = null;
    }

    ov.updatedAt = nowIso;

    let remainingOverride: ContextualMediaOverride | null = ov;
    if (!ov.image && !ov.video && !ov.animation && !ov.audio) {
      delete this.state.overrides[key];
      remainingOverride = null;
    }

    this.state.recycleBin = [binEntry, ...this.state.recycleBin];
    this.save();

    return { ok: true, binEntry, override: remainingOverride };
  }

  /**
   * Lists all Recycle Bin items (newest deleted first). Never auto-deletes files within 30 days.
   */
  public listRecycleBin(): RecycleBinEntry[] {
    return [...this.state.recycleBin].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
  }

  public getRecycleBinEntry(id: string): RecycleBinEntry | undefined {
    return this.state.recycleBin.find((item) => item.id === id);
  }

  public readRecycleBinFile(id: string): { buf: Buffer; mimeType: string; filename: string } | null {
    const entry = this.getRecycleBinEntry(id);
    if (!entry) return null;
    const filePath = this.resolveSafePath(this.recycleDir, entry.filename);
    if (!filePath || !fs.existsSync(filePath)) return null;
    return {
      buf: fs.readFileSync(filePath),
      mimeType: entry.mimeType,
      filename: entry.filename,
    };
  }

  /**
   * Restores a deleted file from the Recycle Bin back to its EXACT original content item & slot.
   */
  public restoreFromRecycleBin(
    id: string,
    actor: string,
  ):
    | { ok: true; restoredEntry: RecycleBinEntry; override: ContextualMediaOverride }
    | { ok: false; status: number; error: string } {
    const idx = this.state.recycleBin.findIndex((item) => item.id === id);
    if (idx === -1) {
      return { ok: false, status: 404, error: 'Recycle Bin item not found.' };
    }

    const entry = this.state.recycleBin[idx];
    const moved = this.moveFileFromRecycleDir(entry.kind, entry.filename);
    if (!moved) {
      return { ok: false, status: 404, error: 'Stored file could not be located for recovery.' };
    }

    const nowIso = new Date().toISOString();
    const existing = this.state.overrides[entry.itemKey];
    const ov: ContextualMediaOverride = existing
      ? { ...existing }
      : {
          itemKey: entry.itemKey,
          sectionLabel: entry.sectionLabel,
          topicLabel: entry.topicLabel,
          itemLabel: entry.itemLabel,
          sanskritText: entry.sanskritText,
          image: null,
          video: null,
          activeVisualMode: 'default',
          audio: null,
          abhyasaBinding: entry.abhyasaBinding,
          updatedAt: nowIso,
        };

    // If another custom file currently occupies the exact same slot, safely move that one to Recycle Bin first
    const publicUrl = this.getPublicUrlForFile(entry.kind, entry.filename);
    if (entry.kind === 'image') {
      if (ov.image && ov.image.filename !== entry.filename) {
        this.moveFileToRecycleDir('image', ov.image.filename);
        this.state.recycleBin.push({
          id: `bin_${crypto.randomBytes(6).toString('hex')}`,
          kind: 'image',
          itemKey: ov.itemKey,
          sectionLabel: ov.sectionLabel,
          topicLabel: ov.topicLabel,
          itemLabel: ov.itemLabel,
          sanskritText: ov.sanskritText,
          filename: ov.image.filename,
          mimeType: ov.image.mimeType,
          sizeBytes: ov.image.sizeBytes,
          altText: ov.image.altText,
          abhyasaBinding: ov.abhyasaBinding,
          deletedAt: nowIso,
          deletedBy: actor,
          retainUntil: new Date(Date.now() + THIRTY_DAYS_MS).toISOString(),
        });
      }
      ov.image = {
        url: publicUrl,
        filename: entry.filename,
        mimeType: entry.mimeType,
        sizeBytes: entry.sizeBytes,
        altText: entry.altText || entry.itemLabel,
        updatedAt: nowIso,
        updatedBy: actor,
      };
      ov.activeVisualMode = 'image';
    } else if (entry.kind === 'video') {
      if (ov.video && ov.video.filename !== entry.filename) {
        this.moveFileToRecycleDir('video', ov.video.filename);
        this.state.recycleBin.push({
          id: `bin_${crypto.randomBytes(6).toString('hex')}`,
          kind: 'video',
          itemKey: ov.itemKey,
          sectionLabel: ov.sectionLabel,
          topicLabel: ov.topicLabel,
          itemLabel: ov.itemLabel,
          sanskritText: ov.sanskritText,
          filename: ov.video.filename,
          mimeType: ov.video.mimeType,
          sizeBytes: ov.video.sizeBytes,
          altText: ov.video.altText,
          abhyasaBinding: ov.abhyasaBinding,
          deletedAt: nowIso,
          deletedBy: actor,
          retainUntil: new Date(Date.now() + THIRTY_DAYS_MS).toISOString(),
        });
      }
      ov.video = {
        url: publicUrl,
        filename: entry.filename,
        mimeType: entry.mimeType,
        sizeBytes: entry.sizeBytes,
        altText: entry.altText || entry.itemLabel,
        updatedAt: nowIso,
        updatedBy: actor,
      };
      ov.activeVisualMode = 'video';
    } else if (entry.kind === 'animation') {
      if (ov.animation && ov.animation.filename !== entry.filename) {
        this.moveFileToRecycleDir('animation', ov.animation.filename);
        this.state.recycleBin.push({
          id: `bin_${crypto.randomBytes(6).toString('hex')}`,
          kind: 'animation',
          itemKey: ov.itemKey,
          sectionLabel: ov.sectionLabel,
          topicLabel: ov.topicLabel,
          itemLabel: ov.itemLabel,
          sanskritText: ov.sanskritText,
          filename: ov.animation.filename,
          mimeType: ov.animation.mimeType,
          sizeBytes: ov.animation.sizeBytes,
          altText: ov.animation.altText,
          abhyasaBinding: ov.abhyasaBinding,
          deletedAt: nowIso,
          deletedBy: actor,
          retainUntil: new Date(Date.now() + THIRTY_DAYS_MS).toISOString(),
        });
      }
      ov.animation = {
        url: publicUrl,
        filename: entry.filename,
        mimeType: entry.mimeType,
        sizeBytes: entry.sizeBytes,
        altText: entry.altText || entry.itemLabel,
        updatedAt: nowIso,
        updatedBy: actor,
      };
      ov.activeVisualMode = 'animation';
    } else {
      if (ov.audio && ov.audio.filename !== entry.filename) {
        this.moveFileToRecycleDir('audio', ov.audio.filename);
        this.state.recycleBin.push({
          id: `bin_${crypto.randomBytes(6).toString('hex')}`,
          kind: 'audio',
          itemKey: ov.itemKey,
          sectionLabel: ov.sectionLabel,
          topicLabel: ov.topicLabel,
          itemLabel: ov.itemLabel,
          sanskritText: ov.sanskritText,
          filename: ov.audio.filename,
          mimeType: ov.audio.mimeType,
          format: ov.audio.format,
          sizeBytes: ov.audio.sizeBytes,
          durationSec: ov.audio.durationSec,
          source: ov.audio.source,
          abhyasaBinding: ov.abhyasaBinding,
          deletedAt: nowIso,
          deletedBy: actor,
          retainUntil: new Date(Date.now() + THIRTY_DAYS_MS).toISOString(),
        });
      }
      ov.audio = {
        url: publicUrl,
        filename: entry.filename,
        mimeType: entry.mimeType,
        format: entry.format ?? 'webm',
        sizeBytes: entry.sizeBytes,
        durationSec: entry.durationSec,
        source: entry.source ?? 'recorded',
        updatedAt: nowIso,
        updatedBy: actor,
      };
    }

    ov.updatedAt = nowIso;
    this.state.overrides[entry.itemKey] = ov;
    this.state.recycleBin.splice(idx, 1);
    this.save();

    return { ok: true, restoredEntry: entry, override: ov };
  }

  /**
   * Restores all items currently in the Recycle Bin back to their original content items.
   */
  public restoreAllFromRecycleBin(actor: string): {
    restoredCount: number;
    restoredEntries: RecycleBinEntry[];
  } {
    // Restore oldest first so newest wins if the same slot had multiple deleted versions
    const ids = [...this.state.recycleBin]
      .sort((a, b) => a.deletedAt.localeCompare(b.deletedAt))
      .map((item) => item.id);

    const restoredEntries: RecycleBinEntry[] = [];
    for (const id of ids) {
      const res = this.restoreFromRecycleBin(id, actor);
      if (res.ok) {
        restoredEntries.push(res.restoredEntry);
      }
    }
    return { restoredCount: restoredEntries.length, restoredEntries };
  }

  /**
   * Permanently deletes a single Recycle Bin item and removes its stored file from disk.
   * Requires explicit confirm=true flag.
   */
  public permanentlyDeleteFromRecycleBin(
    id: string,
    confirm: boolean,
  ): { ok: true; deletedEntry: RecycleBinEntry } | { ok: false; status: number; error: string } {
    if (!confirm) {
      return {
        ok: false,
        status: 400,
        error: 'Explicit confirmation is required before permanently deleting a file.',
      };
    }
    const idx = this.state.recycleBin.findIndex((item) => item.id === id);
    if (idx === -1) {
      return { ok: false, status: 404, error: 'Recycle Bin item not found.' };
    }
    const [entry] = this.state.recycleBin.splice(idx, 1);
    const filePath = this.resolveSafePath(this.recycleDir, entry.filename);
    if (filePath && fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // Ignore already-unlinked file
      }
    }
    this.save();
    return { ok: true, deletedEntry: entry };
  }
}
