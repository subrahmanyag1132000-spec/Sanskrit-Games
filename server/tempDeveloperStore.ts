import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  DeveloperRole,
  DeveloperSubmission,
  ExistingAssetSnapshot,
  ProposedContentPayload,
  PublishedBackupMetadata,
  StagedAssetKind,
  StagedFileMetadata,
  SubmissionChangeType,
  SubmissionStatus,
  TempDeveloperAccessEvaluation,
  TempDeveloperAccessPolicy,
  TempDeveloperAuditAction,
  TempDeveloperAuditEvent,
} from '../shared/tempDeveloperTypes.ts';
import {
  SUPER_ADMIN_EMAIL,
  TEMPORARY_DEVELOPER_EMAIL,
} from './developerAccessControl.ts';
import { detectRecordingMagicBytes } from './devVoiceRecordingStore.ts';
import { safeAtomicWriteText, safeMkdirSync, safeReadTextFile } from './safeFs.ts';
import {
  detectSafeAnimationAsset,
  detectVisualMagicBytes,
} from './contextualMediaStore.ts';
import { containsDvivachana } from './developerCmsStore.ts';

const MAX_STAGED_AUDIO_BYTES = 12 * 1024 * 1024; // 12 MB
const MAX_STAGED_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB
const MAX_STAGED_ANIMATION_BYTES = 4 * 1024 * 1024; // 4 MB
const MAX_STAGED_VIDEO_BYTES = 24 * 1024 * 1024; // 24 MB
const MAX_AUDIT_ENTRIES = 1000;
const PREVIEW_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes

const VALID_CHANGE_TYPES: ReadonlySet<SubmissionChangeType> = new Set([
  'vocabulary_audio',
  'question_audio',
  'answer_audio',
  'image_asset',
  'animation_asset',
  'learning_asset',
  'proposed_vocabulary',
  'proposed_content',
]);

interface PersistedTempDeveloperState {
  version: 1;
  previewSigningSecret: string;
  policy: TempDeveloperAccessPolicy;
  submissions: DeveloperSubmission[];
  auditLog: TempDeveloperAuditEvent[];
  updatedAt: string;
}

export interface StagedUploadInput {
  originalFilename: string;
  base64Data: string;
  kind?: Exclude<StagedAssetKind, 'content'>;
  durationSec?: number;
}

export interface PublishHandlerResult {
  ok: true;
  backup: PublishedBackupMetadata;
}

export interface PublishHandlerError {
  ok: false;
  status: number;
  error: string;
}

export type SubmissionPublisherFn = (
  submission: DeveloperSubmission,
  readStagedFile: (submissionId: string, fileId: string) => Buffer | null,
  saveBackupFile: (submissionId: string, filename: string, buf: Buffer) => string,
) => PublishHandlerResult | PublishHandlerError;

export type SubmissionRollbackFn = (
  submission: DeveloperSubmission,
  readBackupFile: (submissionId: string, backupFilename: string) => Buffer | null,
) => { ok: true } | { ok: false; status: number; error: string };

function decodeBase64Payload(raw: string): Buffer | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  if (!clean || !/^[A-Za-z0-9+/=]+$/.test(clean)) return null;
  try {
    return Buffer.from(clean, 'base64');
  } catch {
    return null;
  }
}

function sanitizeFilename(raw: string, fallbackExt: string): string {
  const base = path.basename(String(raw || 'upload')).replace(/[^a-zA-Z0-9._-]/g, '_');
  const trimmed = base.replace(/^\.+/, '').slice(0, 80) || `asset.${fallbackExt}`;
  return trimmed;
}

function validateAndDetectStagedFile(
  changeType: SubmissionChangeType,
  upload: StagedUploadInput,
):
  | {
      ok: true;
      buf: Buffer;
      kind: Exclude<StagedAssetKind, 'content'>;
      format: string;
      mimeType: string;
      safeOriginalFilename: string;
    }
  | { ok: false; status: number; error: string } {
  const buf = decodeBase64Payload(upload.base64Data);
  if (!buf || buf.length < 16) {
    return { ok: false, status: 400, error: 'Uploaded file is empty or invalid base64.' };
  }

  const expectsAudio =
    upload.kind === 'audio' ||
    changeType === 'vocabulary_audio' ||
    changeType === 'question_audio' ||
    changeType === 'answer_audio';

  if (expectsAudio) {
    if (buf.length < 64) {
      return { ok: false, status: 400, error: 'Audio file is too short or empty.' };
    }
    if (buf.length > MAX_STAGED_AUDIO_BYTES) {
      return { ok: false, status: 413, error: 'Audio file exceeds the 12 MB maximum limit.' };
    }
    const detected = detectRecordingMagicBytes(buf);
    if (!detected) {
      return {
        ok: false,
        status: 400,
        error: 'Unsupported audio format. Allowed: WAV, MP3, OGG, WebM, M4A/MP4.',
      };
    }
    return {
      ok: true,
      buf,
      kind: 'audio',
      format: detected.format,
      mimeType: detected.mimeType,
      safeOriginalFilename: sanitizeFilename(upload.originalFilename, detected.format),
    };
  }

  if (upload.kind === 'animation' || changeType === 'animation_asset') {
    if (buf.length > MAX_STAGED_ANIMATION_BYTES) {
      return { ok: false, status: 413, error: 'Animation file exceeds the 4 MB maximum limit.' };
    }
    const detected = detectSafeAnimationAsset(buf);
    if (!detected) {
      return {
        ok: false,
        status: 400,
        error: 'Unsupported or unsafe animation file. Allowed: animated WebP, GIF, script-free SVG, WebM, or MP4.',
      };
    }
    return {
      ok: true,
      buf,
      kind: 'animation',
      format: detected.ext,
      mimeType: detected.mimeType,
      safeOriginalFilename: sanitizeFilename(upload.originalFilename, detected.ext),
    };
  }

  // Image or learning asset (image, safe SVG animation, or short video)
  const visual = detectVisualMagicBytes(buf);
  if (visual && visual.kind === 'image') {
    if (buf.length > MAX_STAGED_IMAGE_BYTES) {
      return { ok: false, status: 413, error: 'Image exceeds the 12 MB maximum limit.' };
    }
    return {
      ok: true,
      buf,
      kind: 'image',
      format: visual.ext,
      mimeType: visual.mimeType,
      safeOriginalFilename: sanitizeFilename(upload.originalFilename, visual.ext),
    };
  }

  if (visual && visual.kind === 'video') {
    if (buf.length > MAX_STAGED_VIDEO_BYTES) {
      return { ok: false, status: 413, error: 'Video exceeds the 24 MB maximum limit.' };
    }
    return {
      ok: true,
      buf,
      kind: 'video',
      format: visual.ext,
      mimeType: visual.mimeType,
      safeOriginalFilename: sanitizeFilename(upload.originalFilename, visual.ext),
    };
  }

  // Allow safe script-free SVG for images/learning assets as well
  const svgCheck = detectSafeAnimationAsset(buf);
  if (svgCheck && svgCheck.ext === 'svg') {
    if (buf.length > MAX_STAGED_ANIMATION_BYTES) {
      return { ok: false, status: 413, error: 'SVG file exceeds the 4 MB limit.' };
    }
    return {
      ok: true,
      buf,
      kind: changeType === 'image_asset' ? 'image' : 'animation',
      format: 'svg',
      mimeType: 'image/svg+xml',
      safeOriginalFilename: sanitizeFilename(upload.originalFilename, 'svg'),
    };
  }

  return {
    ok: false,
    status: 400,
    error: 'Unsupported file format. Please upload valid audio (WAV/MP3/OGG/WebM/M4A), image (PNG/JPG/WebP/GIF/SVG), or animation (WebP/GIF/SVG/WebM/MP4).',
  };
}

