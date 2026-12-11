import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AudioLibraryStore } from '../server/audioLibraryStore.ts';
import {
  VexylTtsAdapter,
  getTtsProviderAdapter,
  listTtsProviderAdapters,
} from '../server/ttsProviderAdapter.ts';

function buildMinimalWavBuffer(sampleRate = 44100): Buffer {
  const numSamples = Math.round(sampleRate * 0.2); // 0.2s
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataSize, 40);
  return buf;
}

async function runTests() {
  const originalEnvUrl = process.env.VEXYL_TTS_BASE_URL;

  try {
    // 1. Adapter registry includes ONLY vexyl-tts (sole generator) and manual-only — ZERO Google/Gemini TTS!
    const adapters = listTtsProviderAdapters();
    const ids = adapters.map((a) => a.id);
    assert.ok(ids.includes('vexyl-tts'), 'vexyl-tts must be registered');
    assert.ok(ids.includes('manual-only'), 'manual-only must be registered');
    assert.equal(
      ids.some((id) => /gemini|google/i.test(id)),
      false,
      'Google/Gemini TTS adapters must be completely removed from the registry',
    );
    assert.equal(getTtsProviderAdapter('vexyl-tts').id, 'vexyl-tts');
    // Passing any legacy/unknown provider string must never return a Google adapter
    assert.equal(getTtsProviderAdapter('gemini-free-tier' as unknown as 'vexyl-tts').id, 'vexyl-tts');

    // 2. SSRF URL guard blocks metadata/non-http(s) URLs and accepts default HTTPS proxy
    const adapter = new VexylTtsAdapter();
    delete process.env.VEXYL_TTS_BASE_URL;
    assert.equal(adapter.getBaseUrl(), 'https://itteam.mspsvk.com/tts');

    process.env.VEXYL_TTS_BASE_URL = 'https://itteam.mspsvk.com/tts/';
    assert.equal(adapter.getBaseUrl(), 'https://itteam.mspsvk.com/tts');

    for (const unsafeUrl of [
      'http://169.254.169.254/latest/meta-data',
      'http://metadata.google.internal/computeMetadata/v1/',
      'ftp://itteam.mspsvk.com/tts',
      'file:///etc/passwd',
      'not-a-valid-url',
    ]) {
      process.env.VEXYL_TTS_BASE_URL = unsafeUrl;
      assert.equal(adapter.getBaseUrl(), null, `Unsafe URL must be rejected: ${unsafeUrl}`);
      assert.equal(adapter.isConfigured(), false);
    }

    delete process.env.VEXYL_TTS_BASE_URL;

    // 3. Language lock: VEXYL rejects non-Sanskrit requests cleanly without generating Kannada/Hindi/English
    const testSettings = {
      monthlySpendingLimitInr: 0 as const,
      activeProviderId: 'vexyl-tts' as const,
      vexylVoiceStyle: 'formal' as const,
      allowLearnerOnDemandFreeGeneration: false,
      conservativeDailyRequestCap: 18,
      conservativeMonthlyRequestCap: 300,
      conservativeMonthlyCharCap: 15000,
      requireAdminApprovalForGeneratedPlayback: false,
      updatedAt: new Date().toISOString(),
    };
    const nonSa = await adapter.synthesize(
      {
        sourceText: 'Hello world',
        languageCode: 'en',
        kind: 'instruction',
        voiceName: 'Aryan (VEXYL)',
      },
      testSettings,
    );
    assert.equal(nonSa.ok, false);
    if (!nonSa.ok) {
      assert.equal(nonSa.code, 'UNSUPPORTED_LANGUAGE');
    }

    // 4. Quota status reports strictly ₹0 self-hosted readiness for Sanskrit sa-IN
    const quota = adapter.getQuotaStatus(
      {
        monthlySpendingLimitInr: 0,
        activeProviderId: 'vexyl-tts',
        vexylVoiceStyle: 'formal',
        allowLearnerOnDemandFreeGeneration: false,
        conservativeDailyRequestCap: 18,
        conservativeMonthlyRequestCap: 300,
        conservativeMonthlyCharCap: 15000,
        requireAdminApprovalForGeneratedPlayback: false,
        updatedAt: new Date().toISOString(),
      },
      {
        monthKey: new Date().toISOString().slice(0, 7),
        totalRequests: 50,
        totalCharacters: 25000,
        successfulGenerations: 50,
        failedGenerations: 0,
        cacheHits: 100,
        estimatedSpendInr: 0,
        byDate: {
          [new Date().toISOString().slice(0, 10)]: {
            requests: 50,
            characters: 25000,
            successes: 50,
            failures: 0,
          },
        },
      },
    );
    assert.equal(quota.providerId, 'vexyl-tts');
    assert.equal(quota.isStrictlyFreeTier, true);
    assert.equal(quota.monthlySpendingLimitInr, 0);
    assert.equal(quota.sanskritSupported, true);
    assert.equal(quota.verifiedLocale, 'sa-IN');
    assert.equal(quota.canGenerateNow, true);

    // 5. AudioLibraryStore migration: preserves VEXYL WAVs, removes & backs up old Google WAVs outside public/
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shabdafun-vexyl-only-test-'));
    try {
      const store1 = new AudioLibraryStore(tmpDir);
      assert.equal(store1.getSettings().activeProviderId, 'vexyl-tts');
      assert.equal(store1.getSettings().vexylVoiceStyle, 'formal');
      assert.equal(store1.getSettings().allowLearnerOnDemandFreeGeneration, false);

      // Attempting to switch to Google/Gemini must NEVER work (stays on vexyl-tts)
      const attemptedGoogle = store1.updateSettings({
        activeProviderId: 'gemini-free-tier' as unknown as 'vexyl-tts',
        allowLearnerOnDemandFreeGeneration: true,
      });
      assert.equal(attemptedGoogle.activeProviderId, 'vexyl-tts');
      assert.equal(
        attemptedGoogle.allowLearnerOnDemandFreeGeneration,
        false,
        'Learner on-demand live generation must remain permanently disabled',
      );

      // Inject 1 real VEXYL WAV and 1 legacy Google Kore WAV into catalog + disk
      const catalogPath = path.join(tmpDir, 'audio-library', 'catalog.json');
      const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8')) as Array<
        Record<string, unknown>
      >;
      const wavBuf = buildMinimalWavBuffer(44100);
      const googleWavBuf = buildMinimalWavBuffer(24000);

      const vocabDir = path.join(tmpDir, 'public', 'audio', 'vocabulary');
      fs.mkdirSync(vocabDir, { recursive: true });

      const vexylAsset = catalog.find(
        (a) => a.sourceText === 'कमलम्' || a.kind === 'sanskrit',
      );
      assert.ok(vexylAsset, 'Expected at least one seeded Sanskrit asset');
      const vexylFilename = `${vexylAsset.id}-v1.wav`;
      fs.writeFileSync(path.join(vocabDir, vexylFilename), wavBuf);
      vexylAsset.fileLocation = `public/audio/vocabulary/${vexylFilename}`;
      vexylAsset.publicUrl = `/audio/vocabulary/${vexylFilename}`;
      vexylAsset.storageFolder = 'vocabulary';
      vexylAsset.fileFormat = 'wav';
      vexylAsset.fileSizeBytes = wavBuf.length;
      vexylAsset.providerId = 'vexyl-tts';
      vexylAsset.providerName = 'VEXYL_TTS Self-Hosted (ai4bharat/indic-parler-tts)';
      vexylAsset.modelId = 'ai4bharat/indic-parler-tts';
      vexylAsset.voiceName = 'Aryan (VEXYL)';
      vexylAsset.generationStatus = 'generated';
      vexylAsset.approvalStatus = 'approved';

      const legacyGoogleAsset = catalog.find(
        (a) => a.id !== vexylAsset.id && a.kind === 'sanskrit',
      );
      assert.ok(legacyGoogleAsset, 'Expected a second seeded Sanskrit asset');
      const legacyGoogleFilename = `${legacyGoogleAsset.id}-v1.wav`;
      const legacyGoogleFullPath = path.join(vocabDir, legacyGoogleFilename);
      fs.writeFileSync(legacyGoogleFullPath, googleWavBuf);
      legacyGoogleAsset.fileLocation = `public/audio/vocabulary/${legacyGoogleFilename}`;
      legacyGoogleAsset.publicUrl = `/audio/vocabulary/${legacyGoogleFilename}`;
      legacyGoogleAsset.storageFolder = 'vocabulary';
      legacyGoogleAsset.fileFormat = 'wav';
      legacyGoogleAsset.fileSizeBytes = googleWavBuf.length;
      legacyGoogleAsset.providerId = 'gemini-free-tier';
      legacyGoogleAsset.voiceName = 'Kore';
      legacyGoogleAsset.modelId = 'gemini-3.8-flash-tts';
      legacyGoogleAsset.generationStatus = 'generated';
      legacyGoogleAsset.approvalStatus = 'approved';

      fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), 'utf8');

      // Restart store: migration must preserve VEXYL WAV AND back up + remove the legacy Google WAV outside public/
      const store2 = new AudioLibraryStore(tmpDir);
      assert.equal(store2.getSettings().activeProviderId, 'vexyl-tts');

      const reloadedVexyl = store2.getAssetById(String(vexylAsset.id));
      assert.ok(reloadedVexyl);
      assert.equal(reloadedVexyl.providerId, 'vexyl-tts');
      assert.equal(reloadedVexyl.modelId, 'ai4bharat/indic-parler-tts');
      assert.equal(reloadedVexyl.voiceName, 'Aryan (VEXYL)');
      assert.equal(reloadedVexyl.publicUrl, `/audio/vocabulary/${vexylFilename}`);

      const migratedLegacy = store2.getAssetById(String(legacyGoogleAsset.id));
      assert.ok(migratedLegacy);
      assert.equal(migratedLegacy.providerId, 'vexyl-tts');
      assert.equal(migratedLegacy.voiceName, 'Aryan (VEXYL)');
      assert.equal(migratedLegacy.fileLocation, null, 'Old Google WAV must be detached from active library');
      assert.equal(migratedLegacy.publicUrl, null, 'Old Google URL must be removed from active library');
      assert.equal(migratedLegacy.generationStatus, 'missing', 'Old Google item must be marked pending/missing for VEXYL regeneration');
      assert.equal(fs.existsSync(legacyGoogleFullPath), false, 'Old Google WAV must be deleted from public/');

      const backupDir = path.join(tmpDir, 'audio-library', 'migration-backup-google-tts');
      assert.equal(fs.existsSync(backupDir), true, 'Migration backup folder must exist strictly outside public/');
      const backupFiles = fs.readdirSync(backupDir);
      assert.ok(
        backupFiles.some((f) => f.includes(legacyGoogleFilename)),
        'Deleted Google WAV must be preserved inside migration-backup-google-tts/',
      );

      // Verify zero Google recordings remain in integrity report & overview
      const verification = store2.verifyLibraryIntegrity();
      assert.equal(verification.googleRecordingsRemaining, 0);
      assert.ok(verification.vexylStoredFiles >= 1);

      const overview = store2.getOverview();
      assert.equal(overview.migrationSummary.googleTtsDisabled, true);
      assert.equal(overview.migrationSummary.googleRecordingsRemaining, 0);
      assert.ok(overview.migrationSummary.replacedGoogleRecordings >= 1);

      // Playback must serve stored VEXYL file directly from disk with zero remote calls even when VEXYL is offline
      process.env.VEXYL_TTS_BASE_URL = 'http://169.254.169.254/blocked';
      const playback = await store2.resolveAudioForPlayback({
        sourceText: reloadedVexyl.sourceText,
        languageCode: reloadedVexyl.languageCode,
        kind: reloadedVexyl.kind,
        callerIp: '127.0.0.1',
      });
      assert.equal(playback.ok, true);
      if (playback.ok) {
        assert.equal(playback.source, 'approved-library');
        assert.equal(playback.audioBuffer.length, wavBuf.length);
      }

      // Missing item must NEVER trigger live generation or Google fallback on learner playback
      const missingPlayback = await store2.resolveAudioForPlayback({
        sourceText: migratedLegacy.sourceText,
        languageCode: migratedLegacy.languageCode,
        kind: migratedLegacy.kind,
        callerIp: '127.0.0.1',
      });
      assert.equal(missingPlayback.ok, false);

      // Public static manifest must expose ONLY the stored VEXYL WAV (zero Google entries)
      const manifest = store2.getPublicAudioManifest();
      const listed = manifest.assets.find((a) => a.id === reloadedVexyl.id);
      assert.ok(listed, 'Stored VEXYL asset must be listed in public audio manifest');
      assert.equal(listed.publicUrl, `/audio/vocabulary/${vexylFilename}`);
      assert.equal(
        manifest.assets.some((a) => a.id === migratedLegacy.id),
        false,
        'Removed Google asset must NOT appear in public audio manifest',
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    console.log('ALL VEXYL-ONLY & GOOGLE-REMOVAL INTEGRATION UNIT TESTS PASSED');
  } finally {
    if (originalEnvUrl === undefined) {
      delete process.env.VEXYL_TTS_BASE_URL;
    } else {
      process.env.VEXYL_TTS_BASE_URL = originalEnvUrl;
    }
  }
}

runTests().catch((err) => {
  console.error('VEXYL_TTS INTEGRATION TEST FAILED:', err);
  process.exit(1);
});
