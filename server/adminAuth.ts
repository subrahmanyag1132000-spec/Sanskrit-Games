import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const MAX_FAILED_ATTEMPTS_BEFORE_LOCK = 5;
const BASE_LOCKOUT_MS = 60 * 1000; // 1 min -> 5 min -> 15 min
const MAX_LOCKOUT_MS = 15 * 60 * 1000;

// Ephemeral in-memory signing key unless explicitly set via env
const SESSION_SIGNING_SECRET =
  process.env.ADMIN_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export interface StoredDeveloperAccount {
  version: 2;
  username: string;
  usernameNormalized: string;
  pinSaltHex: string;
  pinHashHex: string;
  recoveryHint: string;
  recoverySaltHex: string;
  recoveryHashHex: string;
  tokenVersion: number;
  migratedFromLegacyAdmin?: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string | null;
}

interface LegacyAdminAuth {
  saltHex: string;
  hashHex: string;
  claimedAt: string;
}

interface LoginAttemptBucket {
  failedCount: number;
  lockoutLevel: number;
  lockedUntilMs: number;
  lastAttemptMs: number;
}

const loginAttempts = new Map<string, LoginAttemptBucket>();
const revokedTokens = new Set<string>();
let activeMinTokenVersion = 1;

function getDeveloperAuthFilePath(libraryDir: string): string {
  return path.join(libraryDir, 'developer-auth.json');
}

function getLegacyAuthFilePath(libraryDir: string): string {
  return path.join(libraryDir, 'admin-auth.json');
}

function getEnvPasscode(): string {
  return process.env.ADMIN_AUDIO_PASSCODE?.trim() ?? '';
}

