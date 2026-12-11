import type {
  AudioBudgetSettings,
  AudioEmotionProfile,
  AudioFileFormat,
  MonthlyUsageRecord,
  ProviderQuotaStatus,
  SpeechLanguage,
  StudioVoiceName,
  TtsKind,
  TtsProviderId,
  VexylVoiceStyle,
} from './audioTypes.ts';
import {
  AUDIO_EMOTION_PROFILES,
  detectAudioFormatFromMagicBytes,
  normalizeEmotionProfile,
  normalizeSourceText,
} from './audioTypes.ts';

export interface TtsSynthesizeRequest {
  sourceText: string;
  languageCode: SpeechLanguage;
  kind: TtsKind;
  voiceName: StudioVoiceName;
  emotion?: AudioEmotionProfile | string | null;
}

export type TtsSynthesizeOutcome =
  | {
      ok: true;
      audioBuffer: Buffer;
      format: AudioFileFormat;
      providerName: string;
      resolvedLocale: string;
      modelUsed: string;
      voiceUsed?: string;
    }
  | {
      ok: false;
      retryable: boolean;
      code:
        | 'NO_FREE_PROVIDER'
        | 'PROVIDER_NOT_CONFIGURED'
        | 'QUOTA_EXHAUSTED'
        | 'UNSUPPORTED_LANGUAGE'
        | 'SYNTHESIS_FAILED';
      message: string;
      retryAfterSec?: number;
    };

/**
 * Provider adapter interface for ShabdaFun's audio generation pipeline.
 * VEXYL_TTS is the ONLY permitted audio-generation provider.
 * Google TTS and all other external TTS providers have been completely removed.
 */
export interface TtsProviderAdapter {
  readonly id: TtsProviderId;
  readonly displayName: string;
  readonly isStrictlyFreeTier: true;
  readonly supportsSanskrit: boolean;
  readonly supportedLanguages: readonly SpeechLanguage[];
  isConfigured(): boolean;
  getQuotaStatus(settings: AudioBudgetSettings, usage: MonthlyUsageRecord): ProviderQuotaStatus;
  synthesize(
    req: TtsSynthesizeRequest,
    settings: AudioBudgetSettings,
    usage: MonthlyUsageRecord,
  ): Promise<TtsSynthesizeOutcome>;
}

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * 100% Offline / Manual Pre-Generated Audio Adapter.
 * Never calls any external API. Marks any missing audio as pending for administrator upload.
 */
export class ManualPreGeneratedOnlyAdapter implements TtsProviderAdapter {
  readonly id = 'manual-only' as const;
  readonly displayName = 'Pre-Generated & Admin Upload Only (Zero API Calls)';
  readonly isStrictlyFreeTier = true as const;
  readonly supportsSanskrit = true;
  readonly supportedLanguages = ['sa'] as const;

  isConfigured(): boolean {
    return true;
  }

  getQuotaStatus(settings: AudioBudgetSettings, usage: MonthlyUsageRecord): ProviderQuotaStatus {
    const todayKey = getTodayKey();
    return {
      providerId: this.id,
      providerName: this.displayName,
      isStrictlyFreeTier: true,
      monthlySpendingLimitInr: 0,
      configured: true,
      sanskritSupported: true,
      sanskritLocaleVerified: true,
      verifiedLocale: 'sa-IN (pre-generated)',
      quotaSource: 'manual-no-api',
      remainingRequestsEstimate: 0,
      dailyLimitGuardrail: settings.conservativeDailyRequestCap,
      dailyUsed: usage.byDate[todayKey]?.requests ?? 0,
      monthlyLimitGuardrail: settings.conservativeMonthlyRequestCap,
      monthlyUsed: usage.totalRequests,
      monthlyCharsUsed: usage.totalCharacters,
      monthlyCharCap: settings.conservativeMonthlyCharCap,
      cooldownActive: false,
      cooldownRemainingSec: 0,
      canGenerateNow: false,
      statusMessage:
        'Manual pre-generated mode active: zero external API calls. Missing clips remain queued.',
    };
  }

  async synthesize(): Promise<TtsSynthesizeOutcome> {
    return {
      ok: false,
      retryable: false,
      code: 'NO_FREE_PROVIDER',
      message: 'Manual-only mode active; switch to VEXYL_TTS or upload pre-generated WAV audio.',
    };
  }
}

