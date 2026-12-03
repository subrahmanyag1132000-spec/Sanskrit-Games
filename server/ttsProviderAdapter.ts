import { GoogleGenAI } from '@google/genai';
import type {
  AudioBudgetSettings,
  AudioFileFormat,
  MonthlyUsageRecord,
  ProviderQuotaStatus,
  SpeechLanguage,
  StudioVoiceName,
  TtsKind,
} from './audioTypes.ts';
import { normalizeSourceText } from './audioTypes.ts';

export interface TtsSynthesizeRequest {
  sourceText: string;
  languageCode: SpeechLanguage;
  kind: TtsKind;
  voiceName: StudioVoiceName;
}

export type TtsSynthesizeOutcome =
  | {
      ok: true;
      audioBuffer: Buffer;
      format: AudioFileFormat;
      providerName: string;
      resolvedLocale: string;
      modelUsed: string;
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
 * Provider-independent TTS Adapter interface so any verified free Sanskrit-capable TTS provider
 * can be connected cleanly without modifying catalog, queue, or playback logic.
 */
export interface TtsProviderAdapter {
  readonly id: 'gemini-free-tier' | 'manual-only';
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

const SANSKRIT_PHONETIC_CORE =
  'Speak ONLY in pure, authentic Indian Classical Sanskrit (संस्कृतम्) with a genuine native Indian Sanskrit scholar accent—NEVER an English or Western accent and NEVER modern Hindi schwa-deletion. Pronounce every Devanagari syllable faithfully: exact short vs long vowels (अ/आ, इ/ई, उ/ऊ, vocalic ऋ/ॠ, ए, ऐ, ओ, औ); clear unaspirated vs aspirated stops (क/ख, ग/घ, च/छ, ज/झ, ट/ठ, ड/ढ, त/थ, द/ध, प/फ, ब/भ); distinct dental (त थ द ध न) vs retroflex (ट ठ ड ढ ण) consonants; distinct palatal श, retroflex ष, and dental स; authentic anusvara (ं) and light, natural visarga (ः as a brief breathy echo of the preceding vowel, never an exaggerated "haa"); intact consonant clusters (संयुक्ताक्षर) and final short vowels; and exact word boundaries and Sanskrit sandhi. Read only the exact Devanagari text given without skipping, adding, or rewriting any syllable.';

type GeminiTtsModelName = 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function isQuotaError(err: unknown): boolean {
  const status =
    (err as { status?: number; statusCode?: number })?.status ??
    (err as { statusCode?: number })?.statusCode;
  if (status === 429) return true;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /429|RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(msg);
}

function isUnsupportedLocaleError(err: unknown): boolean {
  const status =
    (err as { status?: number; statusCode?: number })?.status ??
    (err as { statusCode?: number })?.statusCode;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return status === 400 && /language|locale|unsupported|invalid_argument|speech_config/i.test(msg);
}

function isTransientError(err: unknown): boolean {
  const status =
    (err as { status?: number; statusCode?: number })?.status ??
    (err as { statusCode?: number })?.statusCode;
  if (typeof status === 'number' && status >= 500 && status <= 599) return true;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /timeout|ECONNRESET|ETIMEDOUT|ENOTFOUND|network|503|502|504/i.test(msg);
}

function parseRetryDelayMs(err: unknown): number {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const match = msg.match(/"retryDelay"\s*:\s*"(\d+)s"/i) ?? msg.match(/retry in\s+(\d+)h(\d+)m/i);
  if (match) {
    if (match.length === 2) {
      const secs = Number(match[1]);
      if (Number.isFinite(secs) && secs > 0) {
        return Math.min(secs * 1000, 3 * 60 * 60 * 1000);
      }
    } else if (match.length === 3) {
      const hours = Number(match[1]);
      const mins = Number(match[2]);
      if (Number.isFinite(hours) && Number.isFinite(mins)) {
        return Math.min((hours * 3600 + mins * 60) * 1000, 3 * 60 * 60 * 1000);
      }
    }
  }
  return 15 * 60 * 1000;
}

function buildSanskritAwarePrompt(req: TtsSynthesizeRequest): { spokenText: string; style: string } {
  const timbre =
    req.voiceName === 'Zephyr'
      ? 'bright, warm, clear native Indian female Sanskrit scholar (अध्यापिका)'
      : 'warm, calm, resonant native Indian female Sanskrit scholar (अध्यापिका)';

  if (req.kind === 'companion-correct') {
    return {
      spokenText: 'उत्तमम्!',
      style: `Joyful, enthusiastic ${timbre} celebrating a child in authentic Indian Sanskrit. Pronounce "उत्तमम्" crisply with geminate double त्त, short clear vowels, and a complete closed bilabial final म् (ut-ta-mam)—warm, cheerful, and authentically Sanskrit, never an English accent.`,
    };
  }

  if (req.kind === 'companion-wrong') {
    return {
      spokenText: 'Uh-un! ... Na, na, na, na!',
      style:
        req.voiceName === 'Zephyr'
          ? 'Crystal-clear studio recording of a playful, warm, gentle, friendly female voice softly teasing a child to try again—with a clear natural pause after Uh-un and a bouncy lighthearted rhythm on Na, na, na, na. Encouraging and kind, never stern, robotic, or scary.'
          : 'Crystal-clear studio recording of a warm, pleasant, playful lower-register female voice encouraging a child to try again—with a clear natural pause after Uh-un and a gentle, rhythmic, friendly cadence on Na, na, na, na. Never harsh or metallic.',
    };
  }

  if (req.languageCode === 'sa') {
    const exactDevanagari = normalizeSourceText(req.sourceText);
    const hasVedicAccents = /[\u0951\u0952\u1CDA]/.test(exactDevanagari);
    const vedicDirective = hasVedicAccents
      ? ' Respect the explicit Vedic accent marks (उदात्त/अनुदात्त/स्वरित) present in the text naturally.'
      : '';

    if (req.kind === 'sutra') {
      return {
        spokenText: exactDevanagari,
        style: `Authentic, unhurried Pāṇini Sūtra recitation by a ${timbre}. ${SANSKRIT_PHONETIC_CORE} Deliver the complete Sūtra smoothly as one cohesive traditional Sanskrit aphorism with crisp Sandhi, clear word boundaries, calm steady tempo, and zero singing or chanting.${vedicDirective}`,
      };
    }

    if (req.kind === 'shloka' || req.kind === 'subhashita') {
      return {
        spokenText: exactDevanagari,
        style: `Authentic Classical Sanskrit ${req.kind === 'shloka' ? 'Śloka' : 'Subhāṣita'} recitation by a ${timbre}. ${SANSKRIT_PHONETIC_CORE} Maintain dignified, natural Sanskrit prose-verse rhythm with a gentle breath pause at single danda (।) and a calm full pause at double danda (॥). Spoken clearly and naturally—do NOT invent singing, melody, or musical chanting.${vedicDirective}`,
      };
    }

    if (req.kind === 'sentence') {
      return {
        spokenText: exactDevanagari,
        style: `Authentic Classical Sanskrit sentence spoken clearly by a ${timbre}. ${SANSKRIT_PHONETIC_CORE} Speak at a calm, unhurried teaching pace with natural word boundaries, smooth Sandhi, and clear pauses at punctuation.${vedicDirective}`,
      };
    }

    return {
      spokenText: exactDevanagari,
      style: `Authentic Classical Sanskrit vocabulary pronunciation by a ${timbre} teaching children. ${SANSKRIT_PHONETIC_CORE} Pronounce the word unhurriedly, clearly, and naturally with zero robotic artifacts and zero singing.${vedicDirective}`,
    };
  }

  if (req.languageCode === 'kn') {
    return {
      spokenText: normalizeSourceText(req.sourceText),
      style:
        'Warm, crystal-clear native Indian female Kannada speaker speaking gently and naturally to children. Use authentic Kannada phonetics and natural cadence.',
    };
  }

  if (req.languageCode === 'hi') {
    return {
      spokenText: normalizeSourceText(req.sourceText),
      style:
        'Warm, crystal-clear native Indian female Hindi speaker speaking gently and naturally to children. Use authentic Indian Hindi pronunciation and natural cadence.',
    };
  }

  return {
    spokenText: req.sourceText.trim(),
    style:
      req.voiceName === 'Zephyr'
        ? 'Crystal-clear, bright, warm, friendly female narrator speaking clearly to children.'
        : 'Crystal-clear, warm, pleasant lower-register female narrator speaking clearly to children.',
  };
}

/**
 * Gemini Free-Tier TTS Adapter.
 * Strictly respects a ₹0 budget: uses only the configured GEMINI_API_KEY, enforces conservative
 * local daily/monthly request & character caps, tracks provider-reported RetryInfo cooldowns,
 * and uses verified Sanskrit locale `sa-IN` (never substituting an English voice for Sanskrit).
 */
export class GeminiFreeTierTtsAdapter implements TtsProviderAdapter {
  readonly id = 'gemini-free-tier' as const;
  readonly displayName = 'Gemini Free-Tier TTS (sa-IN Verified)';
  readonly isStrictlyFreeTier = true as const;
  readonly supportsSanskrit = true;
  readonly supportedLanguages = ['sa', 'en', 'kn', 'hi'] as const;

  private lastSeenApiKey = '';
  private modelCooldownUntil: Record<GeminiTtsModelName, number> = {
    'gemini-3.8-flash-tts': 0,
    'gemini-3.8-flash-lite-tts': 0,
  };
  private rejectedLocales = new Set<string>();
  private verifiedSanskritLocale: string | null = 'sa-IN';

  private getApiKey(): string {
    return process.env.GEMINI_API_KEY?.trim() ?? '';
  }

  private syncApiKey(): string {
    const key = this.getApiKey();
    if (key !== this.lastSeenApiKey) {
      this.lastSeenApiKey = key;
      this.modelCooldownUntil['gemini-3.8-flash-tts'] = 0;
      this.modelCooldownUntil['gemini-3.8-flash-lite-tts'] = 0;
    }
    return key;
  }

  isConfigured(): boolean {
    return this.getApiKey().length > 0;
  }

  private getCooldownRemainingSec(): number {
    const now = Date.now();
    const minUntil = Math.min(
      this.modelCooldownUntil['gemini-3.8-flash-tts'],
      this.modelCooldownUntil['gemini-3.8-flash-lite-tts'],
    );
    if (minUntil <= now) return 0;
    return Math.max(1, Math.ceil((minUntil - now) / 1000));
  }

  getQuotaStatus(settings: AudioBudgetSettings, usage: MonthlyUsageRecord): ProviderQuotaStatus {
    const configured = this.isConfigured();
    const todayKey = getTodayKey();
    const dailyUsed = usage.byDate[todayKey]?.requests ?? 0;
    const cooldownRemainingSec = this.getCooldownRemainingSec();
    const cooldownActive = cooldownRemainingSec > 0;

    const dailyRemaining = Math.max(0, settings.conservativeDailyRequestCap - dailyUsed);
    const monthlyRemaining = Math.max(0, settings.conservativeMonthlyRequestCap - usage.totalRequests);
    const charsRemaining = Math.max(0, settings.conservativeMonthlyCharCap - usage.totalCharacters);
    const remainingRequestsEstimate = Math.min(dailyRemaining, monthlyRemaining);

    const canGenerateNow =
      configured &&
      !cooldownActive &&
      remainingRequestsEstimate > 0 &&
      charsRemaining > 0;

    let statusMessage = 'Free-tier generation ready within conservative ₹0 budget limits.';
    if (!configured) {
      statusMessage = 'No free TTS API key configured — pre-generated & uploaded audio only.';
    } else if (cooldownActive) {
      const mins = Math.ceil(cooldownRemainingSec / 60);
      statusMessage = `Provider free-tier quota cooldown active (~${mins} min remaining). Missing items will queue safely at ₹0.`;
    } else if (dailyRemaining <= 0) {
      statusMessage = `Conservative daily free-request guardrail reached (${dailyUsed}/${settings.conservativeDailyRequestCap}).`;
    } else if (monthlyRemaining <= 0 || charsRemaining <= 0) {
      statusMessage = 'Conservative monthly free-tier guardrail reached. Upload audio manually or adjust guardrail after verifying free terms.';
    }

    return {
      providerId: this.id,
      providerName: this.displayName,
      isStrictlyFreeTier: true,
      monthlySpendingLimitInr: 0,
      configured,
      sanskritSupported: true,
      sanskritLocaleVerified: !this.rejectedLocales.has('sa-IN'),
      verifiedLocale: this.verifiedSanskritLocale,
      quotaSource: cooldownActive ? 'provider-reported' : 'conservative-local-guardrail',
      remainingRequestsEstimate: configured ? remainingRequestsEstimate : 0,
      dailyLimitGuardrail: settings.conservativeDailyRequestCap,
      dailyUsed,
      monthlyLimitGuardrail: settings.conservativeMonthlyRequestCap,
      monthlyUsed: usage.totalRequests,
      monthlyCharsUsed: usage.totalCharacters,
      monthlyCharCap: settings.conservativeMonthlyCharCap,
      cooldownActive,
      cooldownRemainingSec,
      canGenerateNow,
      statusMessage,
    };
  }

  async synthesize(
    req: TtsSynthesizeRequest,
    settings: AudioBudgetSettings,
    usage: MonthlyUsageRecord,
  ): Promise<TtsSynthesizeOutcome> {
    const apiKey = this.syncApiKey();
    if (!apiKey) {
      return {
        ok: false,
        retryable: false,
        code: 'PROVIDER_NOT_CONFIGURED',
        message: 'No free TTS API credential is configured on the server.',
      };
    }

    const quota = this.getQuotaStatus(settings, usage);
    if (!quota.canGenerateNow) {
      return {
        ok: false,
        retryable: false,
        code: 'QUOTA_EXHAUSTED',
        message: quota.statusMessage,
        retryAfterSec: quota.cooldownActive ? quota.cooldownRemainingSec : undefined,
      };
    }

    // For Sanskrit, strictly require `sa-IN` (never fall back to an English voice for Sanskrit!)
    const candidateLocales: (string | undefined)[] =
      req.languageCode === 'sa'
        ? this.rejectedLocales.has('sa-IN')
          ? []
          : ['sa-IN']
        : req.languageCode === 'kn'
          ? ['kn-IN', undefined]
          : req.languageCode === 'hi'
            ? ['hi-IN', undefined]
            : ['en-US', undefined];

    if (candidateLocales.length === 0) {
      return {
        ok: false,
        retryable: false,
        code: 'UNSUPPORTED_LANGUAGE',
        message: 'Sanskrit locale sa-IN is not accepted by this provider; refusing English/Hindi substitution.',
      };
    }

    const ai = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const now = Date.now();
    const modelOrder: GeminiTtsModelName[] = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
    const availableModels = modelOrder.filter((m) => this.modelCooldownUntil[m] <= now);
    if (availableModels.length === 0) {
      return {
        ok: false,
        retryable: false,
        code: 'QUOTA_EXHAUSTED',
        message: 'Provider free-tier quota cooldown is active.',
        retryAfterSec: this.getCooldownRemainingSec(),
      };
    }

    const { spokenText, style } = buildSanskritAwarePrompt(req);
    let lastError: TtsSynthesizeOutcome = {
      ok: false,
      retryable: true,
      code: 'SYNTHESIS_FAILED',
      message: 'Temporary free TTS generation error.',
    };

    for (const model of availableModels) {
      for (const locale of candidateLocales) {
        try {
          const response = await ai.models.generateContent({
            model,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: spokenText,
                    speechMetadata: { style },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                ...(locale ? { languageCode: locale } : {}),
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: req.voiceName },
                },
              },
            },
          });

          const audioPart = response.candidates?.[0]?.content?.parts?.find((part) =>
            Boolean(part.inlineData?.data),
          );
          const base64Audio = audioPart?.inlineData?.data;
          if (!base64Audio) {
            throw new Error(`Model ${model} returned an empty audio payload.`);
          }

          const rawBuf = Buffer.from(base64Audio, 'base64');
          const wavBuf =
            rawBuf.length >= 44 && rawBuf.subarray(0, 4).toString('ascii') === 'RIFF'
              ? rawBuf
              : wrapPcm24kMonoToWav(rawBuf);

          if (wavBuf.length < 1000) {
            throw new Error('Generated audio clip was unexpectedly short or empty.');
          }

          if (req.languageCode === 'sa' && locale === 'sa-IN') {
            this.verifiedSanskritLocale = 'sa-IN';
          }

          return {
            ok: true,
            audioBuffer: wavBuf,
            format: 'wav',
            providerName: this.displayName,
            resolvedLocale: locale ?? 'auto',
            modelUsed: model,
          };
        } catch (err: unknown) {
          if (locale && isUnsupportedLocaleError(err)) {
            this.rejectedLocales.add(locale);
            if (req.languageCode === 'sa') {
              this.verifiedSanskritLocale = null;
              return {
                ok: false,
                retryable: false,
                code: 'UNSUPPORTED_LANGUAGE',
                message: `Provider rejected Sanskrit locale "${locale}". Refusing English/Hindi fallback.`,
              };
            }
            continue;
          }

          if (isQuotaError(err)) {
            const delayMs = parseRetryDelayMs(err);
            this.modelCooldownUntil[model] = Date.now() + delayMs;
            lastError = {
              ok: false,
              retryable: false,
              code: 'QUOTA_EXHAUSTED',
              message: `Free-tier quota reached on ${model}. Queued safely at ₹0.`,
              retryAfterSec: Math.max(1, Math.ceil(delayMs / 1000)),
            };
            break;
          }

          lastError = {
            ok: false,
            retryable: isTransientError(err),
            code: 'SYNTHESIS_FAILED',
            message: err instanceof Error ? err.message : 'TTS generation failed.',
          };
          break;
        }
      }
    }

    return lastError;
  }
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
  readonly supportedLanguages = ['sa', 'en', 'kn', 'hi'] as const;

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
      verifiedLocale: 'sa-IN (human/pre-generated)',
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
        'Manual pre-generated mode active: zero external API calls. Missing clips are queued for administrator upload.',
    };
  }

  async synthesize(): Promise<TtsSynthesizeOutcome> {
    return {
      ok: false,
      retryable: false,
      code: 'NO_FREE_PROVIDER',
      message: 'Manual-only mode active; upload pre-generated MP3/WAV audio in the Admin Dashboard.',
    };
  }
}

function wrapPcm24kMonoToWav(rawBuf: Buffer): Buffer {
  const header = Buffer.alloc(44);
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + rawBuf.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(rawBuf.length, 40);
  return Buffer.concat([header, rawBuf]);
}

const geminiAdapter = new GeminiFreeTierTtsAdapter();
const manualAdapter = new ManualPreGeneratedOnlyAdapter();

export function getTtsProviderAdapter(id: 'gemini-free-tier' | 'manual-only'): TtsProviderAdapter {
  return id === 'manual-only' ? manualAdapter : geminiAdapter;
}

export function listTtsProviderAdapters(): TtsProviderAdapter[] {
  return [geminiAdapter, manualAdapter];
}
