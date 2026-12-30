export type ReleaseStage = 'development' | 'testing' | 'approved' | 'published';

export type VersionFileCategory =
  | 'source'
  | 'server'
  | 'shared'
  | 'config'
  | 'abhyasa-content'
  | 'manifest'
  | 'illustration'
  | 'animation'
  | 'audio'
  | 'script'
  | 'other';

export interface VersionFileEntry {
  path: string;
  sha256: string;
  sizeBytes: number;
  category: VersionFileCategory;
}

export interface ContentSnapshotSummary {
  lessonCount: number;
  questionCount: number;
  optionCount: number;
  abhyasaAnimCount: number;
  vocabAnimCount: number;
  audioFileCount: number;
  illustrationFileCount: number;
  /** Compact SHA-256 fingerprint per lesson id for instant lesson-level diffing */
  lessonHashes: Record<string, string>;
  /** Compact SHA-256 fingerprint per question key ("lessonId::questionId") */
  questionHashes: Record<string, string>;
  /** Compact SHA-256 fingerprint per manifest key */
  manifestEntryHashes: Record<string, string>;
}

export interface VersionRecord {
  id: string;
  version: string;
  stage: ReleaseStage;
  title: string;
  summary: string;
  changes: string[];
  fixes: string[];
  releaseDate: string;
  createdAt: string;
  authorEmail: string;
  authorUid: string;
  authorRole: 'SUPER_ADMIN' | 'SYSTEM';
  isAutoBackup: boolean;
  isProtected: boolean;
  backupId: string;
  fileCount: number;
  totalSizeBytes: number;
  contentDigest: string;
  contentSummary: {
    lessonCount: number;
    questionCount: number;
    optionCount: number;
    abhyasaAnimCount: number;
    vocabAnimCount: number;
    audioFileCount: number;
    illustrationFileCount: number;
  };
  gitCommit: string | null;
  gitTag: string | null;
  gitBranch: string | null;
  testedBy: string | null;
  testedAt: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  publishedBy: string | null;
  publishedAt: string | null;
  rollbackFromVersionId: string | null;
}

export interface VersionFileDiffEntry {
  path: string;
  category: VersionFileCategory;
  status: 'added' | 'modified' | 'deleted';
  fromSizeBytes: number | null;
  toSizeBytes: number | null;
  fromSha256: string | null;
  toSha256: string | null;
}

export interface VersionContentDiffSummary {
  lessonsAdded: string[];
  lessonsModified: string[];
  lessonsDeleted: string[];
  questionsAdded: string[];
  questionsModified: string[];
  questionsDeleted: string[];
  animationsChanged: number;
  illustrationsChanged: number;
  audioFilesChanged: number;
  manifestEntriesChanged: number;
}

export interface VersionDiffResult {
  fromRef: { id: string; version: string; stage: ReleaseStage | 'working'; label: string };
  toRef: { id: string; version: string; stage: ReleaseStage | 'working'; label: string };
  totals: {
    added: number;
    modified: number;
    deleted: number;
    unchanged: number;
    totalBytesDelta: number;
  };
  byCategory: Record<VersionFileCategory, { added: number; modified: number; deleted: number }>;
  contentDiff: VersionContentDiffSummary;
  files: VersionFileDiffEntry[];
  truncated: boolean;
}

export interface RollbackPreviewResult {
  target: VersionRecord;
  currentVersion: string;
  currentPublishedVersion: string | null;
  integrityOk: boolean;
  missingObjectCount: number;
  filesToRestore: Array<{ path: string; category: VersionFileCategory; action: 'restore' | 'update' }>;
  filesToRemove: Array<{ path: string; category: VersionFileCategory }>;
  unchangedFileCount: number;
  totalFilesImpacted: number;
  preRollbackBackupWillBeCreated: boolean;
  studentDataPreserved: true;
  preservedDataNotice: string;
  truncated: boolean;
}

export type VersionAuditAction =
  | 'version_created'
  | 'auto_backup_created'
  | 'stage_promoted'
  | 'version_approved'
  | 'version_published'
  | 'rollback_previewed'
  | 'version_rolled_back'
  | 'version_deleted'
  | 'version_protection_changed'
  | 'unauthorized_action_blocked';

export interface VersionAuditEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  actorUid: string;
  actorRole: 'SUPER_ADMIN' | 'TEMPORARY_DEVELOPER' | 'LEARNER' | 'ANONYMOUS' | 'SYSTEM';
  action: VersionAuditAction;
  allowed: boolean;
  targetVersionId: string | null;
  targetVersion: string | null;
  stageFrom: ReleaseStage | null;
  stageTo: ReleaseStage | null;
  summary: string;
  details?: string;
}

export interface GitStatusSummary {
  available: boolean;
  initialized: boolean;
  branch: string | null;
  headCommit: string | null;
  headShort: string | null;
  dirtyFileCount: number;
  tagCount: number;
  latestTag: string | null;
}

export interface VersionVaultStats {
  totalReleases: number;
  totalBackups: number;
  autoBackupCount: number;
  protectedCount: number;
  uniqueObjects: number;
  deduplicatedSizeBytes: number;
  lastStableVersion: string | null;
  lastStableBackupId: string | null;
  lastAutoBackupAt: string | null;
}

export interface VersionOverviewPayload {
  currentPublished: VersionRecord | null;
  packageVersion: string;
  suggestedNext: {
    patch: string;
    minor: string;
    major: string;
  };
  stageCounts: Record<ReleaseStage, number>;
  git: GitStatusSummary;
  vault: VersionVaultStats;
  versions: VersionRecord[];
  actorRole: 'SUPER_ADMIN' | 'TEMPORARY_DEVELOPER';
  canMutate: boolean;
  studentDataIsolationNote: string;
}

export const SEMVER_REGEX = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export const ALLOWED_STAGE_TRANSITIONS: Record<ReleaseStage, ReleaseStage[]> = {
  development: ['testing'],
  testing: ['development', 'approved'],
  approved: ['testing', 'published'],
  published: [],
};

export function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const da = Number.isFinite(pa[i]) ? pa[i] : 0;
    const db = Number.isFinite(pb[i]) ? pb[i] : 0;
    if (da !== db) return da < db ? -1 : 1;
  }
  return 0;
}

export function bumpSemver(base: string, part: 'major' | 'minor' | 'patch'): string {
  const clean = SEMVER_REGEX.test(base.trim()) ? base.trim() : '1.0.0';
  const [maj, min, pat] = clean.split('.').map(Number);
  if (part === 'major') return `${maj + 1}.0.0`;
  if (part === 'minor') return `${maj}.${min + 1}.0`;
  return `${maj}.${min}.${pat + 1}`;
}
