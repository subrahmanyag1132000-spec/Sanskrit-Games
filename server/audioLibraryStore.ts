import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AudioAssetRecord,
  AudioBudgetSettings,
  AudioFileFormat,
  AudioPriority,
  MonthlyUsageRecord,
  ProviderQuotaStatus,
  SpeechLanguage,
  StudioVoiceName,
  TtsKind,
} from './audioTypes.ts';
import {
  computeLegacyV3Hash,
  computeStableCacheKey,
  detectAudioFormatFromMagicBytes,
  getMimeForFormat,
  getPronunciationProfile,
  normalizeSourceText,
  SEED_AUDIO_SPECS,
} from './audioTypes.ts';
import { getTtsProviderAdapter } from './ttsProviderAdapter.ts';
import {
  APPROVED_VOICE_CONFIG,
  AUDIO_STORAGE_FOLDERS,
  computeVersionedAssetKey,
  enforceApprovedVoiceId,
  resolveAudioStorageFolder,
  resolveLocaleForLanguage,
  type AudioStorageFolder,
} from './approvedVoiceConfig.ts';
import { createSeedAbhyasaExercises } from '../shared/abhyasaSeedData.ts';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB strict cap
const MAX_TRANSIENT_RETRIES = 2;
const LEARNER_IP_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const LEARNER_IP_MAX_NEW_GENS_PER_HOUR = 6; // Prevent any single learner from exhausting free quota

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
  readonly publicAudioDir: string;
  readonly legacyTtsCacheDir: string;

  private readonly catalogPath: string;
  private readonly usagePath: string;
  private readonly settingsPath: string;

  private assets: AudioAssetRecord[] = [];
  private usage: MonthlyUsageRecord;
  private settings: AudioBudgetSettings;

  // Startup migration & reconciliation audit summary
  private storageAudit = {
    preservedPreGenerated: 0,
    migratedKoreFiles: 0,
    quarantinedZephyrFiles: 0,
    reconciledMissingLinks: 0,
    lastReconciledAt: '',
  };

  // In-memory decoded/raw file LRU cache for fast repeat playback
  private memoryFileCache = new Map<string, Buffer>();
  private readonly maxMemoryEntries = 200;

  // Controlled sequential queue (concurrency = 1) + request deduplication
  private inFlightByCacheKey = new Map<string, Promise<ResolvePlaybackResult>>();
  private queueTail: Promise<void> = Promise.resolve();
  private activeQueueCount = 0;

  // Per-IP learner on-demand generation limiter
  private learnerIpGenWindow = new Map<string, { count: number; resetAt: number }>();

  constructor(rootDir: string) {
    this.libraryDir = path.resolve(rootDir, 'audio-library');
    this.filesDir = path.resolve(this.libraryDir, 'files');
    this.quarantineDir = path.resolve(this.libraryDir, 'quarantine-zephyr');
    this.publicAudioDir = path.resolve(rootDir, 'public', 'audio');
    this.legacyTtsCacheDir = path.resolve(rootDir, '.tts-cache');

    this.catalogPath = path.join(this.libraryDir, 'catalog.json');
    this.usagePath = path.join(this.libraryDir, 'usage.json');
    this.settingsPath = path.join(this.libraryDir, 'settings.json');

    fs.mkdirSync(this.filesDir, { recursive: true });
    this.ensureOrganizedPublicAudioFolders();

    this.settings = this.loadSettings();
    this.usage = this.loadUsage();
    this.assets = this.loadCatalog();
    this.seedInitialCatalog();
    this.reconcileAndMigrateStorage();
    this.persistCatalog();
    this.persistUsage();
    this.persistSettings();
  }

  private ensureOrganizedPublicAudioFolders(): void {
    fs.mkdirSync(this.publicAudioDir, { recursive: true });
    for (const folder of AUDIO_STORAGE_FOLDERS) {
      fs.mkdirSync(path.join(this.publicAudioDir, folder), { recursive: true });
    }
  }

  private defaultSettings(): AudioBudgetSettings {
    return {
      monthlySpendingLimitInr: 0,
      activeProviderId: 'gemini-free-tier',
      allowLearnerOnDemandFreeGeneration: true,
      conservativeDailyRequestCap: 18, // Conservative free-tier cap across the two Gemini free models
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
          activeProviderId:
            parsed.activeProviderId === 'manual-only' ? 'manual-only' : 'gemini-free-tier',
          allowLearnerOnDemandFreeGeneration:
            typeof parsed.allowLearnerOnDemandFreeGeneration === 'boolean'
              ? parsed.allowLearnerOnDemandFreeGeneration
              : defaults.allowLearnerOnDemandFreeGeneration,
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

  private persistCatalog(): void {
    try {
      fs.mkdirSync(this.libraryDir, { recursive: true });
      const tmpPath = `${this.catalogPath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.assets, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.catalogPath);
    } catch {
      // Ignore write issues in read-only env
    }
  }

  private persistUsage(): void {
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
    asset: Pick<AudioAssetRecord, 'id' | 'kind' | 'category' | 'linkedLesson' | 'sourceText'>,
    version: number,
    format: AudioFileFormat,
    buf: Buffer,
  ): { fileLocation: string; publicUrl: string; storageFolder: AudioStorageFolder } {
    const cleanId = sanitizeAssetId(asset.id) || crypto.randomBytes(6).toString('hex');
    const storageFolder = resolveAudioStorageFolder(asset);
    const folderDir = path.resolve(this.publicAudioDir, storageFolder);
    if (!folderDir.startsWith(this.publicAudioDir + path.sep)) {
      throw new Error('Resolved audio folder escaped confined public/audio directory.');
    }
    const filename = `${cleanId}-v${version}.${format}`;
    const resolved = path.resolve(folderDir, filename);
    if (!resolved.startsWith(folderDir + path.sep)) {
      throw new Error('Resolved audio path escaped confined storage directory.');
    }
    fs.mkdirSync(folderDir, { recursive: true });
    fs.writeFileSync(resolved, buf);
    const fileLocation = `public/audio/${storageFolder}/${filename}`;
    const publicUrl = `${APPROVED_VOICE_CONFIG.publicUrlPrefix}/${storageFolder}/${filename}`;
    this.putMemoryCache(fileLocation, buf);
    return { fileLocation, publicUrl, storageFolder };
  }

  /**
   * Reconciles catalog metadata against actual files on disk, organizes all genuine approved
   * Kore & frog audio into permanent `public/audio/<folder>/` storage, and quarantines any
   * accidental `Zephyr` recordings so they can never be served to learners.
   */
  private reconcileAndMigrateStorage(): void {
    const now = new Date().toISOString();
    let preservedPreGenerated = 0;
    let migratedKoreFiles = 0;
    let quarantinedZephyrFiles = 0;
    let reconciledMissingLinks = 0;

    // Step 1: Drop any accidental Zephyr-only catalog rows and quarantine their files
    const keptAssets: AudioAssetRecord[] = [];
    for (const asset of this.assets) {
      if (asset.voiceName === 'Zephyr') {
        if (asset.fileLocation) {
          const src = this.resolveSafeFilePath(asset.fileLocation);
          if (src && fs.existsSync(src)) {
            this.quarantineLegacyFile(src);
            quarantinedZephyrFiles += 1;
          }
        }
        continue;
      }
      keptAssets.push(asset);
    }
    this.assets = keptAssets;

    // Step 2: Preserve & organize pre-generated frog/companion assets into subfolders
    // while keeping root `public/audio/*.wav` files untouched for backward compatibility.
    const staticFileBySeedId = new Map<string, string>();
    for (const spec of SEED_AUDIO_SPECS) {
      if (spec.staticPublicFile) {
        staticFileBySeedId.set(spec.id, spec.staticPublicFile);
      }
    }

    // Track filenames in `audio-library/files/` that are verified genuine Kore recordings
    const verifiedLegacyKoreFilenames = new Set<string>([
      'p1-instr-namaste-v1.wav',
      'p2-vocab-gaja-v2.wav',
    ]);

    for (const asset of this.assets) {
      const folder = resolveAudioStorageFolder(asset);
      asset.storageFolder = folder;
      asset.resolvedLocale = resolveLocaleForLanguage(asset.languageCode);

      if (asset.kind === 'sfx') {
        asset.voiceName = APPROVED_VOICE_CONFIG.sfxVoiceId;
        asset.providerId = 'pregenerated-local';
        asset.modelId = 'bio-acoustic-sfx-v1';
      } else if (asset.generationStatus === 'uploaded') {
        asset.providerId = 'admin-upload';
        asset.modelId = asset.modelId || 'human-upload';
      } else {
        asset.voiceName = APPROVED_VOICE_CONFIG.voiceId;
        asset.providerId = APPROVED_VOICE_CONFIG.providerId;
        asset.modelId = APPROVED_VOICE_CONFIG.modelId;
      }

      // 2a. Organize the 5 pre-generated approved frog/companion WAVs into `frog-feedback/` and `sound-effects/`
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
          fs.mkdirSync(targetDir, { recursive: true });
          fs.copyFileSync(rootSrc, targetPath);
        }
        if (fs.existsSync(targetPath)) {
          const stat = fs.statSync(targetPath);
          asset.fileLocation = `public/audio/${folder}/${staticName}`;
          asset.publicUrl = `${APPROVED_VOICE_CONFIG.publicUrlPrefix}/${folder}/${staticName}`;
          asset.fileFormat = 'wav';
          asset.fileSizeBytes = stat.size;
          asset.generationStatus = 'pregenerated';
          asset.approvalStatus = 'approved';
          asset.lastVerifiedAt = asset.lastVerifiedAt || now;
          preservedPreGenerated += 1;
        }
      }

      // 2b. Recover & migrate genuine Kore recordings previously stored in `audio-library/files/`
      // Specifically recovers `p1-instr-namaste-v1.wav` and `p2-vocab-gaja-v2.wav` even when
      // `catalog.json` had stale `fileLocation` or outdated pointer, plus any existing Kore fileLocation.
      const candidateLegacyNames: Array<{ filename: string; version: number; autoApprove: boolean }> = [];
      if (asset.id === 'p1-instr-namaste') {
        candidateLegacyNames.push({ filename: 'p1-instr-namaste-v1.wav', version: 1, autoApprove: true });
      } else if (asset.id === 'p2-vocab-gaja') {
        candidateLegacyNames.push({ filename: 'p2-vocab-gaja-v2.wav', version: 2, autoApprove: true });
      } else if (asset.fileLocation && asset.fileLocation.startsWith('audio-library/files/')) {
        const base = path.basename(asset.fileLocation);
        candidateLegacyNames.push({
          filename: base,
          version: asset.audioVersion || 1,
          autoApprove: asset.approvalStatus === 'approved',
        });
      }

      for (const candidate of candidateLegacyNames) {
        const legacyFull = path.resolve(this.filesDir, candidate.filename);
        const targetFilename = candidate.filename;
        const targetPath = path.resolve(this.publicAudioDir, folder, targetFilename);

        // If already migrated into `public/audio/<folder>/`, link it cleanly
        if (
          targetPath.startsWith(this.publicAudioDir + path.sep) &&
          fs.existsSync(targetPath)
        ) {
          const stat = fs.statSync(targetPath);
          if (stat.size >= 64) {
            verifiedLegacyKoreFilenames.add(candidate.filename);
            asset.fileLocation = `public/audio/${folder}/${targetFilename}`;
            asset.publicUrl = `${APPROVED_VOICE_CONFIG.publicUrlPrefix}/${folder}/${targetFilename}`;
            asset.fileFormat = detectAudioFormatFromMagicBytes(fs.readFileSync(targetPath)) ?? 'wav';
            asset.fileSizeBytes = stat.size;
            asset.audioVersion = Math.max(asset.audioVersion || 1, candidate.version);
            asset.providerName = APPROVED_VOICE_CONFIG.providerDisplayName;
            asset.generationStatus = asset.generationStatus === 'uploaded' ? 'uploaded' : 'generated';
            if (candidate.autoApprove && asset.approvalStatus !== 'rejected') {
              asset.approvalStatus = 'approved';
              asset.lastVerifiedAt = asset.lastVerifiedAt || now;
            }
            break;
          }
        }

        // Otherwise migrate from `audio-library/files/` into permanent `public/audio/<folder>/`
        if (
          legacyFull.startsWith(this.filesDir + path.sep) &&
          fs.existsSync(legacyFull) &&
          targetPath.startsWith(this.publicAudioDir + path.sep)
        ) {
          try {
            const buf = fs.readFileSync(legacyFull);
            const detected = detectAudioFormatFromMagicBytes(buf);
            if (detected && buf.length >= 64) {
              fs.mkdirSync(path.dirname(targetPath), { recursive: true });
              fs.writeFileSync(targetPath, buf);
              verifiedLegacyKoreFilenames.add(candidate.filename);
              asset.fileLocation = `public/audio/${folder}/${targetFilename}`;
              asset.publicUrl = `${APPROVED_VOICE_CONFIG.publicUrlPrefix}/${folder}/${targetFilename}`;
              asset.fileFormat = detected;
              asset.fileSizeBytes = buf.length;
              asset.audioVersion = Math.max(asset.audioVersion || 1, candidate.version);
              asset.providerName = APPROVED_VOICE_CONFIG.providerDisplayName;
              asset.generationStatus = asset.generationStatus === 'uploaded' ? 'uploaded' : 'generated';
              if (candidate.autoApprove && asset.approvalStatus !== 'rejected') {
                asset.approvalStatus = 'approved';
                asset.lastVerifiedAt = asset.lastVerifiedAt || now;
              } else if (asset.approvalStatus === 'unreviewed' || asset.approvalStatus === 'outdated') {
                asset.approvalStatus = 'pending_review';
              }
              asset.lastError = null;
              migratedKoreFiles += 1;
              break;
            }
          } catch {
            // Fall through to disk verification
          }
        }
      }

      // 2c. Verify that any remaining `fileLocation` actually exists on disk
      if (asset.fileLocation) {
        const resolved = this.resolveSafeFilePath(asset.fileLocation);
        if (resolved && fs.existsSync(resolved)) {
          const stat = fs.statSync(resolved);
          if (stat.size >= 64) {
            asset.fileSizeBytes = stat.size;
            if (asset.fileLocation.startsWith('public/audio/')) {
              const rel = asset.fileLocation.slice('public/audio/'.length);
              asset.publicUrl = `${APPROVED_VOICE_CONFIG.publicUrlPrefix}/${rel}`;
            }
          } else {
            asset.fileLocation = null;
            asset.publicUrl = null;
            asset.fileFormat = null;
            asset.fileSizeBytes = 0;
            asset.generationStatus = 'missing';
            asset.approvalStatus = 'unreviewed';
            reconciledMissingLinks += 1;
          }
        } else {
          // Dangling link (file does not exist on disk): cleanly mark missing
          asset.fileLocation = null;
          asset.publicUrl = null;
          asset.fileFormat = null;
          asset.fileSizeBytes = 0;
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
      }

      // 2d. Compute stable versioned asset identifier incorporating provider + model + voice + profile + version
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

    // Step 3: Quarantine any unreferenced files sitting in `audio-library/files/`
    // (these are the 7 accidental Zephyr recordings from earlier sessions).
    try {
      if (fs.existsSync(this.filesDir)) {
        const entries = fs.readdirSync(this.filesDir);
        for (const entry of entries) {
          if (!entry.endsWith('.wav') && !entry.endsWith('.mp3') && !entry.endsWith('.ogg') && !entry.endsWith('.m4a')) {
            continue;
          }
          if (verifiedLegacyKoreFilenames.has(entry)) {
            continue;
          }
          const full = path.resolve(this.filesDir, entry);
          if (full.startsWith(this.filesDir + path.sep) && fs.statSync(full).isFile()) {
            this.quarantineLegacyFile(full);
            quarantinedZephyrFiles += 1;
          }
        }
      }
    } catch {
      // Ignore filesystem errors during quarantine sweep
    }

    this.storageAudit = {
      preservedPreGenerated,
      migratedKoreFiles,
      quarantinedZephyrFiles,
      reconciledMissingLinks,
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
      const voiceName = spec.voiceName ?? 'Kore';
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

      // 1. Check static pre-generated public/audio files
      if (spec.staticPublicFile) {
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

      // 2. Migrate any matching verified v3 WAV already sitting in `.tts-cache/`
      if (!fileLocation && spec.kind !== 'sfx') {
        const legacyHash = computeLegacyV3Hash({
          sourceText: normalized,
          languageCode: spec.languageCode,
          kind: spec.kind,
          voiceName,
        });
        const legacyPath = path.resolve(this.legacyTtsCacheDir, `${legacyHash}.wav`);
        if (
          legacyPath.startsWith(this.legacyTtsCacheDir + path.sep) &&
          fs.existsSync(legacyPath)
        ) {
          try {
            const buf = fs.readFileSync(legacyPath);
            const detected = detectAudioFormatFromMagicBytes(buf);
            if (detected && buf.length > 64) {
              const written = this.writeLibraryAudioFile(
                {
                  id: spec.id,
                  kind: spec.kind,
                  category: spec.category,
                  linkedLesson: spec.linkedLesson,
                  sourceText: normalized,
                },
                1,
                detected,
                buf,
              );
              fileLocation = written.fileLocation;
              fileFormat = detected;
              fileSizeBytes = buf.length;
              generationStatus = 'generated';
              approvalStatus = spec.autoApproveIfFoundInLegacyCache
                ? 'approved'
                : 'pending_review';
              providerName = APPROVED_VOICE_CONFIG.providerDisplayName;
              lastVerifiedAt = spec.autoApproveIfFoundInLegacyCache ? now : null;
            }
          } catch {
            // Leave missing if legacy file unreadable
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
    const voiceName: StudioVoiceName = 'Kore';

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

      let fileLocation: string | null = null;
      let fileFormat: AudioFileFormat | null = null;
      let fileSizeBytes = 0;
      let generationStatus: AudioAssetRecord['generationStatus'] = 'missing';
      let approvalStatus: AudioAssetRecord['approvalStatus'] = 'unreviewed';
      let providerName = 'none';

      const legacyHash = computeLegacyV3Hash({
        sourceText: normalized,
        languageCode: 'sa',
        kind: params.kind,
        voiceName,
      });
      const legacyPath = path.resolve(this.legacyTtsCacheDir, `${legacyHash}.wav`);
      if (
        legacyPath.startsWith(this.legacyTtsCacheDir + path.sep) &&
        fs.existsSync(legacyPath)
      ) {
        try {
          const buf = fs.readFileSync(legacyPath);
          const detected = detectAudioFormatFromMagicBytes(buf);
          if (detected && buf.length > 64) {
            const written = this.writeLibraryAudioFile(
              {
                id,
                kind: params.kind,
                category: params.category,
                linkedLesson: params.linkedLesson,
                sourceText: normalized,
              },
              1,
              detected,
              buf,
            );
            fileLocation = written.fileLocation;
            fileFormat = detected;
            fileSizeBytes = buf.length;
            generationStatus = 'generated';
            approvalStatus = 'pending_review';
            providerName = APPROVED_VOICE_CONFIG.providerDisplayName;
          }
        } catch {
          // Leave missing if legacy file unreadable
        }
      }

      const record: AudioAssetRecord = {
        id,
        sourceText: normalized,
        languageCode: 'sa',
        kind: params.kind,
        priority: params.priority,
        category: params.category,
        linkedLesson: params.linkedLesson,
        voiceName,
        providerName,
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
      activeProviderId:
        patch.activeProviderId === 'manual-only'
          ? 'manual-only'
          : patch.activeProviderId === 'gemini-free-tier'
            ? 'gemini-free-tier'
            : this.settings.activeProviderId,
      allowLearnerOnDemandFreeGeneration:
        typeof patch.allowLearnerOnDemandFreeGeneration === 'boolean'
          ? patch.allowLearnerOnDemandFreeGeneration
          : this.settings.allowLearnerOnDemandFreeGeneration,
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

    return {
      approvedVoice: APPROVED_VOICE_CONFIG,
      storageSummary: {
        storageRoot: APPROVED_VOICE_CONFIG.storageRoot,
        publicUrlPrefix: APPROVED_VOICE_CONFIG.publicUrlPrefix,
        totalStoredOnDisk,
        folderCounts,
        audit: this.storageAudit,
      },
      counts: {
        total,
        approved,
        pendingReview,
        missing,
        pendingRequests,
        failed,
        activeQueueCount: this.activeQueueCount,
      },
      byPriority,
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
  }): AudioAssetRecord[] {
    let list = [...this.assets];
    if (filters?.priority && [1, 2, 3].includes(filters.priority)) {
      list = list.filter((a) => a.priority === filters.priority);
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
          (a.linkedWordId && a.linkedWordId.toLowerCase().includes(q)) ||
          (a.linkedLesson && a.linkedLesson.toLowerCase().includes(q)) ||
          a.id.toLowerCase().includes(q),
      );
    }

    // Sort: Priority 1 → 2 → 3, then highest learner demand first, then created date
    list.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.requestCount !== b.requestCount) return b.requestCount - a.requestCount;
      return a.id.localeCompare(b.id);
    });
    return list;
  }

  getAssetById(id: string): AudioAssetRecord | undefined {
    return this.assets.find((a) => a.id === id);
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
   * Public read-only manifest of permanently stored audio assets with direct `/audio/<folder>/<file>`
   * URLs so the frontend Central Audio Asset Manager can load and cache recordings directly with
   * zero TTS API calls. Exposes zero secrets or admin fields.
   */
  getPublicAudioManifest(): {
    approvedVoice: typeof APPROVED_VOICE_CONFIG;
    totalCatalog: number;
    totalStored: number;
    freeGenerationAvailable: boolean;
    assets: Array<{
      id: string;
      sourceText: string;
      languageCode: SpeechLanguage;
      kind: TtsKind;
      storageFolder: string;
      publicUrl: string;
      voiceName: string;
      modelId: string;
      audioVersion: number;
      approvalStatus: AudioAssetRecord['approvalStatus'];
      cacheKey: string;
    }>;
  } {
    const quota = this.getProviderQuotaStatus();
    const playable = this.assets.filter(
      (a) =>
        Boolean(a.publicUrl) &&
        Boolean(a.fileLocation) &&
        (a.approvalStatus === 'approved' ||
          (!this.settings.requireAdminApprovalForGeneratedPlayback &&
            a.approvalStatus === 'pending_review')),
    );
    return {
      approvedVoice: APPROVED_VOICE_CONFIG,
      totalCatalog: this.assets.length,
      totalStored: playable.length,
      freeGenerationAvailable:
        this.settings.allowLearnerOnDemandFreeGeneration && quota.canGenerateNow,
      assets: playable.map((a) => ({
        id: a.id,
        sourceText: a.sourceText,
        languageCode: a.languageCode,
        kind: a.kind,
        storageFolder: a.storageFolder || resolveAudioStorageFolder(a),
        publicUrl: a.publicUrl as string,
        voiceName: a.voiceName,
        modelId: a.modelId || APPROVED_VOICE_CONFIG.modelId,
        audioVersion: a.audioVersion,
        approvalStatus: a.approvalStatus,
        cacheKey: a.cacheKey,
      })),
    };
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

    const exactMatch = this.assets.find((a) => a.cacheKey === cacheKey);
    if (exactMatch) return exactMatch;

    // Also check if an approved recording exists for the exact same text+language+kind
    const uploadedApproved = this.assets.find(
      (a) =>
        a.sourceText === normalized &&
        a.languageCode === params.languageCode &&
        a.kind === params.kind &&
        (a.generationStatus === 'uploaded' || a.generationStatus === 'pregenerated') &&
        a.approvalStatus === 'approved' &&
        Boolean(a.fileLocation),
    );
    if (uploadedApproved) return uploadedApproved;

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
    const storageFolder = resolveAudioStorageFolder({
      id: assetId,
      kind: params.kind,
      category,
      sourceText: normalized,
    });

    // Check if an unmigrated legacy v3 WAV exists in `.tts-cache/`
    let fileLocation: string | null = null;
    let publicUrl: string | null = null;
    let fileFormat: AudioFileFormat | null = null;
    let fileSizeBytes = 0;
    let generationStatus: AudioAssetRecord['generationStatus'] = 'missing';
    let approvalStatus: AudioAssetRecord['approvalStatus'] = 'unreviewed';
    let providerName = 'none';

    const legacyHash = computeLegacyV3Hash({
      sourceText: normalized,
      languageCode: params.languageCode,
      kind: params.kind,
      voiceName: lockedVoice,
    });
    const legacyPath = path.resolve(this.legacyTtsCacheDir, `${legacyHash}.wav`);
    if (legacyPath.startsWith(this.legacyTtsCacheDir + path.sep) && fs.existsSync(legacyPath)) {
      try {
        const buf = fs.readFileSync(legacyPath);
        const detected = detectAudioFormatFromMagicBytes(buf);
        if (detected && buf.length > 64) {
          const written = this.writeLibraryAudioFile(
            { id: assetId, kind: params.kind, category, sourceText: normalized },
            1,
            detected,
            buf,
          );
          fileLocation = written.fileLocation;
          publicUrl = written.publicUrl;
          fileFormat = detected;
          fileSizeBytes = buf.length;
          generationStatus = 'generated';
          approvalStatus = 'pending_review';
          providerName = APPROVED_VOICE_CONFIG.providerDisplayName;
        }
      } catch {
        // Leave missing
      }
    }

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
    this.persistCatalog();
    return record;
  }

  private checkLearnerIpBurst(ip: string): boolean {
    const now = Date.now();
    const rec = this.learnerIpGenWindow.get(ip);
    if (!rec || rec.resetAt <= now) {
      this.learnerIpGenWindow.set(ip, { count: 1, resetAt: now + LEARNER_IP_WINDOW_MS });
      return true;
    }
    if (rec.count >= LEARNER_IP_MAX_NEW_GENS_PER_HOUR) {
      return false;
    }
    rec.count += 1;
    return true;
  }

  private recordCacheHit(): void {
    this.ensureUsageCurrentMonth();
    this.usage.cacheHits += 1;
    this.persistUsage();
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
    // Strictly lock to ShabdaFun's originally approved voice (`Kore`).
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
      this.persistCatalog();
    }

    // Step 1: Approved audio file exists → play immediately, ZERO API requests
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

    // Step 3: Check free generation eligibility (strict ₹0 budget)
    const quota = this.getProviderQuotaStatus();
    const learnerAllowed =
      params.isAdminTrigger ||
      (this.settings.allowLearnerOnDemandFreeGeneration && this.checkLearnerIpBurst(params.callerIp));

    if (!quota.canGenerateNow || !learnerAllowed) {
      if (!asset.fileLocation || params.forceRegenerate) {
        asset.generationStatus = 'pending';
        asset.updatedAt = new Date().toISOString();
        this.persistCatalog();
      }
      return {
        ok: false,
        asset,
        code: 'PENDING_FREE_QUOTA',
        message: !quota.canGenerateNow
          ? quota.statusMessage
          : 'Audio queued for administrator review to protect the free audio allowance.',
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

        let outcome = await adapter.synthesize(
          {
            sourceText: asset.sourceText,
            languageCode: asset.languageCode,
            kind: asset.kind,
            voiceName,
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
            },
            this.settings,
            this.usage,
          );
        }

        if (!outcome.ok) {
          this.recordGenerationAttempt(asset.sourceText.length, false);
          asset.generationStatus =
            outcome.code === 'QUOTA_EXHAUSTED' || outcome.code === 'NO_FREE_PROVIDER'
              ? 'pending'
              : 'failed';
          asset.lastError = outcome.message;
          asset.updatedAt = new Date().toISOString();
          this.persistCatalog();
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

        // Validate audio bytes before saving
        const detectedFormat = detectAudioFormatFromMagicBytes(outcome.audioBuffer);
        if (!detectedFormat) {
          this.recordGenerationAttempt(asset.sourceText.length, false);
          asset.generationStatus = 'failed';
          asset.lastError = 'Provider response failed audio header validation.';
          asset.updatedAt = new Date().toISOString();
          this.persistCatalog();
          return {
            ok: false,
            asset,
            code: 'GENERATION_FAILED',
            message: 'Generated audio failed validation.',
          };
        }

        this.recordGenerationAttempt(asset.sourceText.length, true);
        const nextVersion = incrementVersion || asset.fileLocation ? asset.audioVersion + 1 : asset.audioVersion;
        const written = this.writeLibraryAudioFile(
          asset,
          nextVersion,
          detectedFormat,
          outcome.audioBuffer,
        );

        const now = new Date().toISOString();
        asset.audioVersion = nextVersion;
        asset.fileLocation = written.fileLocation;
        asset.publicUrl = written.publicUrl;
        asset.storageFolder = written.storageFolder;
        asset.fileFormat = detectedFormat;
        asset.fileSizeBytes = outcome.audioBuffer.length;
        asset.providerName = outcome.providerName;
        asset.providerId = APPROVED_VOICE_CONFIG.providerId;
        asset.modelId = outcome.modelUsed;
        asset.resolvedLocale = outcome.resolvedLocale;
        asset.voiceName = APPROVED_VOICE_CONFIG.voiceId;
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
      // Version & invalidate outdated audio rather than playing a mismatched recording
      asset.pronunciationProfile = getPronunciationProfile(asset.languageCode, asset.kind);
      asset.cacheKey = computeStableCacheKey({
        sourceText: asset.sourceText,
        languageCode: asset.languageCode,
        kind: asset.kind,
        voiceName: asset.voiceName,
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

    const nextVersion = asset.audioVersion + 1;
    const written = this.writeLibraryAudioFile(asset, nextVersion, format, buf);
    asset.audioVersion = nextVersion;
    asset.fileLocation = written.fileLocation;
    asset.publicUrl = written.publicUrl;
    asset.storageFolder = written.storageFolder;
    asset.fileFormat = format;
    asset.fileSizeBytes = buf.length;
    asset.providerName = 'admin-upload';
    asset.providerId = 'admin-upload';
    asset.modelId = 'human-upload';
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

  async adminGenerateOrRegenerate(
    id: string,
    _voiceName: StudioVoiceName = APPROVED_VOICE_CONFIG.voiceId,
  ): Promise<ResolvePlaybackResult | null> {
    const asset = this.getAssetById(id);
    if (!asset || asset.kind === 'sfx') return null;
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

    if (asset.voiceName !== lockedVoice) {
      asset.voiceName = lockedVoice;
      asset.cacheKey = computeStableCacheKey({
        sourceText: asset.sourceText,
        languageCode: asset.languageCode,
        kind: asset.kind,
        voiceName: lockedVoice,
        pronunciationProfile: asset.pronunciationProfile,
      });
      this.persistCatalog();
    }

    const inflightKey = `${asset.cacheKey}|regen`;
    const existingJob = this.inFlightByCacheKey.get(inflightKey);
    if (existingJob) {
      return existingJob;
    }

    const jobPromise = this.enqueueControlledGeneration(asset, lockedVoice, true);
    this.inFlightByCacheKey.set(inflightKey, jobPromise);
    try {
      return await jobPromise;
    } finally {
      this.inFlightByCacheKey.delete(inflightKey);
    }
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
        suggestedFilename: `${sanitizeAssetId(a.id)}.mp3`,
      })),
    };
  }
}
