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

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB

interface DetectedMedia {
  mediaType: 'image' | 'video';
  ext: 'png' | 'jpg' | 'webp' | 'mp4';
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

  return null;
}

export class AbhyasaStore {
  public readonly libraryDir: string;
  public readonly filesDir: string;
  private readonly exercisesFile: string;
  private readonly assetsFile: string;
  private exercises: AbhyasaExercise[] = [];
  private assets: AbhyasaAssetItem[] = [];

  constructor(rootDir: string) {
    this.libraryDir = path.resolve(rootDir, 'abhyasa-library');
    this.filesDir = path.join(this.libraryDir, 'files');
    this.exercisesFile = path.join(this.libraryDir, 'exercises.json');
    this.assetsFile = path.join(this.libraryDir, 'assets.json');

    fs.mkdirSync(this.filesDir, { recursive: true });
    this.loadOrSeed();
  }

  private loadOrSeed(): void {
    const seeded = createSeedAbhyasaExercises();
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

      let needsSave = parsedDisk.length !== seeded.length;
      this.exercises = seeded.map((seedEx) => {
        const saved = diskById.get(seedEx.id);
        if (!saved) {
          needsSave = true;
          return seedEx;
        }
        // Migrate legacy Topic 1.1 (25Q -> curated 6Q) automatically
        if (seedEx.id === 'intro-names' && saved.questions.length > 7) {
          needsSave = true;
          return seedEx;
        }
        // Sync curriculum metadata (section, code, number, targetQuestionCount, titles) and clean question-only audioText
        const seedQuestionsById = new Map(seedEx.questions.map((q) => [q.id, q]));
        const syncedQuestions = Array.isArray(saved.questions)
          ? saved.questions.map((savedQ) => {
              const seedQ = seedQuestionsById.get(savedQ.id);
              if (
                seedQ &&
                seedQ.audioText &&
                savedQ.audioText !== seedQ.audioText &&
                savedQ.questionSentence === seedQ.questionSentence
              ) {
                needsSave = true;
                return { ...savedQ, audioText: seedQ.audioText };
              }
              return savedQ;
            })
          : seedEx.questions;

        const merged: AbhyasaExercise = {
          ...seedEx,
          questions: syncedQuestions,
          status: saved.status ?? seedEx.status,
          sourceNote: saved.sourceNote ?? seedEx.sourceNote,
          updatedAt: saved.updatedAt ?? seedEx.updatedAt,
        };
        if (
          saved.section !== seedEx.section ||
          saved.code !== seedEx.code ||
          saved.number !== seedEx.number ||
          saved.targetQuestionCount !== seedEx.targetQuestionCount ||
          saved.titleDevanagari !== seedEx.titleDevanagari
        ) {
          needsSave = true;
        }
        return merged;
      });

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
  }

  private saveExercises(): void {
    const tmp = `${this.exercisesFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.exercises, null, 2), 'utf8');
    fs.renameSync(tmp, this.exercisesFile);
  }

  private saveAssets(): void {
    const tmp = `${this.assetsFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.assets, null, 2), 'utf8');
    fs.renameSync(tmp, this.assetsFile);
  }

  public listExercisesWithValidation(): {
    exercise: AbhyasaExercise;
    validation: AbhyasaValidationReport;
  }[] {
    return this.exercises.map((exercise) => ({
      exercise,
      validation: validateAbhyasaExercise(exercise),
    }));
  }

  public listPublicExercises(): AbhyasaExercise[] {
    return this.exercises;
  }

  public getExercise(id: string): AbhyasaExercise | undefined {
    return this.exercises.find((e) => e.id === id);
  }

  public listAssets(): AbhyasaAssetItem[] {
    return this.assets;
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
        error: 'Unsupported media file. Upload a valid PNG, JPEG, WebP image or MP4 video.',
      };
    }

    const maxBytes = detected.mediaType === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (buf.length > maxBytes) {
      return {
        ok: false,
        status: 413,
        error:
          detected.mediaType === 'video'
            ? 'MP4 video exceeds the 25 MB upload limit.'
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

    // Deduplicate identical uploaded files automatically
    const existing = this.assets.find((a) => a.filename === filename);
    if (existing && fs.existsSync(targetPath)) {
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
      uploadedAt: new Date().toISOString(),
    };

    this.assets.unshift(asset);
    this.saveAssets();
    return { ok: true, asset };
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

    // Security check on all URLs inside question and options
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
          error: `Exercise already has ${maxQ} questions. Edit or remove an existing question first.`,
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

    const byId = new Map(exercise.questions.map((q) => [q.id, q]));
    const reordered: AbhyasaQuestion[] = [];
    for (const id of orderedIds) {
      const q = byId.get(id);
      if (q) {
        reordered.push(q);
        byId.delete(id);
      }
    }
    // Append any omitted questions safely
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

    exercise.status = publish ? 'published' : 'draft';
    exercise.updatedAt = new Date().toISOString();
    this.saveExercises();
    return { ok: true, exercise, validation };
  }
}
