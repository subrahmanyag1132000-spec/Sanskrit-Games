import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { safeMkdirSync } from './safeFs.ts';
import {
  ALLOWED_STAGE_TRANSITIONS,
  bumpSemver,
  compareSemver,
  SEMVER_REGEX,
  type ContentSnapshotSummary,
  type GitStatusSummary,
  type ReleaseStage,
  type RollbackPreviewResult,
  type VersionAuditAction,
  type VersionAuditEntry,
  type VersionContentDiffSummary,
  type VersionDiffResult,
  type VersionFileCategory,
  type VersionFileDiffEntry,
  type VersionFileEntry,
  type VersionOverviewPayload,
  type VersionRecord,
  type VersionVaultStats,
} from '../shared/versionControlTypes.ts';

interface StoredReleaseManifest {
  versionId: string;
  version: string;
  createdAt: string;
  files: VersionFileEntry[];
  contentSummary: ContentSnapshotSummary;
}

interface RegistryData {
  schemaVersion: 1;
  currentPublishedId: string | null;
  lastStableId: string | null;
  lastAutoBackupAt: string | null;
  versions: VersionRecord[];
}

export interface VersionActor {
  email: string;
  uid: string;
  role: 'SUPER_ADMIN' | 'TEMPORARY_DEVELOPER' | 'LEARNER' | 'ANONYMOUS' | 'SYSTEM';
}

const EXCLUDED_TOP_DIRS = new Set([
  'node_modules',
  'dist',
  'dev-dist',
  'coverage',
  'build',
  '.git',
  '.aistudio',
  '.tts-cache',
  'version-backups',
  'developer-staging',
  'media-library',
]);

const SENSITIVE_RELATIVE_PATHS = new Set([
  'audio-library/admin-auth.json',
  'firebase-applet-config.json',
]);

const AUTO_BACKUP_THROTTLE_MS = 30_000;
const MAX_DIFF_FILES_RETURNED = 500;
const MAX_PREVIEW_FILES_RETURNED = 250;

function isExcludedRelativePath(relPosix: string): boolean {
  const norm = relPosix.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!norm) return true;
  const segments = norm.split('/');
  if (EXCLUDED_TOP_DIRS.has(segments[0])) return true;
  const base = segments[segments.length - 1];
  if (base.startsWith('.env') && base !== '.env.example') return true;
  if (base.startsWith('.tmp') || base === '.DS_Store' || base.endsWith('.log')) return true;
  if (SENSITIVE_RELATIVE_PATHS.has(norm)) return true;
  return false;
}

function classifyFile(relPosix: string): VersionFileCategory {
  const lower = relPosix.toLowerCase();
  if (lower.startsWith('abhyasa-library/')) return 'abhyasa-content';
  if (lower.includes('manifest') && (lower.endsWith('.ts') || lower.endsWith('.json'))) {
    return 'manifest';
  }
  if (lower.startsWith('audio-library/') || /\.(mp3|wav|ogg|m4a|webm)$/i.test(lower)) {
    if (lower.startsWith('public/shabdafun-audio/') || lower.startsWith('public/audio/') || lower.startsWith('audio-library/')) {
      return 'audio';
    }
  }
  if (/abhyasa-(anim|l\d+)|vocab-animations/i.test(lower) && /\.webp$/i.test(lower)) {
    return 'animation';
  }
  if (/\.(webp|png|jpg|jpeg|svg|gif|avif)$/i.test(lower) && (lower.startsWith('public/') || lower.startsWith('src/assets/'))) {
    return 'illustration';
  }
  if (lower.startsWith('src/')) return 'source';
  if (lower.startsWith('server/') || lower === 'server.ts') return 'server';
  if (lower.startsWith('shared/')) return 'shared';
  if (lower.startsWith('scripts/')) return 'script';
  if (
    lower === 'package.json' ||
    lower === 'vite.config.ts' ||
    lower === 'tsconfig.json' ||
    lower === 'index.html' ||
    lower === 'metadata.json' ||
    lower === 'eslint.config.mjs' ||
    lower === 'firestore.rules' ||
    lower === 'firebase-blueprint.json' ||
    lower === '.gitignore' ||
    lower === '.env.example'
  ) {
    return 'config';
  }
  return 'other';
}

function sha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function sha256Text(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 16);
}

function safeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
}

export class VersionControlStore {
  private readonly rootDir: string;
  public readonly vaultDir: string;
  private readonly objectsDir: string;
  private readonly releasesDir: string;
  private readonly registryPath: string;
  private readonly auditPath: string;
  private registry: RegistryData;
  private autoBackupRunning = false;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
    // Stored strictly OUTSIDE public/ and completely independent from student Firestore data
    this.vaultDir = path.resolve(this.rootDir, 'version-backups');
    this.objectsDir = path.join(this.vaultDir, 'objects');
    this.releasesDir = path.join(this.vaultDir, 'releases');
    this.registryPath = path.join(this.vaultDir, 'registry.json');
    this.auditPath = path.join(this.vaultDir, 'audit.jsonl');

    safeMkdirSync(this.vaultDir);
    safeMkdirSync(this.objectsDir);
    safeMkdirSync(this.releasesDir);

