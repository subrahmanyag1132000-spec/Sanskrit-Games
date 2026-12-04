import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  checkLoginRateLimit,
  claimFirstRunAdminPasscode,
  extractBearerToken,
  getAdminAuthStatus,
  issueAdminBearerToken,
  requireAdminAuth,
  resetLoginRateLimit,
  revokeAdminBearerToken,
  verifyAdminPasscode,
} from './server/adminAuth.ts';
import { AudioLibraryStore } from './server/audioLibraryStore.ts';
import { AbhyasaStore } from './server/abhyasaStore.ts';
import {
  getMimeForFormat,
  type AudioPriority,
  type SpeechLanguage,
  type StudioVoiceName,
  type TtsKind,
} from './server/audioTypes.ts';
import type { AbhyasaQuestion } from './shared/abhyasaTypes.ts';
import {
  extractBearerFromRequest,
  verifyFirebaseIdToken,
  type VerifiedFirebaseUser,
} from './server/firebaseTokenVerifier.ts';
import {
  createChallengeSeedOnServer,
  finalizeAttemptOnServer,
  validateSingleAnswerOnServer,
  type SubmittedResponseInput,
} from './server/learnerValidation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveListenConfig(): { port: number; host: string } {
  const args = process.argv.slice(2);
  let cliPort: number | null = null;
  let cliHost: string | null = null;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--port' && args[i + 1]) {
      const parsed = Number(args[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) cliPort = parsed;
      i += 1;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0) cliPort = parsed;
    } else if (arg === '--host' && args[i + 1]) {
      cliHost = args[i + 1];
      i += 1;
    } else if (arg.startsWith('--host=')) {
      cliHost = arg.slice('--host='.length);
    }
  }

  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const safeEnvPort =
    Number.isInteger(envPort) && envPort > 0 && envPort !== nginxPort ? envPort : null;

  return {
    port: cliPort ?? safeEnvPort ?? 3000,
    host: cliHost || '0.0.0.0',
  };
}

const { port: PORT, host: HOST } = resolveListenConfig();
const IS_PROD = process.env.NODE_ENV === 'production';

// Server-side Gemini client for pronunciation checking (keeps API key strictly on server)
function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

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

function normalizeDevanagariForCompare(input: string): string {
  return input
    .normalize('NFC')
    .replace(/[^\u0900-\u097F]/g, '')
    .replace(/म्$/g, 'ं')
    .replace(/ः$/g, '');
}

function devanagariToSimpleRoman(input: string): string {
  const map: Record<string, string> = {
    अ: 'a', आ: 'a', इ: 'i', ई: 'i', उ: 'u', ऊ: 'u', ऋ: 'ri', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au',
    क: 'ka', ख: 'kha', ग: 'ga', घ: 'gha', ङ: 'nga',
    च: 'cha', छ: 'chha', ज: 'ja', झ: 'jha', ञ: 'nya',
    ट: 'ta', ठ: 'tha', ड: 'da', ढ: 'dha', ण: 'na',
    त: 'ta', थ: 'tha', द: 'da', ध: 'dha', न: 'na',
    प: 'pa', फ: 'pha', ब: 'ba', भ: 'bha', म: 'ma',
    य: 'ya', र: 'ra', ल: 'la', व: 'va', श: 'sha', ष: 'sha', स: 'sa', ह: 'ha', ळ: 'la',
    'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
    'ं': 'm', 'ँ': 'n', 'ः': 'ha', '्': '',
  };
  let out = '';
  const chars = Array.from(input.normalize('NFC'));
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    const mapped = map[ch];
    if (!mapped) continue;
    if (mapped.endsWith('a') && mapped.length > 1 && next && 'ािीुूृेैोौ्'.includes(next)) {
      out += mapped.slice(0, -1);
    } else {
      out += mapped;
    }
  }
  return out;
}

function normalizeRomanForCompare(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ph/g, 'f')
    .replace(/sh/g, 's')
    .replace(/w/g, 'v')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/chh/g, 'c')
    .replace(/ch/g, 'c')
    .replace(/[^a-z]/g, '')
    .replace(/(.)\1+/g, '$1')
    .replace(/ha$/, '')
    .replace(/h$/, '');
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[b.length];
}