function getLocalIsoDatePrefix(iso: string): string {
  return iso.slice(0, 10);
}

/**
 * Private isolated Staging & Owner Approval Store for Temporary Developer workflow.
 * - Stored strictly OUTSIDE `public/` inside `developer-staging/` so NO unapproved file is ever publicly accessible.
 * - Enforces Draft -> Submitted -> Pending Approval -> Approved / Rejected -> Published lifecycle.
 * - Maintains backups of replaced production files for clean Super Admin rollback.
 * - Maintains an append-only audit log including all unauthorized/blocked attempts.
 */
export class TempDeveloperStore {
  public readonly baseDir: string;
  public readonly filesDir: string;
  public readonly backupsDir: string;
  public readonly stateFile: string;
  private state: PersistedTempDeveloperState;

  constructor(rootDir: string) {
    this.baseDir = path.resolve(rootDir, 'developer-staging');
    this.filesDir = path.join(this.baseDir, 'files');
    this.backupsDir = path.join(this.baseDir, 'backups');
    this.stateFile = path.join(this.baseDir, 'state.json');

    safeMkdirSync(this.filesDir);
    safeMkdirSync(this.backupsDir);

    this.state = this.loadOrInit();
  }

  private createDefaultPolicy(nowIso: string): TempDeveloperAccessPolicy {
    return {
      email: TEMPORARY_DEVELOPER_EMAIL,
      role: 'TEMPORARY_DEVELOPER',
      enabled: true,
      revoked: false,
      revokedAt: null,
      revokedBy: null,
      expiresAt: null,
      updatedAt: nowIso,
      updatedBy: SUPER_ADMIN_EMAIL,
      notes: 'Staging-only access. Every upload requires owner approval before publishing.',
    };
  }

  private loadOrInit(): PersistedTempDeveloperState {
    const nowIso = new Date().toISOString();
    try {
      const rawText = safeReadTextFile(this.stateFile);
      if (rawText) {
        const parsed = JSON.parse(rawText) as Partial<PersistedTempDeveloperState>;
        if (parsed && typeof parsed === 'object') {
          const policy = parsed.policy && typeof parsed.policy === 'object'
            ? {
                ...this.createDefaultPolicy(nowIso),
                ...parsed.policy,
                email: TEMPORARY_DEVELOPER_EMAIL,
                role: 'TEMPORARY_DEVELOPER' as const,
              }
            : this.createDefaultPolicy(nowIso);
          return {
            version: 1,
            previewSigningSecret:
              typeof parsed.previewSigningSecret === 'string' && parsed.previewSigningSecret.length >= 32
                ? parsed.previewSigningSecret
                : crypto.randomBytes(32).toString('hex'),
            policy,
            submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
            auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : nowIso,
          };
        }
      }
    } catch {
      // Fallback to fresh initialized state
    }

    const fresh: PersistedTempDeveloperState = {
      version: 1,
      previewSigningSecret: crypto.randomBytes(32).toString('hex'),
      policy: this.createDefaultPolicy(nowIso),
      submissions: [],
      auditLog: [],
      updatedAt: nowIso,
    };
    this.state = fresh;
    this.save();
    return fresh;
  }

  private save(): void {
    this.state.updatedAt = new Date().toISOString();
    safeAtomicWriteText(this.stateFile, JSON.stringify(this.state, null, 2));
  }

