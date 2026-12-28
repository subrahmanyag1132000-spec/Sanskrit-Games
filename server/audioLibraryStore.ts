import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { safeMkdirSync } from './safeFs.ts';
import type {
  AudioAssetRecord,
  AudioBudgetSettings,
  AudioContentType,
  AudioEmotionProfile,
  AudioFileFormat,
  AudioNotificationEventType,
  AudioNotificationRecord,
  AudioPriority,
  AudioVersionSnapshot,
  BatchGenerationStatus,
  BulkQueueState,
  LibraryVerificationReport,
  MonthlyUsageRecord,
  ProviderQuotaStatus,
  SectionAudioSummary,
  SpeechLanguage,
  StudioVoiceName,
  TtsKind,
  TtsProviderId,
  VexylVoiceStyle,
} from './audioTypes.ts';
import {
  computeContentHash,
  computeStableCacheKey,
  detectAudioFormatFromMagicBytes,
  getMimeForFormat,
  getPronunciationProfile,
  normalizeEmotionProfile,
  normalizeSourceText,
  resolveDefaultEmotionForContent,
  SEED_AUDIO_SPECS,
} from './audioTypes.ts';
import { getTtsProviderAdapter } from './ttsProviderAdapter.ts';
import {
  APPROVED_VOICE_CONFIG,
  AUDIO_STORAGE_FOLDERS,
  SHABDAFUN_AUDIO_BUCKETS,
  SHABDAFUN_AUDIO_ROOT,
  SHABDAFUN_AUDIO_URL_PREFIX,
  computeVersionedAssetKey,
  enforceApprovedVoiceId,
  resolveAudioStorageFolder,
  resolveLocaleForLanguage,
  resolveShabdafunAudioBucket,
  type AudioStorageFolder,
  type ShabdafunAudioBucket,
} from './approvedVoiceConfig.ts';
import { createSeedAbhyasaExercises } from '../shared/abhyasaSeedData.ts';
import type { AbhyasaExercise } from '../shared/abhyasaTypes.ts';
import type { DevGameConfig, DevSanskritContentItem } from '../shared/developerTypes.ts';
import { ALL_FROG_FEEDBACK_EXPRESSIONS } from '../shared/frogFeedbackEngine.ts';
import {
  buildCompleteShabdaFunAudioInventory,
  classifyAudioContentType,
  isPrimarilySanskrit,
} from './contentAudioInventory.ts';
import {
  createZipArchive,
  parseWavHeader,
  type ZipArchiveResult,
  type ZipInputEntry,
} from './wavAndZipUtils.ts';
import {
  evaluateStoredSanskritLibrary,
  type PronunciationQualityReport,
} from './pronunciationQualityEvaluator.ts';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB strict cap
const MAX_TRANSIENT_RETRIES = 2;
const LEARNER_IP_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const LEARNER_IP_MAX_NEW_GENS_PER_HOUR_SELF_HOSTED = 120; // Generous hourly cap for self-hosted VEXYL_TTS

function parseProviderId(value: unknown): TtsProviderId | null {
  if (value === 'vexyl-tts' || value === 'manual-only') {
    return value;
  }
  return null;
}

function isGoogleGeneratedAsset(asset: Pick<AudioAssetRecord, 'providerId' | 'providerName' | 'modelId' | 'voiceName' | 'fileLocation'>): boolean {
  // Genuine VEXYL recordings (ai4bharat/indic-parler-tts) are never Google even if a legacy migration wrote a stale providerName
  if (asset.providerId === 'vexyl-tts' && asset.modelId === 'ai4bharat/indic-parler-tts') {
    return false;
  }
  if (asset.providerId === 'gemini-free-tier') return true;
  if (asset.voiceName === 'Kore' || asset.voiceName === 'Zephyr') return true;
  if (asset.modelId && /gemini/i.test(asset.modelId)) return true;
  if (asset.providerName && /gemini|google/i.test(asset.providerName)) return true;
  if (
    asset.fileLocation &&
    /(companion-correct-kore|companion-wrong-kore)\.wav$/i.test(asset.fileLocation)
  ) {
    return true;
  }
  if (
    asset.fileLocation &&
    /^(public\/audio|audio-library\/files)\/.*p1-instr-namaste-v1\.wav$/i.test(asset.fileLocation)
  ) {
    return true;
  }
  return false;
}

function stripEndPunctuation(text: string): string {
  return text.replace(/[।॥!?.,]+$/g, '').trim();
}

function parseVexylVoiceStyle(value: unknown): VexylVoiceStyle | null {
  if (value === 'default' || value === 'warm' || value === 'formal') {
    return value;
  }
  return null;
}

export type ResolvePlaybackResult =
  | {
      ok: true;
      asset: AudioAssetRecord;
      audioBuffer: Buffer;
      mimeType: string;
      source: 'approved-library' | 'cached-pending-review' | 'generated-free-tier';
      resolvedLocale: string;
    }
  | {
      ok: false;
      asset: AudioAssetRecord;
      code: 'PENDING_FREE_QUOTA' | 'PENDING_ADMIN_APPROVAL' | 'GENERATION_FAILED';
      message: string;
      retryAfterSec?: number;
    };

function getMonthKey(date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

function getDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function sanitizeAssetId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
}

export class AudioLibraryStore {
  readonly libraryDir: string;
  readonly filesDir: string;
  readonly quarantineDir: string;
  readonly googleMigrationBackupDir: string;
  readonly replacedAudioBackupDir: string;
  readonly publicAudioDir: string;
  readonly publicShabdafunAudioDir: string;
  readonly publicManifestPath: string;
  readonly exportZipPath: string;
  readonly legacyTtsCacheDir: string;

  private readonly catalogPath: string;
  private readonly usagePath: string;
  private readonly settingsPath: string;
  private readonly bulkQueuePath: string;
  private readonly notificationsPath: string;
  private readonly googleMigrationManifestPath: string;
  private readonly pronunciationQualityReportPath: string;

  private assets: AudioAssetRecord[] = [];
  private usage: MonthlyUsageRecord;
  private settings: AudioBudgetSettings;
  private bulkQueue: BulkQueueState;
  private notifications: AudioNotificationRecord[] = [];
  private lastPronunciationReport: PronunciationQualityReport | null = null;
  private pendingAutoResumeAfterRestart = false;
  private consecutiveBulkFailures = 0;
  private bulkWorkerRunning = false;
  private bulkPauseRequested = false;
  private lastZipResult: ZipArchiveResult | null = null;

  // Startup migration & reconciliation audit summary
  private storageAudit = {
    preservedPreGenerated: 0,
    migratedKoreFiles: 0,
    quarantinedZephyrFiles: 0,
    reconciledMissingLinks: 0,
    replacedGoogleRecordings: 0,
    removedGoogleFiles: 0,
    migratedGoogleMetadataRows: 0,
    replacedGoogleAssetIds: [] as string[],
    lastReconciledAt: '',
  };

  // In-memory decoded/raw file LRU cache for fast repeat playback
  private memoryFileCache = new Map<string, Buffer>();
  private readonly maxMemoryEntries = 260;

  // O(1) lookup indexes (rebuilt whenever catalog changes)
  private assetById = new Map<string, AudioAssetRecord>();
  private assetByCacheKey = new Map<string, AudioAssetRecord>();
  private playableByLangNormText = new Map<string, AudioAssetRecord>();

  // Pre-serialized public audio manifest + ETag cache (invalidated on catalog/settings mutations)
  private cachedPublicManifest: {
    data: ReturnType<AudioLibraryStore['buildPublicAudioManifest']>;
    json: string;
    etag: string;
  } | null = null;

  // Deferred async analytics flush so playback hot paths NEVER block the event loop with 6MB disk writes
  private analyticsFlushTimer: ReturnType<typeof setTimeout> | null = null;
  private analyticsCatalogDirty = false;
  private analyticsUsageDirty = false;

  // Controlled sequential queue (concurrency = 1) + request deduplication
  private inFlightByCacheKey = new Map<string, Promise<ResolvePlaybackResult>>();
  private queueTail: Promise<void> = Promise.resolve();
  private activeQueueCount = 0;

  // Per-IP learner on-demand generation limiter
  private learnerIpGenWindow = new Map<string, { count: number; resetAt: number }>();

  // Controlled developer batch generation manager (sequential, resumable, error-tracked)
  private batchStatus: BatchGenerationStatus = {
    running: false,
    stopRequested: false,
    mode: 'idle',
    startedAt: null,
    finishedAt: null,
    totalPlanned: 0,
    completed: 0,
    succeeded: 0,
    failed: 0,
    skipped: 0,
    currentAssetId: null,
    currentSourceText: null,
    errors: [],
  };

  constructor(rootDir: string) {
    this.libraryDir = path.resolve(rootDir, 'audio-library');
    this.filesDir = path.resolve(this.libraryDir, 'files');
    this.quarantineDir = path.resolve(this.libraryDir, 'quarantine-zephyr');
    this.googleMigrationBackupDir = path.resolve(this.libraryDir, 'migration-backup-google-tts');
    this.replacedAudioBackupDir = path.resolve(this.libraryDir, 'replaced-audio-backup');
    this.publicAudioDir = path.resolve(rootDir, 'public', 'audio');
    this.publicShabdafunAudioDir = path.resolve(rootDir, 'public', 'shabdafun-audio');
    this.publicManifestPath = path.join(this.publicShabdafunAudioDir, 'manifest', 'audio-manifest.json');
    this.exportZipPath = path.join(this.libraryDir, 'exports', 'shabdafun-audio-library.zip');
    this.legacyTtsCacheDir = path.resolve(rootDir, '.tts-cache');

    this.catalogPath = path.join(this.libraryDir, 'catalog.json');
    this.usagePath = path.join(this.libraryDir, 'usage.json');
    this.settingsPath = path.join(this.libraryDir, 'settings.json');
    this.bulkQueuePath = path.join(this.libraryDir, 'bulk-queue.json');
    this.notificationsPath = path.join(this.libraryDir, 'notifications.json');
    this.googleMigrationManifestPath = path.join(this.googleMigrationBackupDir, 'migration-manifest.json');
    this.pronunciationQualityReportPath = path.join(this.libraryDir, 'pronunciation-quality-report.json');

    safeMkdirSync(this.filesDir);
    safeMkdirSync(path.dirname(this.exportZipPath));
    this.ensureOrganizedPublicAudioFolders();

    this.settings = this.loadSettings();
    this.usage = this.loadUsage();
    this.assets = this.loadCatalog();
    this.notifications = this.loadNotifications();
    this.bulkQueue = this.loadBulkQueue();
    this.seedInitialCatalog();
    this.reconcileAndMigrateStorage();
    this.rebuildIndexes();
    // Defer heavy 6 MB catalog/manifest disk flush off the critical startup path
    setTimeout(() => {
      try {
        this.persistCatalog();
        this.persistUsage();
        this.persistSettings();
      } catch {
        // Non-fatal in read-only env
      }
    }, 500).unref();
  }

  private ensureOrganizedPublicAudioFolders(): void {
    safeMkdirSync(this.publicAudioDir);
    for (const folder of AUDIO_STORAGE_FOLDERS) {
      safeMkdirSync(path.join(this.publicAudioDir, folder));
    }
    safeMkdirSync(this.publicShabdafunAudioDir);
    for (const bucket of SHABDAFUN_AUDIO_BUCKETS) {
      safeMkdirSync(path.join(this.publicShabdafunAudioDir, bucket));
    }
  }

  private defaultSettings(): AudioBudgetSettings {
    return {
      monthlySpendingLimitInr: 0,
      activeProviderId: 'vexyl-tts',
      vexylVoiceStyle: 'formal', // Aryan speaker voice (sa-IN)
      allowLearnerOnDemandFreeGeneration: false,
      conservativeDailyRequestCap: 18, // Conservative free-tier cap when Gemini rollback is selected
      conservativeMonthlyRequestCap: 300,
      conservativeMonthlyCharCap: 15000,
      requireAdminApprovalForGeneratedPlayback: false,
      updatedAt: new Date().toISOString(),
    };
  }

  private defaultUsage(monthKey = getMonthKey()): MonthlyUsageRecord {
    return {
      monthKey,
      totalRequests: 0,
      totalCharacters: 0,
      successfulGenerations: 0,
      failedGenerations: 0,
      cacheHits: 0,
      estimatedSpendInr: 0,
      byDate: {},
    };
  }