function similarityRatio(a: string, b: string): number {
  if (!a || !b) return 0;
  const dist = levenshtein(a, b);
  const maxLen = Math.max(a.length, b.length);
  return Math.max(0, 1 - dist / maxLen);
}

function scorePronunciation(
  heardRaw: string,
  targetDevanagari: string,
  targetIast: string,
  targetPhonetic: string,
): { score: number; passed: boolean; feedback: string; tip: string } {
  const heardClean = heardRaw.trim();
  if (!heardClean || heardClean.toLowerCase() === 'none' || heardClean === '[silence]') {
    return {
      score: 0,
      passed: false,
      feedback: 'We did not hear a word clearly—try speaking a little closer to your microphone.',
      tip: `Tap Listen first, then say "${targetPhonetic}" slowly and clearly.`,
    };
  }

  const heardWords = heardClean.split(/[\s,।.!?/]+/).filter(Boolean);
  const candidates = Array.from(new Set([heardClean, ...heardWords]));

  const normTargetDev = normalizeDevanagariForCompare(targetDevanagari);
  const normTargetRomIast = normalizeRomanForCompare(targetIast);
  const normTargetRomPhon = normalizeRomanForCompare(targetPhonetic);
  const normTargetFromDev = normalizeRomanForCompare(devanagariToSimpleRoman(targetDevanagari));

  let bestRatio = 0;

  for (const cand of candidates) {
    const candDev = normalizeDevanagariForCompare(cand);
    if (candDev && normTargetDev) {
      bestRatio = Math.max(bestRatio, similarityRatio(candDev, normTargetDev));
    }

    const candRoman = /[\u0900-\u097F]/.test(cand)
      ? normalizeRomanForCompare(devanagariToSimpleRoman(cand))
      : normalizeRomanForCompare(cand);

    if (candRoman) {
      bestRatio = Math.max(
        bestRatio,
        similarityRatio(candRoman, normTargetRomIast),
        similarityRatio(candRoman, normTargetRomPhon),
        similarityRatio(candRoman, normTargetFromDev),
      );
    }
  }

  const score = Math.min(100, Math.max(0, Math.round(bestRatio * 100)));
  const passed = score >= 68;

  if (score >= 90) {
    return {
      score,
      passed: true,
      feedback: 'Crystal clear Sanskrit pronunciation!',
      tip: `You nailed every syllable of ${targetDevanagari} (${targetPhonetic}).`,
    };
  }
  if (passed) {
    return {
      score,
      passed: true,
      feedback: 'Great job! Manduka understood your Sanskrit clearly.',
      tip: `Try exaggerating the vowel sounds in "${targetPhonetic}" to hit 100%!`,
    };
  }
  if (score >= 45) {
    return {
      score,
      passed: false,
      feedback: 'So close! Listen once more and match each syllable slowly.',
      tip: `Break it down gently: "${targetPhonetic}".`,
    };
  }
  return {
    score,
    passed: false,
    feedback: 'Let’s try that word again together!',
    tip: `Tap Listen to hear ${targetDevanagari}, then say "${targetPhonetic}" clearly.`,
  };
}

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

