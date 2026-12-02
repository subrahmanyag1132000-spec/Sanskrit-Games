import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const LOGIN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_LOGIN_ATTEMPTS = 8;

// Ephemeral in-memory signing key unless explicitly set via env
const SESSION_SIGNING_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface StoredAdminAuth {
  saltHex: string;
  hashHex: string;
  claimedAt: string;
}

const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const revokedTokens = new Set<string>();

function getAuthFilePath(libraryDir: string): string {
  return path.join(libraryDir, 'admin-auth.json');
}

function getEnvPasscode(): string {
  return process.env.ADMIN_AUDIO_PASSCODE?.trim() ?? '';
}

function readStoredAdminAuth(libraryDir: string): StoredAdminAuth | null {
  try {
    const filePath = getAuthFilePath(libraryDir);
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminAuth>;
    if (typeof parsed.saltHex === 'string' && typeof parsed.hashHex === 'string') {
      return {
        saltHex: parsed.saltHex,
        hashHex: parsed.hashHex,
        claimedAt: typeof parsed.claimedAt === 'string' ? parsed.claimedAt : new Date().toISOString(),
      };
    }
  } catch {
    // Ignore corrupted file
  }
  return null;
}

function hashPasscode(passcode: string, saltHex: string): Buffer {
  return crypto.scryptSync(passcode, Buffer.from(saltHex, 'hex'), 64);
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getAdminAuthStatus(libraryDir: string): {
  configuredViaEnv: boolean;
  setupRequired: boolean;
} {
  const envPass = getEnvPasscode();
  if (envPass.length > 0) {
    return { configuredViaEnv: true, setupRequired: false };
  }
  const stored = readStoredAdminAuth(libraryDir);
  return {
    configuredViaEnv: false,
    setupRequired: stored === null,
  };
}

/**
 * One-time atomic first-run admin passcode setup when ADMIN_AUDIO_PASSCODE env var is not configured.
 * Locks itself once claimed; a configured env passcode always overrides this fallback.
 */
export function claimFirstRunAdminPasscode(
  libraryDir: string,
  passcode: string,
): { ok: true } | { ok: false; status: number; error: string } {
  if (getEnvPasscode().length > 0) {
    return {
      ok: false,
      status: 409,
      error: 'Administrator passcode is already configured via environment secret.',
    };
  }
  if (readStoredAdminAuth(libraryDir) !== null) {
    return {
      ok: false,
      status: 409,
      error: 'Administrator passcode has already been set up. Please sign in.',
    };
  }
  const trimmed = passcode.trim();
  if (trimmed.length < 8 || trimmed.length > 128) {
    return {
      ok: false,
      status: 400,
      error: 'Please choose an administrator passcode between 8 and 128 characters.',
    };
  }

  fs.mkdirSync(libraryDir, { recursive: true });
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = hashPasscode(trimmed, saltHex).toString('hex');
  const payload: StoredAdminAuth = {
    saltHex,
    hashHex,
    claimedAt: new Date().toISOString(),
  };

  // Atomic exclusive create prevents concurrent claim race
  const filePath = getAuthFilePath(libraryDir);
  try {
    fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), { flag: 'wx', mode: 0o600 });
    return { ok: true };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'EEXIST') {
      return {
        ok: false,
        status: 409,
        error: 'Administrator passcode has already been claimed.',
      };
    }
    return {
      ok: false,
      status: 500,
      error: 'Could not save administrator setup right now.',
    };
  }
}

export function verifyAdminPasscode(libraryDir: string, candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;

  const envPass = getEnvPasscode();
  if (envPass.length > 0) {
    return safeEqualStrings(trimmed, envPass);
  }

  const stored = readStoredAdminAuth(libraryDir);
  if (!stored) return false;
  const derived = hashPasscode(trimmed, stored.saltHex);
  const expected = Buffer.from(stored.hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function issueAdminBearerToken(): { token: string; expiresAt: string } {
  const expiresAtMs = Date.now() + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = Buffer.from(
    JSON.stringify({ role: 'audio-admin', exp: expiresAtMs, jti: nonce }),
    'utf8',
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(expiresAtMs).toISOString(),
  };
}

export function verifyAdminBearerToken(token: string | undefined): boolean {
  if (!token || typeof token !== 'string') return false;
  if (revokedTokens.has(token)) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payloadB64)
    .digest('base64url');

  if (!safeEqualStrings(sigB64, expectedSig)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'audio-admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export function revokeAdminBearerToken(token: string | undefined): void {
  if (token) {
    revokedTokens.add(token);
    if (revokedTokens.size > 500) {
      revokedTokens.clear();
    }
  }
}

export function extractBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  return undefined;
}

export function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return { allowed: true };
  }
  if (entry.count >= MAX_LOGIN_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  entry.count += 1;
  return { allowed: true };
}

export function resetLoginRateLimit(ip: string): void {
  loginAttempts.delete(ip);
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!verifyAdminBearerToken(token)) {
    res.status(401).json({
      error: 'Administrator sign-in is required for this action.',
      code: 'ADMIN_UNAUTHORIZED',
    });
    return;
  }
  next();
}
