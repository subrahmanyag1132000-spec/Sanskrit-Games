import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type express from 'express';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CachedCerts {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let cachedCerts: CachedCerts | null = null;
let cachedProjectId: string | null = null;

// Ephemeral HMAC key if env var not set (never persisted to disk)
const ATTESTATION_SECRET =
  process.env.LEARNER_ATTESTATION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export function resolveFirebaseProjectId(rootDir: string): string | null {
  if (cachedProjectId) return cachedProjectId;
  const configPath = path.resolve(rootDir, 'firebase-applet-config.json');
  try {
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
    if (raw.projectId && raw.projectId !== 'remixed-project-id') {
      cachedProjectId = raw.projectId;
      return cachedProjectId;
    }
  } catch {
    return null;
  }
  return null;
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAtMs > now + 30_000) {
    return cachedCerts.certs;
  }

  const res = await fetch(GOOGLE_CERTS_URL, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public signing keys (HTTP ${res.status}).`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(Number(maxAgeMatch[1]), 21600) : 3600;

  cachedCerts = {
    certs,
    expiresAtMs: now + maxAgeSec * 1000,
  };
  return certs;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
  signInProvider?: string;
}

export interface VerifyFirebaseTokenOptions {
  projectIdOverride?: string;
  certsOverride?: Record<string, string>;
}

/**
 * Cryptographically verifies a Firebase Auth ID token (RS256) using Google's public x509 certificates.
 * Works on every Firebase project (including Starter Tier) with zero IAM requirements.
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  rootDir: string,
  options?: VerifyFirebaseTokenOptions,
): Promise<VerifiedFirebaseUser | null> {
  const projectId = options?.projectIdOverride ?? resolveFirebaseProjectId(rootDir);
  if (!projectId) return null;

  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    firebase?: {
      sign_in_provider?: string;
    };
  };

  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || !header.kid) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIss = `https://securetoken.google.com/${projectId}`;

  if (payload.aud !== projectId) return null;
  if (payload.iss !== expectedIss) return null;
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) return null;
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;

  let certs = options?.certsOverride ?? (await fetchGooglePublicCerts());
  let cert = certs[header.kid];
  if (!cert && !options?.certsOverride) {
    // Force refresh once in case of key rotation
    cachedCerts = null;
    certs = await fetchGooglePublicCerts();
    cert = certs[header.kid];
  }
  if (!cert) return null;

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = base64UrlDecode(sigB64);
  const valid = verifier.verify(cert, signature);
  if (!valid) return null;

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified: payload.email_verified === true,
    signInProvider:
      typeof payload.firebase?.sign_in_provider === 'string'
        ? payload.firebase.sign_in_provider
        : undefined,
  };
}

export function extractBearerFromRequest(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

export function signServerAttestation(payloadParts: Array<string | number | boolean>): string {
  const canonical = payloadParts.map((p) => String(p)).join('|');
  const digest = crypto
    .createHmac('sha256', ATTESTATION_SECRET)
    .update(canonical)
    .digest('hex')
    .slice(0, 32);
  return `sfv1_${digest}`;
}

export function verifyServerAttestation(
  token: string,
  payloadParts: Array<string | number | boolean>,
): boolean {
  if (!token || !token.startsWith('sfv1_')) return false;
  const expected = signServerAttestation(payloadParts);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
