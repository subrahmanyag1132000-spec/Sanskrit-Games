import type { NextFunction, Request, Response } from 'express';
import {
  extractBearerFromRequest,
  verifyFirebaseIdToken,
  type VerifiedFirebaseUser,
} from './firebaseTokenVerifier.ts';

/**
 * STRICT SINGLE-DEVELOPER SERVER ALLOWLIST
 * Only this verified Google Sign-In email is permitted to perform any developer action.
 * Every other account is strictly learner-only regardless of role, username, or client input.
 */
export const AUTHORIZED_DEVELOPER_EMAIL = 'subrahmanyag2000@gmail.com' as const;
const AUTHORIZED_DEVELOPER_ALLOWLIST: ReadonlySet<string> = new Set([
  AUTHORIZED_DEVELOPER_EMAIL,
]);

export interface AuthorizedDeveloperIdentity {
  uid: string;
  email: string;
  signInProvider: 'google.com';
}

export interface DeveloperAuthorizedRequest extends Request {
  authorizedDeveloper?: AuthorizedDeveloperIdentity;
  devSession?: {
    username: string;
    uid: string;
    email: string;
    tokenVersion: number;
    expiresAtMs: number;
  };
}

/**
 * Pure server-side authorization evaluator.
 * Rejects:
 * - Missing or unverified Firebase user
 * - Non-Google sign-in provider
 * - Unverified email address
 * - Any email outside the single-entry server allowlist
 * - Never reads or trusts any client-supplied email/role field
 */
export function evaluateDeveloperAuthorization(
  verifiedUser: VerifiedFirebaseUser | null,
):
  | { authorized: true; developer: AuthorizedDeveloperIdentity }
  | { authorized: false; status: 401 | 403; code: string; error: string } {
  if (!verifiedUser || !verifiedUser.uid) {
    return {
      authorized: false,
      status: 401,
      code: 'DEVELOPER_UNAUTHENTICATED',
      error: 'Verified Google Sign-In is required.',
    };
  }

  const normalizedEmail = (verifiedUser.email || '').trim().toLowerCase();

  if (verifiedUser.signInProvider !== 'google.com') {
    return {
      authorized: false,
      status: 403,
      code: 'DEVELOPER_FORBIDDEN',
      error: 'Access denied. Only verified Google Sign-In for the authorized developer account is permitted.',
    };
  }

  if (!verifiedUser.emailVerified) {
    return {
      authorized: false,
      status: 403,
      code: 'DEVELOPER_FORBIDDEN',
      error: 'Access denied. Verified Google email is required.',
    };
  }

  if (!AUTHORIZED_DEVELOPER_ALLOWLIST.has(normalizedEmail)) {
    return {
      authorized: false,
      status: 403,
      code: 'DEVELOPER_FORBIDDEN',
      error: 'Access denied. This account has learner-only permissions.',
    };
  }

  return {
    authorized: true,
    developer: {
      uid: verifiedUser.uid,
      email: normalizedEmail,
      signInProvider: 'google.com',
    },
  };
}

/**
 * Creates Express middleware that cryptographically verifies the Firebase Google Sign-In
 * Bearer ID token on every developer request and enforces the single-developer allowlist.
 */
export function createRequireAuthorizedDeveloper(options: {
  rootDir: string;
  verifyToken?: (token: string, rootDir: string) => Promise<VerifiedFirebaseUser | null>;
}) {
  const verifier = options.verifyToken ?? verifyFirebaseIdToken;

  return async function requireAuthorizedDeveloper(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');

    const bearer = extractBearerFromRequest(req);
    if (!bearer) {
      res.status(401).json({
        error: 'Developer authentication is required.',
        code: 'DEVELOPER_UNAUTHENTICATED',
      });
      return;
    }

    let verifiedUser: VerifiedFirebaseUser | null = null;
    try {
      verifiedUser = await verifier(bearer, options.rootDir);
    } catch {
      res.status(401).json({
        error: 'Could not verify Google authentication token.',
        code: 'DEVELOPER_TOKEN_INVALID',
      });
      return;
    }

    const decision = evaluateDeveloperAuthorization(verifiedUser);
    if (!decision.authorized) {
      res.status(decision.status).json({
        error: decision.error,
        code: decision.code,
      });
      return;
    }

    const authReq = req as DeveloperAuthorizedRequest;
    authReq.authorizedDeveloper = decision.developer;
    authReq.devSession = {
      username: decision.developer.email,
      uid: decision.developer.uid,
      email: decision.developer.email,
      tokenVersion: 1,
      expiresAtMs: Date.now() + 3600_000,
    };
    next();
  };
}
