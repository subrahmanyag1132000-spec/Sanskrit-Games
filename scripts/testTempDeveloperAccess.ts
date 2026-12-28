import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import express from 'express';
import {
  createRequireAuthorizedDeveloper,
  SUPER_ADMIN_EMAIL,
  TEMPORARY_DEVELOPER_EMAIL,
} from '../server/developerAccessControl.ts';
import { TempDeveloperStore } from '../server/tempDeveloperStore.ts';
import { registerTempDeveloperRoutes } from '../server/tempDeveloperRoutes.ts';
import { ContextualMediaStore } from '../server/contextualMediaStore.ts';
import { DevVoiceRecordingStore } from '../server/devVoiceRecordingStore.ts';
import { DeveloperCmsStore } from '../server/developerCmsStore.ts';
import { AudioLibraryStore } from '../server/audioLibraryStore.ts';
import { AbhyasaStore } from '../server/abhyasaStore.ts';
import type { VerifiedFirebaseUser } from '../server/firebaseTokenVerifier.ts';

function makeValidWavBuffer(marker = 0x42): Buffer {
  // Minimal valid RIFF/WAVE header + PCM data (>= 160 bytes)
  const dataLen = 160;
  const buf = Buffer.alloc(44 + dataLen, marker);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataLen, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(16000, 24);
  buf.writeUInt32LE(32000, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataLen, 40);
  return buf;
}

function makeValidPngBuffer(): Buffer {
  // 1x1 valid PNG magic header + minimal IHDR/IEND bytes
  return Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
    0x89, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
    0x44, 0xae, 0x42, 0x60, 0x82,
  ]);
}

const TOKEN_MAP: Record<string, VerifiedFirebaseUser> = {
  'token-super-admin': {
    uid: 'uid_owner_001',
    email: SUPER_ADMIN_EMAIL,
    emailVerified: true,
    signInProvider: 'google.com',
  },
  'token-temp-dev': {
    uid: 'uid_temp_rimpa_001',
    email: TEMPORARY_DEVELOPER_EMAIL,
    emailVerified: true,
    signInProvider: 'google.com',
  },
  'token-learner': {
    uid: 'uid_learner_001',
    email: 'student.learner@gmail.com',
    emailVerified: true,
    signInProvider: 'google.com',
  },
  'token-temp-password-spoof': {
    uid: 'uid_spoof_pw',
    email: TEMPORARY_DEVELOPER_EMAIL,
    emailVerified: true,
    signInProvider: 'password',
  },
  'token-temp-unverified': {
    uid: 'uid_spoof_unver',
    email: TEMPORARY_DEVELOPER_EMAIL,
    emailVerified: false,
    signInProvider: 'google.com',
  },
};

