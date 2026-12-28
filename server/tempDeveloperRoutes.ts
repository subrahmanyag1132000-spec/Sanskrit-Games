import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import {
  createRequireStagingRole,
  evaluateRoleAuthorization,
  type DeveloperAuthorizedRequest,
  type ForbiddenAttemptContext,
} from './developerAccessControl.ts';
import {
  extractBearerFromRequest,
  verifyFirebaseIdToken,
  type VerifiedFirebaseUser,
} from './firebaseTokenVerifier.ts';
import type { TempDeveloperStore, StagedUploadInput } from './tempDeveloperStore.ts';
import type { ContextualMediaStore } from './contextualMediaStore.ts';
import type { DevVoiceRecordingStore } from './devVoiceRecordingStore.ts';
import type { DeveloperCmsStore } from './developerCmsStore.ts';
import type { AudioLibraryStore } from './audioLibraryStore.ts';
import type { AbhyasaStore } from './abhyasaStore.ts';
import type {
  CatalogMappingItem,
  DeveloperSubmission,
  ExistingAssetSnapshot,
  OwnerDailyApprovalDashboardResponse,
  ProposedContentPayload,
  PublishedBackupMetadata,
  SubmissionChangeType,
} from '../shared/tempDeveloperTypes.ts';
import type { ContextualMediaKind, ContextualMediaOverride } from '../shared/contextualMediaTypes.ts';

export interface TempDeveloperRoutesDeps {
  rootDir: string;
  tempDevStore: TempDeveloperStore;
  contextualMediaStore: ContextualMediaStore;
  devVoiceStore: DevVoiceRecordingStore;
  devCmsStore: DeveloperCmsStore;
  audioStore: AudioLibraryStore;
  abhyasaStore: AbhyasaStore;
  requireSuperAdmin: (req: Request, res: Response, next: NextFunction) => Promise<void> | void;
  verifyToken?: (token: string, rootDir: string) => Promise<VerifiedFirebaseUser | null>;
  syncLiveAudioInventory?: (autoEnqueueChanges?: boolean) => void;
}

function sendPrivateMediaBufferWithRange(
  req: Request,
  res: Response,
  buf: Buffer,
  mimeType: string,
  filename: string,
): void {
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename="${filename.replace(/"/g, '')}"`);

  const total = buf.length;
  const rangeHeader = req.headers.range;
  if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
    const firstRange = rangeHeader.slice(6).split(',')[0].trim();
    const match = /^(\d*)-(\d*)$/.exec(firstRange);
    if (match) {
      let start = match[1] ? Number(match[1]) : 0;
      let end = match[2] ? Number(match[2]) : total - 1;
      if (!match[1] && match[2]) {
        start = Math.max(0, total - Number(match[2]));
        end = total - 1;
      }
      if (start >= 0 && start < total && end >= start) {
        end = Math.min(end, total - 1);
        const chunk = buf.subarray(start, end + 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(chunk.length));
        res.end(chunk);
        return;
      }
    }
  }

  res.setHeader('Content-Length', String(total));
  res.status(200).end(buf);
}

