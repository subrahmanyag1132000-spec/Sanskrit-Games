/**
 * Automated Verification Suite for ShabdaFun Developer Control Panel.
 * Uses an isolated temp directory so the live workspace remains untouched
 * (preserving first-time developer setup for the website owner).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  checkLoginRateLimit,
  getAdminAuthStatus,
  getDeveloperProfileSafe,
  isValidDeveloperUsername,
  isValidSixDigitPin,
  issueAdminBearerToken,
  recordFailedLoginAttempt,
  recoverDeveloperAccount,
  resetLoginRateLimit,
  revokeAdminBearerToken,
  setupDeveloperAccount,
  updateDeveloperCredentials,
  verifyDeveloperCredentials,
  verifyDeveloperSessionToken,
} from '../server/adminAuth.ts';
import {
  detectRecordingMagicBytes,
  DevVoiceRecordingStore,
} from '../server/devVoiceRecordingStore.ts';
import {
  containsDvivachana,
  DeveloperCmsStore,
} from '../server/developerCmsStore.ts';
import { AbhyasaStore } from '../server/abhyasaStore.ts';
import type { AbhyasaQuestion } from '../shared/abhyasaTypes.ts';

function makeValidWavBuffer(byteLen = 256): Buffer {
  const buf = Buffer.alloc(byteLen);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(byteLen - 8, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(24000, 24);
  buf.writeUInt32LE(48000, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(byteLen - 44, 40);
  return buf;
}

function makeValidWebmBuffer(byteLen = 200): Buffer {
  const buf = Buffer.alloc(byteLen, 0x42);
  buf[0] = 0x1a;
  buf[1] = 0x45;
  buf[2] = 0xdf;
  buf[3] = 0xa3;
  return buf;
}

function makeValidPngBuffer(): Buffer {
  return Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  ]);
}

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shabdafun-dev-test-'));
const tempAuthDir = path.join(tempRoot, 'audio-library');
fs.mkdirSync(tempAuthDir, { recursive: true });

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

try {
  console.log('Running ShabdaFun Developer Control Panel tests...\n');

  // 1. First-Time Developer Account Setup & Validation
  test('1. First-time setup enforces username + 6-digit PIN + recovery & hashes secrets', () => {
    const initial = getAdminAuthStatus(tempAuthDir);
    assert.equal(initial.setupRequired, true);
    assert.equal(isValidDeveloperUsername('ab'), false);
    assert.equal(isValidDeveloperUsername('owner_sanskrit'), true);
    assert.equal(isValidSixDigitPin('12345'), false);
    assert.equal(isValidSixDigitPin('12345a'), false);
    assert.equal(isValidSixDigitPin('482916'), true);

    // Mismatched confirm PIN rejected
    const badConfirm = setupDeveloperAccount(tempAuthDir, {
      username: 'shabdafun_owner',
      pin: '482916',
      confirmPin: '482917',
      recoveryHint: 'Favorite lotus pond?',
      recoveryAnswer: 'manduka-pond-2026',
    });
    assert.equal(badConfirm.ok, false);

    // Valid one-time setup succeeds
    const setupRes = setupDeveloperAccount(tempAuthDir, {
      username: 'shabdafun_owner',
      pin: '482916',
      confirmPin: '482916',
      recoveryHint: 'Favorite lotus pond?',
      recoveryAnswer: 'manduka-pond-2026',
    });
    assert.equal(setupRes.ok, true);

    // Second setup attempt must fail (one-time only!)
    const secondSetup = setupDeveloperAccount(tempAuthDir, {
      username: 'hacker',
      pin: '000000',
      confirmPin: '000000',
      recoveryHint: 'x',
      recoveryAnswer: 'long-secret-1234',
    });
    assert.equal(secondSetup.ok, false);

    // Stored file must NEVER contain plaintext PIN or plaintext recovery passphrase
    const storedRaw = fs.readFileSync(path.join(tempAuthDir, 'developer-auth.json'), 'utf8');
    assert.equal(storedRaw.includes('482916'), false);
    assert.equal(storedRaw.includes('manduka-pond-2026'), false);

    const safeProfile = getDeveloperProfileSafe(tempAuthDir);
    assert.equal(safeProfile?.username, 'shabdafun_owner');
    assert.equal(safeProfile?.recoveryHint, 'Favorite lotus pond?');
  });

  // 2. Login Verification, Bearer Token, Logout Revocation & Progressive Lockout
  test('2. Username + 6-digit PIN login, token revocation & 5-failure progressive lockout', () => {
    const wrongPin = verifyDeveloperCredentials(tempAuthDir, 'shabdafun_owner', '111111');
    assert.equal(wrongPin.ok, false);

    const wrongUser = verifyDeveloperCredentials(tempAuthDir, 'someone_else', '482916');
    assert.equal(wrongUser.ok, false);

    const validLogin = verifyDeveloperCredentials(tempAuthDir, 'SHABDAFUN_OWNER', '482916');
    assert.equal(validLogin.ok, true);
    if (!validLogin.ok) throw new Error('expected valid login');

    const issued = issueAdminBearerToken(validLogin.username, validLogin.tokenVersion);
    const verified = verifyDeveloperSessionToken(issued.token);
    assert.equal(verified?.username, 'shabdafun_owner');

    revokeAdminBearerToken(issued.token);
    assert.equal(verifyDeveloperSessionToken(issued.token), null);

    // Progressive lockout after 5 failures
    const rateKey = 'test-client-ip-1';
    resetLoginRateLimit(rateKey);
    for (let i = 0; i < 4; i++) {
      const r = recordFailedLoginAttempt(rateKey);
      assert.equal(r.locked, false);
    }
    const fifth = recordFailedLoginAttempt(rateKey);
    assert.equal(fifth.locked, true);
    assert.ok((fifth.retryAfterSec ?? 0) >= 55);
    assert.equal(checkLoginRateLimit(rateKey).allowed, false);
    resetLoginRateLimit(rateKey);
  });

  // 3. Authenticated Credential Change & Token Invalidation + Account Recovery
  test('3. Credential rotation invalidates prior tokens & recovery resets PIN', () => {
    const loginBefore = verifyDeveloperCredentials(tempAuthDir, 'shabdafun_owner', '482916');
    assert.equal(loginBefore.ok, true);
    if (!loginBefore.ok) throw new Error('loginBefore failed');

    const oldToken = issueAdminBearerToken(
      loginBefore.username,
      loginBefore.tokenVersion,
    ).token;
    assert.ok(verifyDeveloperSessionToken(oldToken));

    const updateRes = updateDeveloperCredentials(tempAuthDir, {
      currentPin: '482916',
      newUsername: 'acharya_dev',
      newPin: '739152',
      confirmNewPin: '739152',
    });
    assert.equal(updateRes.ok, true);

    // Old token must immediately become invalid because tokenVersion bumped!
    assert.equal(verifyDeveloperSessionToken(oldToken), null);

    // Old PIN rejected, new username + PIN accepted
    assert.equal(verifyDeveloperCredentials(tempAuthDir, 'acharya_dev', '482916').ok, false);
    assert.equal(verifyDeveloperCredentials(tempAuthDir, 'acharya_dev', '739152').ok, true);

    // Account recovery with wrong passphrase fails; correct passphrase resets PIN
    assert.equal(
      recoverDeveloperAccount(tempAuthDir, {
        username: 'acharya_dev',
        recoveryAnswer: 'wrong-secret',
        newPin: '246810',
        confirmNewPin: '246810',
      }).ok,
      false,
    );

    const recOk = recoverDeveloperAccount(tempAuthDir, {
      username: 'acharya_dev',
      recoveryAnswer: 'manduka-pond-2026',
      newPin: '246810',
      confirmNewPin: '246810',
    });
    assert.equal(recOk.ok, true);
    assert.equal(verifyDeveloperCredentials(tempAuthDir, 'acharya_dev', '246810').ok, true);
  });

  // 4. Direct Voice Recording Studio: Magic Bytes, Strict Approval/Publish Gate, Per-Item Source Toggle & Version Restore
  test('4. Voice Recording Store enforces magic bytes, approval gate, source toggle & version history', () => {
    assert.equal(detectRecordingMagicBytes(Buffer.from('not-an-audio-file-at-all')), null);
    assert.equal(detectRecordingMagicBytes(makeValidWebmBuffer())?.format, 'webm');
    assert.equal(detectRecordingMagicBytes(makeValidWavBuffer())?.format, 'wav');

    const voiceStore = new DevVoiceRecordingStore(tempRoot);

    // Reject fake/non-audio payload
    const badUpload = voiceStore.saveRecording({
      itemKey: 'abhyasa:1.1:q:q1:question',
      section: 1,
      topicId: '1.1',
      topicCode: '1.1',
      questionId: 'q1',
      itemType: 'question',
      label: 'Question 1',
      sanskritText: 'एषः कः?',
      audioBase64: Buffer.from('plain text masquerading as audio payload padding to exceed min bytes'.repeat(4)).toString('base64'),
      recordedBy: 'acharya_dev',
    });
    assert.equal(badUpload.ok, false);

    // Save v1 WebM recording (Question item)
    const v1 = voiceStore.saveRecording({
      itemKey: 'abhyasa:1.1:q:q1:question',
      section: 1,
      topicId: '1.1',
      topicCode: '1.1',
      questionId: 'q1',
      itemType: 'question',
      label: 'Question 1',
      sanskritText: 'एषः कः?',
      durationSec: 2.4,
      recordedBy: 'acharya_dev',
      audioBase64: makeValidWebmBuffer(200).toString('base64'),
    });
    assert.equal(v1.ok, true);
    if (!v1.ok) throw new Error('v1 save failed');
    assert.equal(v1.asset.workflowStatus, 'recorded');
    assert.equal(v1.asset.versions.length, 1);

    // Save separate option recording to confirm strict Question vs Option separation
    const opt1 = voiceStore.saveRecording({
      itemKey: 'abhyasa:1.1:q:q1:opt:0',
      section: 1,
      topicId: '1.1',
      topicCode: '1.1',
      questionId: 'q1',
      optionIndex: 0,
      itemType: 'answer_option',
      label: 'Option 1',
      sanskritText: 'एषः बालकः',
      durationSec: 1.9,
      recordedBy: 'acharya_dev',
      audioBase64: makeValidWavBuffer(256).toString('base64'),
    });
    assert.equal(opt1.ok, true);
    if (!opt1.ok) throw new Error('opt1 save failed');
    assert.notEqual(v1.asset.id, opt1.asset.id);

    // CRITICAL: Publishing directly from 'recorded' (unapproved) MUST be blocked!
    const blockedPub = voiceStore.updateWorkflowStatus(v1.asset.id, 'published');
    assert.equal(blockedPub.ok, false);

    // Pending Review -> Approved -> Published works cleanly
    assert.equal(voiceStore.updateWorkflowStatus(v1.asset.id, 'pending_review').ok, true);
    assert.equal(voiceStore.updateWorkflowStatus(v1.asset.id, 'approved').ok, true);
    const pubOk = voiceStore.updateWorkflowStatus(v1.asset.id, 'published');
    assert.equal(pubOk.ok, true);

    // Published manifest now includes itemKey when audioSourceMode === 'my_voice'
    const manifest1 = voiceStore.getPublishedVoiceManifest();
    assert.equal(manifest1.length, 1);
    assert.equal(manifest1[0].itemKey, 'abhyasa:1.1:q:q1:question');

    // Toggle per-item source to 'ai_approved' (Approved Kore) -> excluded from developer override manifest
    const toggleAi = voiceStore.setAudioSourceMode(v1.asset.id, 'ai_approved');
    assert.equal(toggleAi.ok, true);
    assert.equal(voiceStore.getPublishedVoiceManifest().length, 0);

    // Toggle back to 'my_voice' -> active again
    assert.equal(voiceStore.setAudioSourceMode(v1.asset.id, 'my_voice').ok, true);
    assert.equal(voiceStore.getPublishedVoiceManifest().length, 1);

    // Record v2 -> creates version 2 & resets status to 'recorded' so v2 requires re-approval
    const v2 = voiceStore.saveRecording({
      itemKey: 'abhyasa:1.1:q:q1:question',
      section: 1,
      topicId: '1.1',
      topicCode: '1.1',
      questionId: 'q1',
      itemType: 'question',
      label: 'Question 1',
      sanskritText: 'एषः कः?',
      durationSec: 2.1,
      recordedBy: 'acharya_dev',
      audioBase64: makeValidWavBuffer(320).toString('base64'),
    });
    assert.equal(v2.ok, true);
    if (!v2.ok) throw new Error('v2 save failed');
    assert.equal(v2.asset.currentRecording?.version, 2);
    assert.equal(v2.asset.versions.length, 2);
    assert.equal(v2.asset.workflowStatus, 'recorded');

    // Restore v1 works and points back to v1 file
    const restored = voiceStore.restoreVersion(v2.asset.id, 1);
    assert.equal(restored.ok, true);
    if (!restored.ok) throw new Error('restore v1 failed');
    assert.equal(restored.asset.currentRecording?.version, 1);
    assert.equal(voiceStore.readRecordingBuffer(v2.asset.id, 1)?.buf.length, 200);
  });

  // 5. Developer CMS: Sections, Dvivachana Blocker, Sanskrit Content History, Games & Settings Draft/Publish/Restore
  test('5. Developer CMS blocks द्विवचनम् & supports Draft/Publish/Restore + Audit Log', () => {
    assert.equal(containsDvivachana('द्विवचनम् पाठः'), true);
    assert.equal(containsDvivachana('Practice dual form here'), true);
    assert.equal(containsDvivachana('एकवचनम् तथा बहुवचनम्'), false);

    const cms = new DeveloperCmsStore(tempRoot);
    assert.equal(cms.listSections().length, 4);
    assert.ok(cms.listSanskritContent().length >= 20);
    assert.equal(cms.listGames().length, 8);

    // Block द्विवचनम् in Sanskrit Content
    const blockedContent = cms.upsertSanskritContent({
      category: 'verb_form',
      title: 'Dual Verb Attempt',
      sanskritText: 'बालकौ पठतः (द्विवचनम्)',
      iast: 'bālakau paṭhataḥ',
      englishMeaning: 'Two boys read',
      status: 'published',
    });
    assert.equal(blockedContent.ok, false);

    // Valid Sanskrit content create -> edit -> restore previous
    const created = cms.upsertSanskritContent({
      category: 'vocabulary',
      title: 'Lion (Singular)',
      sanskritText: 'सिंहः',
      iast: 'siṁhaḥ',
      englishMeaning: 'Lion',
      singularForm: 'सिंहः',
      pluralForm: 'सिंहाः',
      status: 'published',
    });
    assert.equal(created.ok, true);
    if (!created.ok) throw new Error('content create failed');

    const edited = cms.upsertSanskritContent({
      id: created.item.id,
      category: 'vocabulary',
      title: 'Lions (Plural)',
      sanskritText: 'सिंहाः',
      iast: 'siṁhāḥ',
      englishMeaning: 'Lions',
      status: 'published',
    });
    assert.equal(edited.ok, true);
    if (!edited.ok) throw new Error('content edit failed');
    assert.equal(edited.item.sanskritText, 'सिंहाः');

    const restoredItem = cms.restoreSanskritContentPrevious(created.item.id);
    assert.equal(restoredItem.ok, true);
    if (!restoredItem.ok) throw new Error('restore item failed');
    assert.equal(restoredItem.item.sanskritText, 'सिंहः');

    // Website Settings: Draft -> Publish -> Restore Previous
    const initialPub = cms.getSettingsState().published;
    const draft1 = {
      ...initialPub,
      homepageHeadline: 'Custom Sanskrit Arcade Headline v1',
      announcement: {
        enabled: true,
        title: 'New Audio!',
        message: 'Teacher voice recordings are live.',
        tone: 'celebration' as const,
      },
    };
    assert.equal(cms.saveSettingsDraft(draft1).ok, true);
    assert.equal(cms.getPublicSiteConfig().settings.homepageHeadline, initialPub.homepageHeadline);

    const published1 = cms.publishSettings();
    assert.equal(published1.homepageHeadline, 'Custom Sanskrit Arcade Headline v1');
    assert.equal(cms.getPublicSiteConfig().settings.announcement.enabled, true);

    const restoredSettings = cms.restorePreviousSettings();
    assert.equal(restoredSettings.ok, true);
    assert.equal(cms.getPublicSiteConfig().settings.homepageHeadline, initialPub.homepageHeadline);

    // Audit log records actions
    cms.appendAudit({
      actor: 'acharya_dev',
      module: 'site-settings',
      action: 'publish',
      summary: 'Published website settings',
    });
    assert.equal(cms.listAuditLog(10).length, 1);
  });

  // 6. Abhyāsa Topic CRUD, Media Upload/Replace & In-Use Protection
  test('6. Abhyāsa Store supports Topic CRUD, Dvivachana guard, Media replace & in-use delete protection', () => {
    const abhyasa = new AbhyasaStore(tempRoot);
    const initialCount = abhyasa.listExercisesWithValidation().length;
    assert.ok(initialCount >= 16);

    // Block creating topic with द्विवचनम्
    const badTopic = abhyasa.createTopic({
      section: 1,
      code: '1.9',
      titleDevanagari: 'द्विवचनम् अभ्यासः',
      titleEnglish: 'Dual Number Practice',
    });
    assert.equal(badTopic.ok, false);

    // Create valid topic -> duplicate -> update -> restore previous
    const newTopic = abhyasa.createTopic({
      section: 1,
      code: '1.9',
      titleDevanagari: 'वन्यप्राणिनः (एकवचनम्)',
      titleEnglish: 'Forest Animals (Singular)',
    });
    assert.equal(newTopic.ok, true);
    if (!newTopic.ok) throw new Error('topic create failed');

    const dup = abhyasa.duplicateTopic(newTopic.exercise.id);
    assert.equal(dup.ok, true);

    const upd = abhyasa.updateTopicMeta(newTopic.exercise.id, {
      titleEnglish: 'Forest Animals Updated',
    });
    assert.equal(upd.ok, true);
    assert.equal(abhyasa.getExercise(newTopic.exercise.id)?.titleEnglish, 'Forest Animals Updated');

    const rev = abhyasa.restorePreviousTopicVersion(newTopic.exercise.id);
    assert.equal(rev.ok, true);
    assert.equal(abhyasa.getExercise(newTopic.exercise.id)?.titleEnglish, 'Forest Animals (Singular)');

    // Upload media asset, replace it, attach to a question, verify delete is blocked while in use
    const pngBase64 = `data:image/png;base64,${makeValidPngBuffer().toString('base64')}`;
    const upload = abhyasa.uploadMediaAsset({
      base64Data: pngBase64,
      label: 'Lion Visual',
      altText: 'Lion image',
    });
    assert.equal(upload.ok, true);
    if (!upload.ok) throw new Error('media upload failed');

    const rep = abhyasa.replaceMediaAsset(upload.asset.id, {
      base64Data: pngBase64,
      label: 'Lion Visual v2',
      altText: 'Friendly Sanskrit lion illustration',
    });
    assert.equal(rep.ok, true);
    if (!rep.ok) throw new Error('media replace failed');

    const sampleQuestion: AbhyasaQuestion = {
      id: 'q_lion_1',
      order: 1,
      questionSentence: 'एषः कः?',
      questionIast: 'eṣaḥ kaḥ?',
      instructionEn: 'Look at the picture and select the matching Sanskrit sentence.',
      questionMedia: {
        type: 'image',
        url: rep.asset.url,
        alt: 'Friendly Sanskrit lion illustration',
      },
      options: [
        { id: 'o1', sentence: 'एषः सिंहः।', iast: 'eṣaḥ siṁhaḥ.', media: { type: 'illustration', alt: 'Lion' } },
        { id: 'o2', sentence: 'एषः गजः।', iast: 'eṣaḥ gajaḥ.', media: { type: 'illustration', alt: 'Elephant' } },
        { id: 'o3', sentence: 'एषः अश्वः।', iast: 'eṣaḥ aśvaḥ.', media: { type: 'illustration', alt: 'Horse' } },
        { id: 'o4', sentence: 'एषः मयूरः।', iast: 'eṣaḥ mayūraḥ.', media: { type: 'illustration', alt: 'Peacock' } },
      ],
      correctIndex: 0,
      grammarNote: 'पुल्लिङ्ग-एकवचनम्',
    };

    const qAdd = abhyasa.upsertQuestion(newTopic.exercise.id, 'q_lion_1', sampleQuestion);
    assert.equal(qAdd.ok, true);
    assert.equal(abhyasa.countMediaUsage(rep.asset.url), 1);

    const blockedDel = abhyasa.deleteMediaAsset(rep.asset.id, false);
    assert.equal(blockedDel.ok, false);

    if (dup.ok) {
      assert.equal(abhyasa.deleteTopic(dup.exercise.id).ok, true);
    }
  });

  console.log(`\nAll ${passed} Developer Control Panel test suites passed!`);
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