  private loadSettings(): AudioBudgetSettings {
    try {
      if (fs.existsSync(this.settingsPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.settingsPath, 'utf8')) as Partial<AudioBudgetSettings>;
        const defaults = this.defaultSettings();
        return {
          monthlySpendingLimitInr: 0, // Strictly hard-locked to ₹0
          activeProviderId: parseProviderId(parsed.activeProviderId) ?? defaults.activeProviderId,
          vexylVoiceStyle: parseVexylVoiceStyle(parsed.vexylVoiceStyle) ?? defaults.vexylVoiceStyle,
          allowLearnerOnDemandFreeGeneration: false, // Hard-locked: learner clicks NEVER trigger live TTS
          conservativeDailyRequestCap:
            typeof parsed.conservativeDailyRequestCap === 'number' &&
            parsed.conservativeDailyRequestCap >= 0 &&
            parsed.conservativeDailyRequestCap <= 100
              ? Math.floor(parsed.conservativeDailyRequestCap)
              : defaults.conservativeDailyRequestCap,
          conservativeMonthlyRequestCap:
            typeof parsed.conservativeMonthlyRequestCap === 'number' &&
            parsed.conservativeMonthlyRequestCap >= 0 &&
            parsed.conservativeMonthlyRequestCap <= 2000
              ? Math.floor(parsed.conservativeMonthlyRequestCap)
              : defaults.conservativeMonthlyRequestCap,
          conservativeMonthlyCharCap:
            typeof parsed.conservativeMonthlyCharCap === 'number' &&
            parsed.conservativeMonthlyCharCap >= 0 &&
            parsed.conservativeMonthlyCharCap <= 100000
              ? Math.floor(parsed.conservativeMonthlyCharCap)
              : defaults.conservativeMonthlyCharCap,
          requireAdminApprovalForGeneratedPlayback:
            typeof parsed.requireAdminApprovalForGeneratedPlayback === 'boolean'
              ? parsed.requireAdminApprovalForGeneratedPlayback
              : defaults.requireAdminApprovalForGeneratedPlayback,
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : defaults.updatedAt,
        };
      }
    } catch {
      // Fallback to defaults
    }
    return this.defaultSettings();
  }

  private loadUsage(): MonthlyUsageRecord {
    const currentMonth = getMonthKey();
    try {
      if (fs.existsSync(this.usagePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.usagePath, 'utf8')) as Partial<MonthlyUsageRecord>;
        if (parsed.monthKey === currentMonth) {
          return {
            monthKey: currentMonth,
            totalRequests: Number(parsed.totalRequests) || 0,
            totalCharacters: Number(parsed.totalCharacters) || 0,
            successfulGenerations: Number(parsed.successfulGenerations) || 0,
            failedGenerations: Number(parsed.failedGenerations) || 0,
            cacheHits: Number(parsed.cacheHits) || 0,
            estimatedSpendInr: 0,
            byDate: parsed.byDate && typeof parsed.byDate === 'object' ? parsed.byDate : {},
          };
        }
      }
    } catch {
      // Fallback to fresh month ledger
    }
    return this.defaultUsage(currentMonth);
  }

  private ensureUsageCurrentMonth(): void {
    const currentMonth = getMonthKey();
    if (this.usage.monthKey !== currentMonth) {
      this.usage = this.defaultUsage(currentMonth);
      this.persistUsage();
    }
  }

  private loadCatalog(): AudioAssetRecord[] {
    try {
      if (fs.existsSync(this.catalogPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.catalogPath, 'utf8'));
        if (Array.isArray(parsed)) {
          return parsed as AudioAssetRecord[];
        }
      }
    } catch {
      // Start fresh if corrupted
    }
    return [];
  }

  private defaultBulkQueue(): BulkQueueState {
    return {
      status: 'idle',
      mode: 'manual',
      scope: 'missing-sanskrit',
      concurrency: 1,
      onlySanskrit: true,
      sectionFilter: null,
      activeSection: null,
      sectionOrder: [],
      completedSections: [],
      pausedSections: [],
      retryCounts: {},
      autoResumeOnRestart: true,
      wasResumedAfterRestart: false,
      contentTypeFilter: null,
      queueAssetIds: [],
      cursorIndex: 0,
      totalQueued: 0,
      completedIds: [],
      skippedIds: [],
      failedItems: [],
      currentAssetIds: [],
      currentSourceTexts: [],
      startedAt: null,
      updatedAt: null,
      finishedAt: null,
    };
  }

  private loadNotifications(): AudioNotificationRecord[] {
    try {
      if (fs.existsSync(this.notificationsPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.notificationsPath, 'utf8'));
        if (Array.isArray(parsed)) {
          return parsed.slice(0, 150) as AudioNotificationRecord[];
        }
      }
    } catch {
      // Ignore corrupt notification log
    }
    return [];
  }

  private persistNotifications(): void {
    try {
      fs.mkdirSync(this.libraryDir, { recursive: true });
      const tmpPath = `${this.notificationsPath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.notifications.slice(0, 150), null, 2), 'utf8');
      fs.renameSync(tmpPath, this.notificationsPath);
    } catch {
      // Ignore write issues in read-only env
    }
  }

  emitNotification(params: {
    eventType: AudioNotificationEventType;
    title: string;
    message: string;
    sectionName?: string | null;
    completionPct?: number;
    status?: AudioNotificationRecord['status'];
  }): AudioNotificationRecord {
    const completionPct =
      typeof params.completionPct === 'number' && Number.isFinite(params.completionPct)
        ? Math.max(0, Math.min(100, Number(params.completionPct.toFixed(1))))
        : this.computeOverallSanskritCompletionPct();
    const record: AudioNotificationRecord = {
      id: `notif-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      eventType: params.eventType,
      title: params.title,
      message: params.message,
      sectionName: params.sectionName ?? null,
      completionPct,
      timestamp: new Date().toISOString(),
      status: params.status ?? 'info',
      read: false,
    };
    this.notifications.unshift(record);
    if (this.notifications.length > 150) {
      this.notifications = this.notifications.slice(0, 150);
    }
    this.persistNotifications();
    return record;
  }

  listNotifications(limit = 60): AudioNotificationRecord[] {
    return this.notifications.slice(0, Math.max(1, Math.min(150, limit)));
  }

  getUnreadNotificationCount(): number {
    return this.notifications.filter((n) => !n.read).length;
  }

  markNotificationsRead(id?: string): { unreadCount: number } {
    for (const n of this.notifications) {
      if (!id || n.id === id) {
        n.read = true;
      }
    }
    this.persistNotifications();
    return { unreadCount: this.getUnreadNotificationCount() };
  }

  clearNotifications(): void {
    this.notifications = [];
    this.persistNotifications();
  }

  private computeOverallSanskritCompletionPct(): number {
    let total = 0;
    let valid = 0;
    for (const a of this.assets) {
      if (a.languageCode === 'sa' && a.kind !== 'sfx') {
        total += 1;
        if (a.fileLocation && !a.needsRegeneration && a.approvalStatus !== 'rejected' && a.approvalStatus !== 'outdated' && !isGoogleGeneratedAsset(a)) {
          valid += 1;
        }
      }
    }
    return total > 0 ? Number(((valid / total) * 100).toFixed(1)) : 0;
  }

  private loadBulkQueue(): BulkQueueState {
    try {
      if (fs.existsSync(this.bulkQueuePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.bulkQueuePath, 'utf8')) as Partial<BulkQueueState>;
        const defaults = this.defaultBulkQueue();
        const queueAssetIds = Array.isArray(parsed.queueAssetIds)
          ? parsed.queueAssetIds.filter((id): id is string => typeof id === 'string')
          : [];
        const cursorIndex =
          typeof parsed.cursorIndex === 'number' && Number.isFinite(parsed.cursorIndex)
            ? Math.max(0, Math.min(queueAssetIds.length, Math.floor(parsed.cursorIndex)))
            : 0;
        const rawStatus = parsed.status;
        const autoResume = parsed.autoResumeOnRestart !== false;
        const hasRemainingInQueue = cursorIndex < queueAssetIds.length;
        const sectionOrder = Array.isArray(parsed.sectionOrder)
          ? parsed.sectionOrder.filter((s): s is string => typeof s === 'string')
          : [];
        const completedSections = Array.isArray(parsed.completedSections)
          ? parsed.completedSections.filter((s): s is string => typeof s === 'string')
          : [];
        const hasRemainingSections =
          parsed.mode === 'all-sections' &&
          sectionOrder.some((s) => !completedSections.includes(s));

        if (rawStatus === 'running' && autoResume && (hasRemainingInQueue || hasRemainingSections)) {
          this.pendingAutoResumeAfterRestart = true;
        }

        const recoveredStatus: BulkQueueState['status'] =
          rawStatus === 'running'
            ? hasRemainingInQueue || hasRemainingSections
              ? 'paused'
              : 'completed'
            : rawStatus === 'paused' || rawStatus === 'completed' || rawStatus === 'idle'
              ? rawStatus
              : defaults.status;
        return {
          ...defaults,
          status: recoveredStatus,
          mode:
            parsed.mode === 'single-section' ||
            parsed.mode === 'all-sections' ||
            parsed.mode === 'auto-sync' ||
            parsed.mode === 'selected' ||
            parsed.mode === 'manual'
              ? parsed.mode
              : defaults.mode,
          scope:
            parsed.scope === 'all-sanskrit' ||
            parsed.scope === 'missing-sanskrit' ||
            parsed.scope === 'failed' ||
            parsed.scope === 'feedback' ||
            parsed.scope === 'sample' ||
            parsed.scope === 'section' ||
            parsed.scope === 'selected' ||
            parsed.scope === 'auto-sync'
              ? parsed.scope
              : defaults.scope,
          concurrency: parsed.concurrency === 2 ? 2 : 1,
          onlySanskrit: typeof parsed.onlySanskrit === 'boolean' ? parsed.onlySanskrit : true,
          sectionFilter: typeof parsed.sectionFilter === 'string' ? parsed.sectionFilter : null,
          activeSection: typeof parsed.activeSection === 'string' ? parsed.activeSection : null,
          sectionOrder,
          completedSections,
          pausedSections: Array.isArray(parsed.pausedSections)
            ? parsed.pausedSections.filter((s): s is string => typeof s === 'string')
            : [],
          retryCounts:
            parsed.retryCounts && typeof parsed.retryCounts === 'object'
              ? (parsed.retryCounts as Record<string, number>)
              : {},
          autoResumeOnRestart: autoResume,
          wasResumedAfterRestart: Boolean(parsed.wasResumedAfterRestart),
          contentTypeFilter: typeof parsed.contentTypeFilter === 'string'
            ? (parsed.contentTypeFilter as AudioContentType)
            : null,
          queueAssetIds,
          cursorIndex,
          totalQueued: queueAssetIds.length,
          completedIds: Array.isArray(parsed.completedIds)
            ? parsed.completedIds.filter((id): id is string => typeof id === 'string')
            : [],
          skippedIds: Array.isArray(parsed.skippedIds)
            ? parsed.skippedIds.filter((id): id is string => typeof id === 'string')
            : [],
          failedItems: Array.isArray(parsed.failedItems) ? parsed.failedItems.slice(0, 200) : [],
          currentAssetIds: [],
          currentSourceTexts: [],
          startedAt: typeof parsed.startedAt === 'string' ? parsed.startedAt : null,
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
          finishedAt: typeof parsed.finishedAt === 'string' ? parsed.finishedAt : null,
        };
      }
    } catch {
      // Fallback to clean idle queue
    }
    return this.defaultBulkQueue();
  }

  private persistBulkQueue(): void {
    try {
      fs.mkdirSync(this.libraryDir, { recursive: true });
      const tmpPath = `${this.bulkQueuePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.bulkQueue, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.bulkQueuePath);
    } catch {
      // Ignore write issues in read-only env
    }
  }

  private invalidateManifestCache(): void {
    this.cachedPublicManifest = null;
  }

  private isAssetPlayableForLearners(a: AudioAssetRecord): boolean {
    if (!a.publicUrl || !a.fileLocation) return false;
    // Defense-in-depth: NEVER allow any Google/Gemini/Kore recording to play for learners
    if (a.kind !== 'sfx' && isGoogleGeneratedAsset(a)) return false;
    if (a.approvalStatus === 'rejected' || a.approvalStatus === 'outdated') return false;
    if (this.settings.requireAdminApprovalForGeneratedPlayback && a.approvalStatus !== 'approved') {
      return false;
    }
    return true;
  }

  private rebuildIndexes(): void {
    this.assetById.clear();
    this.assetByCacheKey.clear();
    this.playableByLangNormText.clear();
    for (const a of this.assets) {
      this.assetById.set(a.id, a);
      if (a.cacheKey) {
        this.assetByCacheKey.set(a.cacheKey, a);
      }
      if (a.kind !== 'sfx' && this.isAssetPlayableForLearners(a)) {
        const norm = normalizeSourceText(a.sourceText);
        if (norm) {
          const langTextKey = `${a.languageCode}|${norm}`;
          const existing = this.playableByLangNormText.get(langTextKey);
          if (!existing || a.approvalStatus === 'approved') {
            this.playableByLangNormText.set(langTextKey, a);
          }
          // Also index punctuation-trimmed form so "पुनः प्रयत्नं करोतु।" and "पुनः प्रयत्नं करोतु!" both resolve instantly
          const stripped = stripEndPunctuation(norm);
          if (stripped && stripped !== norm) {
            const strippedKey = `${a.languageCode}|${stripped}`;
            if (!this.playableByLangNormText.has(strippedKey)) {
              this.playableByLangNormText.set(strippedKey, a);
            }
          }
        }
      }
    }
    this.invalidateManifestCache();
  }

  private scheduleDeferredAnalyticsFlush(target: 'catalog' | 'usage'): void {
    if (target === 'catalog') this.analyticsCatalogDirty = true;
    if (target === 'usage') this.analyticsUsageDirty = true;
    if (this.analyticsFlushTimer) return;
    this.analyticsFlushTimer = setTimeout(() => {
      this.analyticsFlushTimer = null;
      const flushCatalog = this.analyticsCatalogDirty;
      const flushUsage = this.analyticsUsageDirty;
      this.analyticsCatalogDirty = false;
      this.analyticsUsageDirty = false;
      if (flushCatalog) {
        const payload = JSON.stringify(this.assets);
        const tmpPath = `${this.catalogPath}.analytics.tmp`;
        void fs.promises
          .mkdir(this.libraryDir, { recursive: true })
          .then(() => fs.promises.writeFile(tmpPath, payload, 'utf8'))
          .then(() => fs.promises.rename(tmpPath, this.catalogPath))
          .catch(() => {});
      }
      if (flushUsage) {
        const payload = JSON.stringify(this.usage, null, 2);
        const tmpPath = `${this.usagePath}.analytics.tmp`;
        void fs.promises
          .mkdir(this.libraryDir, { recursive: true })
          .then(() => fs.promises.writeFile(tmpPath, payload, 'utf8'))
          .then(() => fs.promises.rename(tmpPath, this.usagePath))
          .catch(() => {});
      }
    }, 20_000);
    if (typeof this.analyticsFlushTimer.unref === 'function') {
      this.analyticsFlushTimer.unref();
    }
  }

  private persistCatalog(): void {
    this.rebuildIndexes();
    this.analyticsCatalogDirty = false;
    try {
      fs.mkdirSync(this.libraryDir, { recursive: true });
      const tmpPath = `${this.catalogPath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.assets), 'utf8');
      fs.renameSync(tmpPath, this.catalogPath);
    } catch {
      // Ignore write issues in read-only env
    }
    this.persistPublicManifest();
  }

  private persistPublicManifest(): void {
    try {
      const manifest = this.buildPersistentManifestDocument();
      fs.mkdirSync(path.dirname(this.publicManifestPath), { recursive: true });
      const tmpPath = `${this.publicManifestPath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(manifest, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.publicManifestPath);
    } catch {
      // Ignore write issues in read-only env
    }
  }

  private persistUsage(): void {
    this.analyticsUsageDirty = false;
    try {
      fs.mkdirSync(this.libraryDir, { recursive: true });
      const tmpPath = `${this.usagePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.usage, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.usagePath);
    } catch {
      // Ignore write issues
    }
  }

  private persistSettings(): void {
    this.rebuildIndexes();
    try {
      fs.mkdirSync(this.libraryDir, { recursive: true });
      const tmpPath = `${this.settingsPath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.settings, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.settingsPath);
    } catch {
      // Ignore write issues
    }
  }

  private resolveSafeFilePath(fileLocation: string): string | null {
    if (!fileLocation || fileLocation.includes('..') || fileLocation.includes('\0')) {
      return null;
    }
    if (fileLocation.startsWith(`${SHABDAFUN_AUDIO_ROOT}/`)) {
      const rel = fileLocation.slice(`${SHABDAFUN_AUDIO_ROOT}/`.length);
      const resolved = path.resolve(this.publicShabdafunAudioDir, rel);
      if (!resolved.startsWith(this.publicShabdafunAudioDir + path.sep)) return null;
      return resolved;
    }
    if (fileLocation.startsWith('public/audio/')) {
      const rel = fileLocation.slice('public/audio/'.length);
      const resolved = path.resolve(this.publicAudioDir, rel);
      if (!resolved.startsWith(this.publicAudioDir + path.sep)) return null;
      return resolved;
    }
    if (fileLocation.startsWith('audio-library/files/')) {
      const rel = fileLocation.slice('audio-library/files/'.length);
      const resolved = path.resolve(this.filesDir, rel);
      if (!resolved.startsWith(this.filesDir + path.sep)) return null;
      return resolved;
    }
    return null;
  }

  readAssetBuffer(asset: AudioAssetRecord): Buffer | null {
    if (!asset.fileLocation) return null;
    const memHit = this.memoryFileCache.get(asset.fileLocation);
    if (memHit) {
      this.memoryFileCache.delete(asset.fileLocation);
      this.memoryFileCache.set(asset.fileLocation, memHit);
      return memHit;
    }
    const safePath = this.resolveSafeFilePath(asset.fileLocation);
    if (!safePath || !fs.existsSync(safePath)) return null;
    try {
      const buf = fs.readFileSync(safePath);
      if (buf.length < 64) return null;
      this.putMemoryCache(asset.fileLocation, buf);
      return buf;
    } catch {
      return null;
    }
  }

  private putMemoryCache(fileLocation: string, buf: Buffer): void {
    if (this.memoryFileCache.has(fileLocation)) {
      this.memoryFileCache.delete(fileLocation);
    } else if (this.memoryFileCache.size >= this.maxMemoryEntries) {
      const oldest = this.memoryFileCache.keys().next().value;
      if (oldest !== undefined) this.memoryFileCache.delete(oldest);
    }
    this.memoryFileCache.set(fileLocation, buf);
  }

  private writeLibraryAudioFile(
    asset: Pick<AudioAssetRecord, 'id' | 'kind' | 'contentType' | 'category' | 'section' | 'linkedLesson' | 'sourceText'>,
    version: number,
    format: AudioFileFormat,
    buf: Buffer,
  ): {
    fileLocation: string;
    publicUrl: string;
    storageFolder: ShabdafunAudioBucket;
    filename: string;
  } {
    const cleanId = sanitizeAssetId(asset.id) || crypto.randomBytes(6).toString('hex');
    const storageFolder = resolveShabdafunAudioBucket(asset);
    const folderDir = path.resolve(this.publicShabdafunAudioDir, storageFolder);
    if (!folderDir.startsWith(this.publicShabdafunAudioDir + path.sep)) {
      throw new Error('Resolved audio folder escaped confined public/shabdafun-audio directory.');
    }
    const filename = `${cleanId}-v${version}.${format}`;
    const resolved = path.resolve(folderDir, filename);
    if (!resolved.startsWith(folderDir + path.sep)) {
      throw new Error('Resolved audio path escaped confined storage directory.');
    }
    fs.mkdirSync(folderDir, { recursive: true });
    const tmpPath = `${resolved}.tmp`;
    fs.writeFileSync(tmpPath, buf);
    fs.renameSync(tmpPath, resolved);
    const fileLocation = `${SHABDAFUN_AUDIO_ROOT}/${storageFolder}/${filename}`;
    const publicUrl = `${SHABDAFUN_AUDIO_URL_PREFIX}/${storageFolder}/${filename}`;
    this.putMemoryCache(fileLocation, buf);
    return { fileLocation, publicUrl, storageFolder, filename };
  }

  private backupAndRemoveGoogleFile(sourcePath: string, relativeLabel: string): boolean {
    try {
      if (!fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isFile()) return false;
      fs.mkdirSync(this.googleMigrationBackupDir, { recursive: true });
      const safeName = relativeLabel.replace(/[^a-zA-Z0-9._-]/g, '__');
      const destPath = path.resolve(this.googleMigrationBackupDir, safeName);
      if (!destPath.startsWith(this.googleMigrationBackupDir + path.sep)) return false;
      if (!fs.existsSync(destPath)) {
        fs.copyFileSync(sourcePath, destPath);
      }
      fs.unlinkSync(sourcePath);
      this.memoryFileCache.delete(relativeLabel);
      return true;
    } catch {
      return false;
    }
  }

  private loadGoogleMigrationLog(): {
    migratedAt: string;
    replacedGoogleAssetIds: string[];
    removedFiles: string[];
  } {
    try {
      if (fs.existsSync(this.googleMigrationManifestPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.googleMigrationManifestPath, 'utf8')) as {
          migratedAt?: string;
          replacedGoogleAssetIds?: string[];
          removedFiles?: string[];
        };
        return {
          migratedAt: parsed.migratedAt || new Date().toISOString(),
          replacedGoogleAssetIds: Array.isArray(parsed.replacedGoogleAssetIds)
            ? parsed.replacedGoogleAssetIds.filter((x): x is string => typeof x === 'string')
            : [],
          removedFiles: Array.isArray(parsed.removedFiles)
            ? parsed.removedFiles.filter((x): x is string => typeof x === 'string')
            : [],
        };
      }
    } catch {
      // Ignore parse error
    }
    return { migratedAt: new Date().toISOString(), replacedGoogleAssetIds: [], removedFiles: [] };
  }

  private saveGoogleMigrationLog(log: {
    migratedAt: string;
    replacedGoogleAssetIds: string[];
    removedFiles: string[];
  }): void {
    try {
      fs.mkdirSync(this.googleMigrationBackupDir, { recursive: true });
      const tmp = `${this.googleMigrationManifestPath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(log, null, 2), 'utf8');
      fs.renameSync(tmp, this.googleMigrationManifestPath);
    } catch {
      // Non-fatal
    }
  }

  /**
   * Reconciles catalog metadata against actual files on disk:
   * 1. Backs up and permanently removes ALL old Google/Gemini/Kore TTS recordings outside `public/`.
   * 2. Preserves all 3 Bio-Acoustic frog croak SFX and all verified VEXYL WAV recordings.
   * 3. Recovers any valid VEXYL WAVs sitting in `public/shabdafun-audio/<bucket>/`.
   * 4. Migrates all remaining catalog metadata cleanly to VEXYL_TTS (`Aryan (VEXYL)` · `sa-IN`).
   */
  private reconcileAndMigrateStorage(): void {
    const now = new Date().toISOString();
    let preservedPreGenerated = 0;
    let quarantinedZephyrFiles = 0;
    let reconciledMissingLinks = 0;
    let migratedGoogleMetadataRows = 0;

    const migrationLog = this.loadGoogleMigrationLog();
    const replacedIdSet = new Set<string>(migrationLog.replacedGoogleAssetIds);
    const removedFileSet = new Set<string>(migrationLog.removedFiles);

    // Step 0: Back up & remove known legacy Google/Gemini Kore WAV files from public/audio and audio-library/files
    const knownGoogleFiles: Array<{ fullPath: string; label: string; assetId?: string }> = [
      {
        fullPath: path.resolve(this.publicAudioDir, 'companion-correct-kore.wav'),
        label: 'public/audio/companion-correct-kore.wav',
        assetId: 'p1-companion-uttamam',
      },
      {
        fullPath: path.resolve(this.publicAudioDir, 'frog-feedback', 'companion-correct-kore.wav'),
        label: 'public/audio/frog-feedback/companion-correct-kore.wav',
        assetId: 'p1-companion-uttamam',
      },
      {
        fullPath: path.resolve(this.publicAudioDir, 'companion-wrong-kore.wav'),
        label: 'public/audio/companion-wrong-kore.wav',
        assetId: 'p1-companion-wrong',
      },
      {
        fullPath: path.resolve(this.publicAudioDir, 'frog-feedback', 'companion-wrong-kore.wav'),
        label: 'public/audio/frog-feedback/companion-wrong-kore.wav',
        assetId: 'p1-companion-wrong',
      },
      {
        fullPath: path.resolve(this.publicAudioDir, 'instructions', 'p1-instr-namaste-v1.wav'),
        label: 'public/audio/instructions/p1-instr-namaste-v1.wav',
        assetId: 'p1-instr-namaste',
      },
      {
        fullPath: path.resolve(this.filesDir, 'p1-instr-namaste-v1.wav'),
        label: 'audio-library/files/p1-instr-namaste-v1.wav',
        assetId: 'p1-instr-namaste',
      },
    ];
    for (const item of knownGoogleFiles) {
      if (this.backupAndRemoveGoogleFile(item.fullPath, item.label)) {
        removedFileSet.add(item.label);
        if (item.assetId) replacedIdSet.add(item.assetId);
      }
    }

    // Step 1: Drop obsolete English Gemini companion-wrong & any Zephyr rows
    const keptAssets: AudioAssetRecord[] = [];
    for (const asset of this.assets) {
      if (asset.id === 'p1-companion-wrong' || asset.voiceName === 'Zephyr') {
        if (asset.fileLocation) {
          const src = this.resolveSafeFilePath(asset.fileLocation);
          if (src && fs.existsSync(src)) {
            if (asset.id === 'p1-companion-wrong') {
              if (this.backupAndRemoveGoogleFile(src, asset.fileLocation)) {
                removedFileSet.add(asset.fileLocation);
                replacedIdSet.add(asset.id);
              }
            } else {
              this.quarantineLegacyFile(src);
              quarantinedZephyrFiles += 1;
            }
          }
        }
        if (asset.id === 'p1-companion-wrong') {
          replacedIdSet.add(asset.id);
        }
        continue;
      }
      keptAssets.push(asset);
    }
    this.assets = keptAssets;

    // Step 2: Preserve Bio-Acoustic frog croak SFX files only
    const staticFileBySeedId = new Map<string, string>();
    for (const spec of SEED_AUDIO_SPECS) {
      if (spec.staticPublicFile && spec.kind === 'sfx') {
        staticFileBySeedId.set(spec.id, spec.staticPublicFile);
      }
    }

    for (const asset of this.assets) {
      const folder = resolveAudioStorageFolder(asset);
      asset.storageFolder = asset.fileLocation?.startsWith(`${SHABDAFUN_AUDIO_ROOT}/`)
        ? asset.storageFolder || resolveShabdafunAudioBucket(asset)
        : folder;
      asset.resolvedLocale = resolveLocaleForLanguage(asset.languageCode);

      // Strip any Google/Gemini/Kore snapshots from version history or deletedBackup so they can never be restored
      if (Array.isArray(asset.previousVersions)) {
        asset.previousVersions = asset.previousVersions.filter(
          (v) =>
            v.providerId !== 'gemini-free-tier' &&
            v.voiceName !== 'Kore' &&
            v.voiceName !== 'Zephyr' &&
            !(v.modelId && /gemini/i.test(v.modelId)),
        );
      }
      if (
        asset.deletedBackup &&
        (asset.deletedBackup.providerId === 'gemini-free-tier' ||
          asset.deletedBackup.voiceName === 'Kore' ||
          (asset.deletedBackup.modelId && /gemini/i.test(asset.deletedBackup.modelId)))
      ) {
        asset.deletedBackup = null;
      }

      if (asset.kind === 'sfx') {
        asset.voiceName = APPROVED_VOICE_CONFIG.sfxVoiceId;
        asset.providerId = 'pregenerated-local';
        asset.modelId = 'bio-acoustic-sfx-v1';
      } else if (asset.generationStatus === 'uploaded') {
        asset.providerId = 'admin-upload';
        asset.modelId = asset.modelId || 'human-upload';
      } else if (asset.providerId === 'vexyl-tts' && asset.modelId === 'ai4bharat/indic-parler-tts') {
        // Genuine VEXYL recording — preserve WAV and normalize provider display name (fixes stale Gemini label on p2-vocab-gaja)
        asset.providerId = 'vexyl-tts';
        asset.modelId = 'ai4bharat/indic-parler-tts';
        asset.voiceName = asset.voiceName || 'Aryan (VEXYL)';
        if (asset.fileLocation && (!asset.providerName || /gemini|google/i.test(asset.providerName))) {
          asset.providerName = APPROVED_VOICE_CONFIG.providerDisplayName;
        }
      } else {
        // Any remaining Google/Gemini/Kore asset: back up & detach its active WAV file and migrate metadata to VEXYL
        const hadGoogleFile = Boolean(asset.fileLocation) && isGoogleGeneratedAsset(asset);
        if (hadGoogleFile && asset.fileLocation) {
          const src = this.resolveSafeFilePath(asset.fileLocation);
          if (src && fs.existsSync(src)) {
            if (this.backupAndRemoveGoogleFile(src, asset.fileLocation)) {
              removedFileSet.add(asset.fileLocation);
            }
          }
          replacedIdSet.add(asset.id);
          asset.fileLocation = null;
          asset.publicUrl = null;
          asset.filename = null;
          asset.fileFormat = null;
          asset.fileSizeBytes = 0;
          asset.durationSec = null;
          asset.sampleRate = null;
          asset.generationStatus = 'missing';
          asset.approvalStatus = 'unreviewed';
          asset.lastVerifiedAt = null;
        }
        if (asset.providerId === 'gemini-free-tier' || asset.voiceName === 'Kore' || (asset.modelId && /gemini/i.test(asset.modelId))) {
          migratedGoogleMetadataRows += 1;
        }
        asset.providerId = APPROVED_VOICE_CONFIG.providerId;
        asset.modelId = APPROVED_VOICE_CONFIG.modelId;
        asset.voiceName = APPROVED_VOICE_CONFIG.voiceId;
        if (!asset.fileLocation) {
          asset.providerName = 'none';
        }
      }

      // 2a. Preserve Bio-Acoustic frog croak SFX files in `public/audio/sound-effects/`
      const staticName = staticFileBySeedId.get(asset.id);
      if (staticName) {
        const rootSrc = path.resolve(this.publicAudioDir, staticName);
        const targetDir = path.resolve(this.publicAudioDir, folder);
        const targetPath = path.resolve(targetDir, staticName);
        if (
          targetPath.startsWith(this.publicAudioDir + path.sep) &&
          !fs.existsSync(targetPath) &&
          rootSrc.startsWith(this.publicAudioDir + path.sep) &&
          fs.existsSync(rootSrc)
        ) {
          try {
            safeMkdirSync(targetDir);
            fs.copyFileSync(rootSrc, targetPath);
          } catch {
            // Non-fatal in read-only/non-root shared container
          }
        }
        if (fs.existsSync(targetPath)) {
          const stat = fs.statSync(targetPath);
          asset.fileLocation = `public/audio/${folder}/${staticName}`;
          asset.publicUrl = `${APPROVED_VOICE_CONFIG.legacyPublicUrlPrefix}/${folder}/${staticName}`;
          asset.fileFormat = 'wav';
          asset.fileSizeBytes = stat.size;
          asset.generationStatus = 'pregenerated';
          asset.approvalStatus = 'approved';
          asset.lastVerifiedAt = asset.lastVerifiedAt || now;
          preservedPreGenerated += 1;
        }
      }

      // 2c. Verify that any remaining `fileLocation` actually exists on disk and inspect WAV header
      asset.contentType = classifyAudioContentType({
        sourceText: asset.sourceText,
        kind: asset.kind,
        category: asset.category,
        explicitContentType: asset.contentType,
      });

      if (asset.fileLocation) {
        const resolved = this.resolveSafeFilePath(asset.fileLocation);
        if (resolved && fs.existsSync(resolved)) {
          const stat = fs.statSync(resolved);
          if (stat.size >= 64) {
            asset.fileSizeBytes = stat.size;
            asset.filename = path.basename(asset.fileLocation);
            if (asset.fileLocation.startsWith(`${SHABDAFUN_AUDIO_ROOT}/`)) {
              const rel = asset.fileLocation.slice(`${SHABDAFUN_AUDIO_ROOT}/`.length);
              asset.publicUrl = `${SHABDAFUN_AUDIO_URL_PREFIX}/${rel}`;
              asset.storageFolder = rel.split('/')[0] || resolveShabdafunAudioBucket(asset);
            } else if (asset.fileLocation.startsWith('public/audio/')) {
              const rel = asset.fileLocation.slice('public/audio/'.length);
              asset.publicUrl = `${APPROVED_VOICE_CONFIG.legacyPublicUrlPrefix}/${rel}`;
            }
            if (!asset.durationSec || !asset.sampleRate) {
              try {
                const buf = fs.readFileSync(resolved);
                const detected = detectAudioFormatFromMagicBytes(buf);
                if (detected) asset.fileFormat = detected;
                if (detected === 'wav') {
                  const wav = parseWavHeader(buf);
                  if (wav.valid) {
                    asset.durationSec = wav.durationSec;
                    asset.sampleRate = wav.sampleRate;
                  }
                }
              } catch {
                // Non-fatal metadata enrichment
              }
            }
            if (!asset.generatedAt) {
              asset.generatedAt = asset.lastVerifiedAt || asset.updatedAt || now;
            }
          } else {
            asset.fileLocation = null;
            asset.publicUrl = null;
            asset.filename = null;
            asset.fileFormat = null;
            asset.fileSizeBytes = 0;
            asset.durationSec = null;
            asset.sampleRate = null;
            asset.generationStatus = 'missing';
            asset.approvalStatus = 'unreviewed';
            reconciledMissingLinks += 1;
          }
        } else {
          asset.fileLocation = null;
          asset.publicUrl = null;
          asset.filename = null;
          asset.fileFormat = null;
          asset.fileSizeBytes = 0;
          asset.durationSec = null;
          asset.sampleRate = null;
          if (asset.generationStatus !== 'pending' && asset.generationStatus !== 'queued') {
            asset.generationStatus = 'missing';
          }
          if (asset.approvalStatus === 'approved' || asset.approvalStatus === 'pending_review' || asset.approvalStatus === 'outdated') {
            asset.approvalStatus = 'unreviewed';
          }
          reconciledMissingLinks += 1;
        }
      } else {
        asset.publicUrl = null;
        asset.filename = null;
      }

      // 2c-pre: Migrate playful wrong-answer pronunciation to exact short-a "न न न!" (never "ना ना ना" / "ननाना")
      if (asset.id === 'p1-companion-wrong-playful') {
        const currentNorm = normalizeSourceText(asset.sourceText);
        if (currentNorm !== 'न न न!') {
          // Move old elongated/incorrect WAV out of active public folder into safe replaced backup
          if (asset.fileLocation) {
            const oldAbs = this.resolveSafeFilePath(asset.fileLocation);
            if (oldAbs && fs.existsSync(oldAbs)) {
              try {
                fs.mkdirSync(this.replacedAudioBackupDir, { recursive: true });
                const backupName = `old-nanana-${path.basename(oldAbs)}`;
                const dest = path.resolve(this.replacedAudioBackupDir, backupName);
                if (dest.startsWith(this.replacedAudioBackupDir + path.sep)) {
                  if (!fs.existsSync(dest)) {
                    fs.renameSync(oldAbs, dest);
                  } else {
                    fs.unlinkSync(oldAbs);
                  }
                }
              } catch {
                // Non-fatal backup move
              }
            }
          }
          asset.sourceText = 'न न न!';
          asset.emotion = 'playful';
          asset.notes = 'Playful short-a frog wrong-answer reaction: न न न! (three crisp short syllables)';
          asset.fileLocation = null;
          asset.publicUrl = null;
          asset.filename = null;
          asset.fileFormat = null;
          asset.fileSizeBytes = 0;
          asset.durationSec = null;
          asset.sampleRate = null;
          asset.generationStatus = 'missing';
          asset.approvalStatus = 'unreviewed';
          asset.needsRegeneration = true;
          asset.pendingReplacementReason = 'Updated playful wrong-answer text to exact short-a न न न!';
          asset.previousVersions = [];
        } else {
          asset.emotion = 'playful';
        }
      } else if (asset.id === 'p1-companion-wrong-gentle') {
        if (normalizeSourceText(asset.sourceText) === 'पुनः प्रयत्नं करोतु!') {
          asset.sourceText = 'पुनः प्रयत्नं करोतु।';
        }
        asset.emotion = 'encouraging';
      }

      // 2d. Assign canonical 8-profile emotion & recompute stable cacheKey + contentHash
      asset.emotion = resolveDefaultEmotionForContent({
        id: asset.id,
        sourceText: asset.sourceText,
        kind: asset.kind,
        contentType: asset.contentType,
        category: asset.category,
        section: asset.section,
        existingEmotion: asset.emotion,
      });
      asset.pronunciationProfile = asset.pronunciationProfile || getPronunciationProfile(asset.languageCode, asset.kind);
      asset.cacheKey = computeStableCacheKey({
        sourceText: normalizeSourceText(asset.sourceText),
        languageCode: asset.languageCode,
        kind: asset.kind,
        voiceName: asset.voiceName,
        pronunciationProfile: asset.pronunciationProfile,
      });
      asset.contentHash = computeContentHash({
        sourceText: asset.sourceText,
        languageCode: asset.languageCode,
        voiceName: asset.voiceName,
        emotion: asset.emotion,
        pronunciationProfile: asset.pronunciationProfile,
      });
      asset.assetVersionKey = computeVersionedAssetKey({
        sourceText: asset.sourceText,
        languageCode: asset.languageCode,
        kind: asset.kind,
        providerId: asset.providerId,
        modelId: asset.modelId,
        voiceId: asset.voiceName,
        pronunciationProfile: asset.pronunciationProfile,
        audioVersion: asset.audioVersion,
      });
    }

    // Step 2e: Reconcile any valid already-generated VEXYL WAV files sitting on disk inside
    // `public/shabdafun-audio/<bucket>/<assetId>-v<version>.<ext>` so verified VEXYL clips are never orphaned
    const assetBySanitizedId = new Map<string, AudioAssetRecord>();
    for (const a of this.assets) {
      assetBySanitizedId.set(sanitizeAssetId(a.id), a);
    }
    for (const bucket of SHABDAFUN_AUDIO_BUCKETS) {
      if (bucket === 'manifest') continue;
      const bucketDir = path.resolve(this.publicShabdafunAudioDir, bucket);
      if (!bucketDir.startsWith(this.publicShabdafunAudioDir + path.sep) || !fs.existsSync(bucketDir)) {
        continue;
      }
      try {
        const files = fs.readdirSync(bucketDir);
        for (const filename of files) {
          const match = /^(.+)-v(\d+)\.(wav|mp3|ogg|m4a)$/i.exec(filename);
          if (!match) continue;
          const sanitizedId = match[1].toLowerCase();
          const version = Math.max(1, Number(match[2]) || 1);
          const asset = assetBySanitizedId.get(sanitizedId);
          if (!asset || asset.fileLocation || asset.deletedAt) continue;
          const full = path.resolve(bucketDir, filename);
          if (!full.startsWith(bucketDir + path.sep)) continue;
          const stat = fs.statSync(full);
          if (!stat.isFile() || stat.size < 64) continue;
          const buf = fs.readFileSync(full);
          const detected = detectAudioFormatFromMagicBytes(buf);
          if (!detected) continue;
          const wav = detected === 'wav' ? parseWavHeader(buf) : null;
          if (detected === 'wav' && (!wav || !wav.valid)) continue;
          asset.fileLocation = `${SHABDAFUN_AUDIO_ROOT}/${bucket}/${filename}`;
          asset.publicUrl = `${SHABDAFUN_AUDIO_URL_PREFIX}/${bucket}/${filename}`;
          asset.storageFolder = bucket;
          asset.filename = filename;
          asset.fileFormat = detected;
          asset.fileSizeBytes = stat.size;
          asset.durationSec = wav?.valid ? wav.durationSec : null;
          asset.sampleRate = wav?.valid ? wav.sampleRate : null;
          asset.audioVersion = Math.max(asset.audioVersion || 1, version);
          asset.generationStatus = 'generated';
          if (asset.approvalStatus === 'unreviewed' || asset.approvalStatus === 'outdated') {
            asset.approvalStatus = 'pending_review';
          }
          asset.providerId = APPROVED_VOICE_CONFIG.providerId;
          asset.providerName = APPROVED_VOICE_CONFIG.providerDisplayName;
          asset.modelId = APPROVED_VOICE_CONFIG.modelId;
          asset.voiceName = APPROVED_VOICE_CONFIG.voiceId;
          asset.generatedAt = stat.mtime.toISOString();
          asset.lastVerifiedAt = now;
          asset.lastError = null;
          asset.updatedAt = now;
          preservedPreGenerated += 1;
        }
      } catch {
        // Non-fatal directory scan
      }
    }

    // Step 2f: Deduplicate non-SFX catalog entries that share the exact same (languageCode, normalizedText)
    // (cleans up legacy pre-migration Kore vs Aryan duplicate rows while always preserving stored WAVs & seed IDs)
    const rankAssetForDedup = (a: AudioAssetRecord): number => {
      let score = 0;
      if (a.fileLocation) score += 10000;
      if (a.approvalStatus === 'approved') score += 5000;
      else if (a.approvalStatus === 'pending_review') score += 2000;
      if (/^p[123]-/.test(a.id)) score += 1000;
      if (a.section) score += 200;
      score += (4 - (a.priority || 3)) * 50;
      return score;
    };
    const dedupWinners = new Map<string, AudioAssetRecord>();
    const dedupedAssets: AudioAssetRecord[] = [];
    for (const asset of this.assets) {
      if (asset.kind === 'sfx' || asset.deletedAt) {
        dedupedAssets.push(asset);
        continue;
      }
      const key = `${asset.languageCode}|${normalizeSourceText(asset.sourceText)}`;
      const existing = dedupWinners.get(key);
      if (!existing) {
        dedupWinners.set(key, asset);
        dedupedAssets.push(asset);
        continue;
      }
      const incomingRank = rankAssetForDedup(asset);
      const existingRank = rankAssetForDedup(existing);
      if (incomingRank > existingRank) {
        asset.requestCount = (asset.requestCount || 0) + (existing.requestCount || 0);
        if (!asset.section && existing.section) asset.section = existing.section;
        if (!asset.emotion && existing.emotion) asset.emotion = existing.emotion;
        const idx = dedupedAssets.indexOf(existing);
        if (idx >= 0) dedupedAssets[idx] = asset;
        dedupWinners.set(key, asset);
      } else {
        existing.requestCount = (existing.requestCount || 0) + (asset.requestCount || 0);
        if (!existing.section && asset.section) existing.section = asset.section;
        if (!existing.emotion && asset.emotion) existing.emotion = asset.emotion;
      }
    }
    this.assets = dedupedAssets;

    // Step 3: Back up & remove any unreferenced legacy files sitting in `audio-library/files/`
    try {
      if (fs.existsSync(this.filesDir)) {
        const entries = fs.readdirSync(this.filesDir);
        for (const entry of entries) {
          if (!entry.endsWith('.wav') && !entry.endsWith('.mp3') && !entry.endsWith('.ogg') && !entry.endsWith('.m4a')) {
            continue;
          }
          const full = path.resolve(this.filesDir, entry);
          if (full.startsWith(this.filesDir + path.sep) && fs.statSync(full).isFile()) {
            if (this.backupAndRemoveGoogleFile(full, `audio-library/files/${entry}`)) {
              removedFileSet.add(`audio-library/files/${entry}`);
            }
          }
        }
      }
    } catch {
      // Ignore filesystem errors
    }

    const updatedReplacedIds = Array.from(replacedIdSet);
    const updatedRemovedFiles = Array.from(removedFileSet);
    if (
      updatedReplacedIds.length !== migrationLog.replacedGoogleAssetIds.length ||
      updatedRemovedFiles.length !== migrationLog.removedFiles.length
    ) {
      this.saveGoogleMigrationLog({
        migratedAt: migrationLog.migratedAt || now,
        replacedGoogleAssetIds: updatedReplacedIds,
        removedFiles: updatedRemovedFiles,
      });
    }

    this.storageAudit = {
      preservedPreGenerated,
      migratedKoreFiles: 0,
      quarantinedZephyrFiles,
      reconciledMissingLinks,
      replacedGoogleRecordings: updatedReplacedIds.length,
      removedGoogleFiles: updatedRemovedFiles.length,
      migratedGoogleMetadataRows,
      replacedGoogleAssetIds: updatedReplacedIds,
      lastReconciledAt: now,
    };
  }

  private quarantineLegacyFile(sourcePath: string): void {
    try {
      fs.mkdirSync(this.quarantineDir, { recursive: true });
      const base = path.basename(sourcePath);
      const destPath = path.resolve(this.quarantineDir, base);
      if (!destPath.startsWith(this.quarantineDir + path.sep)) return;
      if (!fs.existsSync(destPath)) {
        fs.renameSync(sourcePath, destPath);
      } else {
        fs.unlinkSync(sourcePath);
      }
    } catch {
      // Non-fatal quarantine failure
    }
  }

  /**
   * Seeds Priority 1 / 2 / 3 curriculum entries and migrates any already-verified WAV files
   * from `public/audio/` or `.tts-cache/` so zero already-generated audio is ever wasted.
   */
  private seedInitialCatalog(): void {
    const existingById = new Map(this.assets.map((a) => [a.id, a]));
    const existingByCacheKey = new Map(this.assets.map((a) => [a.cacheKey, a]));
    const now = new Date().toISOString();

    for (const spec of SEED_AUDIO_SPECS) {
      const voiceName = spec.kind === 'sfx' ? APPROVED_VOICE_CONFIG.sfxVoiceId : APPROVED_VOICE_CONFIG.voiceId;
      const normalized = normalizeSourceText(spec.sourceText);
      const profile = getPronunciationProfile(spec.languageCode, spec.kind);
      const cacheKey = computeStableCacheKey({
        sourceText: normalized,
        languageCode: spec.languageCode,
        kind: spec.kind,
        voiceName,
        pronunciationProfile: profile,
      });

      if (existingById.has(spec.id) || existingByCacheKey.has(cacheKey)) {
        continue;
      }

      let fileLocation: string | null = null;
      let fileFormat: AudioFileFormat | null = null;
      let fileSizeBytes = 0;
      let generationStatus: AudioAssetRecord['generationStatus'] = 'missing';
      let approvalStatus: AudioAssetRecord['approvalStatus'] = 'unreviewed';
      let providerName = 'none';
      let lastVerifiedAt: string | null = null;

      // Preserve static Bio-Acoustic frog croak SFX files only (never legacy Google voice files)
      if (spec.staticPublicFile && spec.kind === 'sfx') {
        const publicCandidate = path.resolve(this.publicAudioDir, spec.staticPublicFile);
        if (
          publicCandidate.startsWith(this.publicAudioDir + path.sep) &&
          fs.existsSync(publicCandidate)
        ) {
          const stat = fs.statSync(publicCandidate);
          if (stat.size > 64) {
            fileLocation = `public/audio/${spec.staticPublicFile}`;
            fileFormat = 'wav';
            fileSizeBytes = stat.size;
            generationStatus = 'pregenerated';
            approvalStatus = 'approved';
            providerName = 'pregenerated-local';
            lastVerifiedAt = now;
          }
        }
      }

      const record: AudioAssetRecord = {
        id: spec.id,
        sourceText: normalized,
        languageCode: spec.languageCode,
        kind: spec.kind,
        priority: spec.priority,
        category: spec.category,
        linkedWordId: spec.linkedWordId,
        linkedLesson: spec.linkedLesson,
        voiceName,
        providerName,
        providerId: spec.kind === 'sfx' ? 'pregenerated-local' : APPROVED_VOICE_CONFIG.providerId,
        modelId: spec.kind === 'sfx' ? 'bio-acoustic-sfx-v1' : APPROVED_VOICE_CONFIG.modelId,
        fileLocation,
        fileFormat,
        fileSizeBytes,
        generationStatus,
        approvalStatus,
        cacheKey,
        pronunciationProfile: profile,
        createdAt: now,
        updatedAt: now,
        lastVerifiedAt,
        audioVersion: 1,
        requestCount: 0,
        lastError: null,
        notes: spec.notes ?? null,
      };

      this.assets.push(record);
      existingById.set(record.id, record);
      existingByCacheKey.set(record.cacheKey, record);
    }

    this.seedAbhyasaCatalogEntries(existingById, existingByCacheKey, now);
    this.syncCompleteInventory({ persist: false });
  }

  /**
   * Scans the entire ShabdaFun codebase + live Abhyāsa & Developer CMS stores and registers
   * every missing word, sentence, question, answer, instruction, explanation, heading, and
   * frog feedback expression into the central audio catalog without overwriting existing audio.
   */
  syncCompleteInventory(options?: {
    liveAbhyasaExercises?: AbhyasaExercise[];
    liveCmsItems?: DevSanskritContentItem[];
    liveCmsGames?: DevGameConfig[];
    persist?: boolean;
    autoEnqueueChanges?: boolean;
  }): {
    scannedAt: string;
    totalInventoryItems: number;
    sanskritEntries: number;
    englishSupportEntries: number;
    sanskritBreakdown: Record<AudioContentType, number>;
    newlyAdded: number;
    newlyAddedAssetIds: string[];
    changedAssetIds: string[];
    unchangedSkipped: number;
    autoEnqueuedCount: number;
    alreadyPresent: number;
    alreadyStored: number;
    reclassifiedEnglish: number;
    bySection: Record<string, number>;
  } {
    const report = buildCompleteShabdaFunAudioInventory({
      liveAbhyasaExercises: options?.liveAbhyasaExercises,
      liveCmsItems: options?.liveCmsItems,
      liveCmsGames: options?.liveCmsGames,
    });
    const voiceName: StudioVoiceName = APPROVED_VOICE_CONFIG.voiceId;
    const now = new Date().toISOString();

    // Re-classify any older catalog entries whose English explanations/instructions were mistakenly tagged 'sa'
    let reclassifiedEnglish = 0;
    for (const a of this.assets) {
      if (
        a.languageCode === 'sa' &&
        !a.fileLocation &&
        a.kind !== 'sfx' &&
        !isPrimarilySanskrit(a.sourceText)
      ) {
        a.languageCode = 'en';
        a.kind = 'instruction';
        a.contentType = 'instruction';
        a.resolvedLocale = resolveLocaleForLanguage('en');
        a.pronunciationProfile = getPronunciationProfile('en', 'instruction');
        a.cacheKey = computeStableCacheKey({
          sourceText: a.sourceText,
          languageCode: 'en',
          kind: 'instruction',
          voiceName,
          pronunciationProfile: a.pronunciationProfile,
        });
        a.contentHash = computeContentHash({
          sourceText: a.sourceText,
          languageCode: 'en',
          voiceName,
          emotion: a.emotion,
          pronunciationProfile: a.pronunciationProfile,
        });
        reclassifiedEnglish += 1;
      } else if (!a.contentType) {
        a.contentType = classifyAudioContentType({
          sourceText: a.sourceText,
          kind: a.kind,
          category: a.category,
        });
      }
    }

    const byId = new Map(this.assets.map((a) => [a.id, a]));
    const byCacheKey = new Map(this.assets.map((a) => [a.cacheKey, a]));
    const byTextSignature = new Map(
      this.assets.map((a) => [`${a.languageCode}|${a.kind}|${normalizeSourceText(a.sourceText)}`, a]),
    );
    const byLangText = new Map<string, AudioAssetRecord>();
    for (const a of this.assets) {
      const key = `${a.languageCode}|${normalizeSourceText(a.sourceText)}`;
      const prev = byLangText.get(key);
      // Prefer stored / approved record if multiple legacy records share the exact same text
      if (
        !prev ||
        (Boolean(a.fileLocation) && !prev.fileLocation) ||
        (a.approvalStatus === 'approved' && prev.approvalStatus !== 'approved')
      ) {
        byLangText.set(key, a);
      }
    }

    let newlyAdded = 0;
    const newlyAddedAssetIds: string[] = [];
    const changedAssetIds: string[] = [];
    let unchangedSkipped = 0;
    let alreadyPresent = 0;

    for (const item of report.entries) {
      const normalized = normalizeSourceText(item.sourceText);
      if (!normalized) continue;
      const profile = getPronunciationProfile(item.languageCode, item.kind);
      const effectiveVoice: StudioVoiceName =
        this.settings.activeProviderId === 'vexyl-tts' && item.languageCode === 'sa'
          ? 'Aryan (VEXYL)'
          : voiceName;
      const itemEmotion = resolveDefaultEmotionForContent({
        id: item.explicitId,
        sourceText: normalized,
        kind: item.kind,
        contentType: item.contentType,
        category: item.category,
        section: item.section,
        existingEmotion: item.emotion,
      });
      const cacheKey = computeStableCacheKey({
        sourceText: normalized,
        languageCode: item.languageCode,
        kind: item.kind,
        voiceName: effectiveVoice,
        pronunciationProfile: profile,
      });
      const textSig = `${item.languageCode}|${item.kind}|${normalized}`;
      const langTextSig = `${item.languageCode}|${normalized}`;

      // First check explicitId match (tracks genuine edits on CMS / curriculum items!)
      const existingByExplicitId = item.explicitId ? byId.get(item.explicitId) : undefined;
      if (existingByExplicitId) {
        alreadyPresent += 1;
        const prevNormalized = normalizeSourceText(existingByExplicitId.sourceText);
        if (prevNormalized !== normalized) {
          // Check if another identical approved/stored asset already covers the edited text -> reuse it cleanly!
          const identicalStored = byLangText.get(langTextSig);
          if (
            identicalStored &&
            identicalStored.id !== existingByExplicitId.id &&
            identicalStored.fileLocation &&
            !isGoogleGeneratedAsset(identicalStored)
          ) {
            existingByExplicitId.sourceText = normalized;
            existingByExplicitId.cacheKey = cacheKey;
            existingByExplicitId.contentHash = computeContentHash({
              sourceText: normalized,
              languageCode: existingByExplicitId.languageCode,
              voiceName: existingByExplicitId.voiceName,
              emotion: existingByExplicitId.emotion,
              pronunciationProfile: existingByExplicitId.pronunciationProfile,
            });
            existingByExplicitId.fileLocation = identicalStored.fileLocation;
            existingByExplicitId.publicUrl = identicalStored.publicUrl;
            existingByExplicitId.filename = identicalStored.filename;
            existingByExplicitId.fileFormat = identicalStored.fileFormat;
            existingByExplicitId.fileSizeBytes = identicalStored.fileSizeBytes;
            existingByExplicitId.durationSec = identicalStored.durationSec;
            existingByExplicitId.sampleRate = identicalStored.sampleRate;
            existingByExplicitId.generationStatus = 'generated';
            existingByExplicitId.needsRegeneration = false;
            existingByExplicitId.pendingReplacementReason = null;
            existingByExplicitId.updatedAt = now;
            unchangedSkipped += 1;
          } else {
            // Genuine content edit -> keep previous approved WAV active until replacement succeeds & validates!
            existingByExplicitId.sourceText = normalized;
            existingByExplicitId.kind = item.kind;
            existingByExplicitId.contentType = item.contentType;
            existingByExplicitId.cacheKey = cacheKey;
            existingByExplicitId.contentHash = computeContentHash({
              sourceText: normalized,
              languageCode: existingByExplicitId.languageCode,
              voiceName: existingByExplicitId.voiceName,
              emotion: existingByExplicitId.emotion,
              pronunciationProfile: existingByExplicitId.pronunciationProfile,
            });
            existingByExplicitId.needsRegeneration = true;
            existingByExplicitId.pendingReplacementReason = `Content updated from "${prevNormalized}"`;
            existingByExplicitId.updatedAt = now;
            changedAssetIds.push(existingByExplicitId.id);
          }
        } else {
          unchangedSkipped += 1;
        }
        if (!existingByExplicitId.section && item.section) existingByExplicitId.section = item.section;
        if (!existingByExplicitId.emotion) existingByExplicitId.emotion = itemEmotion;
        if (!existingByExplicitId.contentType || existingByExplicitId.contentType === 'other') {
          existingByExplicitId.contentType = item.contentType;
        }
        if (item.priority < existingByExplicitId.priority) existingByExplicitId.priority = item.priority;
        continue;
      }

      const existing =
        byCacheKey.get(cacheKey) ??
        byTextSignature.get(textSig) ??
        byLangText.get(langTextSig);

      if (existing) {
        alreadyPresent += 1;
        unchangedSkipped += 1;
        if (!existing.section && item.section) existing.section = item.section;
        if (!existing.emotion) existing.emotion = itemEmotion;
        if (!existing.contentType || existing.contentType === 'other') {
          existing.contentType = item.contentType;
        }
        if (item.priority < existing.priority) existing.priority = item.priority;
        continue;
      }

      const rawId = item.explicitId || `${item.suggestedIdPrefix}-${cacheKey.slice(0, 10)}`;
      let id = sanitizeAssetId(rawId);
      if (!id || byId.has(id)) {
        id = sanitizeAssetId(`${item.suggestedIdPrefix}-${cacheKey.slice(0, 14)}`);
      }
      if (byId.has(id)) {
        alreadyPresent += 1;
        unchangedSkipped += 1;
        continue;
      }

      const storageFolder = resolveShabdafunAudioBucket({
        id,
        kind: item.kind,
        contentType: item.contentType,
        category: item.category,
        section: item.section,
        sourceText: normalized,
      });

      const contentHash = computeContentHash({
        sourceText: normalized,
        languageCode: item.languageCode,
        voiceName: effectiveVoice,
        emotion: itemEmotion,
        pronunciationProfile: profile,
      });

      const record: AudioAssetRecord = {
        id,
        sourceText: normalized,
        languageCode: item.languageCode,
        kind: item.kind,
        contentType: item.contentType,
        priority: item.priority,
        category: item.category,
        section: item.section,
        emotion: itemEmotion,
        linkedWordId: item.linkedWordId,
        linkedLesson: item.linkedLesson,
        voiceName: effectiveVoice,
        providerName: 'none',
        providerId: this.settings.activeProviderId,
        modelId:
          this.settings.activeProviderId === 'vexyl-tts'
            ? 'ai4bharat/indic-parler-tts'
            : APPROVED_VOICE_CONFIG.modelId,
        resolvedLocale: resolveLocaleForLanguage(item.languageCode),
        storageFolder,
        filename: null,
        publicUrl: null,
        fileLocation: null,
        fileFormat: null,
        fileSizeBytes: 0,
        durationSec: null,
        sampleRate: null,
        generatedAt: null,
        generationStatus: 'missing',
        approvalStatus: 'unreviewed',
        cacheKey,
        contentHash,
        pronunciationProfile: profile,
        createdAt: now,
        updatedAt: now,
        lastVerifiedAt: null,
        audioVersion: 1,
        requestCount: 0,
        retryCount: 0,
        needsRegeneration: false,
        pendingReplacementReason: null,
        lastError: null,
        notes: item.notes ?? null,
      };

      this.assets.push(record);
      byId.set(record.id, record);
      byCacheKey.set(record.cacheKey, record);
      byTextSignature.set(textSig, record);
      byLangText.set(langTextSig, record);
      newlyAdded += 1;
      newlyAddedAssetIds.push(record.id);
    }

    if (options?.persist !== false && (newlyAdded > 0 || changedAssetIds.length > 0 || reclassifiedEnglish > 0)) {
      this.persistCatalog();
    }

    let autoEnqueuedCount = 0;
    if (options?.autoEnqueueChanges) {
      const toEnqueue = [...newlyAddedAssetIds, ...changedAssetIds].filter((assetId) => {
        const a = this.getAssetById(assetId);
        return Boolean(a && a.languageCode === 'sa' && a.kind !== 'sfx');
      });
      if (toEnqueue.length > 0) {
        autoEnqueuedCount = this.enqueueAutoSyncItems(toEnqueue);
      }
    }

    const alreadyStored = this.assets.filter((a) => Boolean(a.fileLocation)).length;
    return {
      scannedAt: report.scannedAt,
      totalInventoryItems: report.totalUniqueEntries,
      sanskritEntries: report.sanskritEntries,
      englishSupportEntries: report.englishSupportEntries,
      sanskritBreakdown: report.sanskritBreakdown,
      newlyAdded,
      newlyAddedAssetIds,
      changedAssetIds,
      unchangedSkipped,
      autoEnqueuedCount,
      alreadyPresent,
      alreadyStored,
      reclassifiedEnglish,
      bySection: report.bySection,
    };
  }

  /**
   * Registers unique Abhyāsa Sections 1–4 topic titles, question-only prompts, and answer option
   * sentences into the catalog for O(1) cache lookup and admin review. Strictly deduplicated by
   * cacheKey, preserves all existing/cached audio, and performs ZERO API calls at startup.
   */
  private seedAbhyasaCatalogEntries(
    existingById: Map<string, AudioAssetRecord>,
    existingByCacheKey: Map<string, AudioAssetRecord>,
    now: string,
  ): void {
    const voiceName: StudioVoiceName = APPROVED_VOICE_CONFIG.voiceId;
    const existingByLangText = new Set(
      this.assets
        .filter((a) => a.kind !== 'sfx')
        .map((a) => `${a.languageCode}|${normalizeSourceText(a.sourceText)}`),
    );

    const registerUnique = (params: {
      prefix: string;
      rawText: string;
      kind: TtsKind;
      priority: AudioPriority;
      category: string;
      linkedLesson: string;
      notes: string;
    }) => {
      const normalized = normalizeSourceText(params.rawText);
      if (!normalized || normalized.length < 2) return;

      const langTextKey = `sa|${normalized}`;
      if (existingByLangText.has(langTextKey)) {
        return;
      }

      const profile = getPronunciationProfile('sa', params.kind);
      const cacheKey = computeStableCacheKey({
        sourceText: normalized,
        languageCode: 'sa',
        kind: params.kind,
        voiceName,
        pronunciationProfile: profile,
      });

      if (existingByCacheKey.has(cacheKey)) {
        return;
      }

      const id = sanitizeAssetId(`${params.prefix}-${cacheKey.slice(0, 12)}`);
      if (existingById.has(id)) {
        return;
      }
      existingByLangText.add(langTextKey);

      const record: AudioAssetRecord = {
        id,
        sourceText: normalized,
        languageCode: 'sa',
        kind: params.kind,
        priority: params.priority,
        category: params.category,
        linkedLesson: params.linkedLesson,
        voiceName,
        providerName: 'none',
        providerId: APPROVED_VOICE_CONFIG.providerId,
        modelId: APPROVED_VOICE_CONFIG.modelId,
        fileLocation: null,
        fileFormat: null,
        fileSizeBytes: 0,
        generationStatus: 'missing',
        approvalStatus: 'unreviewed',
        cacheKey,
        pronunciationProfile: profile,
        createdAt: now,
        updatedAt: now,
        lastVerifiedAt: null,
        audioVersion: 1,
        requestCount: 0,
        lastError: null,
        notes: params.notes,
      };

      this.assets.push(record);
      existingById.set(record.id, record);
      existingByCacheKey.set(record.cacheKey, record);
    };

    const exercises = createSeedAbhyasaExercises();
    for (const ex of exercises) {
      const lessonLabel = `Abhyāsa ${ex.code} — ${ex.titleEnglish}`;

      registerUnique({
        prefix: 'abhyasa-title',
        rawText: ex.titleDevanagari,
        kind: 'sentence',
        priority: 2,
        category: 'abhyasa-titles',
        linkedLesson: lessonLabel,
        notes: `Topic ${ex.code} heading`,
      });

      for (const q of ex.questions) {
        const questionText = (q.audioText || q.questionSentence || '')
          .replace(/_+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (questionText) {
          registerUnique({
            prefix: 'abhyasa-q',
            rawText: questionText,
            kind: /\s|[।॥?!]/.test(questionText) ? 'sentence' : 'sanskrit',
            priority: 2,
            category: 'abhyasa-questions',
            linkedLesson: lessonLabel,
            notes: `Question prompt for ${ex.code} (${q.id})`,
          });
        }

        for (const opt of q.options) {
          const optText = (opt.audioText || opt.sentence || '').trim();
          if (optText) {
            registerUnique({
              prefix: 'abhyasa-opt',
              rawText: optText,
              kind: /\s|[।॥?!]/.test(optText) ? 'sentence' : 'sanskrit',
              priority: 3,
              category: 'abhyasa-answers',
              linkedLesson: lessonLabel,
              notes: `Independent answer option for ${ex.code}`,
            });
          }
        }
      }
    }
  }

  getSettings(): AudioBudgetSettings {
    return { ...this.settings };
  }

  updateSettings(patch: Partial<AudioBudgetSettings>): AudioBudgetSettings {
    const next: AudioBudgetSettings = {
      ...this.settings,
      monthlySpendingLimitInr: 0, // Strictly non-negotiable ₹0 cap
      activeProviderId: parseProviderId(patch.activeProviderId) ?? this.settings.activeProviderId,
      vexylVoiceStyle:
        parseVexylVoiceStyle(patch.vexylVoiceStyle) ?? this.settings.vexylVoiceStyle ?? 'formal',
      allowLearnerOnDemandFreeGeneration: false, // Hard-locked: learner clicks NEVER trigger live TTS
      conservativeDailyRequestCap:
        typeof patch.conservativeDailyRequestCap === 'number' &&
        Number.isFinite(patch.conservativeDailyRequestCap)
          ? Math.max(0, Math.min(100, Math.floor(patch.conservativeDailyRequestCap)))
          : this.settings.conservativeDailyRequestCap,
      conservativeMonthlyRequestCap:
        typeof patch.conservativeMonthlyRequestCap === 'number' &&
        Number.isFinite(patch.conservativeMonthlyRequestCap)
          ? Math.max(0, Math.min(2000, Math.floor(patch.conservativeMonthlyRequestCap)))
          : this.settings.conservativeMonthlyRequestCap,
      conservativeMonthlyCharCap:
        typeof patch.conservativeMonthlyCharCap === 'number' &&
        Number.isFinite(patch.conservativeMonthlyCharCap)
          ? Math.max(0, Math.min(100000, Math.floor(patch.conservativeMonthlyCharCap)))
          : this.settings.conservativeMonthlyCharCap,
      requireAdminApprovalForGeneratedPlayback:
        typeof patch.requireAdminApprovalForGeneratedPlayback === 'boolean'
          ? patch.requireAdminApprovalForGeneratedPlayback
          : this.settings.requireAdminApprovalForGeneratedPlayback,
      updatedAt: new Date().toISOString(),
    };
    this.settings = next;
    this.persistSettings();
    return { ...this.settings };
  }

  getUsage(): MonthlyUsageRecord {
    this.ensureUsageCurrentMonth();
    return {
      ...this.usage,
      byDate: { ...this.usage.byDate },
    };
  }

  getProviderQuotaStatus(): ProviderQuotaStatus {
    this.ensureUsageCurrentMonth();
    const adapter = getTtsProviderAdapter(this.settings.activeProviderId);
    return adapter.getQuotaStatus(this.settings, this.usage);
  }

  getOverview() {
    this.ensureUsageCurrentMonth();
    const total = this.assets.length;
    const approved = this.assets.filter((a) => a.approvalStatus === 'approved' && a.fileLocation).length;
    const pendingReview = this.assets.filter(
      (a) => a.approvalStatus === 'pending_review' && a.fileLocation,
    ).length;
    const missing = this.assets.filter(
      (a) =>
        !a.fileLocation ||
        a.generationStatus === 'missing' ||
        a.approvalStatus === 'rejected' ||
        a.approvalStatus === 'outdated',
    ).length;
    const pendingRequests = this.assets.filter(
      (a) => a.generationStatus === 'pending' || a.generationStatus === 'queued',
    ).length;
    const failed = this.assets.filter((a) => a.generationStatus === 'failed').length;

    const byPriority = {
      1: {
        total: this.assets.filter((a) => a.priority === 1).length,
        approved: this.assets.filter((a) => a.priority === 1 && a.approvalStatus === 'approved' && a.fileLocation).length,
      },
      2: {
        total: this.assets.filter((a) => a.priority === 2).length,
        approved: this.assets.filter((a) => a.priority === 2 && a.approvalStatus === 'approved' && a.fileLocation).length,
      },
      3: {
        total: this.assets.filter((a) => a.priority === 3).length,
        approved: this.assets.filter((a) => a.priority === 3 && a.approvalStatus === 'approved' && a.fileLocation).length,
      },
    };

    const folderCounts: Record<string, { total: number; stored: number }> = {};
    for (const folder of AUDIO_STORAGE_FOLDERS) {
      folderCounts[folder] = { total: 0, stored: 0 };
    }
    let totalStoredOnDisk = 0;
    for (const a of this.assets) {
      const f = a.storageFolder || resolveAudioStorageFolder(a);
      if (!folderCounts[f]) folderCounts[f] = { total: 0, stored: 0 };
      folderCounts[f].total += 1;
      if (a.fileLocation) {
        folderCounts[f].stored += 1;
        totalStoredOnDisk += 1;
      }
    }

    const deletedRecoverable = this.assets.filter((a) => Boolean(a.deletedBackup)).length;
    const sectionCounts: Record<string, { total: number; stored: number; sanskrit: number }> = {};
    for (const a of this.assets) {
      const sec = a.section || a.category || 'General';
      if (!sectionCounts[sec]) sectionCounts[sec] = { total: 0, stored: 0, sanskrit: 0 };
      sectionCounts[sec].total += 1;
      if (a.fileLocation) sectionCounts[sec].stored += 1;
      if (a.languageCode === 'sa') sectionCounts[sec].sanskrit += 1;
    }

    const feedbackExpressions = ALL_FROG_FEEDBACK_EXPRESSIONS.map((expr) => {
      const asset = this.assets.find(
        (a) =>
          a.id === expr.assetId ||
          (a.languageCode === 'sa' &&
            normalizeSourceText(a.sourceText) === normalizeSourceText(expr.text) &&
            a.kind === expr.ttsKind),
      );
      return {
        id: expr.id,
        assetId: asset?.id ?? expr.assetId,
        outcome: expr.outcome,
        text: expr.text,
        iast: expr.iast,
        english: expr.english,
        emotion: expr.emotion,
        stored: Boolean(asset?.fileLocation),
        publicUrl: asset?.publicUrl ?? null,
        approvalStatus: asset?.approvalStatus ?? 'unreviewed',
        voiceName: asset?.voiceName ?? 'Aryan (VEXYL)',
      };
    });

    const sanskritByContentType: Record<
      AudioContentType,
      { total: number; stored: number; pending: number; failed: number }
    > = {
      word: { total: 0, stored: 0, pending: 0, failed: 0 },
      sentence: { total: 0, stored: 0, pending: 0, failed: 0 },
      question: { total: 0, stored: 0, pending: 0, failed: 0 },
      answer: { total: 0, stored: 0, pending: 0, failed: 0 },
      instruction: { total: 0, stored: 0, pending: 0, failed: 0 },
      feedback: { total: 0, stored: 0, pending: 0, failed: 0 },
      other: { total: 0, stored: 0, pending: 0, failed: 0 },
    };
    let totalSanskrit = 0;
    let totalSanskritStored = 0;
    let totalSanskritVexyl = 0;
    let totalSanskritGenerating = 0;
    let totalSanskritFailed = 0;
    let totalStorageBytes = 0;
    let totalDurationSec = 0;

    for (const a of this.assets) {
      if (a.fileLocation) {
        totalStorageBytes += a.fileSizeBytes || 0;
        totalDurationSec += a.durationSec || 0;
      }
      if (a.languageCode === 'sa' && a.kind !== 'sfx') {
        totalSanskrit += 1;
        const ct =
          a.contentType ??
          classifyAudioContentType({
            sourceText: a.sourceText,
            kind: a.kind,
            category: a.category,
          });
        sanskritByContentType[ct].total += 1;
        if (a.fileLocation && a.approvalStatus !== 'rejected' && a.approvalStatus !== 'outdated' && !isGoogleGeneratedAsset(a)) {
          sanskritByContentType[ct].stored += 1;
          totalSanskritStored += 1;
          if (a.providerId === 'vexyl-tts') {
            totalSanskritVexyl += 1;
          }
        } else if (a.generationStatus === 'generating') {
          totalSanskritGenerating += 1;
          sanskritByContentType[ct].pending += 1;
        } else if (a.generationStatus === 'failed') {
          sanskritByContentType[ct].failed += 1;
          totalSanskritFailed += 1;
        } else {
          sanskritByContentType[ct].pending += 1;
        }
      }
    }

    const totalSanskritPending = Math.max(
      0,
      totalSanskrit - totalSanskritStored - totalSanskritFailed - totalSanskritGenerating,
    );
    const overallCompletionPercent =
      totalSanskrit > 0 ? Number(((totalSanskritStored / totalSanskrit) * 100).toFixed(2)) : 0;
    const googleRecordingsRemaining = this.assets.filter(
      (a) => a.kind !== 'sfx' && Boolean(a.fileLocation) && isGoogleGeneratedAsset(a),
    ).length;

    return {
      approvedVoice: APPROVED_VOICE_CONFIG,
      storageSummary: {
        storageRoot: SHABDAFUN_AUDIO_ROOT,
        legacyStorageRoot: APPROVED_VOICE_CONFIG.legacyStorageRoot,
        publicUrlPrefix: SHABDAFUN_AUDIO_URL_PREFIX,
        manifestUrl: `${SHABDAFUN_AUDIO_URL_PREFIX}/manifest/audio-manifest.json`,
        totalStoredOnDisk,
        totalStorageBytes,
        totalDurationSec: Number(totalDurationSec.toFixed(2)),
        folderCounts,
        audit: this.storageAudit,
      },
      migrationSummary: {
        soleProvider: 'VEXYL_TTS (ai4bharat/indic-parler-tts)',
        voiceIdentity: APPROVED_VOICE_CONFIG.voiceId,
        googleTtsDisabled: true,
        googleRecordingsRemaining,
        replacedGoogleRecordings: this.storageAudit.replacedGoogleRecordings,
        removedGoogleFiles: this.storageAudit.removedGoogleFiles,
        vexylGeneratedRecordings: totalSanskritVexyl,
        currentlyGenerating: Math.max(totalSanskritGenerating, this.bulkQueue.currentAssetIds.length),
        overallCompletionPercent,
      },
      sanskritSummary: {
        totalSanskrit,
        totalSanskritStored,
        totalSanskritVexyl,
        totalSanskritGenerating: Math.max(totalSanskritGenerating, this.bulkQueue.currentAssetIds.length),
        totalSanskritPending,
        totalSanskritFailed,
        replacedGoogleRecordings: this.storageAudit.replacedGoogleRecordings,
        overallCompletionPercent,
        byContentType: sanskritByContentType,
      },
      counts: {
        total,
        approved,
        pendingReview,
        missing,
        pendingRequests,
        failed,
        deletedRecoverable,
        activeQueueCount: this.activeQueueCount,
      },
      byPriority,
      sectionCounts,
      sections: this.getSectionSummaries(),
      unreadNotifications: this.getUnreadNotificationCount(),
      feedbackExpressions,
      batchStatus: this.getBatchGenerationStatus(),
      bulkQueue: this.getBulkQueueStatus(),
      zipExport: this.getExportZipInfo(),
      usage: this.getUsage(),
      settings: this.getSettings(),
      providerQuota: this.getProviderQuotaStatus(),
    };
  }

  listAssets(filters?: {
    priority?: number;
    status?: string;
    approval?: string;
    search?: string;
    kind?: string;
    contentType?: string;
    section?: string;
    language?: string;
  }): AudioAssetRecord[] {
    let list = [...this.assets];
    if (filters?.priority && [1, 2, 3].includes(filters.priority)) {
      list = list.filter((a) => a.priority === filters.priority);
    }
    if (filters?.language && filters.language !== 'all') {
      list = list.filter((a) => a.languageCode === filters.language);
    }
    if (filters?.contentType && filters.contentType !== 'all') {
      list = list.filter((a) => {
        const ct =
          a.contentType ??
          classifyAudioContentType({
            sourceText: a.sourceText,
            kind: a.kind,
            category: a.category,
          });
        return ct === filters.contentType;
      });
    }
    if (filters?.section && filters.section !== 'all') {
      list = list.filter((a) => (a.section || a.category) === filters.section);
    }
    if (filters?.status && filters.status !== 'all') {
      if (filters.status === 'missing_or_pending') {
        list = list.filter(
          (a) =>
            !a.fileLocation ||
            a.generationStatus === 'missing' ||
            a.generationStatus === 'pending' ||
            a.generationStatus === 'queued',
        );
      } else if (filters.status === 'deleted') {
        list = list.filter((a) => Boolean(a.deletedBackup) || Boolean(a.deletedAt));
      } else if (filters.status === 'stored') {
        list = list.filter((a) => Boolean(a.fileLocation));
      } else {
        list = list.filter((a) => a.generationStatus === filters.status);
      }
    }
    if (filters?.approval && filters.approval !== 'all') {
      list = list.filter((a) => a.approvalStatus === filters.approval);
    }
    if (filters?.kind && filters.kind !== 'all') {
      list = list.filter((a) => a.kind === filters.kind);
    }
    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (a) =>
          a.sourceText.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q) ||
          (a.section && a.section.toLowerCase().includes(q)) ||
          (a.contentType && a.contentType.toLowerCase().includes(q)) ||
          (a.emotion && a.emotion.toLowerCase().includes(q)) ||
          (a.linkedWordId && a.linkedWordId.toLowerCase().includes(q)) ||
          (a.linkedLesson && a.linkedLesson.toLowerCase().includes(q)) ||
          a.id.toLowerCase().includes(q),
      );
    }

    // Sort: Priority 1 → 2 → 3, then stored/demand first, then id
    list.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.requestCount !== b.requestCount) return b.requestCount - a.requestCount;
      return a.id.localeCompare(b.id);
    });
    return list;
  }

  getAssetById(id: string): AudioAssetRecord | undefined {
    return this.assetById.get(id) ?? this.assets.find((a) => a.id === id);
  }

  /**
   * Instant O(1) read-only playback lookup by content ID (`GET /api/audio/by-id/:id`).
   * Never calls any TTS API and never blocks on synchronous disk writes.
   */
  getStoredPlayableAssetById(
    id: string,
  ): { asset: AudioAssetRecord; buffer: Buffer; mimeType: string; etag: string } | null {
    const asset = this.getAssetById(id);
    if (!asset || !this.isAssetPlayableForLearners(asset)) return null;
    const buffer = this.readAssetBuffer(asset);
    if (!buffer || buffer.length < 64) return null;
    this.recordCacheHit();
    const etag = `"${asset.id}-v${asset.audioVersion || 1}-${buffer.length}"`;
    return {
      asset,
      buffer,
      mimeType: getMimeForFormat(asset.fileFormat),
      etag,
    };
  }

  /**
   * Instant O(1) read-only playback lookup by text/language/kind (`GET /api/audio/resolve`).
   * Strictly zero TTS generation and zero synchronous disk writes.
   */
  getStoredPlayableAssetByText(params: {
    sourceText: string;
    languageCode: SpeechLanguage;
    kind: TtsKind;
  }): { asset: AudioAssetRecord; buffer: Buffer; mimeType: string; etag: string } | null {
    const normalized = normalizeSourceText(params.sourceText);
    if (!normalized) return null;

    const lockedVoice: StudioVoiceName = APPROVED_VOICE_CONFIG.voiceId;
    const profile = getPronunciationProfile(params.languageCode, params.kind);
    const cacheKey = computeStableCacheKey({
      sourceText: normalized,
      languageCode: params.languageCode,
      kind: params.kind,
      voiceName: lockedVoice,
      pronunciationProfile: profile,
    });

    const exact = this.assetByCacheKey.get(cacheKey);
    const stripped = stripEndPunctuation(normalized);
    const candidate =
      exact && this.isAssetPlayableForLearners(exact)
        ? exact
        : this.playableByLangNormText.get(`${params.languageCode}|${normalized}`) ??
          (stripped ? this.playableByLangNormText.get(`${params.languageCode}|${stripped}`) : undefined);
    if (!candidate || !this.isAssetPlayableForLearners(candidate)) return null;

    const buffer = this.readAssetBuffer(candidate);
    if (!buffer || buffer.length < 64) return null;
    this.recordCacheHit();
    const etag = `"${candidate.id}-v${candidate.audioVersion || 1}-${buffer.length}"`;
    return {
      asset: candidate,
      buffer,
      mimeType: getMimeForFormat(candidate.fileFormat),
      etag,
    };
  }

  /**
   * Read-only lookup of an already-stored Sanskrit reference recording (approved voice)
   * for pronunciation comparison. Never generates or regenerates TTS audio.
   */
  getStoredReferenceAudio(
    sourceText: string,
  ): { buffer: Buffer; mimeType: string; assetId: string } | null {
    const normalized = normalizeSourceText(sourceText);
    if (!normalized) return null;

    // Prefer approved Sanskrit vocabulary/word assets with a stored file
    const candidates = this.assets.filter(
      (a) =>
        a.languageCode === 'sa' &&
        Boolean(a.fileLocation) &&
        normalizeSourceText(a.sourceText) === normalized,
    );

    if (candidates.length === 0) return null;

    const preferred =
      candidates.find((a) => a.approvalStatus === 'approved' && a.kind === 'sanskrit') ??
      candidates.find((a) => a.approvalStatus === 'approved') ??
      candidates.find((a) => a.kind === 'sanskrit') ??
      candidates[0];

    const buffer = this.readAssetBuffer(preferred);
    if (!buffer || buffer.length < 64) return null;

    const format = preferred.fileFormat ?? 'wav';
    const mimeType =
      format === 'mp3' ? 'audio/mpeg' : format === 'ogg' ? 'audio/ogg' : 'audio/wav';

    return {
      buffer,
      mimeType,
      assetId: preferred.id,
    };
  }

  /**
   * Public summary of which cache keys are currently ready vs pending (zero secrets exposed).
   */
  getPublicAvailabilitySummary(): {
    approvedVoice: typeof APPROVED_VOICE_CONFIG;
    approvedTexts: string[];
    pendingTexts: string[];
    freeGenerationAvailable: boolean;
  } {
    const quota = this.getProviderQuotaStatus();
    const approvedTexts = this.assets
      .filter((a) => a.fileLocation && (a.approvalStatus === 'approved' || (!this.settings.requireAdminApprovalForGeneratedPlayback && a.approvalStatus === 'pending_review')))
      .map((a) => a.sourceText);
    const pendingTexts = this.assets
      .filter((a) => !a.fileLocation && (a.generationStatus === 'pending' || a.generationStatus === 'failed'))
      .map((a) => a.sourceText);
    return {
      approvedVoice: APPROVED_VOICE_CONFIG,
      approvedTexts,
      pendingTexts,
      freeGenerationAvailable:
        this.settings.allowLearnerOnDemandFreeGeneration && quota.canGenerateNow,
    };
  }

  /**
   * Builds the canonical persistent manifest JSON written to
   * `public/shabdafun-audio/manifest/audio-manifest.json` and bundled in the export ZIP.
   */
  buildPersistentManifestDocument() {
    const playable = this.assets.filter(
      (a) =>
        Boolean(a.publicUrl) &&
        Boolean(a.fileLocation) &&
        (a.kind === 'sfx' || !isGoogleGeneratedAsset(a)) &&
        a.approvalStatus !== 'rejected' &&
        a.approvalStatus !== 'outdated',
    );
    const totalStorageBytes = playable.reduce((sum, a) => sum + (a.fileSizeBytes || 0), 0);
    const totalDurationSec = Number(
      playable.reduce((sum, a) => sum + (a.durationSec || 0), 0).toFixed(2),
    );
    const sanskritAssets = this.assets.filter((a) => a.languageCode === 'sa' && a.kind !== 'sfx');
    const sanskritStored = playable.filter((a) => a.languageCode === 'sa' && a.kind !== 'sfx');

    return {
      schemaVersion: '3.0',
      generatedAt: new Date().toISOString(),
      voiceProfile: {
        provider: 'VEXYL_TTS (ai4bharat/indic-parler-tts)',
        providerId: APPROVED_VOICE_CONFIG.providerId,
        voiceName: APPROVED_VOICE_CONFIG.voiceId,
        languageCode: APPROVED_VOICE_CONFIG.sanskritLocale,
        fallbackProvider: null,
      },
      summary: {
        totalCatalog: this.assets.length,
        totalSanskrit: sanskritAssets.length,
        totalStored: playable.length,
        totalSanskritStored: sanskritStored.length,
        totalStorageBytes,
        totalDurationSec,
      },
      entries: playable.map((a) => ({
        id: a.id,
        sourceText: a.sourceText,
        contentType:
          a.contentType ??
          classifyAudioContentType({ sourceText: a.sourceText, kind: a.kind, category: a.category }),
        category: a.category,
        section: a.section ?? a.category,
        languageCode: a.languageCode,
        resolvedLocale: a.resolvedLocale ?? resolveLocaleForLanguage(a.languageCode),
        kind: a.kind,
        provider: a.kind === 'sfx' ? 'pregenerated-local' : a.providerId || APPROVED_VOICE_CONFIG.providerId,
        voiceName: a.voiceName,
        modelId: a.modelId || APPROVED_VOICE_CONFIG.modelId,
        emotion: a.emotion ?? 'neutral-teaching',
        filename: a.filename ?? (a.fileLocation ? path.basename(a.fileLocation) : null),
        filePath: a.fileLocation,
        storageFolder: a.storageFolder || resolveShabdafunAudioBucket(a),
        publicUrl: a.publicUrl as string,
        fileFormat: a.fileFormat ?? 'wav',
        generationStatus: a.generationStatus,
        approvalStatus: a.approvalStatus,
        fileSizeBytes: a.fileSizeBytes,
        durationSec: a.durationSec ?? null,
        sampleRate: a.sampleRate ?? null,
        generatedAt: a.generatedAt ?? a.updatedAt,
        audioVersion: a.audioVersion,
        cacheKey: a.cacheKey,
      })),
    };
  }

  /**
   * Builds the public read-only manifest object of permanently stored VEXYL audio assets.
   */
  private buildPublicAudioManifest() {
    const playable = this.assets.filter((a) => this.isAssetPlayableForLearners(a));
    const totalStorageBytes = playable.reduce((sum, a) => sum + (a.fileSizeBytes || 0), 0);
    const totalDurationSec = Number(
      playable.reduce((sum, a) => sum + (a.durationSec || 0), 0).toFixed(2),
    );
    return {
      approvedVoice: APPROVED_VOICE_CONFIG,
      manifestUrl: `${SHABDAFUN_AUDIO_URL_PREFIX}/manifest/audio-manifest.json`,
      totalCatalog: this.assets.length,
      totalStored: playable.length,
      totalStorageBytes,
      totalDurationSec,
      freeGenerationAvailable: false,
      assets: playable.map((a) => ({
        id: a.id,
        sourceText: a.sourceText,
        contentType:
          a.contentType ??
          classifyAudioContentType({ sourceText: a.sourceText, kind: a.kind, category: a.category }),
        category: a.category,
        section: a.section ?? a.category,
        languageCode: a.languageCode,
        kind: a.kind,
        emotion: a.emotion ?? 'neutral-teaching',
        provider: a.kind === 'sfx' ? 'pregenerated-local' : a.providerId || APPROVED_VOICE_CONFIG.providerId,
        storageFolder: a.storageFolder || resolveShabdafunAudioBucket(a),
        filename: a.filename ?? (a.fileLocation ? path.basename(a.fileLocation) : null),
        publicUrl: a.publicUrl as string,
        voiceName: a.voiceName,
        modelId: a.modelId || APPROVED_VOICE_CONFIG.modelId,
        audioVersion: a.audioVersion,
        generationStatus: a.generationStatus,
        approvalStatus: a.approvalStatus,
        fileSizeBytes: a.fileSizeBytes,
        durationSec: a.durationSec ?? null,
        sampleRate: a.sampleRate ?? null,
        generatedAt: a.generatedAt ?? a.updatedAt,
        cacheKey: a.cacheKey,
      })),
    };
  }

  /**
   * Returns pre-serialized public manifest JSON + ETag in < 0.1ms (rebuilt only on catalog mutations).
   */
  getCachedPublicAudioManifest(): {
    data: ReturnType<AudioLibraryStore['buildPublicAudioManifest']>;
    json: string;
    etag: string;
  } {
    if (!this.cachedPublicManifest) {
      const data = this.buildPublicAudioManifest();
      const json = JSON.stringify(data);
      const etag = `"${crypto.createHash('sha1').update(json).digest('hex').slice(0, 16)}"`;
      this.cachedPublicManifest = { data, json, etag };
    }
    return this.cachedPublicManifest;
  }

  getPublicAudioManifest() {
    return this.getCachedPublicAudioManifest().data;
  }

  private findOrCreateAsset(params: {
    sourceText: string;
    languageCode: SpeechLanguage;
    kind: TtsKind;
    voiceName: StudioVoiceName;
  }): AudioAssetRecord {
    const lockedVoice: StudioVoiceName = APPROVED_VOICE_CONFIG.voiceId;
    const normalized = normalizeSourceText(params.sourceText);
    const profile = getPronunciationProfile(params.languageCode, params.kind);
    const cacheKey = computeStableCacheKey({
      sourceText: normalized,
      languageCode: params.languageCode,
      kind: params.kind,
      voiceName: lockedVoice,
      pronunciationProfile: profile,
    });

    const exactMatch = this.assetByCacheKey.get(cacheKey);
    if (exactMatch) return exactMatch;

    // Also check if an already-stored playable recording exists for the exact same language + normalized text
    const playableMatch = this.playableByLangNormText.get(`${params.languageCode}|${normalized}`);
    if (playableMatch) return playableMatch;

    const now = new Date().toISOString();
    const shortHash = cacheKey.slice(0, 10);
    const priority: AudioPriority =
      params.kind === 'companion-correct' ||
      params.kind === 'companion-wrong' ||
      params.kind === 'instruction'
        ? 1
        : params.kind === 'sutra' ||
            params.kind === 'shloka' ||
            params.kind === 'subhashita' ||
            params.kind === 'sentence'
          ? 3
          : 2;

    const category =
      params.kind === 'sutra'
        ? 'Sandhi Sutras'
        : params.kind === 'shloka' || params.kind === 'subhashita'
          ? 'Shlokas & Subhashitas'
          : params.kind === 'sentence'
            ? 'Grammar & Sentences'
            : params.kind === 'instruction'
              ? 'Classroom Instructions'
              : 'On-Demand Vocabulary';

    const assetId = `audio-${shortHash}`;
    const storageFolder = resolveShabdafunAudioBucket({
      id: assetId,
      kind: params.kind,
      category,
      sourceText: normalized,
    });

    const fileLocation: string | null = null;
    const publicUrl: string | null = null;
    const fileFormat: AudioFileFormat | null = null;
    const fileSizeBytes = 0;
    const generationStatus: AudioAssetRecord['generationStatus'] = 'missing';
    const approvalStatus: AudioAssetRecord['approvalStatus'] = 'unreviewed';
    const providerName = 'none';

    const record: AudioAssetRecord = {
      id: assetId,
      sourceText: normalized,
      languageCode: params.languageCode,
      kind: params.kind,
      priority,
      category,
      voiceName: lockedVoice,
      providerName,
      providerId: APPROVED_VOICE_CONFIG.providerId,
      modelId: APPROVED_VOICE_CONFIG.modelId,
      resolvedLocale: resolveLocaleForLanguage(params.languageCode),
      storageFolder,
      publicUrl,
      assetVersionKey: computeVersionedAssetKey({
        sourceText: normalized,
        languageCode: params.languageCode,
        kind: params.kind,
        voiceId: lockedVoice,
        pronunciationProfile: profile,
        audioVersion: 1,
      }),
      fileLocation,
      fileFormat,
      fileSizeBytes,
      generationStatus,
      approvalStatus,
      cacheKey,
      pronunciationProfile: profile,
      createdAt: now,
      updatedAt: now,
      lastVerifiedAt: null,
      audioVersion: 1,
      requestCount: 0,
      lastError: null,
    };

    this.assets.push(record);
    this.assetById.set(record.id, record);
    this.assetByCacheKey.set(record.cacheKey, record);
    if (record.fileLocation) {
      this.persistCatalog();
    } else {
      this.scheduleDeferredAnalyticsFlush('catalog');
    }
    return record;
  }

  private checkLearnerIpBurst(ip: string): boolean {
    const now = Date.now();
    const rec = this.learnerIpGenWindow.get(ip);
    const maxPerHour = LEARNER_IP_MAX_NEW_GENS_PER_HOUR_SELF_HOSTED;
    if (!rec || rec.resetAt <= now) {
      this.learnerIpGenWindow.set(ip, { count: 1, resetAt: now + LEARNER_IP_WINDOW_MS });
      return true;
    }
    if (rec.count >= maxPerHour) {
      return false;
    }
    rec.count += 1;
    return true;
  }

  private recordCacheHit(): void {
    this.ensureUsageCurrentMonth();
    this.usage.cacheHits += 1;
    this.scheduleDeferredAnalyticsFlush('usage');
  }

  private recordGenerationAttempt(charCount: number, succeeded: boolean): void {
    this.ensureUsageCurrentMonth();
    const dateKey = getDateKey();
    if (!this.usage.byDate[dateKey]) {
      this.usage.byDate[dateKey] = { requests: 0, characters: 0, successes: 0, failures: 0 };
    }
    this.usage.totalRequests += 1;
    this.usage.totalCharacters += charCount;
    this.usage.byDate[dateKey].requests += 1;
    this.usage.byDate[dateKey].characters += charCount;
    if (succeeded) {
      this.usage.successfulGenerations += 1;
      this.usage.byDate[dateKey].successes += 1;
    } else {
      this.usage.failedGenerations += 1;
      this.usage.byDate[dateKey].failures += 1;
    }
    this.persistUsage();
  }

  /**
   * Core Playback Priority Pipeline (Section 2):
   * 1. Approved stored file → play immediately (0 API calls)
   * 2. Existing stored file (pending_review, not rejected/outdated) → play immediately (0 API calls)
   *    unless admin toggled strict approval-only playback
   * 3. Check free provider adapter + verified ₹0 quota + learner throttle
   * 4. Enqueue into deduplicated sequential queue (concurrency = 1, max retries = 2 transient)
   * 5. Validate, save as `generated` + `pending_review` (NEVER auto-approved!)
   * 6. If free quota unavailable, mark `pending` without calling any paid API
   */
  async resolveAudioForPlayback(params: {
    sourceText: string;
    languageCode: SpeechLanguage;
    kind: TtsKind;
    voiceName?: StudioVoiceName;
    callerIp: string;
    isAdminTrigger?: boolean;
    forceRegenerate?: boolean;
  }): Promise<ResolvePlaybackResult> {
    // Strictly lock to ShabdaFun's sole approved voice (`Aryan (VEXYL)`).
    const lockedVoice: StudioVoiceName = APPROVED_VOICE_CONFIG.voiceId;
    const asset = this.findOrCreateAsset({
      sourceText: params.sourceText,
      languageCode: params.languageCode,
      kind: params.kind,
      voiceName: lockedVoice,
    });

    if (!params.isAdminTrigger) {
      asset.requestCount += 1;
      asset.updatedAt = new Date().toISOString();
      this.scheduleDeferredAnalyticsFlush('catalog');
    }

    // Step 1: Approved audio file exists → play immediately, ZERO API requests, ZERO sync disk writes
    if (!params.forceRegenerate && asset.approvalStatus === 'approved' && asset.fileLocation) {
      const buf = this.readAssetBuffer(asset);
      if (buf) {
        this.recordCacheHit();
        return {
          ok: true,
          asset,
          audioBuffer: buf,
          mimeType: getMimeForFormat(asset.fileFormat),
          source: 'approved-library',
          resolvedLocale: asset.languageCode === 'sa' ? 'sa-IN' : `${asset.languageCode}`,
        };
      }
    }

    // Step 2: Stored generated file already on disk (pending_review) → NEVER regenerate an already-stored file!
    if (
      !params.forceRegenerate &&
      asset.approvalStatus === 'pending_review' &&
      asset.fileLocation
    ) {
      if (this.settings.requireAdminApprovalForGeneratedPlayback && !params.isAdminTrigger) {
        return {
          ok: false,
          asset,
          code: 'PENDING_ADMIN_APPROVAL',
          message: 'Audio is stored and awaiting administrator pronunciation review.',
        };
      }
      const buf = this.readAssetBuffer(asset);
      if (buf) {
        this.recordCacheHit();
        return {
          ok: true,
          asset,
          audioBuffer: buf,
          mimeType: getMimeForFormat(asset.fileFormat),
          source: 'cached-pending-review',
          resolvedLocale: asset.languageCode === 'sa' ? 'sa-IN' : `${asset.languageCode}`,
        };
      }
    }

    // If explicitly rejected by admin and this is a learner request, never replay rejected audio or auto-regenerate
    if (!params.isAdminTrigger && asset.approvalStatus === 'rejected') {
      return {
        ok: false,
        asset,
        code: 'PENDING_ADMIN_APPROVAL',
        message: 'Audio is queued for updated Sanskrit pronunciation by the administrator.',
      };
    }

    // Step 3: Normal learner playback NEVER triggers live TTS generation; only developer controls
    // or the background bulk queue may call VEXYL_TTS.
    const quota = this.getProviderQuotaStatus();
    const learnerAllowed = Boolean(params.isAdminTrigger);

    if (!quota.canGenerateNow || !learnerAllowed) {
      if (!asset.fileLocation || params.forceRegenerate) {
        asset.generationStatus = 'pending';
        asset.updatedAt = new Date().toISOString();
        this.scheduleDeferredAnalyticsFlush('catalog');
      }
      return {
        ok: false,
        asset,
        code: 'PENDING_FREE_QUOTA',
        message: !quota.canGenerateNow
          ? quota.statusMessage
          : 'Audio queued for background generation — zero wait during learning.',
        retryAfterSec: quota.cooldownActive ? quota.cooldownRemainingSec : undefined,
      };
    }

    // Step 4: Deduplicate identical in-flight generation requests
    const inflightKey = `${asset.cacheKey}|${params.forceRegenerate ? 'regen' : 'gen'}`;
    const existingJob = this.inFlightByCacheKey.get(inflightKey);
    if (existingJob) {
      return existingJob;
    }

    const jobPromise = this.enqueueControlledGeneration(asset, lockedVoice, Boolean(params.forceRegenerate));
    this.inFlightByCacheKey.set(inflightKey, jobPromise);
    try {
      return await jobPromise;
    } finally {
      this.inFlightByCacheKey.delete(inflightKey);
    }
  }

  /**
   * Sequential controlled generation queue (concurrency = 1, max 2 transient retries).
   */
  private enqueueControlledGeneration(
    asset: AudioAssetRecord,
    voiceName: StudioVoiceName,
    incrementVersion: boolean,
  ): Promise<ResolvePlaybackResult> {
    asset.generationStatus = 'queued';
    asset.updatedAt = new Date().toISOString();
    this.persistCatalog();

    this.activeQueueCount += 1;

    const runTask = async (): Promise<ResolvePlaybackResult> => {
      try {
        // Re-check disk before calling provider in case an earlier queued task or admin upload filled it
        if (!incrementVersion && asset.fileLocation && asset.approvalStatus !== 'rejected') {
          const existingBuf = this.readAssetBuffer(asset);
          if (existingBuf) {
            this.recordCacheHit();
            return {
              ok: true,
              asset,
              audioBuffer: existingBuf,
              mimeType: getMimeForFormat(asset.fileFormat),
              source: asset.approvalStatus === 'approved' ? 'approved-library' : 'cached-pending-review',
              resolvedLocale: asset.languageCode === 'sa' ? 'sa-IN' : asset.languageCode,
            };
          }
        }

        const adapter = getTtsProviderAdapter(this.settings.activeProviderId);
        const quota = adapter.getQuotaStatus(this.settings, this.usage);
        if (!quota.canGenerateNow) {
          asset.generationStatus = 'pending';
          asset.updatedAt = new Date().toISOString();
          this.persistCatalog();
          return {
            ok: false,
            asset,
            code: 'PENDING_FREE_QUOTA',
            message: quota.statusMessage,
            retryAfterSec: quota.cooldownActive ? quota.cooldownRemainingSec : undefined,
          };
        }

        asset.generationStatus = 'generating';
        asset.updatedAt = new Date().toISOString();
        this.persistCatalog();

        const emotionProfile = normalizeEmotionProfile(asset.emotion);
        let outcome = await adapter.synthesize(
          {
            sourceText: asset.sourceText,
            languageCode: asset.languageCode,
            kind: asset.kind,
            voiceName,
            emotion: emotionProfile,
          },
          this.settings,
          this.usage,
        );

        let attempt = 0;
        while (!outcome.ok && outcome.retryable && attempt < MAX_TRANSIENT_RETRIES) {
          attempt += 1;
          await new Promise((r) => setTimeout(r, 600 * attempt));
          outcome = await adapter.synthesize(
            {
              sourceText: asset.sourceText,
              languageCode: asset.languageCode,
              kind: asset.kind,
              voiceName,
              emotion: emotionProfile,
            },
            this.settings,
            this.usage,
          );
        }

        if (!outcome.ok) {
          this.recordGenerationAttempt(asset.sourceText.length, false);
          asset.retryCount = (asset.retryCount ?? 0) + 1;
          // CRITICAL: Never delete or detach a previously stored valid WAV on regeneration failure!
          asset.generationStatus =
            outcome.code === 'QUOTA_EXHAUSTED' || outcome.code === 'NO_FREE_PROVIDER'
              ? 'pending'
              : 'failed';
          asset.lastError = outcome.message;
          asset.updatedAt = new Date().toISOString();
          this.persistCatalog();
          if (asset.retryCount >= 3) {
            this.emitNotification({
              eventType: 'manual_attention',
              title: 'Manual Attention Required',
              message: `Audio generation failed ${asset.retryCount} times for "${asset.sourceText}" (${outcome.message}). Previous approved audio (if any) was preserved.`,
              sectionName: asset.section || asset.category || null,
              status: 'warning',
            });
          }
          return {
            ok: false,
            asset,
            code:
              outcome.code === 'QUOTA_EXHAUSTED' || outcome.code === 'NO_FREE_PROVIDER'
                ? 'PENDING_FREE_QUOTA'
                : 'GENERATION_FAILED',
            message: outcome.message,
            retryAfterSec: outcome.retryAfterSec,
          };
        }

        // Validate audio bytes & WAV header integrity before saving (keeps previous WAV intact on validation failure!)
        const detectedFormat = detectAudioFormatFromMagicBytes(outcome.audioBuffer);
        const wavInfo = detectedFormat === 'wav' ? parseWavHeader(outcome.audioBuffer) : null;
        if (!detectedFormat || (detectedFormat === 'wav' && (!wavInfo || !wavInfo.valid))) {
          this.recordGenerationAttempt(asset.sourceText.length, false);
          asset.retryCount = (asset.retryCount ?? 0) + 1;
          asset.generationStatus = 'failed';
          asset.lastError =
            wavInfo && !wavInfo.valid
              ? `WAV validation failed: ${wavInfo.reason ?? 'invalid header'}`
              : 'Provider response failed audio header validation.';
          asset.updatedAt = new Date().toISOString();
          this.persistCatalog();
          return {
            ok: false,
            asset,
            code: 'GENERATION_FAILED',
            message: asset.lastError,
          };
        }

        this.recordGenerationAttempt(asset.sourceText.length, true);
        const now = new Date().toISOString();
        if (asset.fileLocation) {
          this.archiveCurrentVersion(asset, now);
        }
        const nextVersion = incrementVersion || asset.fileLocation ? asset.audioVersion + 1 : asset.audioVersion;
        const written = this.writeLibraryAudioFile(
          asset,
          nextVersion,
          detectedFormat,
          outcome.audioBuffer,
        );

        asset.audioVersion = nextVersion;
        asset.fileLocation = written.fileLocation;
        asset.publicUrl = written.publicUrl;
        asset.storageFolder = written.storageFolder;
        asset.filename = written.filename;
        asset.fileFormat = detectedFormat;
        asset.fileSizeBytes = outcome.audioBuffer.length;
        asset.durationSec = wavInfo?.valid ? wavInfo.durationSec : null;
        asset.sampleRate = wavInfo?.valid ? wavInfo.sampleRate : null;
        asset.generatedAt = now;
        asset.lastVerifiedAt = now;
        asset.providerName = outcome.providerName;
        asset.providerId = adapter.id;
        asset.modelId = outcome.modelUsed;
        asset.resolvedLocale = outcome.resolvedLocale;
        asset.voiceName = outcome.voiceUsed || APPROVED_VOICE_CONFIG.voiceId;
        asset.emotion = emotionProfile;
        asset.deletedAt = null;
        asset.deletedBackup = null;
        asset.needsRegeneration = false;
        asset.pendingReplacementReason = null;
        asset.retryCount = 0;
        asset.contentHash = computeContentHash({
          sourceText: asset.sourceText,
          languageCode: asset.languageCode,
          voiceName: asset.voiceName,
          emotion: asset.emotion,
          pronunciationProfile: asset.pronunciationProfile,
        });
        asset.assetVersionKey = computeVersionedAssetKey({
          sourceText: asset.sourceText,
          languageCode: asset.languageCode,
          kind: asset.kind,
          providerId: asset.providerId,
          modelId: asset.modelId,
          voiceId: asset.voiceName,
          pronunciationProfile: asset.pronunciationProfile,
          audioVersion: nextVersion,
        });
        asset.generationStatus = 'generated';
        // CRITICAL (Section 8): Never auto-approve generated audio just because API succeeded!
        asset.approvalStatus = 'pending_review';
        asset.lastError = null;
        asset.updatedAt = now;
        this.persistCatalog();

        if (this.settings.requireAdminApprovalForGeneratedPlayback) {
          return {
            ok: false,
            asset,
            code: 'PENDING_ADMIN_APPROVAL',
            message: 'Audio generated and saved for administrator pronunciation review.',
          };
        }

        return {
          ok: true,
          asset,
          audioBuffer: outcome.audioBuffer,
          mimeType: getMimeForFormat(detectedFormat),
          source: 'generated-free-tier',
          resolvedLocale: outcome.resolvedLocale,
        };
      } finally {
        this.activeQueueCount = Math.max(0, this.activeQueueCount - 1);
      }
    };

    const resultPromise = this.queueTail.then(runTask, runTask);
    this.queueTail = resultPromise.then(
      () => undefined,
      () => undefined,
    );
    return resultPromise;
  }

  // =========================================================================
  // Administrator Operations (Protected by server-side Admin Bearer Auth)
  // =========================================================================

  approveAsset(id: string, notes?: string): AudioAssetRecord | null {
    const asset = this.getAssetById(id);
    if (!asset || !asset.fileLocation) return null;
    const now = new Date().toISOString();
    asset.approvalStatus = 'approved';
    asset.lastVerifiedAt = now;
    asset.updatedAt = now;
    if (typeof notes === 'string') {
      asset.notes = notes.trim().slice(0, 300) || asset.notes;
    }
    this.persistCatalog();
    return asset;
  }

  rejectAsset(id: string, reason?: string): AudioAssetRecord | null {
    const asset = this.getAssetById(id);
    if (!asset) return null;
    const now = new Date().toISOString();
    asset.approvalStatus = 'rejected';
    asset.updatedAt = now;
    if (typeof reason === 'string' && reason.trim()) {
      asset.notes = reason.trim().slice(0, 300);
    }
    this.persistCatalog();
    return asset;
  }

  linkAsset(
    id: string,
    patch: {
      sourceText?: string;
      linkedWordId?: string;
      linkedLesson?: string;
      category?: string;
      priority?: AudioPriority;
      kind?: TtsKind;
      notes?: string;
    },
  ): AudioAssetRecord | null {
    const asset = this.getAssetById(id);
    if (!asset) return null;
    const now = new Date().toISOString();

    let textOrKindChanged = false;
    if (typeof patch.sourceText === 'string' && patch.sourceText.trim()) {
      const normalized = normalizeSourceText(patch.sourceText);
      if (normalized !== asset.sourceText) {
        asset.sourceText = normalized;
        textOrKindChanged = true;
      }
    }
    if (patch.kind && patch.kind !== asset.kind) {
      asset.kind = patch.kind;
      textOrKindChanged = true;
    }
    if (typeof patch.linkedWordId === 'string') {
      asset.linkedWordId = patch.linkedWordId.trim().slice(0, 80) || undefined;
    }
    if (typeof patch.linkedLesson === 'string') {
      asset.linkedLesson = patch.linkedLesson.trim().slice(0, 140) || undefined;
    }
    if (typeof patch.category === 'string' && patch.category.trim()) {
      asset.category = patch.category.trim().slice(0, 80);
    }
    if (patch.priority && [1, 2, 3].includes(patch.priority)) {
      asset.priority = patch.priority;
    }
    if (typeof patch.notes === 'string') {
      asset.notes = patch.notes.trim().slice(0, 300) || null;
    }

    if (textOrKindChanged) {
      if (asset.fileLocation) {
        // Keep previous recording safely archived for recovery when text changes
        this.archiveCurrentVersion(asset, now);
      }
      // Version & invalidate outdated audio rather than playing a mismatched recording
      asset.pronunciationProfile = getPronunciationProfile(asset.languageCode, asset.kind);
      asset.cacheKey = computeStableCacheKey({
        sourceText: asset.sourceText,
        languageCode: asset.languageCode,
        kind: asset.kind,
        voiceName: APPROVED_VOICE_CONFIG.voiceId,
        pronunciationProfile: asset.pronunciationProfile,
      });
      asset.audioVersion += 1;
      if (asset.fileLocation) {
        asset.approvalStatus = 'outdated';
      }
    }

    asset.updatedAt = now;
    this.persistCatalog();
    return asset;
  }

  private archiveCurrentVersion(asset: AudioAssetRecord, archivedAt: string): void {
    if (!asset.fileLocation) return;
    const snap: AudioVersionSnapshot = {
      version: asset.audioVersion,
      sourceText: asset.sourceText,
      fileLocation: asset.fileLocation,
      publicUrl: asset.publicUrl ?? null,
      fileFormat: asset.fileFormat,
      fileSizeBytes: asset.fileSizeBytes,
      providerId: asset.providerId,
      providerName: asset.providerName,
      modelId: asset.modelId,
      voiceName: asset.voiceName,
      emotion: asset.emotion ?? null,
      approvalStatus: asset.approvalStatus,
      archivedAt,
    };
    const existing = Array.isArray(asset.previousVersions) ? asset.previousVersions : [];
    const deduped = existing.filter(
      (v) => v.fileLocation !== snap.fileLocation || v.version !== snap.version,
    );
    deduped.unshift(snap);
    asset.previousVersions = deduped.slice(0, 10);
  }

  softDeleteAssetAudio(id: string): AudioAssetRecord | null {
    const asset = this.getAssetById(id);
    if (!asset || asset.kind === 'sfx' || !asset.fileLocation) return null;
    const now = new Date().toISOString();
    asset.deletedBackup = {
      version: asset.audioVersion,
      sourceText: asset.sourceText,
      fileLocation: asset.fileLocation,
      publicUrl: asset.publicUrl ?? null,
      fileFormat: asset.fileFormat,
      fileSizeBytes: asset.fileSizeBytes,
      providerId: asset.providerId,
      providerName: asset.providerName,
      modelId: asset.modelId,
      voiceName: asset.voiceName,
      emotion: asset.emotion ?? null,
      approvalStatus: asset.approvalStatus,
      archivedAt: now,
    };
    this.archiveCurrentVersion(asset, now);
    this.memoryFileCache.delete(asset.fileLocation);
    asset.fileLocation = null;
    asset.publicUrl = null;
    asset.fileFormat = null;
    asset.fileSizeBytes = 0;
    asset.generationStatus = 'missing';
    asset.approvalStatus = 'unreviewed';
    asset.deletedAt = now;
    asset.updatedAt = now;
    this.persistCatalog();
    return asset;
  }

  recoverAssetAudio(
    id: string,
    targetVersion?: number,
  ): { ok: true; asset: AudioAssetRecord } | { ok: false; error: string } {
    const asset = this.getAssetById(id);
    if (!asset) return { ok: false, error: 'Audio asset not found.' };

    const candidate: AudioVersionSnapshot | null =
      typeof targetVersion === 'number'
        ? (asset.previousVersions ?? []).find((v) => v.version === targetVersion) ?? null
        : asset.deletedBackup ?? (asset.previousVersions ?? [])[0] ?? null;

    if (!candidate || !candidate.fileLocation) {
      return { ok: false, error: 'No recoverable backup version exists for this item.' };
    }

    const fullPath = this.resolveSafeFilePath(candidate.fileLocation);
    if (!fullPath || !fs.existsSync(fullPath)) {
      return { ok: false, error: 'Backup audio file is no longer present on disk.' };
    }

    const now = new Date().toISOString();
    if (asset.fileLocation && asset.fileLocation !== candidate.fileLocation) {
      this.archiveCurrentVersion(asset, now);
    }

    asset.audioVersion = candidate.version;
    asset.fileLocation = candidate.fileLocation;
    asset.publicUrl = candidate.publicUrl;
    asset.fileFormat = candidate.fileFormat ?? 'wav';
    asset.fileSizeBytes = fs.statSync(fullPath).size;
    asset.providerId = candidate.providerId ?? asset.providerId;
    asset.providerName = candidate.providerName ?? asset.providerName;
    asset.modelId = candidate.modelId ?? asset.modelId;
    asset.voiceName = candidate.voiceName || asset.voiceName;
    asset.generationStatus = candidate.providerId === 'admin-upload' ? 'uploaded' : 'generated';
    asset.approvalStatus =
      candidate.approvalStatus === 'approved' ? 'approved' : 'pending_review';
    asset.deletedBackup = null;
    asset.deletedAt = null;
    asset.lastError = null;
    asset.updatedAt = now;
    this.persistCatalog();
    return { ok: true, asset };
  }

  /**
   * Validates and stores an administrator-uploaded MP3, WAV, OGG, or M4A recording.
   */
  uploadManualAudio(params: {
    assetId?: string;
    sourceText?: string;
    languageCode?: SpeechLanguage;
    kind?: TtsKind;
    priority?: AudioPriority;
    category?: string;
    linkedWordId?: string;
    linkedLesson?: string;
    voiceName?: string;
    autoApprove?: boolean;
    confirmOverwriteApproved?: boolean;
    audioBase64: string;
  }): { ok: true; asset: AudioAssetRecord } | { ok: false; status: number; error: string } {
    const cleanB64 = params.audioBase64.replace(/\s+/g, '');
    if (!cleanB64 || cleanB64.length < 100 || !/^[A-Za-z0-9+/=]+$/.test(cleanB64)) {
      return { ok: false, status: 400, error: 'Invalid audio file encoding.' };
    }

    const buf = Buffer.from(cleanB64, 'base64');
    if (buf.length < 64 || buf.length > MAX_UPLOAD_BYTES) {
      return {
        ok: false,
        status: 400,
        error: 'Audio file must be between 64 bytes and 5 MB.',
      };
    }

    const format = detectAudioFormatFromMagicBytes(buf);
    if (!format) {
      return {
        ok: false,
        status: 400,
        error: 'Unsupported audio format. Please upload a valid MP3, WAV, OGG, or M4A audio file.',
      };
    }

    const now = new Date().toISOString();
    let asset = params.assetId ? this.getAssetById(params.assetId) : undefined;

    if (!asset) {
      const normalized = normalizeSourceText(params.sourceText ?? '');
      if (!normalized || normalized.length > 800) {
        return {
          ok: false,
          status: 400,
          error: 'Please enter the exact Sanskrit (or instruction) source text for this upload.',
        };
      }
      const languageCode: SpeechLanguage =
        params.languageCode === 'en' || params.languageCode === 'kn' || params.languageCode === 'hi'
          ? params.languageCode
          : 'sa';
      const kind: TtsKind = params.kind ?? 'sanskrit';
      const voiceName = (params.voiceName?.trim() || 'Admin Recording').slice(0, 60);
      const profile = getPronunciationProfile(languageCode, kind);
      const cacheKey = computeStableCacheKey({
        sourceText: normalized,
        languageCode,
        kind,
        voiceName,
        pronunciationProfile: profile,
      });

      // Reuse existing record if exact sourceText+kind+language matches without a file
      asset = this.assets.find(
        (a) =>
          a.cacheKey === cacheKey ||
          (a.sourceText === normalized && a.languageCode === languageCode && a.kind === kind),
      );

      if (!asset) {
        asset = {
          id: `custom-${cacheKey.slice(0, 10)}`,
          sourceText: normalized,
          languageCode,
          kind,
          priority: params.priority && [1, 2, 3].includes(params.priority) ? params.priority : 2,
          category: (params.category?.trim() || 'Uploaded Library').slice(0, 80),
          linkedWordId: params.linkedWordId?.trim().slice(0, 80) || undefined,
          linkedLesson: params.linkedLesson?.trim().slice(0, 140) || undefined,
          voiceName,
          providerName: 'admin-upload',
          fileLocation: null,
          fileFormat: null,
          fileSizeBytes: 0,
          generationStatus: 'uploaded',
          approvalStatus: 'pending_review',
          cacheKey,
          pronunciationProfile: profile,
          createdAt: now,
          updatedAt: now,
          lastVerifiedAt: null,
          audioVersion: 0,
          requestCount: 0,
          lastError: null,
        };
        this.assets.push(asset);
      }
    }

    if (asset.fileLocation) {
      if (asset.approvalStatus === 'approved' && !params.confirmOverwriteApproved) {
        return {
          ok: false,
          status: 409,
          error:
            'This recording is already Approved. Please confirm replacement before overwriting it.',
        };
      }
      this.archiveCurrentVersion(asset, now);
    }

    const nextVersion = asset.audioVersion + 1;
    const written = this.writeLibraryAudioFile(asset, nextVersion, format, buf);
    const wavInfo = format === 'wav' ? parseWavHeader(buf) : null;
    asset.audioVersion = nextVersion;
    asset.fileLocation = written.fileLocation;
    asset.publicUrl = written.publicUrl;
    asset.storageFolder = written.storageFolder;
    asset.filename = written.filename;
    asset.fileFormat = format;
    asset.fileSizeBytes = buf.length;
    asset.durationSec = wavInfo?.valid ? wavInfo.durationSec : null;
    asset.sampleRate = wavInfo?.valid ? wavInfo.sampleRate : null;
    asset.generatedAt = now;
    asset.providerName = 'admin-upload';
    asset.providerId = 'admin-upload';
    asset.modelId = 'human-upload';
    asset.deletedAt = null;
    asset.deletedBackup = null;
    asset.resolvedLocale = resolveLocaleForLanguage(asset.languageCode);
    asset.assetVersionKey = computeVersionedAssetKey({
      sourceText: asset.sourceText,
      languageCode: asset.languageCode,
      kind: asset.kind,
      providerId: 'admin-upload',
      modelId: 'human-upload',
      voiceId: asset.voiceName,
      pronunciationProfile: asset.pronunciationProfile,
      audioVersion: nextVersion,
    });
    asset.generationStatus = 'uploaded';
    asset.approvalStatus = params.autoApprove ? 'approved' : 'pending_review';
    asset.lastVerifiedAt = params.autoApprove ? now : null;
    asset.lastError = null;
    asset.updatedAt = now;
    if (params.linkedWordId !== undefined && params.linkedWordId.trim()) {
      asset.linkedWordId = params.linkedWordId.trim().slice(0, 80);
    }
    if (params.linkedLesson !== undefined && params.linkedLesson.trim()) {
      asset.linkedLesson = params.linkedLesson.trim().slice(0, 140);
    }

    this.persistCatalog();
    return { ok: true, asset };
  }

  /**
   * Resolves an uploaded audio filename (e.g. `abhyasa-q-3a04e81a052c-v1.wav`,
   * `abhyasa-opt-0a3778a96da5.wav`, `p2-vocab-gaja-v2.wav`, or Devanagari text filename)
   * strictly against existing catalog records without guessing.
   */
  findAssetByUploadedFilename(
    rawFilename: string,
    sectionHint?: string,
  ): { asset: AudioAssetRecord; matchedBy: 'id' | 'filename' | 'cacheKey' | 'sourceText' } | null {
    const safeBase = path.posix.basename(String(rawFilename || '').replace(/\\/g, '/')).trim();
    if (!safeBase || safeBase.includes('\0') || safeBase.length > 260) return null;

    const ext = path.posix.extname(safeBase);
    const stemRaw = ext ? safeBase.slice(0, -ext.length) : safeBase;
    const stemClean = stemRaw.trim();
    if (!stemClean) return null;

    const stemLower = stemClean.toLowerCase();
    const idWithoutVersion = stemLower.replace(/-v\d+$/, '');
    const hintLower = (sectionHint || '').trim().toLowerCase();

    // 1. Exact canonical asset ID match (with or without -vN suffix)
    const directById =
      this.getAssetById(stemClean) ??
      this.getAssetById(stemLower) ??
      this.getAssetById(idWithoutVersion);
    if (directById) {
      return { asset: directById, matchedBy: 'id' };
    }

    const ciById = this.assets.find(
      (a) => a.id.toLowerCase() === stemLower || a.id.toLowerCase() === idWithoutVersion,
    );
    if (ciById) {
      return { asset: ciById, matchedBy: 'id' };
    }

    // 2. Exact filename match
    const safeLower = safeBase.toLowerCase();
    const byFilename = this.assets.find(
      (a) => a.filename && a.filename.toLowerCase() === safeLower,
    );
    if (byFilename) {
      return { asset: byFilename, matchedBy: 'filename' };
    }

    // 3. Exact cacheKey (or unique >= 12-char hex prefix)
    if (/^[a-f0-9]{12,64}$/.test(idWithoutVersion)) {
      const keyMatches = this.assets.filter((a) =>
        a.cacheKey.toLowerCase().startsWith(idWithoutVersion),
      );
      if (keyMatches.length === 1) {
        return { asset: keyMatches[0], matchedBy: 'cacheKey' };
      }
    }

    // 4. Exact normalized Devanagari sourceText match
    const normalizedText = normalizeSourceText(stemClean);
    if (normalizedText) {
      const textMatches = this.assets.filter(
        (a) => normalizeSourceText(a.sourceText) === normalizedText,
      );
      if (textMatches.length === 1) {
        return { asset: textMatches[0], matchedBy: 'sourceText' };
      }
      if (textMatches.length > 1 && hintLower) {
        const scoped = textMatches.find(
          (a) =>
            (a.section || '').toLowerCase().includes(hintLower) ||
            (a.linkedLesson || '').toLowerCase().includes(hintLower),
        );
        if (scoped) {
          return { asset: scoped, matchedBy: 'sourceText' };
        }
      }
    }

    return null;
  }

  /**
   * Validates, matches, and imports a raw audio buffer into the canonical library folder.
   * Respects overwrite protection for existing and approved recordings, and supports deferred
   * catalog persistence for fast multi-file/ZIP batches.
   */
  bulkImportAudioBuffer(params: {
    filename: string;
    data: Buffer;
    autoApprove?: boolean;
    overwriteExisting?: boolean;
    overwriteApproved?: boolean;
    sectionHint?: string;
    deferPersist?: boolean;
  }): {
    filename: string;
    status: 'imported' | 'skipped' | 'unmatched' | 'failed';
    assetId?: string;
    sourceText?: string;
    section?: string;
    matchedBy?: 'id' | 'filename' | 'cacheKey' | 'sourceText';
    audioVersion?: number;
    publicUrl?: string | null;
    reason?: string;
  } {
    const safeFilename = path.posix
      .basename(String(params.filename || '').replace(/\\/g, '/'))
      .trim();

    if (!safeFilename || safeFilename.includes('\0')) {
      return { filename: String(params.filename || 'unknown'), status: 'failed', reason: 'Invalid filename.' };
    }

    const buf = params.data;
    if (!buf || buf.length < 64 || buf.length > MAX_UPLOAD_BYTES) {
      return {
        filename: safeFilename,
        status: 'failed',
        reason: 'File must be between 64 bytes and 5 MB.',
      };
    }

    const format = detectAudioFormatFromMagicBytes(buf);
    if (!format) {
      return {
        filename: safeFilename,
        status: 'failed',
        reason: 'Unsupported or invalid audio binary (expected WAV, MP3, OGG, or M4A).',
      };
    }

    const wavInfo = format === 'wav' ? parseWavHeader(buf) : null;
    if (format === 'wav' && (!wavInfo || !wavInfo.valid)) {
      return {
        filename: safeFilename,
        status: 'failed',
        reason: wavInfo?.reason || 'Corrupted or empty WAV header.',
      };
    }

    const match = this.findAssetByUploadedFilename(safeFilename, params.sectionHint);
    if (!match) {
      return {
        filename: safeFilename,
        status: 'unmatched',
        reason: 'No matching ShabdaFun content ID or exact Sanskrit text found in catalog.',
      };
    }

    const { asset, matchedBy } = match;
    if (asset.kind === 'sfx') {
      return {
        filename: safeFilename,
        status: 'skipped',
        assetId: asset.id,
        sourceText: asset.sourceText,
        section: asset.section ?? undefined,
        matchedBy,
        reason: 'Protected sound effect asset.',
      };
    }

    const existingSafePath = asset.fileLocation
      ? this.resolveSafeFilePath(asset.fileLocation)
      : null;
    const existingOnDisk = Boolean(existingSafePath && fs.existsSync(existingSafePath));

    if (existingOnDisk) {
      if (asset.approvalStatus === 'approved' && !params.overwriteApproved) {
        return {
          filename: safeFilename,
          status: 'skipped',
          assetId: asset.id,
          sourceText: asset.sourceText,
          section: asset.section ?? undefined,
          matchedBy,
          reason: 'Already approved on disk (protected).',
        };
      }
      if (!params.overwriteExisting && !params.overwriteApproved) {
        return {
          filename: safeFilename,
          status: 'skipped',
          assetId: asset.id,
          sourceText: asset.sourceText,
          section: asset.section ?? undefined,
          matchedBy,
          reason: 'Already exists on disk (enable overwrite to replace).',
        };
      }
    }

    const now = new Date().toISOString();
    if (asset.fileLocation) {
      this.archiveCurrentVersion(asset, now);
    }

    const nextVersion = asset.audioVersion + 1;
    const written = this.writeLibraryAudioFile(asset, nextVersion, format, buf);

    asset.audioVersion = nextVersion;
    asset.fileLocation = written.fileLocation;
    asset.publicUrl = written.publicUrl;
    asset.storageFolder = written.storageFolder;
    asset.filename = written.filename;
    asset.fileFormat = format;
    asset.fileSizeBytes = buf.length;
    asset.durationSec = wavInfo?.valid ? wavInfo.durationSec : null;
    asset.sampleRate = wavInfo?.valid ? wavInfo.sampleRate : null;
    asset.generatedAt = now;
    asset.providerName = 'admin-upload';
    asset.providerId = 'admin-upload';
    asset.modelId = 'human-upload';
    asset.deletedAt = null;
    asset.deletedBackup = null;
    asset.resolvedLocale = resolveLocaleForLanguage(asset.languageCode);
    asset.assetVersionKey = computeVersionedAssetKey({
      sourceText: asset.sourceText,
      languageCode: asset.languageCode,
      kind: asset.kind,
      providerId: 'admin-upload',
      modelId: 'human-upload',
      voiceId: asset.voiceName,
      pronunciationProfile: asset.pronunciationProfile,
      audioVersion: nextVersion,
    });
    asset.generationStatus = 'uploaded';
    asset.approvalStatus = params.autoApprove !== false ? 'approved' : 'pending_review';
    asset.lastVerifiedAt = params.autoApprove !== false ? now : null;
    asset.lastError = null;
    asset.updatedAt = now;

    if (!params.deferPersist) {
      this.persistCatalog();
    }

    return {
      filename: safeFilename,
      status: 'imported',
      assetId: asset.id,
      sourceText: asset.sourceText,
      section: asset.section ?? undefined,
      matchedBy,
      audioVersion: nextVersion,
      publicUrl: written.publicUrl,
    };
  }

  /**
   * Atomically flushes catalog.json and public audio-manifest.json once after a bulk upload batch.
   */
  finalizeBulkImport(): ReturnType<AudioLibraryStore['getOverview']> {
    this.persistCatalog();
    return this.getOverview();
  }

  async adminGenerateOrRegenerate(
    id: string,
    _voiceName: StudioVoiceName = APPROVED_VOICE_CONFIG.voiceId,
    options?: { confirmOverwriteApproved?: boolean },
  ): Promise<ResolvePlaybackResult | null> {
    const asset = this.getAssetById(id);
    if (!asset || asset.kind === 'sfx') return null;

    // Never overwrite an already-approved recording without explicit developer confirmation
    if (
      asset.approvalStatus === 'approved' &&
      asset.fileLocation &&
      !options?.confirmOverwriteApproved
    ) {
      return {
        ok: false,
        asset,
        code: 'GENERATION_FAILED',
        message:
          'CONFIRM_OVERWRITE_APPROVED: This recording is approved. Please confirm before regenerating.',
      };
    }

    const lockedVoice: StudioVoiceName = APPROVED_VOICE_CONFIG.voiceId;

    const quota = this.getProviderQuotaStatus();
    if (!quota.canGenerateNow) {
      asset.generationStatus = 'pending';
      asset.updatedAt = new Date().toISOString();
      this.persistCatalog();
      return {
        ok: false,
        asset,
        code: 'PENDING_FREE_QUOTA',
        message: quota.statusMessage,
        retryAfterSec: quota.cooldownActive ? quota.cooldownRemainingSec : undefined,
      };
    }

    const inflightKey = `${asset.cacheKey}|regen`;
    const existingJob = this.inFlightByCacheKey.get(inflightKey);
    if (existingJob) {
      return existingJob;
    }

    const jobPromise = this.enqueueControlledGeneration(asset, lockedVoice, Boolean(asset.fileLocation));
    this.inFlightByCacheKey.set(inflightKey, jobPromise);
    try {
      return await jobPromise;
    } finally {
      this.inFlightByCacheKey.delete(inflightKey);
    }
  }

  /**
   * Registers (or reuses) a newly entered Sanskrit word/sentence and immediately generates
   * & permanently stores its WAV using the active TTS provider (VEXYL_TTS Aryan).
   */
  async createAndGenerateNewText(params: {
    sourceText: string;
    languageCode?: SpeechLanguage;
    kind?: TtsKind;
    priority?: AudioPriority;
    category?: string;
    emotion?: string;
    linkedLesson?: string;
    notes?: string;
  }): Promise<ResolvePlaybackResult> {
    const normalized = normalizeSourceText(params.sourceText);
    const languageCode: SpeechLanguage =
      params.languageCode === 'en' || params.languageCode === 'kn' || params.languageCode === 'hi'
        ? params.languageCode
        : 'sa';
    const kind: TtsKind = params.kind ?? (/\s|[।॥?!]/.test(normalized) ? 'sentence' : 'sanskrit');
    const asset = this.findOrCreateAsset({
      sourceText: normalized,
      languageCode,
      kind,
      voiceName: APPROVED_VOICE_CONFIG.voiceId,
    });
    if (params.priority && [1, 2, 3].includes(params.priority)) asset.priority = params.priority;
    if (params.category?.trim()) asset.category = params.category.trim().slice(0, 80);
    if (params.emotion?.trim()) asset.emotion = params.emotion.trim().slice(0, 40);
    if (params.linkedLesson?.trim()) asset.linkedLesson = params.linkedLesson.trim().slice(0, 140);
    if (params.notes?.trim()) asset.notes = params.notes.trim().slice(0, 300);
    this.persistCatalog();

    // Reuse existing recording if already saved and valid!
    if (asset.fileLocation && asset.approvalStatus !== 'rejected' && asset.approvalStatus !== 'outdated') {
      const existingBuf = this.readAssetBuffer(asset);
      if (existingBuf) {
        return {
          ok: true,
          asset,
          audioBuffer: existingBuf,
          mimeType: getMimeForFormat(asset.fileFormat),
          source: asset.approvalStatus === 'approved' ? 'approved-library' : 'cached-pending-review',
          resolvedLocale: resolveLocaleForLanguage(asset.languageCode),
        };
      }
    }

    const res = await this.adminGenerateOrRegenerate(asset.id, APPROVED_VOICE_CONFIG.voiceId, {
      confirmOverwriteApproved: false,
    });
    if (!res) {
      return {
        ok: false,
        asset,
        code: 'GENERATION_FAILED',
        message: 'Unable to generate audio for this entry.',
      };
    }
    return res;
  }

  getBatchGenerationStatus(): BatchGenerationStatus {
    return {
      ...this.batchStatus,
      errors: [...this.batchStatus.errors],
    };
  }

  stopBatchGeneration(): BatchGenerationStatus {
    if (this.batchStatus.running) {
      this.batchStatus.stopRequested = true;
    }
    return this.getBatchGenerationStatus();
  }

  startBatchGeneration(options: {
    mode: 'sample' | 'missing' | 'failed' | 'feedback';
    batchSize?: number;
    priority?: AudioPriority;
    section?: string;
    onlySanskrit?: boolean;
  }): { ok: true; status: BatchGenerationStatus } | { ok: false; error: string } {
    if (this.batchStatus.running) {
      return {
        ok: false,
        error: 'A batch generation job is already running. Stop it first or wait for completion.',
      };
    }

    const quota = this.getProviderQuotaStatus();
    if (!quota.canGenerateNow) {
      return { ok: false, error: quota.statusMessage };
    }

    const maxBatch = Math.max(1, Math.min(100, Math.floor(options.batchSize ?? (options.mode === 'sample' ? 5 : 10))));
    const onlySanskrit = options.onlySanskrit !== false;

    let candidates: AudioAssetRecord[] = [];
    if (options.mode === 'feedback') {
      const feedbackIds = new Set(ALL_FROG_FEEDBACK_EXPRESSIONS.map((e) => e.assetId));
      const feedbackTexts = new Set(ALL_FROG_FEEDBACK_EXPRESSIONS.map((e) => normalizeSourceText(e.text)));
      candidates = this.assets.filter(
        (a) =>
          (feedbackIds.has(a.id) ||
            (a.languageCode === 'sa' &&
              (a.kind === 'companion-correct' || a.kind === 'companion-wrong') &&
              feedbackTexts.has(normalizeSourceText(a.sourceText)))) &&
          (!a.fileLocation || a.approvalStatus === 'outdated' || a.approvalStatus === 'rejected'),
      );
    } else if (options.mode === 'failed') {
      candidates = this.assets.filter(
        (a) =>
          a.kind !== 'sfx' &&
          a.generationStatus === 'failed' &&
          a.approvalStatus !== 'approved' &&
          (!onlySanskrit || a.languageCode === 'sa'),
      );
    } else {
      candidates = this.assets.filter((a) => {
        if (a.kind === 'sfx') return false;
        if (a.approvalStatus === 'approved' && a.fileLocation) return false;
        if (a.fileLocation && a.approvalStatus === 'pending_review') return false;
        if (onlySanskrit && a.languageCode !== 'sa') return false;
        if (options.priority && a.priority !== options.priority) return false;
        if (options.section && options.section !== 'all' && (a.section || a.category) !== options.section) {
          return false;
        }
        return true;
      });
    }

    candidates.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.requestCount !== b.requestCount) return b.requestCount - a.requestCount;
      return a.id.localeCompare(b.id);
    });

    const selected = candidates.slice(0, maxBatch);
    const now = new Date().toISOString();

    this.batchStatus = {
      running: selected.length > 0,
      stopRequested: false,
      mode: options.mode,
      startedAt: now,
      finishedAt: selected.length === 0 ? now : null,
      totalPlanned: selected.length,
      completed: 0,
      succeeded: 0,
      failed: 0,
      skipped: 0,
      currentAssetId: null,
      currentSourceText: null,
      errors: [],
    };

    if (selected.length === 0) {
      return { ok: true, status: this.getBatchGenerationStatus() };
    }

    // Sequential background loop — strictly 1 clip at a time to protect MPS server stability
    void (async () => {
      try {
        for (const item of selected) {
          if (this.batchStatus.stopRequested) break;
          // Double-check never overwriting approved or already-filled audio
          if (item.approvalStatus === 'approved' && item.fileLocation) {
            this.batchStatus.skipped += 1;
            this.batchStatus.completed += 1;
            continue;
          }
          if (options.mode !== 'failed' && item.fileLocation && item.approvalStatus === 'pending_review') {
            this.batchStatus.skipped += 1;
            this.batchStatus.completed += 1;
            continue;
          }

          this.batchStatus.currentAssetId = item.id;
          this.batchStatus.currentSourceText = item.sourceText;

          const res = await this.enqueueControlledGeneration(
            item,
            APPROVED_VOICE_CONFIG.voiceId,
            Boolean(item.fileLocation),
          );

          this.batchStatus.completed += 1;
          if (res.ok) {
            this.batchStatus.succeeded += 1;
          } else {
            this.batchStatus.failed += 1;
            this.batchStatus.errors.push({
              assetId: item.id,
              sourceText: item.sourceText,
              message: res.message,
              at: new Date().toISOString(),
            });
            if (this.batchStatus.errors.length > 50) {
              this.batchStatus.errors.shift();
            }
          }
        }
      } finally {
        this.batchStatus.running = false;
        this.batchStatus.currentAssetId = null;
        this.batchStatus.currentSourceText = null;
        this.batchStatus.finishedAt = new Date().toISOString();
      }
    })();

    return { ok: true, status: this.getBatchGenerationStatus() };
  }

  exportMissingAssets(): {
    generatedAt: string;
    totalMissing: number;
    items: Array<{
      id: string;
      priority: AudioPriority;
      category: string;
      sourceText: string;
      languageCode: SpeechLanguage;
      kind: TtsKind;
      linkedWordId: string;
      linkedLesson: string;
      generationStatus: string;
      approvalStatus: string;
      requestCount: number;
      cacheKey: string;
      suggestedFilename: string;
    }>;
  } {
    const missing = this.listAssets({ status: 'missing_or_pending' }).concat(
      this.assets.filter(
        (a) =>
          (a.generationStatus === 'failed' ||
            a.approvalStatus === 'rejected' ||
            a.approvalStatus === 'outdated') &&
          Boolean(a.fileLocation),
      ),
    );

    const unique = Array.from(new Map(missing.map((a) => [a.id, a])).values());
    return {
      generatedAt: new Date().toISOString(),
      totalMissing: unique.length,
      items: unique.map((a) => ({
        id: a.id,
        priority: a.priority,
        category: a.category,
        sourceText: a.sourceText,
        languageCode: a.languageCode,
        kind: a.kind,
        linkedWordId: a.linkedWordId ?? '',
        linkedLesson: a.linkedLesson ?? '',
        generationStatus: a.generationStatus,
        approvalStatus: a.approvalStatus,
        requestCount: a.requestCount,
        cacheKey: a.cacheKey,
        suggestedFilename: `${sanitizeAssetId(a.id)}.wav`,
      })),
    };
  }

  // =========================================================================
  // Per-Item Emotion Profiles, Section Discovery & Durable Section-Wise Queue
  // =========================================================================

  private sectionSortRank(sectionName: string): number {
    const order = [
      'Frog Feedback',
      'Classroom Instructions',
      'Sanskrit Alphabet',
      'Vocabulary & Chitra Pada Kosha',
      'Food & Fruits',
      'Vachana & Grammar',
      'Grammar & Sentences',
      'Pronunciation Drills',
      'Abhyāsa Section 1',
      'Abhyāsa Section 2',
      'Abhyāsa Section 3',
      'Abhyāsa Section 4',
      'Sandhi Lab & Sutras',
      'Games & Activities',
      'Headings & Prompts',
      'Custom Studio Content',
    ];
    const idx = order.indexOf(sectionName);
    return idx >= 0 ? idx : 100;
  }

  getSectionSummaries(): SectionAudioSummary[] {
    const map = new Map<
      string,
      {
        total: number;
        existingValid: number;
        completed: number;
        pending: number;
        generating: number;
        failed: number;
        needsRegeneration: number;
        emotions: Set<AudioEmotionProfile>;
      }
    >();

    for (const a of this.assets) {
      if (a.languageCode !== 'sa' || a.kind === 'sfx') continue;
      const sectionName = a.section || a.category || 'General';
      let bucket = map.get(sectionName);
      if (!bucket) {
        bucket = {
          total: 0,
          existingValid: 0,
          completed: 0,
          pending: 0,
          generating: 0,
          failed: 0,
          needsRegeneration: 0,
          emotions: new Set<AudioEmotionProfile>(),
        };
        map.set(sectionName, bucket);
      }
      bucket.total += 1;
      bucket.emotions.add(normalizeEmotionProfile(a.emotion));
      if (a.needsRegeneration) {
        bucket.needsRegeneration += 1;
      }

      const isCurrentlyGenerating =
        a.generationStatus === 'generating' || this.bulkQueue.currentAssetIds.includes(a.id);
      const isValidStored =
        Boolean(a.fileLocation) &&
        !isGoogleGeneratedAsset(a) &&
        a.approvalStatus !== 'rejected' &&
        a.approvalStatus !== 'outdated';

      if (isValidStored && !a.needsRegeneration) {
        bucket.existingValid += 1;
        bucket.completed += 1;
      } else if (isCurrentlyGenerating) {
        bucket.generating += 1;
      } else if (a.generationStatus === 'failed') {
        bucket.failed += 1;
      } else {
        bucket.pending += 1;
      }
    }

    const activeSection = this.bulkQueue.activeSection || this.bulkQueue.sectionFilter;
    const summaries: SectionAudioSummary[] = [];
    for (const [sectionName, bucket] of map.entries()) {
      const completionPct =
        bucket.total > 0 ? Number(((bucket.completed / bucket.total) * 100).toFixed(1)) : 100;
      let queueStatus: SectionAudioSummary['queueStatus'] = 'idle';
      if (bucket.total > 0 && bucket.completed >= bucket.total && bucket.failed === 0 && bucket.pending === 0) {
        queueStatus = 'completed';
      } else if (this.bulkWorkerRunning && activeSection === sectionName) {
        queueStatus = 'running';
      } else if (
        this.bulkQueue.status === 'paused' &&
        (activeSection === sectionName || this.bulkQueue.pausedSections.includes(sectionName))
      ) {
        queueStatus = 'paused';
      } else if (
        this.bulkQueue.mode === 'all-sections' &&
        this.bulkQueue.sectionOrder.includes(sectionName) &&
        !this.bulkQueue.completedSections.includes(sectionName) &&
        (this.bulkWorkerRunning || this.bulkQueue.status === 'running')
      ) {
        queueStatus = 'queued';
      } else if (bucket.failed > 0 && bucket.pending === 0) {
        queueStatus = 'failed';
      }

      summaries.push({
        sectionName,
        total: bucket.total,
        existingValid: bucket.existingValid,
        completed: bucket.completed,
        pending: bucket.pending,
        generating: bucket.generating,
        failed: bucket.failed,
        needsRegeneration: bucket.needsRegeneration,
        completionPct,
        assignedEmotions: Array.from(bucket.emotions),
        queueStatus,
      });
    }

    summaries.sort((a, b) => {
      const ra = this.sectionSortRank(a.sectionName);
      const rb = this.sectionSortRank(b.sectionName);
      if (ra !== rb) return ra - rb;
      return a.sectionName.localeCompare(b.sectionName);
    });
    return summaries;
  }

  private getSectionPendingAssetIds(sectionName: string, includeFailedOnly = false): string[] {
    const contentTypeRank: Record<AudioContentType, number> = {
      feedback: 0,
      word: 1,
      question: 2,
      answer: 3,
      sentence: 4,
      instruction: 5,
      other: 6,
    };

    const candidates = this.assets.filter((a) => {
      if (a.kind === 'sfx' || a.languageCode !== 'sa') return false;
      if ((a.section || a.category || 'General') !== sectionName) return false;
      if (includeFailedOnly) {
        return a.generationStatus === 'failed' || (Boolean(a.lastError) && Boolean(a.needsRegeneration));
      }
      if (a.needsRegeneration) return true;
      if (a.fileLocation && a.approvalStatus !== 'rejected' && a.approvalStatus !== 'outdated' && !isGoogleGeneratedAsset(a)) {
        return false;
      }
      return true;
    });

    candidates.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      const ctA = a.contentType ?? classifyAudioContentType({ sourceText: a.sourceText, kind: a.kind, category: a.category });
      const ctB = b.contentType ?? classifyAudioContentType({ sourceText: b.sourceText, kind: b.kind, category: b.category });
      if (contentTypeRank[ctA] !== contentTypeRank[ctB]) return contentTypeRank[ctA] - contentTypeRank[ctB];
      return a.id.localeCompare(b.id);
    });

    return candidates.map((a) => a.id);
  }

  /**
   * Updates an individual asset's emotion profile. Optionally enqueues ONLY that single item
   * for safe background regeneration (preserving previous approved WAV until ready).
   */
  updateAssetEmotion(
    assetId: string,
    rawEmotion: string,
    regenerateNow = false,
  ):
    | { ok: true; asset: AudioAssetRecord; enqueued: boolean }
    | { ok: false; error: string } {
    const asset = this.getAssetById(assetId);
    if (!asset) {
      return { ok: false, error: `Audio asset "${assetId}" not found.` };
    }
    const nextEmotion = normalizeEmotionProfile(rawEmotion);
    const prevEmotion = normalizeEmotionProfile(asset.emotion);
    const changed = nextEmotion !== prevEmotion;

    asset.emotion = nextEmotion;
    asset.contentHash = computeContentHash({
      sourceText: asset.sourceText,
      languageCode: asset.languageCode,
      voiceName: asset.voiceName,
      emotion: nextEmotion,
      pronunciationProfile: asset.pronunciationProfile,
    });
    if (changed || regenerateNow) {
      asset.needsRegeneration = true;
      asset.pendingReplacementReason = `Emotion changed to ${nextEmotion}`;
    }
    asset.updatedAt = new Date().toISOString();
    this.persistCatalog();

    let enqueued = false;
    if (regenerateNow && asset.languageCode === 'sa' && asset.kind !== 'sfx') {
      const regRes = this.regenerateSelectedAssets([asset.id]);
      enqueued = regRes.ok;
    }
    return { ok: true, asset, enqueued };
  }

  /**
   * Regenerates ONLY the explicitly selected asset IDs in the background, preserving each
   * item's previous approved WAV until the new VEXYL recording succeeds and validates.
   */
  regenerateSelectedAssets(
    assetIds: string[],
    emotionOverride?: string,
  ):
    | { ok: true; queuedCount: number; status: ReturnType<AudioLibraryStore['getBulkQueueStatus']> }
    | { ok: false; error: string } {
    const uniqueIds = Array.from(new Set(assetIds.filter((id) => typeof id === 'string' && id.trim().length > 0)));
    const validIds: string[] = [];
    const now = new Date().toISOString();

    for (const id of uniqueIds) {
      const asset = this.getAssetById(id);
      if (!asset || asset.kind === 'sfx') continue;
      if (emotionOverride) {
        asset.emotion = normalizeEmotionProfile(emotionOverride);
      }
      asset.needsRegeneration = true;
      asset.pendingReplacementReason = emotionOverride
        ? `Manual regeneration (${normalizeEmotionProfile(emotionOverride)} emotion)`
        : 'Manual selected regeneration';
      asset.contentHash = computeContentHash({
        sourceText: asset.sourceText,
        languageCode: asset.languageCode,
        voiceName: asset.voiceName,
        emotion: asset.emotion,
        pronunciationProfile: asset.pronunciationProfile,
      });
      asset.updatedAt = now;
      validIds.push(asset.id);
    }

    if (validIds.length === 0) {
      return { ok: false, error: 'No valid audio items were selected for regeneration.' };
    }
    this.persistCatalog();

    // If queue is already running, append cleanly without duplicates
    if (this.bulkWorkerRunning) {
      const remaining = new Set(this.bulkQueue.queueAssetIds.slice(this.bulkQueue.cursorIndex));
      for (const id of validIds) {
        if (!remaining.has(id)) {
          this.bulkQueue.queueAssetIds.push(id);
          remaining.add(id);
        }
      }
      this.bulkQueue.totalQueued = this.bulkQueue.queueAssetIds.length;
      this.bulkQueue.updatedAt = now;
      this.persistBulkQueue();
      return { ok: true, queuedCount: validIds.length, status: this.getBulkQueueStatus() };
    }

    const quota = this.getProviderQuotaStatus();
    if (!quota.canGenerateNow) {
      return { ok: false, error: quota.statusMessage };
    }

    this.bulkQueue = {
      ...this.defaultBulkQueue(),
      status: 'running',
      mode: 'selected',
      scope: 'selected',
      concurrency: 1,
      onlySanskrit: false,
      queueAssetIds: validIds,
      cursorIndex: 0,
      totalQueued: validIds.length,
      startedAt: now,
      updatedAt: now,
      finishedAt: null,
    };
    this.bulkPauseRequested = false;
    this.consecutiveBulkFailures = 0;
    this.persistBulkQueue();
    this.launchBulkQueueWorkers();
    return { ok: true, queuedCount: validIds.length, status: this.getBulkQueueStatus() };
  }

  /**
   * Starts durable background audio generation for ONE specific learning section.
   */
  startSectionGeneration(
    sectionName: string,
    options?: { concurrency?: 1 | 2; retryFailedOnly?: boolean },
  ):
    | { ok: true; status: ReturnType<AudioLibraryStore['getBulkQueueStatus']>; queuedCount: number }
    | { ok: false; error: string } {
    if (this.bulkWorkerRunning) {
      return {
        ok: false,
        error: `Background queue is currently running (${this.bulkQueue.activeSection || this.bulkQueue.mode}). Pause it before starting another section.`,
      };
    }
    const quota = this.getProviderQuotaStatus();
    if (!quota.canGenerateNow) {
      return { ok: false, error: quota.statusMessage };
    }

    const selectedIds = this.getSectionPendingAssetIds(sectionName, Boolean(options?.retryFailedOnly));
    const now = new Date().toISOString();

    if (selectedIds.length === 0) {
      this.emitNotification({
        eventType: 'section_completed',
        title: `Section Already Complete: ${sectionName}`,
        message: `All Sanskrit audio items in "${sectionName}" are already stored and valid.`,
        sectionName,
        completionPct: 100,
        status: 'success',
      });
      return { ok: true, status: this.getBulkQueueStatus(), queuedCount: 0 };
    }

    this.bulkQueue = {
      ...this.defaultBulkQueue(),
      status: 'running',
      mode: 'single-section',
      scope: options?.retryFailedOnly ? 'failed' : 'section',
      concurrency: options?.concurrency === 2 ? 2 : 1,
      onlySanskrit: true,
      sectionFilter: sectionName,
      activeSection: sectionName,
      sectionOrder: [sectionName],
      completedSections: [],
      pausedSections: [],
      queueAssetIds: selectedIds,
      cursorIndex: 0,
      totalQueued: selectedIds.length,
      startedAt: now,
      updatedAt: now,
      finishedAt: null,
    };
    this.bulkPauseRequested = false;
    this.consecutiveBulkFailures = 0;
    this.persistBulkQueue();

    this.emitNotification({
      eventType: 'section_started',
      title: `Section Generation Started: ${sectionName}`,
      message: `Queued ${selectedIds.length} Sanskrit recording${selectedIds.length === 1 ? '' : 's'} for "${sectionName}" via VEXYL Aryan.`,
      sectionName,
      status: 'info',
    });

    this.launchBulkQueueWorkers();
    return { ok: true, status: this.getBulkQueueStatus(), queuedCount: selectedIds.length };
  }

  /**
   * Starts automatic sequential section-by-section generation across ALL discovered sections
   * that still have missing/changed/failed Sanskrit items.
   */
  startAllSectionsGeneration(options?: {
    concurrency?: 1 | 2;
  }):
    | { ok: true; status: ReturnType<AudioLibraryStore['getBulkQueueStatus']>; sectionOrder: string[] }
    | { ok: false; error: string } {
    if (this.bulkWorkerRunning) {
      return {
        ok: false,
        error: `Background queue is already running (${this.bulkQueue.activeSection || this.bulkQueue.mode}).`,
      };
    }
    const quota = this.getProviderQuotaStatus();
    if (!quota.canGenerateNow) {
      return { ok: false, error: quota.statusMessage };
    }

    const summaries = this.getSectionSummaries();
    const sectionsWithWork = summaries
      .filter((s) => s.pending > 0 || s.failed > 0 || s.completed < s.total)
      .map((s) => s.sectionName);

    if (sectionsWithWork.length === 0) {
      this.emitNotification({
        eventType: 'all_sections_completed',
        title: 'All Sections Already Complete',
        message: 'Every Sanskrit section in ShabdaFun already has valid VEXYL recordings.',
        completionPct: 100,
        status: 'success',
      });
      return { ok: true, status: this.getBulkQueueStatus(), sectionOrder: [] };
    }

    const firstSection = sectionsWithWork[0];
    const firstIds = this.getSectionPendingAssetIds(firstSection, false);
    const now = new Date().toISOString();

    this.bulkQueue = {
      ...this.defaultBulkQueue(),
      status: 'running',
      mode: 'all-sections',
      scope: 'section',
      concurrency: options?.concurrency === 2 ? 2 : 1,
      onlySanskrit: true,
      sectionFilter: firstSection,
      activeSection: firstSection,
      sectionOrder: sectionsWithWork,
      completedSections: [],
      pausedSections: [],
      queueAssetIds: firstIds,
      cursorIndex: 0,
      totalQueued: firstIds.length,
      startedAt: now,
      updatedAt: now,
      finishedAt: null,
    };
    this.bulkPauseRequested = false;
    this.consecutiveBulkFailures = 0;
    this.persistBulkQueue();

    this.emitNotification({
      eventType: 'section_started',
      title: `All-Sections Queue Started (${sectionsWithWork.length} sections)`,
      message: `Starting section 1/${sectionsWithWork.length}: "${firstSection}" (${firstIds.length} items).`,
      sectionName: firstSection,
      status: 'info',
    });

    this.launchBulkQueueWorkers();
    return { ok: true, status: this.getBulkQueueStatus(), sectionOrder: sectionsWithWork };
  }

  /**
   * Automatically enqueues newly added or changed Sanskrit items from content mutations and
   * starts the background worker immediately if idle.
   */
  enqueueAutoSyncItems(assetIds: string[]): number {
    const uniqueValid = Array.from(new Set(assetIds)).filter((id) => {
      const a = this.getAssetById(id);
      if (!a || a.kind === 'sfx' || a.languageCode !== 'sa') return false;
      if (a.needsRegeneration) return true;
      return !a.fileLocation || a.approvalStatus === 'rejected' || a.approvalStatus === 'outdated';
    });
    if (uniqueValid.length === 0) return 0;

    const now = new Date().toISOString();
    const quota = this.getProviderQuotaStatus();

    if (this.bulkWorkerRunning) {
      const remainingSet = new Set(this.bulkQueue.queueAssetIds.slice(this.bulkQueue.cursorIndex));
      let appended = 0;
      for (const id of uniqueValid) {
        if (!remainingSet.has(id)) {
          this.bulkQueue.queueAssetIds.push(id);
          remainingSet.add(id);
          appended += 1;
        }
      }
      if (appended > 0) {
        this.bulkQueue.totalQueued = this.bulkQueue.queueAssetIds.length;
        this.bulkQueue.updatedAt = now;
        this.persistBulkQueue();
      }
      return appended;
    }

    // If paused with remaining items, append so nothing is lost
    if (
      this.bulkQueue.status === 'paused' &&
      this.bulkQueue.cursorIndex < this.bulkQueue.queueAssetIds.length
    ) {
      const remainingSet = new Set(this.bulkQueue.queueAssetIds.slice(this.bulkQueue.cursorIndex));
      let appended = 0;
      for (const id of uniqueValid) {
        if (!remainingSet.has(id)) {
          this.bulkQueue.queueAssetIds.push(id);
          remainingSet.add(id);
          appended += 1;
        }
      }
      if (appended > 0) {
        this.bulkQueue.totalQueued = this.bulkQueue.queueAssetIds.length;
        this.bulkQueue.updatedAt = now;
        this.persistBulkQueue();
      }
      return appended;
    }

    this.bulkQueue = {
      ...this.defaultBulkQueue(),
      status: quota.canGenerateNow ? 'running' : 'paused',
      mode: 'auto-sync',
      scope: 'auto-sync',
      concurrency: 1,
      onlySanskrit: true,
      activeSection: this.getAssetById(uniqueValid[0])?.section || 'Custom Studio Content',
      queueAssetIds: uniqueValid,
      cursorIndex: 0,
      totalQueued: uniqueValid.length,
      startedAt: now,
      updatedAt: now,
      finishedAt: null,
    };
    this.bulkPauseRequested = false;
    this.consecutiveBulkFailures = 0;
    this.persistBulkQueue();

    this.emitNotification({
      eventType: 'auto_sync_enqueued',
      title: `Auto-Sync Queued ${uniqueValid.length} Updated Item${uniqueValid.length === 1 ? '' : 's'}`,
      message: quota.canGenerateNow
        ? `Detected ${uniqueValid.length} new or edited Sanskrit item${uniqueValid.length === 1 ? '' : 's'} — generating in background via VEXYL Aryan.`
        : `Detected ${uniqueValid.length} new or edited Sanskrit item${uniqueValid.length === 1 ? '' : 's'} — queued for generation once VEXYL is available.`,
      sectionName: this.bulkQueue.activeSection,
      status: 'info',
    });

    if (quota.canGenerateNow) {
      this.launchBulkQueueWorkers();
    }
    return uniqueValid.length;
  }

  /**
   * Called once on backend server startup to automatically resume unfinished persisted jobs
   * without duplicating completed recordings.
   */
  resumePendingWorkAfterRestart(): { resumed: boolean; remaining: number; activeSection: string | null } {
    if (!this.pendingAutoResumeAfterRestart || this.bulkWorkerRunning) {
      return { resumed: false, remaining: 0, activeSection: this.bulkQueue.activeSection };
    }
    this.pendingAutoResumeAfterRestart = false;

    const remainingInSection = Math.max(0, this.bulkQueue.queueAssetIds.length - this.bulkQueue.cursorIndex);
    const remainingSections =
      this.bulkQueue.mode === 'all-sections'
        ? this.bulkQueue.sectionOrder.filter((s) => !this.bulkQueue.completedSections.includes(s))
        : [];

    if (remainingInSection === 0 && remainingSections.length === 0) {
      return { resumed: false, remaining: 0, activeSection: null };
    }

    const quota = this.getProviderQuotaStatus();
    if (!quota.canGenerateNow) {
      this.emitNotification({
        eventType: 'vexyl_unavailable',
        title: 'Auto-Resume Deferred — VEXYL Unavailable',
        message: `Unfinished audio job (${remainingInSection} items remaining) could not auto-resume on restart because VEXYL is unavailable: ${quota.statusMessage}`,
        sectionName: this.bulkQueue.activeSection,
        status: 'warning',
      });
      return { resumed: false, remaining: remainingInSection, activeSection: this.bulkQueue.activeSection };
    }

    this.bulkQueue.wasResumedAfterRestart = true;
    this.bulkQueue.status = 'running';
    this.bulkQueue.finishedAt = null;
    this.bulkQueue.updatedAt = new Date().toISOString();
    this.bulkPauseRequested = false;
    this.persistBulkQueue();

    this.emitNotification({
      eventType: 'resumed_after_restart',
      title: 'Background Audio Queue Auto-Resumed',
      message: `Resumed persisted VEXYL generation after server restart (${remainingInSection} item${remainingInSection === 1 ? '' : 's'} remaining${this.bulkQueue.activeSection ? ` in "${this.bulkQueue.activeSection}"` : ''}).`,
      sectionName: this.bulkQueue.activeSection,
      status: 'info',
    });

    this.launchBulkQueueWorkers();
    return { resumed: true, remaining: remainingInSection, activeSection: this.bulkQueue.activeSection };
  }

  getBulkQueueStatus() {
    const remaining = Math.max(0, this.bulkQueue.queueAssetIds.length - this.bulkQueue.cursorIndex);
    const total = this.bulkQueue.queueAssetIds.length;
    const progressPercent = total > 0 ? Math.min(100, Math.round((this.bulkQueue.cursorIndex / total) * 100)) : 0;
    return {
      ...this.bulkQueue,
      completedCount: this.bulkQueue.completedIds.length,
      skippedCount: this.bulkQueue.skippedIds.length,
      failedCount: this.bulkQueue.failedItems.length,
      remainingCount: remaining,
      progressPercent,
      workerActive: this.bulkWorkerRunning,
    };
  }

  /**
   * Starts a persisted, resumable background bulk generation queue for ShabdaFun's Sanskrit audio library.
   * Never overwrites already-approved or already-stored valid recordings.
   */
  startBulkQueue(options?: {
    scope?: BulkQueueState['scope'];
    batchLimit?: number;
    concurrency?: 1 | 2;
    onlySanskrit?: boolean;
    section?: string;
    contentType?: AudioContentType;
  }): { ok: true; status: ReturnType<AudioLibraryStore['getBulkQueueStatus']> } | { ok: false; error: string } {
    if (this.bulkWorkerRunning) {
      return {
        ok: false,
        error: 'Bulk generation queue is already running. Pause it before starting a new queue.',
      };
    }

    const quota = this.getProviderQuotaStatus();
    if (!quota.canGenerateNow) {
      return { ok: false, error: quota.statusMessage };
    }

    const scope: BulkQueueState['scope'] = options?.scope ?? 'missing-sanskrit';
    const onlySanskrit = options?.onlySanskrit !== false;
    const concurrency: 1 | 2 = options?.concurrency === 2 ? 2 : 1;

    const feedbackIds = new Set(ALL_FROG_FEEDBACK_EXPRESSIONS.map((e) => e.assetId));
    const candidates = this.assets.filter((a) => {
      if (a.kind === 'sfx') return false;
      if (onlySanskrit && a.languageCode !== 'sa') return false;
      if (options?.section && options.section !== 'all' && (a.section || a.category) !== options.section) {
        return false;
      }
      if (options?.contentType) {
        const ct =
          a.contentType ??
          classifyAudioContentType({ sourceText: a.sourceText, kind: a.kind, category: a.category });
        if (ct !== options.contentType) return false;
      }
      if (scope === 'feedback') {
        return (
          feedbackIds.has(a.id) &&
          (Boolean(a.needsRegeneration) || !a.fileLocation || a.approvalStatus === 'rejected' || a.approvalStatus === 'outdated')
        );
      }
      if (scope === 'failed') {
        return a.generationStatus === 'failed' && a.approvalStatus !== 'approved';
      }
      if (a.needsRegeneration) return true;
      // Never overwrite approved or already-stored valid recordings automatically
      if (a.fileLocation && a.approvalStatus !== 'rejected' && a.approvalStatus !== 'outdated') {
        return false;
      }
      return true;
    });

    const contentTypeRank: Record<AudioContentType, number> = {
      feedback: 0,
      word: 1,
      question: 2,
      answer: 3,
      sentence: 4,
      instruction: 5,
      other: 6,
    };

    candidates.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      const ctA = a.contentType ?? classifyAudioContentType({ sourceText: a.sourceText, kind: a.kind, category: a.category });
      const ctB = b.contentType ?? classifyAudioContentType({ sourceText: b.sourceText, kind: b.kind, category: b.category });
      if (contentTypeRank[ctA] !== contentTypeRank[ctB]) return contentTypeRank[ctA] - contentTypeRank[ctB];
      if (a.requestCount !== b.requestCount) return b.requestCount - a.requestCount;
      return a.id.localeCompare(b.id);
    });

    const limit =
      typeof options?.batchLimit === 'number' && Number.isFinite(options.batchLimit) && options.batchLimit > 0
        ? Math.floor(options.batchLimit)
        : scope === 'sample'
          ? 8
          : candidates.length;

    const selectedIds = candidates.slice(0, limit).map((a) => a.id);
    const now = new Date().toISOString();
    const sectionFilter = options?.section && options.section !== 'all' ? options.section : null;

    this.bulkQueue = {
      ...this.defaultBulkQueue(),
      status: selectedIds.length > 0 ? 'running' : 'completed',
      mode: sectionFilter ? 'single-section' : 'manual',
      scope,
      concurrency,
      onlySanskrit,
      sectionFilter,
      activeSection: sectionFilter,
      sectionOrder: sectionFilter ? [sectionFilter] : [],
      contentTypeFilter: options?.contentType ?? null,
      queueAssetIds: selectedIds,
      cursorIndex: 0,
      totalQueued: selectedIds.length,
      startedAt: now,
      updatedAt: now,
      finishedAt: selectedIds.length === 0 ? now : null,
    };
    this.bulkPauseRequested = false;
    this.consecutiveBulkFailures = 0;
    this.persistBulkQueue();

    if (selectedIds.length > 0) {
      this.launchBulkQueueWorkers();
    }

    return { ok: true, status: this.getBulkQueueStatus() };
  }

  pauseBulkQueue(sectionName?: string) {
    if (sectionName && !this.bulkQueue.pausedSections.includes(sectionName)) {
      this.bulkQueue.pausedSections.push(sectionName);
    }
    if (this.bulkWorkerRunning || this.bulkQueue.status === 'running') {
      this.bulkPauseRequested = true;
      this.bulkQueue.status = 'paused';
      this.bulkQueue.updatedAt = new Date().toISOString();
      this.persistBulkQueue();
    }
    return this.getBulkQueueStatus();
  }

  resumeBulkQueue(sectionName?: string):
    | { ok: true; status: ReturnType<AudioLibraryStore['getBulkQueueStatus']> }
    | { ok: false; error: string } {
    if (sectionName) {
      this.bulkQueue.pausedSections = this.bulkQueue.pausedSections.filter((s) => s !== sectionName);
    }
    if (this.bulkWorkerRunning) {
      return { ok: true, status: this.getBulkQueueStatus() };
    }
    const hasRemainingItems =
      this.bulkQueue.queueAssetIds.length > 0 &&
      this.bulkQueue.cursorIndex < this.bulkQueue.queueAssetIds.length;
    const hasRemainingSections =
      this.bulkQueue.mode === 'all-sections' &&
      this.bulkQueue.sectionOrder.some((s) => !this.bulkQueue.completedSections.includes(s));

    if (!hasRemainingItems && !hasRemainingSections) {
      if (sectionName) {
        const startRes = this.startSectionGeneration(sectionName);
        if (startRes.ok) return { ok: true, status: startRes.status };
        return startRes;
      }
      return { ok: false, error: 'No paused items remaining in bulk queue. Start a new section or bulk queue instead.' };
    }
    const quota = this.getProviderQuotaStatus();
    if (!quota.canGenerateNow) {
      return { ok: false, error: quota.statusMessage };
    }
    this.bulkPauseRequested = false;
    this.consecutiveBulkFailures = 0;
    this.bulkQueue.status = 'running';
    this.bulkQueue.finishedAt = null;
    this.bulkQueue.updatedAt = new Date().toISOString();
    this.persistBulkQueue();
    this.launchBulkQueueWorkers();
    return { ok: true, status: this.getBulkQueueStatus() };
  }

  retryFailedBulkQueue(sectionName?: string):
    | { ok: true; status: ReturnType<AudioLibraryStore['getBulkQueueStatus']> }
    | { ok: false; error: string } {
    if (sectionName) {
      const res = this.startSectionGeneration(sectionName, {
        concurrency: this.bulkQueue.concurrency,
        retryFailedOnly: true,
      });
      if (res.ok) return { ok: true, status: res.status };
      return res;
    }
    return this.startBulkQueue({
      scope: 'failed',
      concurrency: this.bulkQueue.concurrency,
      onlySanskrit: this.bulkQueue.onlySanskrit,
    });
  }

  /**
   * Appends newly detected missing Sanskrit content IDs into the active or paused bulk queue
   * without duplicating existing entries or overwriting approved audio.
   */
  enqueueNewMissingSanskritItems(assetIds: string[]): number {
    if (!assetIds.length) return 0;
    const existingSet = new Set(this.bulkQueue.queueAssetIds);
    let added = 0;
    for (const id of assetIds) {
      const asset = this.getAssetById(id);
      if (!asset || asset.kind === 'sfx' || asset.languageCode !== 'sa') continue;
      if (
        !asset.needsRegeneration &&
        asset.fileLocation &&
        asset.approvalStatus !== 'rejected' &&
        asset.approvalStatus !== 'outdated'
      ) {
        continue;
      }
      if (existingSet.has(id)) continue;
      this.bulkQueue.queueAssetIds.push(id);
      existingSet.add(id);
      added += 1;
    }
    if (added > 0) {
      this.bulkQueue.totalQueued = this.bulkQueue.queueAssetIds.length;
      this.bulkQueue.updatedAt = new Date().toISOString();
      if (this.bulkQueue.status === 'completed') {
        this.bulkQueue.status = 'paused';
        this.bulkQueue.finishedAt = null;
      }
      this.persistBulkQueue();
    }
    return added;
  }

  private launchBulkQueueWorkers(): void {
    if (this.bulkWorkerRunning) return;
    this.bulkWorkerRunning = true;

    const workerCount = this.bulkQueue.concurrency === 2 ? 2 : 1;
    const runSingleWorker = async () => {
      while (!this.bulkPauseRequested) {
        const idx = this.bulkQueue.cursorIndex;
        if (idx >= this.bulkQueue.queueAssetIds.length) break;
        this.bulkQueue.cursorIndex = idx + 1;
        const assetId = this.bulkQueue.queueAssetIds[idx];
        const asset = this.getAssetById(assetId);
        if (!asset) {
          this.bulkQueue.skippedIds.push(assetId);
          this.bulkQueue.updatedAt = new Date().toISOString();
          this.persistBulkQueue();
          continue;
        }

        // Strict duplicate/overwrite guard — bypass ONLY when explicitly flagged needsRegeneration or selected scope
        const allowOverwrite = Boolean(asset.needsRegeneration) || this.bulkQueue.scope === 'selected';
        if (
          !allowOverwrite &&
          asset.fileLocation &&
          (asset.approvalStatus === 'approved' ||
            (this.bulkQueue.scope !== 'failed' && asset.approvalStatus === 'pending_review'))
        ) {
          const buf = this.readAssetBuffer(asset);
          if (buf && buf.length >= 64) {
            this.bulkQueue.skippedIds.push(assetId);
            this.bulkQueue.updatedAt = new Date().toISOString();
            this.persistBulkQueue();
            continue;
          }
        }

        this.bulkQueue.currentAssetIds.push(asset.id);
        this.bulkQueue.currentSourceTexts.push(asset.sourceText);
        this.bulkQueue.updatedAt = new Date().toISOString();
        this.persistBulkQueue();

        try {
          const res = await this.enqueueControlledGeneration(
            asset,
            APPROVED_VOICE_CONFIG.voiceId,
            Boolean(asset.fileLocation) || allowOverwrite,
          );
          if (res.ok) {
            this.consecutiveBulkFailures = 0;
            this.bulkQueue.completedIds.push(asset.id);
          } else {
            this.consecutiveBulkFailures += 1;
            this.bulkQueue.retryCounts[asset.id] = (this.bulkQueue.retryCounts[asset.id] ?? 0) + 1;
            this.bulkQueue.failedItems.push({
              assetId: asset.id,
              sourceText: asset.sourceText,
              message: res.message,
              at: new Date().toISOString(),
            });
            if (this.bulkQueue.failedItems.length > 200) {
              this.bulkQueue.failedItems.shift();
            }
            if (
              this.consecutiveBulkFailures >= 3 &&
              /unreachable|ECONNREFUSED|timeout|502|503|504|unavailable|WebSocket/i.test(res.message)
            ) {
              this.bulkPauseRequested = true;
              this.emitNotification({
                eventType: 'vexyl_unavailable',
                title: 'VEXYL TTS Server Unavailable — Queue Paused',
                message: `Paused background generation after ${this.consecutiveBulkFailures} consecutive VEXYL errors: ${res.message}`,
                sectionName: this.bulkQueue.activeSection,
                status: 'error',
              });
            }
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unexpected bulk generation error';
          this.consecutiveBulkFailures += 1;
          this.bulkQueue.retryCounts[asset.id] = (this.bulkQueue.retryCounts[asset.id] ?? 0) + 1;
          this.bulkQueue.failedItems.push({
            assetId: asset.id,
            sourceText: asset.sourceText,
            message: msg,
            at: new Date().toISOString(),
          });
        } finally {
          this.bulkQueue.currentAssetIds = this.bulkQueue.currentAssetIds.filter((x) => x !== asset.id);
          this.bulkQueue.currentSourceTexts = this.bulkQueue.currentSourceTexts.filter(
            (x) => x !== asset.sourceText,
          );
          this.bulkQueue.updatedAt = new Date().toISOString();
          this.persistBulkQueue();
        }
      }
    };

    void (async () => {
      let shouldAdvanceNextSection = false;
      try {
        await Promise.all(Array.from({ length: workerCount }, () => runSingleWorker()));
      } finally {
        this.bulkWorkerRunning = false;
        this.bulkQueue.currentAssetIds = [];
        this.bulkQueue.currentSourceTexts = [];
        const now = new Date().toISOString();
        this.bulkQueue.updatedAt = now;

        const finishedCurrentBatch = this.bulkQueue.cursorIndex >= this.bulkQueue.queueAssetIds.length;
        if (this.bulkPauseRequested && !finishedCurrentBatch) {
          this.bulkQueue.status = 'paused';
        } else if (finishedCurrentBatch) {
          const finishedSection = this.bulkQueue.activeSection;
          const batchFailedCount = this.bulkQueue.failedItems.length;
          const batchCompletedCount = this.bulkQueue.completedIds.length;

          if (finishedSection && !this.bulkQueue.completedSections.includes(finishedSection)) {
            this.bulkQueue.completedSections.push(finishedSection);
          }

          if (finishedSection && (this.bulkQueue.mode === 'single-section' || this.bulkQueue.mode === 'all-sections')) {
            const secSummary = this.getSectionSummaries().find((s) => s.sectionName === finishedSection);
            this.emitNotification({
              eventType: batchFailedCount > 0 && batchCompletedCount === 0 ? 'batch_failed' : 'section_completed',
              title:
                batchFailedCount > 0 && batchCompletedCount === 0
                  ? `Section Failed: ${finishedSection}`
                  : `Section Completed: ${finishedSection}`,
              message: `Finished "${finishedSection}": ${batchCompletedCount} generated, ${this.bulkQueue.skippedIds.length} skipped, ${batchFailedCount} failed.`,
              sectionName: finishedSection,
              completionPct: secSummary?.completionPct,
              status: batchFailedCount > 0 ? (batchCompletedCount > 0 ? 'warning' : 'error') : 'success',
            });
          } else if (batchFailedCount > 0) {
            this.emitNotification({
              eventType: 'batch_failed',
              title: 'Background Audio Batch Completed With Failures',
              message: `${batchCompletedCount} generated, ${batchFailedCount} failed. Use Retry Failed in Developer Panel.`,
              sectionName: finishedSection,
              status: batchCompletedCount > 0 ? 'warning' : 'error',
            });
          } else if (batchCompletedCount > 0 && (this.bulkQueue.mode === 'auto-sync' || this.bulkQueue.mode === 'selected')) {
            this.emitNotification({
              eventType: 'section_completed',
              title:
                this.bulkQueue.mode === 'auto-sync'
                  ? 'Auto-Synced Audio Ready'
                  : 'Selected Audio Regenerated',
              message: `Generated ${batchCompletedCount} VEXYL Aryan recording${batchCompletedCount === 1 ? '' : 's'} cleanly.`,
              sectionName: finishedSection,
              status: 'success',
            });
          }

          // In all-sections mode, automatically advance to the next remaining section!
          if (!this.bulkPauseRequested && this.bulkQueue.mode === 'all-sections') {
            const nextSection = this.bulkQueue.sectionOrder.find(
              (s) => !this.bulkQueue.completedSections.includes(s) && !this.bulkQueue.pausedSections.includes(s),
            );
            if (nextSection) {
              const nextIds = this.getSectionPendingAssetIds(nextSection, false);
              if (nextIds.length > 0) {
                this.bulkQueue.activeSection = nextSection;
                this.bulkQueue.sectionFilter = nextSection;
                this.bulkQueue.queueAssetIds = nextIds;
                this.bulkQueue.cursorIndex = 0;
                this.bulkQueue.totalQueued = nextIds.length;
                this.bulkQueue.completedIds = [];
                this.bulkQueue.skippedIds = [];
                this.bulkQueue.failedItems = [];
                this.bulkQueue.status = 'running';
                this.bulkQueue.finishedAt = null;
                this.emitNotification({
                  eventType: 'section_started',
                  title: `Starting Next Section: ${nextSection}`,
                  message: `Automatically advancing to "${nextSection}" (${nextIds.length} Sanskrit items remaining).`,
                  sectionName: nextSection,
                  status: 'info',
                });
                shouldAdvanceNextSection = true;
              } else {
                this.bulkQueue.completedSections.push(nextSection);
                shouldAdvanceNextSection = this.bulkQueue.sectionOrder.some(
                  (s) => !this.bulkQueue.completedSections.includes(s),
                );
                if (!shouldAdvanceNextSection) {
                  this.bulkQueue.status = 'completed';
                  this.bulkQueue.finishedAt = now;
                  this.emitNotification({
                    eventType: 'all_sections_completed',
                    title: 'All Sections Audio Generation Finished',
                    message: `Completed all ${this.bulkQueue.sectionOrder.length} scheduled Sanskrit sections via VEXYL Aryan.`,
                    sectionName: null,
                    status: 'success',
                  });
                }
              }
            } else {
              this.bulkQueue.status = 'completed';
              this.bulkQueue.finishedAt = now;
              this.emitNotification({
                eventType: 'all_sections_completed',
                title: 'All Sections Audio Generation Finished',
                message: `Completed all ${this.bulkQueue.sectionOrder.length} scheduled Sanskrit sections via VEXYL Aryan.`,
                sectionName: null,
                status: 'success',
              });
            }
          } else {
            this.bulkQueue.status = 'completed';
            this.bulkQueue.finishedAt = now;
          }
        }
        this.persistBulkQueue();
        this.persistPublicManifest();
      }
      if (shouldAdvanceNextSection && !this.bulkPauseRequested) {
        this.launchBulkQueueWorkers();
      }
    })();
  }

  // =========================================================================
  // Library Integrity Verification & ZIP Archive Export
  // =========================================================================

  /**
   * Scans every catalog record against disk, verifies WAV headers & duration, recalculates
   * total storage used, refreshes `audio-manifest.json`, and returns a factual report.
   */
  verifyLibraryIntegrity(): LibraryVerificationReport {
    const now = new Date().toISOString();
    const sanskritByContentType: LibraryVerificationReport['sanskritByContentType'] = {
      word: { total: 0, storedValid: 0, pending: 0, failed: 0 },
      sentence: { total: 0, storedValid: 0, pending: 0, failed: 0 },
      question: { total: 0, storedValid: 0, pending: 0, failed: 0 },
      answer: { total: 0, storedValid: 0, pending: 0, failed: 0 },
      instruction: { total: 0, storedValid: 0, pending: 0, failed: 0 },
      feedback: { total: 0, storedValid: 0, pending: 0, failed: 0 },
      other: { total: 0, storedValid: 0, pending: 0, failed: 0 },
    };

    let totalSanskritEntries = 0;
    let totalEnglishSupportEntries = 0;
    let validStoredFiles = 0;
    let validSanskritStoredFiles = 0;
    let vexylStoredFiles = 0;
    let googleRecordingsRemaining = 0;
    let missingFiles = 0;
    let failedItems = 0;
    let pendingItems = 0;
    let totalStorageBytes = 0;
    let totalDurationSec = 0;
    const corruptFiles: Array<{ assetId: string; fileLocation: string; reason: string }> = [];

    for (const asset of this.assets) {
      const ct =
        asset.contentType ??
        classifyAudioContentType({
          sourceText: asset.sourceText,
          kind: asset.kind,
          category: asset.category,
        });
      asset.contentType = ct;

      const isSanskritContent = asset.languageCode === 'sa' && asset.kind !== 'sfx';
      if (isSanskritContent) {
        totalSanskritEntries += 1;
        sanskritByContentType[ct].total += 1;
      } else if (asset.languageCode !== 'sa') {
        totalEnglishSupportEntries += 1;
      }

      if (!asset.fileLocation) {
        missingFiles += 1;
        if (asset.generationStatus === 'failed') {
          failedItems += 1;
          if (isSanskritContent) sanskritByContentType[ct].failed += 1;
        } else {
          pendingItems += 1;
          if (isSanskritContent) sanskritByContentType[ct].pending += 1;
        }
        continue;
      }

      if (asset.kind !== 'sfx' && isGoogleGeneratedAsset(asset)) {
        googleRecordingsRemaining += 1;
      }

      const fullPath = this.resolveSafeFilePath(asset.fileLocation);
      if (!fullPath || !fs.existsSync(fullPath)) {
        corruptFiles.push({
          assetId: asset.id,
          fileLocation: asset.fileLocation,
          reason: 'File missing on disk',
        });
        missingFiles += 1;
        if (isSanskritContent) sanskritByContentType[ct].pending += 1;
        continue;
      }

      try {
        const buf = fs.readFileSync(fullPath);
        const fmt = detectAudioFormatFromMagicBytes(buf);
        if (!fmt) {
          corruptFiles.push({
            assetId: asset.id,
            fileLocation: asset.fileLocation,
            reason: 'Unrecognized audio magic bytes',
          });
          failedItems += 1;
          if (isSanskritContent) sanskritByContentType[ct].failed += 1;
          continue;
        }

        if (fmt === 'wav') {
          const wav = parseWavHeader(buf);
          if (!wav.valid) {
            corruptFiles.push({
              assetId: asset.id,
              fileLocation: asset.fileLocation,
              reason: wav.reason || 'Invalid WAV header',
            });
            failedItems += 1;
            if (isSanskritContent) sanskritByContentType[ct].failed += 1;
            continue;
          }
          asset.durationSec = wav.durationSec;
          asset.sampleRate = wav.sampleRate;
          totalDurationSec += wav.durationSec;
        }

        asset.fileFormat = fmt;
        asset.fileSizeBytes = buf.length;
        asset.filename = path.basename(asset.fileLocation);
        asset.lastVerifiedAt = now;
        totalStorageBytes += buf.length;
        validStoredFiles += 1;
        if (asset.providerId === 'vexyl-tts') {
          vexylStoredFiles += 1;
        }
        if (isSanskritContent) {
          validSanskritStoredFiles += 1;
          sanskritByContentType[ct].storedValid += 1;
        }
      } catch (err) {
        corruptFiles.push({
          assetId: asset.id,
          fileLocation: asset.fileLocation,
          reason: err instanceof Error ? err.message : 'Read failure',
        });
        failedItems += 1;
        if (isSanskritContent) sanskritByContentType[ct].failed += 1;
      }
    }

    this.persistCatalog();

    return {
      verifiedAt: now,
      totalCatalogEntries: this.assets.length,
      totalSanskritEntries,
      totalEnglishSupportEntries,
      sanskritByContentType,
      validStoredFiles,
      validSanskritStoredFiles,
      vexylStoredFiles,
      googleRecordingsRemaining,
      corruptFiles,
      missingFiles,
      failedItems,
      pendingItems,
      totalStorageBytes,
      totalDurationSec: Number(totalDurationSec.toFixed(2)),
      storageLocations: [SHABDAFUN_AUDIO_ROOT, APPROVED_VOICE_CONFIG.legacyStorageRoot],
      manifestPath: `${SHABDAFUN_AUDIO_ROOT}/manifest/audio-manifest.json`,
    };
  }

  getExportZipInfo(): {
    exists: boolean;
    fileCount: number;
    totalBytes: number;
    createdAt: string | null;
    downloadEndpoint: string;
  } {
    const exists = fs.existsSync(this.exportZipPath);
    if (!exists) {
      return {
        exists: false,
        fileCount: 0,
        totalBytes: 0,
        createdAt: null,
        downloadEndpoint: '/api/admin/audio/export-zip',
      };
    }
    try {
      const stat = fs.statSync(this.exportZipPath);
      return {
        exists: true,
        fileCount: this.lastZipResult?.fileCount ?? 0,
        totalBytes: stat.size,
        createdAt: this.lastZipResult?.createdAt ?? stat.mtime.toISOString(),
        downloadEndpoint: '/api/admin/audio/export-zip',
      };
    } catch {
      return {
        exists: false,
        fileCount: 0,
        totalBytes: 0,
        createdAt: null,
        downloadEndpoint: '/api/admin/audio/export-zip',
      };
    }
  }

  /**
   * Verifies every stored recording on disk and builds a standards-compliant ZIP archive
   * containing all verified WAV/audio files organized by folder + `manifest/audio-manifest.json`.
   */
  buildLibraryZipArchive(): {
    zip: ZipArchiveResult;
    verification: LibraryVerificationReport;
  } {
    const verification = this.verifyLibraryIntegrity();
    const entries: ZipInputEntry[] = [];
    const seenZipNames = new Set<string>();

    for (const asset of this.assets) {
      if (!asset.fileLocation) continue;
      if (asset.approvalStatus === 'rejected' || asset.approvalStatus === 'outdated') continue;
      const fullPath = this.resolveSafeFilePath(asset.fileLocation);
      if (!fullPath || !fs.existsSync(fullPath)) continue;
      try {
        const buf = fs.readFileSync(fullPath);
        const fmt = detectAudioFormatFromMagicBytes(buf);
        if (!fmt) continue;
        if (fmt === 'wav' && !parseWavHeader(buf).valid) continue;

        const bucket = resolveShabdafunAudioBucket(asset);
        const baseName = path.basename(asset.fileLocation);
        let zipEntryName = `shabdafun-audio/${bucket}/${baseName}`;
        if (seenZipNames.has(zipEntryName)) {
          zipEntryName = `shabdafun-audio/${bucket}/${sanitizeAssetId(asset.id)}-${baseName}`;
        }
        seenZipNames.add(zipEntryName);
        entries.push({ name: zipEntryName, data: buf });
      } catch {
        // Skip unreadable file
      }
    }

    const manifestDoc = this.buildPersistentManifestDocument();
    const manifestBuf = Buffer.from(JSON.stringify(manifestDoc, null, 2), 'utf8');
    entries.push({
      name: 'shabdafun-audio/manifest/audio-manifest.json',
      data: manifestBuf,
    });

    const zip = createZipArchive(entries, this.exportZipPath);
    this.lastZipResult = zip;
    return { zip, verification };
  }

  /**
   * Returns the latest persisted Sanskrit Pronunciation Quality Evaluation report (if available).
   */
  getPronunciationQualityReport(): PronunciationQualityReport | null {
    if (this.lastPronunciationReport) {
      return this.lastPronunciationReport;
    }
    try {
      if (fs.existsSync(this.pronunciationQualityReportPath)) {
        const parsed = JSON.parse(
          fs.readFileSync(this.pronunciationQualityReportPath, 'utf8'),
        ) as PronunciationQualityReport;
        if (parsed && typeof parsed.totalTested === 'number') {
          this.lastPronunciationReport = parsed;
          return parsed;
        }
      }
    } catch {
      // Ignore corrupt report file; caller can run a fresh evaluation
    }
    return null;
  }

  /**
   * Runs the 7-criteria classical Sanskrit pronunciation quality evaluation over all
   * stored VEXYL Sanskrit recordings and persists the report to disk.
   */
  async runPronunciationQualityEvaluation(options?: {
    maxItems?: number;
    multimodalSampleLimit?: number;
  }): Promise<PronunciationQualityReport> {
    const report = await evaluateStoredSanskritLibrary({
      assets: this.assets,
      resolveFilePath: (loc) => this.resolveSafeFilePath(loc),
      maxItems: options?.maxItems,
      multimodalSampleLimit: options?.multimodalSampleLimit ?? 0,
    });
    this.lastPronunciationReport = report;
    try {
      fs.mkdirSync(this.libraryDir, { recursive: true });
      const tmpPath = `${this.pronunciationQualityReportPath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(report, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.pronunciationQualityReportPath);
    } catch {
      // Keep in-memory report even if disk persist fails
    }
    return report;
  }

  /**
   * Selectively regenerates ONLY recordings flagged as needing review in the pronunciation
   * quality report using the locked VEXYL TTS Aryan voice. Never overwrites approved
   * recordings unless `includeApproved: true` is explicitly passed by an authorized developer.
   */
  async regenerateFlaggedPronunciationAssets(options?: {
    assetIds?: string[];
    includeApproved?: boolean;
    maxToRegenerate?: number;
  }): Promise<{
    ok: boolean;
    attempted: number;
    succeeded: number;
    failed: number;
    skippedApproved: number;
    regeneratedIds: string[];
    errors: Array<{ assetId: string; message: string }>;
    report: PronunciationQualityReport;
  }> {
    const currentReport =
      this.getPronunciationQualityReport() ?? (await this.runPronunciationQualityEvaluation());

    const requestedIds =
      Array.isArray(options?.assetIds) && options.assetIds.length > 0
        ? new Set(options.assetIds)
        : null;

    const flaggedCandidates = currentReport.flaggedItems.filter((item) =>
      requestedIds ? requestedIds.has(item.assetId) : true,
    );

    const maxToRegenerate = Math.max(1, Math.min(50, options?.maxToRegenerate ?? 25));
    const includeApproved = Boolean(options?.includeApproved);

    let attempted = 0;
    let succeeded = 0;
    let failed = 0;
    let skippedApproved = 0;
    const regeneratedIds: string[] = [];
    const errors: Array<{ assetId: string; message: string }> = [];

    for (const item of flaggedCandidates) {
      if (attempted >= maxToRegenerate) break;
      const asset = this.getAssetById(item.assetId);
      if (!asset || asset.kind === 'sfx' || asset.languageCode !== 'sa') continue;

      if (asset.approvalStatus === 'approved' && !includeApproved) {
        skippedApproved += 1;
        continue;
      }

      attempted += 1;
      const outcome = await this.adminGenerateOrRegenerate(asset.id, APPROVED_VOICE_CONFIG.voiceId, {
        confirmOverwriteApproved: includeApproved,
      });
      if (outcome && outcome.ok) {
        succeeded += 1;
        regeneratedIds.push(asset.id);
      } else {
        failed += 1;
        errors.push({
          assetId: asset.id,
          message: outcome ? outcome.message : 'Asset not found or cannot be regenerated.',
        });
      }
    }

    const updatedReport = await this.runPronunciationQualityEvaluation();
    return {
      ok: failed === 0,
      attempted,
      succeeded,
      failed,
      skippedApproved,
      regeneratedIds,
      errors,
      report: updatedReport,
    };
  }
}