  private resolveSafeSubPath(parentDir: string, subFolder: string, filename: string): string | null {
    if (!/^[a-zA-Z0-9_-]+$/.test(subFolder)) return null;
    if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) return null;
    const subDir = path.resolve(parentDir, subFolder);
    const parentPrefix = parentDir.endsWith(path.sep) ? parentDir : `${parentDir}${path.sep}`;
    if (!subDir.startsWith(parentPrefix)) return null;
    const resolved = path.resolve(subDir, filename);
    const subPrefix = subDir.endsWith(path.sep) ? subDir : `${subDir}${path.sep}`;
    if (!resolved.startsWith(subPrefix)) return null;
    return resolved;
  }

  // ---- Access Policy & Revocation / Expiry ----

  public evaluateTempAccess(nowMs = Date.now()): TempDeveloperAccessEvaluation {
    const policy = { ...this.state.policy };
    if (policy.revoked) {
      return { isActive: false, reason: 'revoked', policy };
    }
    if (!policy.enabled) {
      return { isActive: false, reason: 'disabled', policy };
    }
    if (policy.expiresAt) {
      const expMs = Date.parse(policy.expiresAt);
      if (Number.isFinite(expMs) && nowMs >= expMs) {
        return { isActive: false, reason: 'expired', policy };
      }
    }
    return { isActive: true, reason: 'active', policy };
  }

  public updateAccessPolicy(
    patch: {
      enabled?: boolean;
      revoked?: boolean;
      expiresAt?: string | null;
      notes?: string;
    },
    actor: { email: string; uid: string },
  ): { ok: true; evaluation: TempDeveloperAccessEvaluation } | { ok: false; status: number; error: string } {
    const nowIso = new Date().toISOString();
    const prevRevoked = this.state.policy.revoked;

    if (patch.expiresAt !== undefined) {
      if (patch.expiresAt === null || patch.expiresAt === '') {
        this.state.policy.expiresAt = null;
      } else {
        const parsed = Date.parse(patch.expiresAt);
        if (!Number.isFinite(parsed)) {
          return { ok: false, status: 400, error: 'Invalid expiry date/time format.' };
        }
        this.state.policy.expiresAt = new Date(parsed).toISOString();
      }
    }

    if (typeof patch.enabled === 'boolean') {
      this.state.policy.enabled = patch.enabled;
    }

    if (typeof patch.revoked === 'boolean') {
      this.state.policy.revoked = patch.revoked;
      if (patch.revoked) {
        this.state.policy.revokedAt = nowIso;
        this.state.policy.revokedBy = actor.email;
        this.state.policy.enabled = false;
      } else {
        this.state.policy.revokedAt = null;
        this.state.policy.revokedBy = null;
        if (patch.enabled === undefined) {
          this.state.policy.enabled = true;
        }
      }
    }

    if (typeof patch.notes === 'string') {
      this.state.policy.notes = patch.notes.trim().slice(0, 300);
    }

    this.state.policy.updatedAt = nowIso;
    this.state.policy.updatedBy = actor.email;

    const action: TempDeveloperAuditAction =
      patch.revoked === true && !prevRevoked
        ? 'revoke_access'
        : patch.revoked === false && prevRevoked
          ? 'restore_access'
          : 'update_access_policy';

    const evalAfter = this.evaluateTempAccess();
    this.recordAuditEvent({
      action,
      actorEmail: actor.email,
      actorUid: actor.uid,
      actorRole: 'SUPER_ADMIN',
      allowed: true,
      targetId: TEMPORARY_DEVELOPER_EMAIL,
      summary:
        action === 'revoke_access'
          ? `Immediately revoked Temporary Developer access for ${TEMPORARY_DEVELOPER_EMAIL}. Existing submissions remain preserved.`
          : action === 'restore_access'
            ? `Restored Temporary Developer access for ${TEMPORARY_DEVELOPER_EMAIL}.`
            : `Updated Temporary Developer access policy (status: ${evalAfter.reason}, expiry: ${this.state.policy.expiresAt ?? 'none'}).`,
    });

    this.save();
    return { ok: true, evaluation: evalAfter };
  }

  // ---- Audit Logging ----

  public recordAuditEvent(
    event: Omit<TempDeveloperAuditEvent, 'id' | 'timestamp'>,
  ): TempDeveloperAuditEvent {
    const entry: TempDeveloperAuditEvent = {
      id: `td_aud_${crypto.randomBytes(6).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...event,
    };
    this.state.auditLog = [entry, ...this.state.auditLog].slice(0, MAX_AUDIT_ENTRIES);
    this.save();
    return entry;
  }

  public listAuditEvents(limit = 200): TempDeveloperAuditEvent[] {
    return this.state.auditLog.slice(0, Math.max(1, Math.min(MAX_AUDIT_ENTRIES, limit)));
  }

  // ---- Signed Short-Lived Staging Preview Tokens (for private <audio>/<img> tags) ----

  public signPreviewToken(params: {
    submissionId: string;
    fileId: string;
    viewerUid: string;
    viewerRole: DeveloperRole;
    ttlMs?: number;
  }): string {
    const exp = Date.now() + (params.ttlMs ?? PREVIEW_TOKEN_TTL_MS);
    const payload = `${params.submissionId}|${params.fileId}|${params.viewerUid}|${params.viewerRole}|${exp}`;
    const sig = crypto
      .createHmac('sha256', this.state.previewSigningSecret)
      .update(payload)
      .digest('base64url');
    return `${Buffer.from(payload, 'utf8').toString('base64url')}.${sig}`;
  }

  public verifyPreviewToken(
    token: string,
    expectedSubmissionId: string,
    expectedFileId: string,
  ): { valid: true; viewerUid: string; viewerRole: DeveloperRole } | { valid: false } {
    if (!token || typeof token !== 'string' || !token.includes('.')) return { valid: false };
    const [b64Payload, sig] = token.split('.');
    if (!b64Payload || !sig) return { valid: false };

    let payload = '';
    try {
      payload = Buffer.from(b64Payload, 'base64url').toString('utf8');
    } catch {
      return { valid: false };
    }

    const expectedSig = crypto
      .createHmac('sha256', this.state.previewSigningSecret)
      .update(payload)
      .digest('base64url');

    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false };
    }

    const parts = payload.split('|');
    if (parts.length !== 5) return { valid: false };
    const [subId, fileId, viewerUid, viewerRole, expStr] = parts;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || Date.now() > exp) return { valid: false };
    if (subId !== expectedSubmissionId || fileId !== expectedFileId) return { valid: false };
    if (viewerRole !== 'SUPER_ADMIN' && viewerRole !== 'TEMPORARY_DEVELOPER') {
      return { valid: false };
    }

    return { valid: true, viewerUid, viewerRole };
  }

  public hydrateSubmissionPreviewUrls(
    submission: DeveloperSubmission,
    viewer: { uid: string; role: DeveloperRole },
  ): DeveloperSubmission {
    return {
      ...submission,
      canRollback: Boolean(
        submission.status === 'Published' &&
          submission.backup &&
          !submission.backup.rolledBackAt,
      ),
      files: submission.files.map((f) => {
        const token = this.signPreviewToken({
          submissionId: submission.id,
          fileId: f.fileId,
          viewerUid: viewer.uid,
          viewerRole: viewer.role,
        });
        return {
          ...f,
          previewUrl: `/api/dev-staging/media/${encodeURIComponent(submission.id)}/${encodeURIComponent(f.fileId)}?pt=${encodeURIComponent(token)}`,
        };
      }),
    };
  }

  // ---- File Read / Write inside Isolated Staging & Backups ----

  public readStagedFile(
    submissionId: string,
    fileId: string,
  ): { buf: Buffer; meta: StagedFileMetadata } | null {
    const sub = this.state.submissions.find((s) => s.id === submissionId);
    if (!sub) return null;
    const meta = sub.files.find((f) => f.fileId === fileId);
    if (!meta) return null;
    const filePath = this.resolveSafeSubPath(this.filesDir, submissionId, meta.storedFilename);
    if (!filePath || !fs.existsSync(filePath)) return null;
    try {
      return { buf: fs.readFileSync(filePath), meta };
    } catch {
      return null;
    }
  }

  private writeStagedFile(
    submissionId: string,
    changeType: SubmissionChangeType,
    upload: StagedUploadInput,
  ): { ok: true; meta: StagedFileMetadata } | { ok: false; status: number; error: string } {
    const validated = validateAndDetectStagedFile(changeType, upload);
    if (!validated.ok) return validated;

    const fileId = `sf_${crypto.randomBytes(6).toString('hex')}`;
    const sha256 = crypto.createHash('sha256').update(validated.buf).digest('hex');
    const storedFilename = `${fileId}-${sha256.slice(0, 10)}.${validated.format}`;

    const subDir = path.join(this.filesDir, submissionId);
    fs.mkdirSync(subDir, { recursive: true });
    const fullPath = this.resolveSafeSubPath(this.filesDir, submissionId, storedFilename);
    if (!fullPath) {
      return { ok: false, status: 400, error: 'Could not construct safe staging file path.' };
    }

    const tmp = `${fullPath}.tmp`;
    fs.writeFileSync(tmp, validated.buf);
    fs.renameSync(tmp, fullPath);

    return {
      ok: true,
      meta: {
        fileId,
        originalFilename: validated.safeOriginalFilename,
        storedFilename,
        kind: validated.kind,
        mimeType: validated.mimeType,
        format: validated.format,
        sizeBytes: validated.buf.length,
        sha256,
        durationSec:
          typeof upload.durationSec === 'number' && Number.isFinite(upload.durationSec)
            ? Math.max(0.1, Math.min(600, Number(upload.durationSec.toFixed(2))))
            : undefined,
        uploadedAt: new Date().toISOString(),
      },
    };
  }

  private saveBackupFile(submissionId: string, filename: string, buf: Buffer): string {
    const safeName = sanitizeFilename(filename, 'bak');
    const stored = `bak_${Date.now().toString(36)}_${safeName}`;
    const dir = path.join(this.backupsDir, submissionId);
    fs.mkdirSync(dir, { recursive: true });
    const target = this.resolveSafeSubPath(this.backupsDir, submissionId, stored);
    if (!target) {
      throw new Error('Invalid backup filename');
    }
    const tmp = `${target}.tmp`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, target);
    return stored;
  }

  private readBackupFile(submissionId: string, backupFilename: string): Buffer | null {
    const full = this.resolveSafeSubPath(this.backupsDir, submissionId, backupFilename);
    if (!full || !fs.existsSync(full)) return null;
    try {
      return fs.readFileSync(full);
    } catch {
      return null;
    }
  }

  // ---- Temporary Developer Draft / Upload / Submission Workflows ----

  public createDraftSubmission(params: {
    developerEmail: string;
    developerUid: string;
    developerRole: DeveloperRole;
    changeType: SubmissionChangeType;
    targetItemKey: string;
    targetSection?: string;
    targetTopic?: string;
    targetLabel?: string;
    sanskritWordOrText: string;
    englishMeaning?: string;
    questionText?: string;
    answerText?: string;
    audioId?: string;
    notes?: string;
    upload?: StagedUploadInput | null;
    proposedContent?: ProposedContentPayload | null;
    existingAsset?: ExistingAssetSnapshot | null;
    submitImmediately?: boolean;
  }): { ok: true; submission: DeveloperSubmission } | { ok: false; status: number; error: string } {
    if (!VALID_CHANGE_TYPES.has(params.changeType)) {
      return { ok: false, status: 400, error: 'Invalid submission change type.' };
    }

    const sanskritWordOrText = String(params.sanskritWordOrText ?? '').trim().slice(0, 600);
    if (!sanskritWordOrText) {
      return { ok: false, status: 400, error: 'Sanskrit word, question, or content text is required.' };
    }

    // Enforce ShabdaFun curriculum rule (Ekavacanam & Bahuvacanam only — no Dvivachana)
    const combinedDvivachanaCheck = [
      sanskritWordOrText,
      params.questionText ?? '',
      params.answerText ?? '',
      params.proposedContent?.sanskritText ?? '',
      params.proposedContent?.singularForm ?? '',
      params.proposedContent?.pluralForm ?? '',
      params.proposedContent?.grammarNote ?? '',
    ].join(' ');
    if (containsDvivachana(combinedDvivachanaCheck)) {
      return {
        ok: false,
        status: 422,
        error: 'द्विवचनम् forms are not permitted in ShabdaFun. Please use एकवचनम् and बहुवचनम् only.',
      };
    }

    const isContentProposal =
      params.changeType === 'proposed_vocabulary' || params.changeType === 'proposed_content';
    if (!isContentProposal && !params.upload) {
      return {
        ok: false,
        status: 400,
        error: 'Please attach an audio, image, or animation file for this asset submission.',
      };
    }
    if (isContentProposal && (!params.proposedContent || !params.proposedContent.title?.trim())) {
      return {
        ok: false,
        status: 400,
        error: 'Proposed vocabulary/content requires a title, Sanskrit text, and English meaning.',
      };
    }

    const submissionId = `sub_${crypto.randomBytes(6).toString('hex')}`;
    const files: StagedFileMetadata[] = [];

    if (params.upload) {
      const stored = this.writeStagedFile(submissionId, params.changeType, params.upload);
      if (!stored.ok) return stored;
      files.push(stored.meta);
    }

    const nowIso = new Date().toISOString();
    const targetItemKey =
      String(params.targetItemKey ?? '').trim().slice(0, 180) ||
      `proposed:${submissionId}`;

    const initialHistory: DeveloperSubmission['statusHistory'] = [
      {
        from: null,
        to: 'Draft',
        at: nowIso,
        byEmail: params.developerEmail,
        byRole: params.developerRole,
        note: 'Created in private staging area',
      },
    ];

    let status: SubmissionStatus = 'Draft';
    let submittedAt: string | null = null;

    if (params.submitImmediately) {
      initialHistory.push(
        {
          from: 'Draft',
          to: 'Submitted',
          at: nowIso,
          byEmail: params.developerEmail,
          byRole: params.developerRole,
          note: 'Submitted for owner approval',
        },
        {
          from: 'Submitted',
          to: 'Pending Approval',
          at: nowIso,
          byEmail: params.developerEmail,
          byRole: params.developerRole,
          note: 'Queued in owner daily approval dashboard',
        },
      );
      status = 'Pending Approval';
      submittedAt = nowIso;
    }

    const submission: DeveloperSubmission = {
      id: submissionId,
      batchId: null,
      developerEmail: params.developerEmail,
      developerUid: params.developerUid,
      createdAt: nowIso,
      updatedAt: nowIso,
      submittedAt,
      reviewedAt: null,
      reviewedBy: null,
      publishedAt: null,
      publishedBy: null,
      changeType: params.changeType,
      status,
      targetItemKey,
      targetSection: String(params.targetSection ?? '').trim().slice(0, 80) || 'General',
      targetTopic: String(params.targetTopic ?? '').trim().slice(0, 100) || 'Staging',
      targetLabel: String(params.targetLabel ?? '').trim().slice(0, 140) || sanskritWordOrText.slice(0, 80),
      sanskritWordOrText,
      englishMeaning: params.englishMeaning?.trim().slice(0, 260) || undefined,
      questionText: params.questionText?.trim().slice(0, 400) || undefined,
      answerText: params.answerText?.trim().slice(0, 300) || undefined,
      audioId: params.audioId?.trim().slice(0, 120) || undefined,
      notes: params.notes?.trim().slice(0, 400) || undefined,
      rejectionReason: null,
      reviewerNotes: null,
      files,
      proposedContent: params.proposedContent
        ? {
            ...params.proposedContent,
            title: params.proposedContent.title.trim().slice(0, 140),
            sanskritText: (params.proposedContent.sanskritText || sanskritWordOrText).trim().slice(0, 600),
            englishMeaning: (params.proposedContent.englishMeaning || params.englishMeaning || '').trim().slice(0, 300),
            iast: params.proposedContent.iast?.trim().slice(0, 300) || undefined,
            singularForm: params.proposedContent.singularForm?.trim().slice(0, 120) || undefined,
            pluralForm: params.proposedContent.pluralForm?.trim().slice(0, 120) || undefined,
            grammarNote: params.proposedContent.grammarNote?.trim().slice(0, 320) || undefined,
            altText: params.proposedContent.altText?.trim().slice(0, 200) || undefined,
          }
        : null,
      existingAsset: params.existingAsset ?? null,
      backup: null,
      statusHistory: initialHistory,
    };

    this.state.submissions.unshift(submission);
    this.recordAuditEvent({
      action: params.submitImmediately ? 'submit_for_approval' : 'upload_staged_asset',
      actorEmail: params.developerEmail,
      actorUid: params.developerUid,
      actorRole: params.developerRole,
      allowed: true,
      targetId: submission.id,
      summary: `${params.submitImmediately ? 'Uploaded and submitted' : 'Staged draft'} ${params.changeType} for "${submission.sanskritWordOrText}" (${submission.files.map((f) => f.originalFilename).join(', ') || 'content proposal'}).`,
    });
    this.save();
    return { ok: true, submission };
  }

  public updateDraftSubmission(
    submissionId: string,
    actor: { email: string; uid: string; role: DeveloperRole },
    patch: {
      targetLabel?: string;
      sanskritWordOrText?: string;
      englishMeaning?: string;
      questionText?: string;
      answerText?: string;
      notes?: string;
      proposedContent?: ProposedContentPayload | null;
      upload?: StagedUploadInput | null;
    },
  ): { ok: true; submission: DeveloperSubmission } | { ok: false; status: number; error: string } {
    const sub = this.state.submissions.find((s) => s.id === submissionId);
    if (!sub) {
      return { ok: false, status: 404, error: 'Submission not found.' };
    }
    if (actor.role === 'TEMPORARY_DEVELOPER' && sub.developerEmail !== actor.email) {
      return { ok: false, status: 403, error: 'You can only edit your own staged drafts.' };
    }
    if (sub.status !== 'Draft' && sub.status !== 'Rejected') {
      return {
        ok: false,
        status: 409,
        error: `Cannot edit a submission while its status is "${sub.status}". Only Draft or Rejected items can be revised.`,
      };
    }

    const nextText = patch.sanskritWordOrText?.trim() || sub.sanskritWordOrText;
    if (
      containsDvivachana(
        `${nextText} ${patch.questionText ?? ''} ${patch.answerText ?? ''} ${patch.proposedContent?.sanskritText ?? ''}`,
      )
    ) {
      return {
        ok: false,
        status: 422,
        error: 'द्विवचनम् forms are not permitted in ShabdaFun.',
      };
    }

    if (patch.upload) {
      const stored = this.writeStagedFile(sub.id, sub.changeType, patch.upload);
      if (!stored.ok) return stored;
      sub.files = [stored.meta];
    }

    if (typeof patch.targetLabel === 'string' && patch.targetLabel.trim()) {
      sub.targetLabel = patch.targetLabel.trim().slice(0, 140);
    }
    if (typeof patch.sanskritWordOrText === 'string' && patch.sanskritWordOrText.trim()) {
      sub.sanskritWordOrText = patch.sanskritWordOrText.trim().slice(0, 600);
    }
    if (typeof patch.englishMeaning === 'string') {
      sub.englishMeaning = patch.englishMeaning.trim().slice(0, 260) || undefined;
    }
    if (typeof patch.questionText === 'string') {
      sub.questionText = patch.questionText.trim().slice(0, 400) || undefined;
    }
    if (typeof patch.answerText === 'string') {
      sub.answerText = patch.answerText.trim().slice(0, 300) || undefined;
    }
    if (typeof patch.notes === 'string') {
      sub.notes = patch.notes.trim().slice(0, 400) || undefined;
    }
    if (patch.proposedContent !== undefined) {
      sub.proposedContent = patch.proposedContent;
    }

    const nowIso = new Date().toISOString();
    if (sub.status === 'Rejected') {
      sub.statusHistory.push({
        from: 'Rejected',
        to: 'Draft',
        at: nowIso,
        byEmail: actor.email,
        byRole: actor.role,
        note: 'Revised rejected submission back to Draft',
      });
      sub.status = 'Draft';
      sub.rejectionReason = null;
    }
    sub.updatedAt = nowIso;

    this.recordAuditEvent({
      action: 'update_draft',
      actorEmail: actor.email,
      actorUid: actor.uid,
      actorRole: actor.role,
      allowed: true,
      targetId: sub.id,
      summary: `Updated staged draft "${sub.sanskritWordOrText}".`,
    });
    this.save();
    return { ok: true, submission: sub };
  }

  public submitForApproval(
    submissionIds: string[],
    actor: { email: string; uid: string; role: DeveloperRole },
    note?: string,
  ):
    | { ok: true; submitted: DeveloperSubmission[]; batchId: string | null }
    | { ok: false; status: number; error: string } {
    const uniqueIds = Array.from(new Set(submissionIds.filter((id) => typeof id === 'string' && id.trim())));
    if (uniqueIds.length === 0) {
      return { ok: false, status: 400, error: 'Select at least one Draft to submit for approval.' };
    }

    const targets: DeveloperSubmission[] = [];
    for (const id of uniqueIds) {
      const sub = this.state.submissions.find((s) => s.id === id);
      if (!sub) {
        return { ok: false, status: 404, error: `Submission ${id} not found.` };
      }
      if (actor.role === 'TEMPORARY_DEVELOPER' && sub.developerEmail !== actor.email) {
        return { ok: false, status: 403, error: 'Cannot submit another user’s draft.' };
      }
      if (sub.status !== 'Draft') {
        return {
          ok: false,
          status: 409,
          error: `Submission "${sub.targetLabel}" is already "${sub.status}" and cannot be re-submitted directly.`,
        };
      }
      targets.push(sub);
    }

    const nowIso = new Date().toISOString();
    const batchId = targets.length > 1 ? `batch_${nowIso.slice(0, 10)}_${crypto.randomBytes(3).toString('hex')}` : null;

    for (const sub of targets) {
      sub.batchId = batchId ?? sub.batchId;
      sub.submittedAt = nowIso;
      sub.updatedAt = nowIso;
      sub.statusHistory.push(
        {
          from: 'Draft',
          to: 'Submitted',
          at: nowIso,
          byEmail: actor.email,
          byRole: actor.role,
          note: note?.trim().slice(0, 200) || 'Submitted by Temporary Developer',
        },
        {
          from: 'Submitted',
          to: 'Pending Approval',
          at: nowIso,
          byEmail: actor.email,
          byRole: actor.role,
          note: 'Awaiting Super Admin review',
        },
      );
      sub.status = 'Pending Approval';
    }

    this.recordAuditEvent({
      action: targets.length > 1 ? 'submit_batch_for_approval' : 'submit_for_approval',
      actorEmail: actor.email,
      actorUid: actor.uid,
      actorRole: actor.role,
      allowed: true,
      targetId: batchId ?? targets[0].id,
      summary: `Submitted ${targets.length} item(s) for owner approval${batchId ? ` (batch ${batchId})` : ''}.`,
    });
    this.save();
    return { ok: true, submitted: targets, batchId };
  }

  // ---- Listing & Filtering ----

  public listSubmissions(filters?: {
    developerEmail?: string;
    status?: string;
    date?: string; // YYYY-MM-DD
    changeType?: string;
  }): DeveloperSubmission[] {
    return this.state.submissions.filter((s) => {
      if (filters?.developerEmail && s.developerEmail !== filters.developerEmail.toLowerCase()) {
        return false;
      }
      if (filters?.status && filters.status !== 'all' && s.status !== filters.status) {
        return false;
      }
      if (filters?.changeType && filters.changeType !== 'all' && s.changeType !== filters.changeType) {
        return false;
      }
      if (filters?.date && filters.date !== 'all') {
        const refIso = s.submittedAt || s.createdAt;
        if (getLocalIsoDatePrefix(refIso) !== filters.date) {
          return false;
        }
      }
      return true;
    });
  }

  public getSubmissionById(id: string): DeveloperSubmission | undefined {
    return this.state.submissions.find((s) => s.id === id);
  }

  public getDashboardSummary(todayIsoPrefix = new Date().toISOString().slice(0, 10)) {
    let todayCount = 0;
    let draftCount = 0;
    let pendingApprovalCount = 0;
    let approvedReadyCount = 0;
    let publishedCount = 0;
    let rejectedCount = 0;

    for (const s of this.state.submissions) {
      if (getLocalIsoDatePrefix(s.submittedAt || s.createdAt) === todayIsoPrefix) {
        todayCount += 1;
      }
      if (s.status === 'Draft') draftCount += 1;
      else if (s.status === 'Pending Approval' || s.status === 'Submitted') pendingApprovalCount += 1;
      else if (s.status === 'Approved') approvedReadyCount += 1;
      else if (s.status === 'Published') publishedCount += 1;
      else if (s.status === 'Rejected') rejectedCount += 1;
    }

    const blockedAttemptsCount = this.state.auditLog.filter((e) => !e.allowed).length;

    return {
      total: this.state.submissions.length,
      todayCount,
      draftCount,
      pendingApprovalCount,
      approvedReadyCount,
      publishedCount,
      rejectedCount,
      blockedAttemptsCount,
    };
  }

  // ---- Super Admin ONLY Review (Approve / Reject / Batch / Separate Publish / Rollback) ----

  public reviewSubmission(
    submissionId: string,
    decision: 'approve' | 'reject',
    admin: { email: string; uid: string },
    noteOrReason?: string,
  ): { ok: true; submission: DeveloperSubmission } | { ok: false; status: number; error: string } {
    const sub = this.state.submissions.find((s) => s.id === submissionId);
    if (!sub) {
      return { ok: false, status: 404, error: 'Submission not found.' };
    }
    if (sub.status === 'Published') {
      return { ok: false, status: 409, error: 'Published submissions cannot be re-reviewed. Use Rollback if needed.' };
    }
    if (decision === 'approve' && sub.status !== 'Pending Approval' && sub.status !== 'Submitted') {
      return {
        ok: false,
        status: 409,
        error: `Only Pending Approval submissions can be approved (current status: "${sub.status}").`,
      };
    }

    const nowIso = new Date().toISOString();
    const prev = sub.status;
    const cleanNote = String(noteOrReason ?? '').trim().slice(0, 400);

    if (decision === 'reject' && !cleanNote) {
      return { ok: false, status: 400, error: 'Please provide a rejection reason so the developer knows what to fix.' };
    }

    const nextStatus: SubmissionStatus = decision === 'approve' ? 'Approved' : 'Rejected';
    sub.status = nextStatus;
    sub.reviewedAt = nowIso;
    sub.reviewedBy = admin.email;
    sub.updatedAt = nowIso;
    if (decision === 'approve') {
      sub.reviewerNotes = cleanNote || 'Approved by owner (ready to publish)';
      sub.rejectionReason = null;
    } else {
      sub.rejectionReason = cleanNote;
      sub.reviewerNotes = cleanNote;
    }
    sub.statusHistory.push({
      from: prev,
      to: nextStatus,
      at: nowIso,
      byEmail: admin.email,
      byRole: 'SUPER_ADMIN',
      note: cleanNote || undefined,
    });

    this.recordAuditEvent({
      action: decision === 'approve' ? 'approve_submission' : 'reject_submission',
      actorEmail: admin.email,
      actorUid: admin.uid,
      actorRole: 'SUPER_ADMIN',
      allowed: true,
      targetId: sub.id,
      summary:
        decision === 'approve'
          ? `Approved submission "${sub.targetLabel}" (${sub.sanskritWordOrText}) — staged as Approved (not yet published).`
          : `Rejected submission "${sub.targetLabel}" (${sub.sanskritWordOrText}).`,
      reason: decision === 'reject' ? cleanNote : undefined,
    });

    this.save();
    return { ok: true, submission: sub };
  }

  public batchReview(
    submissionIds: string[],
    decision: 'approve' | 'reject',
    admin: { email: string; uid: string },
    noteOrReason?: string,
  ):
    | { ok: true; updated: DeveloperSubmission[]; skipped: Array<{ id: string; reason: string }> }
    | { ok: false; status: number; error: string } {
    const uniqueIds = Array.from(new Set(submissionIds.filter((id) => typeof id === 'string' && id.trim())));
    if (uniqueIds.length === 0) {
      return { ok: false, status: 400, error: 'No submission IDs provided for batch review.' };
    }
    const cleanNote = String(noteOrReason ?? '').trim().slice(0, 400);
    if (decision === 'reject' && !cleanNote) {
      return { ok: false, status: 400, error: 'A rejection reason is required when rejecting a batch.' };
    }

    const updated: DeveloperSubmission[] = [];
    const skipped: Array<{ id: string; reason: string }> = [];
    const nowIso = new Date().toISOString();

    for (const id of uniqueIds) {
      const sub = this.state.submissions.find((s) => s.id === id);
      if (!sub) {
        skipped.push({ id, reason: 'Not found' });
        continue;
      }
      if (sub.status === 'Published') {
        skipped.push({ id, reason: 'Already published' });
        continue;
      }
      if (decision === 'approve' && sub.status !== 'Pending Approval' && sub.status !== 'Submitted') {
        skipped.push({ id, reason: `Status is ${sub.status}` });
        continue;
      }

      const prev = sub.status;
      const nextStatus: SubmissionStatus = decision === 'approve' ? 'Approved' : 'Rejected';
      sub.status = nextStatus;
      sub.reviewedAt = nowIso;
      sub.reviewedBy = admin.email;
      sub.updatedAt = nowIso;
      if (decision === 'approve') {
        sub.reviewerNotes = cleanNote || 'Batch approved by owner';
        sub.rejectionReason = null;
      } else {
        sub.rejectionReason = cleanNote;
        sub.reviewerNotes = cleanNote;
      }
      sub.statusHistory.push({
        from: prev,
        to: nextStatus,
        at: nowIso,
        byEmail: admin.email,
        byRole: 'SUPER_ADMIN',
        note: cleanNote || `Batch ${decision}`,
      });
      updated.push(sub);
    }

    this.recordAuditEvent({
      action: decision === 'approve' ? 'batch_approve' : 'batch_reject',
      actorEmail: admin.email,
      actorUid: admin.uid,
      actorRole: 'SUPER_ADMIN',
      allowed: true,
      summary: `Batch ${decision === 'approve' ? 'approved' : 'rejected'} ${updated.length} submission(s)${skipped.length ? ` (${skipped.length} skipped)` : ''}.`,
      reason: decision === 'reject' ? cleanNote : undefined,
    });
    this.save();
    return { ok: true, updated, skipped };
  }

  /**
   * Separate explicit Publish step — ONLY publishes items already marked `Approved`.
   * Validates staged assets, backs up existing production files before publishing,
   * and records rollback metadata cleanly.
   */
  public publishApprovedSubmissions(
    requestedIds: string[] | null,
    admin: { email: string; uid: string },
    publisher: SubmissionPublisherFn,
  ):
    | {
        ok: true;
        published: DeveloperSubmission[];
        failed: Array<{ id: string; error: string }>;
      }
    | { ok: false; status: number; error: string } {
    const candidates = requestedIds && requestedIds.length > 0
      ? requestedIds
          .map((id) => this.state.submissions.find((s) => s.id === id))
          .filter((s): s is DeveloperSubmission => Boolean(s))
      : this.state.submissions.filter((s) => s.status === 'Approved');

    if (candidates.length === 0) {
      return {
        ok: false,
        status: 400,
        error: 'There are no Approved submissions ready to publish.',
      };
    }

    const published: DeveloperSubmission[] = [];
    const failed: Array<{ id: string; error: string }> = [];

    for (const sub of candidates) {
      if (sub.status !== 'Approved') {
        failed.push({
          id: sub.id,
          error: `Cannot publish submission with status "${sub.status}". Must be Approved first.`,
        });
        continue;
      }

      // Validate all staged files exist and match stored sha256 checksum before touching production!
      let integrityOk = true;
      for (const fileMeta of sub.files) {
        const read = this.readStagedFile(sub.id, fileMeta.fileId);
        if (!read) {
          failed.push({ id: sub.id, error: `Staged file ${fileMeta.originalFilename} missing on disk.` });
          integrityOk = false;
          break;
        }
        const actualSha = crypto.createHash('sha256').update(read.buf).digest('hex');
        if (actualSha !== fileMeta.sha256) {
          failed.push({ id: sub.id, error: `Checksum mismatch for ${fileMeta.originalFilename}. Publish aborted.` });
          integrityOk = false;
          break;
        }
      }
      if (!integrityOk) continue;

      const pubResult = publisher(
        sub,
        (subId, fId) => this.readStagedFile(subId, fId)?.buf ?? null,
        (subId, filename, buf) => this.saveBackupFile(subId, filename, buf),
      );

      if (!pubResult.ok) {
        failed.push({ id: sub.id, error: pubResult.error });
        continue;
      }

      const nowIso = new Date().toISOString();
      sub.status = 'Published';
      sub.publishedAt = nowIso;
      sub.publishedBy = admin.email;
      sub.updatedAt = nowIso;
      sub.backup = pubResult.backup;
      sub.statusHistory.push({
        from: 'Approved',
        to: 'Published',
        at: nowIso,
        byEmail: admin.email,
        byRole: 'SUPER_ADMIN',
        note: `Published to production with backup ${pubResult.backup.backupId}`,
      });
      published.push(sub);
    }

    if (published.length > 0) {
      this.recordAuditEvent({
        action: 'publish_approved',
        actorEmail: admin.email,
        actorUid: admin.uid,
        actorRole: 'SUPER_ADMIN',
        allowed: true,
        summary: `Published ${published.length} approved submission(s) to production with automatic rollback backups${failed.length ? ` (${failed.length} failed)` : ''}.`,
      });
      this.save();
    }

    return { ok: true, published, failed };
  }

  public rollbackPublishedSubmission(
    submissionId: string,
    admin: { email: string; uid: string },
    reason: string,
    rollbackHandler: SubmissionRollbackFn,
  ): { ok: true; submission: DeveloperSubmission } | { ok: false; status: number; error: string } {
    const sub = this.state.submissions.find((s) => s.id === submissionId);
    if (!sub) {
      return { ok: false, status: 404, error: 'Submission not found.' };
    }
    if (sub.status !== 'Published' || !sub.backup) {
      return { ok: false, status: 409, error: 'Only Published submissions with a saved backup can be rolled back.' };
    }
    if (sub.backup.rolledBackAt) {
      return { ok: false, status: 409, error: 'This submission has already been rolled back.' };
    }

    const res = rollbackHandler(sub, (subId, bakFile) => this.readBackupFile(subId, bakFile));
    if (!res.ok) return res;

    const nowIso = new Date().toISOString();
    const cleanReason = String(reason || 'Rolled back by owner').trim().slice(0, 300);
    sub.backup.rolledBackAt = nowIso;
    sub.backup.rolledBackBy = admin.email;
    sub.status = 'Approved';
    sub.publishedAt = null;
    sub.publishedBy = null;
    sub.updatedAt = nowIso;
    sub.statusHistory.push({
      from: 'Published',
      to: 'Approved',
      at: nowIso,
      byEmail: admin.email,
      byRole: 'SUPER_ADMIN',
      note: `Rolled back to previous production asset: ${cleanReason}`,
    });

    this.recordAuditEvent({
      action: 'rollback_published',
      actorEmail: admin.email,
      actorUid: admin.uid,
      actorRole: 'SUPER_ADMIN',
      allowed: true,
      targetId: sub.id,
      summary: `Rolled back published submission "${sub.targetLabel}" (${sub.sanskritWordOrText}) and restored previous production asset.`,
      reason: cleanReason,
    });
    this.save();
    return { ok: true, submission: sub };
  }
}
