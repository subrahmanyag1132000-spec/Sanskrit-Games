import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  isSafeMediaUrl,
  validateAbhyasaExercise,
  type AbhyasaAssetItem,
  type AbhyasaExercise,
  type AbhyasaQuestion,
  type AbhyasaTopicId,
  type AbhyasaValidationReport,
} from '../shared/abhyasaTypes.ts';
import { createSeedAbhyasaExercises } from '../shared/abhyasaSeedData.ts';
import { containsDvivachana } from './developerCmsStore.ts';
import { safeAtomicWriteText, safeMkdirSync } from './safeFs.ts';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB

interface DetectedMedia {
  mediaType: 'image' | 'video';
  ext: 'png' | 'jpg' | 'webp' | 'mp4' | 'webm';
  mimeType: string;
}

function detectMediaMagicBytes(buf: Buffer): DetectedMedia | null {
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
    return { mediaType: 'image', ext: 'png', mimeType: 'image/png' };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mediaType: 'image', ext: 'jpg', mimeType: 'image/jpeg' };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mediaType: 'image', ext: 'webp', mimeType: 'image/webp' };
  }

  // MP4: ISO Base Media ftyp box at offset 4..8
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { mediaType: 'video', ext: 'mp4', mimeType: 'video/mp4' };
  }

  // WebM video: EBML header 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { mediaType: 'video', ext: 'webm', mimeType: 'video/webm' };
  }

  return null;
}

export class AbhyasaStore {
  public readonly libraryDir: string;
  public readonly filesDir: string;
  private readonly exercisesFile: string;
  private readonly assetsFile: string;
  private readonly snapshotsFile: string;
  private exercises: AbhyasaExercise[] = [];
  private assets: AbhyasaAssetItem[] = [];
  private previousSnapshots: Record<string, AbhyasaExercise> = {};

  constructor(rootDir: string) {
    this.libraryDir = path.resolve(rootDir, 'abhyasa-library');
    this.filesDir = path.join(this.libraryDir, 'files');
    this.exercisesFile = path.join(this.libraryDir, 'exercises.json');
    this.assetsFile = path.join(this.libraryDir, 'assets.json');
    this.snapshotsFile = path.join(this.libraryDir, 'exercise-snapshots.json');

    safeMkdirSync(this.filesDir);
    this.loadOrSeed();
  }

  private loadOrSeed(): void {
    const seeded = createSeedAbhyasaExercises();
    const seedIds = new Set(seeded.map((s) => s.id));
    let parsedDisk: AbhyasaExercise[] | null = null;
    try {
      if (fs.existsSync(this.exercisesFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.exercisesFile, 'utf8'));
        if (Array.isArray(parsed) && parsed.length > 0) {
          parsedDisk = parsed as AbhyasaExercise[];
        }
      }
    } catch {
      parsedDisk = null;
    }