const DEFAULT_VEXYL_BASE_URL = 'https://itteam.mspsvk.com/tts';
const VEXYL_MODEL_ID = 'ai4bharat/indic-parler-tts';
const VEXYL_WS_TIMEOUT_MS = 55_000; // Stays inside reverse-proxy timeout; falls through to VEXYL REST batch if slower
const VEXYL_BATCH_POLL_INTERVAL_MS = 2_000;
const VEXYL_BATCH_MAX_WAIT_MS = 180_000; // Survives cold Apple Silicon MPS synthesis cleanly
const VEXYL_HEALTH_CACHE_TTL_MS = 15_000;
const VEXYL_UNREACHABLE_COOLDOWN_MS = 15_000;

export function isCompleteValidWav(buf: Buffer): boolean {
  if (buf.length < 2048) return false;
  if (detectAudioFormatFromMagicBytes(buf) !== 'wav') return false;
  // Verify RIFF chunk size isn't wildly larger than actual downloaded bytes (catches truncated streams)
  const declaredRiffSize = buf.readUInt32LE(4) + 8;
  if (declaredRiffSize > 0 && buf.length + 128 < declaredRiffSize) {
    return false;
  }
  return true;
}

export interface VexylHealthSnapshot {
  reachable: boolean;
  baseUrl: string;
  status?: string;
  model?: string;
  device?: string;
  cacheSize?: number;
  cacheCapacity?: number;
  batchJobsQueued?: number;
  uptimeSeconds?: number;
  checkedAt: string;
  error?: string;
}

function isSafeVexylBaseUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    // Block cloud metadata & link-local SSRF targets
    if (
      host === '169.254.169.254' ||
      host === 'metadata.google.internal' ||
      host.startsWith('169.254.') ||
      host === '0.0.0.0'
    ) {
      return null;
    }
    // Normalize common misconfigured paths (e.g. HTML test page URL or endpoint suffix) to the /tts API base
    let cleanPath = parsed.pathname.replace(/\/+$/, '');
    if (/\.(html?|php|aspx?)$/i.test(cleanPath) || cleanPath === '') {
      cleanPath = '/tts';
    } else if (/\/(health|batch\/synthesize|synthesize)$/i.test(cleanPath)) {
      cleanPath = cleanPath.replace(/\/(health|batch\/synthesize|synthesize)$/i, '') || '/tts';
    }
    parsed.pathname = cleanPath;
    parsed.search = '';
    parsed.hash = '';
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function resolveVexylVoiceLabel(style: VexylVoiceStyle): string {
  return style === 'formal' ? 'Aryan (VEXYL)' : 'Vasudha (VEXYL)';
}

export function normalizeVexylStyle(raw?: string): VexylVoiceStyle {
  if (raw === 'default' || raw === 'warm' || raw === 'formal') return raw;
  // Default to Aryan speaker voice ('formal') for Sanskrit sa-IN per ShabdaFun voice lock
  return 'formal';
}

/**
 * Prepares Sanskrit Devanagari text for VEXYL Indic Parler-TTS synthesis while
 * STRICTLY preserving exact Devanagari spelling (zero altered vowels, zero
 * added/removed visarga, zero altered anusvāra or halanta).
 *
 * Only normalizes Unicode NFC, strips invisible zero-width formatting artifacts,
 * and cleans spacing around punctuation (`।`, `॥`, `,`, `?`, `!`) so pauses and
 * sentence intonation flow naturally.
 */
