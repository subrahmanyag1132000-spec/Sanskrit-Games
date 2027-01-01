import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assessSanskritPronunciation } from './sanskritPronunciationAssessor.ts';
import {
  createRequireAuthorizedDeveloper,
  evaluateRoleAuthorization,
  type DeveloperAuthorizedRequest,
} from './developerAccessControl.ts';
import { TempDeveloperStore } from './tempDeveloperStore.ts';
import { registerTempDeveloperRoutes } from './tempDeveloperRoutes.ts';
import { VersionControlStore } from './versionControlStore.ts';
import { registerVersionControlRoutes } from './versionControlRoutes.ts';
import { AudioLibraryStore } from './audioLibraryStore.ts';
import { extractAudioEntriesFromZip } from './wavAndZipUtils.ts';
import { getVexylTtsAdapter } from './ttsProviderAdapter.ts';
import { APPROVED_VOICE_CONFIG } from './approvedVoiceConfig.ts';
import { AbhyasaStore } from './abhyasaStore.ts';
import { DevVoiceRecordingStore } from './devVoiceRecordingStore.ts';
import { DeveloperCmsStore } from './developerCmsStore.ts';
import { ContextualMediaStore } from './contextualMediaStore.ts';
import { StarEconomyStore } from './starEconomyStore.ts';
import type { ContextualAbhyasaBinding, ContextualMediaKind } from '../shared/contextualMediaTypes.ts';
import {
  getMimeForFormat,
  type AudioContentType,
  type AudioPriority,
  type BulkQueueState,
  type SpeechLanguage,
  type StudioVoiceName,
  type TtsKind,
} from './audioTypes.ts';
import type { AbhyasaQuestion } from '../shared/abhyasaTypes.ts';
import type {
  DevSiteSettings,
  ItemAudioSourceMode,
  RecordableItemType,
  RecordingWorkflowStatus,
  SanskritContentCategory,
} from '../shared/developerTypes.ts';
import {
  extractBearerFromRequest,
  verifyFirebaseIdToken,
  type VerifiedFirebaseUser,
} from './firebaseTokenVerifier.ts';
import {
  createChallengeSeedOnServer,
  finalizeAttemptOnServer,
  validateSingleAnswerOnServer,
  type SubmittedResponseInput,
} from './learnerValidation.ts';

const __filename = fileURLToPath(import.meta.url);
// Workspace root (one level above server/)
const __dirname = path.resolve(path.dirname(__filename), '..');

function isQuotaExhaustedError(err: unknown): boolean {
  const status =
    (err as { status?: number; statusCode?: number })?.status ??
    (err as { statusCode?: number })?.statusCode;
  if (status === 429) return true;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /429|RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(msg);
}

function detectSpeechLanguage(text: string, kind: TtsKind, requested?: unknown): SpeechLanguage {
  if (requested === 'sa' || requested === 'en' || requested === 'kn' || requested === 'hi') {
    return requested;
  }
  if (kind === 'companion-wrong') return 'en';
  if (
    kind === 'sanskrit' ||
    kind === 'sutra' ||
    kind === 'shloka' ||
    kind === 'subhashita' ||
    kind === 'sentence' ||
    kind === 'companion-correct'
  ) {
    return 'sa';
  }
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  return 'en';
}

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function csvEscape(val: string | number): string {
  const raw = String(val);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
  'audio/flac',
]);

const VALID_TTS_KINDS = new Set<TtsKind>([
  'sanskrit',
  'sutra',
  'shloka',
  'subhashita',
  'sentence',
  'companion-correct',
  'companion-wrong',
  'instruction',
]);

export interface MountedBackendHandle {
  closeVite: () => Promise<void>;
  scheduleBackgroundStartupHooks: () => void;
}

