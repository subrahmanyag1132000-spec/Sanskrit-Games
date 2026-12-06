import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  DevVoiceRecordingAsset,
  ItemAudioSourceMode,
  PublishedVoiceOverrideEntry,
  RecordableItemType,
  RecordingFileVersion,
  RecordingWorkflowStatus,
} from '../shared/developerTypes.ts';

const MAX_RECORDING_BYTES = 10 * 1024 * 1024; // 10 MB cap per recorded clip

interface DetectedAudio {
  format: 'webm' | 'wav' | 'mp3' | 'ogg' | 'm4a';
  mimeType: string;
}

export function detectRecordingMagicBytes(buf: Buffer): DetectedAudio | null {
  if (buf.length < 16) return null;

  // WebM / Matroska EBML header: 1A 45 DF A3 (Chrome / Android / Edge MediaRecorder default)
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { format: 'webm', mimeType: 'audio/webm' };
  }

  // RIFF....WAVE
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x41 &&
    buf[10] === 0x56 &&
    buf[11] === 0x45
  ) {
    return { format: 'wav', mimeType: 'audio/wav' };
  }

  // OggS container (Firefox MediaRecorder default)
  if (buf[0] === 0x4f && buf[1] === 0x67 && buf[2] === 0x67 && buf[3] === 0x53) {
    return { format: 'ogg', mimeType: 'audio/ogg' };
  }

  // MP4 / M4A (Safari / iOS MediaRecorder default: 'ftyp' at offset 4)
  if (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
    return { format: 'm4a', mimeType: 'audio/mp4' };
  }

  // MP3 (ID3 tag or MPEG sync frame)
  if (
    (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) ||
    (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
  ) {
    return { format: 'mp3', mimeType: 'audio/mpeg' };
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

function normalizeText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export class DevVoiceRecordingStore {
  public readonly metadataFile: string;
  public readonly recordingsPublicDir: string;
  private records: DevVoiceRecordingAsset[] = [];

  constructor(rootDir: string) {
    const libraryDir = path.resolve(rootDir, 'audio-library');
    this.metadataFile = path.join(libraryDir, 'dev-recordings.json');
    this.recordingsPublicDir = path.resolve(rootDir, 'public', 'audio', 'dev-recordings');

    fs.mkdirSync(libraryDir, { recursive: true });
    fs.mkdirSync(this.recordingsPublicDir, { recursive: true });
    this.load();
  }

  private load(): void {
    try {
      if (fs.existsSync(this.metadataFile)) {
        const parsed = JSON.parse(fs.readFileSync(this.metadataFile, 'utf8'));
        if (Array.isArray(parsed)) {
          this.records = parsed as DevVoiceRecordingAsset[];
          return;
        }
      }
    } catch {
      // Start fresh if malformed
    }
    this.records = [];
  }

  private save(): void {
    const tmp = `${this.metadataFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.records, null, 2), 'utf8');
    fs.renameSync(tmp, this.metadataFile);
  }

  private resolveSafeRecordingPath(filename: string): string | null {
    if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) return null;
    const resolved = path.resolve(this.recordingsPublicDir, filename);
    const prefix = this.recordingsPublicDir.endsWith(path.sep)
      ? this.recordingsPublicDir
      : `${this.recordingsPublicDir}${path.sep}`;
    if (!resolved.startsWith(prefix)) return null;
    return resolved;
  }

  public listRecordings(filters?: {
    section?: string;
    topicId?: string;
    status?: string;
    itemType?: string;
    search?: string;
  }): DevVoiceRecordingAsset[] {
    return this.records.filter((r) => {
      if (filters?.section && filters.section !== 'all' && String(r.section) !== filters.section) {
        return false;
      }
      if (filters?.topicId && filters.topicId !== 'all' && r.topicId !== filters.topicId) {
        return false;
      }
      if (filters?.status && filters.status !== 'all' && r.workflowStatus !== filters.status) {
        return false;
      }
      if (filters?.itemType && filters.itemType !== 'all' && r.itemType !== filters.itemType) {
        return false;
      }
      if (filters?.search && filters.search.trim()) {
        const q = filters.search.trim().toLowerCase();
        return (
          r.sanskritText.toLowerCase().includes(q) ||
          r.label.toLowerCase().includes(q) ||
          r.itemKey.toLowerCase().includes(q) ||
          (r.topicCode?.toLowerCase().includes(q) ?? false) ||
          (r.englishHint?.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }

  public getById(id: string): DevVoiceRecordingAsset | undefined {
    return this.records.find((r) => r.id === id);
  }

  public getByItemKey(itemKey: string): DevVoiceRecordingAsset | undefined {
    return this.records.find((r) => r.itemKey === itemKey);
  }

  public readRecordingBuffer(id: string, version?: number): { buf: Buffer; mimeType: string; filename: string } | null {
    const rec = this.getById(id);
    if (!rec) return null;
    const fileVer =
      typeof version === 'number'
        ? rec.versions.find((v) => v.version === version) ?? rec.currentRecording
        : rec.currentRecording;
    if (!fileVer) return null;
    const fullPath = this.resolveSafeRecordingPath(fileVer.filename);
    if (!fullPath || !fs.existsSync(fullPath)) return null;
    try {
      return {
        buf: fs.readFileSync(fullPath),
        mimeType: fileVer.mimeType,
        filename: fileVer.filename,
      };
    } catch {
      return null;
    }
  }

  /**
   * Saves a direct microphone recording (or uploaded audio file) permanently to disk.
   * Strict workflow: newly uploaded recordings start as 'recorded' or 'pending_review' — NEVER auto-published!
   * Existing AI audio is never overwritten or deleted.
   */
  public saveRecording(params: {
    itemKey: string;
    section: 1 | 2 | 3 | 4 | 'general';
    topicId?: string;
    topicCode?: string;
    questionId?: string;
    optionIndex?: 0 | 1 | 2 | 3;
    itemType: RecordableItemType;
    label: string;
    sanskritText: string;
    englishHint?: string;
    audioBase64: string;
    durationSec?: number;
    recordedBy: string;
    notes?: string;
    submitForReview?: boolean;
  }): { ok: true; asset: DevVoiceRecordingAsset } | { ok: false; status: number; error: string } {
    const itemKey = params.itemKey.trim().slice(0, 180);
    const sanskritText = normalizeText(params.sanskritText).slice(0, 600);
    if (!itemKey || !sanskritText) {
      return { ok: false, status: 400, error: 'Missing itemKey or Sanskrit text for recording.' };
    }

    const cleanB64 = params.audioBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
    if (!cleanB64 || !/^[A-Za-z0-9+/=]+$/.test(cleanB64)) {
      return { ok: false, status: 400, error: 'Invalid base64 audio recording payload.' };
    }

    const buf = Buffer.from(cleanB64, 'base64');
    if (buf.length < 128) {
      return { ok: false, status: 400, error: 'Recording is empty or too short.' };
    }
    if (buf.length > MAX_RECORDING_BYTES) {
      return { ok: false, status: 413, error: 'Recording exceeds the 10 MB maximum file size.' };
    }

    const detected = detectRecordingMagicBytes(buf);
    if (!detected) {
      return {
        ok: false,
        status: 400,
        error: 'Unsupported audio recording format. Supported: WebM, WAV, OGG, MP4/M4A, MP3.',
      };
    }

    const nowIso = new Date().toISOString();
    let asset = this.records.find((r) => r.itemKey === itemKey);
    const nextVersion = asset
      ? Math.max(0, ...asset.versions.map((v) => v.version), asset.currentRecording?.version ?? 0) + 1
      : 1;

    const hashPart = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
    const slug = sanitizeSlug(itemKey) || 'voice-item';
    const filename = `${slug}-v${nextVersion}-${hashPart}.${detected.format}`;
    const targetPath = this.resolveSafeRecordingPath(filename);
    if (!targetPath) {
      return { ok: false, status: 400, error: 'Could not resolve safe storage path.' };
    }

    fs.writeFileSync(targetPath, buf);

    const fileVersion: RecordingFileVersion = {
      version: nextVersion,
      filename,
      publicUrl: `/audio/dev-recordings/${filename}`,
      storageRef: `public/audio/dev-recordings/${filename}`,
      mimeType: detected.mimeType,
      format: detected.format,
      durationSec: Math.max(0.1, Math.min(600, Number(params.durationSec) || 1)),
      sizeBytes: buf.length,
      recordedAt: nowIso,
      recordedBy: params.recordedBy || 'developer',
      notes: params.notes?.trim().slice(0, 240),
    };

    const nextStatus: RecordingWorkflowStatus = params.submitForReview ? 'pending_review' : 'recorded';

    if (asset) {
      asset.section = params.section;
      asset.topicId = params.topicId ?? asset.topicId;
      asset.topicCode = params.topicCode ?? asset.topicCode;
      asset.questionId = params.questionId ?? asset.questionId;
      asset.optionIndex = params.optionIndex ?? asset.optionIndex;
      asset.itemType = params.itemType;
      asset.label = params.label.trim().slice(0, 140) || asset.label;
      asset.sanskritText = sanskritText;
      asset.englishHint = params.englishHint?.trim().slice(0, 180) ?? asset.englishHint;
      asset.currentRecording = fileVersion;
      asset.versions = [fileVersion, ...asset.versions].slice(0, 12);
      asset.workflowStatus = nextStatus;
      asset.updatedAt = nowIso;
    } else {
      asset = {
        id: `devrec_${crypto.randomBytes(6).toString('hex')}`,
        itemKey,
        section: params.section,
        topicId: params.topicId,
        topicCode: params.topicCode,
        questionId: params.questionId,
        optionIndex: params.optionIndex,
        itemType: params.itemType,
        label: params.label.trim().slice(0, 140) || itemKey,
        sanskritText,
        englishHint: params.englishHint?.trim().slice(0, 180),
        audioSourceMode: 'ai_approved', // Remains on AI until developer approves & publishes
        workflowStatus: nextStatus,
        currentRecording: fileVersion,
        versions: [fileVersion],
        createdAt: nowIso,
        updatedAt: nowIso,
        approvedAt: null,
        publishedAt: null,
      };
      this.records.unshift(asset);
    }

    this.save();
    return { ok: true, asset };
  }

  /**
   * Transitions workflow status with strict safety:
   * - Cannot approve or publish if no recording exists.
   * - Cannot publish directly from 'recorded' or 'not_recorded' unless approved first (or approveAndPublish flag used after review).
   */
  public updateWorkflowStatus(
    id: string,
    targetStatus: RecordingWorkflowStatus,
    opts?: { audioSourceMode?: ItemAudioSourceMode },
  ): { ok: true; asset: DevVoiceRecordingAsset } | { ok: false; status: number; error: string } {
    const asset = this.records.find((r) => r.id === id);
    if (!asset) {
      return { ok: false, status: 404, error: 'Recording asset not found.' };
    }
    if (!asset.currentRecording && targetStatus !== 'not_recorded') {
      return { ok: false, status: 400, error: 'Record audio first before changing approval status.' };
    }
    if (
      targetStatus === 'published' &&
      asset.workflowStatus !== 'approved' &&
      asset.workflowStatus !== 'published'
    ) {
      return {
        ok: false,
        status: 422,
        error: 'Unapproved recordings cannot be published. Please listen and approve the recording first.',
      };
    }

    const nowIso = new Date().toISOString();
    asset.workflowStatus = targetStatus;
    if (targetStatus === 'approved') {
      asset.approvedAt = nowIso;
    } else if (targetStatus === 'published') {
      asset.approvedAt = asset.approvedAt ?? nowIso;
      asset.publishedAt = nowIso;
      asset.audioSourceMode = opts?.audioSourceMode ?? 'my_voice';
    } else if (targetStatus === 'recorded' || targetStatus === 'pending_review') {
      asset.publishedAt = null;
      if (asset.audioSourceMode === 'my_voice') {
        asset.audioSourceMode = 'ai_approved';
      }
    }
    asset.updatedAt = nowIso;
    this.save();
    return { ok: true, asset };
  }

  /**
   * Per-item audio source switcher: My recorded voice vs Existing approved AI recording.
   * Requires an approved/published recording before switching to 'my_voice'.
   */
  public setAudioSourceMode(
    id: string,
    mode: ItemAudioSourceMode,
  ): { ok: true; asset: DevVoiceRecordingAsset } | { ok: false; status: number; error: string } {
    const asset = this.records.find((r) => r.id === id);
    if (!asset) {
      return { ok: false, status: 404, error: 'Recording asset not found.' };
    }
    if (mode === 'my_voice') {
      if (!asset.currentRecording) {
        return {
          ok: false,
          status: 400,
          error: 'No recorded voice clip exists for this item yet.',
        };
      }
      if (asset.workflowStatus !== 'approved' && asset.workflowStatus !== 'published') {
        return {
          ok: false,
          status: 422,
          error: 'Please approve the recording before enabling "My Recorded Voice" for learners.',
        };
      }
      asset.workflowStatus = 'published';
      asset.publishedAt = asset.publishedAt ?? new Date().toISOString();
    }
    asset.audioSourceMode = mode;
    asset.updatedAt = new Date().toISOString();
    this.save();
    return { ok: true, asset };
  }

  /**
   * Restores a previous saved recording version without losing current history.
   */
  public restoreVersion(
    id: string,
    versionNumber: number,
  ): { ok: true; asset: DevVoiceRecordingAsset } | { ok: false; status: number; error: string } {
    const asset = this.records.find((r) => r.id === id);
    if (!asset) return { ok: false, status: 404, error: 'Recording asset not found.' };

    const target = asset.versions.find((v) => v.version === versionNumber);
    if (!target) return { ok: false, status: 404, error: 'Requested version not found.' };

    const fullPath = this.resolveSafeRecordingPath(target.filename);
    if (!fullPath || !fs.existsSync(fullPath)) {
      return { ok: false, status: 404, error: 'Audio file for that version is no longer on disk.' };
    }

    asset.currentRecording = target;
    asset.workflowStatus = 'pending_review';
    asset.audioSourceMode = 'ai_approved';
    asset.updatedAt = new Date().toISOString();
    this.save();
    return { ok: true, asset };
  }

  public deleteRecording(id: string): { ok: true; deletedId: string } | { ok: false; status: number; error: string } {
    const idx = this.records.findIndex((r) => r.id === id);
    if (idx < 0) return { ok: false, status: 404, error: 'Recording asset not found.' };

    const [removed] = this.records.splice(idx, 1);
    for (const ver of removed.versions) {
      const filePath = this.resolveSafeRecordingPath(ver.filename);
      if (filePath && fs.existsSync(filePath)) {
        try {
          fs.unlinkSync(filePath);
        } catch {
          // Non-fatal
        }
      }
    }
    this.save();
    return { ok: true, deletedId: removed.id };
  }

  /**
   * Returns ONLY published developer recordings whose audioSourceMode is 'my_voice'.
   * Unapproved / draft / AI-selected recordings are NEVER returned to learners.
   */
  public getPublishedVoiceManifest(): PublishedVoiceOverrideEntry[] {
    const out: PublishedVoiceOverrideEntry[] = [];
    for (const rec of this.records) {
      if (
        rec.workflowStatus === 'published' &&
        rec.audioSourceMode === 'my_voice' &&
        rec.currentRecording
      ) {
        const filePath = this.resolveSafeRecordingPath(rec.currentRecording.filename);
        if (filePath && fs.existsSync(filePath)) {
          out.push({
            itemKey: rec.itemKey,
            sanskritText: rec.sanskritText,
            publicUrl: rec.currentRecording.publicUrl,
            mimeType: rec.currentRecording.mimeType,
            version: rec.currentRecording.version,
            assetId: rec.id,
            updatedAt: rec.updatedAt,
          });
        }
      }
    }
    return out;
  }

  public getStats() {
    let recorded = 0;
    let pendingReview = 0;
    let approved = 0;
    let publishedMyVoice = 0;
    for (const r of this.records) {
      if (r.workflowStatus === 'recorded') recorded += 1;
      if (r.workflowStatus === 'pending_review') pendingReview += 1;
      if (r.workflowStatus === 'approved') approved += 1;
      if (r.workflowStatus === 'published') {
        approved += 1;
        if (r.audioSourceMode === 'my_voice') publishedMyVoice += 1;
      }
    }
    return {
      totalItems: this.records.length,
      recorded,
      pendingReview,
      approved,
      publishedMyVoice,
    };
  }
}
