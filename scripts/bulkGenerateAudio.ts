/**
 * ShabdaFun CLI Bulk Audio Generator & Verifier (VEXYL_TTS Aryan · sa-IN).
 *
 * Usage:
 *   npx tsx scripts/bulkGenerateAudio.ts --verify-only --build-zip
 *   npx tsx scripts/bulkGenerateAudio.ts --sample 4 --build-zip
 *   npx tsx scripts/bulkGenerateAudio.ts --all --build-zip
 */
import fs from 'node:fs';
import { AudioLibraryStore } from '../server/audioLibraryStore.ts';
import { AbhyasaStore } from '../server/abhyasaStore.ts';
import { DeveloperCmsStore } from '../server/developerCmsStore.ts';
import { getVexylTtsAdapter } from '../server/ttsProviderAdapter.ts';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const verifyOnly = args.includes('--verify-only');
  const buildZip = args.includes('--build-zip');
  const runAll = args.includes('--all');
  const sampleIdx = args.indexOf('--sample');
  const sampleLimit =
    sampleIdx >= 0 && args[sampleIdx + 1] ? Math.max(1, Number(args[sampleIdx + 1]) || 4) : 4;

  const rootDir = process.cwd();
  const abhyasaStore = new AbhyasaStore(rootDir);
  const cmsStore = new DeveloperCmsStore(rootDir);
  const audioStore = new AudioLibraryStore(rootDir);

  const sync = audioStore.syncCompleteInventory({
    liveAbhyasaExercises: abhyasaStore.listExercisesWithValidation().map((item) => item.exercise),
    liveCmsItems: cmsStore.listSanskritContent(),
    liveCmsGames: cmsStore.listGames(),
  });

  console.log('--- Inventory Sync ---');
  console.log(
    JSON.stringify(
      {
        totalInventoryItems: sync.totalInventoryItems,
        sanskritEntries: sync.sanskritEntries,
        englishSupportEntries: sync.englishSupportEntries,
        sanskritBreakdown: sync.sanskritBreakdown,
        newlyAdded: sync.newlyAdded,
        alreadyStored: sync.alreadyStored,
        reclassifiedEnglish: sync.reclassifiedEnglish,
      },
      null,
      2,
    ),
  );

  const idsIdx = args.indexOf('--ids');
  const explicitIds =
    idsIdx >= 0 && args[idsIdx + 1]
      ? args[idsIdx + 1]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  if (!verifyOnly) {
    const health = await getVexylTtsAdapter().checkHealth(true);
    console.log('--- VEXYL_TTS Health ---', JSON.stringify(health));
    if (!health.reachable) {
      console.warn('VEXYL_TTS server is currently unreachable; skipping live generation.');
    } else {
      const missingSanskrit = audioStore
        .listAssets({ language: 'sa' })
        .filter(
          (a) =>
            a.kind !== 'sfx' &&
            !a.fileLocation &&
            a.approvalStatus !== 'approved',
        );

      let targets = missingSanskrit;
      if (explicitIds.length > 0) {
        targets = explicitIds
          .map((id) => audioStore.getAssetById(id))
          .filter((a): a is NonNullable<typeof a> => Boolean(a && a.languageCode === 'sa' && a.kind !== 'sfx'));
      } else if (!runAll) {
        const picked: typeof missingSanskrit = [];
        const pickedIds = new Set<string>();
        for (const ct of ['feedback', 'word', 'instruction', 'question', 'answer', 'sentence'] as const) {
          const match = missingSanskrit
            .filter((a) => a.contentType === ct && a.sourceText.length <= 45)
            .sort((a, b) => a.priority - b.priority || a.sourceText.length - b.sourceText.length)[0];
          if (match && !pickedIds.has(match.id) && picked.length < sampleLimit) {
            picked.push(match);
            pickedIds.add(match.id);
          }
        }
        for (const a of missingSanskrit) {
          if (picked.length >= sampleLimit) break;
          if (!pickedIds.has(a.id)) {
            picked.push(a);
            pickedIds.add(a.id);
          }
        }
        targets = picked;
      }

      console.log(`--- Generating ${targets.length} Sanskrit WAV clips via VEXYL Aryan (sa-IN) ---`);
      let okCount = 0;
      let failCount = 0;
      for (let i = 0; i < targets.length; i += 1) {
        const asset = targets[i];
        const t0 = Date.now();
        const res = await audioStore.adminGenerateOrRegenerate(asset.id, 'Aryan (VEXYL)', {
          confirmOverwriteApproved: false,
        });
        const dt = ((Date.now() - t0) / 1000).toFixed(1);
        if (res && res.ok) {
          okCount += 1;
          console.log(
            `  [${i + 1}/${targets.length}] OK (${dt}s) [${asset.contentType}] ${asset.id} -> ${res.asset.publicUrl} (${res.asset.fileSizeBytes} B, ${res.asset.durationSec ?? '?'}s)`,
          );
        } else {
          failCount += 1;
          console.log(
            `  [${i + 1}/${targets.length}] FAIL (${dt}s) ${asset.id}: ${res ? res.message : 'Asset not found or unsupported'}`,
          );
        }
      }
      console.log(`Generation batch finished: ${okCount} saved, ${failCount} failed.`);
    }
  }

  const verification = audioStore.verifyLibraryIntegrity();
  console.log('--- Library Integrity Verification ---');
  console.log(JSON.stringify(verification, null, 2));

  if (buildZip) {
    const built = audioStore.buildLibraryZipArchive();
    console.log('--- ZIP Archive Built ---');
    console.log(JSON.stringify(built.zip, null, 2));
    console.log(`ZIP exists on disk: ${fs.existsSync(built.zip.zipPath)}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