export async function mountShabdaFunBackend(
  app: express.Express,
  options: { isProd: boolean; distDir: string },
): Promise<MountedBackendHandle> {
  const IS_PROD = options.isProd;
  const DIST_DIR = options.distDir;
  const hmrDisabled = process.env.DISABLE_HMR === 'true';
  let viteInstance: Awaited<ReturnType<typeof import('vite')['createServer']>> | null = null;
  let viteInitError: unknown = null;

  // Overlap async Vite setup with synchronous store loading so cold boot is as fast as possible
  const earlyVitePromise = !IS_PROD
    ? (async () => {
        try {
          const { createServer: createViteServer } = await import('vite');
          const vite = await createViteServer({
            server: {
              middlewareMode: true,
              hmr: hmrDisabled ? false : undefined,
              ws: hmrDisabled ? false : undefined,
              watch: hmrDisabled ? null : undefined,
            },
            appType: 'spa',
          });
          viteInstance = vite;
          return vite;
        } catch (err) {
          viteInitError = err;
          return null;
        }
      })()
    : null;
  earlyVitePromise?.catch(() => {});

  const audioStore = new AudioLibraryStore(__dirname);
  const abhyasaStore = new AbhyasaStore(__dirname);
  const devVoiceStore = new DevVoiceRecordingStore(__dirname);
  const devCmsStore = new DeveloperCmsStore(__dirname);
  const contextualMediaStore = new ContextualMediaStore(__dirname);
  const starEconomyStore = new StarEconomyStore(__dirname);
  const tempDevStore = new TempDeveloperStore(__dirname);
  const versionControlStore = new VersionControlStore(__dirname);
  const syncLiveAudioInventory = (autoEnqueueChanges = false) => {
    const summary = audioStore.syncCompleteInventory({
      liveAbhyasaExercises: abhyasaStore.listExercisesWithValidation().map((item) => item.exercise),
      liveCmsItems: devCmsStore.listSanskritContent(),
      liveCmsGames: devCmsStore.listGames(),
      persist: true,
      autoEnqueueChanges,
    });
    return summary;
  };

  // Strict Super Admin middleware: verifies Firebase Google Sign-In ID token + owner allowlist on EVERY protected route.
  // Any unauthorized attempt by TEMPORARY_DEVELOPER or learners is rejected with 403 and logged in audit history.
  const requireAdminAuth = createRequireAuthorizedDeveloper({
    rootDir: __dirname,
    onForbiddenAttempt: (ctx) => {
      tempDevStore.recordAuditEvent({
        action: 'unauthorized_action_blocked',
        actorEmail: ctx.actorEmail,
        actorUid: ctx.actorUid,
        actorRole: ctx.actorRole,
        allowed: false,
        endpoint: ctx.endpoint,
        method: ctx.method,
        summary: `Blocked ${ctx.method} ${ctx.endpoint} (${ctx.code})`,
        reason: ctx.reason,
      });
    },
  });

  // Helper: serves an in-memory/disk audio Buffer with full HTTP Range (206 Partial Content),
  // ETag/304, immutable 1-year caching, and Server-Timing diagnostics.
  const sendAudioBufferWithRange = (
    req: express.Request,
    res: express.Response,
    buffer: Buffer,
    mimeType: string,
    etag: string,
    lookupMs: number,
    extraHeaders: Record<string, string>,
  ) => {
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Server-Timing', `lookup;dur=${lookupMs.toFixed(2)}`);
    for (const [k, v] of Object.entries(extraHeaders)) {
      res.setHeader(k, v);
    }

    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return;
    }

    const total = buffer.length;
    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
      const firstRange = rangeHeader.slice(6).split(',')[0].trim();
      const match = /^(\d*)-(\d*)$/.exec(firstRange);
      if (match) {
        let start = match[1] ? Number(match[1]) : 0;
        let end = match[2] ? Number(match[2]) : total - 1;
        if (!match[1] && match[2]) {
          // Suffix byte range: bytes=-N
          const suffix = Number(match[2]);
          start = Math.max(0, total - suffix);
          end = total - 1;
        }
        if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start < total) {
          end = Math.min(total - 1, Math.max(start, end));
          const chunk = buffer.subarray(start, end + 1);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(chunk.length));
          res.status(206).send(chunk);
          return;
        }
        res.setHeader('Content-Range', `bytes */${total}`);
        res.status(416).end();
        return;
      }
    }

    res.setHeader('Content-Length', String(total));
    res.status(200).send(buffer);
  };

  // Strictly block direct HTTP access to internal backup vault, staging area, Git history, and private config files
  app.use((req, res, next) => {
    const reqPath = (req.path || '').replace(/\\/g, '/').toLowerCase();
    if (
      reqPath === '/version-backups' ||
      reqPath.startsWith('/version-backups/') ||
      reqPath === '/developer-staging' ||
      reqPath.startsWith('/developer-staging/') ||
      reqPath === '/.git' ||
      reqPath.startsWith('/.git/') ||
      reqPath === '/.env' ||
      reqPath.startsWith('/.env.') ||
      reqPath === '/audio-library/admin-auth.json'
    ) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).type('text/plain').send('Forbidden');
      return;
    }
    next();
  });

  // Serve canonical permanent ShabdaFun audio library (/shabdafun-audio/*) with strong caching & Range support
  app.use(
    '/shabdafun-audio',
    express.static(path.resolve(__dirname, 'public/shabdafun-audio'), {
      maxAge: '365d',
      etag: true,
      acceptRanges: true,
      setHeaders: (res, filePath) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        if (filePath.endsWith('.json')) {
          res.setHeader('Cache-Control', 'no-cache');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    }),
  );

  // Serve legacy permanent static audio assets directly (frog croaks, companion clips, dev recordings, and organized folders)
  app.use(
    '/audio',
    express.static(path.resolve(__dirname, 'public/audio'), {
      maxAge: '365d',
      etag: true,
      acceptRanges: true,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    }),
  );

  // Serve published per-item contextual media (images, videos, audio) directly; Recycle Bin files stay private
  app.use(
    '/media/contextual',
    express.static(contextualMediaStore.publicBaseDir, {
      maxAge: '7d',
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    }),
  );

  const readDeployedVersionManifest = () => {
    const publishedRelease = versionControlStore.getCurrentPublished();
    const releaseMeta = publishedRelease
      ? {
          releaseStage: publishedRelease.stage,
          releaseTitle: publishedRelease.title,
          releaseNotes: publishedRelease.summary || publishedRelease.changes.slice(0, 2).join(' · '),
          publishedAt: publishedRelease.publishedAt || publishedRelease.createdAt,
        }
      : {
          releaseStage: 'published' as const,
          releaseTitle: undefined,
          releaseNotes: undefined,
          publishedAt: undefined,
        };

    const distVersionPath = path.resolve(__dirname, 'dist', 'version.json');
    if (IS_PROD && fs.existsSync(distVersionPath)) {
      try {
        const raw = fs.readFileSync(distVersionPath, 'utf8');
        const parsed = JSON.parse(raw) as {
          version?: string;
          buildId?: string;
          builtAt?: string;
        };
        if (parsed.buildId && typeof parsed.buildId === 'string') {
          return {
            version: publishedRelease?.version || parsed.version || '1.0.0',
            buildId: publishedRelease ? `${publishedRelease.version}-${publishedRelease.contentDigest.slice(0, 8)}` : parsed.buildId,
            builtAt: publishedRelease?.publishedAt || parsed.builtAt || '',
            ...releaseMeta,
          };
        }
      } catch {
        // Fall through to package/env fallback
      }
    }

    let pkgVersion = publishedRelease?.version || '1.0.0';
    try {
      const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as {
        version?: string;
      };
      if (!publishedRelease && pkg.version && pkg.version !== '0.0.0') {
        pkgVersion = pkg.version;
      }
    } catch {
      // ignore
    }

    if (!IS_PROD) {
      return {
        version: pkgVersion,
        buildId: process.env.SHABDAFUN_DEV_BUILD_ID?.trim() || 'dev-local',
        builtAt: publishedRelease?.publishedAt || '',
        ...releaseMeta,
      };
    }

    const fallbackRev =
      process.env.SHABDAFUN_BUILD_ID?.trim() ||
      process.env.K_REVISION?.trim() ||
      `${pkgVersion}-prod`;
    return {
      version: pkgVersion,
      buildId: publishedRelease ? `${publishedRelease.version}-${publishedRelease.contentDigest.slice(0, 8)}` : fallbackRev,
      builtAt: publishedRelease?.publishedAt || '',
      ...releaseMeta,
    };
  };

  const handleVersionManifestRequest = (_req: express.Request, res: express.Response) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json(readDeployedVersionManifest());
  };

  app.get('/version.json', handleVersionManifestRequest);
  app.get('/api/app-version', handleVersionManifestRequest);

  app.get('/api/health', async (_req, res) => {
    const quota = audioStore.getProviderQuotaStatus();
    const settings = audioStore.getSettings();
    const vexylHealth = await getVexylTtsAdapter().checkHealth();
    res.json({
      ok: true,
      ttsAvailable: true,
      activeProviderId: settings.activeProviderId,
      vexylVoiceStyle: settings.vexylVoiceStyle ?? 'default',
      freeGenerationReady: quota.canGenerateNow,
      monthlyBudgetInr: 0,
      pronunciationAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
      vexylTts: {
        reachable: vexylHealth.reachable,
        status: vexylHealth.status,
        model: vexylHealth.model,
        device: vexylHealth.device,
        cacheSize: vexylHealth.cacheSize,
        cacheCapacity: vexylHealth.cacheCapacity,
      },
      approvedVoice: {
        providerId: APPROVED_VOICE_CONFIG.providerId,
        modelId: APPROVED_VOICE_CONFIG.modelId,
        voiceId: APPROVED_VOICE_CONFIG.voiceId,
        sanskritLocale: APPROVED_VOICE_CONFIG.sanskritLocale,
      },
    });
  });

  // Public read-only audio availability summary (no secrets, no quota error noise)
  app.get('/api/audio/availability', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.json(audioStore.getPublicAvailabilitySummary());
  });

  // Public read-only manifest of permanently stored audio assets for direct cached playback (pre-serialized + ETag)
  app.get('/api/audio/manifest', (req, res) => {
    const t0 = performance.now();
    const cached = audioStore.getCachedPublicAudioManifest();
    const durMs = performance.now() - t0;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('ETag', cached.etag);
    res.setHeader('Server-Timing', `manifest;dur=${durMs.toFixed(2)}`);
    if (req.headers['if-none-match'] === cached.etag) {
      res.status(304).end();
      return;
    }
    res.status(200).send(cached.json);
  });

  // Instant public playback lookup by content ID (serves already-stored WAV directly with Range 206; zero TTS calls)
  app.get('/api/audio/by-id/:id', (req, res) => {
    const t0 = performance.now();
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 100) {
      res.status(400).json({ error: 'Invalid audio asset ID.' });
      return;
    }
    const found = audioStore.getStoredPlayableAssetById(id);
    const lookupMs = performance.now() - t0;
    if (!found) {
      res.setHeader('Server-Timing', `lookup;dur=${lookupMs.toFixed(2)}`);
      res.status(404).json({ error: 'Stored audio not yet available for this content ID.' });
      return;
    }
    const extraHeaders: Record<string, string> = {
      'X-TTS-Source': 'manifest-by-id',
      'X-TTS-Asset-Id': found.asset.id,
      'X-TTS-Voice': found.asset.voiceName,
      'X-TTS-Vexyl-Called': 'false',
    };
    if (found.asset.publicUrl) {
      extraHeaders['X-TTS-Public-Url'] = found.asset.publicUrl;
    }
    sendAudioBufferWithRange(req, res, found.buffer, found.mimeType, found.etag, lookupMs, extraHeaders);
  });

  // Instant read-only playback lookup by text/lang/kind (serves stored WAV with Range 206; strictly ZERO TTS/Vexyl calls)
  app.get('/api/audio/resolve', (req, res) => {
    const t0 = performance.now();
    const rawText = typeof req.query.text === 'string' ? req.query.text.trim() : '';
    const rawKind = typeof req.query.kind === 'string' ? req.query.kind : 'sanskrit';
    const rawLang = typeof req.query.lang === 'string' ? req.query.lang : undefined;
    const kind: TtsKind = VALID_TTS_KINDS.has(rawKind as TtsKind) ? (rawKind as TtsKind) : 'sanskrit';
    if (!rawText || rawText.length > 800) {
      res.status(400).json({ error: 'Invalid text query.' });
      return;
    }
    const language = detectSpeechLanguage(rawText, kind, rawLang);
    const found = audioStore.getStoredPlayableAssetByText({
      sourceText: rawText,
      languageCode: language,
      kind,
    });
    const lookupMs = performance.now() - t0;
    if (!found) {
      res.setHeader('Server-Timing', `lookup;dur=${lookupMs.toFixed(2)}`);
      res.setHeader('X-TTS-Vexyl-Called', 'false');
      res.status(404).json({ available: false, status: 'pending', vexylCalled: false });
      return;
    }
    const extraHeaders: Record<string, string> = {
      'X-TTS-Source': 'stored-resolve',
      'X-TTS-Asset-Id': found.asset.id,
      'X-TTS-Voice': found.asset.voiceName,
      'X-TTS-Vexyl-Called': 'false',
    };
    if (found.asset.publicUrl) {
      extraHeaders['X-TTS-Public-Url'] = found.asset.publicUrl;
    }
    sendAudioBufferWithRange(req, res, found.buffer, found.mimeType, found.etag, lookupMs, extraHeaders);
  });

  // Public read-only manifest of ONLY published Developer Voice Recordings + Contextual Per-Item Audio Overrides
  app.get('/api/audio/dev-manifest', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    const settings = devCmsStore.getSettingsState().published;
    const enabled = settings.audioPreferences?.preferDeveloperRecordingsWhenPublished !== false;
    const mergedByItemKey = new Map<
      string,
      {
        itemKey: string;
        sanskritText: string;
        publicUrl: string;
        mimeType: string;
        version: number;
        assetId: string;
        updatedAt: string;
      }
    >();
    if (enabled) {
      for (const entry of devVoiceStore.getPublishedVoiceManifest()) {
        mergedByItemKey.set(entry.itemKey, entry);
      }
    }
    // Contextual per-item recordings/uploads explicitly saved on an item take precedence for that exact itemKey
    for (const ctxEntry of contextualMediaStore.getPublishedAudioOverrides()) {
      mergedByItemKey.set(ctxEntry.itemKey, ctxEntry);
    }
    res.json({
      enabled: true,
      overrides: Array.from(mergedByItemKey.values()),
    });
  });

  // Serve lightweight vocabulary animations with strong browser caching and nosniff protection
  app.use(
    '/assets/vocab-animations',
    express.static(path.resolve(__dirname, 'public', 'assets', 'vocab-animations'), {
      maxAge: '7d',
      etag: true,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=604800');
      },
    }),
  );

  // Serve Abhyāsa animated WebP packs with strong browser caching so revisiting lessons doesn't burst the preview proxy
  const publicAssetsDir = path.resolve(__dirname, 'public', 'assets');
  if (fs.existsSync(publicAssetsDir)) {
    for (const entry of fs.readdirSync(publicAssetsDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !entry.name.startsWith('abhyasa-')) continue;
      app.use(
        `/assets/${entry.name}`,
        express.static(path.join(publicAssetsDir, entry.name), {
          maxAge: '7d',
          etag: true,
          setHeaders: (res) => {
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Cache-Control', 'public, max-age=604800');
          },
        }),
      );
    }
  }

  app.use(
    '/media/contextual/animations',
    express.static(contextualMediaStore.publicAnimationsDir, {
      maxAge: '7d',
      etag: true,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=604800');
      },
    }),
  );

  // Public read-only manifest of published per-item contextual images, videos, animations, and audio (never exposes Recycle Bin)
  app.get('/api/contextual-media/manifest', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.json(contextualMediaStore.getPublicManifest());
  });

  // Public read-only published Website Appearance, Sections & Games Configuration
  app.get('/api/site-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.json(devCmsStore.getPublicSiteConfig());
  });

  // Public read-only developer-configured Global Audio Settings applied automatically to all learners
  app.get('/api/audio-settings', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(devCmsStore.getGlobalAudioSettings());
  });

  // Explicitly deny any non-GET mutation attempts on the public read-only audio settings endpoint
  app.all('/api/audio-settings', (_req, res) => {
    res.status(403).json({
      error: 'Access denied. Only the authorized developer may modify audio settings.',
      code: 'DEVELOPER_FORBIDDEN',
    });
  });

  // Public read-only Manduka's Pond clue star pricing configuration
  app.get('/api/stars/config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(starEconomyStore.getPricingConfig());
  });

  // Explicitly deny any non-GET mutation attempts on the public clue pricing endpoint
  app.all('/api/stars/config', (_req, res) => {
    res.status(403).json({
      error: 'Access denied. Only the authorized developer may change clue star costs.',
      code: 'DEVELOPER_FORBIDDEN',
    });
  });

  /**
   * Cache-first, read-only learner playback endpoint locked strictly to stored VEXYL Aryan audio:
   * 1. Approved stored VEXYL file -> instant playback (0 API calls)
   * 2. Existing stored VEXYL file (pending review) -> instant playback (0 API calls)
   * 3. Not yet generated -> mark pending, return 202 JSON cleanly (NEVER calls live VEXYL or Google!)
   */
  app.post('/api/tts', express.json({ limit: '64kb' }), async (req, res) => {
    try {
      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const rawKind = req.body?.kind;
      const rawLanguage = req.body?.language;

      const kind: TtsKind =
        typeof rawKind === 'string' && VALID_TTS_KINDS.has(rawKind as TtsKind)
          ? (rawKind as TtsKind)
          : 'sanskrit';

      // Strictly ignore any requested alternate voice; always use ShabdaFun's locked approved voice.
      const voiceName: StudioVoiceName = APPROVED_VOICE_CONFIG.voiceId;

      const effectiveText =
        rawText ||
        (kind === 'companion-correct'
          ? 'उत्तमम्!'
          : kind === 'companion-wrong'
            ? 'पुनः प्रयत्नं करोतु!'
            : '');

      if (!effectiveText || effectiveText.length > 800) {
        res.status(400).json({ error: 'Please provide valid text (1–800 characters).' });
        return;
      }

      const t0 = performance.now();
      const language = detectSpeechLanguage(effectiveText, kind, rawLanguage);
      const result = await audioStore.resolveAudioForPlayback({
        sourceText: effectiveText,
        languageCode: language,
        kind,
        voiceName,
        callerIp: getClientIp(req),
        isAdminTrigger: false,
      });
      const durMs = performance.now() - t0;

      if (!result.ok) {
        // Return 202 Accepted cleanly so learners NEVER wait on live VEXYL synthesis or see errors
        res.setHeader('Server-Timing', `resolve;dur=${durMs.toFixed(2)}`);
        res.setHeader('X-TTS-Vexyl-Called', 'false');
        res.status(202).json({
          available: false,
          status: 'pending',
          code: result.code,
          assetId: result.asset.id,
          retryAfterSec: result.retryAfterSec,
          vexylCalled: false,
        });
        return;
      }

      const vexylCalled = result.source === 'generated-free-tier' ? 'true' : 'false';
      res.setHeader('Content-Type', result.mimeType);
      res.setHeader('Content-Length', String(result.audioBuffer.length));
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Server-Timing', `resolve;dur=${durMs.toFixed(2)}`);
      res.setHeader('X-TTS-Language', language);
      res.setHeader('X-TTS-Locale', result.resolvedLocale);
      res.setHeader('X-TTS-Source', result.source);
      res.setHeader('X-TTS-Vexyl-Called', vexylCalled);
      res.setHeader('X-TTS-Asset-Id', result.asset.id);
      res.setHeader('X-TTS-Approval', result.asset.approvalStatus);
      res.setHeader('X-TTS-Provider', result.asset.providerId || APPROVED_VOICE_CONFIG.providerId);
      res.setHeader('X-TTS-Model', result.asset.modelId || APPROVED_VOICE_CONFIG.modelId);
      res.setHeader('X-TTS-Voice', result.asset.voiceName);
      if (result.asset.publicUrl) {
        res.setHeader('X-TTS-Public-Url', result.asset.publicUrl);
      }
      res.status(200).send(result.audioBuffer);
    } catch {
      res.setHeader('X-TTS-Vexyl-Called', 'false');
      res.status(202).json({
        available: false,
        status: 'pending',
        code: 'PENDING_FREE_QUOTA',
        vexylCalled: false,
      });
    }
  });

  // =========================================================================
  // Administrator Audio Auth & Management Routes (Locked strictly to Google Sign-In)
  // =========================================================================

  app.get('/api/admin/audio/auth-status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ authMode: 'google_only', setupRequired: false });
  });

  app.post('/api/admin/audio/setup', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(403).json({
      error: 'Access denied. Developer access is restricted exclusively to verified Google Sign-In for the authorized developer account.',
      code: 'DEVELOPER_AUTH_GOOGLE_ONLY',
    });
  });

  app.post('/api/admin/audio/login', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(403).json({
      error: 'Access denied. Developer access is restricted exclusively to verified Google Sign-In for the authorized developer account.',
      code: 'DEVELOPER_AUTH_GOOGLE_ONLY',
    });
  });

  app.post('/api/admin/audio/logout', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true });
  });

  app.get('/api/admin/audio/overview', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(audioStore.getOverview());
  });

  app.get('/api/admin/audio/assets', requireAdminAuth, (req, res) => {
    const priority = req.query.priority ? Number(req.query.priority) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const approval = typeof req.query.approval === 'string' ? req.query.approval : undefined;
    const kind = typeof req.query.kind === 'string' ? req.query.kind : undefined;
    const contentType = typeof req.query.contentType === 'string' ? req.query.contentType : undefined;
    const section = typeof req.query.section === 'string' ? req.query.section : undefined;
    const language = typeof req.query.language === 'string' ? req.query.language : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      assets: audioStore.listAssets({
        priority,
        status,
        approval,
        kind,
        contentType,
        section,
        language,
        search,
      }),
    });
  });

  app.get('/api/admin/audio/assets/:id/preview', requireAdminAuth, (req, res) => {
    const asset = audioStore.getAssetById(String(req.params.id));
    if (!asset || !asset.fileLocation) {
      res.status(404).json({ error: 'No stored audio file found for this asset.' });
      return;
    }
    const buf = audioStore.readAssetBuffer(asset);
    if (!buf) {
      res.status(404).json({ error: 'Audio file could not be read from storage.' });
      return;
    }
    res.setHeader('Content-Type', getMimeForFormat(asset.fileFormat));
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(buf);
  });

  app.get('/api/admin/audio/assets/:id/download', requireAdminAuth, (req, res) => {
    const asset = audioStore.getAssetById(String(req.params.id));
    if (!asset || !asset.fileLocation) {
      res.status(404).json({ error: 'No stored audio file found for this asset.' });
      return;
    }
    const buf = audioStore.readAssetBuffer(asset);
    if (!buf) {
      res.status(404).json({ error: 'Audio file could not be read from storage.' });
      return;
    }
    const safeBase = asset.id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64) || 'shabdafun-audio';
    const ext =
      asset.fileFormat === 'mp3' || asset.fileFormat === 'ogg' || asset.fileFormat === 'm4a'
        ? asset.fileFormat
        : 'wav';
    const safeFilename = `${safeBase}-v${asset.audioVersion || 1}.${ext}`;
    res.setHeader('Content-Type', getMimeForFormat(asset.fileFormat));
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(buf);
  });

  app.post(
    '/api/admin/audio/assets/:id/approve',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const notes = typeof req.body?.notes === 'string' ? req.body.notes : undefined;
      const updated = audioStore.approveAsset(String(req.params.id), notes);
      if (!updated) {
        res.status(400).json({ error: 'Asset not found or has no audio file to approve.' });
        return;
      }
      res.json({ ok: true, asset: updated });
    },
  );

  app.post(
    '/api/admin/audio/assets/:id/reject',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      const updated = audioStore.rejectAsset(String(req.params.id), reason);
      if (!updated) {
        res.status(404).json({ error: 'Audio asset not found.' });
        return;
      }
      res.json({ ok: true, asset: updated });
    },
  );

  app.post(
    '/api/admin/audio/assets/:id/generate',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    async (req, res) => {
      const voice: StudioVoiceName = APPROVED_VOICE_CONFIG.voiceId;
      const confirmOverwriteApproved = Boolean(req.body?.confirmOverwriteApproved);
      const outcome = await audioStore.adminGenerateOrRegenerate(String(req.params.id), voice, {
        confirmOverwriteApproved,
      });
      if (!outcome) {
        res.status(404).json({ error: 'Audio asset not found or cannot be TTS-generated (SFX).' });
        return;
      }
      if (!outcome.ok) {
        const requiresConfirm = outcome.message.startsWith('CONFIRM_OVERWRITE_APPROVED:');
        res
          .status(requiresConfirm ? 409 : outcome.code === 'PENDING_FREE_QUOTA' ? 429 : 500)
          .json({
            ok: false,
            code: requiresConfirm ? 'CONFIRM_OVERWRITE_APPROVED' : outcome.code,
            error: outcome.message.replace(/^CONFIRM_OVERWRITE_APPROVED:\s*/, ''),
            asset: outcome.asset,
          });
        return;
      }
      res.json({
        ok: true,
        source: outcome.source,
        resolvedLocale: outcome.resolvedLocale,
        asset: outcome.asset,
      });
    },
  );

  app.post('/api/admin/audio/assets/:id/delete', requireAdminAuth, (req, res) => {
    const updated = audioStore.softDeleteAssetAudio(String(req.params.id));
    if (!updated) {
      res.status(400).json({ error: 'Audio asset not found, has no file, or is a protected SFX.' });
      return;
    }
    res.json({ ok: true, asset: updated });
  });

  app.post(
    '/api/admin/audio/assets/:id/recover',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const targetVersion =
        typeof req.body?.version === 'number' && Number.isFinite(req.body.version)
          ? Math.floor(req.body.version)
          : undefined;
      const result = audioStore.recoverAssetAudio(String(req.params.id), targetVersion);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({ ok: true, asset: result.asset });
    },
  );

  app.post(
    '/api/admin/audio/generate-text',
    requireAdminAuth,
    express.json({ limit: '32kb' }),
    async (req, res) => {
      const sourceText = typeof req.body?.sourceText === 'string' ? req.body.sourceText.trim() : '';
      if (!sourceText || sourceText.length > 800) {
        res.status(400).json({ error: 'Please enter valid text (1–800 characters).' });
        return;
      }
      const rawKind = req.body?.kind;
      const kind =
        typeof rawKind === 'string' && VALID_TTS_KINDS.has(rawKind as TtsKind)
          ? (rawKind as TtsKind)
          : undefined;
      const rawPriority = Number(req.body?.priority);
      const priority =
        rawPriority === 1 || rawPriority === 2 || rawPriority === 3
          ? (rawPriority as AudioPriority)
          : undefined;
      const languageCode: SpeechLanguage =
        req.body?.languageCode === 'en' ||
        req.body?.languageCode === 'kn' ||
        req.body?.languageCode === 'hi'
          ? req.body.languageCode
          : 'sa';

      const outcome = await audioStore.createAndGenerateNewText({
        sourceText,
        languageCode,
        kind,
        priority,
        category: typeof req.body?.category === 'string' ? req.body.category : undefined,
        emotion: typeof req.body?.emotion === 'string' ? req.body.emotion : undefined,
        linkedLesson: typeof req.body?.linkedLesson === 'string' ? req.body.linkedLesson : undefined,
        notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      });

      if (!outcome.ok) {
        res.status(outcome.code === 'PENDING_FREE_QUOTA' ? 429 : 500).json({
          ok: false,
          code: outcome.code,
          error: outcome.message,
          asset: outcome.asset,
        });
        return;
      }

      res.json({
        ok: true,
        source: outcome.source,
        resolvedLocale: outcome.resolvedLocale,
        asset: outcome.asset,
      });
    },
  );

  app.post('/api/admin/audio/inventory-sync', requireAdminAuth, (_req, res) => {
    const summary = syncLiveAudioInventory(true);
    res.json({ ok: true, summary, overview: audioStore.getOverview() });
  });

  // ---- Resumable Persistent Bulk Queue, Verification & ZIP Export Routes ----
  app.get('/api/admin/audio/bulk/status', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      bulkQueue: audioStore.getBulkQueueStatus(),
      zipExport: audioStore.getExportZipInfo(),
    });
  });

  app.post(
    '/api/admin/audio/bulk/start',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const rawScope = req.body?.scope;
      const scope: BulkQueueState['scope'] =
        rawScope === 'all-sanskrit' ||
        rawScope === 'missing-sanskrit' ||
        rawScope === 'failed' ||
        rawScope === 'feedback' ||
        rawScope === 'sample'
          ? rawScope
          : 'missing-sanskrit';
      const batchLimit =
        typeof req.body?.batchLimit === 'number' && Number.isFinite(req.body.batchLimit)
          ? Math.floor(req.body.batchLimit)
          : undefined;
      const concurrency: 1 | 2 = req.body?.concurrency === 2 ? 2 : 1;
      const onlySanskrit = req.body?.onlySanskrit !== false;
      const section = typeof req.body?.section === 'string' ? req.body.section : undefined;
      const rawContentType = req.body?.contentType;
      const validTypes = new Set<AudioContentType>([
        'word',
        'sentence',
        'question',
        'answer',
        'instruction',
        'feedback',
        'other',
      ]);
      const contentType =
        typeof rawContentType === 'string' && validTypes.has(rawContentType as AudioContentType)
          ? (rawContentType as AudioContentType)
          : undefined;

      const started = audioStore.startBulkQueue({
        scope,
        batchLimit,
        concurrency,
        onlySanskrit,
        section,
        contentType,
      });
      if (!started.ok) {
        res.status(409).json({ ok: false, error: started.error });
        return;
      }
      res.json({ ok: true, bulkQueue: started.status });
    },
  );

  app.post('/api/admin/audio/bulk/pause', requireAdminAuth, (_req, res) => {
    res.json({ ok: true, bulkQueue: audioStore.pauseBulkQueue() });
  });

  app.post('/api/admin/audio/bulk/resume', requireAdminAuth, (_req, res) => {
    const resumed = audioStore.resumeBulkQueue();
    if (!resumed.ok) {
      res.status(400).json({ ok: false, error: resumed.error });
      return;
    }
    res.json({ ok: true, bulkQueue: resumed.status });
  });

  app.post('/api/admin/audio/bulk/retry-failed', requireAdminAuth, (_req, res) => {
    const retried = audioStore.retryFailedBulkQueue();
    if (!retried.ok) {
      res.status(409).json({ ok: false, error: retried.error });
      return;
    }
    res.json({ ok: true, bulkQueue: retried.status });
  });

  // ---- Section-Wise Audio Generation, Emotion Profiles & Developer-Only Notification Routes ----
  app.get('/api/admin/audio/sections', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      sections: audioStore.getSectionSummaries(),
      bulkQueue: audioStore.getBulkQueueStatus(),
      unreadNotifications: audioStore.getUnreadNotificationCount(),
    });
  });

  app.post(
    '/api/admin/audio/sections/generate',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const concurrency: 1 | 2 = req.body?.concurrency === 2 ? 2 : 1;
      if (req.body?.allSections === true) {
        const started = audioStore.startAllSectionsGeneration({ concurrency });
        if (!started.ok) {
          res.status(409).json({ ok: false, error: started.error });
          return;
        }
        res.json({
          ok: true,
          bulkQueue: started.status,
          sectionOrder: started.sectionOrder,
          sections: audioStore.getSectionSummaries(),
        });
        return;
      }

      const sectionName = typeof req.body?.sectionName === 'string' ? req.body.sectionName.trim() : '';
      if (!sectionName) {
        res.status(400).json({ ok: false, error: 'sectionName or allSections: true is required.' });
        return;
      }
      const started = audioStore.startSectionGeneration(sectionName, {
        concurrency,
        retryFailedOnly: Boolean(req.body?.retryFailedOnly),
      });
      if (!started.ok) {
        res.status(409).json({ ok: false, error: started.error });
        return;
      }
      res.json({
        ok: true,
        queuedCount: started.queuedCount,
        bulkQueue: started.status,
        sections: audioStore.getSectionSummaries(),
      });
    },
  );

  app.post(
    '/api/admin/audio/sections/pause',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const sectionName = typeof req.body?.sectionName === 'string' ? req.body.sectionName.trim() : undefined;
      res.json({
        ok: true,
        bulkQueue: audioStore.pauseBulkQueue(sectionName),
        sections: audioStore.getSectionSummaries(),
      });
    },
  );

  app.post(
    '/api/admin/audio/sections/resume',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const sectionName = typeof req.body?.sectionName === 'string' ? req.body.sectionName.trim() : undefined;
      const resumed = audioStore.resumeBulkQueue(sectionName);
      if (!resumed.ok) {
        res.status(400).json({ ok: false, error: resumed.error });
        return;
      }
      res.json({
        ok: true,
        bulkQueue: resumed.status,
        sections: audioStore.getSectionSummaries(),
      });
    },
  );

  app.post(
    '/api/admin/audio/sections/retry-failed',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const sectionName = typeof req.body?.sectionName === 'string' ? req.body.sectionName.trim() : undefined;
      const retried = audioStore.retryFailedBulkQueue(sectionName);
      if (!retried.ok) {
        res.status(409).json({ ok: false, error: retried.error });
        return;
      }
      res.json({
        ok: true,
        bulkQueue: retried.status,
        sections: audioStore.getSectionSummaries(),
      });
    },
  );

  app.patch(
    '/api/admin/audio/assets/:id/emotion',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const id = String(req.params.id || '');
      const emotion = typeof req.body?.emotion === 'string' ? req.body.emotion : '';
      const regenerateNow = Boolean(req.body?.regenerateNow);
      const result = audioStore.updateAssetEmotion(id, emotion, regenerateNow);
      if (!result.ok) {
        res.status(404).json({ ok: false, error: result.error });
        return;
      }
      res.json({
        ok: true,
        asset: result.asset,
        enqueued: result.enqueued,
        bulkQueue: audioStore.getBulkQueueStatus(),
      });
    },
  );

  app.post(
    '/api/admin/audio/regenerate-selected',
    requireAdminAuth,
    express.json({ limit: '64kb' }),
    (req, res) => {
      const assetIds = Array.isArray(req.body?.assetIds)
        ? req.body.assetIds.filter((x: unknown): x is string => typeof x === 'string')
        : [];
      const emotion = typeof req.body?.emotion === 'string' ? req.body.emotion : undefined;
      const result = audioStore.regenerateSelectedAssets(assetIds, emotion);
      if (!result.ok) {
        res.status(400).json({ ok: false, error: result.error });
        return;
      }
      res.json({
        ok: true,
        queuedCount: result.queuedCount,
        bulkQueue: result.status,
        sections: audioStore.getSectionSummaries(),
      });
    },
  );

  app.get('/api/admin/audio/notifications', requireAdminAuth, (req, res) => {
    const limit = Number(req.query.limit) || 50;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      notifications: audioStore.listNotifications(limit),
      unreadCount: audioStore.getUnreadNotificationCount(),
      bulkQueue: audioStore.getBulkQueueStatus(),
      webPushConfigured: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
    });
  });

  app.post(
    '/api/admin/audio/notifications/read',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const id = typeof req.body?.id === 'string' ? req.body.id : undefined;
      const result = audioStore.markNotificationsRead(id);
      res.json({ ok: true, unreadCount: result.unreadCount });
    },
  );

  app.delete('/api/admin/audio/notifications', requireAdminAuth, (_req, res) => {
    audioStore.clearNotifications();
    res.json({ ok: true, unreadCount: 0 });
  });

  app.post('/api/admin/audio/verify', requireAdminAuth, (_req, res) => {
    const report = audioStore.verifyLibraryIntegrity();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, verification: report, overview: audioStore.getOverview() });
  });

  app.get('/api/admin/audio/pronunciation-quality', requireAdminAuth, (_req, res) => {
    const report = audioStore.getPronunciationQualityReport();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, report });
  });

  app.post(
    '/api/admin/audio/pronunciation-quality/evaluate',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    async (req, res) => {
      try {
        const maxItems =
          typeof req.body?.maxItems === 'number' && Number.isFinite(req.body.maxItems)
            ? Math.max(1, Math.min(2000, Math.floor(req.body.maxItems)))
            : undefined;
        const multimodalSampleLimit =
          typeof req.body?.multimodalSampleLimit === 'number' &&
          Number.isFinite(req.body.multimodalSampleLimit)
            ? Math.max(0, Math.min(10, Math.floor(req.body.multimodalSampleLimit)))
            : 0;
        const report = await audioStore.runPronunciationQualityEvaluation({
          maxItems,
          multimodalSampleLimit,
        });
        res.setHeader('Cache-Control', 'no-store');
        res.json({ ok: true, report });
      } catch (err) {
        res.status(500).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Pronunciation quality evaluation failed.',
        });
      }
    },
  );

  app.post(
    '/api/admin/audio/pronunciation-quality/regenerate-flagged',
    requireAdminAuth,
    express.json({ limit: '64kb' }),
    async (req, res) => {
      try {
        const assetIds = Array.isArray(req.body?.assetIds)
          ? req.body.assetIds.filter((x: unknown): x is string => typeof x === 'string')
          : undefined;
        const includeApproved = Boolean(req.body?.includeApproved);
        const maxToRegenerate =
          typeof req.body?.maxToRegenerate === 'number' && Number.isFinite(req.body.maxToRegenerate)
            ? Math.max(1, Math.min(50, Math.floor(req.body.maxToRegenerate)))
            : 25;
        const result = await audioStore.regenerateFlaggedPronunciationAssets({
          assetIds,
          includeApproved,
          maxToRegenerate,
        });
        res.setHeader('Cache-Control', 'no-store');
        res.json(result);
      } catch (err) {
        res.status(500).json({
          ok: false,
          error:
            err instanceof Error ? err.message : 'Failed to regenerate flagged pronunciation clips.',
        });
      }
    },
  );

  app.post('/api/admin/audio/build-zip', requireAdminAuth, (_req, res) => {
    const built = audioStore.buildLibraryZipArchive();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      zipExport: audioStore.getExportZipInfo(),
      verification: built.verification,
    });
  });

  app.get('/api/admin/audio/export-zip', requireAdminAuth, (req, res) => {
    const forceRebuild = req.query.rebuild === '1' || req.query.rebuild === 'true';
    if (forceRebuild || !fs.existsSync(audioStore.exportZipPath)) {
      audioStore.buildLibraryZipArchive();
    }
    if (!fs.existsSync(audioStore.exportZipPath)) {
      res.status(404).json({ error: 'Audio library ZIP archive could not be built.' });
      return;
    }
    const stat = fs.statSync(audioStore.exportZipPath);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', 'attachment; filename="shabdafun-audio-library.zip"');
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(audioStore.exportZipPath).pipe(res);
  });

  app.get('/api/admin/audio/batch/status', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, batchStatus: audioStore.getBatchGenerationStatus() });
  });

  app.post(
    '/api/admin/audio/batch/start',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const modeRaw = req.body?.mode;
      const mode: 'sample' | 'missing' | 'failed' | 'feedback' =
        modeRaw === 'sample' ||
        modeRaw === 'missing' ||
        modeRaw === 'failed' ||
        modeRaw === 'feedback'
          ? modeRaw
          : 'sample';
      const batchSize =
        typeof req.body?.batchSize === 'number' && Number.isFinite(req.body.batchSize)
          ? Math.floor(req.body.batchSize)
          : undefined;
      const rawPriority = Number(req.body?.priority);
      const priority =
        rawPriority === 1 || rawPriority === 2 || rawPriority === 3
          ? (rawPriority as AudioPriority)
          : undefined;
      const section = typeof req.body?.section === 'string' ? req.body.section : undefined;
      const onlySanskrit = req.body?.onlySanskrit !== false;

      const started = audioStore.startBatchGeneration({
        mode,
        batchSize,
        priority,
        section,
        onlySanskrit,
      });
      if (!started.ok) {
        res.status(409).json({ ok: false, error: started.error });
        return;
      }
      res.json({ ok: true, batchStatus: started.status });
    },
  );

  app.post('/api/admin/audio/batch/stop', requireAdminAuth, (_req, res) => {
    res.json({ ok: true, batchStatus: audioStore.stopBatchGeneration() });
  });

  app.post(
    '/api/admin/audio/assets/:id/link',
    requireAdminAuth,
    express.json({ limit: '32kb' }),
    (req, res) => {
      const rawKind = req.body?.kind;
      const validKind =
        typeof rawKind === 'string' && VALID_TTS_KINDS.has(rawKind as TtsKind)
          ? (rawKind as TtsKind)
          : undefined;
      const rawPriority = Number(req.body?.priority);
      const validPriority =
        rawPriority === 1 || rawPriority === 2 || rawPriority === 3
          ? (rawPriority as AudioPriority)
          : undefined;

      const updated = audioStore.linkAsset(String(req.params.id), {
        sourceText: typeof req.body?.sourceText === 'string' ? req.body.sourceText : undefined,
        linkedWordId: typeof req.body?.linkedWordId === 'string' ? req.body.linkedWordId : undefined,
        linkedLesson: typeof req.body?.linkedLesson === 'string' ? req.body.linkedLesson : undefined,
        category: typeof req.body?.category === 'string' ? req.body.category : undefined,
        priority: validPriority,
        kind: validKind,
        notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      });

      if (!updated) {
        res.status(404).json({ error: 'Audio asset not found.' });
        return;
      }
      res.json({ ok: true, asset: updated });
    },
  );

  app.post(
    '/api/admin/audio/upload',
    requireAdminAuth,
    express.json({ limit: '8mb' }),
    (req, res) => {
      const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
      const rawKind = req.body?.kind;
      const kind =
        typeof rawKind === 'string' && VALID_TTS_KINDS.has(rawKind as TtsKind)
          ? (rawKind as TtsKind)
          : undefined;
      const rawPriority = Number(req.body?.priority);
      const priority =
        rawPriority === 1 || rawPriority === 2 || rawPriority === 3
          ? (rawPriority as AudioPriority)
          : undefined;

      const result = audioStore.uploadManualAudio({
        assetId: typeof req.body?.assetId === 'string' ? req.body.assetId : undefined,
        sourceText: typeof req.body?.sourceText === 'string' ? req.body.sourceText : undefined,
        languageCode: req.body?.languageCode,
        kind,
        priority,
        category: typeof req.body?.category === 'string' ? req.body.category : undefined,
        linkedWordId: typeof req.body?.linkedWordId === 'string' ? req.body.linkedWordId : undefined,
        linkedLesson: typeof req.body?.linkedLesson === 'string' ? req.body.linkedLesson : undefined,
        voiceName: typeof req.body?.voiceName === 'string' ? req.body.voiceName : undefined,
        autoApprove: Boolean(req.body?.autoApprove),
        confirmOverwriteApproved: Boolean(req.body?.confirmOverwriteApproved),
        audioBase64,
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json({ ok: true, asset: result.asset });
    },
  );

  // ---- Bulk WAV / Audio File & ZIP Archive Upload Routes (Admin-only) ----
  app.post(
    '/api/admin/audio/bulk-upload-file',
    requireAdminAuth,
    express.raw({ type: '*/*', limit: '6mb' }),
    (req, res) => {
      const rawBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const rawNameHeader = typeof req.headers['x-audio-filename'] === 'string'
        ? req.headers['x-audio-filename']
        : '';
      let filename = '';
      try {
        filename = decodeURIComponent(rawNameHeader).trim();
      } catch {
        filename = rawNameHeader.trim();
      }
      if (!filename) {
        res.status(400).json({ ok: false, error: 'Missing x-audio-filename header.' });
        return;
      }

      const autoApprove = req.headers['x-auto-approve'] !== 'false';
      const overwriteExisting = req.headers['x-overwrite-existing'] === 'true';
      const overwriteApproved = req.headers['x-overwrite-approved'] === 'true';
      const deferPersist = req.headers['x-defer-persist'] === 'true';
      const sectionHint =
        typeof req.headers['x-section-hint'] === 'string'
          ? req.headers['x-section-hint'].trim().slice(0, 80)
          : undefined;

      const outcome = audioStore.bulkImportAudioBuffer({
        filename,
        data: rawBuf,
        autoApprove,
        overwriteExisting,
        overwriteApproved,
        sectionHint,
        deferPersist,
      });

      res.json({ ok: true, result: outcome });
    },
  );

  app.post(
    '/api/admin/audio/bulk-upload-zip',
    requireAdminAuth,
    express.raw({ type: '*/*', limit: '65mb' }),
    (req, res) => {
      const zipBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (zipBuf.length < 22) {
        res.status(400).json({ ok: false, error: 'Empty or invalid ZIP upload.' });
        return;
      }

      const autoApprove = req.headers['x-auto-approve'] !== 'false';
      const overwriteExisting = req.headers['x-overwrite-existing'] === 'true';
      const overwriteApproved = req.headers['x-overwrite-approved'] === 'true';
      const sectionHint =
        typeof req.headers['x-section-hint'] === 'string'
          ? req.headers['x-section-hint'].trim().slice(0, 80)
          : undefined;

      const extracted = extractAudioEntriesFromZip(zipBuf);
      if (!extracted.ok) {
        res.status(400).json({ ok: false, error: extracted.error });
        return;
      }

      const results: Array<{
        filename: string;
        status: 'imported' | 'skipped' | 'unmatched' | 'failed';
        assetId?: string;
        sourceText?: string;
        section?: string;
        matchedBy?: string;
        audioVersion?: number;
        publicUrl?: string | null;
        reason?: string;
      }> = extracted.skippedErrors.map((err) => ({
        filename: err.filename,
        status: 'failed' as const,
        reason: err.reason,
      }));

      let importedCount = 0;
      let skippedCount = 0;
      let unmatchedCount = 0;
      let failedCount = extracted.skippedErrors.length;

      for (const entry of extracted.entries) {
        const outcome = audioStore.bulkImportAudioBuffer({
          filename: entry.filename,
          data: entry.data,
          autoApprove,
          overwriteExisting,
          overwriteApproved,
          sectionHint,
          deferPersist: true,
        });
        results.push(outcome);
        if (outcome.status === 'imported') importedCount += 1;
        else if (outcome.status === 'skipped') skippedCount += 1;
        else if (outcome.status === 'unmatched') unmatchedCount += 1;
        else failedCount += 1;
      }

      const overview = importedCount > 0 ? audioStore.finalizeBulkImport() : audioStore.getOverview();

      res.json({
        ok: true,
        summary: {
          totalAudioFiles: extracted.entries.length + extracted.skippedErrors.length,
          ignoredNonAudio: extracted.ignoredNonAudio,
          imported: importedCount,
          skipped: skippedCount,
          unmatched: unmatchedCount,
          failed: failedCount,
        },
        results,
        overview,
      });
    },
  );

  app.post('/api/admin/audio/bulk-upload-finalize', requireAdminAuth, (_req, res) => {
    const overview = audioStore.finalizeBulkImport();
    res.json({ ok: true, overview });
  });

  app.get('/api/admin/audio/export-missing', requireAdminAuth, (req, res) => {
    const exported = audioStore.exportMissingAssets();
    const format = req.query.format === 'csv' ? 'csv' : 'json';

    if (format === 'csv') {
      const headers = [
        'id',
        'priority',
        'category',
        'sourceText',
        'languageCode',
        'kind',
        'linkedWordId',
        'linkedLesson',
        'generationStatus',
        'approvalStatus',
        'requestCount',
        'suggestedFilename',
        'cacheKey',
      ];
      const rows = exported.items.map((item) =>
        [
          item.id,
          item.priority,
          item.category,
          item.sourceText,
          item.languageCode,
          item.kind,
          item.linkedWordId,
          item.linkedLesson,
          item.generationStatus,
          item.approvalStatus,
          item.requestCount,
          item.suggestedFilename,
          item.cacheKey,
        ]
          .map(csvEscape)
          .join(','),
      );
      const csv = `\uFEFF${headers.join(',')}\n${rows.join('\n')}\n`;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="shabdafun-missing-sanskrit-audio.csv"',
      );
      res.send(csv);
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="shabdafun-missing-sanskrit-audio.json"',
    );
    res.send(JSON.stringify(exported, null, 2));
  });

  app.get('/api/admin/audio/vexyl-health', requireAdminAuth, async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const health = await getVexylTtsAdapter().checkHealth(true);
    res.json({ ok: true, vexylTts: health });
  });

  app.post(
    '/api/admin/audio/settings',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      if (
        typeof req.body?.activeProviderId === 'string' &&
        /gemini|google/i.test(req.body.activeProviderId)
      ) {
        res.status(400).json({
          ok: false,
          error: 'Google TTS has been permanently removed from ShabdaFun. Only VEXYL_TTS is permitted.',
        });
        return;
      }
      const updated = audioStore.updateSettings({
        activeProviderId:
          req.body?.activeProviderId === 'vexyl-tts'
            ? 'vexyl-tts'
            : req.body?.activeProviderId === 'manual-only'
              ? 'manual-only'
              : undefined,
        vexylVoiceStyle:
          req.body?.vexylVoiceStyle === 'default' ||
          req.body?.vexylVoiceStyle === 'warm' ||
          req.body?.vexylVoiceStyle === 'formal'
            ? req.body.vexylVoiceStyle
            : undefined,
        allowLearnerOnDemandFreeGeneration: false,
        conservativeDailyRequestCap:
          typeof req.body?.conservativeDailyRequestCap === 'number'
            ? req.body.conservativeDailyRequestCap
            : undefined,
        conservativeMonthlyRequestCap:
          typeof req.body?.conservativeMonthlyRequestCap === 'number'
            ? req.body.conservativeMonthlyRequestCap
            : undefined,
        conservativeMonthlyCharCap:
          typeof req.body?.conservativeMonthlyCharCap === 'number'
            ? req.body.conservativeMonthlyCharCap
            : undefined,
        requireAdminApprovalForGeneratedPlayback:
          typeof req.body?.requireAdminApprovalForGeneratedPlayback === 'boolean'
            ? req.body.requireAdminApprovalForGeneratedPlayback
            : undefined,
      });
      res.json({
        ok: true,
        settings: updated,
        providerQuota: audioStore.getProviderQuotaStatus(),
      });
    },
  );

  // =========================================================================
  // Visual Sanskrit Abhyāsa Public & Administrator Routes
  // =========================================================================

  app.get('/api/abhyasa/exercises', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.json({ exercises: abhyasaStore.listPublicExercises() });
  });

  app.get('/api/abhyasa/media/:filename', (req, res) => {
    const filePath = abhyasaStore.resolveMediaFilePath(String(req.params.filename || ''));
    if (!filePath) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(filePath);
  });

  app.get('/api/admin/abhyasa/exercises', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ items: abhyasaStore.listExercisesWithValidation() });
  });

  app.get('/api/admin/abhyasa/assets', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ assets: abhyasaStore.listAssets() });
  });

  app.post(
    '/api/admin/abhyasa/assets/upload',
    requireAdminAuth,
    express.json({ limit: '36mb' }),
    (req, res) => {
      const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
      const label = typeof req.body?.label === 'string' ? req.body.label : undefined;
      const result = abhyasaStore.uploadMediaAsset({ base64Data, label });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json({ ok: true, asset: result.asset });
    },
  );

  app.put(
    '/api/admin/abhyasa/exercises/:exerciseId/questions/:questionId',
    requireAdminAuth,
    express.json({ limit: '256kb' }),
    (req, res) => {
      const exerciseId = String(req.params.exerciseId || '');
      const questionId = String(req.params.questionId || '');
      const question = req.body?.question as AbhyasaQuestion;
      const result = abhyasaStore.upsertQuestion(exerciseId, questionId, question);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      syncLiveAudioInventory(true);
      res.json({ ok: true, exercise: result.exercise, validation: result.validation });
    },
  );

  app.delete(
    '/api/admin/abhyasa/exercises/:exerciseId/questions/:questionId',
    requireAdminAuth,
    (req, res) => {
      const exerciseId = String(req.params.exerciseId || '');
      const questionId = String(req.params.questionId || '');
      const actorEmail =
        (req as DeveloperAuthorizedRequest).authorizedDeveloper?.email || 'authorized-developer';
      versionControlStore.autoBackupBeforeChange(
        `Delete question ${exerciseId}/${questionId}`,
        actorEmail,
      );
      const result = abhyasaStore.deleteQuestion(exerciseId, questionId);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ ok: true, exercise: result.exercise, validation: result.validation });
    },
  );

  app.post(
    '/api/admin/abhyasa/exercises/:exerciseId/reorder',
    requireAdminAuth,
    express.json({ limit: '64kb' }),
    (req, res) => {
      const exerciseId = String(req.params.exerciseId || '');
      const orderedIds = Array.isArray(req.body?.orderedIds)
        ? req.body.orderedIds.filter((id: unknown): id is string => typeof id === 'string')
        : [];
      const result = abhyasaStore.reorderQuestions(exerciseId, orderedIds);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ ok: true, exercise: result.exercise, validation: result.validation });
    },
  );

  app.post(
    '/api/admin/abhyasa/exercises/:exerciseId/publish',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const exerciseId = String(req.params.exerciseId || '');
      const publish = Boolean(req.body?.publish);
      const result = abhyasaStore.setPublishStatus(exerciseId, publish);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error, validation: result.validation });
        return;
      }
      syncLiveAudioInventory(true);
      res.json({ ok: true, exercise: result.exercise, validation: result.validation });
    },
  );

  // =========================================================================
  // ShabdaFun Advanced Developer Control Panel API Routes (/api/dev/*)
  // =========================================================================

  const devActor = (req: express.Request): string =>
    (req as DeveloperAuthorizedRequest).authorizedDeveloper?.email || 'authorized-developer';

  // ---- Strict Single-Developer Verification (Verified Google Sign-In Only) ----
  app.get('/api/dev/auth/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ authMode: 'google_only', setupRequired: false });
  });

  app.get('/api/dev/auth/verify', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const bearer = extractBearerFromRequest(req);
    if (!bearer) {
      res.status(401).json({
        error: 'Developer authentication is required.',
        code: 'DEVELOPER_UNAUTHENTICATED',
      });
      return;
    }

    let verifiedUser: VerifiedFirebaseUser | null = null;
    try {
      verifiedUser = await verifyFirebaseIdToken(bearer, __dirname);
    } catch {
      res.status(401).json({
        error: 'Could not verify Google authentication token.',
        code: 'DEVELOPER_TOKEN_INVALID',
      });
      return;
    }

    const decision = evaluateRoleAuthorization(verifiedUser, () =>
      tempDevStore.evaluateTempAccess(),
    );
    if (!decision.authorized) {
      tempDevStore.recordAuditEvent({
        action: 'unauthorized_action_blocked',
        actorEmail: (verifiedUser?.email || 'unknown').trim().toLowerCase(),
        actorUid: verifiedUser?.uid || 'unknown',
        actorRole: decision.detectedRole,
        allowed: false,
        endpoint: req.originalUrl || req.path,
        method: req.method,
        summary: `Blocked developer login verification (${decision.code})`,
        reason: decision.error,
      });
      res.status(decision.status).json({
        error:
          decision.status === 403
            ? 'Access denied. This Google account is not authorised for developer access.'
            : decision.error,
        code: decision.code,
      });
      return;
    }

    const dev = decision.developer;
    if (dev.role === 'SUPER_ADMIN') {
      res.json({
        authorized: true,
        role: 'SUPER_ADMIN',
        uid: dev.uid,
        email: dev.email,
        provider: dev.signInProvider,
        permissions: {
          isSuperAdmin: true,
          canStageUploads: true,
          canReviewSubmissions: true,
          canPublish: true,
          canManageSettings: true,
          canDeleteProduction: true,
        },
      });
      return;
    }

    const tempEval = decision.tempAccessEvaluation ?? tempDevStore.evaluateTempAccess();
    res.json({
      authorized: true,
      role: 'TEMPORARY_DEVELOPER',
      uid: dev.uid,
      email: dev.email,
      provider: dev.signInProvider,
      permissions: {
        isSuperAdmin: false,
        canStageUploads: tempEval.isActive,
        canReviewSubmissions: false,
        canPublish: false,
        canManageSettings: false,
        canDeleteProduction: false,
      },
      tempAccessEvaluation: tempEval,
    });
  });

  app.post('/api/dev/auth/setup', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(403).json({
      error: 'Access denied. Developer access is restricted exclusively to verified Google Sign-In for the authorized developer account.',
      code: 'DEVELOPER_AUTH_GOOGLE_ONLY',
    });
  });

  app.post('/api/dev/auth/login', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(403).json({
      error: 'Access denied. Developer access is restricted exclusively to verified Google Sign-In for the authorized developer account.',
      code: 'DEVELOPER_AUTH_GOOGLE_ONLY',
    });
  });

  app.post('/api/dev/auth/recover', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(403).json({
      error: 'Access denied. Developer access is restricted exclusively to verified Google Sign-In for the authorized developer account.',
      code: 'DEVELOPER_AUTH_GOOGLE_ONLY',
    });
  });

  app.post('/api/dev/auth/logout', requireAdminAuth, (req, res) => {
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'account-security',
      action: 'developer_logout',
      summary: 'Authorized developer signed out.',
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  app.get('/api/dev/auth/profile', requireAdminAuth, (req, res) => {
    const dev = (req as DeveloperAuthorizedRequest).authorizedDeveloper!;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      profile: {
        uid: dev.uid,
        email: dev.email,
        provider: dev.signInProvider,
      },
    });
  });

  app.post('/api/dev/auth/change-credentials', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(403).json({
      error: 'Developer access is bound directly to your verified Google account.',
      code: 'DEVELOPER_AUTH_GOOGLE_ONLY',
    });
  });

  // ---- Dashboard Overview & Audit Log ----
  app.get('/api/dev/overview', requireAdminAuth, (_req, res) => {
    const exercises = abhyasaStore.listExercisesWithValidation();
    const publishedTopics = exercises.filter((e) => e.exercise.status === 'published' && !e.exercise.archived).length;
    const totalQuestions = exercises.reduce((sum, e) => sum + e.exercise.questions.length, 0);
    const audioOverview = audioStore.getOverview();
    const voiceStats = devVoiceStore.getStats();
    const games = devCmsStore.listGames();
    const sanskritItems = devCmsStore.listSanskritContent();
    const mediaAssets = abhyasaStore.listAssets();

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      topicsTotal: exercises.length,
      topicsPublished: publishedTopics,
      totalQuestions,
      mediaAssetsTotal: mediaAssets.length,
      sanskritContentTotal: sanskritItems.length,
      gamesEnabled: games.filter((g) => g.enabled).length,
      gamesTotal: games.length,
      aiAudio: {
        totalCatalog: audioOverview.counts.total,
        stored: audioOverview.storageSummary.totalStoredOnDisk,
        approved: audioOverview.counts.approved,
        voiceId: APPROVED_VOICE_CONFIG.voiceId,
      },
      devVoice: voiceStats,
      recentAudit: devCmsStore.listAuditLog(12),
    });
  });

  app.get('/api/dev/audit', requireAdminAuth, (req, res) => {
    const limit = Number(req.query.limit ?? 100);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ entries: devCmsStore.listAuditLog(Number.isFinite(limit) ? limit : 100) });
  });

  // ---- Direct Voice Recording Studio Routes ----
  app.get('/api/dev/recordings', requireAdminAuth, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      recordings: devVoiceStore.listRecordings({
        section: typeof req.query.section === 'string' ? req.query.section : undefined,
        topicId: typeof req.query.topicId === 'string' ? req.query.topicId : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        itemType: typeof req.query.itemType === 'string' ? req.query.itemType : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
      }),
      stats: devVoiceStore.getStats(),
    });
  });

  app.post('/api/dev/recordings/upload', requireAdminAuth, express.json({ limit: '16mb' }), (req, res) => {
    const rawSection = req.body?.section;
    const section: 1 | 2 | 3 | 4 | 'general' =
      rawSection === 1 || rawSection === 2 || rawSection === 3 || rawSection === 4
        ? rawSection
        : rawSection === '1' || rawSection === '2' || rawSection === '3' || rawSection === '4'
          ? (Number(rawSection) as 1 | 2 | 3 | 4)
          : 'general';

    const rawOptIdx = req.body?.optionIndex;
    const optionIndex =
      rawOptIdx === 0 || rawOptIdx === 1 || rawOptIdx === 2 || rawOptIdx === 3
        ? (rawOptIdx as 0 | 1 | 2 | 3)
        : undefined;

    const result = devVoiceStore.saveRecording({
      itemKey: typeof req.body?.itemKey === 'string' ? req.body.itemKey : '',
      section,
      topicId: typeof req.body?.topicId === 'string' ? req.body.topicId : undefined,
      topicCode: typeof req.body?.topicCode === 'string' ? req.body.topicCode : undefined,
      questionId: typeof req.body?.questionId === 'string' ? req.body.questionId : undefined,
      optionIndex,
      itemType: (typeof req.body?.itemType === 'string' ? req.body.itemType : 'vocabulary') as RecordableItemType,
      label: typeof req.body?.label === 'string' ? req.body.label : '',
      sanskritText: typeof req.body?.sanskritText === 'string' ? req.body.sanskritText : '',
      englishHint: typeof req.body?.englishHint === 'string' ? req.body.englishHint : undefined,
      audioBase64: typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '',
      durationSec: typeof req.body?.durationSec === 'number' ? req.body.durationSec : undefined,
      recordedBy: devActor(req),
      notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      submitForReview: Boolean(req.body?.submitForReview),
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'voice-studio',
      action: 'recording_saved',
      targetId: result.asset.id,
      summary: `Saved v${result.asset.currentRecording?.version ?? 1} voice recording for "${result.asset.label}" (${result.asset.workflowStatus}).`,
    });
    res.status(201).json({ ok: true, recording: result.asset, stats: devVoiceStore.getStats() });
  });

  app.get('/api/dev/recordings/:id/stream', requireAdminAuth, (req, res) => {
    const version = req.query.version ? Number(req.query.version) : undefined;
    const data = devVoiceStore.readRecordingBuffer(
      String(req.params.id),
      Number.isFinite(version) ? version : undefined,
    );
    if (!data) {
      res.status(404).json({ error: 'Recorded audio file not found.' });
      return;
    }
    res.setHeader('Content-Type', data.mimeType);
    res.setHeader('Content-Length', String(data.buf.length));
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(data.buf);
  });

  app.get('/api/dev/recordings/:id/download', requireAdminAuth, (req, res) => {
    const version = req.query.version ? Number(req.query.version) : undefined;
    const data = devVoiceStore.readRecordingBuffer(
      String(req.params.id),
      Number.isFinite(version) ? version : undefined,
    );
    if (!data) {
      res.status(404).json({ error: 'Recorded audio file not found.' });
      return;
    }
    res.setHeader('Content-Type', data.mimeType);
    res.setHeader('Content-Length', String(data.buf.length));
    res.setHeader('Content-Disposition', `attachment; filename="${data.filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(data.buf);
  });

  app.post('/api/dev/recordings/:id/status', requireAdminAuth, express.json({ limit: '16kb' }), (req, res) => {
    const status = req.body?.status as RecordingWorkflowStatus;
    const allowed: RecordingWorkflowStatus[] = ['not_recorded', 'recorded', 'pending_review', 'approved', 'published'];
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid workflow status.' });
      return;
    }
    const mode =
      req.body?.audioSourceMode === 'my_voice' || req.body?.audioSourceMode === 'ai_approved'
        ? (req.body.audioSourceMode as ItemAudioSourceMode)
        : undefined;

    const result = devVoiceStore.updateWorkflowStatus(String(req.params.id), status, { audioSourceMode: mode });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'voice-studio',
      action: `recording_${status}`,
      targetId: result.asset.id,
      summary: `Set recording "${result.asset.label}" status to ${status} (source: ${result.asset.audioSourceMode}).`,
    });
    res.json({ ok: true, recording: result.asset, stats: devVoiceStore.getStats() });
  });

  app.post('/api/dev/recordings/:id/source-mode', requireAdminAuth, express.json({ limit: '16kb' }), (req, res) => {
    const mode = req.body?.mode;
    if (mode !== 'my_voice' && mode !== 'ai_approved') {
      res.status(400).json({ error: 'Source mode must be "my_voice" or "ai_approved".' });
      return;
    }
    const result = devVoiceStore.setAudioSourceMode(String(req.params.id), mode);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'voice-studio',
      action: 'audio_source_switched',
      targetId: result.asset.id,
      summary: `Switched "${result.asset.label}" to ${mode === 'my_voice' ? 'My Recorded Voice' : 'Approved VEXYL AI Voice (Aryan)'}.`,
    });
    res.json({ ok: true, recording: result.asset, stats: devVoiceStore.getStats() });
  });

  app.post('/api/dev/recordings/:id/restore', requireAdminAuth, express.json({ limit: '16kb' }), (req, res) => {
    const version = Number(req.body?.version);
    if (!Number.isInteger(version) || version < 1) {
      res.status(400).json({ error: 'Valid version number is required.' });
      return;
    }
    const result = devVoiceStore.restoreVersion(String(req.params.id), version);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'voice-studio',
      action: 'recording_version_restored',
      targetId: result.asset.id,
      summary: `Restored version v${version} for "${result.asset.label}".`,
    });
    res.json({ ok: true, recording: result.asset, stats: devVoiceStore.getStats() });
  });

  app.delete('/api/dev/recordings/:id', requireAdminAuth, (req, res) => {
    const existing = devVoiceStore.getById(String(req.params.id));
    const result = devVoiceStore.deleteRecording(String(req.params.id));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'voice-studio',
      action: 'recording_deleted',
      targetId: result.deletedId,
      summary: `Deleted developer voice recording "${existing?.label ?? result.deletedId}" (AI audio preserved).`,
    });
    res.json({ ok: true, deletedId: result.deletedId, stats: devVoiceStore.getStats() });
  });

  // ---- Section Manager Routes ----
  app.get('/api/dev/sections', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ sections: devCmsStore.listSections() });
  });

  app.put('/api/dev/sections/:sectionNum', requireAdminAuth, express.json({ limit: '32kb' }), (req, res) => {
    const num = Number(req.params.sectionNum);
    if (num !== 1 && num !== 2 && num !== 3 && num !== 4) {
      res.status(400).json({ error: 'Section number must be 1, 2, 3, or 4.' });
      return;
    }
    const result = devCmsStore.updateSection(num as 1 | 2 | 3 | 4, {
      titleSanskrit: req.body?.titleSanskrit,
      titleEnglish: req.body?.titleEnglish,
      description: req.body?.description,
      order: req.body?.order,
      enabled: req.body?.enabled,
      status: req.body?.status,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'sections',
      action: 'section_updated',
      targetId: `section-${num}`,
      summary: `Updated Section ${num}: "${result.section.titleEnglish}".`,
    });
    const audioSync = syncLiveAudioInventory(true);
    res.json({ ok: true, section: result.section, sections: devCmsStore.listSections(), audioSync });
  });

  // ---- Topic Manager Routes (Full CRUD + Duplicate + Reorder + Archive + Restore) ----
  app.post('/api/dev/topics', requireAdminAuth, express.json({ limit: '64kb' }), (req, res) => {
    const result = abhyasaStore.createTopic({
      section: Number(req.body?.section) as 1 | 2 | 3 | 4,
      code: typeof req.body?.code === 'string' ? req.body.code : '',
      titleDevanagari: typeof req.body?.titleDevanagari === 'string' ? req.body.titleDevanagari : '',
      titleEnglish: typeof req.body?.titleEnglish === 'string' ? req.body.titleEnglish : '',
      subtitle: typeof req.body?.subtitle === 'string' ? req.body.subtitle : undefined,
      targetQuestionCount: typeof req.body?.targetQuestionCount === 'number' ? req.body.targetQuestionCount : undefined,
      accentTheme: req.body?.accentTheme,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'topics',
      action: 'topic_created',
      targetId: result.exercise.id,
      summary: `Created topic ${result.exercise.code} · "${result.exercise.titleEnglish}".`,
    });
    const audioSync = syncLiveAudioInventory(true);
    res.status(201).json({ ok: true, exercise: result.exercise, validation: result.validation, audioSync });
  });

  app.put('/api/dev/topics/:exerciseId', requireAdminAuth, express.json({ limit: '64kb' }), (req, res) => {
    versionControlStore.autoBackupBeforeChange(`Update topic ${String(req.params.exerciseId)}`, devActor(req));
    const result = abhyasaStore.updateTopicMeta(String(req.params.exerciseId), {
      section: typeof req.body?.section === 'number' ? (req.body.section as 1 | 2 | 3 | 4) : undefined,
      code: req.body?.code,
      titleDevanagari: req.body?.titleDevanagari,
      titleEnglish: req.body?.titleEnglish,
      subtitle: req.body?.subtitle,
      targetQuestionCount: req.body?.targetQuestionCount,
      accentTheme: req.body?.accentTheme,
      archived: typeof req.body?.archived === 'boolean' ? req.body.archived : undefined,
      sourceNote: req.body?.sourceNote,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'topics',
      action: 'topic_updated',
      targetId: result.exercise.id,
      summary: `Updated topic ${result.exercise.code} · "${result.exercise.titleEnglish}".`,
    });
    const audioSync = syncLiveAudioInventory(true);
    res.json({ ok: true, exercise: result.exercise, validation: result.validation, audioSync });
  });

  app.post('/api/dev/topics/:exerciseId/duplicate', requireAdminAuth, (req, res) => {
    const result = abhyasaStore.duplicateTopic(String(req.params.exerciseId));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'topics',
      action: 'topic_duplicated',
      targetId: result.exercise.id,
      summary: `Duplicated topic to "${result.exercise.titleEnglish}".`,
    });
    const audioSync = syncLiveAudioInventory(true);
    res.status(201).json({ ok: true, exercise: result.exercise, validation: result.validation, audioSync });
  });

  app.post('/api/dev/topics/reorder', requireAdminAuth, express.json({ limit: '64kb' }), (req, res) => {
    const orderedIds = Array.isArray(req.body?.orderedIds)
      ? req.body.orderedIds.filter((id: unknown): id is string => typeof id === 'string')
      : [];
    abhyasaStore.reorderTopics(orderedIds);
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'topics',
      action: 'topics_reordered',
      summary: `Reordered ${orderedIds.length} topics.`,
    });
    res.json({ ok: true, items: abhyasaStore.listExercisesWithValidation() });
  });

  app.post('/api/dev/topics/:exerciseId/restore', requireAdminAuth, (req, res) => {
    const result = abhyasaStore.restorePreviousTopicVersion(String(req.params.exerciseId));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'topics',
      action: 'topic_restored',
      targetId: result.exercise.id,
      summary: `Restored previous saved snapshot for "${result.exercise.titleEnglish}".`,
    });
    const audioSync = syncLiveAudioInventory(true);
    res.json({ ok: true, exercise: result.exercise, validation: result.validation, audioSync });
  });

  app.delete('/api/dev/topics/:exerciseId', requireAdminAuth, (req, res) => {
    versionControlStore.autoBackupBeforeChange(`Delete topic ${String(req.params.exerciseId)}`, devActor(req));
    const result = abhyasaStore.deleteTopic(String(req.params.exerciseId));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'topics',
      action: 'topic_deleted',
      targetId: result.deletedId,
      summary: `Deleted topic "${result.deletedId}".`,
    });
    res.json({ ok: true, deletedId: result.deletedId });
  });

  // ---- Image & Video Media Manager Routes ----
  app.get('/api/dev/media', requireAdminAuth, (_req, res) => {
    const assets = abhyasaStore.listAssets().map((a) => ({
      ...a,
      usageCount: abhyasaStore.countMediaUsage(a.url),
    }));
    res.setHeader('Cache-Control', 'no-store');
    res.json({ assets });
  });

  app.post('/api/dev/media/upload', requireAdminAuth, express.json({ limit: '36mb' }), (req, res) => {
    const result = abhyasaStore.uploadMediaAsset({
      base64Data: typeof req.body?.base64Data === 'string' ? req.body.base64Data : '',
      label: typeof req.body?.label === 'string' ? req.body.label : undefined,
      altText: typeof req.body?.altText === 'string' ? req.body.altText : undefined,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'media-manager',
      action: 'media_uploaded',
      targetId: result.asset.id,
      summary: `Uploaded ${result.asset.mediaType} asset "${result.asset.label}".`,
    });
    res.status(201).json({ ok: true, asset: { ...result.asset, usageCount: 0 } });
  });

  app.put('/api/dev/media/:assetId', requireAdminAuth, express.json({ limit: '32kb' }), (req, res) => {
    const result = abhyasaStore.updateMediaAssetMeta(String(req.params.assetId), {
      label: typeof req.body?.label === 'string' ? req.body.label : undefined,
      altText: typeof req.body?.altText === 'string' ? req.body.altText : undefined,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, asset: { ...result.asset, usageCount: abhyasaStore.countMediaUsage(result.asset.url) } });
  });

  app.post('/api/dev/media/:assetId/replace', requireAdminAuth, express.json({ limit: '36mb' }), (req, res) => {
    versionControlStore.autoBackupBeforeChange(`Replace media asset ${String(req.params.assetId)}`, devActor(req));
    const result = abhyasaStore.replaceMediaAsset(String(req.params.assetId), {
      base64Data: typeof req.body?.base64Data === 'string' ? req.body.base64Data : '',
      label: typeof req.body?.label === 'string' ? req.body.label : undefined,
      altText: typeof req.body?.altText === 'string' ? req.body.altText : undefined,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'media-manager',
      action: 'media_replaced',
      targetId: result.asset.id,
      summary: `Replaced media asset "${result.asset.label}" across linked slots.`,
    });
    res.json({ ok: true, asset: { ...result.asset, usageCount: abhyasaStore.countMediaUsage(result.asset.url) } });
  });

  app.delete('/api/dev/media/:assetId', requireAdminAuth, (req, res) => {
    const force = req.query.force === 'true';
    versionControlStore.autoBackupBeforeChange(`Delete media asset ${String(req.params.assetId)}`, devActor(req));
    const result = abhyasaStore.deleteMediaAsset(String(req.params.assetId), force);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'media-manager',
      action: 'media_deleted',
      targetId: result.deletedId,
      summary: `Deleted media asset "${result.deletedId}".`,
    });
    res.json({ ok: true, deletedId: result.deletedId });
  });

  // ---- Sanskrit Content Editor Routes ----
  app.get('/api/dev/sanskrit-content', requireAdminAuth, (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    res.setHeader('Cache-Control', 'no-store');
    res.json({ items: devCmsStore.listSanskritContent(category, search) });
  });

  app.post('/api/dev/sanskrit-content', requireAdminAuth, express.json({ limit: '64kb' }), (req, res) => {
    const result = devCmsStore.upsertSanskritContent({
      id: typeof req.body?.id === 'string' ? req.body.id : undefined,
      category: (typeof req.body?.category === 'string' ? req.body.category : 'vocabulary') as SanskritContentCategory,
      section: req.body?.section ?? null,
      topicId: typeof req.body?.topicId === 'string' ? req.body.topicId : undefined,
      title: typeof req.body?.title === 'string' ? req.body.title : '',
      sanskritText: typeof req.body?.sanskritText === 'string' ? req.body.sanskritText : '',
      iast: typeof req.body?.iast === 'string' ? req.body.iast : undefined,
      englishMeaning: typeof req.body?.englishMeaning === 'string' ? req.body.englishMeaning : '',
      grammarNote: typeof req.body?.grammarNote === 'string' ? req.body.grammarNote : undefined,
      singularForm: typeof req.body?.singularForm === 'string' ? req.body.singularForm : undefined,
      pluralForm: typeof req.body?.pluralForm === 'string' ? req.body.pluralForm : undefined,
      imageUrl: typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : undefined,
      videoUrl: typeof req.body?.videoUrl === 'string' ? req.body.videoUrl : undefined,
      altText: typeof req.body?.altText === 'string' ? req.body.altText : undefined,
      status: req.body?.status === 'published' ? 'published' : 'draft',
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'sanskrit-content',
      action: req.body?.id ? 'content_updated' : 'content_created',
      targetId: result.item.id,
      summary: `Saved ${result.item.category} item "${result.item.title}" (${result.item.status}).`,
    });
    const audioSync = syncLiveAudioInventory(true);
    res.json({ ok: true, item: result.item, audioSync });
  });

  app.post('/api/dev/sanskrit-content/:id/restore', requireAdminAuth, (req, res) => {
    const result = devCmsStore.restoreSanskritContentPrevious(String(req.params.id));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'sanskrit-content',
      action: 'content_restored',
      targetId: result.item.id,
      summary: `Restored previous version of "${result.item.title}".`,
    });
    const audioSync = syncLiveAudioInventory(true);
    res.json({ ok: true, item: result.item, audioSync });
  });

  app.delete('/api/dev/sanskrit-content/:id', requireAdminAuth, (req, res) => {
    const result = devCmsStore.deleteSanskritContent(String(req.params.id));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'sanskrit-content',
      action: 'content_deleted',
      targetId: String(req.params.id),
      summary: `Deleted Sanskrit content item "${req.params.id}".`,
    });
    res.json({ ok: true });
  });

  // ---- Game Manager Routes ----
  app.get('/api/dev/games', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ games: devCmsStore.listGames() });
  });

  app.put('/api/dev/games/:id', requireAdminAuth, express.json({ limit: '32kb' }), (req, res) => {
    const result = devCmsStore.updateGame(String(req.params.id), {
      title: req.body?.title,
      sanskritTitle: req.body?.sanskritTitle,
      description: req.body?.description,
      instructions: req.body?.instructions,
      enabled: req.body?.enabled,
      order: req.body?.order,
      questionCount: req.body?.questionCount,
      difficulty: req.body?.difficulty,
      ageGroups: req.body?.ageGroups,
      status: req.body?.status,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'games',
      action: 'game_updated',
      targetId: result.game.id,
      summary: `Updated game "${result.game.title}" (enabled: ${result.game.enabled}, status: ${result.game.status}).`,
    });
    syncLiveAudioInventory(true);
    res.json({ ok: true, game: result.game, games: devCmsStore.listGames() });
  });

  app.post('/api/dev/games/reorder', requireAdminAuth, express.json({ limit: '16kb' }), (req, res) => {
    const orderedIds = Array.isArray(req.body?.orderedIds)
      ? req.body.orderedIds.filter((id: unknown): id is string => typeof id === 'string')
      : [];
    const games = devCmsStore.reorderGames(orderedIds);
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'games',
      action: 'games_reordered',
      summary: `Reordered ${orderedIds.length} arcade games.`,
    });
    res.json({ ok: true, games });
  });

  // ---- Website Appearance & Settings Routes (Draft / Publish / Restore Previous) ----
  app.get('/api/dev/settings', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(devCmsStore.getSettingsState());
  });

  app.put('/api/dev/settings/draft', requireAdminAuth, express.json({ limit: '64kb' }), (req, res) => {
    const result = devCmsStore.saveSettingsDraft(req.body?.settings as DevSiteSettings);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'site-settings',
      action: 'settings_draft_saved',
      summary: 'Saved website appearance & settings draft.',
    });
    res.json({ ok: true, ...devCmsStore.getSettingsState() });
  });

  app.post('/api/dev/settings/publish', requireAdminAuth, (req, res) => {
    devCmsStore.publishSettings();
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'site-settings',
      action: 'settings_published',
      summary: 'Published website appearance & settings live to ShabdaFun.',
    });
    res.json({ ok: true, ...devCmsStore.getSettingsState() });
  });

  app.post('/api/dev/settings/restore', requireAdminAuth, (req, res) => {
    const result = devCmsStore.restorePreviousSettings();
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'site-settings',
      action: 'settings_restored',
      summary: 'Restored previous published website appearance & settings snapshot.',
    });
    res.json({ ok: true, ...devCmsStore.getSettingsState() });
  });

  // ---- Developer-Only Global Audio Settings (Nature Ambience, Voice & Frog SFX) ----
  app.get('/api/dev/audio-settings', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ settings: devCmsStore.getGlobalAudioSettings() });
  });

  app.put('/api/dev/audio-settings', requireAdminAuth, express.json({ limit: '16kb' }), (req, res) => {
    const actor = devActor(req);
    const result = devCmsStore.updateGlobalAudioSettings(req.body, actor);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, settings: result.settings });
  });

  // ---- Developer-Only Global Question Preview & Asset Mapping Inspector (/api/dev/preview/*) ----
  app.get('/api/dev/preview/abhyasa', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ items: abhyasaStore.listExercisesWithValidation() });
  });

  app.post(
    '/api/dev/preview/inspect-assets',
    requireAdminAuth,
    express.json({ limit: '64kb' }),
    (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      const rawImageUrls = Array.isArray(req.body?.imageUrls) ? req.body.imageUrls : [];
      const rawAudioTexts = Array.isArray(req.body?.audioTexts) ? req.body.audioTexts : [];

      const imageUrls = rawImageUrls
        .filter((u: unknown): u is string => typeof u === 'string' && u.trim().length > 0 && u.length <= 500)
        .slice(0, 80);
      const audioTexts = rawAudioTexts
        .filter(
          (item: unknown): item is { text: string; kind?: string; lang?: string; itemKey?: string; label?: string } =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as { text?: unknown }).text === 'string' &&
            ((item as { text: string }).text.trim().length > 0) &&
            ((item as { text: string }).text.length <= 800),
        )
        .slice(0, 80);

      const publicRoot = path.resolve(__dirname, 'public');
      const srcAssetsRoot = path.resolve(__dirname, 'src', 'assets');
      const abhyasaFilesRoot = path.resolve(abhyasaStore.filesDir);

      const isInsideRoot = (candidate: string, root: string): boolean =>
        candidate === root || candidate.startsWith(root + path.sep);

      const imageResults = imageUrls.map((rawUrl: string) => {
        const cleanUrl = rawUrl.trim().split('?')[0].split('#')[0];
        if (/^https?:\/\//i.test(cleanUrl)) {
          return {
            url: rawUrl,
            status: 'external-unverified' as const,
            exists: false,
            isAnimatedWebp: false,
            frameCount: 0,
            sizeBytes: 0,
            note: 'External URL (not checked by server)',
          };
        }
        if (!cleanUrl.startsWith('/') || cleanUrl.includes('\0') || cleanUrl.includes('..')) {
          return {
            url: rawUrl,
            status: 'invalid' as const,
            exists: false,
            isAnimatedWebp: false,
            frameCount: 0,
            sizeBytes: 0,
            note: 'Invalid or disallowed asset path',
          };
        }

        let resolvedPath: string | null = null;
        if (cleanUrl.startsWith('/api/abhyasa/assets/')) {
          const filename = path.basename(cleanUrl.slice('/api/abhyasa/assets/'.length));
          const candidate = path.resolve(abhyasaFilesRoot, filename);
          if (filename && isInsideRoot(candidate, abhyasaFilesRoot)) {
            resolvedPath = candidate;
          }
        } else if (cleanUrl.startsWith('/src/assets/')) {
          const rel = cleanUrl.slice('/src/assets/'.length);
          const candidate = path.resolve(srcAssetsRoot, rel);
          if (isInsideRoot(candidate, srcAssetsRoot)) {
            resolvedPath = candidate;
          }
        } else if (cleanUrl.startsWith('/assets/') || cleanUrl.startsWith('/media/')) {
          const rel = cleanUrl.slice(1);
          const candidate = path.resolve(publicRoot, rel);
          if (isInsideRoot(candidate, publicRoot)) {
            resolvedPath = candidate;
          }
        }

        if (!resolvedPath || !fs.existsSync(resolvedPath)) {
          return {
            url: rawUrl,
            status: 'missing' as const,
            exists: false,
            isAnimatedWebp: false,
            frameCount: 0,
            sizeBytes: 0,
            note: 'File not found on disk',
          };
        }

        try {
          const stat = fs.statSync(resolvedPath);
          if (!stat.isFile()) {
            return {
              url: rawUrl,
              status: 'invalid' as const,
              exists: false,
              isAnimatedWebp: false,
              frameCount: 0,
              sizeBytes: 0,
              note: 'Target is not a regular file',
            };
          }
          const ext = path.extname(resolvedPath).toLowerCase();
          if (ext === '.webp') {
            const buf = fs.readFileSync(resolvedPath);
            const isRiffWebp =
              buf.length >= 12 &&
              buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
              buf.subarray(8, 12).toString('ascii') === 'WEBP';
            const hasAnim = isRiffWebp && buf.includes(Buffer.from('ANIM'));
            let frameCount = 0;
            if (isRiffWebp) {
              const needle = Buffer.from('ANMF');
              let idx = 0;
              while ((idx = buf.indexOf(needle, idx)) !== -1) {
                frameCount += 1;
                idx += 4;
              }
            }
            const isAnimWebp = isRiffWebp && hasAnim && frameCount >= 2;
            return {
              url: rawUrl,
              status: isAnimWebp ? ('ok-animated-webp' as const) : isRiffWebp ? ('static-webp' as const) : ('invalid' as const),
              exists: true,
              isAnimatedWebp: isAnimWebp,
              frameCount,
              sizeBytes: stat.size,
              note: isAnimWebp
                ? `Animated WebP (${frameCount} frames)`
                : isRiffWebp
                  ? 'Static single-frame WebP'
                  : 'Corrupt WebP header',
            };
          }
          if (ext === '.mp4' || ext === '.webm') {
            return {
              url: rawUrl,
              status: 'ok-video' as const,
              exists: true,
              isAnimatedWebp: false,
              frameCount: 0,
              sizeBytes: stat.size,
              note: `Video (${ext.slice(1).toUpperCase()})`,
            };
          }
          return {
            url: rawUrl,
            status: 'ok-image' as const,
            exists: true,
            isAnimatedWebp: false,
            frameCount: 0,
            sizeBytes: stat.size,
            note: ext === '.svg' ? 'SVG illustration' : `Static image (${ext.slice(1).toUpperCase() || 'IMG'})`,
          };
        } catch {
          return {
            url: rawUrl,
            status: 'invalid' as const,
            exists: false,
            isAnimatedWebp: false,
            frameCount: 0,
            sizeBytes: 0,
            note: 'Could not read asset file',
          };
        }
      });

      const publishedDevByKey = new Map<string, { publicUrl: string; assetId: string; version: number }>();
      const publishedDevByText = new Map<string, { publicUrl: string; assetId: string; version: number }>();
      for (const entry of devVoiceStore.getPublishedVoiceManifest()) {
        publishedDevByKey.set(entry.itemKey, entry);
        publishedDevByText.set(entry.sanskritText.trim(), entry);
      }
      const contextualByKey = new Map<string, { publicUrl: string; assetId: string; version: number }>();
      for (const ctxEntry of contextualMediaStore.getPublishedAudioOverrides()) {
        contextualByKey.set(ctxEntry.itemKey, ctxEntry);
      }

      const audioResults = audioTexts.map(
        (item: { text: string; kind?: string; lang?: string; itemKey?: string; label?: string }) => {
        const trimmed = item.text.trim();
        const rawKind = typeof item.kind === 'string' ? item.kind : 'sanskrit';
        const kind: TtsKind = VALID_TTS_KINDS.has(rawKind as TtsKind) ? (rawKind as TtsKind) : 'sanskrit';
        const language = detectSpeechLanguage(trimmed, kind, item.lang);

        const ctxHit = item.itemKey ? contextualByKey.get(item.itemKey) : undefined;
        if (ctxHit) {
          return {
            text: trimmed,
            label: item.label || trimmed,
            itemKey: item.itemKey || null,
            status: 'mapped-dev-recording' as const,
            source: 'contextual-override',
            assetId: ctxHit.assetId,
            voiceName: 'Developer Custom Audio',
            publicUrl: ctxHit.publicUrl,
            fileSizeBytes: 0,
            durationSec: null as number | null,
            approvalStatus: 'published',
          };
        }

        const devHit = (item.itemKey ? publishedDevByKey.get(item.itemKey) : undefined) || publishedDevByText.get(trimmed);
        if (devHit) {
          return {
            text: trimmed,
            label: item.label || trimmed,
            itemKey: item.itemKey || null,
            status: 'mapped-dev-recording' as const,
            source: 'developer-voice',
            assetId: devHit.assetId,
            voiceName: 'Developer Voice Recording',
            publicUrl: devHit.publicUrl,
            fileSizeBytes: 0,
            durationSec: null as number | null,
            approvalStatus: 'published',
          };
        }

        const stored = audioStore.getStoredPlayableAssetByText({
          sourceText: trimmed,
          languageCode: language,
          kind,
        });
        if (stored) {
          return {
            text: trimmed,
            label: item.label || trimmed,
            itemKey: item.itemKey || null,
            status: 'mapped-stored' as const,
            source: 'stored-library',
            assetId: stored.asset.id,
            voiceName: stored.asset.voiceName || 'Stored Library',
            publicUrl: stored.asset.publicUrl || `/api/audio/by-id/${encodeURIComponent(stored.asset.id)}`,
            fileSizeBytes: stored.asset.fileSizeBytes || 0,
            durationSec: stored.asset.durationSec ?? null,
            approvalStatus: stored.asset.approvalStatus || 'approved',
          };
        }

        return {
          text: trimmed,
          label: item.label || trimmed,
          itemKey: item.itemKey || null,
          status: 'missing' as const,
          source: 'none',
          assetId: null as string | null,
          voiceName: null as string | null,
          publicUrl: null as string | null,
          fileSizeBytes: 0,
          durationSec: null as number | null,
          approvalStatus: 'missing',
        };
      });

      res.json({
        images: imageResults,
        audio: audioResults,
      });
    },
  );

  // ---- Developer-Only Star Economy & Clue Cost Controls (/api/dev/stars/*) ----
  app.get('/api/dev/stars/config', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ pricing: starEconomyStore.getPricingConfig() });
  });

  app.put('/api/dev/stars/config', requireAdminAuth, express.json({ limit: '64kb' }), (req, res) => {
    const actor = devActor(req);
    const result = starEconomyStore.updatePricingConfig(req.body, actor);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor,
      module: 'site-settings',
      action: 'update_clue_star_pricing',
      summary: `Updated clue star pricing (default ${result.pricing.defaultCost} ⭐, ${Object.keys(result.pricing.perClueCosts).length} custom overrides).`,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, pricing: result.pricing });
  });

  app.get('/api/dev/stars/learners', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      learners: starEconomyStore.listLearnerWallets(),
      pricing: starEconomyStore.getPricingConfig(),
    });
  });

  app.get('/api/dev/stars/learners/:uid/transactions', requireAdminAuth, (req, res) => {
    const targetUid = String(req.params.uid || '').trim();
    const limit = Number(req.query.limit ?? 100);
    const result = starEconomyStore.getLearnerTransactionsForDeveloper(
      targetUid,
      Number.isFinite(limit) ? limit : 100,
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      wallet: result.wallet,
      transactions: result.transactions,
    });
  });

  app.post('/api/dev/stars/adjust', requireAdminAuth, express.json({ limit: '16kb' }), async (req, res) => {
    const actor = devActor(req);
    const targetUid = typeof req.body?.targetUid === 'string' ? req.body.targetUid.trim() : '';
    const delta = req.body?.delta;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : '';
    const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName : undefined;
    const email = typeof req.body?.email === 'string' ? req.body.email : undefined;

    const result = await starEconomyStore.adjustLearnerBalance({
      targetUid,
      delta,
      reason,
      actorEmail: actor,
      displayName,
      email,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    devCmsStore.appendAudit({
      actor,
      module: 'site-settings',
      action: 'adjust_learner_stars',
      summary: `Adjusted learner ${targetUid.slice(0, 10)} by ${delta > 0 ? `+${delta}` : delta} ⭐ (${reason.slice(0, 80)}).`,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      wallet: result.wallet,
      transaction: result.transaction,
    });
  });

  // =========================================================================
  // Contextual Per-Item Media Editing & 30-Day Recycle Bin (/api/dev/*)
  // =========================================================================

  app.get('/api/dev/contextual-media/:itemKey', requireAdminAuth, (req, res) => {
    const itemKey = String(req.params.itemKey || '').trim();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      itemKey,
      override: contextualMediaStore.getItemOverride(itemKey),
    });
  });

  app.post(
    '/api/dev/contextual-media/save',
    requireAdminAuth,
    express.json({ limit: '55mb' }),
    (req, res) => {
      const itemKey = typeof req.body?.itemKey === 'string' ? req.body.itemKey.trim() : '';
      const rawKind = req.body?.kind;
      const kind: ContextualMediaKind | null =
        rawKind === 'image' || rawKind === 'video' || rawKind === 'animation' || rawKind === 'audio'
          ? rawKind
          : null;
      const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
      const sectionLabel = typeof req.body?.sectionLabel === 'string' ? req.body.sectionLabel : 'General';
      const topicLabel = typeof req.body?.topicLabel === 'string' ? req.body.topicLabel : 'Content';
      const itemLabel = typeof req.body?.itemLabel === 'string' ? req.body.itemLabel : itemKey;
      const sanskritText =
        typeof req.body?.sanskritText === 'string' ? req.body.sanskritText : undefined;
      const altText = typeof req.body?.altText === 'string' ? req.body.altText : undefined;
      const durationSec =
        typeof req.body?.durationSec === 'number' ? req.body.durationSec : undefined;
      const source = req.body?.source === 'uploaded' ? 'uploaded' : 'recorded';
      const abhyasaBinding =
        req.body?.abhyasaBinding && typeof req.body.abhyasaBinding === 'object'
          ? (req.body.abhyasaBinding as ContextualAbhyasaBinding)
          : undefined;

      if (!itemKey || !kind || !base64Data) {
        res.status(400).json({ error: 'Missing itemKey, media kind, or file payload.' });
        return;
      }

      const result = contextualMediaStore.saveItemMedia({
        itemKey,
        kind,
        base64Data,
        sectionLabel,
        topicLabel,
        itemLabel,
        sanskritText,
        altText,
        durationSec,
        source,
        abhyasaBinding,
        actor: devActor(req),
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      devCmsStore.appendAudit({
        actor: devActor(req),
        module: 'media',
        action: `contextual_${kind}_save`,
        targetId: itemKey,
        summary: `Saved contextual ${kind} for "${itemLabel}" (${sectionLabel} › ${topicLabel}).`,
      });

      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({
        ok: true,
        override: result.override,
        replacedEntry: result.replacedEntry ?? null,
        recycleBinCount: contextualMediaStore.listRecycleBin().length,
      });
    },
  );

  app.post(
    '/api/dev/contextual-media/visual-mode',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const itemKey = typeof req.body?.itemKey === 'string' ? req.body.itemKey.trim() : '';
      const mode = req.body?.mode;
      if (
        !itemKey ||
        (mode !== 'default' && mode !== 'image' && mode !== 'video' && mode !== 'animation')
      ) {
        res.status(400).json({ error: 'Invalid itemKey or visual display mode.' });
        return;
      }
      const result = contextualMediaStore.setActiveVisualMode(itemKey, mode);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, override: result.override });
    },
  );

  app.post(
    '/api/dev/contextual-media/reassign',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const fromItemKey = typeof req.body?.fromItemKey === 'string' ? req.body.fromItemKey.trim() : '';
      const toItemKey = typeof req.body?.toItemKey === 'string' ? req.body.toItemKey.trim() : '';
      const toSectionLabel = typeof req.body?.toSectionLabel === 'string' ? req.body.toSectionLabel : 'Words';
      const toTopicLabel = typeof req.body?.toTopicLabel === 'string' ? req.body.toTopicLabel : 'Vocabulary';
      const toItemLabel = typeof req.body?.toItemLabel === 'string' ? req.body.toItemLabel : toItemKey;
      const toSanskritText =
        typeof req.body?.toSanskritText === 'string' ? req.body.toSanskritText : undefined;

      if (!fromItemKey || !toItemKey) {
        res.status(400).json({ error: 'Missing source or destination Sanskrit item key.' });
        return;
      }

      const result = contextualMediaStore.reassignItemAnimation({
        fromItemKey,
        toItemKey,
        toSectionLabel,
        toTopicLabel,
        toItemLabel,
        toSanskritText,
        actor: devActor(req),
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      devCmsStore.appendAudit({
        actor: devActor(req),
        module: 'media',
        action: 'contextual_animation_reassign',
        targetId: toItemKey,
        summary: `Reassigned animation from "${fromItemKey}" to "${toItemLabel}" (${toItemKey}).`,
      });

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        fromOverride: result.fromOverride,
        toOverride: result.toOverride,
        recycleBinCount: contextualMediaStore.listRecycleBin().length,
      });
    },
  );

  app.post(
    '/api/dev/contextual-media/delete',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const itemKey = typeof req.body?.itemKey === 'string' ? req.body.itemKey.trim() : '';
      const rawKind = req.body?.kind;
      const kind: ContextualMediaKind | null =
        rawKind === 'image' || rawKind === 'video' || rawKind === 'animation' || rawKind === 'audio'
          ? rawKind
          : null;

      if (!itemKey || !kind) {
        res.status(400).json({ error: 'Missing itemKey or media kind.' });
        return;
      }

      const result = contextualMediaStore.softDeleteItemMedia({
        itemKey,
        kind,
        actor: devActor(req),
      });
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      devCmsStore.appendAudit({
        actor: devActor(req),
        module: 'media',
        action: `contextual_${kind}_soft_delete`,
        targetId: itemKey,
        summary: `Moved ${kind} for "${result.binEntry.itemLabel}" to Recycle Bin (30-day recovery window).`,
      });

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        binEntry: result.binEntry,
        override: result.override,
        recycleBinCount: contextualMediaStore.listRecycleBin().length,
      });
    },
  );

  app.get('/api/dev/recycle-bin', requireAdminAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const items = contextualMediaStore.listRecycleBin();
    res.json({
      count: items.length,
      retentionDays: 30,
      items,
    });
  });

  app.get('/api/dev/recycle-bin/:id/file', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '').trim();
    const file = contextualMediaStore.readRecycleBinFile(id);
    if (!file) {
      res.status(404).json({ error: 'Deleted file not found in Recycle Bin.' });
      return;
    }
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(file.buf);
  });

  app.post('/api/dev/recycle-bin/:id/restore', requireAdminAuth, (req, res) => {
    const id = String(req.params.id || '').trim();
    const result = contextualMediaStore.restoreFromRecycleBin(id, devActor(req));
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'media',
      action: 'recycle_bin_restore',
      targetId: result.restoredEntry.itemKey,
      summary: `Restored ${result.restoredEntry.kind} for "${result.restoredEntry.itemLabel}" from Recycle Bin.`,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      restoredEntry: result.restoredEntry,
      override: result.override,
      recycleBinCount: contextualMediaStore.listRecycleBin().length,
    });
  });

  app.post('/api/dev/recycle-bin/restore-all', requireAdminAuth, (req, res) => {
    const result = contextualMediaStore.restoreAllFromRecycleBin(devActor(req));
    devCmsStore.appendAudit({
      actor: devActor(req),
      module: 'media',
      action: 'recycle_bin_restore_all',
      summary: `Restored ${result.restoredCount} media item(s) from Recycle Bin.`,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      restoredCount: result.restoredCount,
      restoredEntries: result.restoredEntries,
      recycleBinCount: contextualMediaStore.listRecycleBin().length,
    });
  });

  app.delete(
    '/api/dev/recycle-bin/:id',
    requireAdminAuth,
    express.json({ limit: '8kb' }),
    (req, res) => {
      const id = String(req.params.id || '').trim();
      const confirmed = req.body?.confirm === true || req.query.confirm === 'true';
      const result = contextualMediaStore.permanentlyDeleteFromRecycleBin(id, confirmed);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }

      devCmsStore.appendAudit({
        actor: devActor(req),
        module: 'media',
        action: 'recycle_bin_permanent_delete',
        targetId: result.deletedEntry.itemKey,
        summary: `Permanently deleted ${result.deletedEntry.kind} "${result.deletedEntry.filename}" from Recycle Bin.`,
      });

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        deletedEntry: result.deletedEntry,
        recycleBinCount: contextualMediaStore.listRecycleBin().length,
      });
    },
  );

  // =========================================================================
  // Temporary Developer Staging & Owner Daily Approval Routes (/api/dev-staging/*)
  // =========================================================================
  registerTempDeveloperRoutes(app, {
    rootDir: __dirname,
    tempDevStore,
    contextualMediaStore,
    devVoiceStore,
    devCmsStore,
    audioStore,
    abhyasaStore,
    requireSuperAdmin: requireAdminAuth,
    syncLiveAudioInventory,
  });

  // =========================================================================
  // Application Version Control, Backup Vault & Safe Rollback (/api/dev/versions/*)
  // =========================================================================
  registerVersionControlRoutes(app, {
    rootDir: __dirname,
    versionStore: versionControlStore,
    tempDevStore,
    requireSuperAdmin: requireAdminAuth,
    onAfterRestore: () => {
      syncLiveAudioInventory(false);
    },
  });

  // =========================================================================
  // Authoritative Server-Side Learner Scoring & Fair Challenge Validation
  // =========================================================================

  const requireLearnerFirebaseAuth = async (
    req: express.Request,
    res: express.Response,
  ): Promise<VerifiedFirebaseUser | null> => {
    const token = extractBearerFromRequest(req);
    if (!token) {
      res.status(401).json({ error: 'Please sign in to save verified scores.' });
      return null;
    }
    try {
      const verified = await verifyFirebaseIdToken(token, __dirname);
      if (!verified) {
        res.status(401).json({ error: 'Authentication token is invalid or expired.' });
        return null;
      }
      return verified;
    } catch {
      res.status(401).json({ error: 'Could not verify authentication token.' });
      return null;
    }
  };

  // =========================================================================
  // Server-Authoritative Learner Star Wallet & Clue Hint Transactions (/api/stars/*)
  // Every route cryptographically verifies the learner's Firebase ID token and uses
  // strictly the verified token UID (never trusts frontend-supplied UID, cost, or balance).
  // =========================================================================

  app.get('/api/stars/wallet', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const learner = await requireLearnerFirebaseAuth(req, res);
    if (!learner) return;

    const displayName =
      typeof req.query.displayName === 'string' ? req.query.displayName.trim().slice(0, 64) : undefined;
    const { wallet, recentTransactions } = await starEconomyStore.getLearnerWallet(
      learner.uid,
      { email: learner.email, displayName },
      40,
    );
    res.json({
      wallet,
      recentTransactions,
      pricing: starEconomyStore.getPricingConfig(),
    });
  });

  app.post('/api/stars/sync-initial', express.json({ limit: '16kb' }), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const learner = await requireLearnerFirebaseAuth(req, res);
    if (!learner) return;

    const existingStars = Number(req.body?.existingStars ?? 0);
    const displayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 64) : undefined;
    const result = await starEconomyStore.syncLegacyInitialStars({
      uid: learner.uid,
      email: learner.email,
      displayName,
      existingStars,
    });
    res.json({
      ...result,
      pricing: starEconomyStore.getPricingConfig(),
    });
  });

  app.post('/api/stars/earn', express.json({ limit: '16kb' }), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const learner = await requireLearnerFirebaseAuth(req, res);
    if (!learner) return;

    const result = await starEconomyStore.recordEarnedStars({
      uid: learner.uid,
      email: learner.email,
      displayName:
        typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 64) : undefined,
      activity: typeof req.body?.activity === 'string' ? req.body.activity.trim() : '',
      stars: req.body?.stars,
      reason: typeof req.body?.reason === 'string' ? req.body.reason : '',
      eventId: typeof req.body?.eventId === 'string' ? req.body.eventId : '',
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post('/api/stars/unlock-clue', express.json({ limit: '16kb' }), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const learner = await requireLearnerFirebaseAuth(req, res);
    if (!learner) return;

    const result = await starEconomyStore.unlockClue({
      uid: learner.uid,
      email: learner.email,
      displayName:
        typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 64) : undefined,
      clueKey: typeof req.body?.clueKey === 'string' ? req.body.clueKey : '',
      roundSessionId: typeof req.body?.roundSessionId === 'string' ? req.body.roundSessionId : '',
      questionIndex: req.body?.questionIndex,
      wordLabel: typeof req.body?.wordLabel === 'string' ? req.body.wordLabel : undefined,
    });

    if (!result.ok) {
      if (result.code === 'INSUFFICIENT_STARS') {
        res.status(409).json(result);
        return;
      }
      const status = 'status' in result ? result.status : 400;
      res.status(status).json({ error: result.error, code: result.code });
      return;
    }
    res.json(result);
  });

  app.post('/api/stars/refund-clue', express.json({ limit: '16kb' }), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const learner = await requireLearnerFirebaseAuth(req, res);
    if (!learner) return;

    const unlockReceiptId =
      typeof req.body?.unlockReceiptId === 'string' ? req.body.unlockReceiptId : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const result = await starEconomyStore.refundFailedCluePlayback({
      uid: learner.uid,
      unlockReceiptId,
      reason,
    });
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json(result);
  });

  app.post(
    '/api/learner/abhyasa/validate-answer',
    express.json({ limit: '32kb' }),
    async (req, res) => {
      const learner = await requireLearnerFirebaseAuth(req, res);
      if (!learner) return;

      const exerciseId = typeof req.body?.exerciseId === 'string' ? req.body.exerciseId.trim() : '';
      const questionId = typeof req.body?.questionId === 'string' ? req.body.questionId.trim() : '';
      const selectedOptionId =
        typeof req.body?.selectedOptionId === 'string' ? req.body.selectedOptionId.trim() : '';

      if (!exerciseId || !questionId || !selectedOptionId) {
        res.status(400).json({ error: 'Missing exerciseId, questionId, or selectedOptionId.' });
        return;
      }

      const outcome = validateSingleAnswerOnServer(abhyasaStore, learner.uid, {
        exerciseId,
        questionId,
        selectedOptionId,
      });
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json(outcome);
    },
  );

  app.post(
    '/api/learner/abhyasa/finalize-attempt',
    express.json({ limit: '128kb' }),
    async (req, res) => {
      const learner = await requireLearnerFirebaseAuth(req, res);
      if (!learner) return;

      const attemptId = typeof req.body?.attemptId === 'string' ? req.body.attemptId.trim() : '';
      const exerciseId = typeof req.body?.exerciseId === 'string' ? req.body.exerciseId.trim() : '';
      const mode = req.body?.mode === 'challenge' ? 'challenge' : 'practice';
      const durationSec = Number(req.body?.durationSec ?? 1);
      const previousBestScore = Number(req.body?.previousBestScore ?? 0);
      const allowedQuestionIds = Array.isArray(req.body?.allowedQuestionIds)
        ? req.body.allowedQuestionIds.filter((id: unknown): id is string => typeof id === 'string')
        : undefined;
      const responses = Array.isArray(req.body?.responses)
        ? (req.body.responses as SubmittedResponseInput[])
        : [];

      const outcome = finalizeAttemptOnServer(abhyasaStore, learner.uid, {
        attemptId,
        exerciseId,
        mode,
        durationSec,
        previousBestScore,
        allowedQuestionIds,
        responses,
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, verified: outcome.result });
    },
  );

  app.post(
    '/api/learner/challenges/create-seed',
    express.json({ limit: '32kb' }),
    async (req, res) => {
      const learner = await requireLearnerFirebaseAuth(req, res);
      if (!learner) return;

      const exerciseId = typeof req.body?.exerciseId === 'string' ? req.body.exerciseId.trim() : '';
      const questionCount = Number(req.body?.questionCount ?? 10);
      const outcome = createChallengeSeedOnServer(abhyasaStore, learner.uid, {
        exerciseId,
        questionCount,
      });
      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json(outcome);
    },
  );

  app.post(
    '/api/learner/challenges/score-match',
    express.json({ limit: '128kb' }),
    async (req, res) => {
      const learner = await requireLearnerFirebaseAuth(req, res);
      if (!learner) return;

      const attemptId = typeof req.body?.attemptId === 'string' ? req.body.attemptId.trim() : '';
      const exerciseId = typeof req.body?.exerciseId === 'string' ? req.body.exerciseId.trim() : '';
      const durationSec = Number(req.body?.durationSec ?? 1);
      const timeLimitSec = Math.max(60, Math.min(1800, Number(req.body?.timeLimitSec ?? 300)));
      const allowedQuestionIds = Array.isArray(req.body?.questionIds)
        ? req.body.questionIds.filter((id: unknown): id is string => typeof id === 'string')
        : [];
      const responses = Array.isArray(req.body?.responses)
        ? (req.body.responses as SubmittedResponseInput[])
        : [];

      if (allowedQuestionIds.length < 5 || allowedQuestionIds.length > 25) {
        res.status(400).json({ error: 'Challenge questionIds must include between 5 and 25 valid IDs.' });
        return;
      }

      const outcome = finalizeAttemptOnServer(abhyasaStore, learner.uid, {
        attemptId,
        exerciseId,
        mode: 'challenge',
        durationSec: Math.min(durationSec, timeLimitSec),
        allowedQuestionIds,
        responses,
      });

      if (!outcome.ok) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({ ok: true, verified: outcome.result });
    },
  );

  // =========================================================================
  // Pronunciation Studio Microphone Assessment (Acoustic + Sanskrit Phonetic)
  // =========================================================================

  app.post(
    '/api/pronunciation-check',
    express.json({ limit: '8mb' }),
    async (req, res) => {
      try {
        const audioBase64Raw =
          typeof req.body?.audioBase64 === 'string'
            ? req.body.audioBase64.replace(/\s+/g, '')
            : '';
        const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : '';
        const baseMime = rawMime.split(';')[0].trim().toLowerCase();
        const targetDevanagari =
          typeof req.body?.targetDevanagari === 'string' ? req.body.targetDevanagari.trim() : '';
        const targetIast =
          typeof req.body?.targetIast === 'string' ? req.body.targetIast.trim() : '';
        const targetEnglish =
          typeof req.body?.targetEnglish === 'string' ? req.body.targetEnglish.trim() : '';

        if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
          res.status(400).json({ error: 'Unsupported audio recording format.' });
          return;
        }
        if (
          !audioBase64Raw ||
          audioBase64Raw.length < 100 ||
          audioBase64Raw.length > 7_500_000 ||
          !/^[A-Za-z0-9+/=]+$/.test(audioBase64Raw)
        ) {
          res
            .status(400)
            .json({ error: 'Please record a short audio clip (1–5 seconds) and try again.' });
          return;
        }
        if (
          !targetDevanagari ||
          targetDevanagari.length > 120 ||
          targetIast.length > 120 ||
          targetEnglish.length > 120
        ) {
          res.status(400).json({ error: 'Invalid target Sanskrit word.' });
          return;
        }

        const audioBuffer = Buffer.from(audioBase64Raw, 'base64');
        if (audioBuffer.length < 256) {
          res
            .status(400)
            .json({ error: 'Recording was too short. Please speak clearly and try again.' });
          return;
        }

        // Reuse existing permanently stored approved VEXYL reference audio (strictly read-only; never regenerates TTS)
        const referenceAudio = audioStore.getStoredReferenceAudio(targetDevanagari);

        const assessment = await assessSanskritPronunciation({
          audioBuffer,
          mimeType: baseMime,
          targetDevanagari,
          targetIast: targetIast || undefined,
          targetEnglish: targetEnglish || undefined,
          referenceAudio,
        });

        res.status(200).json(assessment);
      } catch (err: unknown) {
        if (isQuotaExhaustedError(err)) {
          res.status(429).json({
            error: 'Voice checking quota is taking a short break—please try again a little later!',
          });
          return;
        }
        console.error('[Pronunciation API] Assessment error:', err instanceof Error ? err.message : err);
        res.status(500).json({
          error: 'Unable to assess clearly right now. Please try again.',
        });
      }
    },
  );

  // =========================================================================
  // Vite Dev Middleware / Production SPA Serving
  // =========================================================================

  const mountProductionStaticRoutes = () => {
    const distDir = DIST_DIR;
    const STATIC_OR_ASSET_PREFIXES = ['/assets/', '/audio/', '/shabdafun-audio/', '/media/', '/src/'];
    const STATIC_EXTENSION_REGEX =
      /\.(?:js|mjs|cjs|css|map|png|jpe?g|webp|gif|svg|ico|wav|mp3|ogg|m4a|json|webmanifest|woff2?|ttf|eot|txt|xml)$/i;

    // Return clean JSON 404 for unmatched API endpoints instead of falling through to index.html
    app.use('/api', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.status(404).json({ error: 'API endpoint not found.' });
    });

    // Alias /manifest.json -> dist/manifest.webmanifest with strict manifest MIME type
    app.get('/manifest.json', (_req, res) => {
      const manifestPath = path.join(distDir, 'manifest.webmanifest');
      if (fs.existsSync(manifestPath)) {
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.sendFile(manifestPath);
      } else {
        res.status(404).send('Manifest not found.');
      }
    });
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          const normalized = filePath.replace(/\\/g, '/');
          const fileName = path.basename(normalized);
          if (fileName === 'manifest.webmanifest' || fileName === 'manifest.json') {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
          } else if (
            fileName === 'sw.js' ||
            fileName === 'registerSW.js' ||
            fileName.startsWith('workbox-')
          ) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Service-Worker-Allowed', '/');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
          } else if (fileName === 'index.html' || fileName === 'version.json') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
          } else if (
            normalized.includes('/assets/') &&
            !normalized.includes('/assets/vocab-animations/')
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get('*', (req, res) => {
      const reqPath = req.path || '/';
      // Never return index.html for missing JS/CSS chunks or static assets (prevents MIME mismatch blank screens after deploys)
      if (
        STATIC_OR_ASSET_PREFIXES.some((prefix) => reqPath.startsWith(prefix)) ||
        STATIC_EXTENSION_REGEX.test(reqPath)
      ) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(404).type('text/plain').send('Asset not found.');
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  };

  const createProductionRouter = () => {
    const router = express.Router();
    const distDir = DIST_DIR;
    const STATIC_OR_ASSET_PREFIXES = ['/assets/', '/audio/', '/shabdafun-audio/', '/media/', '/src/'];
    const STATIC_EXTENSION_REGEX =
      /\.(?:js|mjs|cjs|css|map|png|jpe?g|webp|gif|svg|ico|wav|mp3|ogg|m4a|json|webmanifest|woff2?|ttf|eot|txt|xml)$/i;

    router.use('/api', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.status(404).json({ error: 'API endpoint not found.' });
    });

    router.get('/manifest.json', (_req, res) => {
      const manifestPath = path.join(distDir, 'manifest.webmanifest');
      if (fs.existsSync(manifestPath)) {
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.sendFile(manifestPath);
      } else {
        res.status(404).send('Manifest not found.');
      }
    });

    router.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          const normalized = filePath.replace(/\\/g, '/');
          const fileName = path.basename(normalized);
          if (fileName === 'manifest.webmanifest' || fileName === 'manifest.json') {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
          } else if (
            fileName === 'sw.js' ||
            fileName === 'registerSW.js' ||
            fileName.startsWith('workbox-')
          ) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Service-Worker-Allowed', '/');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
          } else if (fileName === 'index.html' || fileName === 'version.json') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
          } else if (
            normalized.includes('/assets/') &&
            !normalized.includes('/assets/vocab-animations/')
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );

    router.get('*', (req, res) => {
      const reqPath = req.path || '/';
      if (
        STATIC_OR_ASSET_PREFIXES.some((prefix) => reqPath.startsWith(prefix)) ||
        STATIC_EXTENSION_REGEX.test(reqPath)
      ) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(404).type('text/plain').send('Asset not found.');
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });

    return router;
  };

  if (!IS_PROD) {
    let fallbackRouter: express.Router | null = null;

    const viteReadyPromise = (async () => {
      const vite = earlyVitePromise ? await earlyVitePromise : null;
      if (vite) return vite;
      const viteErr = viteInitError ?? new Error('Vite dev middleware unavailable');
      console.warn(
        '[ShabdaFun] Vite dev middleware unavailable; falling back to prebuilt dist/:',
        viteErr instanceof Error ? viteErr.message : viteErr,
      );
      if (fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
        fallbackRouter = createProductionRouter();
        return null;
      }
      throw viteErr;
    })();

    // Prevent unhandled rejection if startup probe fails before first non-API request
    viteReadyPromise.catch((err) => {
      console.error('[ShabdaFun] Vite initialization error:', err);
    });

    app.use(async (req, res, next) => {
      try {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API endpoint not found.' });
          return;
        }
        const vite = await viteReadyPromise;
        if (!vite) {
          if (fallbackRouter) {
            fallbackRouter(req, res, next);
            return;
          }
          res.status(503).send('Dev server is still starting. Please refresh in a moment.');
          return;
        }
        if (hmrDisabled && req.path === '/@vite/client') {
          const transformed = await vite.transformRequest('/@vite/client');
          if (transformed?.code) {
            const patchedCode = transformed.code
              .replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR WebSocket disabled via DISABLE_HMR=true */',
              )
              .replace(
                'setupForwardConsoleHandler(transport, forwardConsole);',
                '/* Console WebSocket forwarding disabled via DISABLE_HMR=true */',
              )
              .replace(
                'else throw new SendBeforeConnectError("send was called before connect");',
                'else return;',
              );
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
            res.status(200).send(patchedCode);
            return;
          }
        }
        if (req.path === '/@vite-plugin-pwa/pwa-entry-point-loaded') {
          const devPwaClient = `export default function registerDevSW() {
  // Service worker registration is handled exclusively by src/main.tsx via virtual:pwa-register
  // with type: 'classic' to avoid conflicting module/classic SW update-reload loops.
}
`;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.status(200).send(devPwaClient);
          return;
        }
        if (req.path === '/manifest.json') {
          req.url = '/manifest.webmanifest';
        }
        if (req.path === '/sw.js') {
          req.url = '/dev-sw.js?dev-sw';
        }
        if (
          req.path === '/sw.js' ||
          req.path === '/dev-sw.js' ||
          req.path === '/registerSW.js' ||
          req.path === '/manifest.webmanifest' ||
          req.path === '/manifest.json'
        ) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Pragma', 'no-cache');
          if (req.path === '/sw.js' || req.path === '/dev-sw.js') {
            res.setHeader('Service-Worker-Allowed', '/');
          }
          if (req.path === '/manifest.webmanifest' || req.path === '/manifest.json') {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          }
        }
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    mountProductionStaticRoutes();
  }

  let startupHooksScheduled = false;

  const scheduleBackgroundStartupHooks = () => {
    if (startupHooksScheduled) return;
    startupHooksScheduled = true;
    // Register any new Abhyāsa/CMS/Game items into audio inventory asynchronously (never blocks cold-start port binding)
    setTimeout(() => {
      try {
        syncLiveAudioInventory(false);
      } catch (err) {
        console.error('[AudioInventory] Non-fatal startup sync error:', err);
      }
    }, 100).unref();
    // Auto-resume any unfinished durable audio generation job after backend restart (never blocks port binding)
    setTimeout(() => {
      try {
        const resumed = audioStore.resumePendingWorkAfterRestart();
        if (resumed.resumed) {
          console.log(
            `[AudioQueue] Auto-resumed persisted VEXYL generation after restart (${resumed.remaining} remaining${resumed.activeSection ? ` in "${resumed.activeSection}"` : ''}).`,
          );
        }
      } catch (err) {
        console.error('[AudioQueue] Non-fatal auto-resume error:', err);
      }
    }, 1500).unref();
  };

  return {
    closeVite: () => (viteInstance ? viteInstance.close() : Promise.resolve()),
    scheduleBackgroundStartupHooks,
  };
}
