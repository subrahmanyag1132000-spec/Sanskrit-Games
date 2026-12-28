import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const RUNTIME_FALLBACK_DIR = path.join(os.tmpdir(), 'shabdafun-runtime-state');
const fallbackWrittenKeys = new Set<string>();
const loggedReadOnlyTargets = new Set<string>();

export function isFsWriteRestrictionError(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException | null | undefined)?.code;
  return code === 'EACCES' || code === 'EPERM' || code === 'EROFS';
}

function logReadOnlyOnce(targetPath: string, err: unknown): void {
  if (loggedReadOnlyTargets.has(targetPath)) return;
  loggedReadOnlyTargets.add(targetPath);
  const code = (err as NodeJS.ErrnoException | null | undefined)?.code ?? 'UNKNOWN';
  console.warn(
    `[SafeFS] Read-only or non-writable path (${code}): ${targetPath} — continuing with runtime fallback.`,
  );
}

/**
 * Creates a directory recursively without crashing the server when running in
 * a read-only container or as non-root `appuser` over root-owned directories.
 */
export function safeMkdirSync(dirPath: string): boolean {
  try {
    if (fs.existsSync(dirPath)) return true;
    fs.mkdirSync(dirPath, { recursive: true });
    return true;
  } catch (err) {
    if (isFsWriteRestrictionError(err)) {
      logReadOnlyOnce(dirPath, err);
      return false;
    }
    // Check if directory was created concurrently
    if (fs.existsSync(dirPath)) return true;
    logReadOnlyOnce(dirPath, err);
    return false;
  }
}

export function getRuntimeFallbackPath(primaryPath: string): string {
  const normalized = path.resolve(primaryPath);
  const hash = crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16);
  const base = path.basename(normalized).replace(/[^a-zA-Z0-9._-]/g, '_') || 'state.json';
  return path.join(RUNTIME_FALLBACK_DIR, `${hash}-${base}`);
}

/**
 * Reads a UTF-8 file, preferring any in-process runtime fallback written during
 * this server lifetime if the primary workspace path is read-only.
 */
export function safeReadTextFile(primaryPath: string): string | null {
  const normalized = path.resolve(primaryPath);
  if (fallbackWrittenKeys.has(normalized)) {
    const fallbackPath = getRuntimeFallbackPath(normalized);
    try {
      if (fs.existsSync(fallbackPath)) {
        return fs.readFileSync(fallbackPath, 'utf8');
      }
    } catch {
      // Fall through to primary path
    }
  }
  try {
    if (fs.existsSync(normalized)) {
      return fs.readFileSync(normalized, 'utf8');
    }
  } catch {
    // Non-fatal read failure
  }
  return null;
}

/**
 * Atomically writes UTF-8 text via temp file + rename.
 * If the primary workspace directory is non-writable (EACCES/EPERM/EROFS),
 * falls back seamlessly to /tmp/shabdafun-runtime-state so the server stays up.
 */
export function safeAtomicWriteText(
  primaryPath: string,
  content: string,
): { ok: boolean; usedFallback: boolean } {
  const normalized = path.resolve(primaryPath);
  const parentDir = path.dirname(normalized);
  const tmpSuffix = `.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const primaryTmp = `${normalized}${tmpSuffix}`;

  try {
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    fs.writeFileSync(primaryTmp, content, 'utf8');
    fs.renameSync(primaryTmp, normalized);
    fallbackWrittenKeys.delete(normalized);
    return { ok: true, usedFallback: false };
  } catch (err) {
    try {
      if (fs.existsSync(primaryTmp)) fs.unlinkSync(primaryTmp);
    } catch {
      // Ignore cleanup errors
    }

    if (!isFsWriteRestrictionError(err)) {
      console.warn(`[SafeFS] Primary atomic write failed for ${normalized}:`, err);
    } else {
      logReadOnlyOnce(normalized, err);
    }

    // Fallback to container-writable /tmp runtime state
    const fallbackPath = getRuntimeFallbackPath(normalized);
    const fallbackTmp = `${fallbackPath}${tmpSuffix}`;
    try {
      fs.mkdirSync(RUNTIME_FALLBACK_DIR, { recursive: true });
      fs.writeFileSync(fallbackTmp, content, 'utf8');
      fs.renameSync(fallbackTmp, fallbackPath);
      fallbackWrittenKeys.add(normalized);
      return { ok: true, usedFallback: true };
    } catch (fallbackErr) {
      try {
        if (fs.existsSync(fallbackTmp)) fs.unlinkSync(fallbackTmp);
      } catch {
        // Ignore cleanup errors
      }
      console.warn(`[SafeFS] Runtime fallback write also failed for ${normalized}:`, fallbackErr);
      return { ok: false, usedFallback: true };
    }
  }
}
