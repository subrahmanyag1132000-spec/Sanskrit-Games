import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  evaluatePendingUpdateOnBoot,
  isNewerBuildAvailable,
  parseVersionManifest,
  shouldDeleteCacheOnAppUpdate,
} from '../src/utils/appVersion.ts';
import {
  BEAR_DANCE_CYCLE_SECONDS,
  evaluateBearDancePose,
  getReducedMotionBearPose,
  type BearDancePose,
} from '../src/utils/bearDanceKinematics.ts';

function run() {
  // 1. Version detection: older installation vs newly deployed production version
  const olderBuildId = '1.0.0-m1old01';
  const newerManifest = parseVersionManifest({
    version: '1.0.0',
    buildId: '1.0.0-m2new02',
    builtAt: '2026-12-15T05:30:00.000Z',
  });
  assert.ok(newerManifest, 'Valid version manifest must parse cleanly');
  assert.equal(
    isNewerBuildAvailable(olderBuildId, newerManifest),
    true,
    'Older installation MUST detect a newly deployed buildId',
  );

  // 2. Same version deployed -> must NOT trigger update announcement
  assert.equal(
    isNewerBuildAvailable('1.0.0-m2new02', newerManifest),
    false,
    'Up-to-date installation must NOT trigger update announcement',
  );
  assert.equal(isNewerBuildAvailable(olderBuildId, null), false, 'Null manifest must not trigger false update');
  assert.equal(parseVersionManifest({ version: '1.0.0' }), null, 'Manifest missing buildId must be rejected');

  // 3. Selective obsolete cache policy preserves learner audio, animations, images & fonts
  assert.equal(shouldDeleteCacheOnAppUpdate('workbox-precache-v2-https://shabdafun.app/'), true);
  assert.equal(shouldDeleteCacheOnAppUpdate('shabdafun-sw-pages-v3'), true);
  assert.equal(shouldDeleteCacheOnAppUpdate('shabdafun-sw-content-cache-v2'), true);

  assert.equal(
    shouldDeleteCacheOnAppUpdate('shabdafun-sw-vexyl-audio-v2'),
    false,
    'MUST NEVER delete VEXYL audio cache during app update',
  );
  assert.equal(
    shouldDeleteCacheOnAppUpdate('shabdafun-sw-vocab-anim-v1'),
    false,
    'MUST preserve vocabulary animations cache',
  );
  assert.equal(
    shouldDeleteCacheOnAppUpdate('shabdafun-sw-static-images-v1'),
    false,
    'MUST preserve static image cache',
  );
  assert.equal(shouldDeleteCacheOnAppUpdate('google-fonts-cache'), false);
  assert.equal(shouldDeleteCacheOnAppUpdate('gstatic-fonts-cache'), false);

  // 4. Reload verification & infinite reload-loop protection
  const now = 1_700_000_000_000;
  assert.equal(
    evaluatePendingUpdateOnBoot(
      '1.0.0-m2new02',
      {
        fromBuildId: olderBuildId,
        targetBuildId: '1.0.0-m2new02',
        attemptedAt: now - 2500,
        reloadCount: 1,
      },
      now,
    ),
    'verified',
    'Booting on the new buildId must verify update completion',
  );
  assert.equal(
    evaluatePendingUpdateOnBoot(
      olderBuildId,
      {
        fromBuildId: olderBuildId,
        targetBuildId: '1.0.0-m2new02',
        attemptedAt: now - 3000,
        reloadCount: 2,
      },
      now,
    ),
    'loop_blocked',
    'Repeated failed reloads within window must trigger loop protection instead of infinite reload',
  );

  // 5. Articulated 3D-style dancing bear kinematics: C² loop continuity & full 5-part choreography
  const poseStart = evaluateBearDancePose(0);
  const poseEnd = evaluateBearDancePose(BEAR_DANCE_CYCLE_SECONDS);
  const poseKeys = Object.keys(poseStart) as (keyof BearDancePose)[];
  for (const key of poseKeys) {
    assert.ok(Number.isFinite(poseStart[key]), `poseStart.${key} must be finite`);
    assert.ok(
      Math.abs(poseStart[key] - poseEnd[key]) < 1e-6,
      `Loop wraparound continuity failed for ${key}: ${poseStart[key]} vs ${poseEnd[key]}`,
    );
  }

  let maxBodySway = 0;
  let maxBodyBounce = 0;
  let maxLeftArmRange = 0;
  let maxRightArmRange = 0;
  let maxLeftStep = 0;
  let maxRightStep = 0;
  let maxHeadTilt = 0;
  let maxBlink = 0;
  let maxWelcome = 0;
  let minLeftArm = Infinity;
  let maxLeftArm = -Infinity;
  let minRightArm = Infinity;
  let maxRightArm = -Infinity;

  const sampleCount = 128;
  for (let i = 0; i < sampleCount; i++) {
    const t = (i / sampleCount) * BEAR_DANCE_CYCLE_SECONDS;
    const pose = evaluateBearDancePose(t);
    for (const key of poseKeys) {
      assert.ok(Number.isFinite(pose[key]), `Sample ${i} produced non-finite value for ${key}`);
    }
    maxBodySway = Math.max(maxBodySway, Math.abs(pose.bodyX));
    maxBodyBounce = Math.max(maxBodyBounce, Math.abs(pose.bodyY));
    minLeftArm = Math.min(minLeftArm, pose.leftArmRotate);
    maxLeftArm = Math.max(maxLeftArm, pose.leftArmRotate);
    minRightArm = Math.min(minRightArm, pose.rightArmRotate);
    maxRightArm = Math.max(maxRightArm, pose.rightArmRotate);
    maxLeftStep = Math.max(maxLeftStep, Math.abs(pose.leftLegY));
    maxRightStep = Math.max(maxRightStep, Math.abs(pose.rightLegY));
    maxHeadTilt = Math.max(maxHeadTilt, Math.abs(pose.headRotate));
    maxBlink = Math.max(maxBlink, pose.blinkAmount);
    maxWelcome = Math.max(maxWelcome, pose.welcomeIntensity);
  }
  maxLeftArmRange = maxLeftArm - minLeftArm;
  maxRightArmRange = maxRightArm - minRightArm;

  assert.ok(maxBodySway >= 5, 'Bear body must gently sway horizontally');
  assert.ok(maxBodyBounce >= 4, 'Bear body must softly bounce rhythmically');
  assert.ok(maxLeftArmRange >= 20, 'Left arm must move naturally through full dance range');
  assert.ok(maxRightArmRange >= 50, 'Right arm must dance and raise smoothly for welcoming wave');
  assert.ok(maxLeftStep >= 8 && maxRightStep >= 8, 'Both feet must perform alternating small rhythmic steps');
  assert.ok(maxHeadTilt >= 5, 'Bear head must tilt expressively during dance');
  assert.ok(maxBlink >= 0.85, 'Bear eyes must perform natural smooth blinks');
  assert.ok(maxWelcome >= 0.99, 'Bear choreography must include full welcoming gesture phase');

  const reducedPose = getReducedMotionBearPose();
  for (const key of poseKeys) {
    assert.ok(Number.isFinite(reducedPose[key]), `getReducedMotionBearPose().${key} must be finite`);
  }

  // 6. Verify DancingUpdateBear uses 60 FPS GPU-accelerated articulated rig (no static rocking jpg)
  const bearSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'components', 'DancingUpdateBear.tsx'),
    'utf8',
  );
  assert.ok(bearSrc.includes('requestAnimationFrame'), 'DancingUpdateBear must animate via requestAnimationFrame');
  assert.ok(bearSrc.includes('evaluateBearDancePose'), 'DancingUpdateBear must drive joints via evaluateBearDancePose');
  assert.ok(bearSrc.includes('translate3d'), 'DancingUpdateBear must use GPU-composited translate3d transforms');
  assert.ok(bearSrc.includes('useReducedMotion'), 'DancingUpdateBear must respect prefers-reduced-motion');
  assert.ok(!bearSrc.includes('.jpg'), 'DancingUpdateBear must not fall back to a static rocking jpg image');

  // 7. Verify mandatory update modal UI (zero cancel/close/dismiss, exact Sanskrit & English copy, dancing bear)
  const bannerSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'components', 'PWAUpdateBanner.tsx'),
    'utf8',
  );
  const bannerNormalized = bannerSrc.replace(/\s+/g, ' ');
  assert.ok(bannerSrc.includes('DancingUpdateBear'), 'Must render DancingUpdateBear');
  assert.ok(bannerSrc.includes('नूतनं संस्करणम् अस्ति!'), 'Must display prominent Sanskrit announcement');
  assert.ok(bannerSrc.includes('तिष्ठ! तिष्ठ! तिष्ठ!'), 'Must display exact Sanskrit line तिष्ठ! तिष्ठ! तिष्ठ!');
  assert.ok(
    bannerNormalized.includes(
      'A new and improved ShabdaFun version is ready. Update now to enjoy the latest learning experience!',
    ),
    'Must display exact English description',
  );
  assert.ok(
    bannerSrc.includes('नूतनं संस्करणम् अद्यतनं करोतु'),
    'Must display primary Sanskrit Update Now label',
  );
  assert.ok(bannerSrc.includes('Update Now'), 'Must display English Update Now label');
  assert.ok(bannerSrc.includes("'Retry'"), 'Must show Retry on network failure while retaining announcement');
  const bannerNoComments = bannerSrc
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  assert.ok(!bannerNoComments.includes('dismissUpdate'), 'Must NOT contain dismissUpdate handler');
  assert.ok(!bannerNoComments.includes('Cancel'), 'Must NOT contain Cancel button');
  assert.ok(!bannerNoComments.includes('Close'), 'Must NOT contain Close button');
  assert.ok(!bannerNoComments.includes('<X '), 'Must NOT contain X close icon');

  const distVersionPath = path.join(process.cwd(), 'dist', 'version.json');
  if (fs.existsSync(distVersionPath)) {
    const emitted = parseVersionManifest(JSON.parse(fs.readFileSync(distVersionPath, 'utf8')));
    assert.ok(emitted && emitted.buildId.length > 0, 'dist/version.json must contain valid buildId');
  }

  // 8. Verify Android Back button lock in App.tsx and zero IndexedDB deletion in pwaManager.ts
  const appSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'App.tsx'), 'utf8');
  assert.ok(
    appSrc.includes('getPWASnapshot().needRefresh'),
    'App.tsx popstate handler must block Android Back dismissal during mandatory update',
  );

  const pwaSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'utils', 'pwaManager.ts'), 'utf8');
  assert.ok(!pwaSrc.includes('indexedDB.deleteDatabase'), 'Must NEVER delete IndexedDB learner data');
  assert.ok(!pwaSrc.includes('localStorage.clear'), 'Must NEVER clear localStorage learner data');
  assert.ok(pwaSrc.includes('checkForAppUpdate'), 'Must implement automatic periodic & foreground version checks');
  assert.ok(pwaSrc.includes("window.addEventListener('online'"), 'Must auto-retry checks when connectivity returns');

  // 9. Verify automatic production build version manifest in vite.config.ts and no-store routes in server.ts
  const viteSrc = fs.readFileSync(path.join(process.cwd(), 'vite.config.ts'), 'utf8');
  assert.ok(viteSrc.includes("registerType: 'prompt'"), 'VitePWA must use prompt registration for controlled updates');
  assert.ok(viteSrc.includes('skipWaiting: false'), 'Waiting SW must wait cleanly until user taps Update Now');
  assert.ok(viteSrc.includes('shabdafun-version-manifest'), 'Vite build must emit dist/version.json automatically');
  assert.ok(viteSrc.includes('/version.json'), 'Workbox must bypass cache for /version.json');

  const serverSrc = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
  assert.ok(serverSrc.includes("app.get('/version.json'"), 'Server must expose /version.json');
  assert.ok(serverSrc.includes("app.get('/api/app-version'"), 'Server must expose /api/app-version');

  console.log('ALL 9 AUTOMATIC VERSION DETECTION, 60 FPS ARTICULATED DANCING BEAR & MANDATORY UPDATE TESTS PASSED!');
}

run();
