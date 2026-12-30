import path from 'node:path';
import { VersionControlStore } from '../server/versionControlStore.ts';

const ROOT_DIR = path.resolve(process.cwd());
const store = new VersionControlStore(ROOT_DIR);

const cmd = process.argv[2] || 'status';

if (cmd === 'status') {
  const ov = store.getOverview('SUPER_ADMIN');
  console.log(JSON.stringify({
    currentPublished: ov.currentPublished?.version ?? null,
    packageVersion: ov.packageVersion,
    stageCounts: ov.stageCounts,
    vault: ov.vault,
    git: ov.git,
  }, null, 2));
} else if (cmd === 'seed-baseline') {
  const existing = store.getCurrentPublished();
  if (existing) {
    console.log(`Baseline already published: v${existing.version} (${existing.id})`);
    process.exit(0);
  }
  const res = store.createBackupRelease({
    version: '1.9.0',
    stage: 'published',
    title: 'Abhyāsa 1.1–1.9 HD Animated Release & Version Control',
    summary:
      'Complete HD animated WebP illustrations across Abhyāsa 1.1–1.9, global Developer Question Preview, and recoverable Version Control & Backup Vault.',
    changes: [
      'Completed HD animated WebP illustrations for Abhyāsa 1.1 through 1.9 (asti-nasti)',
      'Added semantic Version Control, deduplicated SHA-256 backup vault, Git tagging, and rollback preview',
      'Protected student accounts, scores, stars, progress, and leaderboard records in Firestore separately from code rollbacks',
    ],
    fixes: [
      'Grounded presence rings behind objects and clarified missing-item ghosts in Abhyāsa 1.9',
      'Hardened release promotion pipeline so drafts never overwrite the stable published version',
    ],
    actor: {
      email: 'subrahmanyag2000@gmail.com',
      uid: 'owner-baseline',
      role: 'SUPER_ADMIN',
    },
    isAutoBackup: false,
    commitGit: true,
  });
  if (!res.ok) {
    console.error('Failed to seed baseline:', res.error);
    process.exit(1);
  }
  console.log(`Seeded published baseline v${res.record.version} (${res.record.id})`);
  console.log(`Files: ${res.record.fileCount}, Size: ${(res.record.totalSizeBytes / (1024 * 1024)).toFixed(2)} MiB, Git: ${res.record.gitCommit} (${res.record.gitTag})`);
} else {
  console.error(`Unknown command: ${cmd}. Use "status" or "seed-baseline".`);
  process.exit(1);
}