    if (!parsedDisk) {
      this.exercises = seeded;
      this.saveExercises();
    } else {
      const diskById = new Map<string, AbhyasaExercise>();
      for (const item of parsedDisk) {
        if (item && typeof item.id === 'string') {
          diskById.set(item.id, item);
        }
      }

      let needsSave = false;
      // Preserve custom user edits & ordering while ensuring all 24 seed topics exist
      const merged: AbhyasaExercise[] = [];
      for (const diskItem of parsedDisk) {
        const seedEx = seeded.find((s) => s.id === diskItem.id);
        if (!seedEx) {
          // Custom developer-created topic: preserve intact!
          merged.push(diskItem);
          continue;
        }
        // Migrate legacy Topic 1.1 (25Q -> curated 6Q) automatically
        if (seedEx.id === 'intro-names' && diskItem.questions.length > 7) {
          needsSave = true;
          merged.push(seedEx);
          continue;
        }
        // Migrate legacy Topic 3.2 (asti-nasti with locatives like उत्पीठिकायाम्) to simplified child-friendly questions
        if (
          seedEx.id === 'asti-nasti' &&
          Array.isArray(diskItem.questions) &&
          diskItem.questions.some(
            (q) =>
              (typeof q.id === 'string' && /^t32-q-/.test(q.id)) ||
              (typeof q.questionSentence === 'string' && /उत्पीठिकाया|करण्डे|प्रकोष्ठे|सरोवरे|पात्रे|स्यूते|हस्ते|वृक्षे/.test(q.questionSentence)),
          )
        ) {
          needsSave = true;
          merged.push(seedEx);
          continue;
        }
        // Migrate legacy Topic 3.3 (atra-tatra-kutra) to simplified child-friendly questions
        if (
          seedEx.id === 'atra-tatra-kutra' &&
          Array.isArray(diskItem.questions) &&
          diskItem.questions.some(
            (q) =>
              (typeof q.id === 'string' && /^t33-q-/.test(q.id)) ||
              (typeof q.questionSentence === 'string' && q.questionSentence.includes('चित्रं दृष्ट्वा')),
          )
        ) {
          needsSave = true;
          merged.push(seedEx);
          continue;
        }
        // Migrate legacy Topic 3.4 (tasya-etasya-kasya) to simplified child-friendly questions
        if (
          seedEx.id === 'tasya-etasya-kasya' &&
          Array.isArray(diskItem.questions) &&
          diskItem.questions.some(
            (q) =>
              (typeof q.id === 'string' && /^t34-q-/.test(q.id)) ||
              (typeof q.questionSentence === 'string' && q.questionSentence.includes('चित्रं दृष्ट्वा')),
          )
        ) {
          needsSave = true;
          merged.push(seedEx);
          continue;
        }
        // Migrate legacy Topic 3.5 (tasyah-etasyah-kasyah) to simplified child-friendly questions
        if (
          seedEx.id === 'tasyah-etasyah-kasyah' &&
          Array.isArray(diskItem.questions) &&
          diskItem.questions.some(
            (q) =>
              (typeof q.id === 'string' && /^t35-q-/.test(q.id)) ||
              (typeof q.questionSentence === 'string' && q.questionSentence.includes('चित्रं दृष्ट्वा')),
          )
        ) {
          needsSave = true;
          merged.push(seedEx);
          continue;
        }
        // Migrate legacy Topic 3.6 (ramah-ramasya-pustakam-pustakasya) to 25 unique owner-belonging HD scenes
        if (
          seedEx.id === 'ramah-ramasya-pustakam-pustakasya' &&
          Array.isArray(diskItem.questions) &&
          diskItem.questions.some((q) => typeof q.id === 'string' && /^t36-q-/.test(q.id))
        ) {
          needsSave = true;
          merged.push(seedEx);
          continue;
        }
        // Migrate legacy Topic 3.7 (sita-sitayah-janani-jananyah) to 25 unique feminine owner-belonging HD scenes
        if (
          seedEx.id === 'sita-sitayah-janani-jananyah' &&
          Array.isArray(diskItem.questions) &&
          diskItem.questions.some((q) => typeof q.id === 'string' && /^t37-q-/.test(q.id))
        ) {
          needsSave = true;
          merged.push(seedEx);
          continue;
        }
        // Migrate legacy Topic 4.1A (kriyapadani-vartamana) to 25 unique matched actor-action HD scenes
        if (
          seedEx.id === 'kriyapadani-vartamana' &&
          Array.isArray(diskItem.questions) &&
          diskItem.questions.some((q) => typeof q.id === 'string' && /^t41a-q-/.test(q.id))
        ) {
          needsSave = true;
          merged.push(seedEx);
          continue;
        }
        // Migrate legacy Topic 4.1B (kriyapadani-adeshatmaka) to 25 unique matched actor-imperative HD scenes
        if (
          seedEx.id === 'kriyapadani-adeshatmaka' &&
          Array.isArray(diskItem.questions) &&
          diskItem.questions.some((q) => typeof q.id === 'string' && /^t41b-q-/.test(q.id))
        ) {
          needsSave = true;
          merged.push(seedEx);
          continue;
        }
        // Migrate legacy Topic 4.1C (kriyapadani-uttamapurusha) to 25 unique matched self-action HD scenes
        if (
          seedEx.id === 'kriyapadani-uttamapurusha' &&
          Array.isArray(diskItem.questions) &&
          diskItem.questions.some((q) => typeof q.id === 'string' && /^t41c-q-/.test(q.id))
        ) {
          needsSave = true;
          merged.push(seedEx);
          continue;
        }
        // Migrate legacy Topic 4.2 (gacchami-gacchatu) to 25 unique 3-mode contrast HD scenes
        if (
          seedEx.id === 'gacchami-gacchatu' &&
          Array.isArray(diskItem.questions) &&
          diskItem.questions.some((q) => typeof q.id === 'string' && /^t42-q-/.test(q.id))
        ) {
          needsSave = true;
          merged.push(seedEx);
          continue;
        }
        // Non-destructively upgrade default media slots across ALL 24 seed lessons to genuine animated WebP URLs
        // (preserves any custom user uploads, Sanskrit text, options, answers, audio, scoring & ordering)
        let mergedQuestions = Array.isArray(diskItem.questions) ? diskItem.questions : seedEx.questions;
        const isBuiltInAnimUrl = (u?: string) =>
          !u ||
          /^\/assets\/abhyasa-(anim|l\d+)\//i.test(u);

        if (Array.isArray(diskItem.questions)) {
          mergedQuestions = diskItem.questions.map((diskQ) => {
            const seedQ = seedEx.questions.find((sq) => sq.id === diskQ.id);
            if (!seedQ) return diskQ;

            let qChanged = false;
            let nextQuestionMedia = diskQ.questionMedia;
            if (
              seedQ.questionMedia.type === 'image' &&
              seedQ.questionMedia.url &&
              diskQ.questionMedia?.type !== 'video' &&
              diskQ.questionMedia?.subjectId === seedQ.questionMedia.subjectId &&
              isBuiltInAnimUrl(diskQ.questionMedia?.url) &&
              (diskQ.questionMedia?.type !== 'image' ||
                diskQ.questionMedia.url !== seedQ.questionMedia.url ||
                !diskQ.questionMedia.animatedClip)
            ) {
              qChanged = true;
              nextQuestionMedia = {
                ...diskQ.questionMedia,
                type: 'image',
                url: seedQ.questionMedia.url,
                animatedClip: true,
              };
            }

            const nextOptions = Array.isArray(diskQ.options)
              ? (diskQ.options.map((diskOpt) => {
                  const seedOpt = seedQ.options.find((so) => so.id === diskOpt.id);
                  if (
                    seedOpt &&
                    seedOpt.media.type === 'image' &&
                    seedOpt.media.url &&
                    diskOpt.media?.type !== 'video' &&
                    diskOpt.media?.subjectId === seedOpt.media.subjectId &&
                    isBuiltInAnimUrl(diskOpt.media?.url) &&
                    (diskOpt.media?.type !== 'image' ||
                      diskOpt.media.url !== seedOpt.media.url ||
                      !diskOpt.media.animatedClip)
                  ) {
                    qChanged = true;
                    return {
                      ...diskOpt,
                      media: {
                        ...diskOpt.media,
                        type: 'image',
                        url: seedOpt.media.url,
                        animatedClip: true,
                      },
                    };
                  }
                  return diskOpt;
                }) as typeof diskQ.options)
              : diskQ.options;

            if (!qChanged) return diskQ;
            needsSave = true;
            return {
              ...diskQ,
              questionMedia: nextQuestionMedia,
              options: nextOptions,
            };
          });
        }
        merged.push({
          ...seedEx,
          ...diskItem,
          questions: mergedQuestions,
        });
      }

      // Append any newly added seed topics not yet on disk
      for (const seedEx of seeded) {
        if (!diskById.has(seedEx.id) && seedIds.has(seedEx.id)) {
          merged.push(seedEx);
          needsSave = true;
        }
      }

      this.exercises = merged;
      if (needsSave) {
        this.saveExercises();
      }
    }

