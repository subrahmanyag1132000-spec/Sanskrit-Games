#!/usr/bin/env tsx
/**
 * ShabdaFun Standalone Durable Audio Background Worker (`scripts/audioBackgroundWorker.ts`)
 *
 * Runs independently of any browser tab or frontend dev server on an always-on host (VM, Mac mini,
 * VPS, or systemd/pm2 service alongside VEXYL_TTS). Processes `audio-library/bulk-queue.json` using
 * VEXYL Aryan (`sa-IN`) ONLY — Google TTS is never used.
 *
 * Usage:
 *   npx tsx scripts/audioBackgroundWorker.ts --section "Frog Feedback"
 *   npx tsx scripts/audioBackgroundWorker.ts --all-sections
 *   npx tsx scripts/audioBackgroundWorker.ts --resume
 *   npx tsx scripts/audioBackgroundWorker.ts --daemon
 */

import path from 'node:path';
import { AudioLibraryStore } from '../server/audioLibraryStore.ts';
import { AbhyasaStore } from '../server/abhyasaStore.ts';
import { DeveloperCmsStore } from '../server/developerCmsStore.ts';
import { getVexylTtsAdapter } from '../server/ttsProviderAdapter.ts';

function parseArgs(argv: string[]) {
  let section: string | null = null;
  let allSections = false;
  let resumeOnly = false;
  let daemon = false;
  let pollMs = 5000;

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--section' && argv[i + 1]) {
      section = argv[++i];
    } else if (a === '--all-sections') {
      allSections = true;
    } else if (a === '--resume') {
      resumeOnly = true;
    } else if (a === '--daemon') {
      daemon = true;
    } else if (a === '--poll-ms' && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n >= 1000) pollMs = Math.floor(n);
    }
  }
  return { section, allSections, resumeOnly, daemon, pollMs };
}

async function waitForQueueIdle(store: AudioLibraryStore, pollMs: number): Promise<void> {
  let lastLog = '';
  while (true) {
    const q = store.getBulkQueueStatus();
    const summary = `[Worker] status=${q.status} mode=${q.mode} section="${q.activeSection ?? '-'}" progress=${q.cursorIndex}/${q.totalQueued} completed=${q.completedCount} failed=${q.failedCount}`;
    if (summary !== lastLog) {
      console.log(summary);
      lastLog = summary;
    }
    if (!q.workerActive && q.status !== 'running') {
      return;
    }
    await new Promise((r) => setTimeout(r, pollMs));
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const rootDir = path.resolve(process.cwd());
  const audioStore = new AudioLibraryStore(rootDir);
  const abhyasaStore = new AbhyasaStore(rootDir);
  const devCmsStore = new DeveloperCmsStore(rootDir);

  audioStore.syncCompleteInventory({
    liveAbhyasaExercises: abhyasaStore.listExercisesWithValidation().map((i) => i.exercise),
    liveCmsItems: devCmsStore.listSanskritContent(),
    liveCmsGames: devCmsStore.listGames(),
    persist: true,
    autoEnqueueChanges: false,
  });

  const health = await getVexylTtsAdapter().checkHealth();
  console.log('[Worker] VEXYL health:', JSON.stringify(health));
  if (!health.reachable) {
    console.error('[Worker] VEXYL TTS server is unreachable. Exiting without using any fallback.');
    process.exit(1);
  }

  if (args.section) {
    const started = audioStore.startSectionGeneration(args.section);
    if (!started.ok) {
      console.error('[Worker] Failed to start section:', started.error);
      process.exit(1);
    }
    console.log(`[Worker] Started section "${args.section}" (${started.queuedCount} queued).`);
    await waitForQueueIdle(audioStore, 2000);
    return;
  }

  if (args.allSections) {
    const started = audioStore.startAllSectionsGeneration();
    if (!started.ok) {
      console.error('[Worker] Failed to start all sections:', started.error);
      process.exit(1);
    }
    console.log(`[Worker] Started all-sections queue (${started.sectionOrder.length} sections).`);
    await waitForQueueIdle(audioStore, 3000);
    return;
  }

  if (args.resumeOnly) {
    const resumed = audioStore.resumePendingWorkAfterRestart();
    if (!resumed.resumed) {
      const manualResume = audioStore.resumeBulkQueue();
      if (!manualResume.ok) {
        console.log('[Worker] Nothing to resume:', manualResume.error);
        return;
      }
    }
    await waitForQueueIdle(audioStore, 2000);
    return;
  }

  if (args.daemon) {
    console.log(`[Worker] Daemon mode active (polling every ${args.pollMs}ms). Press Ctrl+C to stop.`);
    audioStore.resumePendingWorkAfterRestart();
    // Keep polling persisted queue state
    setInterval(() => {
      const q = audioStore.getBulkQueueStatus();
      if (!q.workerActive && q.status === 'running' && q.remainingCount > 0) {
        audioStore.resumeBulkQueue();
      }
    }, args.pollMs);
    return;
  }

  console.log(
    'Usage: npx tsx scripts/audioBackgroundWorker.ts [--section "<Name>" | --all-sections | --resume | --daemon]',
  );
  console.log('\nDiscovered Sanskrit Sections:');
  for (const s of audioStore.getSectionSummaries()) {
    console.log(
      `  - ${s.sectionName}: ${s.completed}/${s.total} (${s.completionPct}%) | pending=${s.pending} failed=${s.failed} emotions=[${s.assignedEmotions.join(',')}]`,
    );
  }
}

main().catch((err) => {
  console.error('[Worker] Fatal error:', err);
  process.exit(1);
});