function hashSecret(secret: string, saltHex: string): Buffer {
  return crypto.scryptSync(secret, Buffer.from(saltHex, 'hex'), 64);
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyHashedSecret(candidate: string, saltHex: string, expectedHashHex: string): boolean {
  if (!candidate || !saltHex || !expectedHashHex) return false;
  try {
    const derived = hashSecret(candidate, saltHex);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function isValidDeveloperUsername(username: string): boolean {
  const trimmed = username.trim();
  return trimmed.length >= 3 && trimmed.length <= 32 && /^[a-zA-Z0-9._-]+$/.test(trimmed);
}

export function isValidSixDigitPin(pin: string): boolean {
  return /^\d{6}$/.test(pin.trim());
}

function readStoredDeveloperAccount(libraryDir: string): StoredDeveloperAccount | null {
  try {
    const filePath = getDeveloperAuthFilePath(libraryDir);
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredDeveloperAccount>;
    if (
      parsed.version === 2 &&
      typeof parsed.username === 'string' &&
      typeof parsed.pinSaltHex === 'string' &&
      typeof parsed.pinHashHex === 'string' &&
      typeof parsed.recoverySaltHex === 'string' &&
      typeof parsed.recoveryHashHex === 'string'
    ) {
      const account: StoredDeveloperAccount = {
        version: 2,
        username: parsed.username,
        usernameNormalized: (parsed.usernameNormalized || parsed.username).toLowerCase(),
        pinSaltHex: parsed.pinSaltHex,
        pinHashHex: parsed.pinHashHex,
        recoveryHint: typeof parsed.recoveryHint === 'string' ? parsed.recoveryHint : '',
        recoverySaltHex: parsed.recoverySaltHex,
        recoveryHashHex: parsed.recoveryHashHex,
        tokenVersion: typeof parsed.tokenVersion === 'number' && parsed.tokenVersion >= 1 ? parsed.tokenVersion : 1,
        migratedFromLegacyAdmin: Boolean(parsed.migratedFromLegacyAdmin),
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        lastLoginAt: typeof parsed.lastLoginAt === 'string' ? parsed.lastLoginAt : null,
      };
      if (account.tokenVersion > activeMinTokenVersion) {
        activeMinTokenVersion = account.tokenVersion;
      }
      return account;
    }
  } catch {
    // Ignore malformed file
  }
  return null;
}

function readLegacyAdminAuth(libraryDir: string): LegacyAdminAuth | null {
  try {
    const filePath = getLegacyAuthFilePath(libraryDir);
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LegacyAdminAuth>;
    if (typeof parsed.saltHex === 'string' && typeof parsed.hashHex === 'string') {
      return {
        saltHex: parsed.saltHex,
        hashHex: parsed.hashHex,
        claimedAt: typeof parsed.claimedAt === 'string' ? parsed.claimedAt : new Date().toISOString(),
      };
    }
  } catch {
    // Ignore malformed legacy file
  }
  return null;
}

function writeDeveloperAccountAtomic(libraryDir: string, account: StoredDeveloperAccount): void {
  fs.mkdirSync(libraryDir, { recursive: true });
  const filePath = getDeveloperAuthFilePath(libraryDir);
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(account, null, 2), { mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

export interface DeveloperAuthStatus {
  configuredViaEnv: boolean;
  setupRequired: boolean;
  legacyAdminDetected: boolean;
  hasRecoveryConfigured: boolean;
  recoveryHint: string | null;
  accountCreatedAt: string | null;
  lastLoginAt: string | null;
  usernameHint: string | null;
}

export function getAdminAuthStatus(libraryDir: string): DeveloperAuthStatus {
  const devAccount = readStoredDeveloperAccount(libraryDir);
  const legacyAccount = readLegacyAdminAuth(libraryDir);
  const envConfigured = getEnvPasscode().length > 0;

  if (devAccount) {
    return {
      configuredViaEnv: envConfigured,
      setupRequired: false,
      legacyAdminDetected: false,
      hasRecoveryConfigured: true,
      recoveryHint: devAccount.recoveryHint || null,
      accountCreatedAt: devAccount.createdAt,
      lastLoginAt: devAccount.lastLoginAt ?? null,
      usernameHint: null, // Never expose username prior to authentication
    };
  }

  return {
    configuredViaEnv: envConfigured,
    setupRequired: true,
    legacyAdminDetected: legacyAccount !== null || envConfigured,
    hasRecoveryConfigured: false,
    recoveryHint: null,
    accountCreatedAt: null,
    lastLoginAt: null,
    usernameHint: null,
  };
}

/**
 * First-time Developer Account setup:
 * - Creates developer username + 6-digit numeric PIN (salted scrypt hash) + recovery answer (salted scrypt hash).
 * - Atomic exclusive creation (`flag: 'wx'`) so setup happens strictly ONCE.
 * - If a legacy admin-auth.json exists, cleanly archives/replaces it so no duplicate admin accounts remain,
 *   without requiring an unknown legacy passcode for the first authorized owner.
 */
export function setupDeveloperAccount(
  libraryDir: string,
  params: {
    username: string;
    pin: string;
    confirmPin: string;
    recoveryHint: string;
    recoveryAnswer: string;
  },
): { ok: true; username: string; tokenVersion: number } | { ok: false; status: number; error: string } {
  if (readStoredDeveloperAccount(libraryDir) !== null) {
    return {
      ok: false,
      status: 409,
      error: 'Developer account is already configured. Please sign in with your username and 6-digit PIN.',
    };
  }

  const username = params.username.trim();
  const pin = params.pin.trim();
  const confirmPin = params.confirmPin.trim();
  const recoveryHint = params.recoveryHint.trim().slice(0, 140);
  const recoveryAnswer = params.recoveryAnswer.trim();

  if (!isValidDeveloperUsername(username)) {
    return {
      ok: false,
      status: 400,
      error: 'Username must be 3–32 characters using letters, numbers, dots, hyphens, or underscores.',
    };
  }
  if (!isValidSixDigitPin(pin)) {
    return {
      ok: false,
      status: 400,
      error: 'Developer password must be an exact 6-digit numeric PIN (000000–999999).',
    };
  }
  if (pin !== confirmPin) {
    return {
      ok: false,
      status: 400,
      error: 'The two 6-digit PIN entries do not match.',
    };
  }
  if (recoveryHint.length < 4) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter a recovery question or hint (at least 4 characters).',
    };
  }
  if (recoveryAnswer.length < 4 || recoveryAnswer.length > 128) {
    return {
      ok: false,
      status: 400,
      error: 'Please enter a recovery passphrase or answer between 4 and 128 characters.',
    };
  }

  const hadLegacy = readLegacyAdminAuth(libraryDir) !== null || getEnvPasscode().length > 0;
  const nowIso = new Date().toISOString();
  const pinSaltHex = crypto.randomBytes(16).toString('hex');
  const pinHashHex = hashSecret(pin, pinSaltHex).toString('hex');
  const recoverySaltHex = crypto.randomBytes(16).toString('hex');
  const recoveryHashHex = hashSecret(recoveryAnswer.toLowerCase(), recoverySaltHex).toString('hex');

  const account: StoredDeveloperAccount = {
    version: 2,
    username,
    usernameNormalized: username.toLowerCase(),
    pinSaltHex,
    pinHashHex,
    recoveryHint,
    recoverySaltHex,
    recoveryHashHex,
    tokenVersion: 1,
    migratedFromLegacyAdmin: hadLegacy,
    createdAt: nowIso,
    updatedAt: nowIso,
    lastLoginAt: nowIso,
  };

  fs.mkdirSync(libraryDir, { recursive: true });
  const filePath = getDeveloperAuthFilePath(libraryDir);

  try {
    fs.writeFileSync(filePath, JSON.stringify(account, null, 2), { flag: 'wx', mode: 0o600 });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'EEXIST') {
      return {
        ok: false,
        status: 409,
        error: 'Developer account has already been set up. Please sign in.',
      };
    }
    return {
      ok: false,
      status: 500,
      error: 'Could not save developer account right now.',
    };
  }

  // Cleanly remove legacy passcode-only file so there is only one authoritative Developer Account
  const legacyPath = getLegacyAuthFilePath(libraryDir);
  if (fs.existsSync(legacyPath)) {
    try {
      fs.unlinkSync(legacyPath);
    } catch {
      // Non-fatal
    }
  }

  return { ok: true, username: account.username, tokenVersion: account.tokenVersion };
}

/**
 * Legacy compatibility wrapper (kept only so older callers fail gracefully with instructions).
 */
export function claimFirstRunAdminPasscode(
  libraryDir: string,
  passcode: string,
): { ok: true } | { ok: false; status: number; error: string } {
  const res = setupDeveloperAccount(libraryDir, {
    username: 'developer',
    pin: passcode,
    confirmPin: passcode,
    recoveryHint: 'Account setup recovery phrase',
    recoveryAnswer: passcode,
  });
  return res.ok ? { ok: true } : res;
}

export function verifyDeveloperCredentials(
  libraryDir: string,
  username: string,
  pin: string,
): { ok: true; username: string; tokenVersion: number } | { ok: false; error: string } {
  const account = readStoredDeveloperAccount(libraryDir);
  if (!account) {
    return { ok: false, error: 'Developer account setup is required first.' };
  }

  const trimmedUser = username.trim().toLowerCase();
  const trimmedPin = pin.trim();
  if (!trimmedUser || !isValidSixDigitPin(trimmedPin)) {
    return { ok: false, error: 'Invalid username or 6-digit PIN.' };
  }

  // Constant-time comparison on both username and scrypt PIN hash
  const userMatches = safeEqualStrings(trimmedUser, account.usernameNormalized);
  const pinMatches = verifyHashedSecret(trimmedPin, account.pinSaltHex, account.pinHashHex);

  if (!userMatches || !pinMatches) {
    return { ok: false, error: 'Incorrect developer username or 6-digit PIN.' };
  }

  account.lastLoginAt = new Date().toISOString();
  writeDeveloperAccountAtomic(libraryDir, account);
  return { ok: true, username: account.username, tokenVersion: account.tokenVersion };
}

export function verifyAdminPasscode(libraryDir: string, candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  const envPass = getEnvPasscode();
  if (envPass.length > 0 && safeEqualStrings(trimmed, envPass)) {
    return true;
  }
  const dev = readStoredDeveloperAccount(libraryDir);
  if (dev) {
    return verifyHashedSecret(trimmed, dev.pinSaltHex, dev.pinHashHex);
  }
  const legacy = readLegacyAdminAuth(libraryDir);
  if (!legacy) return false;
  return verifyHashedSecret(trimmed, legacy.saltHex, legacy.hashHex);
}

/**
 * Authenticated credential rotation: change username, 6-digit PIN, and/or recovery question/answer.
 * Increments tokenVersion to invalidate older sessions immediately.
 */
export function updateDeveloperCredentials(
  libraryDir: string,
  params: {
    currentPin: string;
    newUsername?: string;
    newPin?: string;
    confirmNewPin?: string;
    newRecoveryHint?: string;
    newRecoveryAnswer?: string;
  },
): { ok: true; username: string; tokenVersion: number } | { ok: false; status: number; error: string } {
  const account = readStoredDeveloperAccount(libraryDir);
  if (!account) {
    return { ok: false, status: 404, error: 'Developer account not initialized.' };
  }

  const currentPin = params.currentPin.trim();
  if (!verifyHashedSecret(currentPin, account.pinSaltHex, account.pinHashHex)) {
    return { ok: false, status: 401, error: 'Current 6-digit PIN is incorrect.' };
  }

  let nextUsername = account.username;
  if (typeof params.newUsername === 'string' && params.newUsername.trim()) {
    const candidate = params.newUsername.trim();
    if (!isValidDeveloperUsername(candidate)) {
      return {
        ok: false,
        status: 400,
        error: 'New username must be 3–32 characters using letters, numbers, dots, hyphens, or underscores.',
      };
    }
    nextUsername = candidate;
  }

  let nextPinSalt = account.pinSaltHex;
  let nextPinHash = account.pinHashHex;
  if (typeof params.newPin === 'string' && params.newPin.trim()) {
    const np = params.newPin.trim();
    const cp = (params.confirmNewPin ?? '').trim();
    if (!isValidSixDigitPin(np)) {
      return { ok: false, status: 400, error: 'New PIN must be exactly 6 numeric digits.' };
    }
    if (np !== cp) {
      return { ok: false, status: 400, error: 'New PIN and confirmation PIN do not match.' };
    }
    nextPinSalt = crypto.randomBytes(16).toString('hex');
    nextPinHash = hashSecret(np, nextPinSalt).toString('hex');
  }

  let nextRecoveryHint = account.recoveryHint;
  let nextRecoverySalt = account.recoverySaltHex;
  let nextRecoveryHash = account.recoveryHashHex;
  if (typeof params.newRecoveryAnswer === 'string' && params.newRecoveryAnswer.trim()) {
    const ans = params.newRecoveryAnswer.trim();
    if (ans.length < 4 || ans.length > 128) {
      return { ok: false, status: 400, error: 'Recovery answer must be 4–128 characters.' };
    }
    if (typeof params.newRecoveryHint === 'string' && params.newRecoveryHint.trim().length >= 4) {
      nextRecoveryHint = params.newRecoveryHint.trim().slice(0, 140);
    }
    nextRecoverySalt = crypto.randomBytes(16).toString('hex');
    nextRecoveryHash = hashSecret(ans.toLowerCase(), nextRecoverySalt).toString('hex');
  } else if (typeof params.newRecoveryHint === 'string' && params.newRecoveryHint.trim().length >= 4) {
    nextRecoveryHint = params.newRecoveryHint.trim().slice(0, 140);
  }

  const nextTokenVersion = account.tokenVersion + 1;
  activeMinTokenVersion = Math.max(activeMinTokenVersion, nextTokenVersion);

  const updated: StoredDeveloperAccount = {
    ...account,
    username: nextUsername,
    usernameNormalized: nextUsername.toLowerCase(),
    pinSaltHex: nextPinSalt,
    pinHashHex: nextPinHash,
    recoveryHint: nextRecoveryHint,
    recoverySaltHex: nextRecoverySalt,
    recoveryHashHex: nextRecoveryHash,
    tokenVersion: nextTokenVersion,
    updatedAt: new Date().toISOString(),
  };

  writeDeveloperAccountAtomic(libraryDir, updated);
  return { ok: true, username: updated.username, tokenVersion: updated.tokenVersion };
}

/**
 * Secure account recovery using the owner's hashed recovery passphrase (protected by the same rate limiter).
 */
export function recoverDeveloperAccount(
  libraryDir: string,
  params: {
    username: string;
    recoveryAnswer: string;
    newPin: string;
    confirmNewPin: string;
  },
): { ok: true; username: string; tokenVersion: number } | { ok: false; status: number; error: string } {
  const account = readStoredDeveloperAccount(libraryDir);
  if (!account) {
    return { ok: false, status: 404, error: 'No developer account exists yet.' };
  }

  const userMatches = safeEqualStrings(params.username.trim().toLowerCase(), account.usernameNormalized);
  const answerMatches = verifyHashedSecret(
    params.recoveryAnswer.trim().toLowerCase(),
    account.recoverySaltHex,
    account.recoveryHashHex,
  );

  if (!userMatches || !answerMatches) {
    return { ok: false, status: 401, error: 'Username or recovery passphrase did not match.' };
  }

  const np = params.newPin.trim();
  if (!isValidSixDigitPin(np)) {
    return { ok: false, status: 400, error: 'New PIN must be exactly 6 numeric digits.' };
  }
  if (np !== params.confirmNewPin.trim()) {
    return { ok: false, status: 400, error: 'New PIN and confirmation PIN do not match.' };
  }

  const pinSaltHex = crypto.randomBytes(16).toString('hex');
  const pinHashHex = hashSecret(np, pinSaltHex).toString('hex');
  const nextTokenVersion = account.tokenVersion + 1;
  activeMinTokenVersion = Math.max(activeMinTokenVersion, nextTokenVersion);

  const updated: StoredDeveloperAccount = {
    ...account,
    pinSaltHex,
    pinHashHex,
    tokenVersion: nextTokenVersion,
    updatedAt: new Date().toISOString(),
  };

  writeDeveloperAccountAtomic(libraryDir, updated);
  return { ok: true, username: updated.username, tokenVersion: updated.tokenVersion };
}

export function getDeveloperProfileSafe(libraryDir: string): {
  username: string;
  recoveryHint: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
  migratedFromLegacyAdmin: boolean;
} | null {
  const acc = readStoredDeveloperAccount(libraryDir);
  if (!acc) return null;
  return {
    username: acc.username,
    recoveryHint: acc.recoveryHint,
    createdAt: acc.createdAt,
    updatedAt: acc.updatedAt,
    lastLoginAt: acc.lastLoginAt ?? null,
    migratedFromLegacyAdmin: Boolean(acc.migratedFromLegacyAdmin),
  };
}

export function issueAdminBearerToken(
  username = 'developer',
  tokenVersion = activeMinTokenVersion,
): { token: string; expiresAt: string; username: string } {
  const expiresAtMs = Date.now() + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = Buffer.from(
    JSON.stringify({
      role: 'developer-admin',
      sub: username,
      ver: tokenVersion,
      exp: expiresAtMs,
      jti: nonce,
    }),
    'utf8',
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payload)
    .digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(expiresAtMs).toISOString(),
    username,
  };
}

export interface VerifiedDevSession {
  username: string;
  tokenVersion: number;
  expiresAtMs: number;
}

export function verifyDeveloperSessionToken(token: string | undefined): VerifiedDevSession | null {
  if (!token || typeof token !== 'string') return null;
  if (revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payloadB64)
    .digest('base64url');

  if (!safeEqualStrings(sigB64, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      role?: string;
      sub?: string;
      ver?: number;
      exp?: number;
    };
    const validRole = parsed.role === 'developer-admin' || parsed.role === 'audio-admin';
    const ver = typeof parsed.ver === 'number' ? parsed.ver : 1;
    if (!validRole || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    if (ver < activeMinTokenVersion) {
      return null;
    }
    return {
      username: typeof parsed.sub === 'string' && parsed.sub ? parsed.sub : 'developer',
      tokenVersion: ver,
      expiresAtMs: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function verifyAdminBearerToken(token: string | undefined): boolean {
  return verifyDeveloperSessionToken(token) !== null;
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

export function checkLoginRateLimit(key: string): {
  allowed: boolean;
  retryAfterSec?: number;
  remainingAttempts?: number;
} {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry) {
    return { allowed: true, remainingAttempts: MAX_FAILED_ATTEMPTS_BEFORE_LOCK };
  }
  if (entry.lockedUntilMs > now) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntilMs - now) / 1000)),
      remainingAttempts: 0,
    };
  }
  // Decay stale attempts after 15 minutes of inactivity
  if (now - entry.lastAttemptMs > MAX_LOCKOUT_MS) {
    loginAttempts.delete(key);
    return { allowed: true, remainingAttempts: MAX_FAILED_ATTEMPTS_BEFORE_LOCK };
  }
  return {
    allowed: true,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS_BEFORE_LOCK - entry.failedCount),
  };
}