async function runTests() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shabdafun-tempdev-test-'));
  console.log(`[Test] Using isolated workspace: ${tmpRoot}`);

  try {
    const tempDevStore = new TempDeveloperStore(tmpRoot);
    const contextualMediaStore = new ContextualMediaStore(tmpRoot);
    const devVoiceStore = new DevVoiceRecordingStore(tmpRoot);
    const devCmsStore = new DeveloperCmsStore(tmpRoot);
    const audioStore = new AudioLibraryStore(tmpRoot);
    const abhyasaStore = new AbhyasaStore(tmpRoot);

    // Seed a pre-existing approved production audio on wordbook:sarovaram AND an unrelated item wordbook:gajah
    const originalSarovaramWav = makeValidWavBuffer(0x11);
    const originalGajahWav = makeValidWavBuffer(0x22);
    const seedRes1 = contextualMediaStore.saveItemMedia({
      itemKey: 'wordbook:sarovaram',
      kind: 'audio',
      base64Data: originalSarovaramWav.toString('base64'),
      sectionLabel: 'Words',
      topicLabel: 'Nature',
      itemLabel: 'सरोवरम् (Lake)',
      sanskritText: 'सरोवरम्',
      source: 'uploaded',
      actor: SUPER_ADMIN_EMAIL,
    });
    assert.equal(seedRes1.ok, true);
    const seedRes2 = contextualMediaStore.saveItemMedia({
      itemKey: 'wordbook:gajah',
      kind: 'audio',
      base64Data: originalGajahWav.toString('base64'),
      sectionLabel: 'Words',
      topicLabel: 'Animals',
      itemLabel: 'गजः (Elephant)',
      sanskritText: 'गजः',
      source: 'uploaded',
      actor: SUPER_ADMIN_EMAIL,
    });
    assert.equal(seedRes2.ok, true);
    const initialSarovaramFilename = seedRes1.ok ? seedRes1.override.audio?.filename : null;
    const initialGajahFilename = seedRes2.ok ? seedRes2.override.audio?.filename : null;

    const mockVerify = async (token: string): Promise<VerifiedFirebaseUser | null> =>
      TOKEN_MAP[token] ?? null;

    const app = express();
    const requireSuperAdmin = createRequireAuthorizedDeveloper({
      rootDir: tmpRoot,
      verifyToken: mockVerify,
      onForbiddenAttempt: (ctx) => {
        tempDevStore.recordAuditEvent({
          action: 'unauthorized_action_blocked',
          actorEmail: ctx.actorEmail,
          actorUid: ctx.actorUid,
          actorRole: ctx.actorRole,
          allowed: false,
          endpoint: ctx.endpoint,
          method: ctx.method,
          summary: `Blocked ${ctx.method} ${ctx.endpoint} (${ctx.code})`,
          reason: ctx.reason,
        });
      },
    });

    // Mount representative Super Admin settings/delete routes to verify strict 403 enforcement
    app.put('/api/dev/settings/draft', requireSuperAdmin, (_req, res) => res.json({ ok: true }));
    app.put('/api/dev/audio-settings', requireSuperAdmin, (_req, res) => res.json({ ok: true }));
    app.put('/api/dev/stars/config', requireSuperAdmin, (_req, res) => res.json({ ok: true }));
    app.delete('/api/dev/recordings/:id', requireSuperAdmin, (_req, res) => res.json({ ok: true }));
    app.delete('/api/dev/recycle-bin/:id', requireSuperAdmin, (_req, res) => res.json({ ok: true }));

    registerTempDeveloperRoutes(app, {
      rootDir: tmpRoot,
      tempDevStore,
      contextualMediaStore,
      devVoiceStore,
      devCmsStore,
      audioStore,
      abhyasaStore,
      requireSuperAdmin,
      verifyToken: mockVerify,
    });

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    const api = async (
      method: string,
      urlPath: string,
      token?: string,
      body?: unknown,
    ) => {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const res = await fetch(`${baseUrl}${urlPath}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const text = await res.text();
      let json: unknown = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = text;
      }
      return { status: res.status, json, headers: res.headers };
    };

    try {
      // ---- 1. Authentication & Spoofing Checks ----
      console.log('1. Testing authentication, non-Google provider, unverified email & learner rejection...');
      assert.equal((await api('GET', '/api/dev-staging/my-submissions')).status, 401);
      assert.equal((await api('GET', '/api/dev-staging/my-submissions', 'token-learner')).status, 403);
      assert.equal((await api('GET', '/api/dev-staging/my-submissions', 'token-temp-password-spoof')).status, 403);
      assert.equal((await api('GET', '/api/dev-staging/my-submissions', 'token-temp-unverified')).status, 403);
      assert.equal((await api('GET', '/api/dev-staging/admin/dashboard', 'token-learner')).status, 403);

      // ---- 2. Temporary Developer Allowed Staging Workflow ----
      console.log('2. Testing Temporary Developer allowed staging uploads, previews & submissions...');
      const catalogRes = await api('GET', '/api/dev-staging/catalog-mappings', 'token-temp-dev');
      assert.equal(catalogRes.status, 200);
      assert.ok(Array.isArray((catalogRes.json as { items: unknown[] }).items));

      // 2a. Upload new Sanskrit audio for सरोवरम् as Draft (must NOT affect production!)
      const newSarovaramWav = makeValidWavBuffer(0x77);
      const audioDraftRes = await api('POST', '/api/dev-staging/submissions', 'token-temp-dev', {
        changeType: 'vocabulary_audio',
        targetItemKey: 'wordbook:sarovaram',
        targetSection: 'Words',
        targetTopic: 'Nature',
        targetLabel: 'सरोवरम् (Lake)',
        sanskritWordOrText: 'सरोवरम्',
        englishMeaning: 'Lake',
        notes: 'Clear studio pronunciation for lake',
        upload: {
          originalFilename: 'sarovaram_new.wav',
          base64Data: newSarovaramWav.toString('base64'),
          kind: 'audio',
        },
      });
      assert.equal(audioDraftRes.status, 201);
      const audioSub = (audioDraftRes.json as { submission: { id: string; status: string; files: Array<{ fileId: string; previewUrl: string }>; existingAsset: { existingAudioUrl: string } } }).submission;
      assert.equal(audioSub.status, 'Draft');
      assert.ok(audioSub.existingAsset?.existingAudioUrl, 'Should snapshot existing live audio URL for side-by-side comparison');

      // Confirm production is UNTOUCHED!
      assert.equal(
        contextualMediaStore.getItemOverride('wordbook:sarovaram')?.audio?.filename,
        initialSarovaramFilename,
        'Production audio MUST NOT change when staged as Draft',
      );

      // 2b. Verify private preview URL works for Temporary Developer & fails for anonymous/learner
      const previewUrl = audioSub.files[0].previewUrl;
      assert.ok(previewUrl.includes('?pt='));
      const previewOk = await fetch(`${baseUrl}${previewUrl}`);
      assert.equal(previewOk.status, 200);
      assert.match(previewOk.headers.get('cache-control') || '', /private.*no-store/);
      const previewDeniedAnon = await fetch(`${baseUrl}/api/dev-staging/media/${audioSub.id}/${audioSub.files[0].fileId}`);
      assert.equal(previewDeniedAnon.status, 403);
      const previewDeniedLearner = await api('GET', `/api/dev-staging/media/${audioSub.id}/${audioSub.files[0].fileId}`, 'token-learner');
      assert.equal(previewDeniedLearner.status, 403);

      // 2c. Upload image asset, script-free SVG animation asset, and proposed vocabulary content
      const pngRes = await api('POST', '/api/dev-staging/submissions', 'token-temp-dev', {
        changeType: 'image_asset',
        targetItemKey: 'wordbook:sarovaram',
        targetSection: 'Words',
        targetTopic: 'Nature',
        targetLabel: 'सरोवरम् Image',
        sanskritWordOrText: 'सरोवरम्',
        englishMeaning: 'Lake',
        upload: {
          originalFilename: 'sarovaram_lake.png',
          base64Data: makeValidPngBuffer().toString('base64'),
          kind: 'image',
        },
        submitImmediately: true,
      });
      assert.equal(pngRes.status, 201);
      const pngSubId = (pngRes.json as { submission: { id: string; status: string } }).submission.id;
      assert.equal((pngRes.json as { submission: { status: string } }).submission.status, 'Pending Approval');

      const safeSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#2563EB"/></svg>');
      const animRes = await api('POST', '/api/dev-staging/submissions', 'token-temp-dev', {
        changeType: 'animation_asset',
        targetItemKey: 'wordbook:gajah',
        targetSection: 'Words',
        targetTopic: 'Animals',
        targetLabel: 'गजः Animation',
        sanskritWordOrText: 'गजः',
        englishMeaning: 'Elephant',
        upload: {
          originalFilename: 'gajah_walk.svg',
          base64Data: safeSvg.toString('base64'),
          kind: 'animation',
        },
      });
      assert.equal(animRes.status, 201);
      const animSubId = (animRes.json as { submission: { id: string } }).submission.id;

      // Reject unsafe SVG with <script>
      const evilSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
      const evilRes = await api('POST', '/api/dev-staging/submissions', 'token-temp-dev', {
        changeType: 'animation_asset',
        targetItemKey: 'wordbook:gajah',
        sanskritWordOrText: 'गजः',
        upload: {
          originalFilename: 'evil.svg',
          base64Data: evilSvg.toString('base64'),
          kind: 'animation',
        },
      });
      assert.equal(evilRes.status, 400);

      // Proposed new Sanskrit vocabulary (valid Ekavacanam + Bahuvacanam)
      const contentRes = await api('POST', '/api/dev-staging/submissions', 'token-temp-dev', {
        changeType: 'proposed_vocabulary',
        targetItemKey: 'proposed:parvatah',
        targetSection: 'Words',
        targetTopic: 'Nature',
        targetLabel: 'Mountain (पर्वतः)',
        sanskritWordOrText: 'पर्वतः',
        englishMeaning: 'Mountain',
        proposedContent: {
          category: 'vocabulary',
          section: 1,
          title: 'Mountain (पर्वतः)',
          sanskritText: 'पर्वतः',
          iast: 'parvataḥ',
          englishMeaning: 'Mountain',
          singularForm: 'पर्वतः',
          pluralForm: 'पर्वताः',
        },
        submitImmediately: true,
      });
      assert.equal(contentRes.status, 201);
      const contentSubId = (contentRes.json as { submission: { id: string } }).submission.id;

      // Reject Dvivachana content
      const dviRes = await api('POST', '/api/dev-staging/submissions', 'token-temp-dev', {
        changeType: 'proposed_vocabulary',
        targetItemKey: 'proposed:dual',
        sanskritWordOrText: 'बालकौ',
        proposedContent: {
          category: 'vocabulary',
          title: 'Two boys',
          sanskritText: 'बालकौ',
          englishMeaning: 'Two boys',
        },
      });
      assert.equal(dviRes.status, 422);

      // Submit Draft audio + Draft animation as a batch
      const batchSubmitRes = await api('POST', '/api/dev-staging/submissions/submit-batch', 'token-temp-dev', {
        submissionIds: [audioSub.id, animSubId],
        note: 'End of day batch',
      });
      assert.equal(batchSubmitRes.status, 200);
      assert.equal((batchSubmitRes.json as { submitted: unknown[] }).submitted.length, 2);

      // ---- 3. Temporary Developer Strictly Prohibited Actions ----
      console.log('3. Testing Temporary Developer strict prohibitions (403 + audit logging)...');
      assert.equal((await api('PUT', '/api/dev/settings/draft', 'token-temp-dev', {})).status, 403);
      assert.equal((await api('PUT', '/api/dev/audio-settings', 'token-temp-dev', {})).status, 403);
      assert.equal((await api('PUT', '/api/dev/stars/config', 'token-temp-dev', {})).status, 403);
      assert.equal((await api('DELETE', '/api/dev/recordings/rec_1', 'token-temp-dev')).status, 403);
      assert.equal((await api('DELETE', '/api/dev/recycle-bin/bin_1', 'token-temp-dev')).status, 403);
      assert.equal((await api('GET', '/api/dev-staging/admin/dashboard', 'token-temp-dev')).status, 403);
      assert.equal((await api('POST', `/api/dev-staging/admin/submissions/${audioSub.id}/approve`, 'token-temp-dev', {})).status, 403);
      assert.equal((await api('POST', '/api/dev-staging/admin/publish', 'token-temp-dev', {})).status, 403);
      assert.equal((await api('POST', `/api/dev-staging/admin/rollback/${audioSub.id}`, 'token-temp-dev', {})).status, 403);
      assert.equal((await api('PUT', '/api/dev-staging/admin/access-policy', 'token-temp-dev', { expiresAt: null })).status, 403);
      assert.equal((await api('GET', '/api/dev-staging/admin/audit-log', 'token-temp-dev')).status, 403);

      // Attempt self-approval bypass via POST body
      const bypassRes = await api('POST', '/api/dev-staging/submissions', 'token-temp-dev', {
        changeType: 'vocabulary_audio',
        targetItemKey: 'wordbook:gajah',
        sanskritWordOrText: 'गजः',
        status: 'Approved',
        autoPublish: true,
        upload: {
          originalFilename: 'sneaky.wav',
          base64Data: makeValidWavBuffer(0x99).toString('base64'),
          kind: 'audio',
        },
      });
      assert.equal(bypassRes.status, 403);

      // ---- 4. Super Admin Daily Approval, Separate Publish, Backup & Rollback ----
      console.log('4. Testing Super Admin review, batch approve/reject, separate publish & rollback...');
      const dashRes = await api('GET', '/api/dev-staging/admin/dashboard', 'token-super-admin');
      assert.equal(dashRes.status, 200);
      const dash = dashRes.json as {
        submissions: Array<{ id: string; status: string }>;
        summary: { pendingApprovalCount: number; blockedAttemptsCount: number };
      };
      assert.equal(dash.summary.pendingApprovalCount, 4);
      assert.ok(dash.summary.blockedAttemptsCount >= 10, 'Blocked attempts must be logged in audit trail');

      // Reject without reason must fail (400)
      assert.equal(
        (await api('POST', `/api/dev-staging/admin/submissions/${animSubId}/reject`, 'token-super-admin', { reason: '' })).status,
        400,
      );
      // Reject with reason succeeds
      const rejectRes = await api('POST', `/api/dev-staging/admin/submissions/${animSubId}/reject`, 'token-super-admin', {
        reason: 'Please make trunk animation smoother',
      });
      assert.equal(rejectRes.status, 200);
      assert.equal((rejectRes.json as { submission: { status: string } }).submission.status, 'Rejected');

      // Approve audioSub individually -> must become Approved, STILL NOT live!
      const approveOneRes = await api('POST', `/api/dev-staging/admin/submissions/${audioSub.id}/approve`, 'token-super-admin', {
        note: 'Great pronunciation',
      });
      assert.equal(approveOneRes.status, 200);
      assert.equal((approveOneRes.json as { submission: { status: string } }).submission.status, 'Approved');
      assert.equal(
        contextualMediaStore.getItemOverride('wordbook:sarovaram')?.audio?.filename,
        initialSarovaramFilename,
        'Approval alone MUST NOT publish to production!',
      );

      // Batch approve pngSubId + contentSubId
      const batchApproveRes = await api('POST', '/api/dev-staging/admin/batch-review', 'token-super-admin', {
        action: 'approve',
        submissionIds: [pngSubId, contentSubId],
      });
      assert.equal(batchApproveRes.status, 200);
      assert.equal((batchApproveRes.json as { updated: unknown[] }).updated.length, 2);

      // Separate explicit Publish Approved Changes
      const publishRes = await api('POST', '/api/dev-staging/admin/publish', 'token-super-admin', {});
      assert.equal(publishRes.status, 200);
      const pubData = publishRes.json as { published: Array<{ id: string; status: string; canRollback: boolean }>; failed: unknown[] };
      assert.equal(pubData.published.length, 3);
      assert.equal(pubData.failed.length, 0);
      assert.ok(pubData.published.every((p) => p.status === 'Published' && p.canRollback));

      // Verify production updated cleanly for सरोवरम् and new vocabulary पर्वतः, while गजः is completely untouched!
      const publishedSarovaramOv = contextualMediaStore.getItemOverride('wordbook:sarovaram');
      assert.ok(publishedSarovaramOv?.audio?.filename && publishedSarovaramOv.audio.filename !== initialSarovaramFilename);
      assert.ok(publishedSarovaramOv?.image?.filename, 'Published lake image must now be live');
      assert.equal(
        contextualMediaStore.getItemOverride('wordbook:gajah')?.audio?.filename,
        initialGajahFilename,
        'Unrelated production asset must never be disturbed',
      );
      assert.ok(
        devCmsStore.listSanskritContent('vocabulary', 'पर्वतः').length >= 1,
        'Published proposed vocabulary must exist in devCmsStore',
      );

      // Rollback the published सरोवरम् audio submission and verify original bytes are restored!
      const rollbackRes = await api('POST', `/api/dev-staging/admin/rollback/${audioSub.id}`, 'token-super-admin', {
        reason: 'Testing rollback restoration',
      });
      assert.equal(rollbackRes.status, 200);
      const rolledOv = contextualMediaStore.getItemOverride('wordbook:sarovaram');
      assert.ok(rolledOv?.audio?.filename);
      const restoredDiskBuf = fs.readFileSync(
        path.join(contextualMediaStore.publicAudioDir, rolledOv.audio.filename),
      );
      assert.ok(
        restoredDiskBuf.equals(originalSarovaramWav),
        'Rolled-back production audio must match original backed-up bytes exactly',
      );

      // ---- 5. Access Expiry & Immediate Revocation ----
      console.log('5. Testing Access Expiry and Immediate Revocation (without deleting existing submissions)...');
      const pastIso = new Date(Date.now() - 60_000).toISOString();
      const setExpiredRes = await api('PUT', '/api/dev-staging/admin/access-policy', 'token-super-admin', {
        expiresAt: pastIso,
      });
      assert.equal(setExpiredRes.status, 200);
      assert.equal((setExpiredRes.json as { policyEvaluation: { isActive: boolean; reason: string } }).policyEvaluation.reason, 'expired');

      const blockedExpiredUpload = await api('POST', '/api/dev-staging/submissions', 'token-temp-dev', {
        changeType: 'vocabulary_audio',
        targetItemKey: 'wordbook:gajah',
        sanskritWordOrText: 'गजः',
        upload: {
          originalFilename: 'after_expiry.wav',
          base64Data: makeValidWavBuffer(0x55).toString('base64'),
          kind: 'audio',
        },
      });
      assert.equal(blockedExpiredUpload.status, 403);

      // Clear expiry and immediately revoke access
      const revokeRes = await api('PUT', '/api/dev-staging/admin/access-policy', 'token-super-admin', {
        expiresAt: null,
        revoked: true,
      });
      assert.equal(revokeRes.status, 200);
      assert.equal((revokeRes.json as { policyEvaluation: { isActive: boolean; reason: string } }).policyEvaluation.reason, 'revoked');

      const blockedRevokedUpload = await api('POST', '/api/dev-staging/submissions', 'token-temp-dev', {
        changeType: 'vocabulary_audio',
        targetItemKey: 'wordbook:gajah',
        sanskritWordOrText: 'गजः',
        upload: {
          originalFilename: 'after_revoke.wav',
          base64Data: makeValidWavBuffer(0x56).toString('base64'),
          kind: 'audio',
        },
      });
      assert.equal(blockedRevokedUpload.status, 403);

      // Verify previously submitted work is STILL intact for Super Admin review after revocation!
      const dashAfterRevoke = await api('GET', '/api/dev-staging/admin/dashboard', 'token-super-admin');
      assert.equal(dashAfterRevoke.status, 200);
      assert.equal((dashAfterRevoke.json as { submissions: unknown[] }).submissions.length, 4);

      // ---- 6. Verify Firestore Rules Isolation ----
      console.log('6. Verifying firestore.rules never grants admin privileges to Temporary Developer...');
      const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
      assert.ok(rulesText.includes(SUPER_ADMIN_EMAIL), 'firestore.rules must keep Super Admin email');
      assert.equal(
        rulesText.includes(TEMPORARY_DEVELOPER_EMAIL),
        false,
        'firestore.rules MUST NOT grant any admin privileges to Temporary Developer email',
      );

      console.log('\n✅ ALL TEMPORARY DEVELOPER RBAC, STAGING, APPROVAL, PUBLISH, ROLLBACK, EXPIRY & REVOCATION TESTS PASSED!');
    } finally {
      server.close();
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