    try {
      if (fs.existsSync(this.assetsFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.assetsFile, 'utf8'));
        if (Array.isArray(parsed)) {
          this.assets = parsed as AbhyasaAssetItem[];
        }
      }
    } catch {
      this.assets = [];
    }

    try {
      if (fs.existsSync(this.snapshotsFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.snapshotsFile, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          this.previousSnapshots = parsed as Record<string, AbhyasaExercise>;
        }
      }
    } catch {
      this.previousSnapshots = {};
    }
  }

  private saveExercises(): void {
    safeAtomicWriteText(this.exercisesFile, JSON.stringify(this.exercises, null, 2));
  }

  private saveAssets(): void {
    safeAtomicWriteText(this.assetsFile, JSON.stringify(this.assets, null, 2));
  }

  private saveSnapshot(exercise: AbhyasaExercise): void {
    this.previousSnapshots[exercise.id] = JSON.parse(JSON.stringify(exercise)) as AbhyasaExercise;
    safeAtomicWriteText(this.snapshotsFile, JSON.stringify(this.previousSnapshots, null, 2));
  }

  public listExercisesWithValidation(): {
    exercise: AbhyasaExercise;
    validation: AbhyasaValidationReport;
    hasPreviousVersion: boolean;
  }[] {
    return this.exercises.map((exercise) => ({
      exercise,
      validation: validateAbhyasaExercise(exercise),
      hasPreviousVersion: Boolean(this.previousSnapshots[exercise.id]),
    }));
  }

  public listPublicExercises(): AbhyasaExercise[] {
    return this.exercises.filter((e) => !e.archived);
  }

  public getExercise(id: string): AbhyasaExercise | undefined {
    return this.exercises.find((e) => e.id === id);
  }

  public listAssets(): (AbhyasaAssetItem & { usedCount: number })[] {
    return this.assets.map((asset) => ({
      ...asset,
      usedCount: this.countMediaUsage(asset.url),
    }));
  }

  public countMediaUsage(url: string): number {
    let count = 0;
    for (const ex of this.exercises) {
      if (ex.coverImageUrl === url) count += 1;
      for (const q of ex.questions) {
        if (q.questionMedia?.url === url || q.questionMedia?.posterUrl === url) count += 1;
        for (const opt of q.options) {
          if (opt.media?.url === url || opt.media?.posterUrl === url) count += 1;
        }
      }
    }
    return count;
  }

  /**
   * Confines media filename strictly inside abhyasa-library/files/ to prevent path traversal.
   */
  public resolveMediaFilePath(filename: string): string | null {
    if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
      return null;
    }
    const resolved = path.resolve(this.filesDir, filename);
    const prefix = this.filesDir.endsWith(path.sep) ? this.filesDir : `${this.filesDir}${path.sep}`;
    if (!resolved.startsWith(prefix)) {
      return null;
    }
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      return null;
    }
    return resolved;
  }

  public uploadMediaAsset(params: {
    base64Data: string;
    label?: string;
    altText?: string;
  }): { ok: true; asset: AbhyasaAssetItem } | { ok: false; status: number; error: string } {
    const cleanB64 = params.base64Data.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
    if (!cleanB64 || !/^[A-Za-z0-9+/=]+$/.test(cleanB64)) {
      return { ok: false, status: 400, error: 'Invalid base64 media payload.' };
    }

    const buf = Buffer.from(cleanB64, 'base64');
    const detected = detectMediaMagicBytes(buf);
    if (!detected) {
      return {
        ok: false,
        status: 400,
        error: 'Unsupported media file. Upload a valid PNG, JPEG, WebP image or MP4/WebM video.',
      };
    }

    const maxBytes = detected.mediaType === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (buf.length > maxBytes) {
      return {
        ok: false,
        status: 413,
        error:
          detected.mediaType === 'video'
            ? 'Video exceeds the 25 MB upload limit.'
            : 'Image exceeds the 5 MB upload limit.',
      };
    }

    const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
    const filename = `${detected.mediaType}_${hash}.${detected.ext}`;
    const targetPath = path.resolve(this.filesDir, filename);
    const prefix = this.filesDir.endsWith(path.sep) ? this.filesDir : `${this.filesDir}${path.sep}`;
    if (!targetPath.startsWith(prefix)) {
      return { ok: false, status: 400, error: 'Invalid filename path.' };
    }

    const existing = this.assets.find((a) => a.filename === filename);
    if (existing && fs.existsSync(targetPath)) {
      if (params.altText?.trim()) {
        existing.altText = params.altText.trim().slice(0, 200);
        this.saveAssets();
      }
      return { ok: true, asset: existing };
    }

    fs.writeFileSync(targetPath, buf);

    const safeLabel = (params.label || filename).trim().slice(0, 100);
    const asset: AbhyasaAssetItem = {
      id: `asset_${crypto.randomBytes(6).toString('hex')}`,
      filename,
      url: `/api/abhyasa/media/${filename}`,
      mediaType: detected.mediaType,
      mimeType: detected.mimeType,
      sizeBytes: buf.length,
      label: safeLabel,
      altText: params.altText?.trim().slice(0, 200) || safeLabel,
      uploadedAt: new Date().toISOString(),
    };

    this.assets.unshift(asset);
    this.saveAssets();
    return { ok: true, asset };
  }

  public updateMediaAssetMeta(
    assetId: string,
    patch: { label?: string; altText?: string },
  ): { ok: true; asset: AbhyasaAssetItem } | { ok: false; status: number; error: string } {
    const asset = this.assets.find((a) => a.id === assetId);
    if (!asset) return { ok: false, status: 404, error: 'Media asset not found.' };
    if (typeof patch.label === 'string' && patch.label.trim()) {
      asset.label = patch.label.trim().slice(0, 100);
    }
    if (typeof patch.altText === 'string') {
      asset.altText = patch.altText.trim().slice(0, 200);
    }
    this.saveAssets();
    return { ok: true, asset };
  }

  public replaceMediaAsset(
    assetId: string,
    params: { base64Data: string; label?: string; altText?: string },
  ): { ok: true; asset: AbhyasaAssetItem } | { ok: false; status: number; error: string } {
    const existing = this.assets.find((a) => a.id === assetId);
    if (!existing) return { ok: false, status: 404, error: 'Media asset not found.' };

    const uploaded = this.uploadMediaAsset({
      base64Data: params.base64Data,
      label: params.label ?? existing.label,
      altText: params.altText ?? existing.altText,
    });
    if (!uploaded.ok) return uploaded;

    const oldUrl = existing.url;
    const newUrl = uploaded.asset.url;
    if (oldUrl !== newUrl) {
      // Update any exercise/question references pointing at oldUrl to point at newUrl
      let mutated = false;
      for (const ex of this.exercises) {
        if (ex.coverImageUrl === oldUrl) {
          ex.coverImageUrl = newUrl;
          mutated = true;
        }
        for (const q of ex.questions) {
          if (q.questionMedia?.url === oldUrl) {
            q.questionMedia.url = newUrl;
            mutated = true;
          }
          for (const opt of q.options) {
            if (opt.media?.url === oldUrl) {
              opt.media.url = newUrl;
              mutated = true;
            }
          }
        }
      }
      if (mutated) this.saveExercises();
    }
    return { ok: true, asset: uploaded.asset };
  }

  public deleteMediaAsset(
    assetId: string,
    force = false,
  ): { ok: true; deletedId: string } | { ok: false; status: number; error: string } {
    const idx = this.assets.findIndex((a) => a.id === assetId);
    if (idx < 0) return { ok: false, status: 404, error: 'Media asset not found.' };

    const asset = this.assets[idx];
    const usedCount = this.countMediaUsage(asset.url);
    if (usedCount > 0 && !force) {
      return {
        ok: false,
        status: 409,
        error: `This media file is currently used in ${usedCount} question/option slot(s). Replace or unlink it before deleting.`,
      };
    }

    this.assets.splice(idx, 1);
    const fullPath = this.resolveMediaFilePath(asset.filename);
    if (fullPath && fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // Non-fatal
      }
    }
    this.saveAssets();
    return { ok: true, deletedId: asset.id };
  }

  // =========================================================================
  // Full Topic Management (Create, Edit, Reorder, Duplicate, Archive, Delete, Restore)
  // =========================================================================

  public createTopic(input: {
    section: 1 | 2 | 3 | 4;
    code: string;
    titleDevanagari: string;
    titleEnglish: string;
    subtitle?: string;
    targetQuestionCount?: number;
    accentTheme?: AbhyasaExercise['accentTheme'];
  }): { ok: true; exercise: AbhyasaExercise; validation: AbhyasaValidationReport } | { ok: false; status: number; error: string } {
    const titleDev = String(input.titleDevanagari ?? '').trim().slice(0, 120);
    const titleEn = String(input.titleEnglish ?? '').trim().slice(0, 120);
    const code = String(input.code ?? '').trim().slice(0, 16);
    if (!titleDev || !titleEn || !code) {
      return { ok: false, status: 400, error: 'Topic code, Sanskrit title, and English title are required.' };
    }
    if (containsDvivachana(`${titleDev} ${input.subtitle ?? ''}`)) {
      return {
        ok: false,
        status: 422,
        error: 'द्विवचनम् is not permitted. Use एकवचनम् and बहुवचनम् only.',
      };
    }

    const section = input.section >= 1 && input.section <= 4 ? input.section : 1;
    const slug = `custom-${code.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${crypto.randomBytes(3).toString('hex')}`;
    const nextNumber = Math.max(0, ...this.exercises.map((e) => e.number)) + 1;
    const targetQ = Math.max(1, Math.min(25, Number(input.targetQuestionCount) || 10));

    const exercise: AbhyasaExercise = {
      id: slug as AbhyasaTopicId,
      number: nextNumber,
      section,
      code,
      titleDevanagari: titleDev,
      titleEnglish: titleEn,
      subtitle: String(input.subtitle ?? '').trim().slice(0, 200) || `Section ${section} custom practice topic`,
      coverImageUrl: '/src/assets/images/hero_sanskrit_playground_1795848750213.jpg',
      accentTheme: input.accentTheme || 'sky',
      status: 'draft',
      archived: false,
      targetQuestionCount: targetQ,
      sourceNote: 'Created in Developer Control Panel',
      questions: [],
      updatedAt: new Date().toISOString(),
    };

    this.exercises.push(exercise);
    this.saveExercises();
    return { ok: true, exercise, validation: validateAbhyasaExercise(exercise) };
  }

  public updateTopicMeta(
    exerciseId: string,
    patch: {
      section?: 1 | 2 | 3 | 4;
      code?: string;
      titleDevanagari?: string;
      titleEnglish?: string;
      subtitle?: string;
      targetQuestionCount?: number;
      accentTheme?: AbhyasaExercise['accentTheme'];
      archived?: boolean;
      sourceNote?: string;
    },
  ): { ok: true; exercise: AbhyasaExercise; validation: AbhyasaValidationReport } | { ok: false; status: number; error: string } {
    const exercise = this.exercises.find((e) => e.id === exerciseId);
    if (!exercise) return { ok: false, status: 404, error: 'Topic not found.' };

    const checkText = `${patch.titleDevanagari ?? ''} ${patch.subtitle ?? ''} ${patch.sourceNote ?? ''}`;
    if (containsDvivachana(checkText)) {
      return {
        ok: false,
        status: 422,
        error: 'द्विवचनम् is not permitted. Use एकवचनम् and बहुवचनम् only.',
      };
    }

    this.saveSnapshot(exercise);

    if (patch.section && patch.section >= 1 && patch.section <= 4) {
      exercise.section = patch.section;
    }
    if (typeof patch.code === 'string' && patch.code.trim()) {
      exercise.code = patch.code.trim().slice(0, 16);
    }
    if (typeof patch.titleDevanagari === 'string' && patch.titleDevanagari.trim()) {
      exercise.titleDevanagari = patch.titleDevanagari.trim().slice(0, 120);
    }
    if (typeof patch.titleEnglish === 'string' && patch.titleEnglish.trim()) {
      exercise.titleEnglish = patch.titleEnglish.trim().slice(0, 120);
    }
    if (typeof patch.subtitle === 'string') {
      exercise.subtitle = patch.subtitle.trim().slice(0, 220);
    }
    if (typeof patch.targetQuestionCount === 'number' && Number.isInteger(patch.targetQuestionCount)) {
      exercise.targetQuestionCount = Math.max(1, Math.min(25, patch.targetQuestionCount));
    }
    if (patch.accentTheme) {
      exercise.accentTheme = patch.accentTheme;
    }
    if (typeof patch.archived === 'boolean') {
      exercise.archived = patch.archived;
      if (patch.archived) {
        exercise.status = 'draft';
      }
    }
    if (typeof patch.sourceNote === 'string') {
      exercise.sourceNote = patch.sourceNote.trim().slice(0, 240);
    }
    exercise.updatedAt = new Date().toISOString();

    const validation = validateAbhyasaExercise(exercise);
    this.saveExercises();
    return { ok: true, exercise, validation };
  }

  public duplicateTopic(
    exerciseId: string,
  ): { ok: true; exercise: AbhyasaExercise; validation: AbhyasaValidationReport } | { ok: false; status: number; error: string } {
    const source = this.exercises.find((e) => e.id === exerciseId);
    if (!source) return { ok: false, status: 404, error: 'Topic not found.' };

    const clone: AbhyasaExercise = JSON.parse(JSON.stringify(source)) as AbhyasaExercise;
    const suffix = crypto.randomBytes(3).toString('hex');
    clone.id = `copy-${source.id}-${suffix}` as AbhyasaTopicId;
    clone.number = Math.max(0, ...this.exercises.map((e) => e.number)) + 1;
    clone.code = `${source.code}-copy`;
    clone.titleEnglish = `${source.titleEnglish} (Copy)`;
    clone.status = 'draft';
    clone.archived = false;
    clone.updatedAt = new Date().toISOString();
    clone.questions = clone.questions.map((q, idx) => ({
      ...q,
      id: `${clone.id}_q${idx + 1}`,
      order: idx + 1,
    }));

    this.exercises.push(clone);
    this.saveExercises();
    return { ok: true, exercise: clone, validation: validateAbhyasaExercise(clone) };
  }

  public reorderTopics(orderedIds: string[]): AbhyasaExercise[] {
    const byId = new Map(this.exercises.map((e) => [e.id as string, e]));
    const next: AbhyasaExercise[] = [];
    for (const id of orderedIds) {
      const ex = byId.get(id);
      if (ex) {
        next.push(ex);
        byId.delete(id);
      }
    }
    for (const rem of byId.values()) next.push(rem);
    this.exercises = next.map((e, idx) => ({ ...e, number: idx + 1 }));
    this.saveExercises();
    return this.exercises;
  }

  public deleteTopic(exerciseId: string): { ok: true; deletedId: string } | { ok: false; status: number; error: string } {
    const idx = this.exercises.findIndex((e) => e.id === exerciseId);
    if (idx < 0) return { ok: false, status: 404, error: 'Topic not found.' };
    this.exercises.splice(idx, 1);
    this.exercises = this.exercises.map((e, i) => ({ ...e, number: i + 1 }));
    this.saveExercises();
    return { ok: true, deletedId: exerciseId };
  }

  public restorePreviousTopicVersion(
    exerciseId: string,
  ): { ok: true; exercise: AbhyasaExercise; validation: AbhyasaValidationReport } | { ok: false; status: number; error: string } {
    const prev = this.previousSnapshots[exerciseId];
    if (!prev) {
      return { ok: false, status: 404, error: 'No previous saved version found for this topic.' };
    }
    const idx = this.exercises.findIndex((e) => e.id === exerciseId);
    if (idx < 0) return { ok: false, status: 404, error: 'Topic not found.' };

    const currentCopy = JSON.parse(JSON.stringify(this.exercises[idx])) as AbhyasaExercise;
    const restored: AbhyasaExercise = {
      ...prev,
      updatedAt: new Date().toISOString(),
    };
    this.exercises[idx] = restored;
    this.previousSnapshots[exerciseId] = currentCopy;
    this.saveExercises();
    return { ok: true, exercise: restored, validation: validateAbhyasaExercise(restored) };
  }

  public upsertQuestion(
    exerciseId: string,
    questionId: string,
    input: AbhyasaQuestion,
  ):
    | { ok: true; exercise: AbhyasaExercise; validation: AbhyasaValidationReport }
    | { ok: false; status: number; error: string } {
    const exercise = this.exercises.find((e) => e.id === exerciseId);
    if (!exercise) {
      return { ok: false, status: 404, error: 'Exercise not found.' };
    }

    if (!input || !Array.isArray(input.options) || input.options.length !== 4) {
      return { ok: false, status: 400, error: 'Question must include exactly 4 visual options.' };
    }

    const allMedia = [input.questionMedia, ...input.options.map((o) => o.media)];
    for (const m of allMedia) {
      if ((m.type === 'image' || m.type === 'video') && (!m.url || !isSafeMediaUrl(m.url))) {
        return {
          ok: false,
          status: 400,
          error: 'Media URL must be an uploaded library asset or a valid public HTTPS URL.',
        };
      }
      if (m.posterUrl && !isSafeMediaUrl(m.posterUrl)) {
        return { ok: false, status: 400, error: 'Video poster URL must be a valid public HTTPS URL.' };
      }
    }

    this.saveSnapshot(exercise);

    const sanitized: AbhyasaQuestion = {
      ...input,
      id: questionId.trim() || input.id || `q_${crypto.randomBytes(4).toString('hex')}`,
      questionSentence: String(input.questionSentence ?? '').trim().slice(0, 240),
      questionIast: input.questionIast?.trim().slice(0, 240),
      instructionEn: input.instructionEn?.trim().slice(0, 300),
      audioText: input.audioText?.trim().slice(0, 240),
      grammarNote: input.grammarNote?.trim().slice(0, 300),
      correctIndex:
        input.correctIndex === 0 ||
        input.correctIndex === 1 ||
        input.correctIndex === 2 ||
        input.correctIndex === 3
          ? input.correctIndex
          : 0,
      isSampleTemplate: Boolean(input.isSampleTemplate),
    };

    const existingIdx = exercise.questions.findIndex((q) => q.id === sanitized.id);
    if (existingIdx >= 0) {
      exercise.questions[existingIdx] = { ...sanitized, order: existingIdx + 1 };
    } else {
      const maxQ = exercise.targetQuestionCount || 25;
      if (exercise.questions.length >= maxQ) {
        return {
          ok: false,
          status: 400,
          error: `Exercise already has ${maxQ} questions. Increase target question count or remove an existing question first.`,
        };
      }
      exercise.questions.push({ ...sanitized, order: exercise.questions.length + 1 });
    }

    exercise.questions = exercise.questions.map((q, idx) => ({ ...q, order: idx + 1 }));
    exercise.updatedAt = new Date().toISOString();

    const validation = validateAbhyasaExercise(exercise);
    if (!validation.validForPublish && exercise.status === 'published') {
      exercise.status = 'draft';
    }
    this.saveExercises();

    return { ok: true, exercise, validation };
  }

  public deleteQuestion(
    exerciseId: string,
    questionId: string,
  ):
    | { ok: true; exercise: AbhyasaExercise; validation: AbhyasaValidationReport }
    | { ok: false; status: number; error: string } {
    const exercise = this.exercises.find((e) => e.id === exerciseId);
    if (!exercise) {
      return { ok: false, status: 404, error: 'Exercise not found.' };
    }
    this.saveSnapshot(exercise);
    const before = exercise.questions.length;
    exercise.questions = exercise.questions
      .filter((q) => q.id !== questionId)
      .map((q, idx) => ({ ...q, order: idx + 1 }));

    if (exercise.questions.length === before) {
      return { ok: false, status: 404, error: 'Question not found.' };
    }

    exercise.updatedAt = new Date().toISOString();
    const validation = validateAbhyasaExercise(exercise);
    if (!validation.validForPublish) {
      exercise.status = 'draft';
    }
    this.saveExercises();
    return { ok: true, exercise, validation };
  }

  public reorderQuestions(
    exerciseId: string,
    orderedIds: string[],
  ):
    | { ok: true; exercise: AbhyasaExercise; validation: AbhyasaValidationReport }
    | { ok: false; status: number; error: string } {
    const exercise = this.exercises.find((e) => e.id === exerciseId);
    if (!exercise) {
      return { ok: false, status: 404, error: 'Exercise not found.' };
    }
    this.saveSnapshot(exercise);

    const byId = new Map(exercise.questions.map((q) => [q.id, q]));
    const reordered: AbhyasaQuestion[] = [];
    for (const id of orderedIds) {
      const q = byId.get(id);
      if (q) {
        reordered.push(q);
        byId.delete(id);
      }
    }
    for (const remaining of byId.values()) {
      reordered.push(remaining);
    }

    exercise.questions = reordered.map((q, idx) => ({ ...q, order: idx + 1 }));
    exercise.updatedAt = new Date().toISOString();
    this.saveExercises();
    return { ok: true, exercise, validation: validateAbhyasaExercise(exercise) };
  }

  public setPublishStatus(
    exerciseId: AbhyasaTopicId | string,
    publish: boolean,
  ):
    | { ok: true; exercise: AbhyasaExercise; validation: AbhyasaValidationReport }
    | { ok: false; status: number; error: string; validation?: AbhyasaValidationReport } {
    const exercise = this.exercises.find((e) => e.id === exerciseId);
    if (!exercise) {
      return { ok: false, status: 404, error: 'Exercise not found.' };
    }

    const validation = validateAbhyasaExercise(exercise);
    if (publish && !validation.validForPublish) {
      return {
        ok: false,
        status: 422,
        error:
          validation.issues.find((i) => i.severity === 'error')?.message ||
          'Exercise failed validation checks and cannot be published yet.',
        validation,
      };
    }

    this.saveSnapshot(exercise);
    exercise.status = publish ? 'published' : 'draft';
    if (publish) exercise.archived = false;
    exercise.updatedAt = new Date().toISOString();
    this.saveExercises();
    return { ok: true, exercise, validation };
  }
}
