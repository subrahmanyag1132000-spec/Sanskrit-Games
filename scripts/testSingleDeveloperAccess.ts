import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Request, Response } from 'express';
import {
  AUTHORIZED_DEVELOPER_EMAIL,
  createRequireAuthorizedDeveloper,
  evaluateDeveloperAuthorization,
  type DeveloperAuthorizedRequest,
} from '../server/developerAccessControl.ts';
import { verifyFirebaseIdToken } from '../server/firebaseTokenVerifier.ts';
import { ContextualMediaStore } from '../server/contextualMediaStore.ts';
import { parseRouteFromHash } from '../src/utils/navigationHistory.ts';

const TEST_PROJECT_ID = 'project-72608a36-885b-4647-945';
const TEST_KID = 'test-google-kid-1';

function createSignedRs256Jwt(
  privateKeyPem: string,
  payload: Record<string, unknown>,
  kid = TEST_KID,
): string {
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }), 'utf8').toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${headerB64}.${payloadB64}`);
  signer.end();
  const sigB64 = signer.sign(privateKeyPem).toString('base64url');
  return `${headerB64}.${payloadB64}.${sigB64}`;
}

async function runMiddleware(
  mw: ReturnType<typeof createRequireAuthorizedDeveloper>,
  reqHeaders: Record<string, string | undefined>,
  body: Record<string, unknown> = {},
): Promise<{ nextCalled: boolean; statusCode: number; jsonBody: unknown; req: DeveloperAuthorizedRequest }> {
  let nextCalled = false;
  let statusCode = 200;
  let jsonBody: unknown = null;

  const req = {
    headers: reqHeaders,
    body,
  } as unknown as DeveloperAuthorizedRequest;

  const res = {
    setHeader: () => undefined,
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(data: unknown) {
      jsonBody = data;
      return this;
    },
  } as unknown as Response;

  await mw(req as Request, res, () => {
    nextCalled = true;
  });

  return { nextCalled, statusCode, jsonBody, req };
}

async function runTests() {
  // Generate two real RSA-2048 keypairs: trusted Google signing key & attacker key
  const trustedKeys = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const attackerKeys = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const certsOverride: Record<string, string> = {
    [TEST_KID]: trustedKeys.publicKey,
  };

  const nowSec = Math.floor(Date.now() / 1000);
  const basePayload = {
    iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
    aud: TEST_PROJECT_ID,
    iat: nowSec - 10,
    exp: nowSec + 3600,
    auth_time: nowSec - 10,
  };

  const middleware = createRequireAuthorizedDeveloper({
    rootDir: process.cwd(),
    verifyToken: (token, rootDir) =>
      verifyFirebaseIdToken(token, rootDir, {
        projectIdOverride: TEST_PROJECT_ID,
        certsOverride,
      }),
  });

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'shabdafun-single-dev-'));

  try {
    const store = new ContextualMediaStore(tempRoot);
    assert.equal(AUTHORIZED_DEVELOPER_EMAIL, 'subrahmanyag2000@gmail.com');

    // =========================================================================
    // Scenario 1: Authorized Developer (subrahmanyag2000@gmail.com via Google)
    // =========================================================================
    const ownerToken = createSignedRs256Jwt(trustedKeys.privateKey, {
      ...basePayload,
      sub: 'uid_owner_subrahmanya',
      email: 'subrahmanyag2000@gmail.com',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    });

    const ownerResult = await runMiddleware(middleware, {
      authorization: `Bearer ${ownerToken}`,
    });
    assert.equal(ownerResult.nextCalled, true, 'Authorized developer must pass middleware');
    assert.equal(ownerResult.req.authorizedDeveloper?.email, 'subrahmanyag2000@gmail.com');
    assert.equal(ownerResult.req.authorizedDeveloper?.uid, 'uid_owner_subrahmanya');

    // Authorized developer can upload & modify item media
    const pngBuf = Buffer.alloc(64, 0x22);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(pngBuf, 0);
    const saved = store.saveItemMedia({
      itemKey: 'abhyasa:sah-kah:q:q1:question',
      kind: 'image',
      base64Data: pngBuf.toString('base64'),
      sectionLabel: 'Section 1',
      topicLabel: 'सः कः?',
      itemLabel: 'Q1: सः कः?',
      actor: ownerResult.req.authorizedDeveloper!.email,
    });
    assert.equal(saved.ok, true);

    // =========================================================================
    // Scenario 2: Any OTHER Google Account (strictly learner-only, 403 denied)
    // =========================================================================
    const otherEmails = [
      'other.learner@gmail.com',
      'admin@shabdafun.com',
      'subrahmanyag2000@gmail.com.evil.com',
      'subrahmanyag2000+alias@gmail.com',
    ];
    for (const email of otherEmails) {
      const otherToken = createSignedRs256Jwt(trustedKeys.privateKey, {
        ...basePayload,
        sub: `uid_${email.replace(/[^a-z0-9]/gi, '_')}`,
        email,
        email_verified: true,
        firebase: { sign_in_provider: 'google.com' },
      });

      // Even if attacker spoofs headers or body claiming to be subrahmanyag2000@gmail.com or admin
      const denied = await runMiddleware(
        middleware,
        {
          authorization: `Bearer ${otherToken}`,
          'x-developer-email': 'subrahmanyag2000@gmail.com',
          'x-user-role': 'admin',
        },
        { email: 'subrahmanyag2000@gmail.com', role: 'admin' },
      );
      assert.equal(denied.nextCalled, false, `Other Google account ${email} MUST be denied`);
      assert.equal(denied.statusCode, 403, `Expected 403 for ${email}`);
    }

    // =========================================================================
    // Scenario 3: Direct Developer URL routing catches every admin/dev hash
    // =========================================================================
    for (const devHash of ['#/admin', '#/developer', '#/dev', '#/admin-audio']) {
      const parsed = parseRouteFromHash(devHash);
      assert.equal(
        parsed.view,
        'admin-audio',
        `Direct URL ${devHash} must route through the Access Denied guard`,
      );
    }

    // =========================================================================
    // Scenario 4: Direct backend abuse attempts (spoofing, forged JWT, non-Google, unverified, expired)
    // =========================================================================
    // 4a. Unverified email even matching subrahmanyag2000@gmail.com
    const unverifiedToken = createSignedRs256Jwt(trustedKeys.privateKey, {
      ...basePayload,
      sub: 'uid_unverified',
      email: 'subrahmanyag2000@gmail.com',
      email_verified: false,
      firebase: { sign_in_provider: 'google.com' },
    });
    const unverifiedRes = await runMiddleware(middleware, {
      authorization: `Bearer ${unverifiedToken}`,
    });
    assert.equal(unverifiedRes.nextCalled, false);
    assert.equal(unverifiedRes.statusCode, 403);

    // 4b. Non-Google sign-in provider (email/password)
    const passwordProviderToken = createSignedRs256Jwt(trustedKeys.privateKey, {
      ...basePayload,
      sub: 'uid_password',
      email: 'subrahmanyag2000@gmail.com',
      email_verified: true,
      firebase: { sign_in_provider: 'password' },
    });
    const passwordProviderRes = await runMiddleware(middleware, {
      authorization: `Bearer ${passwordProviderToken}`,
    });
    assert.equal(passwordProviderRes.nextCalled, false);
    assert.equal(passwordProviderRes.statusCode, 403);

    // 4c. Forged RS256 signature using attacker key
    const forgedToken = createSignedRs256Jwt(attackerKeys.privateKey, {
      ...basePayload,
      sub: 'uid_attacker',
      email: 'subrahmanyag2000@gmail.com',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    });
    const forgedRes = await runMiddleware(middleware, {
      authorization: `Bearer ${forgedToken}`,
    });
    assert.equal(forgedRes.nextCalled, false);
    assert.equal(forgedRes.statusCode, 401);

    // 4d. Expired token
    const expiredToken = createSignedRs256Jwt(trustedKeys.privateKey, {
      ...basePayload,
      exp: nowSec - 60,
      sub: 'uid_owner_subrahmanya',
      email: 'subrahmanyag2000@gmail.com',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    });
    const expiredRes = await runMiddleware(middleware, {
      authorization: `Bearer ${expiredToken}`,
    });
    assert.equal(expiredRes.nextCalled, false);
    assert.equal(expiredRes.statusCode, 401);

    // 4e. Wrong Firebase project audience
    const wrongAudToken = createSignedRs256Jwt(trustedKeys.privateKey, {
      ...basePayload,
      aud: 'different-firebase-project',
      iss: 'https://securetoken.google.com/different-firebase-project',
      sub: 'uid_owner_subrahmanya',
      email: 'subrahmanyag2000@gmail.com',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    });
    const wrongAudRes = await runMiddleware(middleware, {
      authorization: `Bearer ${wrongAudToken}`,
    });
    assert.equal(wrongAudRes.nextCalled, false);
    assert.equal(wrongAudRes.statusCode, 401);

    // 4f. Legacy HMAC token rejected
    const legacyHmacRes = await runMiddleware(middleware, {
      authorization: 'Bearer eyJyb2xlIjoiZGV2ZWxvcGVyLWFkbWluIn0.fakesig',
    });
    assert.equal(legacyHmacRes.nextCalled, false);
    assert.equal(legacyHmacRes.statusCode, 401);

    // =========================================================================
    // Scenario 5: Sign out — missing token immediately ends developer access
    // =========================================================================
    const signedOutRes = await runMiddleware(middleware, {});
    assert.equal(signedOutRes.nextCalled, false);
    assert.equal(signedOutRes.statusCode, 401);

    const evalNull = evaluateDeveloperAuthorization(null);
    assert.equal(evalNull.authorized, false);
    assert.equal(evalNull.status, 401);

    console.log('✅ All 5 Single-Authorized-Developer access control scenarios passed!');
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

void runTests();