async function startServer() {
  const app = express();
  const audioStore = new AudioLibraryStore(__dirname);
  const abhyasaStore = new AbhyasaStore(__dirname);

  // Serve pre-generated static audio assets directly (frog croaks + verified companion clips)
  app.use(
    '/audio',
    express.static(path.resolve(__dirname, 'public/audio'), {
      maxAge: '1d',
    }),
  );

  app.get('/api/health', (_req, res) => {
    const quota = audioStore.getProviderQuotaStatus();
    res.json({
      ok: true,
      ttsAvailable: true,
      freeGenerationReady: quota.canGenerateNow,
      monthlyBudgetInr: 0,
      pronunciationAvailable: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  // Public read-only audio availability summary (no secrets, no quota error noise)
  app.get('/api/audio/availability', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.json(audioStore.getPublicAvailabilitySummary());
  });

  /**
   * Cache-first, ₹0-budget playback endpoint:
   * 1. Approved stored file -> instant playback (0 API calls)
   * 2. Existing stored file (pending review) -> instant playback (0 API calls)
   * 3. Free verified provider + remaining quota -> controlled queue -> save as pending_review
   * 4. No free quota / manual-only -> mark pending, return 202 JSON cleanly (no paid API call!)
   */
  app.post('/api/tts', express.json({ limit: '64kb' }), async (req, res) => {
    try {
      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const rawKind = req.body?.kind;
      const rawVoice = req.body?.voice;
      const rawLanguage = req.body?.language;

      const kind: TtsKind =
        typeof rawKind === 'string' && VALID_TTS_KINDS.has(rawKind as TtsKind)
          ? (rawKind as TtsKind)
          : 'sanskrit';

      const voiceName: StudioVoiceName = rawVoice === 'Zephyr' ? 'Zephyr' : 'Kore';

      const effectiveText =
        kind === 'companion-correct'
          ? 'उत्तमम्!'
          : kind === 'companion-wrong'
            ? 'Uh-un! Na-na-na-na!'
            : rawText;

      if (!effectiveText || effectiveText.length > 800) {
        res.status(400).json({ error: 'Please provide valid text (1–800 characters).' });
        return;
      }

      const language = detectSpeechLanguage(effectiveText, kind, rawLanguage);
      const result = await audioStore.resolveAudioForPlayback({
        sourceText: effectiveText,
        languageCode: language,
        kind,
        voiceName,
        callerIp: getClientIp(req),
        isAdminTrigger: false,
      });

      if (!result.ok) {
        // Return 202 Accepted cleanly so learners NEVER see scary API/quota errors or nginx error pages
        res.status(202).json({
          available: false,
          status: 'pending',
          code: result.code,
          assetId: result.asset.id,
          retryAfterSec: result.retryAfterSec,
        });
        return;
      }

      res.setHeader('Content-Type', result.mimeType);
      res.setHeader('Content-Length', String(result.audioBuffer.length));
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-TTS-Language', language);
      res.setHeader('X-TTS-Locale', result.resolvedLocale);
      res.setHeader('X-TTS-Source', result.source);
      res.setHeader('X-TTS-Asset-Id', result.asset.id);
      res.setHeader('X-TTS-Approval', result.asset.approvalStatus);
      res.status(200).send(result.audioBuffer);
    } catch {
      res.status(202).json({
        available: false,
        status: 'pending',
        code: 'PENDING_FREE_QUOTA',
      });
    }
  });

  // =========================================================================
  // Administrator Audio Dashboard Auth & Management Routes
  // =========================================================================

  app.get('/api/admin/audio/auth-status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(getAdminAuthStatus(audioStore.libraryDir));
  });

  app.post('/api/admin/audio/setup', express.json({ limit: '16kb' }), (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const outcome = claimFirstRunAdminPasscode(audioStore.libraryDir, passcode);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    const session = issueAdminBearerToken();
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({
      ok: true,
      token: session.token,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/audio/login', express.json({ limit: '16kb' }), (req, res) => {
    const ip = getClientIp(req);
    const rate = checkLoginRateLimit(ip);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Too many sign-in attempts. Please wait ${rate.retryAfterSec}s and try again.`,
      });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (!verifyAdminPasscode(audioStore.libraryDir, passcode)) {
      res.status(401).json({ error: 'Incorrect administrator passcode.' });
      return;
    }

    resetLoginRateLimit(ip);
    const session = issueAdminBearerToken();
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      token: session.token,
      expiresAt: session.expiresAt,
    });
  });

  app.post('/api/admin/audio/logout', requireAdminAuth, (req, res) => {
    revokeAdminBearerToken(extractBearerToken(req));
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
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      assets: audioStore.listAssets({ priority, status, approval, kind, search }),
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
      const voice: StudioVoiceName = req.body?.voice === 'Zephyr' ? 'Zephyr' : 'Kore';
      const outcome = await audioStore.adminGenerateOrRegenerate(String(req.params.id), voice);
      if (!outcome) {
        res.status(404).json({ error: 'Audio asset not found or cannot be TTS-generated (SFX).' });
        return;
      }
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
        audioBase64,
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(201).json({ ok: true, asset: result.asset });
    },
  );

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

  app.post(
    '/api/admin/audio/settings',
    requireAdminAuth,
    express.json({ limit: '16kb' }),
    (req, res) => {
      const updated = audioStore.updateSettings({
        activeProviderId:
          req.body?.activeProviderId === 'manual-only'
            ? 'manual-only'
            : req.body?.activeProviderId === 'gemini-free-tier'
              ? 'gemini-free-tier'
              : undefined,
        allowLearnerOnDemandFreeGeneration:
          typeof req.body?.allowLearnerOnDemandFreeGeneration === 'boolean'
            ? req.body.allowLearnerOnDemandFreeGeneration
            : undefined,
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
      res.json({ ok: true, exercise: result.exercise, validation: result.validation });
    },
  );

  app.delete(
    '/api/admin/abhyasa/exercises/:exerciseId/questions/:questionId',
    requireAdminAuth,
    (req, res) => {
      const exerciseId = String(req.params.exerciseId || '');
      const questionId = String(req.params.questionId || '');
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
      res.json({ ok: true, exercise: result.exercise, validation: result.validation });
    },
  );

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
  // Pronunciation Studio Microphone Check (Preserved)
  // =========================================================================

  app.post(
    '/api/pronunciation-check',
    express.json({ limit: '6mb' }),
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
        const targetPhonetic =
          typeof req.body?.targetPhonetic === 'string' ? req.body.targetPhonetic.trim() : '';

        if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
          res.status(400).json({ error: 'Unsupported audio recording format.' });
          return;
        }
        if (
          !audioBase64Raw ||
          audioBase64Raw.length < 100 ||
          audioBase64Raw.length > 5_500_000 ||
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
          targetPhonetic.length > 120
        ) {
          res.status(400).json({ error: 'Invalid target Sanskrit word.' });
          return;
        }

        const ai = createGeminiClient();
        if (!ai) {
          res
            .status(500)
            .json({ error: 'Pronunciation checking service is currently unavailable.' });
          return;
        }

        const response = await ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType: baseMime,
                    data: audioBase64Raw,
                  },
                },
                {
                  text: 'Listen carefully to this short child recording of a spoken Sanskrit word. Output ONLY the exact word(s) spoken in Devanagari script (or plain letters if non-Sanskrit). If only silence or background noise is heard, output NONE. Do not add explanations.',
                },
              ],
            },
          ],
        });

        const heardText = (response.text ?? '').trim().replace(/^["'`]+|["'`]+$/g, '');
        const evaluation = scorePronunciation(
          heardText,
          targetDevanagari,
          targetIast || targetDevanagari,
          targetPhonetic || targetIast || targetDevanagari,
        );

        res.status(200).json({
          heardText: heardText && heardText.toUpperCase() !== 'NONE' ? heardText : '',
          ...evaluation,
        });
      } catch (err: unknown) {
        if (isQuotaExhaustedError(err)) {
          res.status(429).json({
            error: 'Voice checking quota is taking a short break—please try again a little later!',
          });
          return;
        }
        console.info('[Pronunciation API] Temporary evaluation issue');
        res.status(500).json({
          error: 'Could not check your recording right now. Please try speaking again!',
        });
      }
    },
  );

  // =========================================================================
  // Vite Dev Middleware / Production SPA Serving
  // =========================================================================

  let viteInstance: Awaited<ReturnType<typeof import('vite')['createServer']>> | null = null;

  if (!IS_PROD) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vitePromise = (async () => {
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
    })();

    vitePromise.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
    });

    app.use((req, res, next) => {
      vitePromise
        .then(async (vite) => {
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
                );
              res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
              res.setHeader('Cache-Control', 'no-cache');
              res.status(200).send(patchedCode);
              return;
            }
          }
          vite.middlewares(req, res, next);
        })
        .catch(next);
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const httpServer = app.listen(PORT, HOST, () => {
    console.log(`ShabdaFun server listening on http://${HOST}:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down ShabdaFun server...`);
    httpServer.close(() => {
      const closeVite = viteInstance ? viteInstance.close() : Promise.resolve();
      closeVite.finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 2500).unref();
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start ShabdaFun server:', err);
  process.exit(1);
});