export function registerTempDeveloperRoutes(app: Express, deps: TempDeveloperRoutesDeps): void {
  const {
    rootDir,
    tempDevStore,
    contextualMediaStore,
    devVoiceStore,
    devCmsStore,
    audioStore,
    abhyasaStore,
    requireSuperAdmin,
    syncLiveAudioInventory,
  } = deps;
  const verifier = deps.verifyToken ?? verifyFirebaseIdToken;

  const recordForbiddenAttempt = (ctx: ForbiddenAttemptContext) => {
    const isRevokedOrExpired = ctx.code.startsWith('TEMP_ACCESS_');
    tempDevStore.recordAuditEvent({
      action: isRevokedOrExpired ? 'revoked_or_expired_blocked' : 'unauthorized_action_blocked',
      actorEmail: ctx.actorEmail,
      actorUid: ctx.actorUid,
      actorRole: ctx.actorRole,
      allowed: false,
      endpoint: ctx.endpoint,
      method: ctx.method,
      summary: `Blocked ${ctx.method} ${ctx.endpoint} (${ctx.code})`,
      reason: ctx.reason,
    });
  };

  const requireStagingViewer = createRequireStagingRole({
    rootDir,
    getTempPolicyEval: () => tempDevStore.evaluateTempAccess(),
    requireActiveTempPolicy: false,
    verifyToken: verifier,
    onForbiddenAttempt: recordForbiddenAttempt,
  });

  const requireActiveTempOrAdmin = createRequireStagingRole({
    rootDir,
    getTempPolicyEval: () => tempDevStore.evaluateTempAccess(),
    requireActiveTempPolicy: true,
    verifyToken: verifier,
    onForbiddenAttempt: recordForbiddenAttempt,
  });

  // Helper: inspect current live audio & visual mappings for an itemKey / Sanskrit text
  const resolveExistingAssetSnapshot = (params: {
    itemKey: string;
    sanskritText: string;
    audioId?: string;
    sectionLabel?: string;
    topicLabel?: string;
    itemLabel?: string;
    englishMeaning?: string;
  }): ExistingAssetSnapshot => {
    const ctxOv = contextualMediaStore.getItemOverride(params.itemKey);
    const devVoice = devVoiceStore.getByItemKey(params.itemKey);
    const cleanText = String(params.sanskritText || '').trim();
    const playableByText = cleanText
      ? audioStore.getStoredPlayableAssetByText({
          sourceText: cleanText,
          languageCode: 'sa',
          kind: 'sanskrit',
        })
      : null;
    const libraryAsset =
      (params.audioId ? audioStore.getAssetById(params.audioId) : undefined) ??
      playableByText?.asset;

    let existingAudioUrl: string | null = null;
    let existingAudioSource: ExistingAssetSnapshot['existingAudioSource'] = 'none';

    if (ctxOv?.audio?.url) {
      existingAudioUrl = ctxOv.audio.url;
      existingAudioSource = 'contextual_override';
    } else if (
      devVoice &&
      devVoice.workflowStatus === 'published' &&
      devVoice.audioSourceMode === 'my_voice' &&
      devVoice.currentRecording?.publicUrl
    ) {
      existingAudioUrl = devVoice.currentRecording.publicUrl;
      existingAudioSource = 'dev_voice';
    } else if (libraryAsset?.publicUrl) {
      existingAudioUrl = libraryAsset.publicUrl;
      existingAudioSource = 'vexyl_library';
    }

    let existingVisualUrl: string | null = null;
    let existingVisualKind: ExistingAssetSnapshot['existingVisualKind'] = 'none';
    if (ctxOv?.animation?.url && ctxOv.activeVisualMode === 'animation') {
      existingVisualUrl = ctxOv.animation.url;
      existingVisualKind = 'animation';
    } else if (ctxOv?.image?.url && (ctxOv.activeVisualMode === 'image' || !ctxOv.video)) {
      existingVisualUrl = ctxOv.image.url;
      existingVisualKind = 'image';
    } else if (ctxOv?.video?.url) {
      existingVisualUrl = ctxOv.video.url;
      existingVisualKind = 'video';
    } else if (ctxOv?.animation?.url) {
      existingVisualUrl = ctxOv.animation.url;
      existingVisualKind = 'animation';
    }

    return {
      itemKey: params.itemKey,
      audioId: params.audioId || libraryAsset?.id,
      sectionLabel: params.sectionLabel || ctxOv?.sectionLabel,
      topicLabel: params.topicLabel || ctxOv?.topicLabel,
      itemLabel: params.itemLabel || ctxOv?.itemLabel,
      sanskritText: params.sanskritText,
      englishMeaning: params.englishMeaning,
      existingAudioUrl,
      existingAudioSource,
      existingVisualUrl,
      existingVisualKind,
      capturedAt: new Date().toISOString(),
    };
  };

  // Helper: read-only catalog of existing Sanskrit words, Abhyāsa questions/answers, CMS items & audio assets
  const buildCatalogMappings = (search?: string, kindFilter?: string): CatalogMappingItem[] => {
    const items: CatalogMappingItem[] = [];
    const seenKeys = new Set<string>();

    const pushIfNew = (item: CatalogMappingItem) => {
      if (seenKeys.has(item.itemKey)) return;
      seenKeys.add(item.itemKey);
      items.push(item);
    };

    // 1. Abhyāsa Exercises (Questions + Answer Options)
    const exercises = abhyasaStore.listPublicExercises();
    for (const ex of exercises) {
      const secLabel = `Section ${ex.section}`;
      const topicLabel = `${ex.titleDevanagari} (${ex.titleEnglish})`;
      for (let qIdx = 0; qIdx < ex.questions.length; qIdx += 1) {
        const q = ex.questions[qIdx];
        const qKey = `abhyasa:${ex.id}:${q.id}`;
        const qText = q.questionSentence || q.audioText || q.instructionEn || q.id;
        const qSnap = resolveExistingAssetSnapshot({
          itemKey: qKey,
          sanskritText: qText,
          sectionLabel: secLabel,
          topicLabel,
          itemLabel: `Q${qIdx + 1}: ${qText.slice(0, 60)}`,
          englishMeaning: q.instructionEn,
        });
        pushIfNew({
          itemKey: qKey,
          kind: 'abhyasa_question',
          sectionLabel: secLabel,
          topicLabel,
          label: `Q${qIdx + 1} · ${qText.slice(0, 64)}`,
          sanskritText: qText,
          englishMeaning: q.instructionEn,
          audioId: qSnap.audioId,
          existingAudioUrl: qSnap.existingAudioUrl,
          existingAudioSource: qSnap.existingAudioSource ?? 'none',
          existingVisualUrl: qSnap.existingVisualUrl,
          existingVisualKind: qSnap.existingVisualKind ?? 'none',
        });

        if (Array.isArray(q.options)) {
          for (let oIdx = 0; oIdx < q.options.length; oIdx += 1) {
            const opt = q.options[oIdx];
            const optKey = `abhyasa:${ex.id}:${q.id}:opt:${oIdx}`;
            const optText = opt.sentence || opt.audioText || '';
            if (!optText) continue;
            const oSnap = resolveExistingAssetSnapshot({
              itemKey: optKey,
              sanskritText: optText,
              sectionLabel: secLabel,
              topicLabel,
              itemLabel: `Q${qIdx + 1} Option ${oIdx + 1}: ${optText}`,
              englishMeaning: opt.englishHint,
            });
            pushIfNew({
              itemKey: optKey,
              kind: 'abhyasa_answer',
              sectionLabel: secLabel,
              topicLabel,
              label: `Q${qIdx + 1} Answer ${oIdx + 1} · ${optText}`,
              sanskritText: optText,
              englishMeaning: opt.englishHint,
              audioId: oSnap.audioId,
              existingAudioUrl: oSnap.existingAudioUrl,
              existingAudioSource: oSnap.existingAudioSource ?? 'none',
              existingVisualUrl: oSnap.existingVisualUrl,
              existingVisualKind: oSnap.existingVisualKind ?? 'none',
            });
          }
        }
      }
    }

    // 2. CMS Sanskrit Vocabulary & Learning Content
    for (const c of devCmsStore.listSanskritContent()) {
      const key = `cms:${c.id}`;
      const snap = resolveExistingAssetSnapshot({
        itemKey: key,
        sanskritText: c.sanskritText,
        sectionLabel: c.section ? `Section ${c.section}` : 'Words & Content',
        topicLabel: c.category,
        itemLabel: c.title,
        englishMeaning: c.englishMeaning,
      });
      pushIfNew({
        itemKey: key,
        kind: c.category === 'vocabulary' ? 'vocabulary' : 'cms_content',
        sectionLabel: c.section ? `Section ${c.section}` : 'Words & Content',
        topicLabel: c.category,
        label: c.title,
        sanskritText: c.sanskritText,
        englishMeaning: c.englishMeaning,
        audioId: snap.audioId,
        existingAudioUrl: snap.existingAudioUrl,
        existingAudioSource: snap.existingAudioSource ?? 'none',
        existingVisualUrl: snap.existingVisualUrl || c.imageUrl || null,
        existingVisualKind: snap.existingVisualKind !== 'none' ? snap.existingVisualKind ?? 'none' : c.imageUrl ? 'image' : 'none',
      });
    }

    // 3. Audio Library Vocabulary / Pronunciation Mappings
    const audioAssets = audioStore.listAssets({ language: 'sa' });
    for (const a of audioAssets) {
      const key = `wordbook:${a.id}`;
      const snap = resolveExistingAssetSnapshot({
        itemKey: key,
        sanskritText: a.sourceText,
        audioId: a.id,
        sectionLabel: a.category || 'Vocabulary Audio',
        topicLabel: a.kind || 'sanskrit',
        itemLabel: a.sourceText,
      });
      pushIfNew({
        itemKey: key,
        kind: a.kind === 'sanskrit' ? 'vocabulary' : 'audio_library',
        sectionLabel: a.category || 'Audio Catalog',
        topicLabel: a.kind || 'sanskrit',
        label: a.sourceText,
        sanskritText: a.sourceText,
        audioId: a.id,
        existingAudioUrl: snap.existingAudioUrl || a.publicUrl || null,
        existingAudioSource: snap.existingAudioSource ?? (a.publicUrl ? 'vexyl_library' : 'none'),
        existingVisualUrl: snap.existingVisualUrl,
        existingVisualKind: snap.existingVisualKind ?? 'none',
      });
    }

    const q = (search || '').trim().toLowerCase();
    return items.filter((item) => {
      if (kindFilter && kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        item.sanskritText.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.itemKey.toLowerCase().includes(q) ||
        item.sectionLabel.toLowerCase().includes(q) ||
        item.topicLabel.toLowerCase().includes(q) ||
        (item.englishMeaning?.toLowerCase().includes(q) ?? false) ||
        (item.audioId?.toLowerCase().includes(q) ?? false)
      );
    });
  };

  // Helper: read an existing production contextual media file buffer for backup before overwrite
  const readExistingContextualFileBuffer = (
    override: ContextualMediaOverride | null,
    kind: ContextualMediaKind,
  ): { buf: Buffer; filename: string } | null => {
    if (!override) return null;
    const slot =
      kind === 'audio'
        ? override.audio
        : kind === 'image'
          ? override.image
          : kind === 'animation'
            ? override.animation
            : override.video;
    if (!slot?.filename) return null;
    const folder =
      kind === 'image'
        ? contextualMediaStore.publicImagesDir
        : kind === 'video'
          ? contextualMediaStore.publicVideosDir
          : kind === 'animation'
            ? contextualMediaStore.publicAnimationsDir
            : contextualMediaStore.publicAudioDir;
    const full = path.resolve(folder, path.basename(slot.filename));
    if (!fs.existsSync(full)) return null;
    try {
      return { buf: fs.readFileSync(full), filename: slot.filename };
    } catch {
      return null;
    }
  };

  // =========================================================================
  // Temporary Developer + Staging Routes (/api/dev-staging/*)
  // =========================================================================

  // 1. Read-only existing content & asset mappings (for selecting words/questions & comparing)
  app.get('/api/dev-staging/catalog-mappings', requireStagingViewer, (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const kind = typeof req.query.kind === 'string' ? req.query.kind : 'all';
    const limit = Math.max(10, Math.min(500, Number(req.query.limit) || 250));
    const all = buildCatalogMappings(search, kind);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      total: all.length,
      items: all.slice(0, limit),
    });
  });

  // 2. Temporary Developer's own staged submissions & access policy status
  app.get('/api/dev-staging/my-submissions', requireStagingViewer, (req, res) => {
    const dev = (req as DeveloperAuthorizedRequest).authorizedDeveloper!;
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const list = tempDevStore
      .listSubmissions({
        developerEmail: dev.role === 'TEMPORARY_DEVELOPER' ? dev.email : undefined,
        status,
      })
      .map((s) => tempDevStore.hydrateSubmissionPreviewUrls(s, { uid: dev.uid, role: dev.role }));

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      role: dev.role,
      email: dev.email,
      policyEvaluation: tempDevStore.evaluateTempAccess(),
      submissions: list,
    });
  });

  // 3. Create staged Draft (or Draft + Submit to Pending Approval) — NEVER goes live!
  app.post(
    '/api/dev-staging/submissions',
    requireActiveTempOrAdmin,
    express.json({ limit: '28mb' }),
    (req, res) => {
      const dev = (req as DeveloperAuthorizedRequest).authorizedDeveloper!;
      const body = (req.body ?? {}) as Record<string, unknown>;

      // Security: Strictly block any client-side attempt to self-approve or direct-publish
      if (
        body.status === 'Approved' ||
        body.status === 'Published' ||
        body.autoPublish === true ||
        body.approve === true
      ) {
        tempDevStore.recordAuditEvent({
          action: 'unauthorized_action_blocked',
          actorEmail: dev.email,
          actorUid: dev.uid,
          actorRole: dev.role,
          allowed: false,
          endpoint: req.originalUrl,
          method: req.method,
          summary: 'Blocked attempt to bypass approval workflow via client payload fields.',
          reason: 'Submissions cannot be self-approved or auto-published.',
        });
        res.status(403).json({
          error: 'Self-approval and direct publishing are strictly prohibited. All submissions must go through owner approval.',
          code: 'APPROVAL_BYPASS_BLOCKED',
        });
        return;
      }

      const changeType = String(body.changeType ?? '') as SubmissionChangeType;
      const targetItemKey = String(body.targetItemKey ?? '').trim();
      const sanskritWordOrText = String(body.sanskritWordOrText ?? '').trim();
      const targetSection = typeof body.targetSection === 'string' ? body.targetSection : 'General';
      const targetTopic = typeof body.targetTopic === 'string' ? body.targetTopic : 'Staging';
      const targetLabel = typeof body.targetLabel === 'string' ? body.targetLabel : sanskritWordOrText;
      const englishMeaning = typeof body.englishMeaning === 'string' ? body.englishMeaning : undefined;
      const questionText = typeof body.questionText === 'string' ? body.questionText : undefined;
      const answerText = typeof body.answerText === 'string' ? body.answerText : undefined;
      const audioId = typeof body.audioId === 'string' ? body.audioId : undefined;
      const notes = typeof body.notes === 'string' ? body.notes : undefined;
      const submitImmediately = body.submitImmediately === true;

      const rawUpload = body.upload as Record<string, unknown> | undefined;
      const upload: StagedUploadInput | null =
        rawUpload && typeof rawUpload === 'object' && typeof rawUpload.base64Data === 'string'
          ? {
              originalFilename: String(rawUpload.originalFilename ?? 'staged-upload'),
              base64Data: rawUpload.base64Data,
              kind:
                rawUpload.kind === 'audio' ||
                rawUpload.kind === 'image' ||
                rawUpload.kind === 'animation' ||
                rawUpload.kind === 'video'
                  ? rawUpload.kind
                  : undefined,
              durationSec: typeof rawUpload.durationSec === 'number' ? rawUpload.durationSec : undefined,
            }
          : null;

      const rawProposed = body.proposedContent as ProposedContentPayload | undefined;
      const proposedContent: ProposedContentPayload | null =
        rawProposed && typeof rawProposed === 'object' ? rawProposed : null;

      const existingAsset = targetItemKey
        ? resolveExistingAssetSnapshot({
            itemKey: targetItemKey,
            sanskritText: sanskritWordOrText,
            audioId,
            sectionLabel: targetSection,
            topicLabel: targetTopic,
            itemLabel: targetLabel,
            englishMeaning,
          })
        : null;

      const result = tempDevStore.createDraftSubmission({
        developerEmail: dev.email,
        developerUid: dev.uid,
        developerRole: dev.role,
        changeType,
        targetItemKey,
        targetSection,
        targetTopic,
        targetLabel,
        sanskritWordOrText,
        englishMeaning,
        questionText,
        answerText,
        audioId,
        notes,
        upload,
        proposedContent,
        existingAsset,
        submitImmediately,
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      res.status(201).json({
        ok: true,
        submission: tempDevStore.hydrateSubmissionPreviewUrls(result.submission, {
          uid: dev.uid,
          role: dev.role,
        }),
      });
    },
  );

  // 4. Edit staged Draft or Rejected item (revise before resubmitting)
  app.put(
    '/api/dev-staging/submissions/:id',
    requireActiveTempOrAdmin,
    express.json({ limit: '28mb' }),
    (req, res) => {
      const dev = (req as DeveloperAuthorizedRequest).authorizedDeveloper!;
      const body = (req.body ?? {}) as Record<string, unknown>;

      if (body.status === 'Approved' || body.status === 'Published') {
        tempDevStore.recordAuditEvent({
          action: 'unauthorized_action_blocked',
          actorEmail: dev.email,
          actorUid: dev.uid,
          actorRole: dev.role,
          allowed: false,
          targetId: String(req.params.id || ''),
          endpoint: req.originalUrl,
          method: req.method,
          summary: 'Blocked attempt to mutate submission status directly via draft update.',
          reason: 'Status changes to Approved or Published are restricted strictly to Super Admin.',
        });
        res.status(403).json({
          error: 'Only the owner can approve or publish submissions.',
          code: 'APPROVAL_BYPASS_BLOCKED',
        });
        return;
      }

      const rawUpload = body.upload as Record<string, unknown> | undefined;
      const upload: StagedUploadInput | null =
        rawUpload && typeof rawUpload === 'object' && typeof rawUpload.base64Data === 'string'
          ? {
              originalFilename: String(rawUpload.originalFilename ?? 'staged-upload'),
              base64Data: rawUpload.base64Data,
              kind:
                rawUpload.kind === 'audio' ||
                rawUpload.kind === 'image' ||
                rawUpload.kind === 'animation' ||
                rawUpload.kind === 'video'
                  ? rawUpload.kind
                  : undefined,
              durationSec: typeof rawUpload.durationSec === 'number' ? rawUpload.durationSec : undefined,
            }
          : null;

      const result = tempDevStore.updateDraftSubmission(
        String(req.params.id || '').trim(),
        { email: dev.email, uid: dev.uid, role: dev.role },
        {
          targetLabel: typeof body.targetLabel === 'string' ? body.targetLabel : undefined,
          sanskritWordOrText: typeof body.sanskritWordOrText === 'string' ? body.sanskritWordOrText : undefined,
          englishMeaning: typeof body.englishMeaning === 'string' ? body.englishMeaning : undefined,
          questionText: typeof body.questionText === 'string' ? body.questionText : undefined,
          answerText: typeof body.answerText === 'string' ? body.answerText : undefined,
          notes: typeof body.notes === 'string' ? body.notes : undefined,
          proposedContent:
            body.proposedContent !== undefined
              ? (body.proposedContent as ProposedContentPayload | null)
              : undefined,
          upload,
        },
      );

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      res.json({
        ok: true,
        submission: tempDevStore.hydrateSubmissionPreviewUrls(result.submission, {
          uid: dev.uid,
          role: dev.role,
        }),
      });
    },
  );

  // 5. Submit single Draft for Owner Approval (Draft -> Submitted -> Pending Approval)
  app.post(
    '/api/dev-staging/submissions/:id/submit',
    requireActiveTempOrAdmin,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const dev = (req as DeveloperAuthorizedRequest).authorizedDeveloper!;
      const id = String(req.params.id || '').trim();
      const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
      const result = tempDevStore.submitForApproval(
        [id],
        { email: dev.email, uid: dev.uid, role: dev.role },
        note,
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({
        ok: true,
        submission: tempDevStore.hydrateSubmissionPreviewUrls(result.submitted[0], {
          uid: dev.uid,
          role: dev.role,
        }),
      });
    },
  );

  // 6. Submit batch of Drafts for Owner Approval
  app.post(
    '/api/dev-staging/submissions/submit-batch',
    requireActiveTempOrAdmin,
    express.json({ limit: '32kb' }),
    (req, res) => {
      const dev = (req as DeveloperAuthorizedRequest).authorizedDeveloper!;
      const ids = Array.isArray(req.body?.submissionIds)
        ? req.body.submissionIds.map((x: unknown) => String(x))
        : [];
      const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
      const result = tempDevStore.submitForApproval(
        ids,
        { email: dev.email, uid: dev.uid, role: dev.role },
        note,
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({
        ok: true,
        batchId: result.batchId,
        submitted: result.submitted.map((s) =>
          tempDevStore.hydrateSubmissionPreviewUrls(s, { uid: dev.uid, role: dev.role }),
        ),
      });
    },
  );

  // 7. Private Staging Media Stream (Authenticated via Bearer OR signed short-lived preview token)
  app.get('/api/dev-staging/media/:submissionId/:fileId', async (req, res) => {
    const submissionId = String(req.params.submissionId || '').trim();
    const fileId = String(req.params.fileId || '').trim();
    const sub = tempDevStore.getSubmissionById(submissionId);
    if (!sub) {
      res.status(404).json({ error: 'Staged file not found.' });
      return;
    }

    let authorized = false;

    // Method A: Short-lived HMAC-signed preview token (for <audio> / <img> elements)
    const pt = typeof req.query.pt === 'string' ? req.query.pt : '';
    if (pt) {
      const verifiedToken = tempDevStore.verifyPreviewToken(pt, submissionId, fileId);
      if (verifiedToken.valid) {
        if (
          verifiedToken.viewerRole === 'SUPER_ADMIN' ||
          verifiedToken.viewerUid === sub.developerUid
        ) {
          authorized = true;
        }
      }
    }

    // Method B: Bearer Firebase Google ID token
    if (!authorized) {
      const bearer = extractBearerFromRequest(req);
      if (bearer) {
        try {
          const verifiedUser = await verifier(bearer, rootDir);
          const decision = evaluateRoleAuthorization(verifiedUser, () =>
            tempDevStore.evaluateTempAccess(),
          );
          if (
            decision.authorized &&
            (decision.developer.role === 'SUPER_ADMIN' ||
              decision.developer.email === sub.developerEmail)
          ) {
            authorized = true;
          }
        } catch {
          authorized = false;
        }
      }
    }

    if (!authorized) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).json({ error: 'Private staging media requires owner or submitter authorization.' });
      return;
    }

    const file = tempDevStore.readStagedFile(submissionId, fileId);
    if (!file) {
      res.status(404).json({ error: 'Staged file data could not be located.' });
      return;
    }

    sendPrivateMediaBufferWithRange(req, res, file.buf, file.meta.mimeType, file.meta.originalFilename);
  });

  // =========================================================================
  // Owner-Only "Developer Submissions – Daily Approval" Routes (SUPER_ADMIN ONLY)
  // =========================================================================

  // 8. Owner Daily Approval Dashboard
  app.get('/api/dev-staging/admin/dashboard', requireSuperAdmin, (req, res) => {
    const admin = (req as DeveloperAuthorizedRequest).authorizedDeveloper!;
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const date = typeof req.query.date === 'string' ? req.query.date : 'all';
    const changeType = typeof req.query.changeType === 'string' ? req.query.changeType : 'all';

    const filtered = tempDevStore
      .listSubmissions({ status, date, changeType })
      .map((s) => tempDevStore.hydrateSubmissionPreviewUrls(s, { uid: admin.uid, role: 'SUPER_ADMIN' }));

    const payload: OwnerDailyApprovalDashboardResponse = {
      submissions: filtered,
      policyEvaluation: tempDevStore.evaluateTempAccess(),
      auditLog: tempDevStore.listAuditEvents(150),
      summary: tempDevStore.getDashboardSummary(),
    };

    res.setHeader('Cache-Control', 'no-store');
    res.json(payload);
  });

  // 9. Approve individual submission (Staged as Approved — NOT published yet!)
  app.post(
    '/api/dev-staging/admin/submissions/:id/approve',
    requireSuperAdmin,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const admin = (req as DeveloperAuthorizedRequest).authorizedDeveloper!;
      const id = String(req.params.id || '').trim();
      const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
      const result = tempDevStore.reviewSubmission(
        id,
        'approve',
        { email: admin.email, uid: admin.uid },
        note,
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({
        ok: true,
        submission: tempDevStore.hydrateSubmissionPreviewUrls(result.submission, {
          uid: admin.uid,
          role: 'SUPER_ADMIN',
        }),
      });
    },
  );

  // 10. Reject individual submission with reason
  app.post(
    '/api/dev-staging/admin/submissions/:id/reject',
    requireSuperAdmin,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const admin = (req as DeveloperAuthorizedRequest).authorizedDeveloper!;
      const id = String(req.params.id || '').trim();
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
      const result = tempDevStore.reviewSubmission(
        id,
        'reject',
        { email: admin.email, uid: admin.uid },
        reason,
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({
        ok: true,
        submission: tempDevStore.hydrateSubmissionPreviewUrls(result.submission, {
          uid: admin.uid,
          role: 'SUPER_ADMIN',
        }),
      });
    },
  );

  // 11. Batch Approve or Batch Reject
  app.post(
    '/api/dev-staging/admin/batch-review',
    requireSuperAdmin,
    express.json({ limit: '32kb' }),
    (req, res) => {
      const admin = (req as DeveloperAuthorizedRequest).authorizedDeveloper!;
      const action = req.body?.action === 'reject' ? 'reject' : req.body?.action === 'approve' ? 'approve' : null;
      if (!action) {
        res.status(400).json({ error: 'Specify action: "approve" or "reject".' });
        return;
      }
      const submissionIds = Array.isArray(req.body?.submissionIds)
        ? req.body.submissionIds.map((x: unknown) => String(x))
        : [];
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      const result = tempDevStore.batchReview(
        submissionIds,
        action,
        { email: admin.email, uid: admin.uid },
        reason,
      );
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({
        ok: true,
        updated: result.updated.map((s) =>
          tempDevStore.hydrateSubmissionPreviewUrls(s, { uid: admin.uid, role: 'SUPER_ADMIN' }),
        ),
        skipped: result.skipped,
      });
    },
  );

  // 12. Separate Explicit Publish Approved Changes (with validation & automatic rollback backups)
  app.post(
    '/api/dev-staging/admin/publish',
    requireSuperAdmin,
    express.json({ limit: '32kb' }),
    (req, res) => {
      const admin = (req as DeveloperAuthorizedRequest).authorizedDeveloper!;
      const submissionIds = Array.isArray(req.body?.submissionIds)
        ? req.body.submissionIds.map((x: unknown) => String(x))
        : null;

      const result = tempDevStore.publishApprovedSubmissions(
        submissionIds,
        { email: admin.email, uid: admin.uid },
        (submission, readStagedFile, saveBackupFile) => {
          const backupId = `bkp_${crypto.randomBytes(6).toString('hex')}`;
          const nowIso = new Date().toISOString();

          const isContentProposal =
            submission.changeType === 'proposed_vocabulary' ||
            submission.changeType === 'proposed_content';

          if (isContentProposal && submission.proposedContent) {
            const cmsRes = devCmsStore.upsertSanskritContent({
              ...submission.proposedContent,
              status: 'published',
            });
            if (!cmsRes.ok) {
              return { ok: false, status: cmsRes.status, error: cmsRes.error };
            }

            // If optional staged media file is also attached to this content proposal, attach safely
            const firstFile = submission.files[0];
            if (firstFile) {
              const buf = readStagedFile(submission.id, firstFile.fileId);
              if (buf) {
                contextualMediaStore.saveItemMedia({
                  itemKey: `cms:${cmsRes.item.id}`,
                  kind: firstFile.kind,
                  base64Data: buf.toString('base64'),
                  sectionLabel: submission.targetSection,
                  topicLabel: submission.targetTopic,
                  itemLabel: cmsRes.item.title,
                  sanskritText: cmsRes.item.sanskritText,
                  source: 'uploaded',
                  actor: `${admin.email} (approved from ${submission.developerEmail})`,
                });
              }
            }

            const backup: PublishedBackupMetadata = {
              backupId,
              publishedAt: nowIso,
              publishedBy: admin.email,
              targetStore: 'dev_cms',
              targetItemKey: `cms:${cmsRes.item.id}`,
              createdNewRecord: true,
              createdCmsItemId: cmsRes.item.id,
              backupFilename: null,
            };
            return { ok: true, backup };
          }

          // Asset submission: audio / image / animation / learning asset
          const primaryFile = submission.files[0];
          if (!primaryFile) {
            return { ok: false, status: 400, error: 'Submission has no staged file attached.' };
          }
          const buf = readStagedFile(submission.id, primaryFile.fileId);
          if (!buf || buf.length < 16) {
            return { ok: false, status: 400, error: 'Staged file could not be read or is empty.' };
          }

          const mediaKind: ContextualMediaKind =
            primaryFile.kind === 'audio'
              ? 'audio'
              : primaryFile.kind === 'animation'
                ? 'animation'
                : primaryFile.kind === 'video'
                  ? 'video'
                  : 'image';

          const existingOverride = contextualMediaStore.getItemOverride(submission.targetItemKey);
          const prevSlot =
            mediaKind === 'audio'
              ? existingOverride?.audio
              : mediaKind === 'image'
                ? existingOverride?.image
                : mediaKind === 'animation'
                  ? existingOverride?.animation
                  : existingOverride?.video;

          let backupFilename: string | null = null;
          if (existingOverride && prevSlot) {
            const prevFile = readExistingContextualFileBuffer(existingOverride, mediaKind);
            if (prevFile) {
              backupFilename = saveBackupFile(submission.id, prevFile.filename, prevFile.buf);
            }
          }

          const saveRes = contextualMediaStore.saveItemMedia({
            itemKey: submission.targetItemKey,
            kind: mediaKind,
            base64Data: buf.toString('base64'),
            sectionLabel: submission.targetSection,
            topicLabel: submission.targetTopic,
            itemLabel: submission.targetLabel,
            sanskritText: submission.sanskritWordOrText,
            altText: submission.targetLabel,
            durationSec: primaryFile.durationSec,
            source: 'uploaded',
            actor: `${admin.email} (approved from ${submission.developerEmail})`,
          });

          if (!saveRes.ok) {
            return { ok: false, status: saveRes.status, error: saveRes.error };
          }

          const publishedSlot =
            mediaKind === 'audio'
              ? saveRes.override.audio
              : mediaKind === 'image'
                ? saveRes.override.image
                : mediaKind === 'animation'
                  ? saveRes.override.animation
                  : saveRes.override.video;

          const backup: PublishedBackupMetadata = {
            backupId,
            publishedAt: nowIso,
            publishedBy: admin.email,
            targetStore: 'contextual_media',
            targetItemKey: submission.targetItemKey,
            createdNewRecord: !prevSlot,
            backupFilename,
            previousOverrideJson: existingOverride ? JSON.stringify(existingOverride) : null,
            publishedFilename: publishedSlot?.filename ?? null,
          };

          return { ok: true, backup };
        },
      );

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      if (result.published.length > 0 && syncLiveAudioInventory) {
        try {
          syncLiveAudioInventory(false);
        } catch {
          // Non-fatal inventory sync
        }
      }

      res.json({
        ok: true,
        published: result.published.map((s) =>
          tempDevStore.hydrateSubmissionPreviewUrls(s, { uid: admin.uid, role: 'SUPER_ADMIN' }),
        ),
        failed: result.failed,
      });
    },
  );

  // 13. Super Admin Rollback of a Published Submission (restores backup cleanly)
  app.post(
    '/api/dev-staging/admin/rollback/:id',
    requireSuperAdmin,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const admin = (req as DeveloperAuthorizedRequest).authorizedDeveloper!;
      const id = String(req.params.id || '').trim();
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Owner initiated rollback';

      const result = tempDevStore.rollbackPublishedSubmission(
        id,
        { email: admin.email, uid: admin.uid },
        reason,
        (submission, readBackupFile) => {
          const backup = submission.backup;
          if (!backup) {
            return { ok: false, status: 404, error: 'No backup metadata available for rollback.' };
          }

          if (backup.targetStore === 'dev_cms' && backup.createdCmsItemId) {
            devCmsStore.deleteSanskritContent(backup.createdCmsItemId);
            const firstFile = submission.files[0];
            if (firstFile) {
              contextualMediaStore.softDeleteItemMedia({
                itemKey: `cms:${backup.createdCmsItemId}`,
                kind: firstFile.kind,
                actor: `${admin.email} (rollback)`,
              });
            }
            return { ok: true };
          }

          if (backup.targetStore === 'contextual_media') {
            const primaryFile = submission.files[0];
            const mediaKind: ContextualMediaKind =
              primaryFile?.kind === 'audio'
                ? 'audio'
                : primaryFile?.kind === 'animation'
                  ? 'animation'
                  : primaryFile?.kind === 'video'
                    ? 'video'
                    : 'image';

            if (!backup.createdNewRecord && backup.backupFilename) {
              const prevBuf = readBackupFile(submission.id, backup.backupFilename);
              if (!prevBuf) {
                return { ok: false, status: 404, error: 'Backed-up previous production file is missing.' };
              }
              const restored = contextualMediaStore.saveItemMedia({
                itemKey: backup.targetItemKey,
                kind: mediaKind,
                base64Data: prevBuf.toString('base64'),
                sectionLabel: submission.targetSection,
                topicLabel: submission.targetTopic,
                itemLabel: submission.targetLabel,
                sanskritText: submission.sanskritWordOrText,
                source: 'uploaded',
                actor: `${admin.email} (rollback)`,
              });
              if (!restored.ok) {
                return { ok: false, status: restored.status, error: restored.error };
              }
              return { ok: true };
            }

            // No custom asset existed before publish: revert cleanly back to original built-in / approved asset
            contextualMediaStore.softDeleteItemMedia({
              itemKey: backup.targetItemKey,
              kind: mediaKind,
              actor: `${admin.email} (rollback)`,
            });
            return { ok: true };
          }

          return { ok: true };
        },
      );

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      res.json({
        ok: true,
        submission: tempDevStore.hydrateSubmissionPreviewUrls(result.submission, {
          uid: admin.uid,
          role: 'SUPER_ADMIN',
        }),
      });
    },
  );

  // 14. Owner Access Policy Control (Expiry Date/Time + Immediate Revoke / Restore)
  app.put(
    '/api/dev-staging/admin/access-policy',
    requireSuperAdmin,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const admin = (req as DeveloperAuthorizedRequest).authorizedDeveloper!;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = tempDevStore.updateAccessPolicy(
        {
          enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
          revoked: typeof body.revoked === 'boolean' ? body.revoked : undefined,
          expiresAt:
            body.expiresAt === null || typeof body.expiresAt === 'string'
              ? body.expiresAt
              : undefined,
          notes: typeof body.notes === 'string' ? body.notes : undefined,
        },
        { email: admin.email, uid: admin.uid },
      );

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        policyEvaluation: result.evaluation,
      });
    },
  );

  // 15. Complete Audit History (Super Admin ONLY)
  app.get('/api/dev-staging/admin/audit-log', requireSuperAdmin, (req, res) => {
    const limit = Math.max(10, Math.min(500, Number(req.query.limit) || 200));
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      events: tempDevStore.listAuditEvents(limit),
    });
  });
}
