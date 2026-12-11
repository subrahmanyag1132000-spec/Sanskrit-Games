/**
 * Automated verification suite for ShabdaFun Complete Content Extraction,
 * Bulk Audio Library Store, WAV Header Validator, PKZIP Exporter,
 * Resumable Bulk Queue, and Manifest-First Instant Playback.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildCompleteShabdaFunAudioInventory,
  isPrimarilySanskrit,
} from '../server/contentAudioInventory.ts';
import { createZipArchive, parseWavHeader } from '../server/wavAndZipUtils.ts';
import { AudioLibraryStore } from '../server/audioLibraryStore.ts';

function createSyntheticPcmWav(durationSec = 0.5, sampleRate = 24000): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const numSamples = Math.round(durationSec * sampleRate);
  const dataBytes = numSamples * numChannels * (bitsPerSample / 8);
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(numChannels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buf.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < numSamples; i++) {
    const s = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 6000);
    buf.writeInt16LE(s, 44 + i * 2);
  }
  return buf;
}

async function runTests(): Promise<void> {
  console.log('=== 1. Testing isPrimarilySanskrit & Content Extraction ===');
  assert.equal(isPrimarilySanskrit('गजः'), true, 'Pure Sanskrit word must be sa');
  assert.equal(isPrimarilySanskrit('बालकः विद्यालयं गच्छति।'), true, 'Pure Sanskrit sentence must be sa');
  assert.equal(
    isPrimarilySanskrit('Here बालकः means boy in singular (Ekavachanam).'),
    false,
    'English explanation quoting 1 Sanskrit word must NOT be classified as Sanskrit',
  );
  assert.equal(
    isPrimarilySanskrit('Choose the correct option for गजः'),
    false,
    'English prompt quoting 1 Sanskrit word must be en',
  );

  const nowIso = new Date().toISOString();
  const inventory = buildCompleteShabdaFunAudioInventory({
    liveCmsItems: [
      {
        id: 'cms-test-1',
        title: 'Test Word',
        sanskritText: 'मयूरः नृत्यति।',
        englishMeaning: 'The peacock dances.',
        singularForm: 'मयूरः',
        pluralForm: 'मयूराः',
        category: 'vocabulary',
        status: 'published',
        order: 1,
        updatedAt: nowIso,
      },
      {
        id: 'cms-dvivachana-skip',
        title: 'Should skip dual',
        sanskritText: 'द्विवचनम् रूपम्',
        englishMeaning: 'Dual form (excluded)',
        category: 'vocabulary',
        status: 'published',
        order: 2,
        updatedAt: nowIso,
      },
    ],
    liveCmsGames: [
      {
        id: 'daily-challenge',
        title: 'Test Game',
        sanskritTitle: 'शब्दक्रीडा',
        description: 'Test game description',
        instructions: 'शब्दान् योजयतु।',
        enabled: true,
        order: 1,
        questionCount: 10,
        difficulty: 'easy',
        ageGroups: ['5-7'],
        status: 'published',
        updatedAt: nowIso,
      },
    ],
  });

  assert.ok(
    inventory.entries.length > 500,
    `Expected >500 extracted items, got ${inventory.entries.length}`,
  );
  assert.ok(
    inventory.sanskritEntries > 500,
    `Expected >500 Sanskrit items, got ${inventory.sanskritEntries}`,
  );
  assert.ok(
    inventory.entries.some((i) => i.sourceText === 'मयूरः नृत्यति।'),
    'CMS sanskritText should be extracted',
  );
  assert.ok(
    inventory.entries.some((i) => i.sourceText === 'मयूराः'),
    'CMS pluralForm should be extracted',
  );
  assert.ok(
    inventory.entries.some((i) => i.sourceText === 'शब्दक्रीडा'),
    'CMS game sanskritTitle should be extracted',
  );
  assert.ok(
    !inventory.entries.some((i) => i.sourceText.includes('द्विवचन')),
    'Zero द्विवचनम् items may appear in extracted inventory',
  );

  // Deduplication check: no duplicate (languageCode|normalizedSourceText)
  const seenKeys = new Set<string>();
  for (const item of inventory.entries) {
    const k = `${item.languageCode}|${item.sourceText.normalize('NFC').replace(/\s+/g, ' ').trim()}`;
    assert.equal(seenKeys.has(k), false, `Duplicate extracted key found: ${k}`);
    seenKeys.add(k);
  }
  console.log(
    `  PASS: Extracted ${inventory.entries.length} unique items (${inventory.sanskritEntries} Sanskrit, ${inventory.englishSupportEntries} English). Breakdown:`,
    inventory.sanskritBreakdown,
  );

  console.log('=== 2. Testing WAV Header Parser ===');
  const validWav = createSyntheticPcmWav(1.25, 24000);
  const parsed = parseWavHeader(validWav);
  assert.equal(parsed.valid, true, 'Synthetic PCM WAV must parse cleanly');
  assert.equal(parsed.sampleRate, 24000);
  assert.equal(parsed.channels, 1);
  assert.ok(Math.abs(parsed.durationSec - 1.25) < 0.02, `Expected ~1.25s, got ${parsed.durationSec}`);

  const corrupt = parseWavHeader(Buffer.from('NOT_A_WAV_FILE_AT_ALL'));
  assert.equal(corrupt.valid, false, 'Corrupt non-WAV buffer must fail validation');
  const tiny = parseWavHeader(Buffer.alloc(20));
  assert.equal(tiny.valid, false, 'Tiny buffer must fail validation');
  console.log(
    `  PASS: WAV parser verified (${parsed.durationSec}s @ ${parsed.sampleRate}Hz) and rejected corrupt buffers.`,
  );

  console.log('=== 3. Testing Isolated AudioLibraryStore, Manifest, Verification, Queue Recovery & ZIP ===');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shabdafun-audio-test-'));
  try {
    const store = new AudioLibraryStore(tmpDir);
    const syncRes = store.syncCompleteInventory({
      liveCmsItems: [
        {
          id: 'cms-smoke-1',
          title: 'Smoke',
          sanskritText: 'शुकः वदति।',
          englishMeaning: 'The parrot speaks.',
          category: 'sentence',
          status: 'published',
          order: 1,
          updatedAt: nowIso,
        },
      ],
    });
    assert.ok(syncRes.totalInventoryItems > 500);

    const targetAsset = store
      .listAssets({ language: 'sa' })
      .find((a) => a.sourceText === 'शुकः वदति।');
    assert.ok(targetAsset, 'Newly synced CMS sentence should exist in store');

    const uploadRes = store.uploadManualAudio({
      assetId: targetAsset.id,
      audioBase64: validWav.toString('base64'),
      autoApprove: true,
    });
    assert.equal(uploadRes.ok, true, 'Uploading valid WAV must succeed');
    if (uploadRes.ok) {
      assert.ok(
        uploadRes.asset.publicUrl?.startsWith('/shabdafun-audio/'),
        `Expected /shabdafun-audio/ URL, got ${uploadRes.asset.publicUrl}`,
      );
      assert.ok(
        typeof uploadRes.asset.durationSec === 'number' && uploadRes.asset.durationSec > 1.0,
        'Uploaded WAV should record verified durationSec',
      );
    }

    // Verify instant read-only playback lookup by ID (zero TTS calls)
    const playable = store.getStoredPlayableAssetById(targetAsset.id);
    assert.ok(playable, 'getStoredPlayableAssetById must return stored WAV');
    assert.equal(playable?.mimeType, 'audio/wav');
    assert.equal(playable?.buffer.length, validWav.length);

    // Verify public manifest JSON exists on disk inside sandboxed rootDir and contains our asset
    const manifestPath = path.join(
      tmpDir,
      'public',
      'shabdafun-audio',
      'manifest',
      'audio-manifest.json',
    );
    const publicManifest = store.getPublicAudioManifest();
    assert.ok(
      publicManifest.assets.some((a) => a.id === targetAsset.id),
      'Public audio manifest must contain the stored asset',
    );
    assert.equal(fs.existsSync(manifestPath), true, 'audio-manifest.json must be written atomically');
    const diskManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.ok(
      Array.isArray(diskManifest.entries) &&
        diskManifest.entries.some((a: { id: string }) => a.id === targetAsset.id),
      'audio-manifest.json on disk must contain the stored asset',
    );

    // Verify integrity report
    const verifyReport = store.verifyLibraryIntegrity();
    assert.ok(verifyReport.validStoredFiles >= 1, 'Integrity check must count valid WAV');
    assert.equal(verifyReport.corruptFiles.length, 0, 'Zero corrupt files expected');

    // Verify ZIP archive creation & PKZIP structure
    const zipBuilt = store.buildLibraryZipArchive();
    assert.equal(fs.existsSync(zipBuilt.zip.zipPath), true, 'ZIP archive must exist');
    assert.ok(zipBuilt.zip.fileCount >= 2, 'ZIP archive must include manifest + at least 1 WAV');
    const zipBytes = fs.readFileSync(zipBuilt.zip.zipPath);
    assert.equal(
      zipBytes.subarray(0, 4).toString('binary'),
      'PK\x03\x04',
      'ZIP local file signature must be PK\\x03\\x04',
    );
    assert.ok(
      zipBytes.indexOf(Buffer.from('shabdafun-audio/manifest/audio-manifest.json')) > 0,
      'ZIP must contain shabdafun-audio/manifest/audio-manifest.json',
    );
    assert.ok(
      zipBytes.indexOf(Buffer.from('PK\x05\x06')) > 0,
      'ZIP must contain valid End of Central Directory (EOCD) record',
    );

    // Verify bulk queue crash-recovery persistence
    const queueFile = path.join(tmpDir, 'audio-library', 'bulk-queue.json');
    fs.writeFileSync(
      queueFile,
      JSON.stringify({
        status: 'running',
        scope: 'missing-sanskrit',
        concurrency: 1,
        onlySanskrit: true,
        sectionFilter: null,
        contentTypeFilter: null,
        queueAssetIds: ['a1', 'a2', 'a3'],
        cursorIndex: 1,
        totalQueued: 3,
        completedIds: ['a1'],
        skippedIds: [],
        failedItems: [],
        currentAssetIds: ['a2'],
        currentSourceTexts: ['test'],
        startedAt: nowIso,
        updatedAt: nowIso,
        finishedAt: null,
      }),
      'utf8',
    );

    const recoveredStore = new AudioLibraryStore(tmpDir);
    const recoveredQueue = recoveredStore.getBulkQueueStatus();
    assert.equal(
      recoveredQueue.status,
      'paused',
      'Unfinished running queue must recover as paused after restart',
    );
    assert.equal(recoveredQueue.cursorIndex, 1, 'Recovered queue must preserve exact cursorIndex');
    assert.equal(
      recoveredQueue.workerActive,
      false,
      'Recovered queue must not claim workerActive until resumed',
    );

    // Verify enqueueNewMissingSanskritItems never re-queues already-approved items
    const enqCount = recoveredStore.enqueueNewMissingSanskritItems([targetAsset.id, 'p2-vocab-gaja']);
    assert.ok(
      !recoveredStore.getBulkQueueStatus().queueAssetIds.includes(targetAsset.id),
      'Approved stored asset must never be queued',
    );
    console.log(
      `  PASS: Store, manifest, integrity check (${verifyReport.validStoredFiles} valid audio), ZIP (${zipBuilt.zip.fileCount} entries, ${zipBuilt.zip.totalBytes} bytes), and queue recovery (${enqCount} newly queued) all passed!`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Standalone createZipArchive unit test
  const zipTmp = path.join(os.tmpdir(), `shabdafun-zip-unit-${Date.now()}.zip`);
  try {
    const res = createZipArchive(
      [
        { name: 'shabdafun-audio/manifest/audio-manifest.json', data: Buffer.from('{"ok":true}\n') },
        { name: 'shabdafun-audio/words/test.wav', data: validWav },
      ],
      zipTmp,
    );
    assert.equal(res.fileCount, 2);
    assert.ok(res.totalBytes > validWav.length);
  } finally {
    if (fs.existsSync(zipTmp)) fs.unlinkSync(zipTmp);
  }

  console.log('\nALL BULK AUDIO LIBRARY TESTS PASSED.');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