export function recordFailedLoginAttempt(key: string): {
  locked: boolean;
  retryAfterSec?: number;
  remainingAttempts: number;
} {
  const now = Date.now();
  const existing = loginAttempts.get(key);
  const failedCount = (existing ? existing.failedCount : 0) + 1;
  let lockoutLevel = existing ? existing.lockoutLevel : 0;
  let lockedUntilMs = existing ? existing.lockedUntilMs : 0;

  if (failedCount >= MAX_FAILED_ATTEMPTS_BEFORE_LOCK) {
    lockoutLevel += 1;
    const multiplier = lockoutLevel === 1 ? 1 : lockoutLevel === 2 ? 5 : 15;
    const lockDuration = Math.min(MAX_LOCKOUT_MS, BASE_LOCKOUT_MS * multiplier);
    lockedUntilMs = now + lockDuration;
    loginAttempts.set(key, {
      failedCount: 0,
      lockoutLevel,
      lockedUntilMs,
      lastAttemptMs: now,
    });
    return {
      locked: true,
      retryAfterSec: Math.ceil(lockDuration / 1000),
      remainingAttempts: 0,
    };
  }

  loginAttempts.set(key, {
    failedCount,
    lockoutLevel,
    lockedUntilMs,
    lastAttemptMs: now,
  });
  return {
    locked: false,
    remainingAttempts: MAX_FAILED_ATTEMPTS_BEFORE_LOCK - failedCount,
  };
}

export function resetLoginRateLimit(key: string): void {
  loginAttempts.delete(key);
}

export interface AuthenticatedDevRequest extends Request {
  devSession?: VerifiedDevSession;
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const session = verifyDeveloperSessionToken(token);
  if (!session) {
    res.status(401).json({
      error: 'Developer sign-in is required for this action.',
      code: 'ADMIN_UNAUTHORIZED',
    });
    return;
  }
  (req as AuthenticatedDevRequest).devSession = session;
  next();
}