    this.registry = this.loadRegistry();
  }

  private resolveConfined(baseDir: string, relPath: string): string {
    const resolvedBase = path.resolve(baseDir);
    const candidate = path.resolve(resolvedBase, relPath);
    if (candidate !== resolvedBase && !candidate.startsWith(resolvedBase + path.sep)) {
      throw new Error(`Path escapes confined directory: ${relPath}`);
    }
    return candidate;
  }

  private objectPathForHash(hash: string): string {
    if (!/^[a-f0-9]{64}$/.test(hash)) {
      throw new Error('Invalid object hash format');
    }
    return this.resolveConfined(this.objectsDir, path.join(hash.slice(0, 2), hash));
  }

  private releaseManifestPath(versionId: string): string {
    if (!/^[a-zA-Z0-9._-]+$/.test(versionId)) {
      throw new Error('Invalid version identifier');
    }
    return this.resolveConfined(this.releasesDir, `${versionId}.json`);
  }

  private loadRegistry(): RegistryData {
    try {
      if (fs.existsSync(this.registryPath)) {
        const raw = fs.readFileSync(this.registryPath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<RegistryData>;
        if (parsed && Array.isArray(parsed.versions)) {
          return {
            schemaVersion: 1,
            currentPublishedId:
              typeof parsed.currentPublishedId === 'string' ? parsed.currentPublishedId : null,
            lastStableId: typeof parsed.lastStableId === 'string' ? parsed.lastStableId : null,
            lastAutoBackupAt:
              typeof parsed.lastAutoBackupAt === 'string' ? parsed.lastAutoBackupAt : null,
            versions: parsed.versions,
          };
        }
      }
    } catch {
      // Recover cleanly with empty registry if unreadable
    }
    return {
      schemaVersion: 1,
      currentPublishedId: null,
      lastStableId: null,
      lastAutoBackupAt: null,
      versions: [],
    };
  }

  private saveRegistry(): void {
    const tmp = `${this.registryPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.registry, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, this.registryPath);
  }

  private readPackageVersion(): string {
    try {
      const pkg = JSON.parse(
        fs.readFileSync(path.join(this.rootDir, 'package.json'), 'utf8'),
      ) as { version?: string };
      if (pkg.version && SEMVER_REGEX.test(pkg.version.trim())) {
        return pkg.version.trim();
      }
    } catch {
      // fallback
    }
    return '1.0.0';
  }

  private writePackageVersion(nextVersion: string): void {
    if (!SEMVER_REGEX.test(nextVersion)) return;
    const pkgPath = path.join(this.rootDir, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as Record<string, unknown>;
    pkg.version = nextVersion;
    const tmp = `${pkgPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, pkgPath);
  }

  // ==========================================================================
  // Safe Git helper (strict execFileSync — zero shell string interpolation)
  // ==========================================================================

  private runGit(args: string[]): { ok: boolean; stdout: string } {
    try {
      const stdout = execFileSync('git', args, {
        cwd: this.rootDir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 15_000,
      }).trim();
      return { ok: true, stdout };
    } catch {
      return { ok: false, stdout: '' };
    }
  }

  public getGitStatus(): GitStatusSummary {
    const ver = this.runGit(['--version']);
    if (!ver.ok) {
      return {
        available: false,
        initialized: false,
        branch: null,
        headCommit: null,
        headShort: null,
        dirtyFileCount: 0,
        tagCount: 0,
        latestTag: null,
      };
    }
    const isRepo = this.runGit(['rev-parse', '--is-inside-work-tree']);
    if (!isRepo.ok || isRepo.stdout !== 'true') {
      return {
        available: true,
        initialized: false,
        branch: null,
        headCommit: null,
        headShort: null,
        dirtyFileCount: 0,
        tagCount: 0,
        latestTag: null,
      };
    }
    const branch = this.runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
    const head = this.runGit(['rev-parse', 'HEAD']);
    const headShort = this.runGit(['rev-parse', '--short', 'HEAD']);
    const status = this.runGit(['status', '--porcelain']);
    const tags = this.runGit(['tag', '--sort=-creatordate']);
    const tagList = tags.ok && tags.stdout ? tags.stdout.split('\n').filter(Boolean) : [];
    const dirtyLines = status.ok && status.stdout ? status.stdout.split('\n').filter(Boolean) : [];

    return {
      available: true,
      initialized: true,
      branch: branch.ok ? branch.stdout : null,
      headCommit: head.ok ? head.stdout : null,
      headShort: headShort.ok ? headShort.stdout : null,
      dirtyFileCount: dirtyLines.length,
      tagCount: tagList.length,
      latestTag: tagList[0] ?? null,
    };
  }

  private tryGitCommitAndTag(message: string, tagName?: string): { commit: string | null; tag: string | null } {
    const git = this.getGitStatus();
    if (!git.available || !git.initialized) {
      return { commit: null, tag: null };
    }
    this.runGit(['add', '-A']);
    const status = this.runGit(['status', '--porcelain']);
    if (status.ok && status.stdout.trim().length > 0) {
      this.runGit(['commit', '-m', message]);
    }
    const head = this.runGit(['rev-parse', '--short', 'HEAD']);
    let appliedTag: string | null = null;
    if (tagName && /^v[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9._-]+)?$/.test(tagName)) {
      const exists = this.runGit(['rev-parse', '-q', '--verify', `refs/tags/${tagName}`]);
      if (!exists.ok) {
        const tagRes = this.runGit(['tag', '-a', tagName, '-m', message]);
        if (tagRes.ok) appliedTag = tagName;
      } else {
        appliedTag = tagName;
      }
    }
    return {
      commit: head.ok && head.stdout ? head.stdout : null,
      tag: appliedTag,
    };
  }

  // ==========================================================================
  // Append-only Audit Log
  // ==========================================================================

  public recordAudit(entry: {
    actor: VersionActor;
    action: VersionAuditAction;
    allowed: boolean;
    targetVersionId?: string | null;
    targetVersion?: string | null;
    stageFrom?: ReleaseStage | null;
    stageTo?: ReleaseStage | null;
    summary: string;
    details?: string;
  }): VersionAuditEntry {
    const row: VersionAuditEntry = {
      id: safeId('aud'),
      timestamp: new Date().toISOString(),
      actorEmail: entry.actor.email,
      actorUid: entry.actor.uid,
      actorRole: entry.actor.role,
      action: entry.action,
      allowed: entry.allowed,
      targetVersionId: entry.targetVersionId ?? null,
      targetVersion: entry.targetVersion ?? null,
      stageFrom: entry.stageFrom ?? null,
      stageTo: entry.stageTo ?? null,
      summary: entry.summary.slice(0, 400),
      details: entry.details ? entry.details.slice(0, 1200) : undefined,
    };
    fs.appendFileSync(this.auditPath, JSON.stringify(row) + '\n', 'utf8');
    return row;
  }

  public listAudit(limit = 200): VersionAuditEntry[] {
    if (!fs.existsSync(this.auditPath)) return [];
    const lines = fs.readFileSync(this.auditPath, 'utf8').split('\n').filter(Boolean);
    const items: VersionAuditEntry[] = [];
    for (let i = lines.length - 1; i >= 0 && items.length < limit; i--) {
      try {
        items.push(JSON.parse(lines[i]) as VersionAuditEntry);
      } catch {
        // skip malformed line
      }
    }
    return items;
  }

  // ==========================================================================
  // Workspace Scanner & Content Snapshotter
  // ==========================================================================

  private scanWorkspace(storeObjects: boolean): {
    files: VersionFileEntry[];
    totalSizeBytes: number;
    contentDigest: string;
    contentSummary: ContentSnapshotSummary;
  } {
    const files: VersionFileEntry[] = [];
    let totalSizeBytes = 0;

    const walk = (absDir: string, relDir: string) => {
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(absDir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const d of entries) {
        const relPosix = relDir ? `${relDir}/${d.name}` : d.name;
        if (isExcludedRelativePath(relPosix)) continue;
        const absPath = path.join(absDir, d.name);
        if (d.isSymbolicLink()) continue;
        if (d.isDirectory()) {
          walk(absPath, relPosix);
        } else if (d.isFile()) {
          const buf = fs.readFileSync(absPath);
          const hash = sha256Buffer(buf);
          if (storeObjects) {
            const objPath = this.objectPathForHash(hash);
            if (!fs.existsSync(objPath)) {
              safeMkdirSync(path.dirname(objPath));
              const tmp = `${objPath}.${crypto.randomBytes(3).toString('hex')}.tmp`;
              fs.writeFileSync(tmp, buf);
              fs.renameSync(tmp, objPath);
            }
          }
          const category = classifyFile(relPosix);
          files.push({
            path: relPosix,
            sha256: hash,
            sizeBytes: buf.length,
            category,
          });
          totalSizeBytes += buf.length;
        }
      }
    };

    walk(this.rootDir, '');
    files.sort((a, b) => a.path.localeCompare(b.path));

    const digestHasher = crypto.createHash('sha256');
    for (const f of files) {
      digestHasher.update(`${f.path}:${f.sha256}\n`);
    }
    const contentDigest = digestHasher.digest('hex').slice(0, 16);

    const contentSummary = this.buildContentSummary(files);
    return { files, totalSizeBytes, contentDigest, contentSummary };
  }

  private buildContentSummary(files: VersionFileEntry[]): ContentSnapshotSummary {
    const lessonHashes: Record<string, string> = {};
    const questionHashes: Record<string, string> = {};
    const manifestEntryHashes: Record<string, string> = {};
    let lessonCount = 0;
    let questionCount = 0;
    let optionCount = 0;
    let abhyasaAnimCount = 0;
    let vocabAnimCount = 0;
    let audioFileCount = 0;
    let illustrationFileCount = 0;

    for (const f of files) {
      if (f.category === 'audio') audioFileCount++;
      if (f.category === 'illustration') illustrationFileCount++;
      if (f.category === 'animation') {
        if (/vocab-animations/i.test(f.path)) vocabAnimCount++;
        else abhyasaAnimCount++;
      }
    }

    try {
      const exPath = path.join(this.rootDir, 'abhyasa-library', 'exercises.json');
      if (fs.existsSync(exPath)) {
        const exercises = JSON.parse(fs.readFileSync(exPath, 'utf8')) as Array<{
          id: string;
          questions?: Array<{ id: string; options?: unknown[] }>;
        }>;
        if (Array.isArray(exercises)) {
          lessonCount = exercises.length;
          for (const lesson of exercises) {
            if (!lesson || !lesson.id) continue;
            lessonHashes[lesson.id] = sha256Text(JSON.stringify(lesson));
            const qs = Array.isArray(lesson.questions) ? lesson.questions : [];
            questionCount += qs.length;
            for (const q of qs) {
              if (!q || !q.id) continue;
              questionHashes[`${lesson.id}::${q.id}`] = sha256Text(JSON.stringify(q));
              optionCount += Array.isArray(q.options) ? q.options.length : 0;
            }
          }
        }
      }
    } catch {
      // Leave partial summary intact
    }

    try {
      const animManifestPath = path.join(this.rootDir, 'shared', 'abhyasaAnimManifest.ts');
      if (fs.existsSync(animManifestPath)) {
        const txt = fs.readFileSync(animManifestPath, 'utf8');
        for (const m of txt.matchAll(/"([^"]+)":\s*"([^"]+)"/g)) {
          manifestEntryHashes[m[1]] = sha256Text(m[2]);
        }
      }
    } catch {
      // ignore
    }

    return {
      lessonCount,
      questionCount,
      optionCount,
      abhyasaAnimCount,
      vocabAnimCount,
      audioFileCount,
      illustrationFileCount,
      lessonHashes,
      questionHashes,
      manifestEntryHashes,
    };
  }

  private loadReleaseManifest(versionId: string): StoredReleaseManifest | null {
    try {
      const p = this.releaseManifestPath(versionId);
      if (!fs.existsSync(p)) return null;
      return JSON.parse(fs.readFileSync(p, 'utf8')) as StoredReleaseManifest;
    } catch {
      return null;
    }
  }

  private computeVaultStats(): VersionVaultStats {
    let uniqueObjects = 0;
    let deduplicatedSizeBytes = 0;
    const walkObj = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, d.name);
        if (d.isDirectory()) walkObj(full);
        else if (d.isFile()) {
          uniqueObjects++;
          deduplicatedSizeBytes += fs.statSync(full).size;
        }
      }
    };
    walkObj(this.objectsDir);

    const lastStable = this.registry.lastStableId
      ? this.registry.versions.find((v) => v.id === this.registry.lastStableId) ?? null
      : null;

    return {
      totalReleases: this.registry.versions.filter((v) => !v.isAutoBackup).length,
      totalBackups: this.registry.versions.length,
      autoBackupCount: this.registry.versions.filter((v) => v.isAutoBackup).length,
      protectedCount: this.registry.versions.filter((v) => v.isProtected).length,
      uniqueObjects,
      deduplicatedSizeBytes,
      lastStableVersion: lastStable?.version ?? null,
      lastStableBackupId: lastStable?.backupId ?? null,
      lastAutoBackupAt: this.registry.lastAutoBackupAt,
    };
  }

  // ==========================================================================
  // Public Queries
  // ==========================================================================

  public getCurrentPublished(): VersionRecord | null {
    if (!this.registry.currentPublishedId) return null;
    return this.registry.versions.find((v) => v.id === this.registry.currentPublishedId) ?? null;
  }

  public getVersionById(id: string): VersionRecord | null {
    return this.registry.versions.find((v) => v.id === id) ?? null;
  }

  public getOverview(actorRole: 'SUPER_ADMIN' | 'TEMPORARY_DEVELOPER'): VersionOverviewPayload {
    const published = this.getCurrentPublished();
    const pkgVersion = this.readPackageVersion();
    const baseSemver = published?.version ?? pkgVersion;

    const stageCounts: Record<ReleaseStage, number> = {
      development: 0,
      testing: 0,
      approved: 0,
      published: 0,
    };
    for (const v of this.registry.versions) {
      stageCounts[v.stage]++;
    }

    const versions = [...this.registry.versions].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );

    return {
      currentPublished: published,
      packageVersion: pkgVersion,
      suggestedNext: {
        patch: bumpSemver(baseSemver, 'patch'),
        minor: bumpSemver(baseSemver, 'minor'),
        major: bumpSemver(baseSemver, 'major'),
      },
      stageCounts,
      git: this.getGitStatus(),
      vault: this.computeVaultStats(),
      versions,
      actorRole,
      canMutate: actorRole === 'SUPER_ADMIN',
      studentDataIsolationNote:
        'Student accounts, scores, stars, progress, and leaderboard records live separately in Firestore and are never overwritten or rolled back by version control.',
    };
  }

  // ==========================================================================
  // Backup & Release Creation
  // ==========================================================================

  public createBackupRelease(params: {
    version: string;
    stage: ReleaseStage;
    title: string;
    summary: string;
    changes: string[];
    fixes: string[];
    actor: VersionActor;
    isAutoBackup?: boolean;
    commitGit?: boolean;
  }): { ok: true; record: VersionRecord } | { ok: false; status: number; error: string } {
    const version = params.version.trim();
    if (!SEMVER_REGEX.test(version)) {
      return {
        ok: false,
        status: 400,
        error: 'Version must follow semantic versioning MAJOR.MINOR.PATCH (for example, 1.9.1).',
      };
    }

    if (params.stage === 'published' && this.registry.versions.some((v) => v.version === version && v.stage === 'published')) {
      return {
        ok: false,
        status: 409,
        error: `Published version ${version} already exists. Please bump the version number.`,
      };
    }

    const title = params.title.trim().slice(0, 120);
    if (!title) {
      return { ok: false, status: 400, error: 'Please provide a concise release title.' };
    }

    const scan = this.scanWorkspace(true);
    const nowIso = new Date().toISOString();
    const versionId = safeId(params.isAutoBackup ? 'bak' : `v${version.replace(/\./g, '-')}`);
    const backupId = `bk-${scan.contentDigest}-${Date.now().toString(36)}`;

    const manifest: StoredReleaseManifest = {
      versionId,
      version,
      createdAt: nowIso,
      files: scan.files,
      contentSummary: scan.contentSummary,
    };
    fs.writeFileSync(this.releaseManifestPath(versionId), JSON.stringify(manifest), 'utf8');

    const gitInfo = params.commitGit
      ? this.tryGitCommitAndTag(
          `${params.isAutoBackup ? '[auto-backup]' : `[v${version}]`} ${title}`,
          params.stage === 'published' ? `v${version}` : undefined,
        )
      : { commit: this.getGitStatus().headShort, tag: null };

    const record: VersionRecord = {
      id: versionId,
      version,
      stage: params.stage,
      title,
      summary: params.summary.trim().slice(0, 600),
      changes: params.changes.map((c) => c.trim()).filter(Boolean).slice(0, 40),
      fixes: params.fixes.map((f) => f.trim()).filter(Boolean).slice(0, 40),
      releaseDate: nowIso.slice(0, 10),
      createdAt: nowIso,
      authorEmail: params.actor.email,
      authorUid: params.actor.uid,
      authorRole: params.actor.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'SYSTEM',
      isAutoBackup: Boolean(params.isAutoBackup),
      isProtected: params.stage === 'published' || params.stage === 'approved',
      backupId,
      fileCount: scan.files.length,
      totalSizeBytes: scan.totalSizeBytes,
      contentDigest: scan.contentDigest,
      contentSummary: {
        lessonCount: scan.contentSummary.lessonCount,
        questionCount: scan.contentSummary.questionCount,
        optionCount: scan.contentSummary.optionCount,
        abhyasaAnimCount: scan.contentSummary.abhyasaAnimCount,
        vocabAnimCount: scan.contentSummary.vocabAnimCount,
        audioFileCount: scan.contentSummary.audioFileCount,
        illustrationFileCount: scan.contentSummary.illustrationFileCount,
      },
      gitCommit: gitInfo.commit,
      gitTag: gitInfo.tag,
      gitBranch: this.getGitStatus().branch,
      testedBy: params.stage === 'testing' || params.stage === 'approved' || params.stage === 'published' ? params.actor.email : null,
      testedAt: params.stage === 'testing' || params.stage === 'approved' || params.stage === 'published' ? nowIso : null,
      approvedBy: params.stage === 'approved' || params.stage === 'published' ? params.actor.email : null,
      approvedAt: params.stage === 'approved' || params.stage === 'published' ? nowIso : null,
      publishedBy: params.stage === 'published' ? params.actor.email : null,
      publishedAt: params.stage === 'published' ? nowIso : null,
      rollbackFromVersionId: null,
    };

    this.registry.versions.push(record);
    if (params.isAutoBackup) {
      this.registry.lastAutoBackupAt = nowIso;
    }
    if (params.stage === 'published') {
      this.registry.currentPublishedId = record.id;
      this.registry.lastStableId = record.id;
      this.writePackageVersion(record.version);
    }
    this.saveRegistry();

    this.recordAudit({
      actor: params.actor,
      action: params.isAutoBackup ? 'auto_backup_created' : 'version_created',
      allowed: true,
      targetVersionId: record.id,
      targetVersion: record.version,
      stageTo: record.stage,
      summary: params.isAutoBackup
        ? `Automatic backup saved before: ${title}`
        : `Created ${record.stage} version v${record.version} — ${title}`,
      details: `${record.fileCount} files (${(record.totalSizeBytes / (1024 * 1024)).toFixed(2)} MiB), digest ${record.contentDigest}`,
    });

    return { ok: true, record };
  }

  /**
   * Automatic throttled backup invoked before significant content/code mutations.
   * Never overwrites any previous or stable backup.
   */
  public autoBackupBeforeChange(reason: string, actorEmail: string): VersionRecord | null {
    if (this.autoBackupRunning) return null;
    const lastTs = this.registry.lastAutoBackupAt ? Date.parse(this.registry.lastAutoBackupAt) : 0;
    if (lastTs && Date.now() - lastTs < AUTO_BACKUP_THROTTLE_MS) {
      return null;
    }
    this.autoBackupRunning = true;
    try {
      const baseVer = this.getCurrentPublished()?.version ?? this.readPackageVersion();
      const res = this.createBackupRelease({
        version: baseVer,
        stage: 'development',
        title: `Auto-backup before: ${reason.slice(0, 72)}`,
        summary: `Automatic recoverable snapshot taken before modifying ShabdaFun (${reason}).`,
        changes: [`Pre-change backup triggered by: ${reason}`],
        fixes: [],
        actor: {
          email: actorEmail,
          uid: 'auto-backup',
          role: 'SYSTEM',
        },
        isAutoBackup: true,
        commitGit: false,
      });
      return res.ok ? res.record : null;
    } finally {
      this.autoBackupRunning = false;
    }
  }

  // ==========================================================================
  // Workflow Stage Promotion (development -> testing -> approved -> published)
  // ==========================================================================

  public promoteVersion(
    versionId: string,
    targetStage: ReleaseStage,
    actor: VersionActor,
    note?: string,
  ): { ok: true; record: VersionRecord } | { ok: false; status: number; error: string } {
    const record = this.getVersionById(versionId);
    if (!record) return { ok: false, status: 404, error: 'Version record not found.' };

    const allowedTargets = ALLOWED_STAGE_TRANSITIONS[record.stage] ?? [];
    if (!allowedTargets.includes(targetStage)) {
      return {
        ok: false,
        status: 409,
        error: `Cannot move v${record.version} directly from "${record.stage}" to "${targetStage}". Follow the safe release flow: Development → Testing → Approved → Published.`,
      };
    }

    if (targetStage === 'published') {
      const currentPub = this.getCurrentPublished();
      if (currentPub && currentPub.id !== record.id && compareSemver(record.version, currentPub.version) <= 0) {
        return {
          ok: false,
          status: 409,
          error: `Release version v${record.version} must be newer than currently published v${currentPub.version}.`,
        };
      }
    }

    const fromStage = record.stage;
    const nowIso = new Date().toISOString();
    record.stage = targetStage;

    if (targetStage === 'testing') {
      record.testedBy = actor.email;
      record.testedAt = nowIso;
    } else if (targetStage === 'approved') {
      record.approvedBy = actor.email;
      record.approvedAt = nowIso;
      record.isProtected = true;
    } else if (targetStage === 'published') {
      // Never overwrite the previous stable backup — keep it permanently protected!
      const prevPub = this.getCurrentPublished();
      if (prevPub && prevPub.id !== record.id) {
        prevPub.isProtected = true;
      }
      record.publishedBy = actor.email;
      record.publishedAt = nowIso;
      record.isProtected = true;
      this.registry.currentPublishedId = record.id;
      this.registry.lastStableId = record.id;
      this.writePackageVersion(record.version);
      const git = this.tryGitCommitAndTag(`[release v${record.version}] ${record.title}`, `v${record.version}`);
      if (git.commit) record.gitCommit = git.commit;
      if (git.tag) record.gitTag = git.tag;
    }

    this.saveRegistry();

    const action: VersionAuditAction =
      targetStage === 'approved'
        ? 'version_approved'
        : targetStage === 'published'
          ? 'version_published'
          : 'stage_promoted';

    this.recordAudit({
      actor,
      action,
      allowed: true,
      targetVersionId: record.id,
      targetVersion: record.version,
      stageFrom: fromStage,
      stageTo: targetStage,
      summary: `Moved v${record.version} from ${fromStage} to ${targetStage}.`,
      details: note ? note.slice(0, 500) : undefined,
    });

    return { ok: true, record };
  }

  // ==========================================================================
  // Version Comparison (file-level + deep Sanskrit content diff)
  // ==========================================================================

  public compareVersions(
    fromId: string,
    toId: string,
  ): { ok: true; diff: VersionDiffResult } | { ok: false; status: number; error: string } {
    const loadSide = (id: string) => {
      if (id === 'working') {
        const scan = this.scanWorkspace(false);
        return {
          ref: { id: 'working', version: this.readPackageVersion(), stage: 'working' as const, label: `Working Tree (v${this.readPackageVersion()})` },
          files: scan.files,
          summary: scan.contentSummary,
        };
      }
      const rec = this.getVersionById(id);
      if (!rec) return null;
      const man = this.loadReleaseManifest(id);
      if (!man) return null;
      return {
        ref: { id: rec.id, version: rec.version, stage: rec.stage, label: `v${rec.version} (${rec.stage}${rec.isAutoBackup ? ' · auto-backup' : ''})` },
        files: man.files,
        summary: man.contentSummary,
      };
    };

    const left = loadSide(fromId);
    const right = loadSide(toId);
    if (!left || !right) {
      return { ok: false, status: 404, error: 'One or both versions could not be found in the backup vault.' };
    }

    const leftMap = new Map(left.files.map((f) => [f.path, f]));
    const rightMap = new Map(right.files.map((f) => [f.path, f]));
    const allPaths = new Set<string>([...leftMap.keys(), ...rightMap.keys()]);

    const allDiffs: VersionFileDiffEntry[] = [];
    const byCategory = {} as Record<VersionFileCategory, { added: number; modified: number; deleted: number }>;
    const categories: VersionFileCategory[] = [
      'source',
      'server',
      'shared',
      'config',
      'abhyasa-content',
      'manifest',
      'illustration',
      'animation',
      'audio',
      'script',
      'other',
    ];
    for (const c of categories) byCategory[c] = { added: 0, modified: 0, deleted: 0 };

    let added = 0;
    let modified = 0;
    let deleted = 0;
    let unchanged = 0;
    let totalBytesDelta = 0;
    let animationsChanged = 0;
    let illustrationsChanged = 0;
    let audioFilesChanged = 0;

    for (const p of [...allPaths].sort()) {
      const l = leftMap.get(p);
      const r = rightMap.get(p);
      if (!l && r) {
        added++;
        totalBytesDelta += r.sizeBytes;
        byCategory[r.category].added++;
        if (r.category === 'animation') animationsChanged++;
        if (r.category === 'illustration') illustrationsChanged++;
        if (r.category === 'audio') audioFilesChanged++;
        allDiffs.push({
          path: p,
          category: r.category,
          status: 'added',
          fromSizeBytes: null,
          toSizeBytes: r.sizeBytes,
          fromSha256: null,
          toSha256: r.sha256,
        });
      } else if (l && !r) {
        deleted++;
        totalBytesDelta -= l.sizeBytes;
        byCategory[l.category].deleted++;
        if (l.category === 'animation') animationsChanged++;
        if (l.category === 'illustration') illustrationsChanged++;
        if (l.category === 'audio') audioFilesChanged++;
        allDiffs.push({
          path: p,
          category: l.category,
          status: 'deleted',
          fromSizeBytes: l.sizeBytes,
          toSizeBytes: null,
          fromSha256: l.sha256,
          toSha256: null,
        });
      } else if (l && r) {
        if (l.sha256 === r.sha256) {
          unchanged++;
        } else {
          modified++;
          totalBytesDelta += r.sizeBytes - l.sizeBytes;
          byCategory[r.category].modified++;
          if (r.category === 'animation') animationsChanged++;
          if (r.category === 'illustration') illustrationsChanged++;
          if (r.category === 'audio') audioFilesChanged++;
          allDiffs.push({
            path: p,
            category: r.category,
            status: 'modified',
            fromSizeBytes: l.sizeBytes,
            toSizeBytes: r.sizeBytes,
            fromSha256: l.sha256,
            toSha256: r.sha256,
          });
        }
      }
    }

    const diffHashes = (a: Record<string, string>, b: Record<string, string>) => {
      const addedKeys: string[] = [];
      const modifiedKeys: string[] = [];
      const deletedKeys: string[] = [];
      const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
      for (const k of [...keys].sort()) {
        const av = a?.[k];
        const bv = b?.[k];
        if (!av && bv) addedKeys.push(k);
        else if (av && !bv) deletedKeys.push(k);
        else if (av !== bv) modifiedKeys.push(k);
      }
      return { addedKeys, modifiedKeys, deletedKeys };
    };

    const lessons = diffHashes(left.summary.lessonHashes, right.summary.lessonHashes);
    const questions = diffHashes(left.summary.questionHashes, right.summary.questionHashes);
    const manifests = diffHashes(left.summary.manifestEntryHashes, right.summary.manifestEntryHashes);

    const contentDiff: VersionContentDiffSummary = {
      lessonsAdded: lessons.addedKeys,
      lessonsModified: lessons.modifiedKeys,
      lessonsDeleted: lessons.deletedKeys,
      questionsAdded: questions.addedKeys,
      questionsModified: questions.modifiedKeys,
      questionsDeleted: questions.deletedKeys,
      animationsChanged,
      illustrationsChanged,
      audioFilesChanged,
      manifestEntriesChanged:
        manifests.addedKeys.length + manifests.modifiedKeys.length + manifests.deletedKeys.length,
    };

    return {
      ok: true,
      diff: {
        fromRef: left.ref,
        toRef: right.ref,
        totals: { added, modified, deleted, unchanged, totalBytesDelta },
        byCategory,
        contentDiff,
        files: allDiffs.slice(0, MAX_DIFF_FILES_RETURNED),
        truncated: allDiffs.length > MAX_DIFF_FILES_RETURNED,
      },
    };
  }

  // ==========================================================================
  // Restore & Rollback (with preview, SHA-256 verification & pre-rollback backup)
  // ==========================================================================

  public previewRollback(
    targetVersionId: string,
    actor: VersionActor,
  ): { ok: true; preview: RollbackPreviewResult } | { ok: false; status: number; error: string } {
    const target = this.getVersionById(targetVersionId);
    if (!target) return { ok: false, status: 404, error: 'Target version not found.' };
    const manifest = this.loadReleaseManifest(targetVersionId);
    if (!manifest) return { ok: false, status: 404, error: 'Backup manifest is missing for this version.' };

    const current = this.scanWorkspace(false);
    const targetMap = new Map(manifest.files.map((f) => [f.path, f]));
    const currentMap = new Map(current.files.map((f) => [f.path, f]));

    const filesToRestore: Array<{ path: string; category: VersionFileCategory; action: 'restore' | 'update' }> = [];
    const filesToRemove: Array<{ path: string; category: VersionFileCategory }> = [];
    let unchangedFileCount = 0;
    let missingObjectCount = 0;

    for (const [p, tf] of targetMap.entries()) {
      const objPath = this.objectPathForHash(tf.sha256);
      if (!fs.existsSync(objPath)) missingObjectCount++;
      const cf = currentMap.get(p);
      if (!cf) {
        filesToRestore.push({ path: p, category: tf.category, action: 'restore' });
      } else if (cf.sha256 !== tf.sha256) {
        filesToRestore.push({ path: p, category: tf.category, action: 'update' });
      } else {
        unchangedFileCount++;
      }
    }

    for (const [p, cf] of currentMap.entries()) {
      if (!targetMap.has(p)) {
        filesToRemove.push({ path: p, category: cf.category });
      }
    }

    const totalImpacted = filesToRestore.length + filesToRemove.length;

    this.recordAudit({
      actor,
      action: 'rollback_previewed',
      allowed: true,
      targetVersionId: target.id,
      targetVersion: target.version,
      summary: `Previewed rollback to v${target.version} (${totalImpacted} file(s) would change).`,
    });

    return {
      ok: true,
      preview: {
        target,
        currentVersion: this.readPackageVersion(),
        currentPublishedVersion: this.getCurrentPublished()?.version ?? null,
        integrityOk: missingObjectCount === 0,
        missingObjectCount,
        filesToRestore: filesToRestore.slice(0, MAX_PREVIEW_FILES_RETURNED),
        filesToRemove: filesToRemove.slice(0, MAX_PREVIEW_FILES_RETURNED),
        unchangedFileCount,
        totalFilesImpacted: totalImpacted,
        preRollbackBackupWillBeCreated: true,
        studentDataPreserved: true,
        preservedDataNotice:
          'All student accounts, scores, stars, progress, and leaderboard records are stored in Firestore and will NOT be touched or rolled back.',
        truncated:
          filesToRestore.length > MAX_PREVIEW_FILES_RETURNED ||
          filesToRemove.length > MAX_PREVIEW_FILES_RETURNED,
      },
    };
  }

  public executeRollback(
    targetVersionId: string,
    actor: VersionActor,
    onAfterRestore?: () => void,
  ):
    | { ok: true; restoredTo: VersionRecord; preRollbackBackup: VersionRecord; restoredFiles: number; removedFiles: number }
    | { ok: false; status: number; error: string } {
    const target = this.getVersionById(targetVersionId);
    if (!target) return { ok: false, status: 404, error: 'Target version not found.' };
    const manifest = this.loadReleaseManifest(targetVersionId);
    if (!manifest) return { ok: false, status: 404, error: 'Backup manifest is missing for this version.' };

    // 1. Verify SHA-256 integrity of EVERY object before mutating a single working file
    for (const f of manifest.files) {
      if (isExcludedRelativePath(f.path)) continue;
      const objPath = this.objectPathForHash(f.sha256);
      if (!fs.existsSync(objPath)) {
        return {
          ok: false,
          status: 500,
          error: `Backup integrity check failed: missing object for ${f.path}. Rollback aborted safely.`,
        };
      }
      const actualHash = sha256Buffer(fs.readFileSync(objPath));
      if (actualHash !== f.sha256) {
        return {
          ok: false,
          status: 500,
          error: `Backup integrity check failed: checksum mismatch for ${f.path}. Rollback aborted safely.`,
        };
      }
    }

    // 2. Always save a full pre-rollback backup of the current working tree first!
    const preBak = this.createBackupRelease({
      version: this.readPackageVersion(),
      stage: 'development',
      title: `Pre-rollback safety backup (before v${target.version})`,
      summary: `Automatic snapshot captured immediately prior to restoring v${target.version} (${target.id}).`,
      changes: [`Safety snapshot created before rollback to v${target.version}`],
      fixes: [],
      actor,
      isAutoBackup: true,
      commitGit: true,
    });
    if (!preBak.ok) {
      return { ok: false, status: 500, error: 'Could not create mandatory pre-rollback backup. Rollback aborted.' };
    }

    // 3. Apply target files safely inside confined workspace root
    const current = this.scanWorkspace(false);
    const targetMap = new Map(manifest.files.filter((f) => !isExcludedRelativePath(f.path)).map((f) => [f.path, f]));
    let restoredFiles = 0;
    let removedFiles = 0;

    for (const [relPosix, tf] of targetMap.entries()) {
      const dest = this.resolveConfined(this.rootDir, relPosix);
      const currentEntry = current.files.find((c) => c.path === relPosix);
      if (currentEntry && currentEntry.sha256 === tf.sha256) continue;
      safeMkdirSync(path.dirname(dest));
      const buf = fs.readFileSync(this.objectPathForHash(tf.sha256));
      const tmp = `${dest}.restore.tmp`;
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, dest);
      restoredFiles++;
    }

    // 4. Remove tracked files that did not exist in the target backup (never removes excluded/sensitive/student data)
    for (const cf of current.files) {
      if (isExcludedRelativePath(cf.path)) continue;
      if (!targetMap.has(cf.path)) {
        const dest = this.resolveConfined(this.rootDir, cf.path);
        if (fs.existsSync(dest)) {
          fs.unlinkSync(dest);
          removedFiles++;
        }
      }
    }

    // 5. Record active published pointer when rolling back to a stable/approved release
    if (target.stage === 'published' || target.stage === 'approved') {
      this.registry.currentPublishedId = target.id;
      this.registry.lastStableId = target.id;
      target.rollbackFromVersionId = preBak.record.id;
    }
    this.saveRegistry();

    this.tryGitCommitAndTag(`[rollback -> v${target.version}] Restored ${restoredFiles} file(s), removed ${removedFiles} file(s)`);

    this.recordAudit({
      actor,
      action: 'version_rolled_back',
      allowed: true,
      targetVersionId: target.id,
      targetVersion: target.version,
      stageTo: target.stage,
      summary: `Rolled back application code/content to v${target.version}. Student data preserved intact.`,
      details: `Restored ${restoredFiles} file(s), removed ${removedFiles} file(s). Pre-rollback backup: ${preBak.record.id}.`,
    });

    if (onAfterRestore) {
      try {
        onAfterRestore();
      } catch {
        // Non-fatal reload hook error
      }
    }

    return {
      ok: true,
      restoredTo: target,
      preRollbackBackup: preBak.record,
      restoredFiles,
      removedFiles,
    };
  }

  // ==========================================================================
  // Safe Deletion (blocks deleting published, approved, protected, or last stable)
  // ==========================================================================

  public deleteVersion(
    versionId: string,
    actor: VersionActor,
  ): { ok: true; deletedId: string } | { ok: false; status: number; error: string } {
    const record = this.getVersionById(versionId);
    if (!record) return { ok: false, status: 404, error: 'Version record not found.' };

    if (
      record.stage === 'published' ||
      record.stage === 'approved' ||
      record.isProtected ||
      record.id === this.registry.currentPublishedId ||
      record.id === this.registry.lastStableId
    ) {
      this.recordAudit({
        actor,
        action: 'unauthorized_action_blocked',
        allowed: false,
        targetVersionId: record.id,
        targetVersion: record.version,
        summary: `Prevented deletion of protected ${record.stage} version v${record.version}.`,
      });
      return {
        ok: false,
        status: 409,
        error: `Version v${record.version} is protected (${record.stage} / stable backup) and cannot be deleted.`,
      };
    }

    this.registry.versions = this.registry.versions.filter((v) => v.id !== versionId);
    this.saveRegistry();

    const manPath = this.releaseManifestPath(versionId);
    if (fs.existsSync(manPath)) {
      fs.unlinkSync(manPath);
    }

    this.recordAudit({
      actor,
      action: 'version_deleted',
      allowed: true,
      targetVersionId: record.id,
      targetVersion: record.version,
      stageFrom: record.stage,
      summary: `Deleted non-stable ${record.stage} draft/backup v${record.version} (${record.title}).`,
    });

    return { ok: true, deletedId: versionId };
  }
}