export function prepareSanskritTextForVexyl(rawText: string, kind: TtsKind): string {
  let clean = normalizeSourceText(rawText)
    // Remove space directly before punctuation so cadence stays anchored to the preceding word
    .replace(/\s+([।॥,?!;:])/g, '$1')
    // Ensure a crisp single space after internal punctuation so sentence pauses register cleanly
    .replace(/([।॥,?!;:])(?=[^\s।॥,?!;:])/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();

  // Preserve exact Devanagari punctuation without appending unintended vowels or visargas
  if (kind === 'shloka' || kind === 'subhashita') {
    clean = clean.replace(/।\s*/g, '। ').replace(/॥\s*/g, '॥').trim();
  }

  return clean;
}

/**
 * Builds classical Sanskrit (Śikṣā) pronunciation guidance for the locked Aryan (VEXYL) voice.
 * Preserves the exact Aryan voice identity across all 10 emotion profiles while adding targeted
 * articulation cues for hrasva vs dīrgha vowels, visarga breath, anusvāra, conjuncts, and halanta.
 */
export function buildSanskritVexylDescription(
  text: string,
  kind: TtsKind,
  emotion: AudioEmotionProfile,
): string {
  const emotionMeta = AUDIO_EMOTION_PROFILES[emotion] ?? AUDIO_EMOTION_PROFILES.default;
  const cues: string[] = [emotionMeta.vexylDescription];

  if (/[ः]/.test(text)) {
    cues.push('Pronounce final visarga (ः) as a light, soft breathy h without adding an extra vowel.');
  }
  if (/[ंँ]/.test(text)) {
    cues.push('Keep anusvāra (ं) cleanly nasalized.');
  }
  if (/्[\u0915-\u0939]/.test(text)) {
    cues.push('Articulate conjunct consonants smoothly without inserting extra vowels.');
  }
  if (/्(?=$|[\s।॥,?!;:])/.test(text)) {
    cues.push('Stop final halanta consonants crisply without a trailing schwa.');
  }
  if (/[आ-ऊए-औाीूेैोौ]/.test(text) && /[अइउऋिुृ]/.test(text)) {
    cues.push('Maintain clear contrast between short hrasva and long dīrgha vowels.');
  }
  if (kind === 'sentence' || kind === 'shloka' || kind === 'subhashita' || /[।॥,?]/.test(text)) {
    cues.push('Use natural classical Sanskrit sentence rhythm and clean pauses.');
  }

  return cues.join(' ');
}

function isTransientVexylError(msg: string): boolean {
  return /HTTP 5\d\d|timed out|timeout|ECONNRESET|ETIMEDOUT|closed before audio arrived|connection error|fetch failed/i.test(
    msg,
  );
}

/**
 * Self-hosted VEXYL_TTS Adapter (`ai4bharat/indic-parler-tts`) — the SOLE audio-generation provider in ShabdaFun.
 *
 * Connects to the owner's public VEXYL_TTS reverse proxy (`process.env.VEXYL_TTS_BASE_URL` or `https://itteam.mspsvk.com/tts`):
 * - Health check: `GET {baseUrl}/health`
 * - Primary transport: Real-time WebSocket (`wss://.../tts/`)
 * - Secondary transport (inside VEXYL_TTS only): Async REST Batch (`POST {baseUrl}/batch/synthesize` + poll `GET {baseUrl}/batch/result/{job_id}`)
 * - Generates Sanskrit (`sa-IN`) WAV audio exclusively using the Aryan voice identity.
 * - NEVER falls back to Google TTS, Gemini TTS, or browser speechSynthesis.
 */
export class VexylTtsAdapter implements TtsProviderAdapter {
  readonly id = 'vexyl-tts' as const;
  readonly displayName = 'VEXYL_TTS Self-Hosted (ai4bharat/indic-parler-tts)';
  readonly isStrictlyFreeTier = true as const;
  readonly supportsSanskrit = true;
  readonly supportedLanguages = ['sa'] as const;

  private unreachableUntilMs = 0;
  private lastHealth: { fetchedAt: number; snapshot: VexylHealthSnapshot } | null = null;

  getBaseUrl(): string | null {
    const raw = process.env.VEXYL_TTS_BASE_URL?.trim() || DEFAULT_VEXYL_BASE_URL;
    return isSafeVexylBaseUrl(raw);
  }

  private getApiKey(): string {
    return process.env.VEXYL_TTS_API_KEY?.trim() ?? '';
  }

  private getDefaultStyle(settings?: AudioBudgetSettings): VexylVoiceStyle {
    return normalizeVexylStyle(settings?.vexylVoiceStyle ?? process.env.VEXYL_TTS_STYLE?.trim());
  }

  isConfigured(): boolean {
    return this.getBaseUrl() !== null;
  }

  private getCooldownRemainingSec(): number {
    const remaining = this.unreachableUntilMs - Date.now();
    return remaining > 0 ? Math.max(1, Math.ceil(remaining / 1000)) : 0;
  }

  async checkHealth(forceRefresh = false): Promise<VexylHealthSnapshot> {
    const baseUrl = this.getBaseUrl();
    if (!baseUrl) {
      return {
        reachable: false,
        baseUrl: '',
        checkedAt: new Date().toISOString(),
        error: 'VEXYL_TTS_BASE_URL is invalid or not configured.',
      };
    }

    if (
      !forceRefresh &&
      this.lastHealth &&
      Date.now() - this.lastHealth.fetchedAt < VEXYL_HEALTH_CACHE_TTL_MS
    ) {
      return this.lastHealth.snapshot;
    }

    const checkedAt = new Date().toISOString();
    try {
      const headers: Record<string, string> = {};
      const apiKey = this.getApiKey();
      if (apiKey) headers['X-API-Key'] = apiKey;

      const res = await fetch(`${baseUrl}/health`, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        const snapshot: VexylHealthSnapshot = {
          reachable: false,
          baseUrl,
          checkedAt,
          error: `Health check returned HTTP ${res.status}`,
        };
        this.lastHealth = { fetchedAt: Date.now(), snapshot };
        return snapshot;
      }

      const data = (await res.json()) as {
        status?: string;
        model?: string;
        device?: string;
        cache_size?: number;
        cache_capacity?: number;
        batch_jobs_queued?: number;
        uptime_seconds?: number;
      };
      const snapshot: VexylHealthSnapshot = {
        reachable: data.status === 'ok',
        baseUrl,
        status: data.status,
        model: data.model,
        device: data.device,
        cacheSize: data.cache_size,
        cacheCapacity: data.cache_capacity,
        batchJobsQueued: data.batch_jobs_queued,
        uptimeSeconds: data.uptime_seconds,
        checkedAt,
      };
      if (snapshot.reachable) {
        this.unreachableUntilMs = 0;
      }
      this.lastHealth = { fetchedAt: Date.now(), snapshot };
      return snapshot;
    } catch (err: unknown) {
      const snapshot: VexylHealthSnapshot = {
        reachable: false,
        baseUrl,
        checkedAt,
        error: err instanceof Error ? err.message : 'VEXYL_TTS health check timed out.',
      };
      this.lastHealth = { fetchedAt: Date.now(), snapshot };
      return snapshot;
    }
  }

  getQuotaStatus(settings: AudioBudgetSettings, usage: MonthlyUsageRecord): ProviderQuotaStatus {
    const configured = this.isConfigured();
    const todayKey = getTodayKey();
    const dailyUsed = usage.byDate[todayKey]?.requests ?? 0;
    const cooldownRemainingSec = this.getCooldownRemainingSec();
    const cooldownActive = cooldownRemainingSec > 0;
    const canGenerateNow = configured && !cooldownActive;

    const healthNote =
      this.lastHealth?.snapshot.reachable && this.lastHealth.snapshot.device
        ? ` (${this.lastHealth.snapshot.model || 'indic-parler-tts'} on ${this.lastHealth.snapshot.device})`
        : '';

    const statusMessage = !configured
      ? 'VEXYL_TTS_BASE_URL is not configured.'
      : cooldownActive
        ? `VEXYL_TTS server temporarily unreachable; retrying automatically in ~${cooldownRemainingSec}s.`
        : `Self-hosted VEXYL_TTS ready (SOLE provider · Aryan sa-IN)${healthNote}. Generated WAVs are saved permanently on the server.`;

    return {
      providerId: this.id,
      providerName: this.displayName,
      isStrictlyFreeTier: true,
      monthlySpendingLimitInr: 0,
      configured,
      sanskritSupported: true,
      sanskritLocaleVerified: true,
      verifiedLocale: 'sa-IN',
      quotaSource: 'provider-reported',
      remainingRequestsEstimate: configured ? 9999 : 0,
      dailyLimitGuardrail: Math.max(settings.conservativeDailyRequestCap, 500),
      dailyUsed,
      monthlyLimitGuardrail: Math.max(settings.conservativeMonthlyRequestCap, 10000),
      monthlyUsed: usage.totalRequests,
      monthlyCharsUsed: usage.totalCharacters,
      monthlyCharCap: Math.max(settings.conservativeMonthlyCharCap, 500000),
      cooldownActive,
      cooldownRemainingSec,
      canGenerateNow,
      statusMessage,
    };
  }

  private buildWebSocketUrl(baseUrl: string): string {
    const wsBase = baseUrl.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    return `${wsBase}/`;
  }

  private synthesizeViaWebSocket(
    baseUrl: string,
    text: string,
    locale: string,
    style: VexylVoiceStyle,
    emotion: AudioEmotionProfile,
    description: string,
  ): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const wsUrl = this.buildWebSocketUrl(baseUrl);
      const apiKey = this.getApiKey();
      const requestId = `sf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

      let settled = false;
      let ws: WebSocket;
      try {
        ws = apiKey
          ? new (WebSocket as unknown as new (url: string, opts?: unknown) => WebSocket)(wsUrl, {
              headers: { 'X-API-Key': apiKey },
            })
          : new WebSocket(wsUrl);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to open VEXYL_TTS WebSocket.'));
        return;
      }

      const cleanup = () => {
        clearTimeout(timeoutId);
        clearInterval(pingId);
        try {
          if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
            ws.close();
          }
        } catch {
          // Ignore close errors
        }
      };

      const finishOk = (buf: Buffer) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(buf);
      };

      const finishErr = (msg: string) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error(msg));
      };

      const timeoutId = setTimeout(() => {
        finishErr(`VEXYL_TTS WebSocket synthesis timed out after ${VEXYL_WS_TIMEOUT_MS / 1000}s.`);
      }, VEXYL_WS_TIMEOUT_MS);

      const pingId = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'ping' }));
          } catch {
            // Ignore ping errors
          }
        }
      }, 20_000);

      let sent = false;
      const sendRequest = () => {
        if (sent || ws.readyState !== WebSocket.OPEN) return;
        sent = true;
        const emotionMeta = AUDIO_EMOTION_PROFILES[emotion] ?? AUDIO_EMOTION_PROFILES.default;
        ws.send(
          JSON.stringify({
            type: 'synthesize',
            text,
            lang: locale,
            style,
            emotion: emotionMeta.id,
            description,
            request_id: requestId,
          }),
        );
      };

      ws.addEventListener('message', (event) => {
        if (typeof event.data !== 'string') return;
        try {
          const msg = JSON.parse(event.data) as {
            type?: string;
            request_id?: string;
            audio_b64?: string;
            message?: string;
          };
          if (msg.type === 'ready') {
            sendRequest();
            return;
          }
          if (msg.type === 'pong') {
            return;
          }
          if (msg.type === 'audio' && (!msg.request_id || msg.request_id === requestId)) {
            if (!msg.audio_b64) {
              finishErr('VEXYL_TTS returned empty audio_b64 payload.');
              return;
            }
            const wavBuf = Buffer.from(msg.audio_b64, 'base64');
            if (!isCompleteValidWav(wavBuf)) {
              finishErr('VEXYL_TTS returned invalid or truncated audio bytes.');
              return;
            }
            finishOk(wavBuf);
            return;
          }
          if (msg.type === 'error' && (!msg.request_id || msg.request_id === requestId)) {
            finishErr(msg.message || 'VEXYL_TTS returned a synthesis error.');
          }
        } catch {
          // Ignore malformed keepalive frames
        }
      });

      ws.addEventListener('error', () => {
        finishErr('VEXYL_TTS WebSocket connection error.');
      });

      ws.addEventListener('close', (ev) => {
        if (!settled) {
          finishErr(`VEXYL_TTS WebSocket closed before audio arrived (code ${ev.code}).`);
        }
      });
    });
  }

  private async synthesizeViaBatchRest(
    baseUrl: string,
    text: string,
    locale: string,
    style: VexylVoiceStyle,
    emotion: AudioEmotionProfile,
    description: string,
  ): Promise<Buffer> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    const apiKey = this.getApiKey();
    if (apiKey) headers['X-API-Key'] = apiKey;

    const submitRes = await fetch(`${baseUrl}/batch/synthesize`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        text,
        lang: locale,
        style,
        emotion,
        description,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!submitRes.ok) {
      throw new Error(`VEXYL_TTS batch submit failed with HTTP ${submitRes.status}.`);
    }

    const submitted = (await submitRes.json()) as { job_id?: string };
    const jobId = submitted.job_id?.trim();
    if (!jobId) {
      throw new Error('VEXYL_TTS batch submit did not return a job_id.');
    }

    const deadline = Date.now() + VEXYL_BATCH_MAX_WAIT_MS;
    const pollHeaders: Record<string, string> = apiKey ? { 'X-API-Key': apiKey } : {};

    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, VEXYL_BATCH_POLL_INTERVAL_MS));

      const res = await fetch(`${baseUrl}/batch/result/${encodeURIComponent(jobId)}`, {
        method: 'GET',
        headers: pollHeaders,
        signal: AbortSignal.timeout(10_000),
      });

      if (res.status === 202) {
        continue;
      }

      if (!res.ok) {
        throw new Error(`VEXYL_TTS batch poll failed with HTTP ${res.status}.`);
      }

      const payload = (await res.json()) as {
        status?: string;
        audio_b64?: string;
        error?: string;
      };

      if (payload.status === 'failed') {
        throw new Error(payload.error || 'VEXYL_TTS batch synthesis failed.');
      }

      if (payload.audio_b64) {
        const wavBuf = Buffer.from(payload.audio_b64, 'base64');
        if (!isCompleteValidWav(wavBuf)) {
          throw new Error('VEXYL_TTS batch returned invalid or truncated WAV bytes.');
        }
        return wavBuf;
      }
    }

    throw new Error(`VEXYL_TTS batch job ${jobId} timed out after ${VEXYL_BATCH_MAX_WAIT_MS / 1000}s.`);
  }

  async synthesize(
    req: TtsSynthesizeRequest,
    settings: AudioBudgetSettings,
  ): Promise<TtsSynthesizeOutcome> {
    // Strictly Sanskrit-only generation (never generate Kannada, Hindi, or English TTS via VEXYL migration)
    if (req.languageCode !== 'sa') {
      return {
        ok: false,
        retryable: false,
        code: 'UNSUPPORTED_LANGUAGE',
        message: `ShabdaFun VEXYL_TTS generates Sanskrit (sa-IN) audio exclusively; skipping language "${req.languageCode}".`,
      };
    }

    const baseUrl = this.getBaseUrl();
    if (!baseUrl) {
      return {
        ok: false,
        retryable: false,
        code: 'PROVIDER_NOT_CONFIGURED',
        message: 'VEXYL_TTS_BASE_URL is not configured or invalid.',
      };
    }

    const cooldownSec = this.getCooldownRemainingSec();
    if (cooldownSec > 0) {
      return {
        ok: false,
        retryable: false,
        code: 'QUOTA_EXHAUSTED',
        message: `VEXYL_TTS temporarily paused after connection error; retrying in ${cooldownSec}s.`,
        retryAfterSec: cooldownSec,
      };
    }

    const spokenText = prepareSanskritTextForVexyl(req.sourceText, req.kind);
    if (!spokenText) {
      return {
        ok: false,
        retryable: false,
        code: 'SYNTHESIS_FAILED',
        message: 'Empty text cannot be synthesized.',
      };
    }

    const locale = 'sa-IN';
    const style = this.getDefaultStyle(settings);
    const emotion = normalizeEmotionProfile(req.emotion);
    const description = buildSanskritVexylDescription(spokenText, req.kind, emotion);
    const voiceUsed = resolveVexylVoiceLabel(style);

    let wsErr: unknown = null;
    try {
      const wavBuf = await this.synthesizeViaWebSocket(
        baseUrl,
        spokenText,
        locale,
        style,
        emotion,
        description,
      );
      this.unreachableUntilMs = 0;
      return {
        ok: true,
        audioBuffer: wavBuf,
        format: 'wav',
        providerName: this.displayName,
        resolvedLocale: locale,
        modelUsed: VEXYL_MODEL_ID,
        voiceUsed,
      };
    } catch (err) {
      wsErr = err;
    }

    // Secondary transport inside VEXYL_TTS only (REST Batch survives reverse-proxy socket timeouts)
    try {
      const wavBuf = await this.synthesizeViaBatchRest(
        baseUrl,
        spokenText,
        locale,
        style,
        emotion,
        description,
      );
      this.unreachableUntilMs = 0;
      return {
        ok: true,
        audioBuffer: wavBuf,
        format: 'wav',
        providerName: this.displayName,
        resolvedLocale: locale,
        modelUsed: VEXYL_MODEL_ID,
        voiceUsed,
      };
    } catch (batchErr) {
      const msg =
        batchErr instanceof Error
          ? batchErr.message
          : wsErr instanceof Error
            ? wsErr.message
            : 'VEXYL_TTS synthesis failed.';
      // Brief cooldown on hard DNS/connection refusal so bulk queue marks failed/pending cleanly without hanging
      if (/ECONNREFUSED|ENOTFOUND/i.test(msg)) {
        this.unreachableUntilMs = Date.now() + VEXYL_UNREACHABLE_COOLDOWN_MS;
      }
      return {
        ok: false,
        retryable: isTransientVexylError(msg) && !/ECONNREFUSED|ENOTFOUND/i.test(msg),
        code: 'SYNTHESIS_FAILED',
        message: msg,
      };
    }
  }
}

const vexylAdapter = new VexylTtsAdapter();
const manualAdapter = new ManualPreGeneratedOnlyAdapter();

export function getVexylTtsAdapter(): VexylTtsAdapter {
  return vexylAdapter;
}

export function getTtsProviderAdapter(id: TtsProviderId): TtsProviderAdapter {
  if (id === 'manual-only') return manualAdapter;
  return vexylAdapter;
}

export function listTtsProviderAdapters(): TtsProviderAdapter[] {
  return [vexylAdapter, manualAdapter];
}
